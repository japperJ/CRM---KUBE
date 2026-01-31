# Containers & Service Flow (ohmy)

## Overview 🔧

This document explains what each container in the `docker-compose` stack does and shows flow diagrams of how requests and background events move between containers.

The CRM supports multiple deployment configurations via separate compose files:
- **Core stack** (`docker-compose.yml`) - Required for all deployments
- **Monitoring** (`docker-compose.monitoring.yml`) - Metrics & dashboards
- **Logging** (`docker-compose.logging.yml`) - Centralized log aggregation
- **Load Testing** (`docker-compose.loadtest.yml`) - Performance testing
- **High Availability** (`docker-compose.ha.yml`) - Production-grade redundancy
- **Production** (`docker-compose.prod.yml`) - Security hardening overlays

> Note: Paths and files referenced here live in the repository root. See `Dockerfile` files in root, `backend/`, `frontend/` and `docker/` for images and build steps.

---

## Docker Compose File Selection Guide

| Scenario | Compose Files to Use | Total Containers |
|----------|---------------------|------------------|
| Local development | `docker-compose.yml` | 7 |
| Development + monitoring | `docker-compose.yml` + `docker-compose.monitoring.yml` | 9 |
| Development + logging | `docker-compose.yml` + `docker-compose.logging.yml` | 11 |
| Full dev stack (monitoring + logging) | `docker-compose.yml` + `docker-compose.monitoring.yml` + `docker-compose.logging.yml` | 13 |
| Load testing | `docker-compose.loadtest.yml` | 3 (separate network) |
| Production (HA) | `docker-compose.yml` + `docker-compose.ha.yml` + `docker-compose.prod.yml` | 16 |

### Quick Start Commands

```bash
# Core stack only (development)
docker compose up -d

# With monitoring (Prometheus + Grafana)
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d

# With centralized logging (ELK stack)
docker compose -f docker-compose.yml -f docker-compose.logging.yml up -d

# Full observability stack
 docker compose -f docker-compose.yml -f docker-compose.monitoring.yml -f docker-compose.logging.yml up -d

# High availability production setup
docker compose -f docker-compose.yml -f docker-compose.ha.yml -f docker-compose.prod.yml up -d

# Run load tests
docker compose -f docker-compose.loadtest.yml up -d
```

---

## Core Services (`docker-compose.yml`)

These 7 containers form the minimum viable stack for running the CRM.

### 1. `db` - PostgreSQL Database
- **Image**: `postgres:15.8-alpine`
- **Purpose**: Primary application database with multi-tenant Row-Level Security (RLS)
- **Ports**: `5433:5432` (host:container)
- **Volumes**:
  - `db-data` - Persistent database storage
  - `./db/postgresql-conf/postgresql.conf` - Custom PostgreSQL configuration
  - `db-backups` - Shared backup volume
- **Health Check**: `pg_isready` command
- **Notes**: 
  - RLS policies enforce tenant isolation
  - Uses custom config for performance tuning
  - Backed up daily by `backup` service

### 2. `backup` - PostgreSQL Backup Service
- **Image**: `postgres:15.8-alpine` (shares DB image for compatibility)
- **Purpose**: Automated daily backups at 2:00 AM
- **Schedule**: Cron `0 2 * * *` (2:00 AM daily)
- **Volumes**:
  - `db-backups` - Stores backup files (shared with `db`)
  - `./db/backup:/scripts` - Backup scripts (read-only)
- **Dependencies**: Waits for `db` to be healthy
- **Script**: Runs `/scripts/backup.sh`

### 3. `redis` - Redis Cache & Queue
- **Build**: Custom from `./docker/redis-alpine/Dockerfile`
- **Purpose**: Caching, session store, BullMQ job queues, rate limiting
- **Ports**: `6380:6379`
- **Volumes**: `redis-data` - Persistent Redis data with AOF
- **Command**: `redis-server --appendonly yes`
- **Health Check**: `redis-cli ping`
- **Notes**:
  - Phone lookup results cached for 10s
  - Webhook job queue storage
  - Rate limiting counter storage

### 4. `api` - Fastify API Server
- **Build**: `Dockerfile` (root directory)
- **Purpose**: Primary REST API (`/v1/*` endpoints)
- **Ports**: `3001:3000`
- **Environment**:
  - `DATABASE_URL` - Points to `db` service
  - `REDIS_URL` - Points to `redis` service
  - `PORT` - 3000 (internal)
- **Health Check**: HTTP GET `/healthz` on port 3000
- **Dependencies**: Requires `db` and `redis` to be healthy
- **Key Features**:
  - Contacts, companies, deals, activities management
  - Phone number lookup endpoint
  - Webhook event creation
  - Swagger/OpenAPI documentation at `/documentation`
  - Prometheus metrics at `/metrics`

### 5. `worker` - Background Job Processor
- **Build**: `Dockerfile.worker` (root directory)
- **Purpose**: Processes BullMQ jobs (webhooks, retries, async tasks)
- **Environment**:
  - `DATABASE_URL` - Points to `db` service
  - `REDIS_URL` - Points to `redis` service
- **Dependencies**: Requires `db` and `redis` to be healthy
- **Notes**:
  - No exposed ports (internal service only)
  - Handles webhook delivery with exponential backoff
  - Logs delivery attempts to database

### 6. `backend` - Authentication Service
- **Build**: `backend/Dockerfile`
- **Purpose**: Authentication & authorization (`/auth/*` endpoints)
- **Ports**: `4001:4000`
- **Environment**:
  - `DATABASE_URL` - Points to `db` service
  - `PORT` - 4000 (internal)
- **Health Check**: HTTP GET `/healthz` on port 4000
- **Dependencies**: Requires `db` to be healthy
- **Key Features**:
  - JWT token issuance (login, refresh)
  - User registration
  - Password hashing with bcrypt

### 7. `frontend` - React UI (Nginx)
- **Build**: `frontend/Dockerfile`
- **Purpose**: Serves React SPA and reverse-proxies API/auth requests
- **Ports**: `8080:80`
- **Dependencies**: Waits for `api` and `backend` to be healthy
- **Routing**:
  - `/api/*` → `api` container (port 3000)
  - `/auth/*` → `backend` container (port 4000)
  - All other paths → React SPA
- **Key Files**: `frontend/nginx.conf`, `frontend/src/`

---

## Monitoring Services (`docker-compose.monitoring.yml`)

Add these for observability in development or production.

### 8. `prometheus` - Metrics Collection
- **Image**: `prom/prometheus:v2.48.0`
- **Purpose**: Scrapes and stores metrics from API and backend
- **Ports**: `9090:9090`
- **Volumes**:
  - `./monitoring/prometheus/prometheus.yml` - Scraping configuration
  - `prometheus-data` - Time-series data storage
- **Health Check**: `wget http://localhost:9090/-/healthy`
- **Access**: http://localhost:9090
- **Dependencies**: Requires `api` and `backend` services

### 9. `grafana` - Metrics Dashboard
- **Image**: `grafana/grafana:10.2.3`
- **Purpose**: Visualizes Prometheus metrics
- **Ports**: `3000:3000`
- **Environment**:
  - `GF_SECURITY_ADMIN_USER=admin`
  - `GF_SECURITY_ADMIN_PASSWORD` - From env or defaults to "admin"
- **Volumes**:
  - `./monitoring/grafana/provisioning` - Data sources & dashboards config
  - `./monitoring/grafana/dashboards` - Dashboard JSON definitions
  - `grafana-data` - User data & settings
- **Health Check**: `curl http://localhost:3000/api/health`
- **Access**: http://localhost:3000 (admin/admin)
- **Dependencies**: Requires `prometheus`

---

## Logging Services (`docker-compose.logging.yml`)

Add these for centralized log aggregation (ELK stack).

> ⚠️ **Note**: For production, consider managed services (AWS OpenSearch, Datadog) instead of self-hosted ELK.

### 10. `elasticsearch` - Log Storage
- **Image**: `docker.elastic.co/elasticsearch/elasticsearch:8.11.0`
- **Purpose**: Full-text search and storage for logs
- **Ports**: `9200:9200`
- **Environment**:
  - Single-node cluster (dev mode)
  - Security disabled
  - JVM heap: 512MB min/max
- **Volumes**: `elasticsearch-data`
- **Health Check**: `curl http://localhost:9200/_cluster/health`
- **Access**: http://localhost:9200

### 11. `logstash` - Log Processing
- **Image**: `docker.elastic.co/logstash/logstash:8.11.0`
- **Purpose**: Parses, filters, and forwards logs to Elasticsearch
- **Ports**: 
  - `5000:5000` (TCP/UDP log ingestion)
  - `9600:9600` (Logstash API)
- **Volumes**:
  - `./logging/logstash.conf` - Pipeline configuration
  - `./logging/logstash.yml` - Logstash settings
- **Health Check**: `curl http://localhost:9600`
- **Dependencies**: Requires `elasticsearch` to be healthy

### 12. `kibana` - Log Visualization
- **Image**: `docker.elastic.co/kibana/kibana:8.11.0`
- **Purpose**: Web UI for searching and visualizing logs
- **Ports**: `5601:5601`
- **Environment**:
  - Points to `elasticsearch:9200`
  - Security disabled
- **Health Check**: `curl http://localhost:5601/api/status`
- **Access**: http://localhost:5601
- **Dependencies**: Requires `elasticsearch` to be healthy

### 13. `logspout` - Container Log Collector
- **Image**: `gliderlabs/logspout:v3.2.14`
- **Purpose**: Collects Docker container logs and forwards to Logstash
- **Environment**: `ROUTE_URIS=tcp://logstash:5000`
- **Volumes**: `/var/run/docker.sock` (read-only) - Access to container logs
- **Command**: Forwards all container logs to Logstash TCP port
- **Dependencies**: Requires `logstash`
- **Network**: Uses external `crm_default` network

---

## Load Testing Services (`docker-compose.loadtest.yml`)

Separate stack for performance testing. Runs in isolation.

### 14. `k6` - Load Testing Tool
- **Image**: `grafana/k6:latest`
- **Purpose**: Executes load test scripts
- **Environment**: Outputs metrics to InfluxDB
- **Volumes**: `./load-tests:/tests` - Test scripts
- **Command**: `run /tests/smoke-test.js`
- **Dependencies**: Requires `influxdb`

### 15. `influxdb` - Test Metrics Storage
- **Image**: `influxdb:1.8`
- **Purpose**: Stores k6 load test metrics
- **Environment**: Creates `k6` database automatically
- **Volumes**: `influxdb-data`

### 16. `grafana-loadtest` - Test Results Dashboard
- **Image**: `grafana/grafana:latest`
- **Purpose**: Visualizes k6 test results
- **Ports**: `3001:3000` (note: different from monitoring Grafana)
- **Environment**: Admin user/password = admin/admin
- **Volumes**: `./load-tests/grafana-dashboards` - k6 dashboards
- **Dependencies**: Requires `influxdb`
- **Access**: http://localhost:3001

---

## High Availability Services (`docker-compose.ha.yml`)

Production-grade configuration with redundancy. **Replaces some core services**.

> ⚠️ **Important**: When using HA compose file, some core services are replaced or extended.

### 17. `db-primary` - PostgreSQL Primary (Replaces `db`)
- **Image**: `postgres:15.8-alpine`
- **Purpose**: Primary write-enabled PostgreSQL with streaming replication
- **Ports**: `5433:5432`
- **Volumes**:
  - `db-primary-data` - Primary data storage
  - `./db/postgresql-conf/primary.conf` - Primary-specific config
  - `./db/postgresql-conf/pg_hba.conf` - Client authentication rules
- **Health Check**: `pg_isready`

### 18. `db-replica` - PostgreSQL Replica (New)
- **Image**: `postgres:15.8-alpine`
- **Purpose**: Read-only replica for query load distribution
- **Ports**: `5434:5432`
- **Volumes**:
  - `db-replica-data` - Replica data storage (initialized from primary)
  - `./db/postgresql-conf/replica.conf` - Replica-specific config
- **Health Check**: Checks `pg_is_in_recovery()` returns true
- **Dependencies**: Waits for `db-primary` to be healthy
- **Initialization**: Runs `pg_basebackup` on first start

### 19. `redis-sentinel-1/2/3` - Redis Sentinel Cluster (New)
- **Image**: `redis:7-alpine`
- **Purpose**: 3-node Redis Sentinel for automatic failover
- **Ports**: `26379`, `26380`, `26381` (mapped to 26379 internally)
- **Volumes**: `./redis/sentinel.conf` - Sentinel configuration
- **Command**: `redis-server /etc/redis/sentinel.conf --sentinel`
- **Dependencies**: Depends on `redis` (core Redis becomes the master)

### 20. `nginx` - Load Balancer (New)
- **Image**: `nginx:alpine`
- **Purpose**: Distributes traffic across API and backend replicas
- **Ports**: `80:80`, `443:443`
- **Volumes**:
  - `./nginx/nginx.conf` - Main Nginx config
  - `./nginx/upstream.conf` - Upstream backend definitions
- **Health Check**: `wget http://localhost/healthz`
- **Dependencies**: Requires `api-1`, `api-2`, `backend-1`, `backend-2`

### 21. `api-1` & `api-2` - API Replicas (Extends `api`)
- **Extends**: `docker-compose.yml` service `api`
- **Purpose**: Horizontally scaled API instances
- **Environment**:
  - Connects to `db-primary` instead of `db`
  - Uses Redis Sentinel for failover (`redis-sentinel-{1,2,3}:26379`)
- **Dependencies**: Requires `db-primary` and `redis-sentinel-1`

### 22. `backend-1` & `backend-2` - Auth Replicas (Extends `backend`)
- **Extends**: `docker-compose.yml` service `backend`
- **Purpose**: Horizontally scaled auth instances
- **Environment**: Connects to `db-primary`
- **Dependencies**: Requires `db-primary`

---

## Production Hardening (`docker-compose.prod.yml`)

Overlay file that adds security settings. **Does not add new containers**, but enhances existing ones.

### Security Features Applied

| Service | Hardening |
|---------|-----------|
| `db` | `restart: unless-stopped`, `no-new-privileges` |
| `backup` | `restart: unless-stopped`, `no-new-privileges` |
| `redis` | `restart: unless-stopped`, `no-new-privileges`, no exposed ports |
| `api` | `restart: unless-stopped`, `read_only: true`, `tmpfs: /tmp`, `no-new-privileges`, `NODE_ENV: production`, log rotation |
| `worker` | `restart: unless-stopped`, `read_only: true`, `tmpfs: /tmp`, `no-new-privileges`, `NODE_ENV: production`, log rotation |
| `backend` | `restart: unless-stopped`, `read_only: true`, `tmpfs: /tmp`, `no-new-privileges`, `NODE_ENV: production`, log rotation |
| `frontend` | `restart: unless-stopped`, `read_only: true`, `tmpfs: /tmp`, `no-new-privileges`, log rotation |

---

## Request Flow — Main (Synchronous) 📈

Mermaid diagram (copy into a renderer that supports Mermaid):

```mermaid
flowchart LR
  User[User (browser / client)] -->|HTTP| Frontend[Frontend]
  Frontend -->|/api/*| API[API service]
  Frontend -->|/auth/*| Backend[Auth service]
  API -->|reads/writes| DB[(Postgres DB)]
  API -->|cache + rate-limit| Redis[(Redis)]
  Backend -->|reads/writes| DB
  style DB fill:#f9f,stroke:#333,stroke-width:2px
```

**Explanation:** The browser talks to the `frontend` (Nginx). Nginx routes `/api/*` to `api` and `/auth/*` to `backend`. The `api` service uses Postgres + Redis; the auth service uses Postgres.

### HA Mode Request Flow

```mermaid
flowchart LR
  User[User] -->|HTTP| Nginx[Nginx Load Balancer]
  Nginx -->|/api/*| API1[api-1]
  Nginx -->|/api/*| API2[api-2]
  Nginx -->|/auth/*| Backend1[backend-1]
  Nginx -->|/auth/*| Backend2[backend-2]
  API1 -->|write| Primary[db-primary]
  API1 -->|read| Replica[db-replica]
  API2 -->|write| Primary
  API2 -->|read| Replica
  Backend1 -->|read/write| Primary
  Backend2 -->|read/write| Primary
  API1 -->|sentinel| RS1[redis-sentinel-1]
  API1 -->|sentinel| RS2[redis-sentinel-2]
  API1 -->|sentinel| RS3[redis-sentinel-3]
```

---

## Background & Async Flow (Webhooks, Retries) 🔁

```mermaid
flowchart LR
  API[API service] -->|create event| DB
  API -->|enqueue job| Queue[Redis/BullMQ]
  Queue -->|worker picks job| Worker[Worker]
  Worker -->|deliver webhook / retry| External[External Endpoint]
  Worker -->|log status| DB
```

**Explanation:** The API persists events and enqueues jobs in Redis (BullMQ). The `worker` consumes jobs, delivers webhooks, and logs results in Postgres.

---

## Monitoring Flow

```mermaid
flowchart LR
  API[API service] -->|/metrics| Prometheus[Prometheus]
  Backend[Backend] -->|/metrics| Prometheus
  Prometheus -->|query| Grafana[Grafana]
  User[User] -->|view dashboards| Grafana
```

---

## Logging Flow

```mermaid
flowchart LR
  subgraph "All Containers"
    API[API]
    Backend[Backend]
    Worker[Worker]
    Frontend[Frontend]
  end
  API -->|logs| Logspout[Logspout]
  Backend -->|logs| Logspout
  Worker -->|logs| Logspout
  Frontend -->|logs| Logspout
  Logspout -->|TCP 5000| Logstash[Logstash]
  Logstash -->|index| Elasticsearch[Elasticsearch]
  Elasticsearch -->|search| Kibana[Kibana]
  User[User] -->|browse| Kibana
```

---

## Health Checks 🏥

All services include health checks for monitoring and dependency management:

| Service | Health Check | Interval | Timeout | Retries |
|---------|--------------|----------|---------|---------|
| `db` | `pg_isready` | 10s | 3s | 5 |
| `redis` | `redis-cli ping` | 10s | 3s | 5 |
| `api` | HTTP GET `/healthz` on port 3000 | 10s | 3s | 5 |
| `backend` | HTTP GET `/healthz` on port 4000 | 10s | 3s | 5 |
| `elasticsearch` | `curl http://localhost:9200/_cluster/health` | 30s | 10s | 5 |
| `logstash` | `curl http://localhost:9600` | 30s | 10s | 5 |
| `kibana` | `curl http://localhost:5601/api/status` | 30s | 10s | 5 |
| `prometheus` | `wget http://localhost:9090/-/healthy` | 30s | 10s | 5 |
| `grafana` | `curl http://localhost:3000/api/health` | 30s | 10s | 5 |
| `nginx` | `wget http://localhost/healthz` | 10s | 3s | 5 |

**Notes:**
- Services with `depends_on` conditions wait for dependencies to be healthy before starting
- Health checks ensure services are actually ready to accept connections, not just container-started
- The `backup` service depends on `db` being healthy before running

---

## Port Reference

| Service | Host Port | Container Port | Access URL |
|---------|-----------|----------------|------------|
| `frontend` | 8080 | 80 | http://localhost:8080 |
| `api` | 3001 | 3000 | http://localhost:3001 |
| `backend` | 4001 | 4000 | http://localhost:4001 |
| `db` | 5433 | 5432 | localhost:5433 |
| `redis` | 6380 | 6379 | localhost:6380 |
| `prometheus` | 9090 | 9090 | http://localhost:9090 |
| `grafana` | 3000 | 3000 | http://localhost:3000 |
| `elasticsearch` | 9200 | 9200 | http://localhost:9200 |
| `kibana` | 5601 | 5601 | http://localhost:5601 |
| `logstash` | 5000/9600 | 5000/9600 | localhost:5000 (TCP) |
| `nginx` (HA) | 80/443 | 80/443 | http://localhost |
| `db-primary` (HA) | 5433 | 5432 | localhost:5433 |
| `db-replica` (HA) | 5434 | 5432 | localhost:5434 |
| `redis-sentinel-*` | 26379-26381 | 26379 | - |
| `grafana-loadtest` | 3001 | 3000 | http://localhost:3001 |

---

## Dev / Deployment Notes ⚙️

### Rebuilding Services

```bash
# Rebuild single service
docker compose build <service>

# Examples:
docker compose build api
docker compose build backend
docker compose build frontend
```

### Recreating Services

```bash
# Recreate without dependencies
docker compose up -d <service> --no-deps --force-recreate

# Examples:
docker compose up -d api --no-deps --force-recreate
docker compose up -d backend --no-deps --force-recreate
```

### Viewing Logs

```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f api
docker compose logs -f worker

# With timestamps
docker compose logs -f -t api
```

### Checking Status

```bash
# List running services
docker compose ps

# List only running service names
docker compose ps --services --filter "status=running"

# View resource usage
docker compose top
```

### Location of Dockerfiles

- `Dockerfile` - API service (Fastify)
- `Dockerfile.worker` - Worker service (BullMQ processor)
- `backend/Dockerfile` - Auth service (Express)
- `frontend/Dockerfile` - Frontend (React + Nginx)
- `docker/redis-alpine/Dockerfile` - Patched Redis runtime

---

## Security Considerations 🔐

### Production Checklist

- [ ] Change all default passwords (PostgreSQL, Grafana, etc.)
- [ ] Use `docker-compose.prod.yml` hardening overlay
- [ ] Do not expose database ports publicly (remove `ports:` in production)
- [ ] Use TLS/SSL certificates (mount into `nginx` or use external LB)
- [ ] Enable Elasticsearch security for production ELK deployments
- [ ] Use external secret management (Docker secrets, HashiCorp Vault, AWS Secrets Manager)
- [ ] Run containers as non-root users where possible
- [ ] Scan images with Trivy before deployment

### Security Features by File

| Compose File | Security Features |
|--------------|-------------------|
| `docker-compose.prod.yml` | `read_only: true`, `no-new-privileges`, `tmpfs`, log rotation, `restart: unless-stopped` |
| `docker-compose.yml` | Health checks, dependency ordering |
| `docker-compose.ha.yml` | Redundancy, failover, load balancing |

### OS-Level Security

- Production runtime images should **not** contain package managers (`npm`, `apt`) or dev toolchains
- We remove them from final images to reduce the attack surface
- Add CI scanning (Trivy scan on build) to catch regressions automatically
- OS-level vulnerabilities (Debian zlib etc.) may require base image upgrades or switching base image; track upstream advisories

---

## Resource Requirements

| Service | CPU | Memory | Notes |
|---------|-----|--------|-------|
| `db` / `db-primary` | 0.5 | 512MB | Scale up for large datasets |
| `db-replica` | 0.5 | 512MB | Can be smaller than primary |
| `redis` | 0.25 | 256MB | Depends on cache size |
| `api` | 0.25 | 256MB | Scale horizontally with HA |
| `backend` | 0.25 | 256MB | Scale horizontally with HA |
| `worker` | 0.25 | 256MB | Add more workers for high job volume |
| `frontend` | 0.1 | 128MB | Lightweight Nginx |
| `prometheus` | 0.25 | 512MB | Increases with retention |
| `grafana` | 0.25 | 256MB | |
| `elasticsearch` | 0.5 | 1GB | Minimum for dev, 2GB+ for production |
| `logstash` | 0.5 | 1GB | JVM heap limited to 512MB |
| `kibana` | 0.25 | 512MB | |
| `nginx` (HA) | 0.25 | 128MB | |

---

## Troubleshooting

### Common Issues

**1. Services fail to start due to unhealthy dependencies**
```bash
# Check specific service health
docker compose ps

# View health check logs
docker compose logs <service>
```

**2. Database connection refused**
- Ensure `db` is healthy before starting `api`/`backend`/`worker`
- Check `DATABASE_URL` format matches the service name

**3. Redis connection errors**
- In HA mode, ensure Redis Sentinel is running before API starts
- Check sentinel configuration in `./redis/sentinel.conf`

**4. Out of memory (ELK stack)**
- Increase Docker Desktop memory limit (minimum 4GB recommended for full stack)
- Reduce JVM heap size in `docker-compose.logging.yml`

**5. Port conflicts**
- Check if ports are already in use: `lsof -i :3000` (macOS/Linux)
- Modify port mappings in compose files if needed

### Reset Everything

```bash
# Stop all containers and remove volumes (WARNING: destroys data)
docker compose down -v

# Remove all images and rebuild
docker compose down --rmi all
docker compose up -d --build
```

---

## Quick Reference (Commands) 🧭

```bash
# List running services
docker compose ps --services --filter "status=running"

# Rebuild & restart backend
docker compose build backend && docker compose up -d backend --no-deps --force-recreate

# Rebuild & restart api
docker compose build api && docker compose up -d api --no-deps --force-recreate

# View logs for all services
docker compose logs -f

# View logs for specific service
docker compose logs -f worker

# Scale workers (if not using HA compose)
docker compose up -d --scale worker=3

# Execute command in running container
docker compose exec api sh

# Run database migrations
docker compose run --rm api npx prisma migrate deploy

# Access PostgreSQL CLI
docker compose exec db psql -U crm -d crm

# Access Redis CLI
docker compose exec redis redis-cli

# Backup database manually
docker compose exec backup /scripts/backup.sh

# Check disk usage
docker system df -v
```

---

## Summary Table

| Container | Compose File | Type | Purpose | Exposed |
|-----------|--------------|------|---------|---------|
| `db` | core | Database | PostgreSQL with RLS | Port 5433 |
| `backup` | core | Utility | Daily PostgreSQL backups | No |
| `redis` | core | Cache | Redis with persistence | Port 6380 |
| `api` | core | Application | Fastify REST API | Port 3001 |
| `worker` | core | Background | BullMQ job processor | No |
| `backend` | core | Application | Express auth service | Port 4001 |
| `frontend` | core | Application | React SPA + Nginx | Port 8080 |
| `prometheus` | monitoring | Observability | Metrics collection | Port 9090 |
| `grafana` | monitoring | Observability | Metrics dashboards | Port 3000 |
| `elasticsearch` | logging | Observability | Log storage/search | Port 9200 |
| `logstash` | logging | Observability | Log processing | Port 5000 |
| `kibana` | logging | Observability | Log visualization | Port 5601 |
| `logspout` | logging | Observability | Container log collector | No |
| `k6` | loadtest | Testing | Load test execution | No |
| `influxdb` | loadtest | Testing | Test metrics storage | No |
| `grafana-loadtest` | loadtest | Testing | Test results dashboard | Port 3001 |
| `db-primary` | ha | Database | PostgreSQL primary (HA) | Port 5433 |
| `db-replica` | ha | Database | PostgreSQL replica (HA) | Port 5434 |
| `redis-sentinel-{1,2,3}` | ha | Cache | Redis failover cluster | Ports 26379-81 |
| `nginx` | ha | Load Balancer | Traffic distribution | Ports 80/443 |
| `api-{1,2}` | ha | Application | API replicas | No (via nginx) |
| `backend-{1,2}` | ha | Application | Auth replicas | No (via nginx) |
