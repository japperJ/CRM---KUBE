# Copilot Instructions for OhMy CRM

## Architecture & Services

**Stack**: Multi-tenant CRM (Docker-first, API-first, TypeScript)
- **Frontend**: React (Vite) + Nginx reverse proxy → `http://localhost:8080`
- **API**: Fastify server `/v1/*` routes → `http://localhost:3001`
- **Auth**: Express backend (JWT + refresh tokens, API key validation) → `http://localhost:4001`
- **Database**: PostgreSQL (multi-tenant RLS) → `localhost:5433`
- **Cache**: Redis (webhook jobs, rate limit tracking, caching) → `localhost:6380`
- **Worker**: BullMQ jobs (webhook event delivery with retry logic, circuit breaker)

**Key file map**:
| Task | Location | Key Details |
|------|----------|---|
| API routes `/v1/*` | `src/routes/` | Fastify handlers, RLS via `withOrg()` |
| Auth routes `/auth/*` | `backend/src/auth.ts` | JWT token generation, bcrypt validation |
| Database schema | `prisma/schema.prisma` | All models with `organizationId` index |
| Webhook worker | `src/worker/index.ts` | BullMQ with circuit breaker, retry/delivery logging |
| RLS utilities | `src/utils/rls.ts` | `withOrg()` transaction wrapper |
| Validation schemas | `src/validation/` | Zod schemas for all inputs |

---

## Critical Conventions

### 1. **Multi-Tenancy & RLS (Row-Level Security)**
- **Every table** has `organizationId` (indexed, not FK constraint)
- **All queries** must go through `withOrg(orgId, async (tx) => {...})` (see [src/routes/contacts.ts](../../src/routes/contacts.ts#L24))
- `withOrg()` sets PostgreSQL session context `SET LOCAL` before query, filtering all results by org
- **NO direct Prisma calls** without `withOrg()` wrapper—breaks isolation
- Extract `organizationId` from JWT payload (`request.auth.organizationId`) or API key context

### 2. **Identifiers & Validation**
- **UUIDs only** for `organizationId`, `userId`, foreign keys (no string IDs)
- Validate all UUIDs with Zod: `z.string().uuid()`
- API keys indexed by **prefix** (first 8 chars) for efficient lookup, never loop through all keys
- Phone numbers: normalize with `libphonenumber-js`, store `digitsOnly` for fuzzy matching (use `endsWith`, not `contains`)

### 3. **Authentication & Authorization**
- **Dual-auth**: JWT tokens (login/UI) + API keys (integrations)
- JWT issued at login, stored in cookies (secure, httpOnly, sameSite=strict in prod)
- API keys: hashed with bcrypt(10), retrieved via prefix index, compare single key
- Refresh tokens: stored in Redis with family ID (revoke entire family on token reuse = security breach)
- Verify tokens via `verifyJwtToken()` or `verifyApiKey()` in `src/utils/auth.ts`

### 4. **Webhook & Worker Pattern**
- **Split design**: event creation (API) → job queued (BullMQ) → delivery attempted (worker)
- Worker uses **circuit breaker** per URL to prevent cascade failures
- Deliveries logged in `WebhookDeliveryLog` with status, response, errors (sanitized for secrets)
- Signature: HMAC-SHA256 on `JSON.stringify(payload)`, sent as `X-CRM-Signature` header
- **Don't link logs to eventId** unless it was actually created by `webhookEvent.create()`

### 5. **Redis Usage**
- **Webhook jobs queue**: BullMQ with 3 retries, exponential backoff
- **Rate limit tracking**: 100 req/min per token/IP
- **Caching**: Phone lookup results cached 10s (see [src/routes/lookup.ts](../../src/routes/lookup.ts))
- Keys prefixed by concern: `crm:refresh:`, `crm:refresh-family:`

### 6. **Data Validation**
- **All input**: Must validate with Zod schema before Prisma (see `src/validation/` for examples)
- Request body, query params, path params all validated
- Validation errors → 400 with schema details
- **Soft deletes**: Use `deletedAt != null` filter (never actually delete records)

---

## Anti-Patterns (DO NOT DO THESE)

1. ❌ **RLS bypass**: Don't use `$executeRawUnsafe()` without validated UUID input for org context
2. ❌ **Brute-force API keys**: Loop through all keys and bcrypt-compare instead of prefix lookup
3. ❌ **Raw secrets in logs**: Sanitize webhook secrets, passwords, API keys in all logs
4. ❌ **Phone fuzzy match with `contains`**: Use `endsWith()` on digitsOnly (suffix matching)
5. ❌ **Suppress Docker build errors**: Remove `|| true` from Dockerfile RUN commands
6. ❌ **Direct Webhook logging**: Don't link `WebhookDeliveryLog` to eventId unless verified created by app
7. ❌ **Hardcoded secrets**: Use `.env` file or environment variables, never commit secrets
8. ❌ **Circular org references**: Don't have models reference org via FK if it breaks RLS scope

---

## Common Workflows

### Start the Stack
```bash
# Build and start all services
docker compose up --build

# Only DB + Redis first (safer for troubleshooting)
docker compose up -d db redis

# Apply Prisma migrations
docker compose run --rm api npx prisma migrate deploy

# Enable RLS + indexes (optional, recommended)
docker compose exec -T db psql -U crm -d crm < db/migrations/0001_rls_and_indexes.sql

# Full stack
docker compose up -d --build
```

### Test & Build
```bash
# Unit tests (vitest)
npm test

# E2E tests (Playwright)
npx playwright test

# Build TypeScript
npm run build

# Watch mode for development
npm run dev  # in src/ or backend/ directory
```

### Debug
- **Auth issues**: Check `DEBUG_AUTH=1` environment variable in backend
- **RLS bypass**: Verify `withOrg()` wraps all queries, never raw SQL without SET LOCAL
- **Webhook delivery**: Check `WebhookDeliveryLog` for attempts, circuit breaker status
- **Rate limiting**: Check Redis keys with `redis-cli GET crm:rl:*`

### Prisma Migrations
```bash
# Create a migration
docker compose exec api npx prisma migrate dev --name add_field

# Deploy to existing DB
docker compose exec api npx prisma migrate deploy

# Reset DB (dev only!)
docker compose exec api npx prisma migrate reset
```

---

## External Dependencies & Integration Points

- **PostgreSQL 15.8**: Expects `postgresql.conf` at `db/postgresql-conf/`, RLS policies at `db/migrations/0001_rls_and_indexes.sql`
- **Redis**: Used for rate limit tracking, refresh token families, BullMQ job queue, caching
- **BullMQ**: Job queue for webhook retries—depends on Redis connection, 3 retries with exponential backoff
- **JWT**: Tokens issued by backend, verified by API with same `JWT_SECRET`
- **Prisma**: Client auto-generated (`prisma generate`), platform targets in schema for Docker builds
- **Sentry** (optional): Initialize via `initSentry()` in `src/server.ts` if `SENTRY_DSN` set

---

## Key Secrets & Configuration

**Required in `.env`**:
```env
DATABASE_URL=postgresql://crm:secret@localhost:5433/crm
REDIS_URL=redis://localhost:6380
JWT_SECRET=<secure 32+ char key>
REFRESH_SECRET=<secure 32+ char key>
WEBHOOK_SECRET_KEY=<secure 32+ char key for webhook secret encryption>
SENTRY_DSN=<optional Sentry endpoint>
DEBUG_AUTH=0  # set to 1 for auth debugging
```

**In production**: Store secrets in a proper secret manager (e.g., AWS Secrets Manager, Vault), never in `.env`

---

## Useful References

- **Multi-tenancy deep dive**: [docs/multi-tenancy.md](../../docs/multi-tenancy.md)
- **Complete API docs**: [API_DOCUMENTATION.md](../../API_DOCUMENTATION.md)
- **Production runbook**: [docs/production-runbook.md](../../docs/production-runbook.md)
- **Security policy**: [SECURITY.md](../../SECURITY.md)
- **Kubernetes deployment**: [docs/kubernetes-deployment.md](../../docs/kubernetes-deployment.md)
- **E2E test examples**: [e2e/](../../e2e/) (Playwright test files)
