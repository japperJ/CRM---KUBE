// src/routes/reports.ts
import { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { withOrg } from '../utils/rls';
import { success, error, unauthorized, forbidden, HttpStatus } from '../utils/api-response';
import { cache } from '../utils/cache';

export default function (fastify: FastifyInstance, _opts: any, done: any) {
  fastify.get('/v1/reports/dashboard-metrics', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;

    const query = request.query as any;
    const startDate = query.startDate ? new Date(query.startDate) : undefined;
    const endDate = query.endDate ? new Date(query.endDate) : undefined;
    const ownerId = query.ownerId;
    const stage = query.stage;

    try {
      const res = await withOrg(orgId, async (tx) => {
        const whereBase: any = { organizationId: orgId, deletedAt: null };
        if (ownerId) whereBase.ownerId = ownerId;
        if (stage) whereBase.stage = stage;
        if (startDate || endDate) {
          whereBase.createdAt = {} as any;
          if (startDate) whereBase.createdAt.gte = startDate;
          if (endDate) whereBase.createdAt.lte = endDate;
        }

        const total = await tx.opportunity.count({ where: whereBase });

        const openWhere = { ...whereBase };
        openWhere.stage = { notIn: ['closed_won', 'closed_lost'] };
        const openCount = await tx.opportunity.count({ where: openWhere });

        const closedWonCount = await tx.opportunity.count({ where: { ...whereBase, stage: 'closed_won' } });
        const closedLostCount = await tx.opportunity.count({ where: { ...whereBase, stage: 'closed_lost' } });

        const pipelineAgg = await tx.opportunity.aggregate({
          where: { ...whereBase, value: { not: null }, NOT: { stage: 'closed_lost' } },
          _sum: { value: true }
        });

        const closedWonAgg = await tx.opportunity.aggregate({
          where: { ...whereBase, stage: 'closed_won', value: { not: null } },
          _sum: { value: true }
        });

        return {
          total,
          openCount,
          closedWonCount,
          closedLostCount,
          pipelineValue: pipelineAgg._sum.value ? String(pipelineAgg._sum.value) : '0',
          closedWonValue: closedWonAgg._sum.value ? String(closedWonAgg._sum.value) : '0'
        };
      });

      return reply.send(success(res));
    } catch (err: any) {
      fastify.log.error(err);
      return reply.code(HttpStatus.INTERNAL_ERROR).send(error('Internal server error'));
    }
  });

  // New: owner-scoped bundled dashboard for the authenticated user (uses integration.userId)
  fastify.get('/v1/reports/dashboard/mine', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    if (!integration.userId) return reply.code(HttpStatus.FORBIDDEN).send(forbidden());
    const orgId = integration.organizationId;
    const ownerId = integration.userId;

    const q = request.query as any;
    const start = q.startDate ? new Date(q.startDate) : new Date(new Date().setMonth(new Date().getMonth() - 11));
    const end = q.endDate ? new Date(q.endDate) : new Date();
    const limit = Math.min(parseInt(q.limit ?? '5', 10), 20);

    try {
      // Build a cache key scoped to env/org/user and range/limit so similar requests hit the cache
      const env = process.env.NODE_ENV || 'dev';
      const key = `dashboard:${env}:${orgId}:${ownerId}:start=${start.toISOString()}:end=${end.toISOString()}:limit=${limit}`;

      const res = await cache.getOrSet(key, async () => {
        return await withOrg(orgId, async (tx: Prisma.TransactionClient) => {
          // Metrics (owner-scoped)
          const whereBase: any = { organizationId: orgId, deletedAt: null, ownerId };

          const [total, openCount, closedWonCount, closedLostCount] = await Promise.all([
            tx.opportunity.count({ where: whereBase }),
            tx.opportunity.count({ where: { ...whereBase, stage: { notIn: ['closed_won', 'closed_lost'] } } }),
            tx.opportunity.count({ where: { ...whereBase, stage: 'closed_won' } }),
            tx.opportunity.count({ where: { ...whereBase, stage: 'closed_lost' } })
          ]);

          const pipelineAgg = await tx.opportunity.aggregate({ where: { ...whereBase, value: { not: null }, NOT: { stage: 'closed_lost' } }, _sum: { value: true } });
          const closedWonAgg = await tx.opportunity.aggregate({ where: { ...whereBase, stage: 'closed_won', value: { not: null } }, _sum: { value: true } });

          const metrics = {
            total,
            openCount,
            closedWonCount,
            closedLostCount,
            pipelineValue: pipelineAgg._sum.value ? String(pipelineAgg._sum.value) : '0',
            closedWonValue: closedWonAgg._sum.value ? String(closedWonAgg._sum.value) : '0'
          };

          // Timeseries (owner-scoped monthly buckets)
          const startMonth = new Date(start.getFullYear(), start.getMonth(), 1);
          const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
          const months: Array<{ start: Date; end: Date; label: string }> = [];
          const cursor = new Date(startMonth.getFullYear(), startMonth.getMonth(), 1);
          const last = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
          while (cursor <= last) {
            const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
            const next = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
            months.push({ start: monthStart, end: next, label: `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}` });
            cursor.setMonth(cursor.getMonth() + 1);
          }

          const timeseriesOut: Array<any> = [];
          for (const m of months) {
            const createdWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end }, ownerId };
            const createdCount = await tx.opportunity.count({ where: createdWhere });
            const createdAggWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end }, value: { not: null }, ownerId };
            const createdAgg: any = await tx.opportunity.aggregate({ where: createdAggWhere, _sum: { value: true } });

            const wonWhereBase: any = {
              organizationId: orgId,
              deletedAt: null,
              stage: 'closed_won',
              OR: [
                { closeDate: { gte: m.start, lt: m.end } },
                { AND: [{ closeDate: null }, { createdAt: { gte: m.start, lt: m.end } }] }
              ],
              ownerId
            };
            const wonCount = await tx.opportunity.count({ where: wonWhereBase });
            const wonAggWhere: any = { ...wonWhereBase, value: { not: null } };
            const wonAgg: any = await tx.opportunity.aggregate({ where: wonAggWhere, _sum: { value: true } });

            timeseriesOut.push({
              month: m.label,
              created_count: String(createdCount),
              created_value: String(createdAgg._sum.value || 0),
              won_count: String(wonCount),
              won_value: String(wonAgg._sum.value || 0)
            });
          }

          // Recent activities (owner-scoped)
          const activities = await tx.activity.findMany({
            where: { organizationId: orgId, userId: ownerId },
            include: { contact: true, opportunity: true, user: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
            take: limit
          });

          return { metrics, timeseries: timeseriesOut, recentActivities: activities };
        });
      }, { ttl: 10 }); // short TTL to keep data fresh and reduce DB pressure

      return reply.send(success(res));
    } catch (err: any) {
      fastify.log.error(err);
      return reply.code(HttpStatus.INTERNAL_ERROR).send(error('Internal server error'));
    }
  });

  // Bundled dashboard endpoint: returns metrics, timeseries and recent activities/opportunities in one response
  fastify.get('/v1/reports/dashboard', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;

    const q = request.query as any;
    const start = q.startDate ? new Date(q.startDate) : new Date(new Date().setMonth(new Date().getMonth() - 11));
    const end = q.endDate ? new Date(q.endDate) : new Date();
    const ownerId = q.ownerId;
    // global bundled endpoint must not be used with ownerId — clients should call /v1/reports/dashboard/mine
    if (ownerId) {
      return reply.code(HttpStatus.BAD_REQUEST).send(error('ownerId is not allowed on this endpoint; use /v1/reports/dashboard/mine'));
    }
    const limit = Math.min(parseInt(q.limit ?? '5', 10), 20);

    try {
      const res = await withOrg(orgId, async (tx: Prisma.TransactionClient) => {
        // Metrics (reuse logic from dashboard-metrics)
        const whereBase: any = { organizationId: orgId, deletedAt: null };
        if (ownerId) whereBase.ownerId = ownerId;

        const [total, openCount, closedWonCount, closedLostCount] = await Promise.all([
          tx.opportunity.count({ where: whereBase }),
          tx.opportunity.count({ where: { ...whereBase, stage: { notIn: ['closed_won', 'closed_lost'] } } }),
          tx.opportunity.count({ where: { ...whereBase, stage: 'closed_won' } }),
          tx.opportunity.count({ where: { ...whereBase, stage: 'closed_lost' } })
        ]);

        const pipelineAgg = await tx.opportunity.aggregate({ where: { ...whereBase, value: { not: null }, NOT: { stage: 'closed_lost' } }, _sum: { value: true } });
        const closedWonAgg = await tx.opportunity.aggregate({ where: { ...whereBase, stage: 'closed_won', value: { not: null } }, _sum: { value: true } });

        const metrics = {
          total,
          openCount,
          closedWonCount,
          closedLostCount,
          pipelineValue: pipelineAgg._sum.value ? String(pipelineAgg._sum.value) : '0',
          closedWonValue: closedWonAgg._sum.value ? String(closedWonAgg._sum.value) : '0'
        };

        // Timeseries (reuse opportunities-timeseries logic for monthly buckets)
        const startMonth = new Date(start.getFullYear(), start.getMonth(), 1);
        const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
        const months: Array<{ start: Date; end: Date; label: string }> = [];
        const cursor = new Date(startMonth.getFullYear(), startMonth.getMonth(), 1);
        const last = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
        while (cursor <= last) {
          const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
          const next = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
          months.push({ start: monthStart, end: next, label: `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}` });
          cursor.setMonth(cursor.getMonth() + 1);
        }

        const timeseriesOut: Array<any> = [];
        for (const m of months) {
          const createdWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end } };
          if (ownerId) createdWhere.ownerId = ownerId;
          const createdCount = await tx.opportunity.count({ where: createdWhere });
          const createdAggWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end }, value: { not: null } };
          if (ownerId) createdAggWhere.ownerId = ownerId;
          const createdAgg: any = await tx.opportunity.aggregate({ where: createdAggWhere, _sum: { value: true } });

          const wonWhereBase: any = {
            organizationId: orgId,
            deletedAt: null,
            stage: 'closed_won',
            OR: [
              { closeDate: { gte: m.start, lt: m.end } },
              { AND: [{ closeDate: null }, { createdAt: { gte: m.start, lt: m.end } }] }
            ]
          };
          if (ownerId) wonWhereBase.ownerId = ownerId;
          const wonCount = await tx.opportunity.count({ where: wonWhereBase });
          const wonAggWhere: any = { ...wonWhereBase, value: { not: null } };
          const wonAgg: any = await tx.opportunity.aggregate({ where: wonAggWhere, _sum: { value: true } });

          timeseriesOut.push({
            month: m.label,
            created_count: String(createdCount),
            created_value: String(createdAgg._sum.value || 0),
            won_count: String(wonCount),
            won_value: String(wonAgg._sum.value || 0)
          });
        }

        // Recent activities
        const activities = await tx.activity.findMany({
          where: { organizationId: orgId, ...(ownerId ? { userId: ownerId } : {}) },
          include: { contact: true, opportunity: true, user: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
          take: limit
        });

        return { metrics, timeseries: timeseriesOut, recentActivities: activities };
      });

      return reply.send(success(res));
    } catch (err: any) {
      fastify.log.error(err);
      return reply.code(HttpStatus.INTERNAL_ERROR).send(error('Internal server error'));
    }
  });

  fastify.get('/v1/reports/opportunities-timeseries', async (request, reply) => {
    const integration = (request as any).integration;
    if (!integration) return reply.code(HttpStatus.UNAUTHORIZED).send(unauthorized());
    const orgId = integration.organizationId;

    const q = request.query as any;
    const start = q.startDate ? new Date(q.startDate) : new Date(new Date().setMonth(new Date().getMonth() - 11));
    const end = q.endDate ? new Date(q.endDate) : new Date();
    const ownerId = q.ownerId;
    // debug: log requested granularity and raw query
    fastify.log.info({ requestedGranularity: q.granularity, rawQuery: q }, 'opportunities-timeseries requested');
    // normalize granularity (be permissive in parsing)
    const rawGranularity = (q.granularity || '').toString().trim().toLowerCase();
    const granularity = rawGranularity === 'day' ? 'day' : 'month';
    // expose resolved branch in logs and response header for easier diagnosis (temporary)
    fastify.log.info({ rawGranularity, granularity, start: start?.toISOString?.(), end: end?.toISOString?.(), ownerId: ownerId || null }, 'opportunities-timeseries params');
    // show chosen granularity to clients for debugging
    reply.header('X-Timeseries-Granularity', granularity);

    try {
      const rows = await withOrg(orgId, async (tx: Prisma.TransactionClient) => {
        // daily granularity (per-day buckets) — limited to 31 days
        if (granularity === 'day') {
          // Use UTC day boundaries to avoid timezone shifts when clients send date strings with timezones
          const startDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
          const endDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
          const msPerDay = 24 * 60 * 60 * 1000;
          const daysCount = Math.floor((endDay.getTime() - startDay.getTime()) / msPerDay) + 1;
          if (daysCount > 31) {
            throw new Error('day range too large');
          }

          const days: Array<{ start: Date; end: Date; label: string }> = [];
          for (let i = 0; i < daysCount; i++) {
            const dStart = new Date(startDay.getTime() + i * msPerDay);
            const dEnd = new Date(startDay.getTime() + (i + 1) * msPerDay);
            const label = `${dStart.getUTCFullYear()}-${String(dStart.getUTCMonth() + 1).padStart(2, '0')}-${String(dStart.getUTCDate()).padStart(2, '0')}`;
            days.push({ start: dStart, end: dEnd, label });
          }

          // detailed debug log for daily branch (UTC-normalized)
          fastify.log.info({ granularity: 'day', startDay: startDay.toISOString(), endDay: endDay.toISOString(), daysCount, firstDay: days[0]?.label, lastDay: days[days.length - 1]?.label }, 'opportunities-timeseries daily-branch');

          const out: Array<any> = [];
          for (const d of days) {
            const createdWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: d.start, lt: d.end } };
            if (ownerId) createdWhere.ownerId = ownerId;
            const createdCount = await tx.opportunity.count({ where: createdWhere });
            const createdAggWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: d.start, lt: d.end }, value: { not: null } };
            if (ownerId) createdAggWhere.ownerId = ownerId;
            const createdAgg: any = await tx.opportunity.aggregate({ where: createdAggWhere, _sum: { value: true } });

            const wonWhereBase: any = {
              organizationId: orgId,
              deletedAt: null,
              stage: 'closed_won',
              OR: [
                { closeDate: { gte: d.start, lt: d.end } },
                { AND: [{ closeDate: null }, { createdAt: { gte: d.start, lt: d.end } }] }
              ]
            };
            if (ownerId) wonWhereBase.ownerId = ownerId;
            const wonCount = await tx.opportunity.count({ where: wonWhereBase });
            const wonAggWhere: any = { ...wonWhereBase, value: { not: null } };
            const wonAgg: any = await tx.opportunity.aggregate({ where: wonAggWhere, _sum: { value: true } });

            out.push({
              month: d.label,
              created_count: String(createdCount),
              created_value: String(createdAgg._sum.value || 0),
              won_count: String(wonCount),
              won_value: String(wonAgg._sum.value || 0)
            });
          }

          // log result size for daily branch
          fastify.log.info({ granularity: 'day', outLength: out.length, sampleFirst: out[0], sampleLast: out[out.length - 1] }, 'opportunities-timeseries daily-result');

          return out;
        }

        // default: monthly buckets
        const startMonth = new Date(start.getFullYear(), start.getMonth(), 1);
        const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
        const months: Array<{ start: Date; end: Date; label: string }> = [];
        const cursor = new Date(startMonth.getFullYear(), startMonth.getMonth(), 1);
        const last = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
        while (cursor <= last) {
          const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
          const next = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
          months.push({ start: monthStart, end: next, label: `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}` });
          cursor.setMonth(cursor.getMonth() + 1);
        }

        const out: Array<any> = [];
        for (const m of months) {
          // created in month
          const createdWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end } };
          if (ownerId) createdWhere.ownerId = ownerId;
          const createdCount = await tx.opportunity.count({ where: createdWhere });
          const createdAggWhere: any = { organizationId: orgId, deletedAt: null, createdAt: { gte: m.start, lt: m.end }, value: { not: null } };
          if (ownerId) createdAggWhere.ownerId = ownerId;
          const createdAgg: any = await tx.opportunity.aggregate({ where: createdAggWhere, _sum: { value: true } });
          // won in month: prefer closeDate bucket, but also include closed_won items with no closeDate that were created in the month
          const wonWhereBase: any = {
            organizationId: orgId,
            deletedAt: null,
            stage: 'closed_won',
            OR: [
              { closeDate: { gte: m.start, lt: m.end } },
              { AND: [{ closeDate: null }, { createdAt: { gte: m.start, lt: m.end } }] }
            ]
          };
          if (ownerId) wonWhereBase.ownerId = ownerId;
          const wonCount = await tx.opportunity.count({ where: wonWhereBase });
          const wonAggWhere: any = { ...wonWhereBase, value: { not: null } };
          const wonAgg: any = await tx.opportunity.aggregate({ where: wonAggWhere, _sum: { value: true } });

          out.push({
            month: m.label,
            created_count: String(createdCount),
            created_value: String(createdAgg._sum.value || 0),
            won_count: String(wonCount),
            won_value: String(wonAgg._sum.value || 0)
          });
        }

        // monthly branch debug
        fastify.log.info({ granularity: 'month', monthsCount: months.length, firstMonth: months[0]?.label, lastMonth: months[months.length - 1]?.label, outLength: out.length }, 'opportunities-timeseries monthly-result');

        return out;
      });

      return reply.send(success(rows));
    } catch (err: any) {
      // signal bad request when day range too large
      if (String(err).includes('day range too large')) {
        return reply.code(HttpStatus.BAD_REQUEST).send(error('day granularity range cannot exceed 31 days'));
      }
      fastify.log.error(err);
      return reply.code(HttpStatus.INTERNAL_ERROR).send(error('Internal server error'));
    }
  });

  done();
}
