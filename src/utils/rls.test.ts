import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { withOrg } from './rls';

const prisma = new PrismaClient();

describe('RLS Helpers', () => {
  let testOrgId: string;
  let secondOrgId: string;

  beforeAll(async () => {
    // Create test organizations
    const org1 = await prisma.organization.create({
      data: { name: 'Test Org 1' }
    });
    testOrgId = org1.id;

    const org2 = await prisma.organization.create({
      data: { name: 'Test Org 2' }
    });
    secondOrgId = org2.id;

    // Create test contacts in both orgs
    await prisma.contact.create({
      data: {
        organizationId: testOrgId,
        firstName: 'John',
        lastName: 'Doe'
      }
    });

    await prisma.contact.create({
      data: {
        organizationId: secondOrgId,
        firstName: 'Jane',
        lastName: 'Smith'
      }
    });
  });

  afterAll(async () => {
    // Cleanup
    await prisma.contact.deleteMany({
      where: { organizationId: { in: [testOrgId, secondOrgId] } }
    });
    await prisma.organization.deleteMany({
      where: { id: { in: [testOrgId, secondOrgId] } }
    });
    await prisma.$disconnect();
  });

  describe('withOrg', () => {
    it('should execute handler with organization context', async () => {
      const result = await withOrg(testOrgId, async (tx) => {
        const contacts = await tx.contact.findMany();
        return contacts;
      });

      expect(result).toHaveLength(1);
      expect(result[0].firstName).toBe('John');
    });

    it('should isolate data between organizations', async () => {
      // First org should only see their contact
      const org1Contacts = await withOrg(testOrgId, async (tx) => {
        return tx.contact.findMany();
      });

      expect(org1Contacts).toHaveLength(1);
      expect(org1Contacts[0].firstName).toBe('John');

      // Second org should only see their contact
      const org2Contacts = await withOrg(secondOrgId, async (tx) => {
        return tx.contact.findMany();
      });

      expect(org2Contacts).toHaveLength(1);
      expect(org2Contacts[0].firstName).toBe('Jane');
    });

    it('should reject invalid organization IDs', async () => {
      const invalidOrgId = 'invalid-id';

      await expect(
        withOrg(invalidOrgId, async (tx) => {
          return tx.contact.findMany();
        })
      ).rejects.toThrow('Invalid organization ID');
    });

    it('should reject malformed UUIDs', async () => {
      const malformedIds = [
        'not-a-uuid',
        '12345',
        'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
        ''
      ];

      for (const id of malformedIds) {
        await expect(
          withOrg(id, async (tx) => {
            return tx.contact.findMany();
          })
        ).rejects.toThrow('Invalid organization ID');
      }
    });

    it('should allow valid UUID format', async () => {
      const validId = '550e8400-e29b-41d4-a716-446655440000';

      // Should not throw for valid format (even if org doesn't exist)
      // The database will handle the non-existent org case
      await expect(
        withOrg(validId, async (tx) => {
          return tx.contact.findMany();
        })
      ).resolves.toBeDefined();
    });

    it('should handle transaction rollback on error', async () => {
      const initialCount = await withOrg(testOrgId, async (tx) => {
        return tx.contact.count();
      });

      try {
        await withOrg(testOrgId, async (tx) => {
          // Create a contact
          await tx.contact.create({
            data: {
              organizationId: testOrgId,
              firstName: 'Temp',
              lastName: 'Contact'
            }
          });

          // Then throw an error
          throw new Error('Intentional error');
        });
      } catch (e) {
        // Expected
      }

      // Verify count hasn't changed (transaction rolled back)
      const finalCount = await withOrg(testOrgId, async (tx) => {
        return tx.contact.count();
      });

      expect(finalCount).toBe(initialCount);
    });

    it('should support nested transactions', async () => {
      const result = await withOrg(testOrgId, async (tx) => {
        const contact = await tx.contact.create({
          data: {
            organizationId: testOrgId,
            firstName: 'Nested',
            lastName: 'Test'
          }
        });

        // Nested query
        const count = await tx.contact.count();

        return { contact, count };
      });

      expect(result.contact.firstName).toBe('Nested');
      expect(result.count).toBeGreaterThan(0);

      // Cleanup
      await prisma.contact.delete({
        where: { id: result.contact.id }
      });
    });
  });
});
