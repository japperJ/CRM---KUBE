-- prisma/migrations/20260129120000_add_contact_owner_user/migration.sql
-- Adds nullable contactId and ownerId to Opportunity and userId to Activity

ALTER TABLE "Opportunity"
  ADD COLUMN IF NOT EXISTS "contactId" text,
  ADD COLUMN IF NOT EXISTS "ownerId" text;

CREATE INDEX IF NOT EXISTS "idx_opportunity_contactId" ON "Opportunity" ("contactId");
CREATE INDEX IF NOT EXISTS "idx_opportunity_ownerId" ON "Opportunity" ("ownerId");

ALTER TABLE "Activity"
  ADD COLUMN IF NOT EXISTS "userId" text;

CREATE INDEX IF NOT EXISTS "idx_activity_userId" ON "Activity" ("userId");

-- Add FK constraints (nullable; ON DELETE SET NULL)
ALTER TABLE "Opportunity"
  ADD CONSTRAINT "fk_opportunity_contact" FOREIGN KEY ("contactId") REFERENCES "Contact" (id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Opportunity"
  ADD CONSTRAINT "fk_opportunity_owner" FOREIGN KEY ("ownerId") REFERENCES "User" (id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Activity"
  ADD CONSTRAINT "fk_activity_user" FOREIGN KEY ("userId") REFERENCES "User" (id) ON DELETE SET NULL ON UPDATE CASCADE;
