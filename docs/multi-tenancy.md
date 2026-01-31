# Multi-tenancy (OhMy CRM)

This document explains how OhMy CRM isolates data between tenants (organizations) across:

- authentication (JWT/API keys)
- request handling
- database access via Prisma
- Postgres Row Level Security (RLS)

If you want the table-level schema details, see: `docs/postgres-schema.md`.

## Terminology

- **Tenant**: an `Organization`
- **Org ID**: `Organization.id` (UUID string)
- **RLS context**: a Postgres session setting: `app.current_org`

## The tenant boundary

Every request is associated with **exactly one** `organizationId`.

That org id is used to:

1) scope application queries (`where: { organizationId: orgId }`), and
2) enforce DB-level isolation via RLS (policies reference `current_setting('app.current_org', true)`).

This is a “belt and suspenders” approach: the app filters by `organizationId` **and** Postgres prevents cross-tenant reads/writes.

## Where the org id comes from

API routes live under `/v1/*` and are protected by an auth hook in `src/server.ts`.

The request must have:

- `Authorization: Bearer <token>`

Then the server tries, in order:

1) **API key auth**: `verifyApiKey(token)`
   - looks up candidate keys by `prefix`
   - bcrypt-compares the token to `APIKey.hashedSecret`
   - on match, derives `organizationId` from the API key row

2) **JWT auth**: `verifyJwtToken(token)`
   - verifies signature with `JWT_SECRET`
   - then fetches the `User` from DB to obtain `organizationId`

On success, the server attaches:

- `(request as any).integration = { organizationId, userId?, apiKeyId?, scopes }`

## How tenant context is applied to DB queries

All tenant-scoped access should be wrapped in `withOrg(orgId, handler)` from `src/utils/rls.ts`.

### What `withOrg` does

- validates org id format (UUID)
- starts a Prisma transaction
- sets the Postgres transaction-local setting:

$$
\texttt{set_config('app.current_org', orgId, true)}
$$

- runs your handler using the transaction client

Because `is_local=true`, the setting only applies inside that transaction.

### Why `set_config` (not `SET LOCAL`)

Postgres does not allow parameter placeholders in:

- `SET LOCAL app.current_org = $1`

So we use:

- `SELECT set_config('app.current_org', $1, true)`

which is safe to parameterize and still transaction-scoped.

## Required conventions in routes

When implementing new `/v1/*` routes:

1) Require auth (the global preHandler already does this for `/v1/*`).
2) Read the org id from `request.integration.organizationId`.
3) Use `withOrg(orgId, async (tx) => { ... })`.
4) Filter by `organizationId` in your Prisma queries.

Example pattern (simplified):

- `const orgId = (request as any).integration.organizationId;`
- `return withOrg(orgId, (tx) => tx.contact.findMany({ where: { organizationId: orgId } }))`

## What is (and isn’t) tenant-isolated

### Tenant-isolated (expected)

Any table with an `organizationId` column is conceptually tenant-owned.

RLS policies are explicitly enabled for several business tables (see `db/migrations/0001_rls_and_indexes.sql`).

### Not tenant-isolated by RLS (risk)

If a table has an `organizationId` column but **RLS is not enabled**, then isolation depends entirely on the application query filters.

If you add a new tenant-owned table, you should:

1) enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`)
2) add a policy referencing `current_setting('app.current_org', true)`
3) ensure all code paths use `withOrg`

## Local/dev defaults

For convenience, the frontend login flow uses a fixed organization id in dev:

- `00000000-0000-0000-0000-000000000001`

The default admin user created in the README is scoped to that org.

## Operational & security notes

- **Never** accept `organizationId` from the client for authorization decisions. Always derive it from JWT/API key.
- Keep RLS enabled for all tenant-owned tables in production.
- Rotate `JWT_SECRET`, `REFRESH_SECRET`, and `WEBHOOK_SECRET_KEY` outside local/dev.
- Prefer database constraints (uniques/indexes) that include `organizationId` to avoid cross-tenant collisions.
