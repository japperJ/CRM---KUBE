-- db/migrations/0001_rls_and_indexes.sql
-- Run AFTER prisma migrate to add extension, trigram indexes, partial unique indexes, and enable RLS+policies.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_phonenumber_normalized ON "PhoneNumber"("normalized");
CREATE INDEX IF NOT EXISTS idx_phonenumber_org_normalized ON "PhoneNumber"("organizationId", "normalized");

CREATE INDEX IF NOT EXISTS idx_phonenumber_digits_trgm ON "PhoneNumber" USING gin ("digitsOnly" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_phonenumber_org_digits_trgm ON "PhoneNumber" USING gin ("digitsOnly" gin_trgm_ops) WHERE "organizationId" IS NOT NULL;

-- Prevent duplicate normalized phone per org (when normalized present)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_org_normalized_phone ON "PhoneNumber"("organizationId", "normalized") WHERE "normalized" IS NOT NULL;

-- Enable RLS on business tables and add simple policies.
ALTER TABLE "Contact" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contact_org_policy ON "Contact"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "PhoneNumber" ENABLE ROW LEVEL SECURITY;
CREATE POLICY phonenumber_org_policy ON "PhoneNumber"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_org_policy ON "Company"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "IncomingCallEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY incomingcallevent_org_policy ON "IncomingCallEvent"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "WebhookSubscription" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhooksubscription_org_policy ON "WebhookSubscription"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "WebhookEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhoolevent_org_policy ON "WebhookEvent"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "WebhookDeliveryLog" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhookdeliverylog_org_policy ON "WebhookDeliveryLog"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_org_policy ON "User"
  USING ("organizationId"::text = current_setting('app.current_org', true))
  WITH CHECK ("organizationId"::text = current_setting('app.current_org', true));
