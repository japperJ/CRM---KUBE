import type { FastifyInstance } from 'fastify';
import { normalizeNumber } from '../utils/normalize';
import { withOrg } from '../utils/rls';
import { paginatedSuccess, success, error, notFound, unauthorized, HttpStatus } from '../utils/api-response';
import { validateBody, validateQuery, createContactSchema, paginationSchema } from '../validation';

export default function(fastify: FastifyInstance, opts: any, done: any) {
  fastify.get('/v1/contacts', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) {
      return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    }

    const orgId = integration.organizationId;
    const query = request.query as any;
    const q = query.q ?? '';
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const skip = (page - 1) * limit;

    const res = await withOrg(orgId, async (tx) => {
      const searchFilters: any[] = [];
      if (q) {
        const insensitive = (value: string) => ({ contains: value, mode: 'insensitive' as const });
        searchFilters.push(
          { firstName: insensitive(q) },
          { lastName: insensitive(q) },
          { phones: { some: { digitsOnly: { contains: q } } } }
        );
      }

      const where = {
        organizationId: orgId,
        deletedAt: null,
        ...(searchFilters.length ? { OR: searchFilters } : {})
      };

      const [contacts, total] = await Promise.all([
        tx.contact.findMany({
          where,
          include: { phones: true, emails: true, company: true },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.contact.count({ where })
      ]);

      return { contacts, total, page, limit };
    });

    return reply.send(paginatedSuccess(res.contacts, res.total, res.page, res.limit));
  });

  fastify.get('/v1/contacts/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.contact.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        },
        include: { phones: true, emails: true, company: true }
      });
    });

    if (!res) return reply.code(404).send({ data: null, error: 'Contact not found' });
    return reply.send({ data: res, error: null });
  });

  fastify.post('/v1/contacts', async (request, reply) => {
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    
    if (!body.firstName || !body.lastName) {
      return reply.code(400).send({ data: null, error: 'firstName and lastName are required' });
    }

    const orgId = integration.organizationId;
    const res = await withOrg(orgId, async (tx) => {
      const contact = await tx.contact.create({
        data: {
          organizationId: orgId,
          firstName: body.firstName,
          lastName: body.lastName,
          companyId: body.companyId || null,
          linkedin: body.linkedin || null,
          metadata: body.metadata || {},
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
        include: { phones: true, emails: true }
      });
      return contact;
    });
    return reply.code(201).send({ data: res, error: null });
  });

  fastify.put('/v1/contacts/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const body = request.body as any;

    if (body.firstName !== undefined && !body.firstName) {
      return reply.code(400).send({ data: null, error: 'firstName cannot be empty' });
    }
    if (body.lastName !== undefined && !body.lastName) {
      return reply.code(400).send({ data: null, error: 'lastName cannot be empty' });
    }

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.contact.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      return tx.contact.update({
        where: { id },
        data: {
          firstName: body.firstName !== undefined ? body.firstName : existing.firstName,
          lastName: body.lastName !== undefined ? body.lastName : existing.lastName,
          companyId: body.companyId !== undefined ? body.companyId : existing.companyId,
          linkedin: body.linkedin !== undefined ? body.linkedin : existing.linkedin,
          metadata: body.metadata !== undefined ? body.metadata : existing.metadata
        },
        include: { phones: true, emails: true }
      });
    });

    if (!res) return reply.code(404).send({ data: null, error: 'Contact not found' });
    return reply.send({ data: res, error: null });
  });

  fastify.get('/v1/contacts/:id/activities', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const query = request.query as any;
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const skip = (page - 1) * limit;

    const res = await withOrg(orgId, async (tx) => {
      const contact = await tx.contact.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!contact) return null;

      const where = {
        organizationId: orgId,
        contactId: id
      };

      const [activities, total] = await Promise.all([
        tx.activity.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.activity.count({ where })
      ]);

      return { activities, total, page, limit };
    });

    if (!res) return reply.code(404).send({ data: null, error: 'Contact not found' });
    
    return reply.send({ 
      data: res.activities, 
      error: null,
      meta: {
        total: res.total,
        page: res.page,
        limit: res.limit,
        totalPages: Math.ceil(res.total / res.limit)
      }
    });
  });

  fastify.delete('/v1/contacts/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(401).send({ error: 'Unauthorized' });
    const orgId = integration.organizationId;
    const { id } = request.params as any;

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.contact.findFirst({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null
        }
      });

      if (!existing) return null;

      return tx.contact.update({
        where: { id },
        data: {
          deletedAt: new Date()
        }
      });
    });

    if (!res) return reply.code(404).send({ data: null, error: 'Contact not found' });
    return reply.code(200).send({ data: { id: res.id, deletedAt: res.deletedAt }, error: null });
  });

  done();
}
