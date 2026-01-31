-- Add nullable relation columns for Opportunity and Activity
-- Nullable-first migration: add columns, create indexes. Foreign keys can be added later after backfill.

ALTER TABLE "Opportunity"
  ADD COLUMN IF NOT EXISTS "contactId" text;

ALTER TABLE "Opportunity"
  ADD COLUMN IF NOT EXISTS "ownerId" text;

ALTER TABLE "Activity"
  ADD COLUMN IF NOT EXISTS "userId" text;

-- Indexes to match Prisma schema
CREATE INDEX IF NOT EXISTS "idx_opportunity_contactId" ON "Opportunity" ("contactId");
CREATE INDEX IF NOT EXISTS "idx_opportunity_ownerId" ON "Opportunity" ("ownerId");
CREATE INDEX IF NOT EXISTS "idx_activity_userId" ON "Activity" ("userId");
