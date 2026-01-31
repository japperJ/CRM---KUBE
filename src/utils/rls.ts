import type { Prisma } from '@prisma/client';
import prisma from './prisma';

const ORG_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withOrg<T>(orgId: string, handler: (tx: Prisma.TransactionClient) => Promise<T>) {
  if (!ORG_ID_REGEX.test(orgId)) {
    throw new Error('Invalid organization ID');
  }

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // NOTE: Postgres does not allow parameter placeholders in `SET LOCAL ... = $1`.
    // Use `set_config` instead (same transactional scoping when `is_local=true`).
    await tx.$queryRaw`SELECT set_config('app.current_org', ${orgId}, true);`;
    return handler(tx);
  });
}
