const { PrismaClient } = require('@prisma/client');
(async () => {
  const prisma = new PrismaClient();
  try {
    console.log('Creating organization_slugs table if not exists...');
    await prisma.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS organization_slugs (slug text PRIMARY KEY, organization_id text NOT NULL)');

    const orgs = await prisma.organization.findMany();
    console.log('Found orgs:', orgs.length);
    for (const org of orgs) {
      const base = String(org.name || org.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 128);
      let candidate = base;
      let suffix = 0;
      while (true) {
        await prisma.$executeRaw`INSERT INTO organization_slugs (slug, organization_id) VALUES (${candidate}, ${org.id}) ON CONFLICT (slug) DO NOTHING`;
        const rows = await prisma.$queryRaw`SELECT organization_id FROM organization_slugs WHERE slug = ${candidate} LIMIT 1`;
        if (rows.length > 0 && rows[0].organization_id === org.id) break;
        suffix += 1;
        candidate = `${base}-${suffix}`;
      }
    }

    const rows = await prisma.$queryRawUnsafe('SELECT * FROM organization_slugs');
    console.log('Mappings:', rows);
  } catch (err) {
    console.error('Backfill error:', err);
  } finally {
    await prisma.$disconnect();
  }
})();
