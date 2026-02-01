# Kubernetes Manifests Overview

This folder contains the Kubernetes manifests used to run the CRM stack locally (Docker Desktop) or in a cluster.

Files:
- `pvcs.yaml` – PersistentVolumeClaims for db/redis/backups
- `secret.yaml` – Kubernetes Secrets (DB credentials, JWT secrets, webhook secrets)
- `configmap.yaml` – PostgreSQL config & backup scripts
- `db-statefulset.yaml` – Postgres StatefulSet (initContainer, securityContext, readiness probes)
- `redis-deployment.yaml` – Redis Deployment with persistence
- `services.yaml` – ClusterIP/Headless services
- `api-deployment.yaml` – Fastify API
- `backend-deployment.yaml` – Auth service
- `worker-deployment.yaml` – BullMQ worker (depends on db + redis)
- `frontend-deployment.yaml` – React + Nginx
- `ingress.yaml` – Ingress resources (split for rewrite/no-rewrite)
- `backup-cronjob.yaml` – Daily DB backups

Usage notes
1. Apply resources in the order explained in `docs/kubernetes-deployment.md`.
2. If you change container images, build with repo root as build context (important for the backend Dockerfile and prisma).
3. Confirm `db` is Ready before you apply API/backend/worker deployments.

Debug commands
- `kubectl get pods -o wide`
- `kubectl logs deployment/backend -f`
- `kubectl describe pod <pod>`
- `kubectl get pvc`

See `docs/kubernetes-deployment.md` for a detailed guide with explanations, commands and troubleshooting steps.
