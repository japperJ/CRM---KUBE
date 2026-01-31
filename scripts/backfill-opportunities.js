// scripts/backfill-opportunities.js
// Usage: ORG_ID=<org-id> node scripts/backfill-opportunities.js [--dry-run]

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run(orgId, dryRun = false) {
  console.log('Backfill start for org:', orgId, 'dryRun:', dryRun);
  const opportunities = await prisma.opportunity.findMany({
    where: { organizationId: orgId },
    select: { id: true }
  });

  for (const opp of opportunities) {
    const lastAct = await prisma.activity.findFirst({
      where: { opportunityId: opp.id, organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      select: { contactId: true, userId: true }
    });

    const update = {};
    if (lastAct?.contactId) update.contactId = lastAct.contactId;
    if (lastAct?.userId) update.ownerId = lastAct.userId;

    if (Object.keys(update).length > 0) {
      if (dryRun) {
        console.log('[dry-run] would update', opp.id, update);
      } else {
        await prisma.opportunity.update({
          where: { id: opp.id },
          data: update
        });
        console.log('Updated', opp.id, update);
      }
    }
  }

  console.log('Backfill finished');
}

(async () => {
  const orgId = process.env.ORG_ID;
  if (!orgId) {
    console.error('Set ORG_ID env var to run this script.');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  try {
    await run(orgId, dryRun);
  } catch (err) {
    console.error(err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
})();
