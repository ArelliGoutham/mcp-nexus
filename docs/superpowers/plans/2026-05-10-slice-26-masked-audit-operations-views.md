# Slice 26 Masked Audit And Operations Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Give Pine Connect admins safe visibility into masked audit events and operational provider health without exposing secrets or raw provider data.

**Architecture:** Add a masked audit read model in `packages/audit` and a Kysely-backed read adapter in `packages/db`. Expose read-only admin endpoints through the existing admin route/RBAC boundary and render audit/operations sections inside the existing admin portal shell. Keep all masking logic server-side and repeat safe-response validation in the web client.

**Tech Stack:** TypeScript, Zod, Fastify, Kysely/Postgres, Next.js React components, Vitest, Docusaurus/OpenAPI generation.

---

## Product Boundary

Source requirements:

- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/engineering/agent-development-process.md`

Slice 26 deliverables:

- Masked audit read API.
- Audit viewer UI.
- Provider health summary.
- Safe operational error display.
- Tests proving sensitive fields are masked.

Out of scope:

- Immutable audit storage and external alerting.
- Live provider health probing with credentials.
- Provider response body capture.
- User-facing customer activity audit reads.

## File Responsibility Map

- `packages/audit/src/audit-read-schemas.ts`: Zod schemas and DTOs for masked audit event reads, filters, metadata masking, and operations health summaries.
- `packages/audit/src/__tests__/audit-read-schemas.test.ts`: Unit tests for masking and filter validation.
- `packages/audit/src/index.ts`: Re-export read schemas.
- `packages/db/src/audit/kysely-audit-event-reader.ts`: Kysely-backed audit reader and safe operations summary adapter.
- `packages/db/src/__tests__/audit-event-reader.test.ts`: DB tests for filtering, ordering, limit, and persisted metadata masking.
- `packages/db/src/index.ts`: Re-export the reader.
- `apps/api/src/runtime/api-service-factory.ts`: Add `auditEventReader` to service bundle and production factory.
- `apps/api/src/app.ts`: Normalize/inject `auditEventReader`.
- `apps/api/src/routes/admin-route.ts`: Add `GET /admin/audit-events` and `GET /admin/operations/summary`.
- `apps/api/src/__tests__/admin-route.test.ts`: API RBAC, masking, safe error, and role coverage.
- `apps/web/src/lib/admin-api-client.ts`: Typed client helpers and response guards for audit/operations.
- `apps/web/src/components/admin/admin-registry-overview.tsx`: Load and render audit/operations data.
- `apps/web/src/components/admin/admin-shell.tsx`: Mark Audit/Operations as visible sections in the existing shell.
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`: UI tests for security visibility, masking, and safe error display.
- `apps/docs/docs/operations/admin-dashboard.md`: Document Slice 26 operational behavior.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`: Track Slice 26 plan/completion.
- Generated OpenAPI files under `apps/docs/docs/api-reference/generated/**` and `apps/docs/static/openapi.json`.

## Task 1: Audit Read Schemas And Masking

**Files:**

- Create: `packages/audit/src/audit-read-schemas.ts`
- Modify: `packages/audit/src/index.ts`
- Test: `packages/audit/src/__tests__/audit-read-schemas.test.ts`

- [x] **Step 1: Write failing schema tests**

Add tests that prove:

- A metadata object containing nested unsafe keys and token-like strings is converted to safe redaction markers.
- Audit filters allow only known environments/decisions and bounded limits.
- Returned actor identifiers are masked and do not expose raw UUIDs.

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-read-schemas.test.ts
```

Expected: fail because `audit-read-schemas.ts` does not exist.

- [x] **Step 2: Implement masked read schemas**

Create:

- `auditEventReadFilterSchema`
- `maskedAuditEventSchema`
- `operationsProviderHealthSchema`
- `operationsSummarySchema`
- `maskAuditMetadata(value: unknown)`
- `maskAuditActorId(actorUserId: string | null)`

Rules:

- Unsafe key patterns: token, secret, password, cookie, authorization, auth code, code, api key, jwt, bearer, client assertion, credential, state.
- Token-like string values are replaced with `"[redacted]"`.
- Raw actor UUIDs are replaced with `user_` plus a short deterministic prefix.
- Unknown metadata is rendered as `{}` instead of passed through.
- Limits default to 50 and cap at 100.

- [x] **Step 3: Verify package tests**

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-read-schemas.test.ts
pnpm --filter @pine-connect/audit test
```

Expected: pass.

- [x] **Step 4: Commit Task 1**

```bash
git add packages/audit/src/audit-read-schemas.ts packages/audit/src/index.ts packages/audit/src/__tests__/audit-read-schemas.test.ts
git commit -m "feat: add masked audit read schemas"
```

Task 1 notes: Read-side metadata masking recursively redacts unsafe keys and token-like values, renames unsafe keys to safe redaction keys, masks raw actor UUIDs with deterministic `user_` identifiers, defaults limits to 50, and caps limits at 100.

## Task 2: Kysely Audit Reader And Operations Summary

**Files:**

- Create: `packages/db/src/audit/kysely-audit-event-reader.ts`
- Modify: `packages/db/src/index.ts`
- Test: `packages/db/src/__tests__/audit-event-reader.test.ts`

- [x] **Step 1: Write failing DB reader tests**

Cover:

- `listAuditEvents` returns newest first, respects limit, and filters by event type, target type, environment, decision, actor, and created-after/before.
- Persisted metadata containing unsafe values is masked in read results.
- `getOperationsSummary` returns provider/server/endpoint/tool totals and last audit error/deny signal without raw metadata.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- audit-event-reader.test.ts
```

Expected: fail because the reader is missing.

- [x] **Step 2: Implement reader**

Create a class:

```ts
export class KyselyAuditEventReader {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  listAuditEvents(input: unknown): Promise<MaskedAuditEventList>
  getOperationsSummary(environment: string): Promise<OperationsSummary>
}
```

Implementation requirements:

- Parse filters with `auditEventReadFilterSchema`.
- Select only audit table columns required for safe response DTOs.
- Never return raw `metadata` directly; always call `maskAuditMetadata`.
- Join no auth/vault/session/token tables.
- Operations summary may derive provider health from registry status and recent audit decisions only; no downstream provider call is performed in Slice 26.

- [x] **Step 3: Verify DB tests**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- audit-event-reader.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- audit-event-writer.test.ts registry-repository.test.ts
```

Expected: pass.

- [x] **Step 4: Commit Task 2**

```bash
git add packages/db/src/audit/kysely-audit-event-reader.ts packages/db/src/index.ts packages/db/src/__tests__/audit-event-reader.test.ts
git commit -m "feat: add audit reader persistence adapter"
```

Task 2 notes: Added a Kysely-backed masked audit reader with filter parsing, newest-first ordering, bounded limits, actor masking, persisted metadata masking, and registry-derived operations summaries. Operations health uses provider registry status plus recent provider-targeted audit deny/error signals only, and tests assert no raw metadata, endpoint URLs, auth config refs, or provider response bodies are returned.

## Task 3: Admin Audit And Operations API

**Files:**

- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Test: `apps/api/src/__tests__/admin-route.test.ts`

- [x] **Step 1: Write failing API tests**

Add tests proving:

- `pine_admin` and `pine_security_admin` can read `/admin/audit-events`.
- `pine_readonly_admin` receives 403 on `/admin/audit-events`.
- `/admin/audit-events` response does not contain token/secret/cookie/code/state/raw endpoint URL/provider response body text.
- `/admin/operations/summary` is available to all admin roles and displays safe health/error summaries.
- Invalid filters return the existing safe validation response shape.

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test -- admin-route.test.ts
```

Expected: fail because routes and service bundle field are missing.

- [x] **Step 2: Add service bundle field**

Add `auditEventReader` to `ApiServiceBundle`, legacy normalization, runtime factory, and service validation. Production wiring uses:

```ts
const auditEventReader = new KyselyAuditEventReader(db);
```

Legacy test overrides should receive an unsupported reader unless supplied.

- [x] **Step 3: Add admin route handlers**

Add:

- `GET /admin/audit-events`
- `GET /admin/operations/summary`

Policies:

- Audit events require `canViewSecurity`.
- Operations summary requires regular admin read access.
- Route handlers parse only query params, call reader methods, and return safe DTOs.
- On filter parse failure, return safe 400 without echoing raw query values.
- Operational failures log safe request ID/reason and return safe 503.

- [x] **Step 4: Verify API tests**

Run:

```bash
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test -- admin-route.test.ts
```

Expected: pass.

- [x] **Step 5: Commit Task 3**

```bash
git add apps/api/src/runtime/api-service-factory.ts apps/api/src/app.ts apps/api/src/routes/admin-route.ts apps/api/src/__tests__/admin-route.test.ts
git commit -m "feat: expose masked admin audit and operations APIs"
```

Task 3 notes: Added `auditEventReader` service wiring with production `KyselyAuditEventReader` and legacy unsupported fallback, exposed masked `GET /admin/audit-events` for `pine_admin` and `pine_security_admin`, and exposed `GET /admin/operations/summary` for all admin roles. Route validation/logging uses safe request-id/reason-only diagnostics and tests cover RBAC, safe audit/operations responses, and invalid filter responses. Scoped admin route tests and API typecheck pass; the broader package test command still reports the generated OpenAPI artifact as stale for the new paths, and API lint reports pre-existing admin test lint violations outside this task's implementation changes.

## Task 4: Admin UI Audit And Operations Views

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Test: `apps/web/src/components/admin/admin-registry-overview.test.tsx`

- [x] **Step 1: Write failing web tests**

Cover:

- Security admins see a masked audit log section and operations summary.
- Read-only admins see operations summary but not audit event rows.
- Unsafe response fields are rejected or omitted by client validators.
- Safe operational errors are displayed without raw provider details.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected: fail because client helpers and UI sections are missing.

- [x] **Step 2: Add client helpers**

Add:

- `listAdminAuditEvents(filters?: AdminAuditEventFilters)`
- `getAdminOperationsSummary()`
- DTO interfaces and response validators.

The validators must reject unsafe keys recursively and reject unsafe token-like values in metadata/error fields.

- [x] **Step 3: Render sections in admin overview**

Add compact sections under the existing registry overview:

- Operations summary cards: environment, provider health counts, active/degraded/unavailable totals, recent denied/error audit signal.
- Audit log table/list: event type, decision, actor alias, target type/id, reason, environment, created time, and masked metadata chips.
- A safe empty/error state for audit unavailable or no permission.

Do not add hard-coded provider examples. Use API data only.

- [x] **Step 4: Verify web tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
pnpm --filter @pine-connect/web test
```

Expected: pass.

- [x] **Step 5: Commit Task 4**

```bash
git add apps/web/src/lib/admin-api-client.ts apps/web/src/components/admin/admin-shell.tsx apps/web/src/components/admin/admin-registry-overview.tsx apps/web/src/components/admin/admin-registry-overview.test.tsx
git commit -m "feat: render admin audit and operations views"
```

Task 4 notes: Added defensive web DTOs and fetch helpers for operations summary and masked audit event reads, including recursive unsafe key/value rejection for audit metadata. The admin dashboard now renders operations health from API data, gates masked audit events on `canViewSecurity`, shows an explicit no-access state for read-only admins, and keeps operations/audit load failures scoped to safe section-level messages. The admin shell exposes Operations alongside Audit.

## Task 5: Docs, OpenAPI, Tracker, And Compliance

**Files:**

- Modify: `apps/docs/docs/operations/admin-dashboard.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated: `apps/docs/static/openapi.json`
- Generated: `apps/docs/docs/api-reference/generated/**`

- [x] **Step 1: Update docs**

Document:

- Audit viewer roles.
- Audit filters.
- Masked metadata boundary.
- Operations summary meaning.
- Known limitation that provider health is derived from registry/audit signals until active provider probes are designed.

- [x] **Step 2: Generate OpenAPI docs**

Run the repo’s existing OpenAPI generation workflow:

```bash
pnpm --filter @pine-connect/api openapi:generate
pnpm --filter @pine-connect/docs openapi:generate
```

If the exact script names differ, inspect `package.json` and use the existing script used by Slice 25.

- [x] **Step 3: Run final verification**

Run:

```bash
pnpm --filter @pine-connect/audit test
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- audit-event-reader.test.ts audit-event-writer.test.ts registry-repository.test.ts
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/api test -- admin-route.test.ts
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
set -a; source /Users/arelligoutham/Desktop/pine-connect/.env; set +a; pnpm --filter @pine-connect/docs build
pnpm typecheck
git diff --check
```

- [x] **Step 4: Compliance review**

Record in this plan:

- Spec compliance: every Slice 26 deliverable is mapped to tests.
- Audit compliance: no new mutation audit events are needed; audit read views mask persisted data.
- Observability compliance: new route failures log safe reasons/request IDs only.
- Code quality review: no business logic in React components or route handlers beyond composition/parsing.

Task 5 compliance notes:

- Spec compliance: Slice 26 deliverables are mapped to focused tests from Tasks 1-4: audit schema masking/filter tests, DB audit reader and operations summary tests, admin route RBAC/safe response tests, and admin UI audit/operations visibility and safe error tests. Task 5 adds documentation, tracker state, generated OpenAPI artifacts, and final build/diff verification.
- Audit eligibility: applicable because the slice exposes masked access to audit/security-sensitive operational views.
- Audit compliance: passed. No new mutation audit events are needed for documentation/OpenAPI generation, and the implemented audit read views mask persisted metadata and actor identifiers before dashboard exposure.
- Observability eligibility: applicable because the slice includes admin read routes and safe operational error states.
- Observability compliance: passed. Route failures log safe request IDs/reasons only; docs now document safe unavailable and validation states without raw query values or provider payloads.
- Code quality review: passed. Task 5 changed docs, tracker, plan, and generated OpenAPI artifacts only. Prior implementation keeps read parsing/composition at route boundaries, read/masking logic in audit/DB adapters, and response validation in web client helpers instead of embedding business logic in React components.

- [x] **Step 5: Commit Task 5**

```bash
git add apps/docs docs/product apps/api/src/openapi apps/docs/static/openapi.json
git commit -m "docs: document admin audit and operations views"
```

## Final Review And Merge

- [x] Dispatch spec compliance reviewer for the full slice.
- [x] Dispatch code-quality reviewer for the full slice.
- [x] Fix any blocking findings with TDD.

Review remediation notes:

- Audit target IDs, provider IDs, UUID-like metadata, URL-like values, and ID-like metadata keys are now redacted or converted to stable aliases before leaving the audit read boundary.
- Audit event IDs are now converted to stable aliases before read-side exposure.
- Operations summary reasons are sanitized before API/UI exposure, and provider health signals now include provider, MCP server, and MCP tool audit targets.
- Endpoint coverage counts only active endpoints under active MCP servers so disabled or draft endpoints do not create false healthy signals.
- Invalid audit date filters now require strict UTC ISO date-times and fail with a safe 400 response instead of reaching persistence with invalid dates.
- The new admin audit and operations endpoints now emit concrete OpenAPI response schemas and audit query parameter documentation, with generated docs verifying the route/schema mapping.
- The admin web client now rejects unsafe audit reasons defensively instead of rendering any URL-like, token-like, or UUID-like reason returned by a regressed API.

- [x] Re-run final verification.
- [ ] Merge `slice-26-audit-operations-views` into `main` with a no-ff merge commit.
- [ ] Remove `.worktrees/slice-26-audit-operations-views`.
- [ ] Delete the feature branch.
- [ ] Start Slice 27 only after `main` is clean.
