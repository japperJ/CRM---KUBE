-- Enable Row Level Security (RLS) for all tenant-scoped tables
-- This ensures data isolation between organizations

-- Contact table
ALTER TABLE "Contact" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contact_org_isolation ON "Contact"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Company table
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_org_isolation ON "Company"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- CompanyEmail table
ALTER TABLE "CompanyEmail" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_email_org_isolation ON "CompanyEmail"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- CompanyPhone table
ALTER TABLE "CompanyPhone" ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_phone_org_isolation ON "CompanyPhone"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- PhoneNumber table
ALTER TABLE "PhoneNumber" ENABLE ROW LEVEL SECURITY;
CREATE POLICY phone_number_org_isolation ON "PhoneNumber"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Email table
ALTER TABLE "Email" ENABLE ROW LEVEL SECURITY;
CREATE POLICY email_org_isolation ON "Email"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Lead table
ALTER TABLE "Lead" ENABLE ROW LEVEL SECURITY;
CREATE POLICY lead_org_isolation ON "Lead"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Opportunity table
ALTER TABLE "Opportunity" ENABLE ROW LEVEL SECURITY;
CREATE POLICY opportunity_org_isolation ON "Opportunity"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- Note table
ALTER TABLE "Note" ENABLE ROW LEVEL SECURITY;
CREATE POLICY note_org_isolation ON "Note"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- User table
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_org_isolation ON "User"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- APIKey table
ALTER TABLE "APIKey" ENABLE ROW LEVEL SECURITY;
CREATE POLICY api_key_org_isolation ON "APIKey"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookSubscription table
ALTER TABLE "WebhookSubscription" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhook_subscription_org_isolation ON "WebhookSubscription"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookEvent table
ALTER TABLE "WebhookEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhook_event_org_isolation ON "WebhookEvent"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- WebhookDeliveryLog table
ALTER TABLE "WebhookDeliveryLog" ENABLE ROW LEVEL SECURITY;
CREATE POLICY webhook_delivery_log_org_isolation ON "WebhookDeliveryLog"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- IncomingCallEvent table
ALTER TABLE "IncomingCallEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY incoming_call_event_org_isolation ON "IncomingCallEvent"
  USING ("organizationId"::uuid = current_setting('app.current_org', true)::uuid);

-- AuditLog table (if exists)
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'AuditLog') THEN
    ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
    EXECUTE 'CREATE POLICY audit_log_org_isolation ON "AuditLog" 
      USING ("organizationId"::uuid = current_setting(''app.current_org'', true)::uuid)';
  END IF;
END $$;
