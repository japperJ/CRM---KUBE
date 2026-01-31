# Admin Guide

This guide documents what administrators and developers need to operate, maintain, and troubleshoot the CRM service.

## Local development and Docker
- Start the stack: `docker compose up -d --build` from the repository root. This builds images and starts containers for db, redis, api, backend, worker and frontend.
- Recommended: run `npm ci` in service directories if you work on a specific service locally.

## Environment variables
- See `src/utils/env.ts` for the environment keys the services read. Create a `.env` file in the repo root with placeholders for:
  - DATABASE_URL (Postgres connection)
  - REDIS_URL
  - JWT_SECRET / AUTH keys
  - SENTRY_DSN (optional)

## Database schema & migrations
- We use Prisma for schema management (`prisma/schema.prisma`).
- Migration strategy used in this project: nullable-first ALTERs, idempotent backfill, then add FK constraints and NOT NULL where safe.
  - If you need to add relation columns to a live DB, add nullable uuid columns and indexes first (no FK), then backfill data, then add FK constraints in a follow-up migration.

### Regenerating Prisma Client
- After changing `prisma/schema.prisma`, run `npx prisma generate` or `npm run prisma:generate` in the service that uses Prisma.

### Backfill / data-cleanup
- Backfill scripts should be idempotent and safe to re-run. Place them under `prisma/scripts/` and document inputs/outputs.
- Watch for inconsistent UUIDs — Prisma P2023 errors can appear when rows contain invalid UUID strings. Add a cleanup step that converts or removes invalid values before applying FK constraints.

## Running tests and linters
- Run unit and integration tests with `npm test` where configured. See `vitest.config.ts` for test runner config.

## Testing

### Unit Tests
Run all unit tests:
```bash
# Run all unit tests
npm test

# Run with coverage report
npm test -- --coverage

# Run specific test file
npm test -- src/utils/rls.test.ts

# Run tests in watch mode
npm test -- --watch
```

### E2E Tests (Playwright)
End-to-end tests verify the entire application flow:

```bash
# Install Playwright browsers (required once)
npx playwright install

# Run all E2E tests
npx playwright test

# Run with UI mode for interactive debugging
npx playwright test --ui

# Run specific test file
npx playwright test e2e/auth.spec.ts

# Run in headed mode (see the browser)
npx playwright test --headed

# Run single test by name
npx playwright test -g "should log in successfully"
```

### Test Structure
- **E2E Tests**: 13 tests across 3 suites
  - `e2e/auth.spec.ts`: Login/logout flows, session management
  - `e2e/dashboard.spec.ts`: Navigation, theme switching, UI interactions
  - `e2e/contacts.spec.ts`: Contact CRUD operations, search, filtering
- **Unit Tests**: 20+ tests
  - RLS helpers: 8 tests (row-level security enforcement)
  - Worker jobs: 9 tests (webhook delivery, retries)
  - API routes: Multiple tests (endpoint validation, error handling)
- **Estimated Coverage**: ~45% (primarily API and utility layers)

### Test Coverage
Generate a coverage report:
```bash
npm test -- --coverage

# Coverage reports are generated in ./coverage/
```

View the HTML coverage report:
```bash
# Open in browser
open coverage/index.html
```

### CI/CD Pipeline
The GitHub Actions workflow (`.github/workflows/ci.yml`) automatically runs tests on every push and pull request:

**Pipeline stages:**
1. **Lint & Type Check** - ESLint and TypeScript validation
2. **Unit Tests** - Runs with PostgreSQL and Redis services
3. **E2E Tests** - Full stack test with Docker Compose
4. **Docker Build & Push** - Build and push Docker images
5. **Security Scan** - Trivy vulnerability scanner on Docker images

**Triggers:**
- Every push to `main` and `develop` branches
- All pull requests

**Services provided to tests:**
- PostgreSQL database (migrations run automatically)
- Redis cache
- Full Docker Compose stack for E2E

### Troubleshooting Tests
- **Playwright tests timeout**: Increase timeout in `playwright.config.ts` or use `--timeout=60000`
- **Test database state**: Tests should clean up after themselves; if tests fail, check for leftover data with `docker compose exec db psql -U crm -d crm -c "SELECT COUNT(*) FROM users;"`
- **E2E test flakiness**: Run `npx playwright test --debug` to step through tests interactively
- **Unit test failures**: Check that all dependencies are installed with `npm ci`

## Observability & healthchecks
- Containers expose healthchecks (configured in `docker-compose.yml`) — ensure they pass after starting the stack.
- Logs: `docker compose logs -f api` (or backend, worker) to tail logs.

## Common troubleshooting
- Prisma P2022 (column does not exist): indicates schema drift between Prisma schema and the running DB. Fix by applying the missing ALTER TABLE or running migration and regenerating client.
- Prisma P2023 (invalid UUID): run a query to find rows with invalid UUIDs and clean them before adding FK constraints. Example SQL to find non-UUID values in a uuid column:

  ```sql
  SELECT id, contactid FROM activities WHERE contactid IS NOT NULL AND (char_length(contactid) != 36 OR contactid !~ '^[0-9a-fA-F-]{36}$');
  ```

- If you need to manually add columns created during a nullable-first migration, ensure you also create the same indexes the app expects.

## Security and multi-tenancy
- Organization isolation is enforced via `organizationId` and Postgres RLS policies. When running migrations or manual DB changes, ensure the org context is correctly set for operations.

## Backups and upgrades
- Back up Postgres before schema-changing migrations. Test migrations on a copy of production data.

## Runbook: adding first-class relations
1. Add nullable uuid columns with ALTER TABLE and create indexes (nullable-first).
2. Regenerate Prisma client and deploy API code that uses the new nullable columns.
3. Run an idempotent backfill script to populate the new columns from existing data.
4. Validate data and fix invalid UUIDs.
5. Apply FK constraints and NOT NULL constraints if desired.

If you want, I can scaffold the backfill script template under `prisma/scripts/backfill-relations.js`.
