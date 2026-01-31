import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import contactsRoutes from './contacts';
import { getApiKeyPrefix } from '../utils/auth';

const prisma = new PrismaClient();
let app: any;
let testOrgId: string;
let testApiKey: string;
let testContactId: string;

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
        scopes: ['contacts:read', 'contacts:write']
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

  app.register(contactsRoutes);
  await app.ready();
});

afterAll(async () => {
  await prisma.phoneNumber.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.email.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.contact.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.aPIKey.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.organization.delete({ where: { id: testOrgId } });
  await prisma.$disconnect();
  await app.close();
});

describe('Contact CRUD API', () => {
  it('POST /v1/contacts - creates a contact', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/contacts',
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        firstName: 'John',
        lastName: 'Doe',
        emails: ['john@example.com'],
        phones: [{ number: '+14155551234', type: 'mobile' }]
      }
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.firstName).toBe('John');
    expect(body.data.lastName).toBe('Doe');
    expect(body.data.emails).toHaveLength(1);
    expect(body.data.phones).toHaveLength(1);
    expect(body.error).toBeNull();
    
    testContactId = body.data.id;
  });

  it('POST /v1/contacts - validation error for missing fields', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/contacts',
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        firstName: 'Jane'
      }
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('firstName and lastName are required');
  });

  it('GET /v1/contacts - lists contacts with pagination', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/contacts?page=1&limit=10',
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.meta).toBeDefined();
    expect(body.meta.page).toBe(1);
    expect(body.meta.limit).toBe(10);
    expect(body.meta.total).toBeGreaterThan(0);
  });

  it('GET /v1/contacts/:id - retrieves a contact', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/v1/contacts/${testContactId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.id).toBe(testContactId);
    expect(body.data.firstName).toBe('John');
    expect(body.error).toBeNull();
  });

  it('GET /v1/contacts/:id - returns 404 for non-existent contact', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/contacts/00000000-0000-0000-0000-000000000000',
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Contact not found');
  });

  it('PUT /v1/contacts/:id - updates a contact', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: `/v1/contacts/${testContactId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        firstName: 'Jane',
        lastName: 'Smith'
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.firstName).toBe('Jane');
    expect(body.data.lastName).toBe('Smith');
    expect(body.error).toBeNull();
  });

  it('PUT /v1/contacts/:id - validation error for empty fields', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: `/v1/contacts/${testContactId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      },
      payload: {
        firstName: ''
      }
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('firstName cannot be empty');
  });

  it('DELETE /v1/contacts/:id - soft deletes a contact', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: `/v1/contacts/${testContactId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.data).toBeDefined();
    expect(body.data.deletedAt).toBeDefined();
    expect(body.error).toBeNull();
  });

  it('GET /v1/contacts/:id - does not return soft-deleted contact', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/v1/contacts/${testContactId}`,
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Contact not found');
  });

  it('GET /v1/contacts - does not return soft-deleted contacts in list', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/contacts',
      headers: {
        authorization: `Bearer ${testApiKey}`
      }
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    const deletedContact = body.data.find((c: any) => c.id === testContactId);
    expect(deletedContact).toBeUndefined();
  });
});
