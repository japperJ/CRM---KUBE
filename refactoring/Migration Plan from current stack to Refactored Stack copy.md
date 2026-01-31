Here is a clear, realistic, phased migration plan for moving from your current tech stack to the refactored stack I proposed—without breaking production, without stopping feature delivery, and with a safe rollback path.
This is written as if you’re leading the migration as an IT specialist: practical, incremental, and risk‑aware.

🚀 Migration Plan: From Current Stack → Refactored Stack
(Minimizing downtime, avoiding big-bang rewrites)
This plan assumes your current stack:
	• Fastify backend
	• Prisma + PostgreSQL
	• Redis + BullMQ
	• React + Vite + Tailwind
	• Custom auth + localStorage tokens
	• Custom RLS helpers
	• Go static server (legacy)
	• Axios
We will migrate to:
	• NestJS (Fastify adapter)
	• Optional tRPC for typed API contracts
	• HTTP-only cookies for authentication
	• TanStack Query
	• Prisma + PostgreSQL (kept)
	• Minimalistic RLS + Nest Guards
	• Remove Go
	• Better structured worker layer
	• Better testing strategy

🗺️ Phase 1 — Preparation (0–2 weeks)
✅ 1. Introduce NestJS inside the repository
Add a new folder:
/apps/api-nest
Initialize NestJS but do not move anything yet.
Just set up:
	• NestJS core
	• Fastify adapter
	• Prisma module (reuses prisma client)
	• Shared environment config
	• Zod or class-validator
	• Jest test environment
This gives you a parallel backend to migrate into.

✅ 2. Extract shared logic into a common library
Create:
/packages/shared
/packages/db
/packages/auth
Move into those:
	• Types/interfaces
	• Prisma client initialization
	• Logging utils
	• API response helpers
	• Validation schemas
	• Shared constants
Your current Fastify backend and the new NestJS backend can now share code.

✅ 3. Freeze introduction of new custom helpers
Your existing custom withOrg, auth.ts, etc. will soon be replaced.
Freeze new features that depend on them.

🧩 Phase 2 — Backend Migration (2–8 weeks)
This is done module-by-module, not all at once.

🔄 Step 1: Migrate Auth first (critical path)
What changes:
	• Switch from localStorage tokens → HTTP-only secure cookies
	• Implement NestJS AuthModule with:
		○ Login controller
		○ Refresh token strategy
		○ JWT in cookies
		○ CSRF protection (optional)
API compatibility:
Keep your existing Fastify login API working temporarily:
	• It sets both the old token (localStorage) AND the new cookie for a transition period.

🔄 Step 2: Migrate RLS logic to Nest Guards
What you do:
	• Keep RLS in DB, but simplify policies
	• Move user/org access checks into:
		○ NestJS Guards
		○ Prisma middleware (for context)
Why now?
Auth and authorization go hand-in-hand.

🔄 Step 3: Migrate each backend route group
Suggested order:
	1. /auth
	2. /organizations
	3. /users
	4. /dashboard-metrics
	5. /jobs or /webhooks (depending on your app)
	6. /analytics
	7. Admin endpoints
Strategy:
	• Build the new route in NestJS
	• Run both backends simultaneously
	• Add a feature flag / reverse proxy rule to route only that endpoint to Nest
Example nginx/Fly.io rule:
/api/v2/* → NestJS
/api/v1/* → Old Fastify

This allows smooth incremental migration.

🔄 Step 4: Move worker logic
Implement in:
apps/worker-nest
NestJS + BullMQ module gives:
	• Structured job processors
	• DI for database + services
	• Better testability
Migrate jobs one at a time:
	• Keep Redis queues unchanged
	• Point jobs to new processors via environment flag

🎨 Phase 3 — Frontend Migration (4–10 weeks)
Can run parallel to backend work.

🔁 Step 1: Switch from Axios → Fetch/TanStack Query
Introduce TanStack Query:
	• Migration is progressive
	• Replace APIs one component at a time
	• Remove Axios when the last call is migrated
Implement a fetchClient that handles:
	• Cookie-based auth
	• Error wrapping
	• Retries
	• No tokens in localStorage

🔁 Step 2: Introduce tRPC (optional but recommended)
If you adopt tRPC:
	• Add /packages/api-types
	• Backend exposes typed routes
	• Frontend consumes exact types
	• No more mismatch between API & frontend types

🔁 Step 3: Migrate charts if needed
Replace Recharts with ECharts or Visx (optional, but easier now):
	• Create <ChartWrapper> component
	• Swap implementations internally
	• Zero-break migration

🔁 Step 4: Remove Go static server
Replace it with:
	• vite build output deployed to nginx/Caddy
	• OR NestJS static file serving (simple)
Remove folder cmd/staticserver.

🏗️ Phase 4 — Infrastructure & Testing (8–12 weeks)

🧪 Step 1: Testing overhaul
Add:
	• Playwright (E2E)
	• Jest/Vitest for React components
	• Supertest for backend API
	• Testing workers with BullMQ test mode
Enforce PR test requirements.

🐳 Step 2: Simplify Docker setup
Remove:
	• Go container
	• Extra nginx configs no longer needed
Add:
	• A single multi-service Dockerfile build for Nest API
	• A single Dockerfile for frontend

🔐 Step 3: Deploy NestJS backend in parallel
Run both backends for a few weeks:
	• Monitor logs, performance, error rates
	• Slowly route more endpoints to NestJS
	• Remove Fastify backend when 100% migrated

🎯 Phase 5 — Cleanup & Finalization (10–14 weeks)
Remove:
	• Old Fastify backend
	• Old helper files (withOrg, custom auth middleware, custom API wrappers)
	• Old Axios client
	• Old static server
	• Deprecated endpoints (v1)
	• Excess Dockerfiles
	• RLS policies no longer needed
Add:
	• Documentation
	• Improved onboarding flow
	• Architecture diagrams
	• Module boundaries guide
	• Folder structure standardization

⏱️ Estimated Timeline
Phase	Duration	Risk Level
Phase 1: Prep	2 weeks	Low
Phase 2: Backend migration	6 weeks	Medium
Phase 3: Frontend migration	6 weeks (parallel)	Medium
Phase 4: Infra & testing	4 weeks	Low/Medium
Phase 5: Cleanup	2 weeks	Very low
Total: ~12–16 weeks (safe, realistic pace)
