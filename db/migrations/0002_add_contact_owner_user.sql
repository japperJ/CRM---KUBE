-- db/migrations/0002_add_contact_owner_user.sql
-- Normalize RLS policies and add Opportunity tenant isolation

-- Enable RLS for Opportunity and ensure policy uses exact column name
ALTER TABLE IF EXISTS "Opportunity" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opportunities_org_isolation ON "Opportunity";
CREATE POLICY opportunities_org_isolation ON "Opportunity"
  USING ("organizationId" = current_setting('app.current_org', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org', true));

-- Ensure Activity RLS policy uses consistent naming
ALTER TABLE IF EXISTS "Activity" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS activity_org_isolation ON "Activity";
CREATE POLICY activity_org_isolation ON "Activity"
  USING ("organizationId" = current_setting('app.current_org', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org', true));
