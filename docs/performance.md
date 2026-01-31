# Performance & Scalability Guide

## Overview

This document describes the performance optimizations and scaling strategies for the CRM system.

## Current Architecture Limits

| Resource | Capacity | Metric |
|----------|----------|--------|
| API Server | 1000 req/s | Per instance |
| Database | 5000 queries/s | Primary |
| Redis Cache | 100,000 ops/s | Per instance |
| Webhook Worker | 50 jobs/s | Per worker |
| Load Balancer | 10,000 req/s | Nginx |

## Performance Optimizations

### 1. Database Query Optimization

#### Added Indexes
The schema includes strategic indexes for common query patterns:

**Organization-scoped queries** (RLS pattern):
```prisma
@@index([organizationId])
@@index([organizationId, deletedAt])
```

**Lookup queries** (phone/email normalization):
```prisma
@@index([normalized])
@@index([digitsOnly])
@@index([organizationId, normalized])
```

**Status-based filtering**:
```prisma
@@index([organizationId, status])
@@index([organizationId, stage])
```

#### N+1 Query Prevention
Prisma's `include` and `select` are used to fetch related data in single queries:

```typescript
const contacts = await prisma.contact.findMany({
  where: { organizationId },
  include: {
    emails: true,
    phones: true,
    company: true,
  },
});
```

### 2. Redis Caching Layer

**File**: `src/utils/cache.ts`

Features:
- TTL-based expiration (default 5 minutes)
- Tag-based invalidation
- `getOrSet` pattern for cache-aside
- Graceful degradation on Redis failures

**Usage**:
```typescript
import { cache } from './utils/cache';

// Cache individual items
const contact = await cache.getOrSet(
  `contact:${id}`,
  () => prisma.contact.findUnique({ where: { id } }),
  { ttl: 300, tags: ['contacts'] }
);

// Invalidate by tag
await cache.invalidateTag('contacts');
```

**Cache Key Patterns**:
- `crm:contact:${id}` - Individual contact
- `crm:contacts:list:${orgId}` - Contact list
- `crm:user:${id}` - User data
- `crm:apikey:${hash}` - API key lookup

### 3. Connection Pooling

**PostgreSQL** (configured via Prisma):
```typescript
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});
```

Environment variables:
```
DB_POOL_MIN=2
DB_POOL_MAX=20
```

**Redis** (ioredis):
```typescript
const redis = new Redis({
  host: 'redis',
  port: 6379,
  retryStrategy: (times) => Math.min(times * 50, 2000),
  maxRetriesPerRequest: 3,
});
```

### 4. Rate Limiting

**File**: `src/server.ts`

```typescript
fastify.register(rateLimit, {
  max: 100,
  timeWindow: '1 minute',
  redis: rateLimitRedis,
});
```

Prevents resource exhaustion from abusive clients.

## Load Testing

### Test Scenarios

**1. Smoke Test** (`load-tests/smoke-test.js`)
- Target: 300 virtual users
- Duration: 21 minutes
- Endpoint: `/healthz`
- Thresholds: p95 < 500ms, error rate < 10%

**2. Load Test** (`load-tests/load-test.js`)
- Target: 2000 virtual users
- Duration: 35 minutes
- Endpoints: `/healthz`, `/v1/contacts`, `/v1/companies`
- Thresholds: p95 < 1000ms, error rate < 5%

**3. API Endpoints Test** (`load-tests/api-endpoints-test.js`)
- Authenticated requests
- Tests real API endpoints with JWT
- Duration: 12 minutes

### Running Load Tests

**Prerequisites**:
```bash
# Install k6
brew install k6  # macOS
# or download from https://k6.io/docs/get-started/installation/
```

**Run smoke test**:
```bash
k6 run load-tests/smoke-test.js
```

**Run with custom URL**:
```bash
BASE_URL=http://localhost:8080/api k6 run load-tests/load-test.js
```

**Run with Docker**:
```bash
docker compose -f docker-compose.loadtest.yml up -d
```

### Load Test Results

Expected baseline results on local Docker:

| Metric | Smoke Test | Load Test |
|--------|-----------|-----------|
| Req/sec | ~300 | ~1500 |
| P95 latency | < 100ms | < 300ms |
| Error rate | < 0.1% | < 1% |
| Memory | < 200MB | < 500MB |

## Scaling Strategies

### Horizontal Scaling

**API Layer**:
```yaml
# docker-compose.ha.yml
api-1:
  extends:
    service: api
  deploy:
    replicas: 2
```

**Database Read Replicas**:
- Primary: Writes + critical reads
- Replica: Analytics, reports, listing queries

**Redis Cluster**:
- Automatic sharding with Redis Cluster
- Or Sentinel for HA (current setup)

### Vertical Scaling

| Component | Current | Max | Notes |
|-----------|---------|-----|-------|
| API | 1 CPU / 512MB | 4 CPU / 2GB | Node.js single-threaded |
| DB | 1 CPU / 2GB | 8 CPU / 16GB | PostgreSQL scales well |
| Redis | 1 CPU / 512MB | 2 CPU / 4GB | Mostly in-memory |

### Auto-scaling (Kubernetes)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: crm-api
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: api
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

## Performance Monitoring

### Key Metrics

| Metric | Target | Alert |
|--------|--------|-------|
| API P95 latency | < 500ms | > 1000ms |
| DB query time | < 100ms | > 500ms |
| Cache hit rate | > 80% | < 60% |
| Error rate | < 0.1% | > 1% |
| Memory usage | < 80% | > 90% |

### Prometheus Queries

```promql
# API latency by percentile
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))

# Cache hit rate
rate(redis_keyspace_hits_total[5m]) / 
  (rate(redis_keyspace_hits_total[5m]) + rate(redis_keyspace_misses_total[5m]))

# Database connection pool utilization
db_connections_active / db_connections_max * 100

# Slow queries
rate(db_query_duration_seconds_sum[5m]) > 0.5
```

### Performance Checklist

Before production deployment:
- [ ] Run smoke test (passing)
- [ ] Run load test at expected traffic level
- [ ] Verify cache hit rate > 80%
- [ ] Check all N+1 queries eliminated
- [ ] Review slow query log (PostgreSQL)
- [ ] Test failover scenarios
- [ ] Document capacity limits
- [ ] Set up performance alerts

## Bottlenecks & Solutions

| Bottleneck | Symptom | Solution |
|------------|---------|----------|
| Database CPU | High CPU, slow queries | Add read replicas, optimize queries |
| Memory pressure | OOM errors, swapping | Increase RAM, add cache eviction |
| Connection pool | "Too many connections" errors | Increase pool size, add connection pooling proxy |
| Redis memory | Eviction warnings | Increase Redis memory, shorter TTLs |
| Network I/O | High latency between services | Co-locate services, use connection keepalive |

## Capacity Planning

### Growth Projections

| Users | Requests/day | Infrastructure |
|-------|--------------|----------------|
| 1-100 | 10K | Single instance |
| 100-1K | 100K | 2 API + DB replica |
| 1K-10K | 1M | 4 API + Read replicas |
| 10K+ | 10M+ | Kubernetes auto-scaling |

### Scaling Triggers

Scale when:
- API latency P95 > 500ms for 5 minutes
- Error rate > 1% for 2 minutes
- CPU usage > 70% for 10 minutes
- Memory usage > 80% for 10 minutes
- Database connections > 80% of max

## Best Practices

1. **Always use caching** for frequently accessed data
2. **Monitor cache hit rates** and adjust TTLs
3. **Use database indexes** for all filter/sort columns
4. **Limit query results** with pagination (default 50, max 1000)
5. **Use bulk operations** instead of individual queries
6. **Profile in production** with real traffic patterns
7. **Test at scale** before major releases
8. **Document performance characteristics** of each endpoint

## Troubleshooting Performance Issues

### High Latency
1. Check database slow query log
2. Verify cache hit rate
3. Review N+1 query patterns
4. Check network latency between services
5. Monitor resource utilization (CPU/memory)

### Memory Issues
1. Check for memory leaks in application
2. Review cache TTLs and eviction policies
3. Monitor connection pool sizes
4. Check for large result sets in memory

### Database Performance
1. Run `EXPLAIN ANALYZE` on slow queries
2. Check index usage with `pg_stat_user_indexes`
3. Review table bloat and vacuum status
4. Monitor lock contention
