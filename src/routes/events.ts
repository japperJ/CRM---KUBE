// src/routes/events.ts
import { FastifyInstance } from 'fastify';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import prisma from '../utils/prisma';
import { withOrg } from '../utils/rls';
import { getRedisUrl } from '../utils/env';
import { success, notFound, unauthorized, HttpStatus } from '../utils/api-response';

const redis = new Redis(getRedisUrl());
const webhookQueue = new Queue('webhooks', { connection: redis });

export default function (fastify: FastifyInstance, opts: any, done: any) {
  fastify.post('/v1/events/:eventId/updates', async (request, reply) => {
    const { eventId } = request.params as any;
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;

    const res = await withOrg(orgId, async (tx) => {
      const evt = await tx.incomingCallEvent.findUnique({ where: { id: eventId } });
      if (!evt) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Event'));
      const updated = await tx.incomingCallEvent.update({
        where: { id: eventId },
        data: { status: body.status, metadata: body.metadata ?? {} }
      });
      await webhookQueue.add('deliver', { orgId, eventType: `call.${body.status}`, eventId: updated.id, payload: { status: body.status, eventId: updated.id } });
      return { eventId: updated.id, status: updated.status };
    });

    return reply.send(success(res));
  });

  fastify.addHook('onClose', async () => {
    await redis.quit();
  });

  done();
}
