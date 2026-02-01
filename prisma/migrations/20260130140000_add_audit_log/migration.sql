-- Add AuditLog table for security audit trail
CREATE TABLE "AuditLog" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    action VARCHAR(50) NOT NULL,
    "userId" TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    "organizationId" TEXT NOT NULL,
    "resourceType" VARCHAR(50) NOT NULL,
    "resourceId" TEXT,
    details JSONB DEFAULT '{}',
    "ipAddress" INET,
    "userAgent" TEXT,
    "correlationId" VARCHAR(50),
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for audit log queries
CREATE INDEX idx_audit_org ON "AuditLog"("organizationId");
CREATE INDEX idx_audit_action ON "AuditLog"(action);
CREATE INDEX idx_audit_resource ON "AuditLog"("resourceType", "resourceId");
CREATE INDEX idx_audit_created ON "AuditLog"("createdAt");
CREATE INDEX idx_audit_user ON "AuditLog"("userId");

-- Partition by month for performance (optional, for high volume)
-- CREATE TABLE "AuditLog_2024_01" PARTITION OF "AuditLog"
--     FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
