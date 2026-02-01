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

## ☸️ Install & run with Kubernetes (Docker Desktop)

This project is Kubernetes-ready and includes complete manifests for deployment to Docker Desktop's built-in Kubernetes cluster.

### Prerequisites

- **Docker Desktop**: [Install Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS)
- **Enable Kubernetes**: In Docker Desktop → Settings → Kubernetes → Enable Kubernetes
- **kubectl**: Usually bundled with Docker Desktop, or [install separately](https://kubernetes.io/docs/tasks/tools/)
- **nginx-ingress controller**: Install with Helm (instructions below)

**Detailed Kubernetes deployment & troubleshooting guide:** `docs/kubernetes-deployment.md` (includes the Postgres initContainer pattern, ingress rewrite details, build context note for Prisma, and common fixes)

### 1) Enable Kubernetes in Docker Desktop

1. Open Docker Desktop
2. Go to **Settings** → **Kubernetes**
3. Check **Enable Kubernetes**
4. Click **Apply & Restart**
5. Wait for Kubernetes to start (green indicator in Docker Desktop status bar)

### 2) Install nginx-ingress controller

```bash
# Install nginx-ingress using kubectl
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.8.1/deploy/static/provider/cloud/deploy.yaml

# Wait for ingress controller to be ready
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=120s
```

### 3) Build container images

```bash
# Build API and Worker (single Dockerfile)
docker build -t crm-api:latest .

# Build Backend (auth service) - IMPORTANT: build from repo root so prisma/ is copied into the image
docker build -t crm-backend:latest -f backend/Dockerfile .

# Build Frontend (multi-stage Nginx)
docker build -t crm-frontend:latest -f frontend/Dockerfile ./frontend
```

### 4) Apply Kubernetes manifests

Apply the manifests in order (dependencies matter):

```bash
# 1) Persistent Volumes (required by all stateful services)
kubectl apply -f k8s/pvcs.yaml

# 2) Secrets & ConfigMaps (required by deployments)
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/configmap.yaml

# 3) Database & Cache (dependencies for API/Worker)
kubectl apply -f k8s/db-statefulset.yaml
kubectl apply -f k8s/redis-deployment.yaml
kubectl apply -f k8s/services.yaml

# 4) Wait for database readiness (IMPORTANT!)
kubectl wait --for=condition=ready pod -l app=db --timeout=300s

# 5) Backend services (API, Worker, Auth)
kubectl apply -f k8s/api-deployment.yaml
kubectl apply -f k8s/backend-deployment.yaml
kubectl apply -f k8s/worker-deployment.yaml

# 6) Frontend & Ingress
kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/ingress.yaml

# 7) Database backup CronJob (optional)
kubectl apply -f k8s/backup-cronjob.yaml
```

Alternatively, apply all at once (less reliable for startup order):

```bash
kubectl apply -f k8s/
```

### 5) Wait for pods to be ready

```bash
# Check pod status
kubectl get pods -w

# Wait for all pods to be Ready
kubectl wait --for=condition=ready pod -l app in (api,backend,frontend,db,redis) --timeout=300s
```

### 6) Create default admin user

Once the backend pod is running, create the default admin:

```bash
kubectl exec -it deployment/backend -- node -e "(async () => { const { PrismaClient } = await import('@prisma/client'); const bcrypt = (await import('bcryptjs')).default; const prisma = new PrismaClient(); const orgId = '00000000-0000-0000-0000-000000000001'; const email = 'admin@crm.local'; const password = 'Admin123!'; await prisma.organization.upsert({ where: { id: orgId }, update: {}, create: { id: orgId, name: 'Acme Org' } }); const hashedPassword = await bcrypt.hash(password, 10); await prisma.user.upsert({ where: { organizationId_email: { organizationId: orgId, email } }, update: { hashedPassword, role: 'admin', name: 'Admin User' }, create: { organizationId: orgId, email, hashedPassword, role: 'admin', name: 'Admin User' } }); await prisma.$disconnect(); console.log('Seeded admin:', email, 'orgId:', orgId); })().catch((e) => { console.error(e); process.exit(1); });"
```

### 7) Access the application

Access via localhost (no tunnel needed for Docker Desktop):

- **Frontend**: http://localhost
- **API health**: http://localhost/api/v1/healthz
- **API docs**: http://localhost/api/v1/documentation

Login with:
- Email: `admin@crm.local`
- Password: `Admin123!`
- Organization ID: `00000000-0000-0000-0000-000000000001`

#### Alternative: Port Forwarding

Forward directly to services:

```bash
# Terminal 1: Frontend
kubectl port-forward svc/frontend 8080:8080

# Terminal 2: API
kubectl port-forward svc/api 3001:3001

# Terminal 3: Auth Backend
kubectl port-forward svc/backend 4001:4001
```

Then access:
- Frontend: http://localhost:8080
- API: http://localhost:3001
- Auth: http://localhost:4001

### Services & ports (Kubernetes)

| Service | ClusterIP | External | Purpose |
|---|---|---|---|
| `frontend` | 10.x.x.x:8080 | http://localhost (Ingress) | React app + reverse proxy |
| `api` | 10.x.x.x:3001 | http://localhost/api (Ingress) | Fastify API (/v1/*) |
| `backend` | 10.x.x.x:4001 | http://localhost/auth (Ingress) | Auth service (/auth/*) |
| `db` | None (headless) | Internal only | PostgreSQL |
| `redis` | 10.x.x.x:6379 | Internal only | Redis cache |

### Debugging

```bash
# View pod logs
kubectl logs deployment/api -f
kubectl logs deployment/backend -f
kubectl logs deployment/frontend -f

# Describe pod for events/errors
kubectl describe pod <pod-name>

# Get shell in pod
kubectl exec -it deployment/api -- sh

# Check service discovery (from within a pod)
kubectl run -it --rm debug --image=busybox --restart=Never -- nslookup db
kubectl run -it --rm debug --image=busybox --restart=Never -- nslookup api

# View all resources
kubectl get all
kubectl get pvc
kubectl get configmap
kubectl get secret
```

### Cleanup

```bash
# Remove all application resources
kubectl delete -f k8s/

# Remove persistent data (WARNING: deletes database!)
kubectl delete pvc db-data redis-data db-backups

# To disable Kubernetes in Docker Desktop:
# Docker Desktop → Settings → Kubernetes → Uncheck "Enable Kubernetes"
```

### Manifest Structure

- **k8s/pvcs.yaml** - PersistentVolumeClaims for db, redis, backups
- **k8s/secret.yaml** - Kubernetes Secrets (database, JWT, webhook keys)
- **k8s/configmap.yaml** - ConfigMaps (PostgreSQL config, backup scripts)
- **k8s/services.yaml** - Service definitions (headless db, etc.)
- **k8s/db-statefulset.yaml** - PostgreSQL StatefulSet with health checks
- **k8s/redis-deployment.yaml** - Redis Deployment with persistence
- **k8s/api-deployment.yaml** - Fastify API Deployment + ClusterIP Service
- **k8s/backend-deployment.yaml** - Auth backend Deployment + Service
- **k8s/worker-deployment.yaml** - BullMQ Worker Deployment (init containers for db/redis readiness)
- **k8s/frontend-deployment.yaml** - React+Nginx Deployment + Service
- **k8s/ingress.yaml** - Ingress controller for external access (nginx class)
- **k8s/backup-cronjob.yaml** - Daily PostgreSQL backup CronJob (2 AM UTC)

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
