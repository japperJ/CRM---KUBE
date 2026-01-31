import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6380', { maxRetriesPerRequest: null });

// Mock axios for webhook delivery tests
vi.mock('axios', () => ({
  default: {
    post: vi.fn()
  }
}));

import axios from 'axios';

describe('Webhook Worker', () => {
  let testOrgId: string;
  let testSubscriptionId: string;
  let webhookQueue: Queue;
  let testWorker: Worker;
  const mockWebhookUrl = 'https://example.com/webhook';
  const webhookSecret = 'test-secret-123';

  beforeAll(async () => {
    // Create test organization
    const org = await prisma.organization.create({
      data: { name: 'Webhook Test Org' }
    });
    testOrgId = org.id;

    // Create webhook subscription
    const subscription = await prisma.webhookSubscription.create({
      data: {
        organizationId: testOrgId,
        url: mockWebhookUrl,
        events: ['contact.created', 'contact.updated'],
        active: true,
        secretHash: webhookSecret
      }
    });
    testSubscriptionId = subscription.id;

    // Create queue for testing
    webhookQueue = new Queue('webhooks-test', { connection: redis });
  }, 30000);

  afterAll(async () => {
    // Cleanup
    await prisma.webhookDeliveryLog.deleteMany({
      where: { organizationId: testOrgId }
    });
    await prisma.webhookEvent.deleteMany({
      where: { organizationId: testOrgId }
    });
    await prisma.webhookSubscription.deleteMany({
      where: { organizationId: testOrgId }
    });
    await prisma.organization.delete({
      where: { id: testOrgId }
    });

    await webhookQueue.close();
    await redis.quit();
    await prisma.$disconnect();
  }, 30000);

  describe('Webhook Delivery', () => {
    it('should process webhook job successfully', async () => {
      const mockPayload = {
        id: 'test-contact-1',
        firstName: 'Test',
        lastName: 'Contact'
      };

      // Mock successful axios response
      (axios.post as any).mockResolvedValueOnce({
        status: 200,
        data: { received: true }
      });

      // Add job to queue
      const job = await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-123',
        payload: mockPayload
      });

      expect(job.id).toBeDefined();

      // Wait a bit for job to be processed
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Verify webhook event was recorded
      const events = await prisma.webhookEvent.findMany({
        where: {
          organizationId: testOrgId,
          eventType: 'contact.created'
        }
      });

      expect(events.length).toBeGreaterThan(0);
    });

    it('should include correct headers in webhook request', async () => {
      const mockPayload = { test: 'data' };

      let capturedHeaders: any;
      (axios.post as any).mockImplementationOnce((url: string, data: any, config: any) => {
        capturedHeaders = config.headers;
        return Promise.resolve({ status: 200, data: {} });
      });

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.updated',
        eventId: 'event-456',
        payload: mockPayload
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      expect(capturedHeaders).toBeDefined();
      expect(capturedHeaders['X-CRM-Event']).toBe('contact.updated');
      expect(capturedHeaders['X-CRM-Signature']).toMatch(/^sha256=/);
      expect(capturedHeaders['X-Webhook-Signature']).toMatch(/^sha256=/);
    });

    it('should generate valid signature', async () => {
      const mockPayload = { id: 'test-123', name: 'Test' };
      const expectedBody = JSON.stringify(mockPayload);
      const expectedHmac = crypto
        .createHmac('sha256', webhookSecret)
        .update(expectedBody)
        .digest('hex');

      let capturedSignature: string;
      (axios.post as any).mockImplementationOnce((url: string, data: any, config: any) => {
        capturedSignature = config.headers['X-Webhook-Signature'];
        return Promise.resolve({ status: 200, data: {} });
      });

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-789',
        payload: mockPayload
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      expect(capturedSignature!).toBe(`sha256=${expectedHmac}`);
    });

    it('should handle webhook delivery failure', async () => {
      const mockPayload = { test: 'failure' };

      // Mock failed axios response
      (axios.post as any).mockRejectedValueOnce(new Error('Connection timeout'));

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-fail',
        payload: mockPayload
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      // Verify failure was recorded
      const events = await prisma.webhookEvent.findMany({
        where: {
          organizationId: testOrgId,
          status: 'failed'
        }
      });

      expect(events.length).toBeGreaterThan(0);
    });

    it('should sanitize secrets in error logs', async () => {
      const errorMessage = `Request failed with secret: ${webhookSecret}`;

      (axios.post as any).mockRejectedValueOnce(new Error(errorMessage));

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-sanitize',
        payload: { test: 'sanitize' }
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      // Verify error log was created
      const logs = await prisma.webhookDeliveryLog.findMany({
        where: {
          organizationId: testOrgId
        },
        include: { webhookEvent: true }
      });

      expect(logs.length).toBeGreaterThan(0);
      // Secret should be redacted
      expect(logs[0].errorMessage).not.toContain(webhookSecret);
    });

    it('should handle missing webhook secret', async () => {
      const subWithoutSecret = await prisma.webhookSubscription.create({
        data: {
          organizationId: testOrgId,
          url: 'https://example.com/no-secret',
          events: ['contact.created'],
          active: true,
          secretHash: ''
        }
      });

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-no-secret',
        payload: { test: 'no secret' }
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      // Verify failure was recorded
      const events = await prisma.webhookEvent.findMany({
        where: {
          organizationId: testOrgId,
          subscriptionId: subWithoutSecret.id,
          status: 'failed'
        }
      });

      expect(events.length).toBeGreaterThan(0);

      // Cleanup
      await prisma.webhookDeliveryLog.deleteMany({
        where: { webhookEventId: { in: events.map(e => e.id) } }
      });
      await prisma.webhookEvent.deleteMany({
        where: { id: { in: events.map(e => e.id) } }
      });
      await prisma.webhookSubscription.delete({
        where: { id: subWithoutSecret.id }
      });
    });

    it('should only process active subscriptions', async () => {
      // Create inactive subscription
      const inactiveSub = await prisma.webhookSubscription.create({
        data: {
          organizationId: testOrgId,
          url: 'https://example.com/inactive',
          events: ['contact.created'],
          active: false,
          secretHash: webhookSecret
        }
      });

      await webhookQueue.add('webhook', {
        orgId: testOrgId,
        eventType: 'contact.created',
        eventId: 'event-inactive',
        payload: { test: 'inactive' }
      });

      await new Promise(resolve => setTimeout(resolve, 1000));

      // Should not create any events for inactive subscription
      const events = await prisma.webhookEvent.findMany({
        where: {
          organizationId: testOrgId,
          subscriptionId: inactiveSub.id
        }
      });

      expect(events.length).toBe(0);

      // Cleanup
      await prisma.webhookSubscription.delete({
        where: { id: inactiveSub.id }
      });
    });
  });
});
