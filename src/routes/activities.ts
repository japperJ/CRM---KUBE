import type { FastifyInstance } from 'fastify';
import { withOrg } from '../utils/rls';
import { paginatedSuccess, success, error, notFound, unauthorized, HttpStatus } from '../utils/api-response';

export default function(fastify: FastifyInstance, opts: any, done: any) {
  fastify.get('/v1/activities', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const query = request.query as any;
    const type = query.type;
    const contactId = query.contactId;
    const userId = query.userId;
    const leadId = query.leadId;
    const opportunityId = query.opportunityId;
    const completed = query.completed;
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const skip = (page - 1) * limit;

    const res = await withOrg(orgId, async (tx) => {
      const where: any = {
        organizationId: orgId,
        ...(type ? { type } : {}),
        ...(contactId ? { contactId } : {}),
        ...(userId ? { userId } : {}),
        ...(leadId ? { leadId } : {}),
        ...(opportunityId ? { opportunityId } : {}),
        ...(completed === 'true' ? { completedAt: { not: null } } : {}),
        ...(completed === 'false' ? { completedAt: null } : {})
      };

      const [activities, total] = await Promise.all([
        tx.activity.findMany({
          where,
          include: { contact: true, lead: true, opportunity: true, user: { select: { id: true, name: true, email: true } } },
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.activity.count({ where })
      ]);

      return { activities, total, page, limit };
    });

    return reply.send(paginatedSuccess(res.activities, res.total, res.page, res.limit));
  });

  fastify.get('/v1/activities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.activity.findFirst({
        where: {
          id,
          organizationId: orgId
        },
        include: { contact: true, lead: true, opportunity: true, user: { select: { id: true, name: true, email: true } } }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Activity'));
    return reply.send(success(res));
  });

  fastify.post('/v1/activities', async (request, reply) => {
    const body = request.body as any;
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    
    if (!body.type) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('type is required'));
    }

    const orgId = integration.organizationId;
    const res = await withOrg(orgId, async (tx) => {
      if (body.contactId) {
        const contact = await tx.contact.findFirst({
          where: {
            id: body.contactId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!contact) {
          throw new Error('Contact not found');
        }
      }

      if (body.leadId) {
        const lead = await tx.lead.findFirst({
          where: {
            id: body.leadId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!lead) {
          throw new Error('Lead not found');
        }
      }

      if (body.opportunityId) {
        const opportunity = await tx.opportunity.findFirst({
          where: {
            id: body.opportunityId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!opportunity) {
          throw new Error('Opportunity not found');
        }
      }

      // set userId server-side to the authenticated user
      const requesterId = (integration as any).userId || null;
      const activity = await tx.activity.create({
        data: {
          organizationId: orgId,
          type: body.type,
          subject: body.subject || null,
          description: body.description || null,
          contactId: body.contactId || null,
          leadId: body.leadId || null,
          opportunityId: body.opportunityId || null,
          userId: requesterId,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          completedAt: body.completedAt ? new Date(body.completedAt) : null,
          metadata: body.metadata || {}
        },
        include: { contact: true, lead: true, opportunity: true, user: { select: { id: true, name: true, email: true } } }
      });
      return activity;
    });
    return reply.code(HttpStatus.CREATED).send(success(res));
  });

  fastify.patch('/v1/activities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const body = request.body as any;

    if (body.type !== undefined && !body.type) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('type cannot be empty'));
    }

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.activity.findFirst({
        where: {
          id,
          organizationId: orgId
        }
      });

      if (!existing) return null;

      // Prevent clearing completedAt once set: disallow reverting a completed activity back to pending
      if (existing.completedAt && body.completedAt === null) {
        return { error: 'Cannot set a completed activity back to pending' };
      }

      if (body.contactId !== undefined && body.contactId !== existing.contactId) {
        const contact = await tx.contact.findFirst({
          where: {
            id: body.contactId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!contact && body.contactId !== null) {
          throw new Error('Contact not found');
        }
      }

      if (body.leadId !== undefined && body.leadId !== existing.leadId) {
        const lead = await tx.lead.findFirst({
          where: {
            id: body.leadId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!lead && body.leadId !== null) {
          throw new Error('Lead not found');
        }
      }

      if (body.opportunityId !== undefined && body.opportunityId !== existing.opportunityId) {
        const opportunity = await tx.opportunity.findFirst({
          where: {
            id: body.opportunityId,
            organizationId: orgId,
            deletedAt: null
          }
        });
        if (!opportunity && body.opportunityId !== null) {
          throw new Error('Opportunity not found');
        }
      }

      return tx.activity.update({
        where: { id },
        data: {
          type: body.type !== undefined ? body.type : existing.type,
          subject: body.subject !== undefined ? body.subject : existing.subject,
          description: body.description !== undefined ? body.description : existing.description,
          contactId: body.contactId !== undefined ? body.contactId : existing.contactId,
          leadId: body.leadId !== undefined ? body.leadId : existing.leadId,
          opportunityId: body.opportunityId !== undefined ? body.opportunityId : existing.opportunityId,
          dueDate: body.dueDate !== undefined ? (body.dueDate ? new Date(body.dueDate) : null) : existing.dueDate,
          completedAt: body.completedAt !== undefined ? (body.completedAt ? new Date(body.completedAt) : null) : existing.completedAt,
          metadata: body.metadata !== undefined ? body.metadata : existing.metadata
        },
        include: { contact: true, lead: true, opportunity: true }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Activity'));
    if ((res as any).error) return reply.code(HttpStatus.BAD_REQUEST).send(error((res as any).error));
    return reply.send(success(res));
  });

  fastify.delete('/v1/activities/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.activity.findFirst({
        where: {
          id,
          organizationId: orgId
        }
      });

      if (!existing) return null;

      return tx.activity.delete({
        where: { id }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('Activity'));
    return reply.code(HttpStatus.OK).send(success({ id: res.id }));
  });

  done();
}
