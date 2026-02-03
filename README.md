# OhMy CRM

[![Build Status](https://img.shields.io/github/actions/workflow/status/japperJ/CRM---KUBE/ci.yml?branch=main&style=flat-square)](https://github.com/japperJ/CRM---KUBE/actions)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg?style=flat-square)](https://nodejs.org)
[![Docker Ready](https://img.shields.io/badge/docker-ready-2496ED?style=flat-square&logo=docker)](https://www.docker.com)

A **production-ready, multi-tenant CRM platform** designed for businesses that need secure, self-hosted customer relationship management. Deploy in minutes with Docker, scale to thousands of organizations with built-in row-level security, and integrate seamlessly via webhooks and REST APIs.

## ✨ Key Features

- **🔐 True Multi-Tenancy** – PostgreSQL row-level security (RLS) ensures complete data isolation between organizations
- **🔑 Dual Authentication** – JWT tokens for UI + API keys for integrations
- **⚡ Real-time Webhooks** – BullMQ-powered background jobs with automatic retries and circuit breaker pattern
- **📞 Smart Lookup** – Phone number fuzzy matching with Redis caching for instant contact resolution
- **🏗️ Microservices Architecture** – Separate, scalable services for API, auth, and workers
- **☸️ Kubernetes Ready** – Complete manifests for Docker Desktop and production clusters
- **📊 Observable** – Prometheus metrics, structured logging, and Sentry integration
- **🧪 Thoroughly Tested** – 13+ E2E tests (Playwright) + unit tests with 45%+ coverage
- **🚀 Enterprise Features** – Rate limiting (100 req/min), soft deletes, encryption at rest, audit logging

## 🚀 Quick Start (30 seconds)

```bash
# Clone and navigate
git clone https://github.com/japperJ/CRM---KUBE.git
cd CRM---KUBE

# Start everything in Docker
docker compose up --build

# Apply database migrations
docker compose run --rm api npx prisma migrate deploy

# Create default admin user
docker compose exec backend node -e "const {PrismaClient}=await import('@prisma/client');const bcrypt=(await import('bcryptjs')).default;const prisma=new PrismaClient();const orgId='00000000-0000-0000-0000-000000000001';await prisma.organization.upsert({where:{id:orgId},update:{},create:{id:orgId,name:'Acme Org'}});const hashedPassword=await bcrypt.hash('Admin123!',10);await prisma.user.upsert({where:{organizationId_email:{organizationId:orgId,email:'admin@crm.local'}},update:{hashedPassword,role:'admin',name:'Admin User'},create:{organizationId:orgId,email:'admin@crm.local',hashedPassword,role:'admin',name:'Admin User'}});await prisma.\$disconnect();console.log('✅ Admin created: admin@crm.local / Admin123!');"
```

**Now open** http://localhost:8080 and log in with:
- **Email**: `admin@crm.local`
- **Password**: `Admin123!`

That's it! 🎉

## 📐 Architecture Overview

```
┌─────────────┐
│  React App  │ (Vite)
│  (Frontend) │
└──────┬──────┘
       │
       ▼
   ┌──────────┐         ┌──────────┐
   │  Nginx   │◄────────►│ Fastify  │  /v1/* routes
   │ (Proxy)  │         │   API    │
   └──────────┘         └──────────┘
       ▲                      ▲
       │                      │
       │                  ┌───┴─────────┐
       │                  │             │
   ┌───┴────────┐    ┌────────────┐  ┌──────┐
   │  Express   │    │ PostgreSQL │  │Redis │
   │   Auth     │    │  (RLS)     │  │(Jobs)│
   │  Service   │    │            │  │      │
   └────────────┘    └────────────┘  └──────┘
                            ▲
                            │
                     ┌──────┘
                     │
                ┌────────────┐
                │  BullMQ    │
                │   Worker   │ (Webhooks)
                └────────────┘
```

- **Frontend**: React + Vite, served by Nginx
- **API**: Fastify with Swagger docs at `/documentation`
- **Auth**: Express service, JWT + API keys
- **Database**: PostgreSQL with RLS for tenant isolation
- **Cache**: Redis for webhooks, rate limiting, session storage
- **Worker**: BullMQ background jobs for reliable webhook delivery

## 📚 What You Can Do

| Feature | Example |
|---------|---------|
| **Contacts** | Add, search, and organize customer contact information |
| **Companies** | Track accounts, emails, and phone numbers |
| **Opportunities** | Manage deals, stages, and close forecasts |
| **Activities** | Log calls, meetings, emails, and tasks |
| **Leads** | Convert prospects through the sales pipeline |
| **Webhooks** | Real-time events when data changes (with automatic retries) |
| **API Keys** | Programmatic access for integrations |
| **Multi-Org** | Support unlimited organizations with complete data isolation |

---

## 📖 Documentation

**Complete documentation** is available in the `/docs` folder:

| Document | Purpose |
|----------|---------|
| [docs/README.md](docs/README.md) | Documentation index & navigation |
| [docs/multi-tenancy.md](docs/multi-tenancy.md) | How multi-tenant isolation works (RLS + organizationId) |
| [docs/postgres-schema.md](docs/postgres-schema.md) | Database schema and indexes |
| [docs/containers.md](docs/containers.md) | Service architecture and data flow |
| [docs/production-runbook.md](docs/production-runbook.md) | Deployment & operations guide |
| [docs/kubernetes-deployment.md](docs/kubernetes-deployment.md) | K8s manifests and troubleshooting |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | REST API reference (all endpoints) |
| [SECURITY.md](SECURITY.md) | Security policies, audit log, and vulnerability reports |
| [frontend/README.md](frontend/README.md) | React app development guide |

---

## 🔌 API Overview

All API endpoints are prefixed with `/v1/` and require authentication:

**Authentication Methods:**
```bash
# Option 1: JWT token (from login)
curl -H "Authorization: Bearer <jwt_token>" http://localhost:3001/v1/contacts

# Option 2: API key (for integrations)
curl -H "Authorization: Bearer <api_key>" http://localhost:3001/v1/contacts
```

**Interactive Docs:**
- Swagger UI: http://localhost:3001/documentation
- OpenAPI JSON: http://localhost:3001/documentation/json
- Health check: http://localhost:3001/healthz
- Prometheus metrics: http://localhost:3001/metrics

**Core Endpoints:**
- `GET /v1/contacts` – List contacts with pagination and search
- `POST /v1/contacts` – Create new contact
- `GET /v1/companies` – List companies
- `GET /v1/opportunities` – List deals
- `GET /v1/lookup/phone` – Fuzzy match contacts by phone number
- `POST /v1/webhooks` – Subscribe to events
- See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for complete reference

---

## 🛠️ Detailed Installation & Deployment

### Docker Compose (Local Development)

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

### Kubernetes (Production / Docker Desktop)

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

## Troubleshooting

- **Fresh install / schema errors:** make sure you ran migrations. If you want to reset everything:
  ```bash
  docker compose down -v
  docker compose up --build
  docker compose run --rm api npx prisma migrate deploy
  ```

- **Login fails:** ensure you created the default admin user (see "Create the default admin user" above).

- **RLS / data isolation issues:** Run `docker compose exec -T db psql -U crm -d crm < db/migrations/0001_rls_and_indexes.sql` to enable RLS policies.

- **Webhook delivery not working:** Check that Redis is running (`docker compose ps` should show `redis` healthy) and BullMQ worker is active (`docker compose logs worker`).

- **API not responding:** Verify migrations completed (`docker compose logs api` for details) and check `http://localhost:3001/healthz`.

---

## 🧪 Testing

The CRM includes comprehensive test coverage:

### Unit Tests (Vitest)
```bash
npm test           # Run all tests
npm run test:watch # Watch mode
```

### E2E Tests (Playwright)
```bash
npx playwright test        # Run all E2E tests
npx playwright test --ui   # Interactive UI mode
npx playwright test e2e/auth.spec.ts  # Specific test file
```

**Test Coverage:**
- 13+ E2E tests (auth, dashboard, contacts, companies, deals, activities)
- 20+ unit tests (RLS helpers, worker jobs, API routes)
- ~45% estimated code coverage

---

## 📋 CI/CD Pipeline

GitHub Actions automatically:
- ✅ Lint code on every pull request
- ✅ Run unit tests
- ✅ Run E2E tests
- ✅ Build Docker images
- ✅ Scan for vulnerabilities (Trivy)
- ✅ Push images to registry

**Workflow:** `.github/workflows/ci.yml`

---

## 🔒 Security & Compliance

- **Row-Level Security (RLS):** PostgreSQL enforces tenant isolation at the database level
- **Encrypted Secrets:** Webhook secrets encrypted at rest
- **Rate Limiting:** 100 requests/minute per token/IP
- **Input Validation:** All inputs validated with Zod before database access
- **Secure Cookies:** httpOnly, secure, sameSite=strict in production
- **Audit Logging:** Structured logs with sensitive data redaction
- **Security Scan:** CodeQL + Trivy vulnerability scanning on every build

See [SECURITY.md](SECURITY.md) for full security policy and audit log.

---

## 🤝 Contributing

We welcome contributions! Here's how to get started:

### Development Setup
1. Fork the repository
2. Clone your fork and create a feature branch: `git checkout -b feat/my-feature`
3. Follow the architecture patterns in [.github/copilot-instructions.md](.github/copilot-instructions.md)
4. Write tests for new functionality
5. Ensure all tests pass: `npm test && npx playwright test`
6. Commit with clear messages: `git commit -m "feat: add feature X"`
7. Open a pull request with a description of your changes

### Coding Guidelines
- Follow TypeScript best practices (strict mode enabled)
- Use Zod schemas for all input validation
- Wrap all DB queries with `withOrg()` for RLS compliance
- Sanitize sensitive data in logs
- Write E2E tests for new user-facing features
- Update documentation if behavior changes

### Running Locally
```bash
# Install dependencies
npm install
cd backend && npm install

# Start the full stack
docker compose up --build

# In another terminal, watch for TypeScript changes
npm run dev

# Run tests continuously
npm run test:watch
```

---

## 📞 Getting Help & Support

- **Complete Documentation:** See [docs/README.md](docs/README.md) for architecture, deployment, and operations guides
- **API Reference:** Interactive Swagger UI at http://localhost:3001/documentation
- **Copilot Instructions:** [.github/copilot-instructions.md](.github/copilot-instructions.md) guides for AI coding agents
- **Report Issues:** [GitHub Issues](https://github.com/japperJ/CRM---KUBE/issues)
- **Ask Questions:** [GitHub Discussions](https://github.com/japperJ/CRM---KUBE/discussions)
- **Security:** See [SECURITY.md](SECURITY.md) for vulnerability reporting

---

## 📄 License

This project is licensed under the **MIT License** – see [LICENSE](LICENSE) for details.

You're free to use, modify, and distribute this software in personal or commercial projects.

---

**Made with ❤️ by japperJ**
