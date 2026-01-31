// src/routes/lookup.ts
import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { normalizeNumber } from '../utils/normalize';
import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { success, error, unauthorized, HttpStatus } from '../utils/api-response';

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379');
const webhookQueue = new Queue('webhooks', { connection: redis });

// Helper to run DB work with RLS set on the tx connection
async function withOrg(orgId: string, handler: (tx: any) => Promise<any>) {
  return prisma.$transaction(async (tx: any) => {
    // SET LOCAL does not accept parameterized values; use unsafe with proper escaping
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId)) {
  throw new Error('Invalid organization ID');
}
await tx.$executeRaw`SET LOCAL app.current_org = ${orgId}`;
    return handler(tx);
  });
}

export default function (fastify: FastifyInstance, opts: any, done: any) {
  fastify.post('/v1/lookup/phone', async (request, reply) => {
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId as string;
    if (!body?.number) return reply.code(HttpStatus.BAD_REQUEST).send(error('number required'));

    const { normalized, digitsOnly } = normalizeNumber(body.number);
    const cacheKey = `lookup:org:${orgId}:normalized:${normalized ?? digitsOnly}`;
    const cached = await redis.get(cacheKey);
    if (cached) return reply.send(JSON.parse(cached));

    const result = await withOrg(orgId, async (tx: any) => {
      // Exact normalized match
      if (normalized) {
        const phone = await tx.phoneNumber.findFirst({
          where: { organizationId: orgId, normalized },
          include: { contact: { include: { company: true, phones: true, emails: true } } },
        });
        if (phone) {
          const evt = await tx.incomingCallEvent.create({
            data: {
              organizationId: orgId,
              source: body.source,
              callId: body.callId,
              fromNumber: body.number,
              normalizedNumber: normalized,
              digitsOnly,
              matchedContactId: phone.contactId,
            },
          });
          // enqueue webhook job for call.incoming
          await webhookQueue.add('deliver', { orgId, eventType: 'call.incoming', eventId: evt.id, payload: { from: body.number, matchedContactId: phone.contactId } });

          const resp = {
            match: {
              type: 'contact',
              score: 0.99,
              contact: {
                id: phone.contact.id,
                firstName: phone.contact.firstName,
                lastName: phone.contact.lastName,
                primaryPhone: phone.normalized ?? phone.number,
                emails: phone.contact.emails.map((e: any) => e.email),
                companyId: phone.contact.companyId,
                company: phone.contact.company ? { id: phone.contact.company.id, name: phone.contact.company.name } : undefined
              }
            },
            actions: {
              deepLink: `mycrm://org/${orgId}/contacts/${phone.contact.id}/open?callId=${body.callId}`,
              webUrl: `https://crm.example.com/org/${orgId}/contacts/${phone.contact.id}/open?callId=${body.callId}`
            },
            eventId: evt.id,
            cached: false
          };
          await redis.set(cacheKey, JSON.stringify(resp), 'EX', 10);
          return resp;
        }
      }

      // Fallback fuzzy match by digitsOnly suffix
      const phones = await tx.phoneNumber.findMany({
        where: { organizationId: orgId, digitsOnly: { endsWith: digitsOnly } },
        include: { contact: { include: { emails: true, company: true } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
      });

      const evt = await tx.incomingCallEvent.create({
        data: {
          organizationId: orgId,
          source: body.source,
          callId: body.callId,
          fromNumber: body.number,
          normalizedNumber: normalized,
          digitsOnly,
          matchedContactId: phones.length ? phones[0].contactId : null
        },
      });

      await webhookQueue.add('deliver', { orgId, eventType: 'call.incoming', eventId: evt.id, payload: { from: body.number, candidates: phones.map((p: any) => ({ contactId: p.contactId })) } });

      const resp = {
        match: phones.length ? {
          type: 'contact',
          score: 0.6,
          contact: {
            id: phones[0].contact.id,
            firstName: phones[0].contact.firstName,
            lastName: phones[0].contact.lastName,
            primaryPhone: phones[0].normalized ?? phones[0].number
          }
        } : null,
        actions: {
          deepLink: phones.length ? `mycrm://org/${orgId}/contacts/${phones[0].contact.id}/open?callId=${body.callId}` : `mycrm://org/${orgId}/contacts/new?phone=${encodeURIComponent(body.number)}`,
          webUrl: phones.length ? `https://crm.example.com/org/${orgId}/contacts/${phones[0].contact.id}/open?callId=${body.callId}` : `https://crm.example.com/org/${orgId}/contacts/new?phone=${encodeURIComponent(body.number)}`
        },
        eventId: evt.id,
        cached: false
      };

      await redis.set(cacheKey, JSON.stringify(resp), 'EX', 10);
      return resp;
    });

    return reply.send(success(result));
  });
  // signal plugin registration complete
  done();
}
