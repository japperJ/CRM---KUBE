# High Availability & Resilience Guide

## Overview

This document describes the high availability (HA) and resilience patterns implemented in the CRM system to ensure it survives component failures gracefully.

## Architecture

```
                    ┌─────────────┐
                    │   Nginx     │  Load Balancer
                    │   (HA)      │  Health checks + failover
                    └──────┬──────┘
                           │
           ┌───────────────┼───────────────┐
           │               │               │
      ┌────▼────┐    ┌────▼────┐    ┌─────▼────┐
      │  API-1  │    │  API-2  │    │ Backend  │
      │ (Fastify)    │ (Fastify)    │ (Express)
      └────┬────┘    └────┬────┘    └─────┬────┘
           │               │               │
           └───────────────┼───────────────┘
                           │
                    ┌──────▼──────┐
                    │  Primary DB │  PostgreSQL Primary
                    │   (write)   │  Streaming replication
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │  Replica DB │  PostgreSQL Replica
                    │   (read)    │  Hot standby
                    └─────────────┘

Redis Sentinel Cluster (3 nodes)
├── Sentinel-1:26379
├── Sentinel-2:26379  Quorum-based failover
└── Sentinel-3:26379
```

## High Availability Components

### 1. PostgreSQL Primary-Replica Replication

**Files**: `docker-compose.ha.yml`, `db/postgresql-conf/`

**Setup**:
- **Primary**: Accepts writes, streams WAL to replica
- **Replica**: Hot standby, receives WAL via streaming replication
- **Automatic failover**: Replica can be promoted if primary fails

**Configuration**:
```yaml
# Primary
wal_level = replica
max_wal_senders = 3
wal_keep_size = 1GB
max_replication_slots = 3

# Replica
hot_standby = on
hot_standby_feedback = on
```

**Ports**:
- Primary: `5433`
- Replica: `5434`

**Manual Failover**:
```bash
# 1. Stop primary (simulated failure)
docker compose stop db-primary

# 2. Promote replica to primary
docker compose exec db-replica pg_ctl promote

# 3. Update app connection strings
# Point apps to replica:5434 (now primary)
```

### 2. Redis Sentinel

**Files**: `redis/sentinel.conf`, `docker-compose.ha.yml`

**Setup**:
- 3 Sentinel nodes for quorum (minimum 2 to agree on failover)
- Monitors Redis master
- Automatic failover to replica if master fails
- Clients connect via Sentinel for automatic discovery

**Configuration**:
```
port 26379
sentinel monitor mymaster redis 6379 2
sentinel down-after-milliseconds mymaster 5000
sentinel failover-timeout mymaster 10000
```

**Client Connection**:
```javascript
const Redis = require('ioredis');
const sentinel = new Redis({
  sentinels: [
    { host: 'redis-sentinel-1', port: 26379 },
    { host: 'redis-sentinel-2', port: 26379 },
    { host: 'redis-sentinel-3', port: 26379 }
  ],
  name: 'mymaster'
});
```

### 3. Nginx Load Balancer

**Files**: `nginx/nginx.conf`, `nginx/upstream.conf`

**Features**:
- Health checks (`/healthz` endpoint)
- Least connections load balancing
- Automatic failover on health check failure
- Rate limiting (10 req/s for API, 5 req/min for auth)
- Gzip compression
- Connection keepalive

**Configuration**:
```nginx
upstream api_backend {
    least_conn;
    server api-1:3000 max_fails=3 fail_timeout=30s;
    server api-2:3000 max_fails=3 fail_timeout=30s;
    keepalive 32;
}
```

**Health Checks**:
- `max_fails=3`: Mark down after 3 failures
- `fail_timeout=30s`: Retry after 30 seconds
- Load balancer itself has `/healthz` endpoint

### 4. Circuit Breaker Pattern

**File**: `src/utils/circuit-breaker.ts`

**Purpose**: Prevent cascading failures when external services are down.

**States**:
- **CLOSED**: Normal operation, requests pass through
- **OPEN**: Failure threshold reached, requests fail fast
- **HALF_OPEN**: Testing if service recovered

**Configuration**:
```typescript
const breaker = new CircuitBreaker(
  async () => await callExternalService(),
  {
    failureThreshold: 5,    // Open after 5 failures
    successThreshold: 2,    // Close after 2 successes in HALF_OPEN
    timeout: 10000,         // 10s timeout
    resetTimeout: 60000     // Try again after 60s
  }
);
```

**Usage in Webhook Worker**:
```typescript
const breaker = getCircuitBreaker(url);
const response = await breaker.call(url, payload, eventType, signature);
```

**Metrics**:
- Circuit state (CLOSED/OPEN/HALF_OPEN)
- Failure/success counts
- Total calls, failures, successes

### 5. Retry with Exponential Backoff

**File**: `src/utils/retry.ts`

**Purpose**: Handle transient failures gracefully.

**Features**:
- Exponential backoff: `delay = baseDelay * (2 ^ attempt)`
- Jitter: Adds randomness to prevent thundering herd
- Configurable max retries and delays
- Retryable error filtering

**Configuration**:
```typescript
await withRetry(
  () => axios.post(url, data),
  {
    maxRetries: 3,
    baseDelay: 1000,      // Start with 1s
    maxDelay: 30000,      // Cap at 30s
    backoffMultiplier: 2, // Double each time
    jitter: true,         // Add randomness
    retryableErrors: ['ETIMEDOUT', 'ECONNRESET']
  }
);
```

**Backoff Pattern**:
- Attempt 1: ~1000ms
- Attempt 2: ~2000ms (+ jitter)
- Attempt 3: ~4000ms (+ jitter)

### 6. Dead Letter Queue

**File**: `src/worker/index.ts`

**Purpose**: Handle jobs that fail permanently.

**Behavior**:
1. Job fails after max retries
2. Circuit breaker opens for failing endpoint
3. Job moved to "dead letter" status
4. Manual inspection and replay possible

**Prisma Schema**:
```prisma
model WebhookEvent {
  status String // pending, success, failed, circuit_open, dead_letter
}
```

**Monitoring**:
```sql
-- Find dead letter events
SELECT * FROM "WebhookEvent" WHERE status = 'dead_letter';
```

## Resilience Patterns

### 1. Graceful Degradation

When external services fail:
- Circuit breaker opens (fail fast)
- Default fallback responses
- Queue jobs for later retry
- Log errors for investigation

### 2. Timeout Management

All external calls have timeouts:
- HTTP requests: 10s
- Database queries: 30s
- Redis operations: 5s

### 3. Bulkhead Pattern

Separate resources for different concerns:
- API instances: 2+ replicas
- Worker concurrency: 5 jobs
- Rate limiting per endpoint type

### 4. Health Check Endpoints

**File**: `src/server.ts`

```typescript
fastify.get('/healthz', async () => ({ status: 'ok' }));
```

**Load Balancer Uses**:
- `max_fails=3`: Remove unhealthy instances
- `fail_timeout=30s`: Retry interval

## Running High Availability Setup

### Start HA Infrastructure

```bash
# Start with HA configuration
docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d

# Verify services
docker compose ps
```

### Test Failover

**Test 1: API Instance Failure**
```bash
# Stop one API instance
docker compose stop api-1

# Verify traffic still served
curl http://localhost:8081/healthz

# Restart instance
docker compose start api-1
```

**Test 2: Database Failover**
```bash
# Stop primary database
docker compose stop db-primary

# Verify replica is still serving reads
docker compose exec db-replica psql -U crm -c "SELECT pg_is_in_recovery();"

# Promote replica (manual)
docker compose exec db-replica pg_ctl promote
```

**Test 3: Circuit Breaker**
```bash
# Trigger webhook to failing endpoint
# Watch logs for circuit breaker state changes
docker compose logs -f worker | grep circuit
```

## Monitoring Resilience

### Key Metrics

| Metric | Warning | Critical |
|--------|---------|----------|
| Circuit Breaker Open | > 0 | > 5 |
| Dead Letter Queue | > 10 | > 100 |
| Failed Health Checks | > 1 | > 3 |
| Replication Lag | > 1s | > 10s |

### Prometheus Queries

```promql
# Circuit breaker open count
count(http_request_errors_total) by (route)

# Database replication lag
pg_stat_replication_pg_current_wal_lsn_pg_last_wal_receive_lsn_pg_wal_lsn_diff

# Service health
up{job=~"api|backend|db"}
```

### Alerts

```yaml
# Alert when circuit breaker opens
- alert: CircuitBreakerOpen
  expr: circuit_breaker_state == 1
  for: 1m
  labels:
    severity: warning
  annotations:
    summary: "Circuit breaker is open"
```

## Best Practices

1. **Always use circuit breakers** for external calls
2. **Set appropriate timeouts** on all network calls
3. **Implement health checks** on all services
4. **Use load balancers** with health-based routing
5. **Monitor dead letter queues** regularly
6. **Test failover scenarios** in staging
7. **Document runbooks** for common failures
8. **Use correlation IDs** for tracing across services

## Troubleshooting

### Circuit Breaker Keeps Opening
1. Check external service health
2. Verify timeout settings
3. Review error logs
4. Adjust threshold if too sensitive

### Replication Lag
1. Check network between primary/replica
2. Review WAL settings
3. Monitor disk I/O
4. Consider read replicas for heavy queries

### Load Balancer Not Routing
1. Verify health check endpoints
2. Check upstream configuration
3. Review nginx error logs
4. Ensure service discovery working

## Production Considerations

- Use managed services (AWS RDS, ElastiCache) for easier HA
- Implement automated failover with Pacemaker/Keeper
- Use external load balancers (ALB, NGINX Plus)
- Set up cross-region replication for DR
- Implement chaos engineering (regular failure testing)
