# Docs index

- **Containers / stack overview**: `containers.md`
  - What each Docker Compose service does and how requests/jobs flow.
  - Rendered diagrams: `diagrams/request-flow.svg`, `diagrams/async-flow.svg`

- **Multi-tenancy**: `multi-tenancy.md`
  - How `organizationId` is derived (JWT / API key), how it is applied to DB queries, and how RLS enforces isolation.

- **Postgres schema**: `postgres-schema.md`
  - Table-level overview, indexes/extensions, and RLS policy notes.

- **User guide**: `user-guide.md`
  - How end users interact with the app (login, navigation, Deals pipeline, Activities, Contacts).

- **Admin guide**: `admin-guide.md`
  - Environment setup, migrations, backfill/runbook, Docker Compose, monitoring and troubleshooting.

- **Production runbook**: `production-runbook.md`
  - Deployment, backups/restore, monitoring, incident response.

- **Testing**: `../e2e/` and unit tests
  - Playwright E2E tests (auth, dashboard, contacts)
  - RLS helper and Worker job unit tests
  - See README.md "Testing" section for commands

- **API Documentation**: `../API_DOCUMENTATION.md`
  - Complete API reference with examples
  - Swagger UI available at `/documentation`

- **Security**: `../SECURITY.md`
  - Security policy and vulnerability reporting
  - Implemented security measures (RLS, rate limiting, headers)

- **CI/CD**: `.github/workflows/ci.yml`
  - GitHub Actions workflow for automated testing and deployment
  - 5-stage pipeline with security scanning
