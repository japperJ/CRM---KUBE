// src/routes/users.ts
import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { paginatedSuccess, success, error, notFound, unauthorized, forbidden, HttpStatus } from '../utils/api-response';
import { createAuditLogger } from '../utils/audit';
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
  fastify.get('/v1/users', async (request, reply) => {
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
        ...(q ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { name: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q } }
          ]
        } : {})
      };

      const [users, total] = await Promise.all([
        tx.user.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' }
        }),
        tx.user.count({ where })
      ]);

      return { users, total, page, limit };
    });

    return reply.send(paginatedSuccess(res.users, res.total, res.page, res.limit));
  });

  fastify.get('/v1/users/me', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    if (!integration.userId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    
    const orgId = integration.organizationId;
    const userId = integration.userId;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.user.findFirst({
        where: {
          id: userId,
          organizationId: orgId
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          createdAt: true,
          organizationId: true
        }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('User'));
    return reply.send(success(res));
  });

  fastify.get('/v1/users/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    
    const res = await withOrg(orgId, async (tx) => {
      return tx.user.findFirst({
        where: {
          id,
          organizationId: orgId
        }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('User'));
    return reply.send(success(res));
  });

  fastify.put('/v1/users/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;
    const body = request.body as any;

    // If a password change is requested, ensure the caller is allowed to do so.
    if (body.password !== undefined && body.password !== null && body.password !== '') {
      const requesterId = (integration as any).userId;
      if (!requesterId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());

      const requester = await prisma.user.findUnique({ where: { id: requesterId } });
      if (!requester) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
      if (requester.organizationId !== orgId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());

      // only admins can change other users' passwords
      if (requester.role !== 'admin' && requesterId !== id) {
        return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
      }
    }

    // Verify requester permissions: only admins or the user themself can update user records
    const requesterId = (integration as any).userId;
    if (!requesterId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    if (requester.organizationId !== orgId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    if (requester.role !== 'admin' && requesterId !== id) {
      return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    }

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.user.findFirst({
        where: {
          id,
          organizationId: orgId
        }
      });

      if (!existing) return null;

      const updateData: any = {
        name: body.name !== undefined ? body.name : existing.name,
        phone: body.phone !== undefined ? body.phone : existing.phone
      };

      // only admins may change roles
      if (body.role !== undefined) {
        const requesterId = (integration as any).userId;
        const requester = await prisma.user.findUnique({ where: { id: requesterId } });
        if (!requester || requester.role !== 'admin') {
          throw new Error('Forbidden');
        }
        if (body.role === 'admin') updateData.role = 'admin';
        else updateData.role = 'user';
      }

      if (body.password !== undefined && body.password !== null && body.password !== '') {
        // hash the new password before storing
        const hashed = await bcrypt.hash(body.password, 10);
        updateData.hashedPassword = hashed;
      }

      return tx.user.update({
        where: { id },
        data: updateData
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('User'));
    return reply.send(success(res));
  });

  fastify.delete('/v1/users/:id', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;
    const { id } = request.params as any;

    // Only admins may delete users
    const requesterId = (integration as any).userId;
    if (!requesterId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    if (requester.organizationId !== orgId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    if (requester.role !== 'admin') return reply.code(HttpStatus.FORBIDDEN).send(forbidden());

    // Prevent admins from deleting their own account to avoid accidental lockout
    if (requesterId === id) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('Cannot delete your own user account'));
    }

    // prepare audit logger
    const audit = createAuditLogger(orgId, { ip: (request as any).ip, headers: request.headers as any });

    const res = await withOrg(orgId, async (tx) => {
      const existing = await tx.user.findFirst({
        where: {
          id,
          organizationId: orgId
        }
      });

      if (!existing) return null;

      // create audit entry before deleting
      try {
        await audit.log('USER_DELETED', 'User', id, { email: existing.email || null, role: existing.role || null }, requesterId);
      } catch (err) {
        // continue even if audit logging fails; we still attempt to delete
      }

      return tx.user.delete({
        where: { id }
      });
    });

    if (!res) return reply.code(HttpStatus.NOT_FOUND).send(notFound('User'));
    return reply.code(HttpStatus.OK).send(success({ id: res.id }));
  });

  done();
}
