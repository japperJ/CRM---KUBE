import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { ensureEnv, getWebhookSecretKey } from '../utils/env';
import { decryptWebhookSecret } from '../utils/webhook-secret';
import { CircuitBreaker } from '../utils/circuit-breaker';
import { withRetry } from '../utils/retry';
import { logger } from '../utils/logger';

const connection = new Redis(process.env.REDIS_URL || 'redis://redis:6379');
const prisma = new PrismaClient();
ensureEnv();
const webhookSecretKey = getWebhookSecretKey();

const requestLogger = logger.child({ component: 'webhook-worker' });

function signPayload(secret: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const hmac = crypto.createHmac('sha256', secret).update(body).digest('hex');
  return { signature: `sha256=${hmac}`, body };
}

function resolveWebhookSecret(subscription: { secretEncrypted: string | null; secretHash: string | null }) {
  if (subscription.secretEncrypted) {
    try {
      return decryptWebhookSecret(subscription.secretEncrypted, webhookSecretKey);
    } catch {
      return null;
    }
  }
  return subscription.secretHash || null;
}

function sanitizeLogValue(value: string | null | undefined, secret?: string) {
  if (!value) return null;
  let sanitized = value;
  if (secret) {
    sanitized = sanitized.split(secret).join('[REDACTED]');
  }
  const maxLength = 1024;
  if (sanitized.length > maxLength) {
    sanitized = `${sanitized.slice(0, maxLength)}...`;
  }
  return sanitized;
}

const circuitBreakers = new Map<string, CircuitBreaker<unknown, [string, unknown, string, string]>>();

function getCircuitBreaker(url: string): CircuitBreaker<unknown, [string, unknown, string, string]> {
  if (!circuitBreakers.has(url)) {
    const breaker = new CircuitBreaker(
      async (targetUrl: string, payload: unknown, eventType: string, signature: string) => {
        return withRetry(
          () => axios.post(targetUrl, payload, {
            headers: {
              'X-CRM-Event': eventType,
              'X-CRM-Signature': signature,
              'X-Webhook-Signature': signature,
              'Content-Type': 'application/json'
            },
            timeout: 10000
          }),
          {
            maxRetries: 2,
            baseDelay: 1000,
            maxDelay: 10000,
            jitter: true,
            retryableErrors: ['ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND', 'ECONNREFUSED']
          }
        );
      },
      {
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 10000,
        resetTimeout: 60000
      }
    );
    circuitBreakers.set(url, breaker);
  }
  return circuitBreakers.get(url)!;
}

interface WebhookJobData {
  orgId: string;
  eventType: string;
  eventId: string;
  payload: unknown;
}

const worker = new Worker<WebhookJobData>('webhooks', async (job: Job<WebhookJobData>) => {
  const { orgId, eventType, payload } = job.data;
  const correlationId = job.id || 'unknown';
  const jobLogger = requestLogger.child({ jobId: job.id, correlationId, orgId, eventType });

  jobLogger.info('Processing webhook job');

  const subs = await prisma.webhookSubscription.findMany({
    where: { organizationId: orgId, active: true, events: { has: eventType } }
  });

  jobLogger.info({ subscriptionCount: subs.length }, 'Found subscriptions');

  for (const subscription of subs) {
    const secret = resolveWebhookSecret({ secretEncrypted: subscription.secretEncrypted, secretHash: subscription.secretHash });
    if (!secret) {
      jobLogger.warn({ subscriptionId: subscription.id }, 'Missing or invalid webhook secret');
      const event = await prisma.webhookEvent.create({
        data: {
          subscriptionId: subscription.id,
          organizationId: orgId,
          eventType,
          payload: payload as object,
          status: 'failed',
          attempts: 1,
          lastAttemptAt: new Date()
        }
      });
      await prisma.webhookDeliveryLog.create({
        data: { organizationId: orgId, webhookEventId: event.id, errorMessage: 'missing or invalid webhook secret' }
      });
      continue;
    }

    const { signature } = signPayload(secret, payload);
    const breaker = getCircuitBreaker(subscription.url);

    try {
      jobLogger.info({ subscriptionId: subscription.id, url: subscription.url, circuitState: breaker.getState() }, 'Sending webhook');

      const response = await breaker.call(subscription.url, payload, eventType, signature);

      const event = await prisma.webhookEvent.create({
        data: {
          subscriptionId: subscription.id,
          organizationId: orgId,
          eventType,
          payload: payload as object,
          status: 'success',
          attempts: job.attemptsMade + 1,
          lastAttemptAt: new Date()
        }
      });

      await prisma.webhookDeliveryLog.create({
        data: {
          organizationId: orgId,
          webhookEventId: event.id,
          statusCode: (response as any).status,
          responseBody: sanitizeLogValue(typeof (response as any).data === 'string' ? (response as any).data : JSON.stringify((response as any).data), secret)
        }
      });

      jobLogger.info({ subscriptionId: subscription.id, statusCode: (response as any).status }, 'Webhook delivered successfully');
    } catch (err: unknown) {
      const error = err as AxiosError | Error;
      const isCircuitOpen = breaker.getState() === 'OPEN';

      jobLogger.error({
        subscriptionId: subscription.id,
        error: error.message,
        circuitState: breaker.getState(),
        isCircuitOpen
      }, 'Webhook delivery failed');

      const event = await prisma.webhookEvent.create({
        data: {
          subscriptionId: subscription.id,
          organizationId: orgId,
          eventType,
          payload: payload as object,
          status: isCircuitOpen ? 'circuit_open' : 'failed',
          attempts: job.attemptsMade + 1,
          lastAttemptAt: new Date()
        }
      });

      await prisma.webhookDeliveryLog.create({
        data: {
          organizationId: orgId,
          webhookEventId: event.id,
          errorMessage: sanitizeLogValue(error.message, secret),
          statusCode: (error as AxiosError).response?.status
        }
      });

      if (isCircuitOpen) {
        jobLogger.warn({ subscriptionId: subscription.id }, 'Circuit breaker is OPEN, moving to dead letter queue');
        await moveToDeadLetterQueue(job, subscription.id, error.message);
        return;
      }

      throw err;
    }
  }
}, {
  connection,
  concurrency: 5,
  limiter: {
    max: 50,
    duration: 1000
  }
});

async function moveToDeadLetterQueue(job: Job<WebhookJobData>, subscriptionId: string, errorMessage: string): Promise<void> {
  await prisma.webhookEvent.updateMany({
    where: {
      subscriptionId,
      status: 'circuit_open'
    },
    data: {
      status: 'dead_letter'
    }
  });

  requestLogger.error({
    jobId: job.id,
    subscriptionId,
    errorMessage,
    payload: job.data.payload
  }, 'Job moved to dead letter queue');
}

worker.on('completed', (job) => {
  requestLogger.info({ jobId: job.id }, 'Job completed successfully');
});

worker.on('failed', (job, err) => {
  requestLogger.error({ jobId: job?.id, error: err.message }, 'Job failed');
});

worker.on('error', (err) => {
  requestLogger.error({ error: err.message }, 'Worker error');
});

requestLogger.info('Webhook worker started');
