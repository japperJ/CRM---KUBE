BEGIN;
-- Disable Row-Level Security on all tables (policies block ALTER COLUMN TYPE)
DO $$ DECLARE r record; BEGIN FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP EXECUTE format('ALTER TABLE %I.%I DISABLE ROW LEVEL SECURITY', r.schemaname, r.tablename); END LOOP; END $$;

-- Drop all foreign key constraints
DO $$ DECLARE r record; BEGIN FOR r IN SELECT conrelid::regclass::text AS table_name, conname FROM pg_constraint WHERE contype='f' LOOP EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.table_name, r.conname); END LOOP; END $$;

-- Convert primary key and common FK columns to uuid
ALTER TABLE "Organization" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "User" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "User" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "APIKey" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "APIKey" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Company" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Company" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "CompanyEmail" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "CompanyEmail" ALTER COLUMN "companyId" TYPE uuid USING ("companyId")::uuid;
ALTER TABLE "CompanyEmail" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "CompanyPhone" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "CompanyPhone" ALTER COLUMN "companyId" TYPE uuid USING ("companyId")::uuid;
ALTER TABLE "CompanyPhone" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Contact" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Contact" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Contact" ALTER COLUMN "companyId" TYPE uuid USING ("companyId")::uuid;
ALTER TABLE "PhoneNumber" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "PhoneNumber" ALTER COLUMN "contactId" TYPE uuid USING ("contactId")::uuid;
ALTER TABLE "PhoneNumber" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Email" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Email" ALTER COLUMN "contactId" TYPE uuid USING ("contactId")::uuid;
ALTER TABLE "Email" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Lead" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Lead" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Lead" ALTER COLUMN "contactId" TYPE uuid USING ("contactId")::uuid;
ALTER TABLE "Opportunity" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Opportunity" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Opportunity" ALTER COLUMN "accountId" TYPE uuid USING ("accountId")::uuid;
ALTER TABLE "Activity" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Activity" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Activity" ALTER COLUMN "contactId" TYPE uuid USING ("contactId")::uuid;
ALTER TABLE "Activity" ALTER COLUMN "leadId" TYPE uuid USING ("leadId")::uuid;
ALTER TABLE "Activity" ALTER COLUMN "opportunityId" TYPE uuid USING ("opportunityId")::uuid;
ALTER TABLE "Note" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "Note" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "Note" ALTER COLUMN "contactId" TYPE uuid USING ("contactId")::uuid;
ALTER TABLE "Note" ALTER COLUMN "accountId" TYPE uuid USING ("accountId")::uuid;
ALTER TABLE "Note" ALTER COLUMN "leadId" TYPE uuid USING ("leadId")::uuid;
ALTER TABLE "Note" ALTER COLUMN "opportunityId" TYPE uuid USING ("opportunityId")::uuid;
ALTER TABLE "WebhookSubscription" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "WebhookSubscription" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "WebhookEvent" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "WebhookEvent" ALTER COLUMN "subscriptionId" TYPE uuid USING ("subscriptionId")::uuid;
ALTER TABLE "WebhookEvent" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "WebhookDeliveryLog" ALTER COLUMN "id" TYPE uuid USING ("id")::uuid;
ALTER TABLE "WebhookDeliveryLog" ALTER COLUMN "organizationId" TYPE uuid USING ("organizationId")::uuid;
ALTER TABLE "WebhookDeliveryLog" ALTER COLUMN "webhookEventId" TYPE uuid USING ("webhookEventId")::uuid;

COMMIT;
