// seed.js
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function main() {
  // Use a fixed organization ID for consistency
  const orgId = '00000000-0000-0000-0000-000000000001';
  
  // Delete existing data if present (delete children first to avoid FK constraints)
  // remove dependent child resources first (emails/phones before contacts/companies)
  await prisma.activity.deleteMany({ where: { organizationId: orgId } });
  await prisma.opportunity.deleteMany({ where: { organizationId: orgId } });
  await prisma.note.deleteMany({ where: { organizationId: orgId } });
  await prisma.email.deleteMany({ where: { organizationId: orgId } });
  await prisma.phoneNumber.deleteMany({ where: { organizationId: orgId } });
  await prisma.companyEmail.deleteMany({ where: { organizationId: orgId } });
  await prisma.companyPhone.deleteMany({ where: { organizationId: orgId } });
  await prisma.contact.deleteMany({ where: { organizationId: orgId } });
  await prisma.company.deleteMany({ where: { organizationId: orgId } });
  await prisma.aPIKey.deleteMany({ where: { organizationId: orgId } });
  await prisma.user.deleteMany({ where: { organizationId: orgId } });
  await prisma.organization.deleteMany({ where: { id: orgId } });
  
  const org = await prisma.organization.create({ 
    data: { 
      id: orgId,
      name: 'Acme Org' 
    } 
  });
  
  // Create test user for login
  const userPassword = 'Admin123!';
  const hashedPassword = await bcrypt.hash(userPassword, 10);
  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      email: 'admin@crm.local',
      hashedPassword,
      name: 'Admin User',
      role: 'admin'
    }
  });
  
  const rawKey = 'sk_test_mysecret';
  const hashed = await bcrypt.hash(rawKey, 10);
  const prefix = (() => {
    const cleaned = rawKey.trim();
    const segments = cleaned.split('_');
    if (segments.length >= 2) {
      return `${segments[0]}_${segments[1]}`;
    }
    return cleaned.slice(0, 12);
  })();
  // Prisma client generated model is named `aPIKey` (from schema model `APIKey`)
  await prisma.aPIKey.create({
    data: {
      organizationId: org.id,
      name: 'pbx-1 key',
      hashedSecret: hashed,
      last4: rawKey.slice(-4),
      prefix,
      scopes: ['lookup:read','events:write']
    }
  });
  
  // Create example company, contact, opportunity and activity for demo
  const company = await prisma.company.create({
    data: {
      organizationId: org.id,
      name: 'Acme Widgets'
    }
  });

  const contact = await prisma.contact.create({
    data: {
      organizationId: org.id,
      firstName: 'Jane',
      lastName: 'Doe',
      companyId: company.id
    }
  });

  const opportunity = await prisma.opportunity.create({
    data: {
      organizationId: org.id,
      accountId: company.id,
      name: 'Seeded Deal',
      description: 'Example seeded opportunity',
      ownerId: user.id,
      contactId: contact.id,
      value: 10000
    }
  });

  await prisma.activity.create({
    data: {
      organizationId: org.id,
      type: 'call',
      subject: 'Intro call',
      contactId: contact.id,
      opportunityId: opportunity.id,
      userId: user.id,
      metadata: {}
    }
  });

  // Create one opportunity per day for the previous calendar month so the "Last month" chart can be tested
  async function seedLastMonthDeals({ orgId, accountId, contactId, ownerId }) {
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonthIndex = now.getUTCMonth(); // 0-indexed (0=Jan)

    // Compute previous month (handle January -> December rollover)
    const prevMonthDate = new Date(Date.UTC(currentYear, currentMonthIndex - 1, 1));
    const prevYear = prevMonthDate.getUTCFullYear();
    const prevMonthIndex = prevMonthDate.getUTCMonth();

    // days in previous month
    const daysInPrevMonth = new Date(prevYear, prevMonthIndex + 1, 0).getUTCDate();

    let createdCount = 0;
    for (let d = 1; d <= daysInPrevMonth; d++) {
      const createdAt = new Date(Date.UTC(prevYear, prevMonthIndex, d, 12, 0, 0));
      await prisma.opportunity.create({
        data: {
          organizationId: orgId,
          accountId,
          name: `Seed Deal ${prevYear}-${String(prevMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
          ownerId,
          contactId,
          value: 100 + d,
          createdAt
        }
      });
      createdCount++;
    }
    return createdCount;
  }

  const createdLastMonthCount = await seedLastMonthDeals({ orgId: org.id, accountId: company.id, contactId: contact.id, ownerId: user.id });
  console.log(`Created ${createdLastMonthCount} opportunities for last month to help tests`);

  console.log('orgId:', org.id, 'user:', user.email, 'apiKey(raw):', rawKey);
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
