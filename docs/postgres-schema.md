# Postgres schema (OhMy CRM)

This document describes the **PostgreSQL schema** used by OhMy CRM, how **multi-tenant isolation (RLS)** works, and what the core tables/relations are.

For an end-to-end view of tenant scoping (auth → request context → DB), see: `docs/multi-tenancy.md`.

> Source of truth:
> - Prisma schema: `prisma/schema.prisma`
> - Extra SQL for RLS + indexes: `db/migrations/0001_rls_and_indexes.sql`
> - Tenant context helper: `src/utils/rls.ts`

## Connection (local Docker Compose)

When running via `docker-compose.yml`:

- Host: `localhost`
- Port: `5433`
- Database: `crm`
- Username: `crm`
- Password: `secret`

The application containers connect internally using `postgres://crm:secret@db:5432/crm`.

## Multi-tenant model

Everything is scoped to an `Organization`.

Most business tables include an `organizationId` column and should only be accessible for the active tenant.

### How tenant isolation works (RLS)

Tenant isolation is enforced using **Row-Level Security (RLS)** with a transaction-local setting:

- Postgres setting key: `app.current_org`
- Policies compare `organizationId` against:

$$
\texttt{current_setting('app.current_org', true)}
$$

The API sets the tenant context **inside the same DB transaction** using:

- `SELECT set_config('app.current_org', <orgId>, true);`

See: `src/utils/rls.ts`.

### Tables currently protected by RLS

The migration `db/migrations/0001_rls_and_indexes.sql` enables RLS + policies for:

- `Contact`
- `PhoneNumber`
- `Company`
- `IncomingCallEvent`
- `WebhookSubscription`
- `WebhookEvent`
- `WebhookDeliveryLog`

> Note: Other tables (e.g. `Lead`, `Opportunity`, `Note`, `Activity`) have `organizationId` but may require additional RLS policies depending on your deployment expectations. Make sure you enable RLS + policies everywhere you rely on tenant isolation.

## Extensions & indexes

### Extensions

- `pg_trgm` (for trigram-based GIN indexes)

### Notable indexes

From `db/migrations/0001_rls_and_indexes.sql` (phone lookup performance):

- `PhoneNumber.normalized`
- `(PhoneNumber.organizationId, PhoneNumber.normalized)`
- trigram GIN indexes on `digitsOnly`
- partial unique: `(organizationId, normalized)` where `normalized IS NOT NULL`

## Entity overview (tables)

Below is a practical overview of the main entities and relationships.

### Organization

**Purpose:** tenant root.

Key columns:
- `id` (UUID string, PK)
- `name`
- `createdAt`

Relations:
- 1→many to `User`, `APIKey`, `Contact`, `Company`, `Lead`, `Opportunity`, `Activity`, `Note`, `WebhookSubscription`

### User

**Purpose:** human login for the frontend (JWT).

Key columns:
- `id` (PK)
- `organizationId` (FK → `Organization.id`)
- `email`
- `hashedPassword` (nullable)
- `role` (string; typically `user` or `admin`)
- `createdAt`

Constraints:
- Unique per org: `@@unique([organizationId, email])`

### APIKey

**Purpose:** integration auth (PBX/webhooks/etc). Stored hashed.

Key columns:
- `id` (PK)
- `organizationId` (FK)
- `name`
- `hashedSecret`
- `prefix` (used to shortlist candidate keys efficiently)
- `last4`
- `scopes` (string array)
- `revoked` (bool)

Indexes:
- `prefix` (fast lookup)

### Company

**Purpose:** account/company record.

Key columns:
- `id` (PK)
- `organizationId` (FK)
- `name`
- `website`, `address`
- `createdAt`, `updatedAt`
- `deletedAt` (soft delete)

Relations:
- 1→many `Contact` (optional `Contact.companyId`)
- 1→many `Opportunity`
- 1→many `CompanyEmail`, `CompanyPhone`, `Note`

### Contact

**Purpose:** person/contact record.

Key columns:
- `id` (PK)
- `organizationId` (FK)
- `firstName`, `lastName`
- `companyId` (nullable FK → `Company.id`)
- `linkedin` (nullable)
- `metadata` (JSON)
- `createdAt`, `updatedAt`
- `deletedAt` (soft delete)

Relations:
- 1→many `Email`
- 1→many `PhoneNumber`
- 1→many `Lead`
- 1→many `Activity`
- 1→many `Note`

### Email

**Purpose:** contact email addresses.

Key columns:
- `id` (PK)
- `contactId` (FK → `Contact.id`)
- `organizationId` (tenant copy)
- `email`
- `verified`

Constraints:
- Unique per org: `@@unique([organizationId, email])`

### PhoneNumber

**Purpose:** contact phone numbers (supports normalized and digits-only lookup).

Key columns:
- `id` (PK)
- `contactId` (FK → `Contact.id`)
- `organizationId`
- `number` (raw)
- `normalized` (nullable)
- `digitsOnly`
- `type` (nullable)
- `verified`

Performance notes:
- Lookup uses indexes on `normalized` and/or trigram on `digitsOnly`.

### IncomingCallEvent

**Purpose:** audit/trace of inbound call lookups.

Key columns:
- `id` (PK)
- `organizationId`
- `fromNumber`, `normalizedNumber`, `digitsOnly`
- `matchedContactId`, `matchedCompanyId` (nullable)
- `status` (defaults to `received`)
- `metadata` (JSON)
- `createdAt`, `updatedAt`

### WebhookSubscription

**Purpose:** outgoing webhook subscriptions.

Key columns:
- `id` (PK)
- `organizationId`
- `url`
- `events` (string array)
- `active`
- `secretHash`
- `secretEncrypted` (nullable; requires `WEBHOOK_SECRET_KEY` to decrypt)
- `secretLast4` (nullable)
- `createdAt`, `lastTestedAt`

### WebhookEvent

**Purpose:** queued/persisted webhook events.

Key columns:
- `id` (PK)
- `organizationId`
- `subscriptionId` (nullable)
- `eventType`
- `payload` (JSON)
- `status` (defaults to `pending`)
- `attempts`
- `lastAttemptAt`
- `createdAt`

Relations:
- 1→many `WebhookDeliveryLog`

### WebhookDeliveryLog

**Purpose:** attempt logs for webhook delivery.

Key columns:
- `id` (PK)
- `organizationId`
- `webhookEventId` (FK → `WebhookEvent.id`)
- `attemptAt`
- `statusCode` (nullable)
- `responseBody` (nullable)
- `errorMessage` (nullable)

### Lead

**Purpose:** lead tracking (optionally linked to a contact).

Key columns:
- `id` (PK)
- `organizationId`
- `contactId` (nullable)
- `source`, `status`, `title`
- `metadata` (JSON)
- `createdAt`, `updatedAt`, `deletedAt`

### Opportunity

**Purpose:** pipeline opportunity linked to a company.

Key columns:
- `id` (PK)
- `organizationId`
- `accountId` (FK → `Company.id`)
- `name`, `description`, `stage`
- `value` (decimal)
- `probability` (int)
- `closeDate`
- `metadata` (JSON)
- `createdAt`, `updatedAt`, `deletedAt`

### Activity

**Purpose:** tasks/activities linked to a contact/lead/opportunity.

Key columns:
- `id` (PK)
- `organizationId`
- `type`
- `subject`, `description`
- `contactId`, `leadId`, `opportunityId` (nullable)
- `dueDate`, `completedAt`
- `metadata` (JSON)
- `createdAt`, `updatedAt`

### Note

**Purpose:** free-form notes attached to contact/company/lead/opportunity.

Key columns:
- `id` (PK)
- `organizationId`
- `content` (text)
- `contactId`, `accountId`, `leadId`, `opportunityId` (nullable)
- `createdAt`, `updatedAt`

## Quick relationship map

- `Organization` → many `User`, `APIKey`, `Company`, `Contact`, `Lead`, `Opportunity`, `Activity`, `Note`, `WebhookSubscription`
- `Company` → many `Contact`, `Opportunity`, `CompanyEmail`, `CompanyPhone`, `Note`
- `Contact` → many `Email`, `PhoneNumber`, `Lead`, `Activity`, `Note`
- `WebhookEvent` → many `WebhookDeliveryLog`

## Operational notes

- If tenant-scoped queries are returning empty results unexpectedly, confirm `app.current_org` is set for the transaction.
- If you add new tenant-owned tables, enable RLS + add policies that reference `current_setting('app.current_org', true)`.

## Recent schema changes (relations added)

During the work to add first-class relations, the following nullable columns were added using a nullable-first migration (columns + indexes only; FKs are added later after backfill):

- `prisma/migrations/20260129180000_add_relation_columns/migration.sql`
	- Adds:
		- `Opportunity.contactId` UUID (nullable) — INDEX: `idx_opportunity_contactId`
		- `Opportunity.ownerId` UUID (nullable) — INDEX: `idx_opportunity_ownerId`
		- `Activity.userId` UUID (nullable) — INDEX: `idx_activity_userId`

These were applied to running DBs to avoid downtime; the follow-up tasks are to backfill values from existing data where possible and then add FK constraints and (optionally) NOT NULL constraints.

## Migration & nullable-first runbook (recommended)

When introducing new relations in a live multi-tenant DB, follow this pattern:

1. Add nullable columns and indexes (nullable-first). Example SQL (same as migration file):

```sql
ALTER TABLE "Opportunity" ADD COLUMN IF NOT EXISTS "contactId" uuid;
ALTER TABLE "Opportunity" ADD COLUMN IF NOT EXISTS "ownerId" uuid;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "userId" uuid;
CREATE INDEX IF NOT EXISTS "idx_opportunity_contactId" ON "Opportunity" ("contactId");
CREATE INDEX IF NOT EXISTS "idx_opportunity_ownerId" ON "Opportunity" ("ownerId");
CREATE INDEX IF NOT EXISTS "idx_activity_userId" ON "Activity" ("userId");
```

2. Deploy application code that knows how to read/write the new nullable columns. Regenerate Prisma Client after changing `prisma/schema.prisma`:

```bash
npx prisma generate
```

3. Run an idempotent backfill that populates new columns where values can be derived from existing data. Backfill should log changes, be safe to re-run, and run in batches if needed. Place scripts in `prisma/scripts/` and include a dry-run mode.

4. Validate data and detect invalid UUID values before adding FK constraints (see next section).

5. Add FK constraints and (optionally) set NOT NULL constraints once backfill is complete and verified.

6. Remove any temporary compatibility code if present.

### Example backfill checks and cleanup

Find rows with invalid UUIDs (avoid Prisma P2023 errors):

```sql
SELECT id, contactid
FROM activities
WHERE contactid IS NOT NULL
	AND (char_length(contactid) != 36 OR contactid !~ '^[0-9a-fA-F-]{36}$');
```

To set invalid values to NULL (after review):

```sql
UPDATE activities
SET contactid = NULL
WHERE contactid IS NOT NULL
	AND (char_length(contactid) != 36 OR contactid !~ '^[0-9a-fA-F-]{36}$');
```

Idempotent backfill pattern (pseudo-SQL):

```sql
-- run per-organization, transactionally
BEGIN;
SELECT set_config('app.current_org', '<ORG_UUID>', true);
UPDATE "Opportunity" o
SET "contactId" = c.id
FROM "Contact" c
WHERE o."accountId" = c."companyId" -- example heuristic
	AND o."contactId" IS NULL
	AND c."organizationId" = current_setting('app.current_org', true)::uuid;
COMMIT;
```

Adjust heuristics to your data model; always test on a copy of production data first.

## Adding FK constraints safely

- Once backfill is complete and invalid values cleaned, add FK constraints in a separate migration. Example:

```sql
ALTER TABLE "Opportunity"
	ADD CONSTRAINT fk_opportunity_contact FOREIGN KEY ("contactId") REFERENCES "Contact"(id) ON DELETE SET NULL;

ALTER TABLE "Opportunity"
	ADD CONSTRAINT fk_opportunity_owner FOREIGN KEY ("ownerId") REFERENCES "User"(id) ON DELETE SET NULL;

ALTER TABLE "Activity"
	ADD CONSTRAINT fk_activity_user FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE SET NULL;
```

Use `ON DELETE SET NULL` for safe rollbacks when you don't want cascading deletes.

## Verification queries

- Confirm columns and indexes exist:

```sql
\d+ "Opportunity"
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'Opportunity';
```

- Quick API smoke test (examples):
	- GET `/v1/opportunities?ownerId=<USER_ID>` — should return deals owned by user
	- GET `/v1/activities?userId=<USER_ID>` — should return activities for user

## Prisma notes

- After editing `prisma/schema.prisma`, run `npx prisma generate` in the service that uses Prisma (API/backend/worker).
- If you applied raw SQL migrations (in `prisma/migrations/.../migration.sql`), ensure Prisma Migrations history is consistent or document that the SQL was applied manually.

## RLS and running migrations/backfills

- RLS can prevent cross-organization writes unless the transaction sets `app.current_org`. When running backfills or migrations that need to write across orgs, use `SET LOCAL` / `set_config('app.current_org', <orgId>, true)` inside the transaction.
- For offline data cleanup scripts, consider running them with an elevated DB role or temporarily disabling RLS for the maintenance window (document and audit this carefully).

## Links

- Migration that added the nullable relation columns: `prisma/migrations/20260129180000_add_relation_columns/migration.sql`
- RLS + initial indexes migration: `db/migrations/0001_rls_and_indexes.sql`

