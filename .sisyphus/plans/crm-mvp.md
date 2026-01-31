# CRM MVP Work Plan

## 1. Context & Goals
- **Goal**: Lightweight CRM with contacts, accounts, leads, opportunities, activities, notes.
- **MVP Feature set**: Contact CRUD, simple pipeline (lead → opportunity), activity logging, search/filter, CSV import/export, RBAC.

## 2. Architecture & Tech Stack
- **Backend**: Node.js + TypeScript (REST/JSON)
- **DB**: PostgreSQL (normalized entities)
- **Frontend**: React + TypeScript, Vite
- **Auth**: JWT (refresh tokens, OAuth2 optional)
- **Ops**: Docker, CI (GitHub Actions), Sentry, Prometheus

## 3. Data Model & APIs
- **Entities**: Contact, Account, Lead, Opportunity, Activity
- **API principles**: REST, pagination, filters, bulk import/export endpoints
- **Soft deletes, audit logs, schema migrations, DB seed scripts**

## 4. UX & Frontend Priorities
- Responsive list/detail, kanban pipeline, timeline, inline edit, quick modals, custom fields, persisted UI prefs

## 5. Integrations & Automation
- SMTP email, calendar sync, webhook receiver, CSV/Google import, LLM assist (future, server proxy)

## 6. Security, Observability, Ops
- RBAC, validation, rate limiting, CORS, CSRF, structured logging, CI, error reporting, monitoring

## 7. Testing & Quality
- Unit/integration/E2E flows (Playwright), TDD, 80%+ coverage in critical areas, seed/migration scripts

## 8. Timeline (6–8 weeks example)
- **Week 1:** Scaffold, auth, DB schema, contact CRUD API, list/detail UI
- **Week 2:** Pipeline, activity logging, import/export
- **Week 3:** Search/filter, pagination, RBAC, core tests
- **Week 4:** Integrations, deploy, monitoring, observability
- **Week 5:** UX polish, settings, custom fields, E2E, perf
- **Week 6:** Beta, bugs, docs, onboarding

## 9. Milestone TODOs & Verification
- Each week broken down into atomic steps (scaffold, shell commands, file refs, TDD acceptance)
- Each deliverable has tests, manual verifications, commit/review process

## 10. Decisions & Tradeoffs
- JWT vs OAuth2, permission model granularity, error response shape, CI tool choice, CSV import design

## 11. Commit Strategy & Review
- Atomic PRs per TODO, team review, squash/rebase, CI required for merge, all verification/lint pass pre-commit

---
This file can be expanded with all sub-tasks—request a detailed breakdown or specific sprint to get a full actionable list.
