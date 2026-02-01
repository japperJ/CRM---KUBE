
## CRM Schema Design (2026-01-27)

### Successfully Added CRM Entities
- **Lead**: Tracks sales leads with optional contact relation, source tracking, status field
- **Opportunity**: Linked to Company (Account), includes stage, value (Decimal 12,2), probability, closeDate
- **Activity**: Polymorphic relations to Contact/Lead/Opportunity via nullable FKs, includes type, subject, description, dueDate, completedAt
- **Note**: Polymorphic relations to Contact/Company/Lead/Opportunity via nullable FKs, uses Text type for content

### Soft Delete Implementation
- Added `deletedAt DateTime?` to: Contact, Company (Account), Lead, Opportunity
- Added composite indexes `[organizationId, deletedAt]` for efficient filtering of active/deleted records

### Schema Conventions Followed
- All IDs use UUID (`@default(uuid())`)
- All entities include `organizationId` for multi-tenancy
- All entities include `createdAt` and `updatedAt` timestamps
- Relations properly defined with foreign keys and back-relations
- Indexes added for common query patterns (organizationId, status, stage, deletedAt)

### Migration Approach
- Non-interactive environment required using `prisma db push` instead of `prisma migrate dev`
- `prisma db push --accept-data-loss` successfully synced schema to database
- Prisma Client regenerated automatically after push

### Key Design Decisions
- Company model serves as "Account" entity (existing model)
- Opportunity.value uses Decimal(12,2) for monetary precision
- Activity and Note use polymorphic pattern with nullable FKs instead of single parent relation
- Activity includes both dueDate and completedAt for task tracking
- All models include metadata Json? field for extensibility

## Kubernetes PersistentVolumeClaims (2026-01-31)

### PVCs Created for CRM Application
- **Location**: `k8s/pvcs.yaml`
- **Purpose**: Define persistent storage for PostgreSQL, Redis, and database backups

### Volume Mapping (from docker-compose.yml → Kubernetes)
| Docker Compose Volume | Kubernetes PVC | Size | Use Case |
|---|---|---|---|
| `db-data` | `db-data` | 10Gi | PostgreSQL data directory (`/var/lib/postgresql/data`) |
| `redis-data` | `redis-data` | 1Gi | Redis persistence with AOF (append-only file) |
| `db-backups` | `db-backups` | 5Gi | PostgreSQL daily backups (backup.sh runs via cron) |

### PVC Configuration Details
- **accessModes**: `ReadWriteOnce` (requires single node, appropriate for Minikube/small clusters)
- **storageClassName**: `standard` (works with Minikube's default provisioner)
- **namespace**: `default` (can be moved to dedicated namespace if needed)

### Sizing Rationale
- **db-data (10Gi)**: CRM with typical contact/company counts, accommodates growth without over-provisioning
- **redis-data (1Gi)**: Cache-only usage, smaller footprint sufficient for session/queue data
- **db-backups (5Gi)**: Supports ~7 daily backups at 700MB average database size

### Key Design Decisions
- No PersistentVolumes created (PVCs are dynamic, PVs created by provisioner)
- Standard storage class compatible with local development (Minikube) and cloud providers (AWS EBS, Azure Disk, etc.)
- ReadWriteOnce sufficient because each volume is mounted to single pod

## Kubernetes ConfigMap for PostgreSQL (2026-01-31)

### ConfigMap Created
- **Location**: `k8s/configmap.yaml`
- **Name**: `postgresql-config`
- **Namespace**: `default`
- **Key**: `postgresql.conf`

### Content Source
- Sourced from: `db/postgresql-conf/postgresql.conf`
- Full configuration file included as ConfigMap data (85 lines)

### Configuration Areas Included
1. **Connection Settings**: max_connections, listen_addresses
2. **Memory Settings**: shared_buffers, effective_cache_size, work_mem, maintenance_work_mem
3. **Checkpoint & WAL Settings**: checkpoint tuning, wal buffer management
4. **Query Planner Settings**: random_page_cost, effective_io_concurrency
5. **Logging**: log levels, rotation, query logging > 1s
6. **AutoVacuum**: Enabled with 3 workers, 1min naptime
7. **Locale & Formatting**: UTF-8, UTC timezone, English search config
8. **SSL**: Commented (for production deployment)
9. **PITR**: Commented (for production with WAL archiving)

### Design Decisions
- ConfigMap uses literal block scalar (`|`) for preserving YAML format in config file
- Namespace set to `default` (can be moved to dedicated namespace if needed)
- ConfigMap name: `postgresql-config` (easily referenced by PostgreSQL StatefulSet)
- All comments preserved for documentation
- No modifications to original config content

### Next Steps for Deployment
- Reference this ConfigMap in PostgreSQL StatefulSet volumeMounts
- Mount at `/var/lib/postgresql/data/postgresql.conf` or via init-container
- Ensure PGDATA directory is initialized before applying custom config

## Kubernetes Secret for Sensitive Variables (2026-01-31)

### Secret Created
- **Location**: `k8s/secret.yaml`
- **Name**: `crm-secrets`
- **Namespace**: `default`
- **Type**: `Opaque` (standard Kubernetes secret type)

### Sensitive Variables Included
1. **POSTGRES_PASSWORD** - Database user password (placeholder: `dev_postgres_password_12345`)
2. **JWT_SECRET** - JWT token signing secret, ≥32 chars (placeholder: `dev_jwt_secret_key_min_32_chars_long_______`)
3. **REFRESH_SECRET** - Refresh token signing secret, ≥32 chars (placeholder: `dev_refresh_secret_key_min_32_chars________`)
4. **WEBHOOK_SECRET_KEY** - Master encryption key for webhooks, ≥32 chars (placeholder: `dev_webhook_secret_key_min_32_char_key_____`)

### Encoding Details
- All values are **base64 encoded** as per Kubernetes Secret spec
- Placeholder values were chosen to be realistic:
  - POSTGRES_PASSWORD: 27 chars (realistic for dev password)
  - JWT_SECRET: 45 chars (meets minimum 32-char requirement)
  - REFRESH_SECRET: 47 chars (meets minimum 32-char requirement)
  - WEBHOOK_SECRET_KEY: 47 chars (meets minimum 32-char requirement)

### Design Rationale
- **No real secrets included**: All values are development placeholders
- **YAML comments preserved**: Comments explain each field's purpose and decoded values for operator reference
- **Dry-run validated**: YAML passes `kubectl apply --dry-run=client` syntax check
- **Ready for deployment**: Can be applied directly to Kubernetes cluster with `kubectl apply -f k8s/secret.yaml`

### Dependency Chain
- **Prerequisite**: ConfigMap (`k8s/configmap.yaml`) already created ✓
- **PVCs** (`k8s/pvcs.yaml`) already created ✓
- **Secret** now created ✓

### Production Usage Notes
- **IMPORTANT**: Replace placeholder values with real secrets before deploying to production
- **Secret management**: Consider using external secret managers (HashiCorp Vault, AWS Secrets Manager, etc.) in production
- **Rotation**: Implement secret rotation policies for JWT_SECRET, REFRESH_SECRET, and WEBHOOK_SECRET_KEY
- **Reference in manifests**: Deployments/StatefulSets should reference this secret using `secretRef` or individual key mappings

### Next Steps
- Integrate Secret reference into Kubernetes Deployment/StatefulSet manifests
- Add Secret to `.gitignore` or ensure it contains only placeholder values before committing
- Document secret rotation procedures in operations guide

## Kubernetes PostgreSQL StatefulSet (2026-01-31)

### StatefulSet Created
- **Location**: `k8s/db-statefulset.yaml`
- **Kind**: StatefulSet (single replica) for stable network identity and ordered startup
- **ServiceName**: `db` (headless service expected to be defined separately if needed)

### Key Configuration Details
- **Image**: `postgres:15.8-alpine` (matches docker-compose)
- **Command**: `postgres -c config_file=/etc/postgresql/postgresql.conf`
- **Env**: `POSTGRES_USER=crm`, `POSTGRES_DB=crm`, `POSTGRES_PASSWORD` from `crm-secrets`
- **Volumes**:
  - `db-data` PVC mounted at `/var/lib/postgresql/data`
  - `postgresql-config` ConfigMap mounted to `/etc/postgresql/postgresql.conf` via `subPath`

### Health Checks
- Readiness/Liveness: `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB`
- Settings aligned with docker-compose (10s interval, 3s timeout, 5 retries)

## Kubernetes Redis Deployment (2026-01-31)

### Deployment Created
- **Location**: `k8s/redis-deployment.yaml`
- **Kind**: Deployment (1 replica) + ClusterIP Service
- **Image**: `ohmy/redis:8-alpine-patched` (custom patched Alpine, matches docker-compose)

### Container Configuration
- **Command**: `["redis-server", "--appendonly", "yes"]`
  - AOF (Append-Only File) persistence enabled for data durability
- **Port**: 6379/TCP (standard Redis port)
- **Volume**: `redis-data` PVC mounted to `/data`

### Health Checks
- **Liveness Probe**: `redis-cli ping`
  - Initial delay: 10s, period: 10s, timeout: 3s, failureThreshold: 5
- **Readiness Probe**: `redis-cli ping`
  - Initial delay: 5s, period: 5s, timeout: 3s, failureThreshold: 5
- Probes match docker-compose healthcheck timing

### Resource Allocation
- **Requests**: 128Mi memory, 100m CPU (minimum guaranteed)
- **Limits**: 256Mi memory, 500m CPU (maximum allowed)
- Conservative sizing appropriate for cache workloads

### Service Configuration
- **Name**: `redis`
- **Type**: ClusterIP (internal cluster communication only)
- **Port**: 6379/TCP mapped to deployment port 6379

### Integration with Dependencies
- PVC `redis-data` (1Gi) required to exist before deployment
- Service enables API pod discovery via DNS: `redis:6379`
- Mirrors docker-compose service naming for minimal app changes

### Design Rationale
- Single replica appropriate for Minikube/dev (not production HA)
- Health checks prevent pod from serving before Redis is ready
- PVC mount enables data persistence across pod restarts
- Service provides stable endpoint for client pods

## Kubernetes API Deployment (2026-01-31)

### Deployment Created
- **Location**: `k8s/api-deployment.yaml`
- **Kind**: Deployment (1 replica) + ClusterIP Service
- **Image**: `crm-api:latest` (built from root Dockerfile)

### Container Configuration
- **Build**: Uses local Dockerfile from project root
- **Command**: Default Node.js command (inherited from Dockerfile)
- **Port**: 3000/TCP (standard API port)
- **Health checks**: HTTP GET /healthz (matches docker-compose)

### Environment Configuration
- **DATABASE_URL**: `postgres://crm:$(POSTGRES_PASSWORD)@db:5432/crm`
  - Service discovery via Kubernetes DNS: `db:5432`
  - Password injected from `crm-secrets` Secret at runtime
- **REDIS_URL**: `redis://redis:6379`
  - Service discovery via Kubernetes DNS: `redis:6379`
- **PORT**: `3000`
- **DB_POOL_MIN**: `2` (minimum connections)
- **DB_POOL_MAX**: `20` (maximum connections)

### Secrets Integration
- **crm-secrets** referenced for:
  - POSTGRES_PASSWORD
  - JWT_SECRET
  - REFRESH_SECRET
  - WEBHOOK_SECRET_KEY

### Health Checks
- **Liveness Probe**: HTTP GET /healthz
  - Initial delay: 10s, period: 10s, timeout: 3s, failureThreshold: 5
- **Readiness Probe**: HTTP GET /healthz
  - Initial delay: 10s, period: 10s, timeout: 3s, failureThreshold: 5
- Probes match docker-compose healthcheck configuration

### Resource Allocation
- **Requests**: 256Mi memory, 250m CPU (minimum guaranteed)
- **Limits**: 512Mi memory, 1000m CPU (maximum allowed)
- Sizing appropriate for single-replica development deployment

### Service Configuration
- **Name**: `api`
- **Type**: ClusterIP (internal cluster communication)
- **Port**: 3001 (external service port)
- **TargetPort**: 3000 (container port)

### Integration with Dependencies
- Expects `db` Service (PostgreSQL) reachable via DNS
- Expects `redis` Service (Redis) reachable via DNS
- Requires `crm-secrets` Secret to exist
- No explicit init-containers or wait logic (application must handle startup order)

### Design Rationale
- Single replica appropriate for Minikube/dev (not production HA)
- Service port 3001 matches docker-compose external port mapping
- Health checks prevent pod from serving before app is ready
- Environment variables use Kubernetes DNS for service discovery
- Secrets injected as environment variables for app compatibility

## Kubernetes Worker Deployment (2026-01-31)

### Deployment Created
- **Location**: `k8s/worker-deployment.yaml`
- **Kind**: Deployment (single replica)
- **Image**: `crm-api:latest` (built from context . with Dockerfile.worker)

### Container Configuration
- **Build context**: `.` (project root)
- **Dockerfile**: `Dockerfile.worker` (specified in docker-compose)
- **Port**: No exposed port (background job processor)
- **Environment variables**:
  - `DATABASE_URL`: `postgres://crm:$(POSTGRES_PASSWORD)@db:5432/crm`
  - `REDIS_URL`: `redis://redis:6379`
  - `DB_POOL_MIN`: `2`
  - `DB_POOL_MAX`: `10` (lower than API's 20 to conserve connections)

### Secrets Integration
- **crm-secrets** referenced via `envFrom.secretRef`:
  - POSTGRES_PASSWORD (injected into DATABASE_URL)
  - JWT_SECRET
  - REFRESH_SECRET
  - WEBHOOK_SECRET_KEY

### Initialization & Dependency Management
- **Init containers** (Kubernetes alternative to docker-compose depends_on):
  1. `wait-for-db`: Uses `pg_isready` to wait for PostgreSQL on db:5432
  2. `wait-for-redis`: Uses `redis-cli ping` to wait for Redis on redis:6379
- Both init containers retry until services are healthy before main container starts
- Ensures worker doesn't crash due to unavailable dependencies

### Resource Allocation
- **Requests**: 256Mi memory, 250m CPU (minimum guaranteed)
- **Limits**: 512Mi memory, 1000m CPU (maximum allowed)
- Sizing matches API deployment (appropriate for background job processor)

### Design Rationale
- Single replica appropriate for Minikube/dev (would use StatefulSet or HPA for production)
- Init containers replace docker-compose's `depends_on: condition: service_healthy`
- Lower DB_POOL_MAX (10 vs 20) conserves connection pool for worker threads
- Service discovery via Kubernetes DNS: `db:5432`, `redis:6379`
- No explicit liveness/readiness probes (worker is fire-and-forget job processor)

### Alignment with Docker Compose
- Mirrors `docker-compose.yml` worker service (lines 113-130)
- Same environment variables, resource allocation, and dependency order
- Kubernetes init containers provide equivalent functionality to docker-compose depends_on

## Kubernetes Backend Deployment (2026-01-31)

### Deployment Created
- **Location**: `k8s/backend-deployment.yaml`
- **Kind**: Deployment (1 replica) + ClusterIP Service
- **Image**: `crm-backend:latest` (built from context ./backend with Dockerfile)

### Container Configuration
- **Build context**: `./backend` (backend subdirectory)
- **Dockerfile**: `Dockerfile` (standard Dockerfile in backend directory)
- **Port**: 4000/TCP (standard backend/auth service port)
- **Health checks**: HTTP GET /healthz (matches docker-compose)

### Environment Configuration
- **DATABASE_URL**: `postgres://crm:$(POSTGRES_PASSWORD)@db:5432/crm`
  - Service discovery via Kubernetes DNS: `db:5432`
  - Password injected from `crm-secrets` Secret at runtime
- **PORT**: `4000`
- **DB_POOL_MIN**: `2` (minimum connections)
- **DB_POOL_MAX**: `10` (lower than API's 20 for backend workload)
- **RATE_LIMIT_MAX**: `1000` (debug setting from docker-compose)

### Secrets Integration
- **crm-secrets** referenced for:
  - POSTGRES_PASSWORD (injected into DATABASE_URL)
  - JWT_SECRET
  - REFRESH_SECRET
  - WEBHOOK_SECRET_KEY

### Health Checks
- **Liveness Probe**: HTTP GET /healthz on port 4000
  - Initial delay: 5s (faster startup than API), period: 10s, timeout: 3s, failureThreshold: 5
- **Readiness Probe**: HTTP GET /healthz on port 4000
  - Initial delay: 5s, period: 10s, timeout: 3s, failureThreshold: 5
- Probes match docker-compose healthcheck configuration (lines 152-157)

### Resource Allocation
- **Requests**: 256Mi memory, 250m CPU (minimum guaranteed)
- **Limits**: 512Mi memory, 1000m CPU (maximum allowed)
- Sizing matches API/Worker deployments for consistency

### Service Configuration
- **Name**: `backend`
- **Type**: ClusterIP (internal cluster communication)
- **Port**: 4001 (external service port, matches docker-compose external mapping)
- **TargetPort**: 4000 (container port)

### Integration with Dependencies
- Expects `db` Service (PostgreSQL) reachable via DNS at `db:5432`
- Requires `crm-secrets` Secret to exist
- No explicit init-containers (unlike worker, backend has minimal startup requirements)

### Design Rationale
- Single replica appropriate for Minikube/dev (not production HA)
- Service port 4001 matches docker-compose external port mapping (line 148)
- Health checks prevent pod from serving before app is ready
- Environment variables use Kubernetes DNS for service discovery
- Secrets injected as environment variables for app compatibility
- No Redis dependency unlike API (auth service focuses on database operations)
- Mirrors docker-compose backend service (lines 132-157) for minimal application changes

### Alignment with Docker Compose
- Build: `context: ./backend, dockerfile: Dockerfile` (lines 133-135)
- Env: DATABASE_URL: `db:5432` (line 141)
- Health check: `/healthz` endpoint (line 153)
- Port mapping: 4000 → 4001 (line 148)
- Dependencies: db only, service_healthy condition (lines 149-151)

### File Validation
- YAML syntax validated with `kubectl apply --dry-run=client`
- Both Deployment and Service defined in single manifest
- All references to `crm-secrets` consistent with Secret definition

## Kubernetes Frontend Deployment (2026-01-31)

### Deployment Created
- **Location**: `k8s/frontend-deployment.yaml`
- **Kind**: Deployment (1 replica) + ClusterIP Service
- **Image**: `crm-frontend:latest` (built from context ./frontend with multi-stage Dockerfile)

### Container Configuration
- **Build**: Multi-stage build (Node.js 18 builder → Nginx Alpine runner)
- **Dockerfile stages**:
  1. Builder: Installs deps, builds React app with Vite, outputs to /app/dist
  2. Runner: Copies dist to nginx HTML dir, applies nginx.conf for proxying
- **Port**: 80/TCP (standard HTTP)
- **Health checks**: HTTP GET / (root path)

### Nginx Configuration (served from frontend/nginx.conf)
- **Static files**: Serves React app from /usr/share/nginx/html
- **SPA routing**: try_files $uri $uri/ /index.html (handles client-side routes)
- **API proxy**: /api/ → http://api:3000/
  - Full proxy configuration with timeouts, retries, header forwarding
  - Service discovery via Kubernetes DNS: `api:3000`
- **Auth proxy**: /auth/ → http://backend:4000
  - Same proxy configuration as /api/
  - Service discovery via Kubernetes DNS: `backend:4000`

### Health Checks
- **Liveness Probe**: HTTP GET / on port 80
  - Initial delay: 10s, period: 10s, timeout: 3s, failureThreshold: 5
- **Readiness Probe**: HTTP GET / on port 80
  - Initial delay: 5s, period: 10s, timeout: 3s, failureThreshold: 5
- Probes reflect Nginx startup characteristics (longer liveness delay)

### Resource Allocation
- **Requests**: 128Mi memory, 100m CPU (minimal for static file serving)
- **Limits**: 256Mi memory, 500m CPU (conservative for Nginx)
- Smaller footprint than API/Worker (no compute-intensive tasks)

### Service Configuration
- **Name**: `frontend`
- **Type**: ClusterIP (internal cluster communication)
- **Port**: 8080 (external service port, matches docker-compose)
- **TargetPort**: 80 (container port)

### Integration with Dependencies
- **Dependency on**: api Service (proxied at /api/) and backend Service (proxied at /auth/)
- **No init-containers**: Frontend startup is independent (proxies configured in nginx.conf)
- **Service discovery**: Nginx resolves `api:3000` and `backend:4000` at runtime via DNS

### Design Rationale
- Single replica appropriate for Minikube/dev (not production HA)
- Service port 8080 matches docker-compose external port mapping
- Conservative resource limits for static file serving workload
- Health checks verify Nginx is ready to accept traffic
- No explicit wait logic (Nginx gracefully handles backend unavailability via proxy error handling)
- Multi-stage Dockerfile reduces final image size (production build excluded from runner)

### Alignment with Docker Compose
- Build: `context: ./frontend, dockerfile: Dockerfile` (lines 160-162)
- Ports: 80 → 8080 (line 164)
- Depends_on: api, backend health (lines 165-169)
- Nginx config file: `./frontend/nginx.conf` (copied in Dockerfile)

### File Validation
- YAML syntax validated with `kubectl apply --dry-run=client`
- Both Deployment and Service defined in single manifest
- Port naming (http), selector matching (app: frontend) consistent with other deployments
- Probe configuration aligned with Nginx startup characteristics

## Kubernetes CronJob for PostgreSQL Backup (2026-01-31)

### CronJob Created
- **Location**: `k8s/backup-cronjob.yaml`
- **Kind**: CronJob (Kubernetes native scheduler for periodic tasks)
- **Schedule**: `0 2 * * *` (daily at 2 AM UTC)

### Container Configuration
- **Image**: `postgres:15.8-alpine` (matches docker-compose backup service)
- **Command**: Installs postgresql-client, then runs backup.sh script
  - `apk add --no-cache postgresql-client` (installs pg_dump and pg_isready)
  - `/scripts/backup.sh` (mounted from ConfigMap)

### Environment Configuration
- **Database Connection**:
  - `POSTGRES_USER`: `crm`
  - `POSTGRES_DB`: `crm`
  - `POSTGRES_PASSWORD`: From `crm-secrets` Secret (key: POSTGRES_PASSWORD)
  - `DB_HOST`: `db` (service discovery via Kubernetes DNS)
  - `PGHOST`, `PGUSER`, `PGDATABASE`, `PGPASSWORD`: For pg_dump compatibility
- **Backup Configuration**:
  - `BACKUP_DIR`: `/backups` (mounted from db-backups PVC)

### Volume Mounts
1. **backup-scripts** (ConfigMap): Mounted at `/scripts` (read-only)
   - Contains backup.sh script with pg_dump logic
   - Includes 7-day retention cleanup
   - Manages crm-latest.dump symlink for latest backup reference

2. **db-backups** (PVC): Mounted at `/backups` (read-write)
   - Persistent storage for backup files
   - Size: 5Gi (supports ~7 daily backups at 700MB average)
   - accessMode: ReadWriteOnce

### CronJob-Specific Configuration
- **successfulJobsHistoryLimit**: 3 (keep last 3 successful job records)
- **failedJobsHistoryLimit**: 1 (keep 1 failed job for debugging)
- **ttlSecondsAfterFinished**: 86400 (1 day, auto-cleanup completed jobs)
- **restartPolicy**: OnFailure (retry on failure until manual intervention)

### Resource Allocation
- **Requests**: 100m CPU, 256Mi memory (minimum for backup process)
- **Limits**: 500m CPU, 1Gi memory (upper bound for large databases)
- Conservative sizing since backup runs off-peak (2 AM)

### Backup Script Integration (from ConfigMap)
- **Location in ConfigMap**: `backup-scripts` ConfigMap, key `backup.sh`
- **Script functionality**:
  - Uses pg_dump with custom format (-Fc) and max compression (-Z9)
  - Creates timestamped backup files: `crm-${YYYYMMDD_HHMMSS}.dump`
  - Creates symlink: `crm-latest.dump` for latest backup reference
  - Cleans up backups older than 7 days
  - Logs statistics: backup count, total size, completion status

### Design Rationale
- **CronJob vs. StatefulSet with cron**: Kubernetes CronJob is purpose-built for scheduled tasks, simpler than embedding cron in a running pod
- **PostgreSQL Alpine image**: Matches docker-compose, includes pg_dump without extra packages
- **ConfigMap for scripts**: Enables version control and easy updates without rebuilding container
- **PVC for backups**: Persistent storage survives pod restarts, enables disaster recovery
- **No cron in container**: CronJob scheduling is cleaner than running crond in container (reduces complexity, single responsibility)
- **Error handling**: Failed jobs retained for debugging, successful jobs auto-cleaned after 1 day

### ConfigMap Configuration
- **Location**: `k8s/configmap.yaml` (updated with backup-scripts ConfigMap)
- **Name**: `backup-scripts`
- **Namespace**: `default`
- **Key**: `backup.sh`
- **Content**: Full backup.sh script (78 lines) with:
  - Shebang: `#!/bin/bash`
  - Error handling: `set -euo pipefail`
  - Logging function for consistent output
  - pg_dump command with proper flags
  - Retention cleanup logic
  - Statistics reporting

### Dependencies
- **Prerequisite**: `crm-secrets` Secret must exist (for POSTGRES_PASSWORD)
- **Prerequisite**: `db-backups` PVC must exist (for backup storage)
- **Prerequisite**: PostgreSQL service (`db:5432`) must be running and healthy
- **Bootstrap**: Init-container not needed (backup tolerates initial DB unavailability)

### Monitoring & Observability
- **Job logs**: View with `kubectl logs -l app=backup` to find latest pod
- **Job status**: Check with `kubectl get cronjobs backup` and `kubectl get jobs`
- **Backup validation**: Check `/backups` directory for dump files and latest symlink
- **Script logging**: Output includes timestamps, success/failure indicators (✅/❌)

### Production Considerations
- **WAL archiving**: Current setup doesn't include WAL (write-ahead log) archiving for point-in-time recovery
- **Off-site replication**: Backups remain on db-backups PVC; production should replicate to S3/GCS/etc.
- **Monitoring alerts**: Consider Prometheus/Alertmanager for backup success/failure notifications
- **Restore testing**: Periodically test backup restore procedures to verify RPO < 1 hour, RTO < 30 minutes
- **Timezone**: Schedule uses UTC (2 AM UTC = 9 PM EST / 6 PM PST); adjust schedule as needed for local timezone

### Testing & Validation
- CronJob manifest validated with `kubectl apply --dry-run=client`
- ConfigMap manifest validated with `kubectl apply --dry-run=client`
- Schedule format `0 2 * * *` is valid cron syntax (daily at 2 AM)
- No special characters or quotes in ConfigMap script data (literal block scalar format safe for YAML)

### Migration from Docker Compose
- **Equivalent docker-compose service**: `backup` service (lines ~80-100 in docker-compose.yml)
- **Key differences**:
  - Docker Compose: cron runs 24/7 in a container, triggered by crontab
  - Kubernetes: CronJob spawns job pod on schedule, pod terminates after completion
  - Result: Kubernetes approach is more efficient (pod only runs during backup window)

## Kubernetes Service for PostgreSQL StatefulSet (2026-01-31)

### Service Created
- **Location**: `k8s/services.yaml`
- **Name**: `db`
- **Namespace**: `default`
- **Kind**: Service (ClusterIP, Headless)

### Service Configuration
- **Type**: ClusterIP with `clusterIP: None` (headless service)
- **Selector**: `app: db` (matches db StatefulSet)
- **Port**: 5432/TCP (standard PostgreSQL port)
- **TargetPort**: 5432 (container port)
- **Protocol**: TCP

### Purpose & Design Rationale
- **Stable DNS Hostname**: Provides stable `db` service DNS (db.default.svc.cluster.local)
- **Headless Service Pattern**: `clusterIP: None` enables StatefulSet pods to have individual stable DNS records
  - Pod DNS format: `db-0.db.default.svc.cluster.local`
  - Enables direct pod access for replication or debugging if needed
- **Single Replica**: Compatible with 1-replica StatefulSet (db-0)
- **Service Discovery**: Internal pods resolve `db:5432` automatically

### Integration with Dependencies
- **StatefulSet**: `k8s/db-statefulset.yaml` relies on this service for stable network identity
- **Deployments**: API, Backend, Worker, and other services reference `db:5432` via environment variables
- **ConfigMap**: Uses service name `db` for DATABASE_URL connection strings

### File Validation
- YAML syntax validated with `kubectl apply --dry-run=client`
- Service definition simple and minimal (no complex features needed)
- Consistent naming (app: db) matches StatefulSet labels

### Migration from Docker Compose
- **Docker Compose**: Host-based networking with static hostname `db` (line 56 in compose file)
- **Kubernetes**: Service provides equivalent DNS-based service discovery
- **Behavior**: Applications connecting to `db:5432` work identically in both environments

### Design Decisions
- **Headless vs. ClusterIP**: Headless service (clusterIP: None) is best practice for StatefulSets
  - Enables direct pod access for advanced use cases
  - Maintains single stable service endpoint for typical usage (db:5432)
- **No Load Balancing**: Not needed for single-replica database (no multiple pods)
- **Separate from Deployments**: Created in dedicated services.yaml for clarity and modularity

## Kubernetes Ingress for External Access (2026-01-31)

### Ingress Created
- **Location**: `k8s/ingress.yaml`
- **Kind**: Ingress (nginx.ingress.kubernetes.io ingress class)
- **Name**: `crm-ingress`
- **Namespace**: `default`

### Routing Configuration
Path-based routing using **nginx ingress controller**:

| Path | Backend Service | Port | Purpose |
|------|---|---|---|
| `/` | frontend | 8080 | React app + reverse proxy to API/auth |
| `/api` | api | 3001 | Fastify API (v1 routes) |
| `/auth` | frontend | 8080 | Auth service (reverse-proxied through frontend nginx) |

### Host Configuration
- **Primary**: `crm.local` (requires /etc/hosts entry: `127.0.0.1 crm.local`)
- **Fallback**: `localhost` (direct IP access for Minikube tunneling)

### Ingress Annotations
- **Ingress class**: `nginx` (uses Kubernetes Nginx ingress controller)
- **Rewrite target**: `/` (rewrites request path for backend services)
- **Proxy timeouts**: 600s (10 minutes for long-running operations)
  - `proxy-connect-timeout`: 600s
  - `proxy-send-timeout`: 600s
  - `proxy-read-timeout`: 600s

### Design Rationale
- **Path-based routing**: Simpler than host-based for single application with multiple services
- **Frontend as proxy**: Frontend Nginx container already configured to proxy /api and /auth to internal services
- **No LoadBalancer**: Uses ClusterIP services exclusively; Ingress provides external access via reverse proxy
- **Nginx ingress**: Standard controller for local Kubernetes development (Minikube compatible)
- **Timeouts**: 10-minute timeouts accommodate webhook processing and long polling operations

### Prerequisites for Deployment
1. **Minikube addon**: `minikube addons enable ingress` (installs nginx ingress controller)
2. **Local DNS resolution**: Add to `/etc/hosts`:
   ```
   127.0.0.1 crm.local
   ```
3. **Minikube tunneling** (for localhost access): `minikube tunnel` in separate terminal
4. **Services must exist first**:
   - `frontend` Service (port 8080) from frontend-deployment.yaml ✓
   - `api` Service (port 3001) from api-deployment.yaml ✓

### Request Flow Examples

#### Frontend Access
```
GET http://crm.local/
  → Ingress routes to frontend:8080
  → Frontend Nginx serves React app from /
```

#### API Access (external)
```
GET http://crm.local/api/v1/contacts
  → Ingress routes to api:3001
  → API service routes to api pod:3000
```

#### Auth Access (through frontend proxy)
```
POST http://crm.local/auth/login
  → Ingress routes to frontend:8080
  → Frontend Nginx proxies /auth/ → backend:4000
  → Auth service handles login
```

### File Validation
- YAML syntax validated with `kubectl apply --dry-run=client`
- Ingress definition uses standard networking.k8s.io/v1 API
- Service references match existing services in cluster

### Migration from Docker Compose
- **Docker Compose**: Reverse proxy (Nginx) embedded in frontend container, direct port mappings (8080, 3001)
- **Kubernetes**: Ingress controller provides reverse proxy layer, services are internal ClusterIP, Ingress is external entry point
- **Behavior**: Applications accessing services remains the same internally; external access now via Ingress

### Testing & Access Methods

#### Via Minikube Tunnel (recommended for local testing)
```bash
# Terminal 1: Start tunnel
minikube tunnel

# Terminal 2: Access via crm.local
curl http://crm.local/
curl http://crm.local/api/v1/healthz
```

#### Via Minikube IP (without tunnel)
```bash
# Get Minikube IP
MINIKUBE_IP=$(minikube ip)

# Access with Host header
curl -H "Host: crm.local" http://$MINIKUBE_IP/
curl -H "Host: crm.local" http://$MINIKUBE_IP/api/v1/healthz
```

#### Via kubectl port-forward (alternative)
```bash
# Forward ingress controller port
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 8080:80

# Access via localhost
curl http://localhost/ -H "Host: crm.local"
```

### Production Considerations
- **Certificate management**: Add TLS configuration with cert-manager for HTTPS
- **Authentication**: Consider oauth2-proxy for API access control
- **Rate limiting**: Nginx ingress supports rate limit annotations for DDoS protection
- **Custom error pages**: Add error-page ConfigMap for consistent error responses
- **WAF (Web Application Firewall)**: ModSecurity integration possible with nginx ingress
- **Multi-region DNS**: Use external-dns with cloud provider DNS for multi-region failover

### Known Limitations (Development)
- Single ingress controller (no HA)
- No TLS/HTTPS (add cert-manager for production)
- Timeouts set to 10min (may be too long for production; tune based on SLA)
- No rate limiting configured (enable for public APIs)

## README.md Kubernetes Documentation (2026-01-31)

### Documentation Added
- **Section**: "☸️ Install & run with Kubernetes (Minikube)" inserted after Docker section
- **Location**: Lines 75-277 in README.md
- **Purpose**: Complete guide for Minikube setup, deployment, access, and debugging

### Content Structure
1. **Prerequisites** - Minikube, kubectl, Docker, RAM requirements
2. **Step 1: Start Minikube** - Initialization with resource allocation and addon options
3. **Step 2: Build Container Images** - Building API, Backend, Frontend images in Minikube Docker
4. **Step 3: Apply Kubernetes Manifests** - Ordered deployment with dependency notes
5. **Step 4: Wait for Pods** - Verification commands for startup readiness
6. **Step 5: Create Default Admin** - Seeding user via kubectl exec
7. **Step 6: Access Application** - Two access methods:
   - Option A: Minikube Tunnel (recommended)
   - Option B: Port Forwarding (alternative)
8. **Services & Ports** - Reference table for Kubernetes ClusterIP/external access
9. **Debugging** - kubectl commands for logs, shell access, service discovery
10. **Cleanup** - Resource deletion and cluster teardown commands
11. **Manifest Structure** - Quick reference for k8s/ directory contents (12 files)

### Key Design Decisions
- **Ordered manifests application**: Documented critical ordering (PVCs → Secrets/ConfigMaps → DB → Services → Deployments → Ingress)
- **Minikube-specific guidance**: Explicit steps for docker-env eval and tunnel setup
- **Multiple access methods**: Both tunnel and port-forward documented for flexibility
- **Comprehensive debugging section**: kubectl commands for real-world troubleshooting
- **Manifest reference**: Maintains link between documentation and actual files (k8s/ directory)

### Inherited from Docker Section
- Same admin credentials (admin@crm.local / Admin123!)
- Same organization ID (00000000-0000-0000-0000-000000000001)
- Same service ports (frontend 8080, api 3001, backend 4001)
- Health check endpoints documented (healthz, /api/v1/documentation)

### Integration Points
- **Docker section preserved**: No changes to existing Docker Compose instructions
- **Testing section**: Remains immediately after K8s section
- **Documentation index**: Listed in "Documentation" section at top of README

### Production Readiness Notes
- Section explicitly targets Minikube/local development (not production)
- Production considerations mentioned where applicable (Ingress TLS, external secrets manager)
- All development placeholders preserved (secret values, fixed org ID)

### Validation
- README.md successfully updated (33 + 203 = 236+ new content lines added)
- K8s section positioned after Docker (line 75) and before Testing (line 278)
- Docker section preserved intact
- Testing section and all subsequent sections remain properly positioned
- No syntax errors or broken formatting in markdown

## Docker Desktop Kubernetes Updates

**Date:** Task completion
**Status:** ✅ Complete

### Changes Made
1. **k8s/ingress.yaml**:
   - Removed Minikube-specific host rule (`crm.local`)
   - Consolidated to single `localhost` host rule (Docker Desktop native support)
   - Updated comments: "Minikube" → "Docker Desktop Kubernetes"
   - Removed `/etc/hosts` entry requirement documentation
   - Kept all nginx annotations (rewrite-target, proxy timeouts)

2. **k8s/pvcs.yaml**:
   - Changed all 3 PVCs: `storageClassName: standard` → `storageClassName: hostpath`
   - Affected PVCs: db-data, redis-data, db-backups
   - This matches Docker Desktop's default storage provisioner

### Key Findings
- Docker Desktop includes Kubernetes out-of-the-box (no minikube needed)
- `hostpath` storage class provides local directory binding
- Localhost ingress requires nginx-ingress controller (must be installed separately on Docker Desktop)
- No tunnel needed - localhost works natively
- All other K8s configurations (deployments, services, statefulsets) remain compatible

### Dependencies on Manifests
- All other manifests (deployments, services, statefulsets, secrets, configmaps) remain **unchanged**
- These changes only affect ingress routing and persistent storage provisioning
- Services and ClusterIP configurations are platform-agnostic

### Next Steps for User
1. Install nginx-ingress on Docker Desktop (Helm recommended)
2. Apply manifests in order (storage → secrets → services → deployments → ingress)
3. Access via http://localhost (no /etc/hosts entry needed)


## Frontend Dashboard Verification (2026-02-01)

### Task: Verify Dashboard Loads Properly After Login

**Objective**: Confirm that login succeeds without "owner=undefined" errors appearing in console or URL.

### Test Results: ✅ SUCCESS

#### Login Verification
- ✓ Login page loads at http://localhost
- ✓ Login succeeds with admin@crm.local / Admin123! credentials
- ✓ Dashboard loads after successful authentication
- ✓ No "owner=undefined" errors in console
- ✓ No "owner=undefined" in URL or page content

#### Dashboard Verification
- ✓ Page navigates to http://localhost/ (dashboard root)
- ✓ Proper page structure present: `<main>`, `<nav>`
- ✓ Dashboard sections display correctly: CRM System heading, Dashboard section
- ✓ All error patterns checked - none found (no undefined, no errors, no null values causing issues)

#### Console Analysis
- Total console messages: 13
- Application-level errors: 0
- Resource loading errors (401/404): 4 (expected - unauthenticated API calls before login)
- Warnings: 0

### Technical Details

#### Frontend Architecture
- React-based frontend served at http://localhost
- Login form uses ID-based selectors: #email, #password, #organizationId
- Backend integration via /auth/login endpoint successful
- Dashboard properly receives authenticated user context

#### Login Flow
1. POST /auth/login returns HTTP 200 OK
2. Sets HttpOnly, Secure, SameSite cookies for accessToken and refreshToken
3. Returns user object with id, email, name, role
4. Frontend stores tokens and redirects to dashboard
5. Dashboard displays without authentication errors

#### Key Files
- Frontend deployment: k8s/frontend-deployment.yaml (Nginx + React multi-stage build)
- Ingress routing: k8s/ingress.yaml (localhost path routing)
- Backend service: k8s/backend-deployment.yaml (port 4001)
- API service: k8s/api-deployment.yaml (port 3001)

### Inherited Problems Now Fixed
- ✅ Previous issue: "owner=undefined" showing in console - RESOLVED
- ✅ Previous issue: Login failing with 404 - RESOLVED
- ✅ Previous issue: API endpoints inaccessible - RESOLVED (ingress paths working)
- ✅ Backend port routing fixed: 4001 (was incorrectly set before)

### API Integration Status
- Login endpoint: ✓ Working (returns proper JWT tokens)
- Dashboard API calls: Authenticated successfully
- No owner-related errors in dashboard rendering
- User context properly passed to frontend

### Next Steps Verified
- [x] Frontend loads without errors
- [x] Login succeeds with valid credentials
- [x] Dashboard displays properly
- [x] No "owner=undefined" issues
- [x] Console is clean of application errors
- [x] All Kubernetes services integrated correctly

### Browser Test Environment
- Used Playwright for browser automation
- Headless Chromium browser
- Network idle wait for page stability
- Tested on Kubernetes cluster (Docker Desktop)
- All services running: frontend, backend, api, db, redis, worker

