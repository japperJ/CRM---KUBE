# Observability Setup Guide

## Overview

This document describes the observability infrastructure for the CRM system, including logging, metrics, and monitoring.

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   API/      │────▶│   JSON      │────▶│  Pino       │
│   Backend   │     │   Logs      │     │  Logger     │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                    ┌─────────────┐           │
                    │ Prometheus  │◀──────────┘
                    │  Metrics    │    /metrics endpoint
                    └──────┬──────┘
                           │
           ┌───────────────┼───────────────┐
           │               │               │
      ┌────▼────┐    ┌────▼────┐    ┌─────▼────┐
      │Grafana  │    │Alerting │    │  ELK     │
      │Dashboard│    │Rules    │    │  Stack   │
      └─────────┘    └─────────┘    └──────────┘
```

## Components

### 1. Structured Logging (Pino)

**Location**: `src/utils/logger.ts`

- JSON format for machine parsing
- Correlation IDs for request tracing
- Sensitive data redaction (passwords, tokens, API keys)
- Different formats for development vs production

**Log Levels**:
- `trace`: Detailed debugging
- `debug`: Development debugging
- `info`: Normal operations (default)
- `warn`: Warning conditions
- `error`: Error conditions
- `fatal`: System critical errors

**Usage**:
```typescript
import { logger } from './utils/logger';

logger.info({ userId: '123' }, 'User logged in');
logger.error({ err: error }, 'Database query failed');
```

### 2. Correlation IDs

**Location**: `src/utils/correlation.ts`

Every request gets a unique correlation ID:
- Generated automatically if not provided
- Can be passed via `X-Correlation-Id` or `X-Request-Id` headers
- Returned in response headers for tracing
- Included in all log entries for that request

**Example Flow**:
```
Request:  GET /api/v1/contacts
           X-Correlation-Id: abc-123
           
Logs:     [abc-123] Request started
          [abc-123] Database query: 45ms
          [abc-123] Request completed: 200 OK
          
Response: 200 OK
          X-Correlation-Id: abc-123
```

### 3. Prometheus Metrics

**Location**: `src/utils/prometheus-metrics.ts`

**Available Metrics**:

| Metric | Type | Description |
|--------|------|-------------|
| `http_requests_total` | Counter | Total HTTP requests by method/route/status |
| `http_request_duration_seconds` | Histogram | Request latency distribution |
| `http_request_errors_total` | Counter | Error count by type |
| `nodejs_heap_size_used_bytes` | Gauge | Node.js memory usage |
| `db_connections_active` | Gauge | Active database connections |
| `db_query_duration_seconds` | Histogram | Database query latency |

**Business Metrics**:
- `business_organizations_total` - Total organizations
- `business_users_active` - Active users (24h)
- `business_contacts_total` - Total contacts
- `business_opportunities_total` - Total opportunities

**Access**: http://localhost:3001/metrics

### 4. ELK Stack (Optional)

**File**: `docker-compose.logging.yml`

Centralized log aggregation for production.

**Services**:
- **Elasticsearch**: Log storage and search (port 9200)
- **Logstash**: Log processing and filtering (port 5000)
- **Kibana**: Log visualization (port 5601)
- **Logspout**: Docker log collection

**Start**:
```bash
docker compose -f docker-compose.yml -f docker-compose.logging.yml up -d
```

**Access Kibana**: http://localhost:5601

### 5. Prometheus & Grafana (Optional)

**File**: `docker-compose.monitoring.yml`

Metrics collection and visualization.

**Services**:
- **Prometheus**: Metrics storage (port 9090)
- **Grafana**: Dashboards (port 3000)

**Start**:
```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

**Access**:
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3000 (admin/admin)

**Dashboards**:
- CRM API Overview: Request rates, error rates, latency
- Database Metrics: Connection pool, query performance
- Business Metrics: User activity, contact growth

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LOG_LEVEL` | `info` | Minimum log level |
| `NODE_ENV` | `development` | Environment (affects log format) |

### Production Setup

1. **Disable pretty printing** (JSON only):
   ```
   NODE_ENV=production
   ```

2. **Enable log shipping to ELK**:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.logging.yml up -d
   ```

3. **Enable metrics collection**:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
   ```

## Log Retention

### Local (Development)
- Console output only
- No retention (process-bound)

### ELK Stack (Production)
- Daily indices: `crm-logs-YYYY.MM.dd`
- Retention: 30 days
- Archival: S3-compatible storage after 30 days

### Log Schema Expectations

- `@timestamp`: canonical event time derived from the `time` field (ISO8601) emitted by the services. Logstash copies it to `event_timestamp` before removing the original field.
- `service.name`: populated from container metadata when available; otherwise extracted from the incoming JSON payload before the raw `service` field is removed.
- `container_id`: Docker container ID (added when logspout is the source).
- `level`: upper-cased log level (`INFO`, `WARN`, `ERROR`, etc.).
- `correlationId`: request trace identifier; logs with this field receive the `request_traced` tag.
- `responseTime`: parsed as a float for downstream metrics and filtering.
- `event_message`: digest of any remaining JSON payload fields produced by the services.

Logstash now treats TCP/UDP inputs as line-delimited payloads, parses JSON only when the message begins with `{`, and tags parse failures with `_jsonparsefailure`. Valid JSON is forwarded to Elasticsearch with normalized service metadata and timestamp handling so Kibana dashboards receive consistent fields from each service.

### Prometheus Metrics
- Local storage: 15 days default
- Long-term: Remote storage (Thanos/Cortex) for production

## Alerting (Future)

Recommended alert thresholds:

| Metric | Warning | Critical |
|--------|---------|----------|
| Error rate | > 1% | > 5% |
| P99 latency | > 500ms | > 2000ms |
| Memory usage | > 80% | > 95% |
| DB connections | > 80% | > 95% |

## Troubleshooting

### No logs appearing
1. Check LOG_LEVEL setting
2. Verify Pino configuration
3. Check Docker logs: `docker compose logs api`

### Missing correlation IDs
1. Verify `setupCorrelationHooks` called in server.ts
2. Check request headers in client

### Metrics not showing in Prometheus
1. Verify /metrics endpoint responds
2. Check Prometheus scrape configuration
3. Verify network connectivity between containers

### High log volume
1. Increase LOG_LEVEL to `warn`
2. Add filtering in Logstash
3. Implement log sampling for high-traffic endpoints

## Best Practices

1. **Always include context** in log messages
2. **Use structured logging** (objects, not string concatenation)
3. **Never log sensitive data** (already redacted by default)
4. **Include correlation IDs** in external API calls
5. **Monitor metrics regularly** via Grafana
6. **Set up alerts** for critical thresholds
7. **Test log aggregation** in staging before production
8. **Document business metrics** for stakeholders
