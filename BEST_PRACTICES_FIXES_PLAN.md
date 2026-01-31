# Best Practices Implementation Plan - Phase 2

## Current Status: Partially Implemented (6.5/10)
**Gap:** Configured but not validated/deployed

## Critical Gaps to Fix (4 weeks)

### Week 1: Security Hardening
- [ ] **HTTP-only cookies** - Replace localStorage tokens
  - Update `src/utils/auth.ts` to set cookies
  - Update frontend to read cookies, not localStorage
  - Add CSRF protection
  
- [ ] **JWT secret validation** - Remove hardcoded fallback
  - Fail on startup if JWT_SECRET not set
  - Remove 'dev-secret-change-in-production' default

- [ ] **Input validation** - Add Zod schemas to all endpoints
  - Create validation schemas for routes
  - Add middleware to validate request bodies

### Week 2: Observability Deployment
- [ ] **Sentry integration** - Real error tracking
  - Sign up for Sentry (free tier)
  - Add Sentry DSN to env vars
  - Integrate into `src/server.ts`
  - Add Sentry to worker
  
- [ ] **ELK stack running** - Actually deploy
  - Start: `docker compose -f docker-compose.logging.yml up -d`
  - Verify logs appear in Kibana
  - Create index patterns
  
- [ ] **Health check validation** - Prove they work
  - Test: `curl http://localhost:3001/healthz`
  - Verify Prometheus metrics: `curl http://localhost:3001/metrics`

### Week 3: Reliability Testing
- [ ] **Database backup restore** - Test actual recovery
  - Create backup: `docker compose exec backup /scripts/backup.sh`
  - Simulate failure: `docker compose stop db`
  - Restore: `docker compose exec db /scripts/restore.sh /backups/crm-latest.dump --yes`
  - Document RTO (should be < 30 min)
  
- [ ] **HA stack deployment** - Test failover
  - Start: `docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d`
  - Test: Stop primary DB, verify replica takes over
  - Test: Stop one API instance, verify load balancer routes
  
- [ ] **Circuit breaker validation** - Prove it works
  - Configure webhook to failing endpoint
  - Verify circuit opens after 5 failures
  - Verify dead letter queue receives failed jobs

### Week 4: Testing & Validation
- [ ] **Load testing execution** - Run k6 tests
  - Install k6 locally
  - Run: `k6 run load-tests/smoke-test.js`
  - Run: `k6 run load-tests/load-test.js`
  - Document actual capacity (req/sec, latency)
  
- [ ] **Security scanning** - Verify CI works
  - Push to GitHub, verify Trivy runs
  - Fix any CRITICAL/HIGH vulnerabilities
  - Verify TruffleHog finds no secrets
  
- [ ] **E2E tests** - Write actual tests
  - Create Playwright test for login flow
  - Create test for critical user journey
  - Run in CI: `npx playwright test`

## Success Criteria (Definition of Done)

| Requirement | Validation Method |
|-------------|-------------------|
| HTTP-only cookies | Burp Suite/Cookie inspector shows HttpOnly flag |
| Sentry working | Errors appear in Sentry dashboard |
| ELK running | Kibana shows logs at http://localhost:5601 |
| Backup tested | Successfully restored database in < 30 min |
| HA tested | Stopped primary DB, system stayed up |
| Load tested | k6 shows p95 < 500ms at 1000 req/sec |
| Security clean | Trivy scan shows 0 CRITICAL, 0 HIGH |
| E2E passing | `npx playwright test` passes in CI |

## Deployment Checklist

Before claiming "production ready":
- [ ] All items above validated with evidence (screenshots/logs)
- [ ] Runbook created for common failures
- [ ] Monitoring dashboards reviewed by team
- [ ] Security audit passed (no localStorage tokens)
- [ ] Load test results documented
- [ ] Recovery procedure tested and timed

## Timeline

**Total: 4 weeks** (not the 12 weeks we claimed before)

**Daily standup items:**
- What did we validate today?
- What's blocking deployment?
- What best practice are we actually implementing?

## No More "Configured but Not Tested"

**Rule:** Every item must have:
1. Implementation (code/config)
2. Validation (test/screenshot)
3. Documentation (works/doesn't work)

**Anti-pattern:** "Added docker-compose file" ≠ "Service is running"

---

**Bottom line:** We're fixing the gap between "documented" and "working."
