// src/routes/opportunities.ts
import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { paginatedSuccess, success, error, notFound, unauthorized, HttpStatus } from '../utils/api-response';
const prisma = new PrismaClient();

async function withOrg(orgId: string, handler: (tx: any) => Promise<any>) {
  // Validate orgId is a valid UUID to prevent SQL injection
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId)) {
    throw new Error('Invalid organization ID');
  }
  return prisma.$transaction(async (tx: any) => {
    // Use parameterized query instead of string interpolation
    await tx.$queryRaw`SELECT set_config('app.current_org', ${orgId}, true);`;
    return handler(tx);
  });
}

export default function(fastify: FastifyInstance, opts: any, done: any) {
  fastify.get('/v1/opportunities', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const query = request.query as any;
    const q = query.q ?? '';
    const stage = query.stage;
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const skip = (page - 1) * limit;

    const res = await withOrg(orgId, async (tx) => {
      const where: any = {
        organizationId: orgId,
        deletedAt: null,
        ...(stage ? { stage } : {}),
        ...(q ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } }
          ]
        } : {})
      };

      // allow filtering by contact, account (company) or owner when provided as query params
      if (query.contactId) where.contactId = query.contactId;
      if (query.accountId) where.accountId = query.accountId;
      if (query.ownerId) where.ownerId = query.ownerId;

      const [opportunities, total] = await Promise.all([
        tx.opportunity.findMany({
          where,
          include: { account: true, contact: { select: { id: true, firstName: true, lastName: true } }, owner: { select: { id: true, name: true, email: true } } },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.opportunity.count({ where })
      ]);

      return { opportunities, total, page, limit };
    });

    return reply.send(paginatedSuccess(res.opportunities, res.total, res.page, res.limit));
  });

  fastify.get('/v1/opportunities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.opportunity.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        },
        include: { account: true, contact: { select: { id: true, firstName: true, lastName: true } }, owner: { select: { id: true, name: true, email: true } } }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Opportunity'));
    return reply.send(success(res));
  });

  fastify.post('/v1/opportunities', async (request, reply) => {
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    
    if (!body.name) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('name is required'));
    }
    if (!body.accountId) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('accountId is required'));
    }

    const orgId = integration.organizationId;
    const res = await withOrg(orgId, async (tx) => {
      // Verify the company exists
      const company = await tx.company.findFirst({
        where: {
          id: body.accountId,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!company) {
        throw new Error('Company not found');
      }

      // validate optional contactId and ownerId
      if (body.contactId) {
        const contact = await tx.contact.findFirst({ where: { id: body.contactId, organizationId: orgId, deletedAt: null } });
        if (!contact) throw new Error('Contact not found');
      }
      // If ownerId not provided, default to the authenticated user (when present)
      const resolvedOwnerId = body.ownerId !== undefined ? body.ownerId : (integration.userId || null);
      if (resolvedOwnerId) {
        const owner = await tx.user.findFirst({ where: { id: resolvedOwnerId, organizationId: orgId } });
        if (!owner) throw new Error('Owner not found');
      }

      const opportunity = await tx.opportunity.create({
        data: {
          organizationId: orgId,
          accountId: body.accountId,
          name: body.name,
          description: body.description || null,
          stage: body.stage || 'prospecting',
          value: body.value || null,
          probability: body.probability || null,
          closeDate: body.closeDate ? new Date(body.closeDate) : null,
          contactId: body.contactId || null,
          ownerId: resolvedOwnerId || null,
          metadata: body.metadata || {}
        },
        include: { account: true, contact: { select: { id: true, firstName: true, lastName: true } }, owner: { select: { id: true, name: true, email: true } } }
      });
      return opportunity;
    });
    return reply.code(HttpStatus.CREATED).send(success(res));
  });

  fastify.put('/v1/opportunities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const body = request.body as any;

    if (body.name !== undefined && !body.name) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('name cannot be empty'));
    }

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.opportunity.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      // If accountId is being changed, verify it exists
      if (body.accountId !== undefined && body.accountId !== existing.accountId) {
        const company = await tx.company.findFirst({
          where: {
            id: body.accountId,
            organizationId: orgId,
            deletedAt: null
          }
        });

        if (!company) {
          throw new Error('Company not found');
        }
      }

      // If contactId is being changed/added, validate it
      if (body.contactId !== undefined && body.contactId !== existing.contactId) {
        if (body.contactId !== null) {
          const contact = await tx.contact.findFirst({ where: { id: body.contactId, organizationId: orgId, deletedAt: null } });
          if (!contact) throw new Error('Contact not found');
        }
      }

      // If ownerId is being changed/added, validate it
      if (body.ownerId !== undefined && body.ownerId !== existing.ownerId) {
        if (body.ownerId !== null) {
          const owner = await tx.user.findFirst({ where: { id: body.ownerId, organizationId: orgId } });
          if (!owner) throw new Error('Owner not found');
        }
      }

      return tx.opportunity.update({
        where: { id },
        data: {
          name: body.name !== undefined ? body.name : existing.name,
          description: body.description !== undefined ? body.description : existing.description,
          accountId: body.accountId !== undefined ? body.accountId : existing.accountId,
          stage: body.stage !== undefined ? body.stage : existing.stage,
          value: body.value !== undefined ? body.value : existing.value,
          probability: body.probability !== undefined ? body.probability : existing.probability,
          closeDate: body.closeDate !== undefined ? (body.closeDate ? new Date(body.closeDate) : null) : existing.closeDate,
          contactId: body.contactId !== undefined ? body.contactId : existing.contactId,
          ownerId: body.ownerId !== undefined ? body.ownerId : existing.ownerId,
          metadata: body.metadata !== undefined ? body.metadata : existing.metadata
        },
        include: { account: true, contact: { select: { id: true, firstName: true, lastName: true } }, owner: { select: { id: true, name: true, email: true } } }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Opportunity'));
    return reply.send(success(res));
  });

  fastify.delete('/v1/opportunities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.opportunity.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      return tx.opportunity.update({
        where: { id },
        data: {
          deletedAt: new Date()
        }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Opportunity'));
    return reply.code(HttpStatus.OK).send(success({ id: res.id, deletedAt: res.deletedAt }));
  });

  done();
}
