-- Enable Row Level Security (RLS) for all tenant-scoped tables
-- This ensures data isolation between organizations

-- Contact table
ALTER TABLE "Contact" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contact_org_isolation ON "Contact";
CREATE POLICY contact_org_isolation ON "Contact"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Company table
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS company_org_isolation ON "Company";
CREATE POLICY company_org_isolation ON "Company"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- CompanyEmail table
ALTER TABLE "CompanyEmail" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS company_email_org_isolation ON "CompanyEmail";
CREATE POLICY company_email_org_isolation ON "CompanyEmail"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- CompanyPhone table
ALTER TABLE "CompanyPhone" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS company_phone_org_isolation ON "CompanyPhone";
CREATE POLICY company_phone_org_isolation ON "CompanyPhone"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- PhoneNumber table
ALTER TABLE "PhoneNumber" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phone_number_org_isolation ON "PhoneNumber";
CREATE POLICY phone_number_org_isolation ON "PhoneNumber"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Email table
ALTER TABLE "Email" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS email_org_isolation ON "Email";
CREATE POLICY email_org_isolation ON "Email"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Lead table
ALTER TABLE "Lead" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lead_org_isolation ON "Lead";
CREATE POLICY lead_org_isolation ON "Lead"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Opportunity table
ALTER TABLE "Opportunity" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opportunity_org_isolation ON "Opportunity";
CREATE POLICY opportunity_org_isolation ON "Opportunity"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Note table
ALTER TABLE "Note" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS note_org_isolation ON "Note";
CREATE POLICY note_org_isolation ON "Note"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- User table
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_org_isolation ON "User";
CREATE POLICY user_org_isolation ON "User"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- APIKey table
ALTER TABLE "APIKey" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_key_org_isolation ON "APIKey";
CREATE POLICY api_key_org_isolation ON "APIKey"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookSubscription table
ALTER TABLE "WebhookSubscription" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_subscription_org_isolation ON "WebhookSubscription";
CREATE POLICY webhook_subscription_org_isolation ON "WebhookSubscription"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookEvent table
ALTER TABLE "WebhookEvent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_event_org_isolation ON "WebhookEvent";
CREATE POLICY webhook_event_org_isolation ON "WebhookEvent"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookDeliveryLog table
ALTER TABLE "WebhookDeliveryLog" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_delivery_log_org_isolation ON "WebhookDeliveryLog";
CREATE POLICY webhook_delivery_log_org_isolation ON "WebhookDeliveryLog"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- IncomingCallEvent table
ALTER TABLE "IncomingCallEvent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS incoming_call_event_org_isolation ON "IncomingCallEvent";
CREATE POLICY incoming_call_event_org_isolation ON "IncomingCallEvent"
  FOR ALL
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
  WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- AuditLog table (conditional - only if exists)
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'AuditLog') THEN
    ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS audit_log_org_isolation ON "AuditLog";
    CREATE POLICY audit_log_org_isolation ON "AuditLog"
      FOR ALL
      USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid)
      WITH CHECK ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);
  END IF;
END $$;

