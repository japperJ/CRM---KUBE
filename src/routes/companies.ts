import type { FastifyInstance } from 'fastify';
import { normalizeNumber } from '../utils/normalize';
import { withOrg } from '../utils/rls';
import { paginatedSuccess, success, error, notFound, unauthorized, HttpStatus } from '../utils/api-response';

export default function(fastify: FastifyInstance, opts: any, done: any) {
  fastify.get('/v1/companies', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const query = request.query as any;
    const q = query.q ?? '';
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const skip = (page - 1) * limit;

    const res = await withOrg(orgId, async (tx) => {
      const where = {
        organizationId: orgId,
        deletedAt: null,
        ...(q ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' as const } },
            { website: { contains: q, mode: 'insensitive' as const } }
          ]
        } : {})
      };

      const [companies, total] = await Promise.all([
        tx.company.findMany({
          where,
          include: { emails: true, phones: true },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.company.count({ where })
      ]);

      return { companies, total, page, limit };
    });

    return reply.send(paginatedSuccess(res.companies, res.total, res.page, res.limit));
  });

  fastify.get('/v1/companies/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.company.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        },
        include: { emails: true, phones: true }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Company'));
    return reply.send(success(res));
  });

  fastify.post('/v1/companies', async (request, reply) => {
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    
    if (!body.name) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('name is required'));
    }

    const orgId = integration.organizationId;
    const res = await withOrg(orgId, async (tx) => {
      const company = await tx.company.create({
        data: {
          organizationId: orgId,
          name: body.name,
          website: body.website || null,
          address: body.address || null,
          emails: { create: (body.emails || []).map((e: string) => ({ email: e, organizationId: orgId })) },
          phones: { 
            create: (body.phones || []).map((p: any) => {
              const { normalized, digitsOnly } = normalizeNumber(p.number);
              return { 
                number: p.number, 
                normalized, 
                digitsOnly, 
                type: p.type, 
                organizationId: orgId 
              };
            })
          }
        },
        include: { emails: true, phones: true }
      });
      return company;
    });
    return reply.code(HttpStatus.CREATED).send(success(res));
  });

  fastify.put('/v1/companies/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const body = request.body as any;

    if (body.name !== undefined && !body.name) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('name cannot be empty'));
    }

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.company.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      return tx.company.update({
        where: { id },
        data: {
          name: body.name !== undefined ? body.name : existing.name,
          website: body.website !== undefined ? body.website : existing.website,
          address: body.address !== undefined ? body.address : existing.address
        },
        include: { emails: true, phones: true }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Company'));
    return reply.send(success(res));
  });

  fastify.delete('/v1/companies/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    const orgId = integration.organizationId;
    const { id } = request.params as any;

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.company.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      return tx.company.update({
        where: { id },
        data: {
          deletedAt: new Date()
        }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Company'));
    return reply.code(HttpStatus.OK).send(success({ id: res.id, deletedAt: res.deletedAt }));
  });

  done();
}
