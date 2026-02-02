# Kubernetes Deployment & Troubleshooting Guide 🔧

This document captures the exact changes and checks we made to get the stack working on Docker Desktop Kubernetes. It is a definitive, step-by-step reference for engineers deploying or debugging the CRM in a Kubernetes cluster.

---

## Prerequisites
- Docker Desktop (Windows/macOS) with **Kubernetes enabled**
- kubectl access to your cluster
- nginx-ingress controller (we use nginx-ingress v1.8.1)
- Images built and available on the node (local registry or built on Docker Desktop)

> Note: this guide assumes Docker Desktop's local Kubernetes cluster. For cloud clusters, adapt storageClass, ingress class and load balancer notes.

---

## Key fixes implemented (summary)
- Backend Docker build context changed to repository root so Prisma schema is included in the image
- Postgres StatefulSet uses an initContainer + pod-level `fsGroup` and non-root `runAsUser=999` to avoid permission errors
- Ingress split: separate Ingress resources for API (with rewrite) and frontend/auth (no rewrite) to avoid accidental path rewriting
- Auth backend service port is **4001** (not 4000); ensure Ingress points to 4001

---

## Build images (recommended)
Build from the repository root so shared directories (e.g., `prisma/`) are included in images:

```bash
# From repo root
# API (server + worker share build artifacts in our image layout)
docker build -t crm-api:latest .

# Backend (auth service) - IMPORTANT: build context is repo root so prisma/ is copied into the image
docker build -t crm-backend:latest -f backend/Dockerfile .

# Frontend (nginx + built assets)
docker build -t crm-frontend:latest -f frontend/Dockerfile ./frontend
```

Why this matters: earlier builds used `-f backend/Dockerfile ./backend` which prevented copying `prisma/schema.prisma` into the image; PrismaClient fails at runtime if `schema.prisma` is missing.

---

## Apply manifests (order matters)
1. `kubectl apply -f k8s/pvcs.yaml` (PVs/PVCs)
2. `kubectl apply -f k8s/secret.yaml && kubectl apply -f k8s/configmap.yaml`
3. `kubectl apply -f k8s/db-statefulset.yaml` and wait until db is Ready
4. `kubectl apply -f k8s/redis-deployment.yaml && kubectl apply -f k8s/services.yaml`
5. `kubectl wait --for=condition=ready pod -l app=db --timeout=300s`
6. `kubectl apply -f k8s/api-deployment.yaml && kubectl apply -f k8s/backend-deployment.yaml && kubectl apply -f k8s/worker-deployment.yaml`
7. `kubectl apply -f k8s/frontend-deployment.yaml` and apply `k8s/ingress.yaml` (or the pair of Ingress resources) 

You can apply all at once, but for deterministic startup the above order is recommended.

---

## PostgreSQL: root-of-problem & fix
Problem: Postgres container failed at startup because init steps required root-owned operations while runtime must be non-root.

Fix implemented:
- Use the image entrypoint (remove explicit `command:`), pass `args:` when needed
- Add an `initContainer` (busybox) that runs as root to create `/var/lib/postgresql/data` and chown it to `999:999`
- Set pod-level `securityContext.fsGroup: 999`
- Set container-level `runAsUser: 999`, `runAsGroup: 999`, and `runAsNonRoot: true` and deny privilege escalation

This pattern ensures the official `postgres:15.8-alpine` entrypoint can initialize correctly and the runtime drops to non-root.

---

## Ingress & path rewrites
- API requires rewriting (`/api/...` → `/...`), while Auth (`/auth`) and Frontend (`/`) must be preserved.
- nginx-ingress annotations apply per-Ingress resource, so the solution was to split into two Ingress resources:
  - `crm-api-ingress` (with `use-regex: true` and `rewrite-target: /$2` for `/api(/|$)(.*)`)
  - `crm-frontend-ingress` (no rewrite; forwards `/` and `/auth` directly)

Result: `/api/v1/...` rewrites to `/v1/...`; `/auth/login` is routed unchanged to the backend on port **4001**.

---

## Running migrations & seeding
After DB is Ready, run migrations inside an existing `backend` pod so it uses the same environment (including `DATABASE_URL`):

```bash
kubectl exec -it deployment/backend -- npx prisma migrate deploy
```

Create the default admin user (example):

> ⚠️ **SECURITY WARNING**: The example below uses a hard-coded password (`Admin123!`) for demonstration purposes **ONLY**. This password is suitable for local development and testing environments only. **DO NOT use this password in shared, staging, or production environments.**
>
> For non-local deployments:
> - Use a **strong, unique password** (e.g., generated with `openssl rand -base64 32`)
> - Store credentials in **Kubernetes Secrets** and inject them via environment variables
>   - Note: Standard Secrets use base64 encoding, not encryption. Enable [encryption at rest](https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/) or use [sealed-secrets](https://github.com/bitnami-labs/sealed-secrets) / [external-secrets](https://external-secrets.io/) for production
> - Consider using a secret management solution (HashiCorp Vault, AWS Secrets Manager, etc.)
> - Rotate admin credentials regularly and follow your organization's security policies
> **⚠️ SECURITY WARNING**  
> The example below uses a **hard-coded password (`Admin123!`)** for demonstration purposes only.  
> **DO NOT use this password** in production, shared environments, or any non-local cluster.  
>   
> For production deployments:
> - Use a **strong, unique password** (minimum 16 characters, mix of letters, numbers, symbols)
> - Store credentials in **Kubernetes Secrets** and reference them via environment variables
> - Consider using a **secrets manager** (e.g., HashiCorp Vault, AWS Secrets Manager, Azure Key Vault)
> - Rotate passwords regularly and enforce multi-factor authentication where possible

```bash
kubectl exec -it deployment/backend -- node -e "(async () => { const { PrismaClient } = await import('@prisma/client'); const bcrypt = (await import('bcryptjs')).default; const prisma = new PrismaClient(); const orgId = '00000000-0000-0000-0000-000000000001'; const email = 'admin@crm.local'; const password = 'Admin123!'; await prisma.organization.upsert({ where: { id: orgId }, update: {}, create: { id: orgId, name: 'Acme Org' } }); const hashedPassword = await bcrypt.hash(password, 10); await prisma.user.upsert({ where: { organizationId_email: { organizationId: orgId, email } }, update: { hashedPassword, role: 'admin', name: 'Admin User' }, create: { organizationId: orgId, email, hashedPassword, role: 'admin', name: 'Admin User' } }); await prisma.$disconnect(); console.log('Seeded admin:', email); })().catch((e) => { console.error(e); process.exit(1); });"
```

---

## Verification & debugging checklist ✅
- Pods are Ready: `kubectl get pods -o wide`
- DB accepts connections: `kubectl exec -it statefulset/db -- pg_isready` or `kubectl logs <db-pod>`
- API health: `curl http://localhost/api/v1/healthz` (via Ingress)
- Auth endpoint (⚠️ uses default test credentials from seeding example above): `curl -X POST http://localhost/auth/login -H 'Content-Type: application/json' -d '{"email":"admin@crm.local","password":"Admin123!","organizationId":"00000000-0000-0000-0000-000000000001"}'`
- Check logs for container issues: `kubectl logs deployment/backend -f` and `kubectl logs statefulset/db -f`
- Check PVCs: `kubectl get pvc` and `kubectl describe pvc db-data`
- Pods events: `kubectl describe pod <pod-name>`

---

## Common failure modes and fixes
- PrismaClient complains schema is missing: Ensure backend image was built from repo root so `prisma/schema.prisma` is present
- Postgres permission errors: Confirm initContainer ran successfully and `fsGroup`/permissions are set to `999`
- 404 for `/auth/login`: Verify the ingress pointing to `backend` service port **4001** and ensure there is no rewrite on `/auth`
- Session cookies not set: Check ingress proxy headers, cookie attributes (Secure/HttpOnly), and `nginx.ingress.kubernetes.io/proxy-buffering` if very large responses

---

## Notes & links
- See `k8s/*.yaml` for the concrete manifests used during testing
- This project uses Docker Desktop cluster and `nginx` ingress class in tests

---

## Quick verification commands (copy & paste) ✅
Run these immediately after applying manifests to confirm the cluster, DB, and services are healthy.

**Note**: These commands use the default test credentials (`Admin123!`) from the seeding example above. For non-local environments, replace the password in the curl command below with your actual admin password from the seeding step.
> **Note:** These commands use the example admin credentials from above. See the security warning in the "Running migrations & seeding" section regarding password usage.

# Wait for Postgres to become Ready
kubectl wait --for=condition=ready pod -l app=db --timeout=300s

# Confirm pods are Ready (shows status and node)
kubectl get pods -o wide

# Tail logs to inspect startup errors
kubectl logs deployment/backend -f
kubectl logs statefulset/db -f

# Check Postgres is accepting connections (expected: "accepting connections")
kubectl exec -it statefulset/db -- pg_isready

# Run Prisma migrations (one-off job)
kubectl run --rm -it migrate --image=crm-api:latest -- npx prisma migrate deploy

# (Optional) Seed the default admin user (one-liner copied from docs)
kubectl exec -it deployment/backend -- node -e "(async () => { /* see docs for full seed script */ })()"

# Verify API via Ingress (expected: 200 / JSON)
curl --fail http://localhost/api/v1/healthz && echo 'API OK'

# Verify Auth login (expected: JSON user + tokens)
curl -s -X POST http://localhost/auth/login -H 'Content-Type: application/json' -d '{"email":"admin@crm.local","password":"Admin123!","organizationId":"00000000-0000-0000-0000-000000000001"}'

# Port-forward frontend locally (if Ingress not available) and open http://localhost:8080
kubectl port-forward svc/frontend 8080:8080 &

# Inspect persistent volumes
kubectl get pvc
kubectl describe pvc db-data

Expected results: health endpoints return 200 OK, `pg_isready` reports `accepting connections`, login returns a user object (HTTP 200) and tokens, and application pods remain in Ready state.

---

## Possible follow-ups
- Add verification snippets as inline comments in critical manifests (`db-statefulset.yaml`, `ingress.yaml`)
- Automate health checks with a readiness/liveness probe script
- Document cloud-specific adaptations (EKS, GKE, AKS)
