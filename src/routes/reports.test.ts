import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';



let prisma: PrismaClient;
let app: any;
let testOrgId: string;
let testApiKey: string;
let jwtToken: string;
let companyId: string;
let ownerA: string;
let ownerB: string;

beforeAll(async () => {
  // Ensure Prisma connects to a reachable database when running tests locally.
  // If DATABASE_URL points to the docker service host `db`, that won't resolve from host runner.
  // Try the existing env first, then fallback to the typical host-mapped port at localhost:5433.
  const candidates = [] as string[];
  if (process.env.DATABASE_URL) candidates.push(process.env.DATABASE_URL);
  // Common local docker-compose mapping (host -> container): host localhost:5433 -> container 5432
  candidates.push('postgres://crm:crm_password_2026@localhost:5433/crm');

  let connected = false;
  let lastErr: any = null;
  for (const url of candidates) {
    try {
      process.env.DATABASE_URL = url;
      prisma = new PrismaClient();
      await prisma.$connect();
      connected = true;
      break;
    } catch (err) {
      lastErr = err;
      try {
        if (prisma) await prisma.$disconnect();
      } catch (_) {}
    }
  }
  if (!connected) {
    throw new Error('Could not connect to any candidate DATABASE_URL for tests: ' + String(lastErr));
  }
  const org = await prisma.organization.create({ data: { name: 'Reports Test Org' } });
  testOrgId = org.id;

  testApiKey = `sk_test_${Math.random().toString(36).substring(7)}`;
  const hashedSecret = await bcrypt.hash(testApiKey, 10);
  const last4 = testApiKey.slice(-4);
  // compute prefix locally to avoid importing auth module before DATABASE_URL is set
  const prefix = (() => {
    const cleaned = testApiKey.trim();
    const segments = cleaned.split('_');
    if (segments.length >= 2) return `${segments[0]}_${segments[1]}`;
    return cleaned.slice(0, 12);
  })();

  await prisma.aPIKey.create({
    data: {
      organizationId: testOrgId,
      name: 'Test Key',
      hashedSecret,
      last4,
      prefix,
      scopes: ['reports:read']
    }
  });

  const company = await prisma.company.create({ data: { organizationId: testOrgId, name: 'Acme Inc' } });
  companyId = company.id;

  // create opportunities across months and stages
  // create some opportunities across months and stages; include owner-scoped ones for testing owner filtering
  ownerA = '11111111-1111-1111-1111-111111111111';
  ownerB = '22222222-2222-2222-2222-222222222222';
  jwtToken = 'jwt_test_token';

  // create test users for owner-scoped opportunities
  await prisma.user.createMany({ data: [
    { id: ownerA, organizationId: testOrgId, email: 'ownera@example.com', name: 'Owner A' },
    { id: ownerB, organizationId: testOrgId, email: 'ownerb@example.com', name: 'Owner B' }
  ], skipDuplicates: true });

  await prisma.opportunity.createMany({ data: [
    { organizationId: testOrgId, accountId: companyId, name: 'Op Jan', stage: 'prospecting', value: 1000, createdAt: new Date('2025-01-15') },
    { organizationId: testOrgId, accountId: companyId, name: 'Op Feb Won', stage: 'closed_won', value: 2000, createdAt: new Date('2025-02-10'), closeDate: new Date('2025-03-05') },
    { organizationId: testOrgId, accountId: companyId, name: 'Op Mar Lost', stage: 'closed_lost', value: 500, createdAt: new Date('2025-03-20'), closeDate: new Date('2025-04-01') },
    // owner-specific opportunities
    { organizationId: testOrgId, accountId: companyId, name: 'OwnerA Prospect', stage: 'prospecting', value: 300, createdAt: new Date('2025-02-05'), ownerId: ownerA },
    { organizationId: testOrgId, accountId: companyId, name: 'OwnerA Won', stage: 'closed_won', value: 400, createdAt: new Date('2025-02-10'), closeDate: new Date('2025-03-10'), ownerId: ownerA },
    { organizationId: testOrgId, accountId: companyId, name: 'OwnerB Prospect', stage: 'prospecting', value: 150, createdAt: new Date('2025-03-01'), ownerId: ownerB }
  ]});

  app = Fastify({ logger: true });
  app.addHook('preHandler', async (request: any, reply: any) => {
    // in Fastify inject requests `routerPath` may be undefined; use url instead
    if (!request.url?.startsWith('/v1')) return;
    const auth = request.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return reply.code(401).send({ error: 'Unauthorized' });
    const token = auth.slice('Bearer '.length);
    if (token === testApiKey) {
      request.integration = { organizationId: testOrgId, apiKeyId: 'test-key-id', scopes: [] };
    } else if (token === jwtToken) {
      // simulate JWT-authenticated user (userId is set)
      request.integration = { organizationId: testOrgId, userId: ownerA, scopes: [] };
    } else {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
  });

  // Load routes after DATABASE_URL is set so the service's Prisma client connects to the same test DB
  const reportsRoutes = (await import('./reports')).default;
  app.register(reportsRoutes);
  await app.ready();
});

afterAll(async () => {
  await prisma.opportunity.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.company.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.user.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.aPIKey.deleteMany({ where: { organizationId: testOrgId } });
  await prisma.organization.deleteMany({ where: { id: testOrgId } });
  await prisma.$disconnect();
  await app.close();
});

describe('Reports endpoints', () => {
  it('GET /v1/reports/dashboard-metrics returns expected aggregates', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/reports/dashboard-metrics', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(body.data).toBeDefined();
    // we inserted additional owner-scoped opportunities above, adjust expectations
    expect(body.data.total).toBe(6);
    expect(body.data.openCount).toBe(3);
    expect(body.data.closedWonCount).toBe(2);
    expect(body.data.closedLostCount).toBe(1);
    expect(Number(body.data.pipelineValue)).toBeGreaterThanOrEqual(1000);
    // closed won values include both the global and ownerA won entries (2000 + 400)
    expect(Number(body.data.closedWonValue)).toBe(2400);
  });

  it('GET /v1/reports/opportunities-timeseries returns monthly series including won values', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/reports/opportunities-timeseries?startDate=2025-01-01&endDate=2025-04-30', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(Array.isArray(body.data)).toBe(true);
    // find Jan row
    const jan = body.data.find((r: any) => r.month === '2025-01');
    const feb = body.data.find((r: any) => r.month === '2025-02');
    const mar = body.data.find((r: any) => r.month === '2025-03');
    expect(jan).toBeDefined();
    expect(Number(jan.created_value)).toBe(1000);
    expect(feb).toBeDefined();
    expect(Number(feb.created_value)).toBe(2700);
    expect(mar).toBeDefined();
    // closed won was closed on 2025-03-05 so won_value should appear in March
    // March won_value should include both closed_won entries that closed in March
    expect(Number(mar.won_value)).toBe(2400);
  });

  it('GET /v1/reports/opportunities-timeseries with granularity=day returns daily series and respects ownerId', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/reports/opportunities-timeseries?startDate=2025-02-01&endDate=2025-02-28&granularity=day', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(Array.isArray(body.data)).toBe(true);

    // there should be a day for Feb 10 when multiple created items exist
    const feb10 = body.data.find((r: any) => r.month === '2025-02-10');
    expect(feb10).toBeDefined();
    expect(Number(feb10.created_count)).toBeGreaterThanOrEqual(1);

    // owner filter should limit to that owner
    const ownerRes = await app.inject({ method: 'GET', url: `/v1/reports/opportunities-timeseries?startDate=2025-02-01&endDate=2025-02-28&granularity=day&ownerId=${ownerA}`, headers: { authorization: `Bearer ${testApiKey}` } });
    expect(ownerRes.statusCode).toBe(200);
    const ob = JSON.parse(ownerRes.body);
    const feb5 = ob.data.find((r: any) => r.month === '2025-02-05');
    expect(feb5).toBeDefined();
    expect(Number(feb5.created_count)).toBeGreaterThanOrEqual(1);
  });

  it('GET /v1/reports/opportunities-timeseries with granularity=day and range > 31 days returns 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/reports/opportunities-timeseries?startDate=2025-01-01&endDate=2025-03-10&granularity=day', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.error).toBeDefined();
  });

  // Regression test: ensure full calendar month and single-day day-granularity return daily rows (not monthly buckets)
  it('GET /v1/reports/opportunities-timeseries with granularity=day for Jan 2026 returns daily rows', async () => {
    // create one opportunity per day for January 2026
    for (let d = 1; d <= 31; d++) {
      await prisma.opportunity.create({ data: { organizationId: testOrgId, accountId: companyId, name: `JanDeal ${d}`, createdAt: new Date(`2026-01-${String(d).padStart(2, '0')}T12:00:00Z`) } });
    }

    const res = await app.inject({ method: 'GET', url: '/v1/reports/opportunities-timeseries?startDate=2026-01-01&endDate=2026-01-31&granularity=day', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBe(31);
    // day format should be YYYY-MM-DD
    expect(body.data[0].month).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const day10 = body.data.find((r: any) => r.month === '2026-01-10');
    expect(day10).toBeDefined();
    expect(Number(day10.created_count)).toBeGreaterThanOrEqual(1);
  });

  it('GET /v1/reports/opportunities-timeseries with granularity=day and single day returns that day', async () => {
    await prisma.opportunity.create({ data: { organizationId: testOrgId, accountId: companyId, name: 'Single Day Deal', createdAt: new Date('2026-01-15T13:00:00Z') } });
    const res = await app.inject({ method: 'GET', url: '/v1/reports/opportunities-timeseries?startDate=2026-01-15&endDate=2026-01-15&granularity=day', headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(Array.isArray(body.data)).toBe(true);
    const day = body.data.find((r: any) => r.month === '2026-01-15');
    expect(day).toBeDefined();
    expect(Number(day.created_count)).toBeGreaterThanOrEqual(1);
  });

  it('GET /v1/reports/opportunities-timeseries with ownerId filters to that owner only', async () => {
    const ownerA = '11111111-1111-1111-1111-111111111111';
    const res = await app.inject({ method: 'GET', url: `/v1/reports/opportunities-timeseries?startDate=2025-01-01&endDate=2025-04-30&ownerId=${ownerA}`, headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(Array.isArray(body.data)).toBe(true);

    // For ownerA we created a prospect in Feb and a closed_won that closed in March
    const feb = body.data.find((r: any) => r.month === '2025-02');
    const mar = body.data.find((r: any) => r.month === '2025-03');
    expect(feb).toBeDefined();
    // Feb created_value for ownerA should include the prospect (300) and the ownerA won created (400)
    expect(Number(feb.created_value)).toBeGreaterThanOrEqual(300);
    expect(mar).toBeDefined();
    // OwnerA won closed in March, so won_value in March should at least include 400
    expect(Number(mar.won_value)).toBeGreaterThanOrEqual(400);
  });

  it('GET /v1/reports/dashboard rejects ownerId on global bundled endpoint', async () => {
    const res = await app.inject({ method: 'GET', url: `/v1/reports/dashboard?ownerId=${ownerA}`, headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.error).toBeDefined();
  });

  it('GET /v1/reports/dashboard/mine is forbidden for API key (no userId)', async () => {
    const res = await app.inject({ method: 'GET', url: `/v1/reports/dashboard/mine`, headers: { authorization: `Bearer ${testApiKey}` } });
    expect(res.statusCode).toBe(403);
  });

  it('GET /v1/reports/dashboard/mine returns owner-scoped data for JWT user', async () => {
    const res = await app.inject({ method: 'GET', url: `/v1/reports/dashboard/mine?startDate=2025-01-01&endDate=2025-04-30`, headers: { authorization: `Bearer ${jwtToken}` } });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.error).toBeNull();
    expect(body.data).toBeDefined();
    // ownerA has 2 opportunities in seed above
    expect(body.data.metrics.total).toBe(2);
  });
});
