# Slice 51 Commercial Readiness And Usage Reporting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Inline execution is not allowed for Phase 5 unless the user explicitly overrides it for this slice. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add commercial profile metadata and safe aggregate usage report artifacts without storing payment credentials or executing payments.

**Architecture:** Commercial state is implemented as a domain schema plus Kysely repository, API service, admin routes, and admin UI. Usage reports are generated from existing safe provider analytics aggregates, not raw audit events in route handlers. Commercial operator RBAC, audit metadata validation, and masking checks are enforced server-side.

**Tech Stack:** TypeScript, Zod, Kysely/PostgreSQL, Fastify, Next.js, Vitest, Docusaurus OpenAPI generation, Pine Connect audit and provider analytics packages.

---

## Required Per-Task Gate

Every task must finish with these checks before the next task starts:

- [ ] **Independent review:** Use a fresh reviewer agent before starting the next task.
- [x] **Spec check:** Confirm output matches the Slice 51 design, Phase 5 roadmap, and product docs.
- [ ] **Code-quality review:** Check route/service/domain/repository boundaries, TSDoc, and no unrelated refactors.
- [ ] **Audit review:** Confirm audit eligibility and safe metadata.
- [ ] **Observability review:** Confirm request IDs, safe errors, bounded queries, and no secret-bearing logs.
- [ ] **Security/masking review:** Confirm no payment credentials, tokens, auth codes, cookies, endpoint URLs, raw billing payloads, raw audit metadata, raw user IDs, or provider responses leak.
- [ ] **Focused verification:** Run the exact focused commands listed for the task.

## Task 1: Commercial Domain, RBAC, And Audit Schemas

**Files:**

- Modify: `packages/auth/src/auth-schemas.ts`
- Modify: `packages/auth/src/__tests__/auth-schemas.test.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Create: `packages/registry/src/commercial-readiness.ts`
- Create: `packages/registry/src/__tests__/commercial-readiness.test.ts`
- Modify: `packages/registry/src/index.ts`
- Modify: `apps/api/src/admin/admin-rbac.ts`
- Modify: `apps/api/src/__tests__/admin-rbac.test.ts`
- Modify: `infra/keycloak/pine-connect-realm.json`

- [x] **Step 1: Write failing role and commercial schema tests**

Add tests proving:

- `pine_commercial_operator` is accepted as a Pine role.
- admin access resolves `canReadCommercial` and `canMutateCommercial`.
- commercial plan/status/report schemas accept only code-owned values.
- billing account/contact refs reject tokens, URLs, emails, phone numbers, card-like values, and secret-looking material.

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/registry test -- commercial-readiness.test.ts
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts
```

Expected: fail because the role, schema, and RBAC flags do not exist.

- [x] **Step 2: Implement role, commercial schemas, exports, and RBAC flags**

Implement `pine_commercial_operator`, commercial plan/status/report schemas, safe billing reference validation, and `AdminAccess` flags:

- `canReadCommercial`
- `canMutateCommercial`
- `canGenerateCommercialReports`

`pine_commercial_operator` can read/mutate/generate. `pine_admin` and `pine_readonly_admin` can read. Other roles cannot access commercial APIs.

- [x] **Step 3: Write failing audit schema tests**

Add tests for:

- `commercial.provider_profile_access_denied`
- `commercial.provider_profile_updated`
- `commercial.usage_report_generated`
- `commercial.usage_report_exported`

Tests must reject payment credentials, tokens, raw report artifacts, endpoint URLs, raw billing payloads, and raw user IDs in metadata.

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
```

Expected: fail because commercial audit schemas do not exist.

- [x] **Step 4: Implement commercial audit metadata schema**

Add strict audit validation for commercial events with safe reason codes and no additional sensitive fields.

- [x] **Step 5: Verify Task 1**

Run:

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/registry test -- commercial-readiness.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
pnpm --filter @pine-connect/api test -- admin-rbac.test.ts
```

Expected: pass.

- [x] **Step 6: Task review gate**

Complete the required per-task gate above.

Task 1 review completed. Initial review found billing reference masking missed
underscore-delimited sensitive terms. Fixed with explicit tests for secret, API
key, auth code, OAuth state, and cookie refs; re-review approved.

## Task 2: Commercial Persistence

**Files:**

- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/migrations/0022_create_commercial_readiness.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/index.ts`
- Create: `packages/db/src/commercial/kysely-commercial-readiness-repository.ts`
- Create: `packages/db/src/__tests__/commercial-readiness-repository.test.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`

- [x] **Step 1: Write failing DB tests**

Cover:

- migration provider includes `0022_create_commercial_readiness`
- profile upsert/read/list
- report create/read/list
- unsafe billing refs are rejected before persistence
- report artifact safety flags are required

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- commercial-readiness-repository.test.ts migration-provider.test.ts
```

Expected: fail because migration and repository do not exist.

- [x] **Step 2: Add migration and database table types**

Create:

- `provider_commercial_profiles`
- `commercial_usage_reports`

Add indexes and checks for environment, plan, status, report kind, report format, and safe non-empty period bounds.

- [x] **Step 3: Implement repository**

Implement Kysely repository methods:

- `listProfiles(filters)`
- `getProfile(providerId, environment)`
- `upsertProfile(input)`
- `createUsageReport(input)`
- `getUsageReport(reportId)`
- `listUsageReports(filters)`

Repository input must use domain schemas from `@pine-connect/registry`.

- [x] **Step 4: Verify Task 2**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- commercial-readiness-repository.test.ts migration-provider.test.ts
```

Expected: pass.

- [x] **Step 5: Task review gate**

Complete the required per-task gate above.

Task 2 review completed. Initial review found unbounded profile/report list
queries and denylist-only report artifact validation. Fixed list scope/limits,
moved strict aggregate-only artifact validation into the registry domain schema,
and added tests for unsafe artifact flags, raw user fields, endpoint URLs, card-like
values, and unsafe display names. Re-review approved.

## Task 3: Commercial API Service And Routes

**Files:**

- Create: `apps/api/src/admin/admin-commercial-service.ts`
- Create: `apps/api/src/__tests__/admin-commercial-route.test.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`

- [x] **Step 1: Write failing API tests**

Cover:

- unauthenticated requests return 401
- unauthorized users return 403 and safe audit event where applicable
- `pine_commercial_operator` can upsert profile
- `pine_admin` can read but cannot mutate profile
- report generation uses safe aggregate provider analytics
- report read never exposes raw user IDs or payment credentials
- invalid periods and unsafe billing refs return safe validation errors

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-commercial-route.test.ts
```

Expected: fail because routes/services do not exist.

- [x] **Step 2: Implement service**

Add `AdminCommercialService` with:

- server-side RBAC checks
- profile upsert/read/list
- report generation from `KyselyProviderAnalyticsRepository`
- safe audit writes for profile mutation, report generation, report export, and denied access
- safe unavailable behavior when repositories fail

- [x] **Step 3: Register routes and OpenAPI schemas**

Add `/admin/commercial` routes and schemas. Add repository to `ApiServiceBundle`.

- [x] **Step 4: Verify Task 3**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-commercial-route.test.ts admin-rbac.test.ts
```

Expected: pass.

Verified with:

- `pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-commercial-route.test.ts`
- `pnpm --filter @pine-connect/api test -- admin-commercial-route.test.ts admin-rbac.test.ts`
- `pnpm --filter @pine-connect/api typecheck`
- `pnpm --filter @pine-connect/api openapi:generate`
- `git diff --check`

- [x] **Step 5: Task review gate**

Complete the required per-task gate above.

Review completed. Fixes verified for environment-scoped report reads, auth-before-validation,
retention/future report bounds, safe commercial logging, configured-environment denied audit
events, and masked admin-session denial logs. Re-review approved.

## Task 4: Admin Client And UI

**Files:**

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/lib/admin-api-client.test.ts`
- Modify: `apps/web/src/components/admin/admin-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Create: `apps/web/src/app/admin/commercial/page.tsx`
- Modify: `apps/web/src/app/admin/admin-routes.test.tsx`

- [x] **Step 1: Write failing UI/client tests**

Cover:

- admin client masks unsafe commercial responses
- admin shell includes `Commercial`
- commercial page loads profiles and reports
- read-only admins can view safe state
- non-commercial operators cannot mutate
- generated report preview renders only safety flags and aggregates

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-shell.test.tsx admin-registry-overview.test.tsx admin-routes.test.tsx
```

Expected: fail because client methods and commercial UI do not exist.

- [x] **Step 2: Implement admin client methods**

Add typed client methods for profile list/read/upsert and report generate/read.

- [x] **Step 3: Implement admin commercial page**

Add `activeSection="commercial"` route and render profile/report controls inside the existing admin workspace.

- [x] **Step 4: Verify Task 4**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-shell.test.tsx admin-registry-overview.test.tsx admin-routes.test.tsx
```

Expected: pass.

- [x] **Step 5: Task review gate**

Complete the required per-task gate above.

Verified with:

- `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-shell.test.tsx admin-registry-overview.test.tsx admin-routes.test.tsx`
- `pnpm --filter @pine-connect/web typecheck`
- `pnpm --filter @pine-connect/web lint`
- `git diff --check`

Review completed. Initial review found unsafe commercial profile values could
pass client validation and loaded profile saves could no-op or clear notes.
Fixed with client-side safe billing/note validation, card-like sequence tests,
and form fallback submission from loaded state. Re-review found a card sequence
bypass with extra digits; fixed and reverified.

## Task 5: OpenAPI And Operations Documentation

**Files:**

- Generated: `apps/docs/docs/api-reference/generated/*commercial*.mdx`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`
- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/operations/commercial-readiness.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Generate OpenAPI docs**

Run:

```bash
pnpm docs:openapi
```

Expected: generated commercial route docs appear.

- [x] **Step 2: Add operations guide**

Document:

- commercial profile metadata
- safe billing references
- usage report generation
- out-of-scope payment processing
- masking and evidence expectations

- [x] **Step 3: Update roadmap and tracker**

Mark Slice 50 merged and Slice 51 completed when implementation is verified. Keep Slice 52 as remaining Phase 5 release gate.

- [x] **Step 4: Verify docs**

Run:

```bash
pnpm --filter @pine-connect/docs build
rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload" apps/docs/docs/operations/commercial-readiness.md docs/superpowers/specs/2026-05-17-slice-51-commercial-readiness-usage-reporting-design.md
```

Expected: docs build passes; sensitive scan returns only boundary/prohibition language.

- [x] **Step 5: Task review gate**

Complete the required per-task gate above.

Verified with:

- `pnpm docs:openapi`
- `pnpm --filter @pine-connect/docs build`
- `rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload" apps/docs/docs/operations/commercial-readiness.md docs/superpowers/specs/2026-05-17-slice-51-commercial-readiness-usage-reporting-design.md`

Task 5 review gate completed inline: generated commercial OpenAPI pages are
present, operations docs describe profile metadata/report safety without
implementation secrets, roadmap/tracker now reflect Slice 51 final-verification
state, docs build passed, and sensitive scan matches only boundary/prohibition
language.

## Task 6: Final Verification And Merge Readiness

- [x] **Step 1: Run full focused suite**

```bash
pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts
pnpm --filter @pine-connect/registry test -- commercial-readiness.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- commercial-readiness-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/api test -- admin-commercial-route.test.ts admin-rbac.test.ts api-service-factory.test.ts
pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-shell.test.tsx admin-registry-overview.test.tsx admin-routes.test.tsx
pnpm --filter @pine-connect/docs build
```

- [x] **Step 2: Run broad suite**

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
```

- [x] **Step 3: Final review**

Use a fresh reviewer to check full Slice 51 spec compliance, code quality, audit, observability, security/masking, and production-grade configuration.

- [x] **Step 4: Commit and merge locally**

Commit message:

```bash
feat: add commercial readiness usage reports
```

Merge the worktree branch into local `main` only after final verification passes.

Merged locally to `main` after commit `73e7e26`.

Focused verification completed with:

- `pnpm --filter @pine-connect/registry test -- commercial-readiness.test.ts`
  passed with 6 files and 89 tests.
- `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts`
  passed with 5 files and 285 tests.
- `pnpm --filter @pine-connect/auth test -- auth-schemas.test.ts`
  passed with 9 files and 134 tests.
- `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- commercial-readiness-repository.test.ts migration-provider.test.ts`
  passed with 28 files and 183 tests.
- `pnpm --filter @pine-connect/api test -- admin-commercial-route.test.ts`
  passed with 50 files and 785 tests.
- `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-shell.test.tsx admin-registry-overview.test.tsx admin-routes.test.tsx`
  passed with 26 files and 267 tests.
- `pnpm docs:openapi` completed and regenerated commercial API reference pages.
- `pnpm --filter @pine-connect/docs build` completed successfully; existing Docusaurus export/CSS warnings remain unrelated to Slice 51.

Broad verification completed with:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `git diff --check`
- `rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload|userId|actorUserId|customerId" apps/docs/docs/operations/commercial-readiness.md docs/superpowers/specs/2026-05-17-slice-51-commercial-readiness-usage-reporting-design.md docs/superpowers/plans/2026-05-17-slice-51-commercial-readiness-usage-reporting.md`

The sensitive scan matched only boundary/prohibition language and command text, not secret values.

Final review found and fixed five hardening gaps:

- `safeNotes` now rejects raw user identifiers, UUID-like identifiers, and card-like digit sequences through the shared commercial schema.
- Commercial profile and usage-report writes now emit required audit events before persistence.
- Usage-report generation now regenerates the same provider/environment/period/report-kind artifact instead of failing on duplicate scope.
- Fresh and already-migrated databases now enforce hardened billing reference and safe-note constraints through migration `0023_harden_commercial_readiness_constraints`.
- Commercial profile list access denials are audited for authenticated admins without commercial read capability.
