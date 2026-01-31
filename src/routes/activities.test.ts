import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import activitiesRoutes from './activities';
import { getApiKeyPrefix } from '../utils/auth';

const prisma = new PrismaClient();
let app: any;
let testOrgId: string;
let testApiKey: string;
let testActivityId: string;

beforeAll(async () => {
  const org = await prisma.organization.create({
    data: { name: 'Test Org' }
  });
  testOrgId = org.id;

  testApiKey = `sk_test_${Math.random().toString(36).substring(7)}`;
  const hashedSecret = await bcrypt.hash(testApiKey, 10);
  const last4 = testApiKey.slice(-4);
  const prefix = getApiKeyPrefix(testApiKey);

  await prisma.aPIKey.create({
    data: {
      organizationId: testOrgId,
      name: 'Test Key',
      hashedSecret,
      last4,
      prefix,
      scopes: ['activities:read', 'activities:write']
    }
  });

  app = Fastify({ logger: false });
  
  app.addHook('preHandler', async (request: any, reply: any) => {
    // in Fastify inject requests `routerPath` may be undefined; use url instead
    if (!request.url?.startsWith('/v1')) return;
    const auth = request.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return reply.code(401).send({ error: 'Unauthorized' });
    const token = auth.slice('Bearer '.length);
    
    if (token === testApiKey) {
      request.integration = { organizationId: testOrgId, apiKeyId: 'test-key-id', scopes: [] };
    } else {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
  });

  app.register(activitiesRoutes);
  await app.ready();
});

afterAll(async () => {
  await prisma.activity.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.aPIKey.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.organization.delete({ where: { id: testOrgId } });
  await prisma.$disconnect();
  await app.close();
});

describe('Activity API - Completed Status Protection', () => {
  it('POST /v1/activities - creates an activity', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/activities',
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        type: 'call',
        subject: 'Follow-up call',
        description: 'Call client about proposal'
      }
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.type).toBe('call');
    expect(body.data.completedAt).toBeNull();
    expect(body.error).toBeNull();
    
    testActivityId = body.data.id;
  });

  it('PATCH /v1/activities/:id - can set activity as completed', async () => {
    const completedDate = new Date().toISOString();
    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/activities/${testActivityId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        completedAt: completedDate
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.completedAt).toBeDefined();
    expect(body.error).toBeNull();
  });

  it('PATCH /v1/activities/:id - cannot set completed activity back to pending', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/activities/${testActivityId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        completedAt: null
      }
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('Cannot set a completed activity back to pending');
  });

  it('PATCH /v1/activities/:id - can update other fields of completed activity', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/activities/${testActivityId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        subject: 'Updated follow-up call'
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.subject).toBe('Updated follow-up call');
    expect(body.data.completedAt).toBeDefined(); // Still completed
    expect(body.error).toBeNull();
  });

  it('PATCH /v1/activities/:id - can change completedAt date of completed activity', async () => {
    const newCompletedDate = new Date(Date.now() + 86400000).toISOString(); // Tomorrow
    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/activities/${testActivityId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        completedAt: newCompletedDate
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.completedAt).toBeDefined();
    expect(body.error).toBeNull();
  });
});
