# Refactoring Strategy Plan

**Generated:** 2026-01-30
**Based on analysis of:**
- Critical Review of the Tech Stack
- Migration Plan from current stack to Refactored Stack
- Second Opinion (Copilot analysis)

---

## Executive Summary

**Recommendation:** Hybrid "Critical First" Approach

Instead of a 14-week full NestJS rewrite, focus on **security and build hygiene fixes first (4 weeks)**, add **testing infrastructure (3 weeks)**, then **evaluate** whether NestJS migration is necessary at Week 6.

**Rationale:**
- All 3 analysis sources agree on immediate security/build issues—these are non-controversial
- Fastify is not the problem; custom patterns and missing tests are
- Defer framework decision until codebase is hardened and team has data
- Lower risk, faster ROI, maintains business continuity

---

## Areas of Agreement (All 3 Sources)

| Issue | Critical Review | Migration Plan | Second Opinion | Priority |
|-------|----------------|----------------|----------------|----------|
| **Security: localStorage tokens** | ⚠️ XSS vulnerability | HTTP-only cookies recommended | Noted as concern | **P0** |
| **Build hygiene** | Runtime fragmentation | Remove Go server | Secrets in docker-compose | **P0** |
| **Testing gaps** | 🚫 No frontend/E2E tests | Testing overhaul needed | Playwright recommended | **P1** |
| **RLS fragility** | Brittle custom helpers | Simplify to Nest Guards | Fragile SET LOCAL approach | **P1** |
| **bcrypt in hot paths** | — | — | ⚠️ Key lookup performance risk | **P0** |
| **Prisma/Docker inefficiency** | — | — | Multi-stage build needed | **P1** |

---

## Key Differences in Approaches

| Aspect | Critical Review | Migration Plan | Second Opinion |
|--------|-----------------|----------------|----------------|
| **Scope** | Strategic critique | Full NestJS rewrite (14 weeks) | Tactical fixes (immediate) |
| **Primary concern** | Team scaling/hiring | Architecture migration | Security & ops |
| **Fastify→NestJS** | "May become messy" | Full migration recommended | Not mentioned |
| **Timeline** | — | 12-16 weeks | Start now, incremental |
| **Risk tolerance** | — | Parallel backends | Fix critical first |

---

## Implementation Plan

### Phase 1: Critical Security & Build (Weeks 1-4) - START NOW

**Goal:** Secure, hardened current stack with proper secrets management

| Priority | Task | Files | Effort |
|----------|------|-------|--------|
| 🔴 P0 | Remove secrets from docker-compose, use .env.example | `docker-compose.yml`, `.env` | 1 day |
| 🔴 P0 | Fix API key lookup (prefix index, not bcrypt loop) | `src/utils/auth.ts` | 2-3 days |
| 🔴 P0 | Move tokens from localStorage to HTTP-only cookies | `src/utils/auth.ts`, frontend | 1 week |
| 🟡 P1 | Multi-stage Docker builds (prisma generate once) | `Dockerfile`, `Dockerfile.worker` | 3-4 days |
| 🟡 P1 | Add observability (metrics, error tracking) | `src/server.ts`, worker | 3-4 days |

**Week 1-2 Tasks:**
1. Day 1-2: Audit `docker-compose.yml` and `src/utils/auth.ts` for secrets and bcrypt patterns
2. Day 3: Create `.env.example`, update `.gitignore`, remove hardcoded secrets
3. Day 4-5: Implement API key prefix lookup (single bcrypt compare)
4. Week 2: Design HTTP-only cookie auth (dual-mode for transition)

**Week 3-4 Tasks:**
- Multi-stage Docker optimization
- Observability setup (metrics, error tracking)

---

### Phase 2: Testing Foundation (Weeks 3-6) - PARALLEL

**Goal:** Confidence to refactor safely. Without this, any migration is blind.

| Task | Scope | Effort |
|------|-------|--------|
| Add Playwright E2E tests | Critical user flows | 1-2 weeks |
| Unit tests for RLS helpers | `rls.ts`, auth edge cases | 3-5 days |
| Worker job tests | BullMQ test mode | 3-5 days |
| CI/CD improvements | Parallel test execution | 2-3 days |

---

### Phase 3: Architecture Decision Point (Week 6)

**Evaluation Criteria:**
- Are the critical fixes sufficient? Does the team velocity improve?
- Is Fastify actually limiting us, or were the custom patterns the issue?
- Can we hire Fastify developers, or is NestJS ecosystem critical?

**Decision Matrix:**
| If... | Then... |
|-------|---------|
| Phase 1-2 fixes resolve pain points | Stay with Fastify, proceed to Phase 4A |
| Team scaling/hiring is blocked | Begin Phase 4B (NestJS migration) |
| New features need framework features | Evaluate case-by-case |

---

### Phase 4A: Incremental Improvements (No Framework Change) - Weeks 6-10

If decision is to stay with Fastify:

- Standardize RLS patterns (improve helpers, add guards)
- Add tRPC or OpenAPI for type safety (can be done with Fastify)
- Remove Go static server (replace with nginx/Caddy)
- Add TanStack Query to frontend
- Implement remaining Second Opinion recommendations

---

### Phase 4B: NestJS Migration (If Decision is Go) - Weeks 6-16

Follow the Migration Plan's phased approach, but **only after**:
- ✅ Phase 1 security fixes deployed
- ✅ Phase 2 tests covering critical paths
- ✅ Team buy-in and training scheduled

**Migration Plan Order:**
1. Auth module (critical path)
2. Organizations module
3. Users module
4. Dashboard metrics
5. Jobs/Webhooks
6. Analytics
7. Admin endpoints

---

## Detailed Recommendations by Source

### From "Second Opinion" (Copilot) - Immediate Actions

**P0 - Do First:**
1. **Secrets & build hygiene**
   - Move secrets into a secret manager (Vault/Azure Key Vault/etc.)
   - Remove dev secrets from docker-compose.yml and images
   - Add .env.example only
   - Replace `WEBHOOK_SECRET_KEY` handling with KMS decrypt at runtime
   - Files: docker-compose.yml, .env, Dockerfile, Dockerfile.worker, webhook-secret.ts

2. **Reduce build duplication and image size**
   - Run `prisma generate` only in the server image(s) that need it
   - Avoid running full `npm ci`/`prisma generate` in frontend or every worker image
   - Use multi‑stage builds to copy only needed artifacts
   - Files: Dockerfile, Dockerfile.worker, Dockerfile

3. **Harden API authentication & key lookups**
   - Replace brute bcrypt in hot paths: use key prefix + single bcrypt compare
   - Or use HMAC/signed API keys whose prefix lookup and single validation is constant time
   - Add rate limiting per key and monitor
   - File: auth.ts

**P1 - Do Soon:**
4. Add observability & SLOs (day‑2 ops)
   - Add metrics (Prometheus client + /metrics)
   - Tracing (OpenTelemetry)
   - Sentry for errors in backend & worker
   - Ensure worker job failure metrics and dead‑letter handler
   - Files to add/edit: server.ts, index.ts

5. Testing & CI improvements
   - Add e2e tests (Playwright) for dashboard + RLS edge cases
   - Add CI job that runs migrations against ephemeral DB
   - Run `npx prisma generate` once, cache node modules
   - Run unit + e2e tests in parallel
   - Files: vitest.config.ts, frontend test scripts, CI config

**Low-level/optional:**
- Consider Argon2 for password hashing (auth.ts)
- Move monetary math to integer cents or use Decimal consistently (schema.prisma, reports.ts)
- Add CSP/reporting, HSTS fine tuning, automated vulnerability scans (server.ts, Dockerfile)

---

### From "Critical Review" - Strategic Concerns

**Runtime Fragmentation:**
- TypeScript + Node + Go + nginx is too many runtimes for a small team
- Consider removing Go static server

**Manual Patterns Everywhere:**
- Custom API response shape, RLS helpers, auth helpers, worker logic
- A framework like NestJS could eliminate 40–50% of custom glue code

**Security Concerns:**
- Token in localStorage → vulnerable to XSS
- API key lifecycle and rotation system unclear
- Row-level security needs periodic audits
- API rate limiting not mentioned

**Testing Red Flags:**
- No frontend test strategy
- Worker jobs untested
- RLS untested → risky

---

### From "Migration Plan" - If Going Full NestJS

**Phase 1: Preparation (0–2 weeks)**
1. Introduce NestJS inside the repository at `/apps/api-nest`
2. Extract shared logic into common libraries (`/packages/shared`, `/packages/db`, `/packages/auth`)
3. Freeze introduction of new custom helpers

**Phase 2: Backend Migration (2–8 weeks)**
1. Migrate Auth first (critical path) - localStorage → HTTP-only cookies
2. Migrate RLS logic to Nest Guards
3. Migrate each backend route group (auth → orgs → users → dashboard → jobs → analytics → admin)
4. Move worker logic to `apps/worker-nest`

**Phase 3: Frontend Migration (4–10 weeks)**
1. Switch from Axios → Fetch/TanStack Query
2. Introduce tRPC (optional)
3. Migrate charts if needed
4. Remove Go static server

**Phase 4: Infrastructure & Testing (8–12 weeks)**
1. Testing overhaul (Playwright, Jest/Vitest, Supertest)
2. Simplify Docker setup
3. Deploy NestJS backend in parallel

**Phase 5: Cleanup & Finalization (10–14 weeks)**
- Remove old Fastify backend
- Remove old helper files
- Remove deprecated endpoints
- Add documentation

---

## File Pointers for Quick Reference

**Critical Files to Inspect:**
- `docker-compose.yml` - Dev defaults and secrets
- `.env` - Environment variables
- `Dockerfile` - Build configuration
- `Dockerfile.worker` - Worker build config
- `src/utils/auth.ts` - Authentication logic
- `src/utils/rls.ts` - RLS helper
- `src/server.ts` - API server / middleware
- `prisma/schema.prisma` - DB schema
- `src/worker/index.ts` - Worker implementation
- `src/routes/reports.ts` - Reports API

---

## Risk Assessment

| Approach | Timeline | Risk | Business Impact |
|----------|----------|------|-----------------|
| **Do Nothing** | — | 🔴 HIGH | Security vulnerabilities, hiring blocked |
| **Hybrid (Recommended)** | 6-10 weeks | 🟡 MEDIUM | Secure system, informed framework decision |
| **Full NestJS Migration** | 14 weeks | 🔴 HIGH-CRITICAL | Major rewrite risk, team disruption |

---

## Success Metrics

**Phase 1 Complete When:**
- No secrets in docker-compose.yml or Dockerfile
- API key lookup uses prefix index + single bcrypt compare
- Auth uses HTTP-only cookies
- Docker builds are multi-stage and efficient

**Phase 2 Complete When:**
- E2E tests cover critical user flows
- RLS helpers have unit tests
- Worker jobs tested with BullMQ test mode
- CI runs tests in parallel

**Phase 3 Decision Criteria:**
- Team velocity measured before/after fixes
- Hiring pipeline assessed
- Feature development pace evaluated

---

## Next Action

**Start Phase 1, Week 1:**
1. Audit `docker-compose.yml` for hardcoded secrets
2. Review `src/utils/auth.ts` for bcrypt loop patterns
3. Create `.env.example` template
4. Begin API key prefix index implementation

---

*This plan should be reviewed weekly and adjusted based on findings during implementation.*
