# Slice 68 Runtime Health Readiness And Deployment Artifacts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a safe `/ready` endpoint, readiness adapter boundaries, deployment runbook docs, and sanitized Phase 8 readiness evidence.

**Architecture:** Keep liveness and readiness separate: `/health` remains a minimal process-alive response, while `/ready` returns safe deployment-readiness summaries. Readiness logic lives in a small route-adjacent service with config-only probes and injectable probe boundaries, so later live database, Redis, Keycloak, audit, alert, and KMS checks can be added without rewriting route handlers.

**Tech Stack:** Fastify, TypeScript, Zod-derived `PineConfig`, OpenAPI JSON schemas, Vitest, Node smoke scripts, Markdoc docs, Phase 8 sanitized evidence templates.

---

## Process Requirements

This slice follows `docs/engineering/agent-development-process.md`:

- Confirm product, roadmap, and active slice plan before code.
- Use TDD for route and readiness behavior.
- Run focused tests before broad verification.
- Complete spec, code quality, audit, observability, and security review before merge.
- Keep evidence sanitized: no raw database URLs, Redis URLs, Keycloak secrets, bearer tokens, auth codes, callback query strings, cookies, provider payloads, prompts, tool arguments, passwords, private keys, or session identifiers.

## Relevant Product And Roadmap Inputs

- Product doc: `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`
- Roadmap: `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
- Slice: Slice 68, Runtime Health, Readiness, And Deployment Artifacts

## File Structure

- Create `apps/api/src/readiness/readiness-service.ts`: Pure readiness checks, injectable probe contract, response builder, and status aggregation.
- Modify `apps/api/src/routes/health-route.ts`: Register `GET /ready`, use readiness builder, return `503` only for blocked readiness.
- Modify `apps/api/src/openapi/http-schemas.ts`: Add schema for readiness response and checks.
- Modify `apps/api/src/__tests__/health-route.test.ts`: Add endpoint tests proving safe `/ready`, status code behavior, and no secret leakage.
- Modify `apps/api/src/__tests__/openapi-generation.test.ts`: Assert `/ready` is published under the `Health` tag.
- Create `scripts/smoke/phase-8-readiness-report.mjs`: Source/evidence smoke report for readiness artifacts and operator-owned deployment checks.
- Create `scripts/smoke/phase-8-readiness-report.test.mjs`: Contract tests for smoke report, no-secrets rejection, and blocked-by-default operator groups.
- Modify `package.json`: Add `smoke:phase8:readiness`.
- Create `apps/docs/src/content/docs/admin/deployment-readiness.mdoc`: Deployment runbook covering local, staging, production promotion, startup checklist, and safe readiness interpretation.
- Modify `apps/docs/src/lib/docs-navigation.ts`: Add Deployment readiness under Admin docs.
- Modify `docs/templates/phase-8-readiness-evidence.md`: Generated evidence output from the smoke script.
- Modify `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`: Mark Slice 68 complete with evidence commands after verification.

## Tasks

### Task 1: Add Readiness Domain Tests

**Files:**
- Create: `apps/api/src/readiness/readiness-service.ts`
- Modify: `apps/api/src/__tests__/health-route.test.ts`

- [x] **Step 1: Write failing route tests**

Add tests that:

- `GET /ready` returns a safe readiness body with `service`, `environment`, `status`, and dependency checks.
- Lower-environment local config is allowed with non-blocking warnings.
- A blocked readiness probe produces HTTP `503`.
- Response does not include raw secrets or raw infrastructure URLs.

- [x] **Step 2: Run focused tests and confirm failure**

Run:

```bash
pnpm --filter @pine-connect/api test -- health-route
```

Expected: Fails because `/ready` is not registered and readiness types do not exist yet.

### Task 2: Implement Readiness Service And Route

**Files:**
- Create: `apps/api/src/readiness/readiness-service.ts`
- Modify: `apps/api/src/routes/health-route.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`

- [x] **Step 1: Implement readiness response builder**

Create:

- `ReadinessStatus = 'ready' | 'degraded' | 'blocked'`
- `ReadinessCheckStatus = 'pass' | 'warn' | 'blocked'`
- `ReadinessProbe` interface with `id`, `component`, and `check(config)` contract.
- Default config-only probes for config contract, database, Redis, Keycloak discovery mode, KMS, audit sink, alert sink, runtime safety, validation queue, and public metadata.

- [x] **Step 2: Register `/ready`**

Add `GET /ready` under the `Health` tag. Return:

- `200` for `ready` and `degraded`.
- `503` for `blocked`.

Do not perform live secret-bearing network calls in the request path.

- [x] **Step 3: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- health-route
```

Expected: Pass.

### Task 3: Publish Readiness In OpenAPI

**Files:**
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`

- [x] **Step 1: Add OpenAPI assertion**

Assert that `/ready` exists and is tagged `Health`.

- [x] **Step 2: Run OpenAPI-focused tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- openapi-generation
```

Expected: Pass.

### Task 4: Add Deployment Readiness Docs

**Files:**
- Create: `apps/docs/src/content/docs/admin/deployment-readiness.mdoc`
- Modify: `apps/docs/src/lib/docs-navigation.ts`

- [x] **Step 1: Add runbook page**

Cover:

- `/health` versus `/ready`
- Local, staging, and production promotion steps
- Container/runtime startup checklist
- Database migration readiness
- Redis readiness
- Keycloak discovery readiness
- KMS readiness
- Audit and alert sink readiness
- No-secrets evidence rules

- [x] **Step 2: Add docs navigation entry**

Add `Deployment readiness` under Admin docs.

- [x] **Step 3: Run docs checks**

Run:

```bash
pnpm --filter @pine-connect/docs check
```

Expected: Pass.

### Task 5: Add Phase 8 Readiness Smoke Evidence

**Files:**
- Create: `scripts/smoke/phase-8-readiness-report.mjs`
- Create: `scripts/smoke/phase-8-readiness-report.test.mjs`
- Modify: `package.json`
- Create/modify: `docs/templates/phase-8-readiness-evidence.md`

- [x] **Step 1: Write failing smoke tests**

Assert:

- Required source evidence groups exist.
- Required operator evidence groups are present and blocked/pending by default.
- Sensitive values and sensitive keys are rejected.
- `package.json` exposes `smoke:phase8:readiness`.

- [x] **Step 2: Run smoke tests and confirm failure**

Run:

```bash
node --test scripts/smoke/phase-8-readiness-report.test.mjs
```

Expected: Fails until the script and package command exist.

- [x] **Step 3: Implement smoke report**

Source checks must verify:

- `/ready` route and schema markers.
- Readiness service adapter/probe markers.
- API tests for readiness and no secret leakage.
- Deployment readiness docs and navigation.

Operator evidence groups remain pending/blocked by default:

- `container_startup_checklist`
- `database_migration_readiness`
- `redis_runtime_readiness`
- `keycloak_discovery_readiness`
- `kms_token_encryption_readiness`
- `audit_alert_sink_readiness`
- `deployment_promotion_readiness`

- [x] **Step 4: Run smoke tests and smoke report**

Run:

```bash
node --test scripts/smoke/phase-8-readiness-report.test.mjs
pnpm smoke:phase8:readiness
```

Expected: Tests pass; report writes sanitized evidence with source status `pass` and operator evidence blocked by default.

### Task 6: Regenerate OpenAPI Docs And Verify

**Files:**
- Modify generated OpenAPI/doc artifacts only if `docs:openapi` changes them.

- [x] **Step 1: Generate OpenAPI**

Run:

```bash
pnpm docs:openapi
```

Expected: Generated API docs include `/ready`.

- [x] **Step 2: Run final focused verification**

Run:

```bash
pnpm --filter @pine-connect/api test -- health-route openapi-generation
node --test scripts/smoke/phase-8-readiness-report.test.mjs
pnpm smoke:phase8:readiness
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: Pass.

### Task 7: Update Roadmap And Complete Reviews

**Files:**
- Modify: `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

- [x] **Step 1: Mark Slice 68 complete**

Record:

- Implemented `/ready`.
- Readiness adapter boundary.
- Deployment readiness docs.
- Readiness smoke evidence.
- Verification commands.

- [x] **Step 2: Complete compliance review**

Report:

- Spec compliance: passed.
- Code quality: passed.
- Audit eligibility: not applicable because readiness is read-only and does not mutate security-sensitive state.
- Observability eligibility: applicable because readiness affects operational routing.
- Observability compliance: passed through safe `/ready` summaries and deployment runbook guidance.
- Security review: passed because readiness/evidence avoids raw secrets and sensitive URLs.

- [x] **Step 3: Commit**

Run:

```bash
git add apps/api/src/readiness/readiness-service.ts apps/api/src/routes/health-route.ts apps/api/src/openapi/http-schemas.ts apps/api/src/__tests__/health-route.test.ts apps/api/src/__tests__/openapi-generation.test.ts apps/docs/src/content/docs/admin/deployment-readiness.mdoc apps/docs/src/lib/docs-navigation.ts scripts/smoke/phase-8-readiness-report.mjs scripts/smoke/phase-8-readiness-report.test.mjs docs/templates/phase-8-readiness-evidence.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/superpowers/plans/2026-05-20-slice-68-runtime-health-readiness-and-deployment-artifacts.md package.json
git commit -m "feat: add runtime readiness artifacts"
```

Expected: Focused Slice 68 commit.

## Self-Review

- Spec coverage: `/ready`, adapter boundaries, deployment docs, startup checklist, and sanitized evidence are covered.
- Placeholder scan: no TBD/TODO placeholders.
- Type consistency: readiness status, check status, and probe names are defined before route/test usage.
