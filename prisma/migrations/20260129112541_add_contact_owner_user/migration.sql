-- Conditionally rename foreign key constraints and indexes if they exist (safe for differing DB states)
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_activity_user') THEN
		ALTER TABLE "Activity" RENAME CONSTRAINT "fk_activity_user" TO "Activity_userId_fkey";
	END IF;
	IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_opportunity_contact') THEN
		ALTER TABLE "Opportunity" RENAME CONSTRAINT "fk_opportunity_contact" TO "Opportunity_contactId_fkey";
	END IF;
	IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_opportunity_owner') THEN
		ALTER TABLE "Opportunity" RENAME CONSTRAINT "fk_opportunity_owner" TO "Opportunity_ownerId_fkey";
	END IF;

	IF EXISTS (SELECT 1 FROM pg_class WHERE relkind = 'i' AND relname = 'idx_activity_userId') THEN
		ALTER INDEX "idx_activity_userId" RENAME TO "Activity_userId_idx";
	END IF;
	IF EXISTS (SELECT 1 FROM pg_class WHERE relkind = 'i' AND relname = 'idx_opportunity_contactId') THEN
		ALTER INDEX "idx_opportunity_contactId" RENAME TO "Opportunity_contactId_idx";
	END IF;
	IF EXISTS (SELECT 1 FROM pg_class WHERE relkind = 'i' AND relname = 'idx_opportunity_ownerId') THEN
		ALTER INDEX "idx_opportunity_ownerId" RENAME TO "Opportunity_ownerId_idx";
	END IF;
END$$;
