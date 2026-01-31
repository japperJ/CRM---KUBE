# OhMy CRM (Docker-first)

API-first CRM with:
- multi-tenant Postgres (RLS)
- JWT auth (login) + API key auth (integrations)
- Fastify API + BullMQ worker
- React (Vite) frontend served by Nginx (also proxies `/api` + `/auth`)

## Documentation

- **Docs index**: `docs/README.md` - Complete documentation navigation
- **User Guide**: `docs/user-guide.md` - End-user documentation for the CRM UI
- **Admin Guide**: `docs/admin-guide.md` - Operations, maintenance, and troubleshooting
- **Postgres schema + RLS**: `docs/postgres-schema.md`
- **Multi-tenancy model**: `docs/multi-tenancy.md`
- **Containers / service flow**: `docs/containers.md`
- **Production runbook**: `docs/production-runbook.md`
- **Frontend docs**: `frontend/README.md` - React app development guide
- **API docs**: `API_DOCUMENTATION.md` - Complete API reference
- **Security**: `SECURITY.md` - Security policy and measures

## Services & ports (Docker Compose)

| Service | What it is | Host URL / Port |
|---|---|---|
| `frontend` | Nginx serving the React app + reverse proxy | http://localhost:8080 |
| `api` | Fastify API (`/v1/*`) | http://localhost:3001 |
| `backend` | Auth service (`/auth/*`) | http://localhost:4001 |
| `db` | Postgres | `localhost:5433` (user: `crm`, pass: `secret`, db: `crm`) |
| `redis` | Redis | `localhost:6380` |
| `worker` | Background jobs/webhooks | (no port) |

## ✅ Install & run with Docker

Prereqs:
- Docker Desktop (Windows/macOS) or Docker Engine (Linux)

### 1) Start the database + redis

```bash
docker compose up -d db redis
```

### 2) Apply Prisma migrations (create tables)

This runs migrations using the same image as the API.

```bash
docker compose run --rm api npx prisma migrate deploy
```

### 3) (Recommended) Enable RLS + indexes

This project includes extra SQL at `db/migrations/0001_rls_and_indexes.sql` (RLS policies + indexes).

```bash
docker compose exec -T db psql -U crm -d crm < db/migrations/0001_rls_and_indexes.sql
```

### 4) Start the full stack

```bash
docker compose up -d --build
```

### Sanity check

- Frontend: http://localhost:8080
- API health: http://localhost:3001/healthz
- Auth health: http://localhost:4001/healthz

Open the app:
- http://localhost:8080

## Testing

The CRM includes comprehensive test coverage:

### Unit Tests
```bash
npm test
```

### E2E Tests (Playwright)
```bash
# Run all E2E tests
npx playwright test

# Run with UI mode
npx playwright test --ui

# Run specific test file
npx playwright test e2e/auth.spec.ts
```

### Test Coverage
- **E2E Tests**: 13 tests across 3 suites (auth, dashboard, contacts)
- **Unit Tests**: 20+ tests (RLS helpers, Worker jobs, API routes)
- **Estimated Coverage**: ~45%

## CI/CD Pipeline

The project uses GitHub Actions for continuous integration and deployment:

- **Workflow**: `.github/workflows/ci.yml`
- **Stages**: Lint → Unit Tests → E2E Tests → Build → Security Scan
- **Triggers**: Every PR and push to main/develop branches
- **Security**: Trivy vulnerability scanner on Docker images
- **Artifacts**: Docker images pushed to registry with SHA and latest tags

## API Documentation

Interactive API documentation is available via Swagger UI:

- **Swagger UI**: http://localhost:3001/documentation
- **OpenAPI JSON**: http://localhost:3001/documentation/json
- **Authentication**: Bearer token (JWT or API key)

For complete API reference with examples, see [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

## Monitoring & Observability

The API exposes metrics and health checks for monitoring:

- **Metrics** (Prometheus format): `GET /metrics`
- **Health Check**: `GET /healthz`

### Available Metrics
- Total requests and request rates
- Status code distribution
- Response time histograms
- Error counts with context
- Memory usage statistics

Logs are structured with sensitive data redaction for security.

## 🔐 First-time admin login

The UI login expects an existing org + user. For local/dev, we use a fixed org id:

- Organization ID: `00000000-0000-0000-0000-000000000001`

### Create the default admin user (recommended: Docker-only)

Run this once after migrations:

```bash
docker compose exec backend node -e "(async () => { const { PrismaClient } = await import('@prisma/client'); const bcrypt = (await import('bcryptjs')).default; const prisma = new PrismaClient(); const orgId = '00000000-0000-0000-0000-000000000001'; const email = 'admin@crm.local'; const password = 'Admin123!'; await prisma.organization.upsert({ where: { id: orgId }, update: {}, create: { id: orgId, name: 'Acme Org' } }); const hashedPassword = await bcrypt.hash(password, 10); await prisma.user.upsert({ where: { organizationId_email: { organizationId: orgId, email } }, update: { hashedPassword, role: 'admin', name: 'Admin User' }, create: { organizationId: orgId, email, hashedPassword, role: 'admin', name: 'Admin User' } }); await prisma.$disconnect(); console.log('Seeded admin:', email, 'orgId:', orgId); })().catch((e) => { console.error(e); process.exit(1); });" 
```

### Login

Go to http://localhost:8080 and sign in with:
- Email: `admin@crm.local`
- Password: `Admin123!`
- Organization ID: `00000000-0000-0000-0000-000000000001` (prefilled in the UI)

## Calling the API

All API endpoints live under `/v1/*` and require:

`Authorization: Bearer <JWT access token>` (from login) **or** `Authorization: Bearer <api key>`.

Example (through the frontend proxy):

```bash
curl -X GET http://localhost:8080/api/v1/contacts \
  -H "Authorization: Bearer <paste accessToken here>"
```

Example (direct to the API container port):

```bash
curl -X GET http://localhost:3001/v1/contacts \
  -H "Authorization: Bearer <paste accessToken here>"
```

## Environment variables

The API requires:
- `DATABASE_URL`
- `REDIS_URL`
- `JWT_SECRET`
- `REFRESH_SECRET`
- `WEBHOOK_SECRET_KEY`

In Docker Compose, these are set for you in `docker-compose.yml`.

For non-Docker local runs, start from `.env.example` and adjust ports (Compose exposes Postgres on `5433` and Redis on `6380`).

## Troubleshooting

- **Fresh install / schema errors:** make sure you ran migrations (step 2). If you want to reset everything, stop and remove volumes:

  ```bash
  docker compose down -v
  ```

- **Login fails:** ensure you created the default admin (see “First-time admin login”).

- **Security note:** the secrets in `docker-compose.yml` are development defaults. Change `JWT_SECRET`, `REFRESH_SECRET`, and `WEBHOOK_SECRET_KEY` for any non-local environment.
