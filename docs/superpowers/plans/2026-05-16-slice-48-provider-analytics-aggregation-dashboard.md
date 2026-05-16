# Slice 48 Provider Analytics Aggregation And Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Inline execution is not allowed for Phase 5 unless the user explicitly overrides it for this slice. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build safe provider-owned aggregate analytics APIs and a developer dashboard without exposing user-sensitive or raw runtime data.

**Architecture:** Add a bounded analytics projection port over existing audit/runtime and validation data, expose it through developer-scoped services/routes, and render it in the existing developer portal. The implementation must keep aggregation replaceable so a future async rollup/timeseries store can be introduced without changing the API contract.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, OpenAPI generation, Docusaurus, existing Pine Connect audit/logging/masking patterns.

---

## Required References

- `docs/engineering/agent-development-process.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`
- `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- `docs/superpowers/specs/2026-05-16-slice-48-provider-analytics-aggregation-dashboard-design.md`

## Worktree

- Branch: `codex/slice-48-provider-analytics-dashboard`
- Worktree: `.worktrees/slice-48-provider-analytics-dashboard`

## Cross-Task Review Gate

After each implementation task:

- [ ] **Independent review:** Use a fresh reviewer agent or clearly separate review pass before starting the next task. Do not let the implementer self-review replace independent review.
- [ ] **Spec check:** Confirm the task output matches the Slice 48 design and Phase 5 roadmap.
- [ ] **Code-quality review:** Check boundaries, file size, exports, TSDoc, no route-owned business logic, no duplicated schemas where shared schemas are appropriate.
- [ ] **Audit review:** Confirm whether the task is audit-eligible and whether audit behavior is implemented or explicitly not applicable.
- [ ] **Observability review:** Confirm safe request/repository diagnostics, no raw query data, no secrets.
- [ ] **Security/masking review:** Confirm no raw user IDs, request IDs, endpoint URLs, tokens, prompts, tool arguments, provider responses, raw audit metadata, or validation bodies can leak.
- [ ] **Focused verification:** Run the exact focused test/lint command for that task before marking it complete.

## File Ownership Map

### Shared Audit And Analytics Types

- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/audit-read-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Modify: `packages/audit/src/__tests__/audit-read-schemas.test.ts`

### Configuration

- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`

### Database Projection

- Create: `packages/db/src/developer/kysely-provider-analytics-repository.ts`
- Modify: `packages/db/src/developer/index.ts`
- Modify: `packages/db/src/index.ts`
- Create: `packages/db/src/__tests__/provider-analytics-repository.test.ts`
- Create: `packages/db/src/migrations/0019_add_provider_analytics_indexes.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`

### API Service And Route

- Create: `apps/api/src/developer/provider-analytics-service.ts`
- Modify: `apps/api/src/developer/developer-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/developer-provider-analytics-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `apps/api/src/__tests__/api-test-config.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`

### Web Developer Dashboard

- Modify: `apps/web/src/lib/developer-api-client.ts`
- Modify: `apps/web/src/lib/developer-api-client.test.ts`
- Modify: `apps/web/src/components/developer/developer-shell.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.tsx`
- Create: `apps/web/src/app/developer/analytics/page.tsx`
- Modify: `apps/web/src/app/developer/developer-routes.test.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.test.tsx`

### Docs And Roadmap

- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/developer-guide/provider-onboarding/provider-analytics.md`
- Modify: `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated by command: `apps/docs/docs/api-reference/generated/*provider*analytics*`

## Task 0: Reconcile Slice 47 Roadmap Status

**Files:**
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`

- [x] **Step 1: Update Slice 47 status**

Mark Slice 47 completed locally with the merged commit reference and check the Slice 47 deliverables/verification boxes. Keep the residual boundary pointing to Slice 48.

- [x] **Step 2: Verify roadmap text**

Run:

```bash
rg -n "Slice 47|Slice 48|Provider Analytics" docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md
```

Expected: Slice 47 is completed locally; Slice 48 remains the next active item.

- [x] **Step 3: Review gate**

Complete the cross-task review gate with an independent reviewer. Audit/observability eligibility is not applicable because this task only reconciles roadmap status.

## Task 1: Provider Analytics Configuration

**Files:**
- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`

- [x] **Step 1: Write failing config tests**

Cover:

- default `providerAnalytics.retentionDays` is `30`;
- default `providerAnalytics.defaultBucket` is `day`;
- default `providerAnalytics.maxBuckets` is `90`;
- default `providerAnalytics.exportEnabled` is `true`;
- default `providerAnalytics.smallCountThreshold` is `3`;
- invalid retention, bucket, max bucket, export flag, and suppression threshold values are rejected;
- valid env overrides parse into structured config.

Run:

```bash
pnpm --filter @pine-connect/config test -- config-schema.test.ts
```

Expected: fail because provider analytics config does not exist.

- [x] **Step 2: Implement config schema**

Add `providerAnalytics` to the parsed config with:

- `retentionDays`
- `defaultBucket`
- `maxBuckets`
- `exportEnabled`
- `smallCountThreshold`

Use env vars:

- `PROVIDER_ANALYTICS_RETENTION_DAYS`
- `PROVIDER_ANALYTICS_DEFAULT_BUCKET`
- `PROVIDER_ANALYTICS_MAX_BUCKETS`
- `PROVIDER_ANALYTICS_EXPORT_ENABLED`
- `PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD`

- [x] **Step 3: Update `.env.example`**

Add provider analytics env vars near other Phase 5/operations settings with safe defaults and no real secrets.

- [x] **Step 4: Verify config package**

Run:

```bash
pnpm --filter @pine-connect/config test -- config-schema.test.ts
pnpm --filter @pine-connect/config lint
pnpm --filter @pine-connect/config typecheck
```

Expected: pass.

- [x] **Step 5: Review gate**

Audit eligibility: not applicable. Observability/security applicable because env-driven config prevents hardcoding and controls export/suppression behavior.

## Task 2: Analytics DTOs And Audit Event Safety

**Files:**
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/audit-read-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`
- Modify: `packages/audit/src/__tests__/audit-read-schemas.test.ts`

- [x] **Step 1: Write failing audit schema tests**

Add tests that:

- accept `developer.provider_analytics_accessed` with strict safe metadata;
- accept `developer.provider_analytics_exported` with strict safe metadata;
- reject analytics audit metadata containing user IDs, endpoint URLs, token-looking values, raw query text, request IDs, or raw payload keys;
- validate a provider analytics DTO with masked provider ID and safe aggregate fields only.
- validate privacy suppression metadata and suppressed top-level totals, latency bands, validation health, bucket rows, and category rows;
- validate the suppression boundary cases: positive counts below `smallCountThreshold` become `0` with `suppressed: true`, exact `0` counts remain unsuppressed, and counts equal to `smallCountThreshold` remain exact with `suppressed: false`;
- validate response provider IDs match `provider_[a-f0-9]{12}` rather than raw UUIDs.

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts audit-read-schemas.test.ts
```

Expected: fail because event types and DTO schemas do not exist.

- [x] **Step 2: Add schemas and exported types**

Implement:

- `providerAnalyticsAuditEventTypes`
- strict `providerAnalyticsAuditMetadataSchema`
- event types in `auditEventTypes`
- `providerAnalyticsWindowSchema`
- `providerAnalyticsTotalsSchema`
- `providerAnalyticsLatencyBandsSchema`
- `providerAnalyticsDenialReasonSchema`
- `providerAnalyticsBucketSchema`
- `providerAnalyticsValidationHealthSchema`
- `providerAnalyticsPrivacySchema`
- `providerAnalyticsSummarySchema`
- `providerAnalyticsReportSchema`
- exported DTO types.

The schemas must transform provider IDs through the existing provider ID masking helper and must not include raw user ID fields.

- [x] **Step 3: Verify audit package**

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts audit-read-schemas.test.ts
pnpm --filter @pine-connect/audit lint
pnpm --filter @pine-connect/audit typecheck
```

Expected: pass.

- [x] **Step 4: Review gate**

Audit eligibility: applicable. Confirm event metadata is strict and sensitive material is rejected.

## Task 3: Provider Analytics Repository And Bounded Projection

**Files:**
- Create: `packages/db/src/developer/kysely-provider-analytics-repository.ts`
- Modify: `packages/db/src/developer/index.ts`
- Modify: `packages/db/src/index.ts`
- Create: `packages/db/src/__tests__/provider-analytics-repository.test.ts`
- Create: `packages/db/src/migrations/0019_add_provider_analytics_indexes.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`

- [x] **Step 1: Write failing repository tests**

Cover:

- aggregates only events for the requested provider and environment;
- excludes events outside the bounded time window;
- excludes events whose provider cannot be safely resolved;
- buckets by day and by hour;
- maps denial reasons into safe categories;
- buckets latency bands without returning per-call rows;
- suppresses small top-level totals, latency band counts, validation health counts, bucket counts, and category counts according to `smallCountThreshold`;
- proves the suppression boundary cases: positive counts below `smallCountThreshold` become `0` with `suppressed: true`, exact `0` counts remain unsuppressed, and counts equal to `smallCountThreshold` remain exact with `suppressed: false`;
- returns `listingViewCount` and `connectStartCount` as `0` until explicit safe engagement events exist;
- includes validation pass/fail summary from validation runs without raw check output;
- never returns actor IDs, request IDs, endpoint URLs, raw metadata, or raw payload summaries.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- provider-analytics-repository.test.ts
```

Expected: fail because the repository does not exist.

- [x] **Step 2: Implement repository port and Kysely adapter**

Create a repository class with methods:

```ts
getProviderAnalyticsSummary(input: {
  readonly providerId: string;
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly from: Date;
  readonly to: Date;
  readonly bucket: 'hour' | 'day';
  readonly retentionDays: number;
  readonly smallCountThreshold: number;
  readonly now: Date;
}): Promise<ProviderAnalyticsSummary>;
```

Implementation rules:

- Use bounded SQL filters on environment and created_at.
- Resolve provider identity from safe audit metadata provider ID or provider slug.
- Group before returning rows.
- Never return raw audit rows.
- Parse output through `providerAnalyticsSummarySchema`.

- [x] **Step 3: Add migration indexes**

Add PostgreSQL indexes for audit-event analytics lookup and validation run lookup. Keep migration idempotent and reversible.

- [x] **Step 4: Verify DB package**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- provider-analytics-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/db lint
pnpm --filter @pine-connect/db typecheck
```

Expected: pass.

- [x] **Step 5: Review gate**

Audit eligibility: not applicable for repository reads. Observability eligibility: applicable because this is a DB aggregation path; confirm bounded reads and safe failure handling through the service layer plan.

Task 3 review outcome: initial review found raw audit-row materialization; repaired to SQL aggregate projections only. Follow-up review found non-boundary bucket alignment risk; repaired with aligned SQL bucket keys and hour/day regression coverage. Final Task 3 verification used focused DB test files because the package-level filename filter also matched unrelated repository tests in the shared local database.

## Task 4: Developer Analytics API, RBAC, Audit, And OpenAPI

**Files:**
- Create: `apps/api/src/developer/provider-analytics-service.ts`
- Modify: `apps/api/src/developer/developer-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/developer-provider-analytics-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `apps/api/src/__tests__/api-test-config.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`

- [x] **Step 1: Write failing route/service tests**

Cover:

- unauthenticated requests return `401`;
- authenticated user without provider developer role returns `403`;
- active provider developer can read only owned provider analytics;
- inactive membership and unowned provider are denied before repository access;
- environment query outside configured runtime environment is rejected;
- `from`, `to`, and `bucket` are bounded by config;
- report endpoint returns a safe disabled response when `PROVIDER_ANALYTICS_EXPORT_ENABLED=false`;
- small-count suppression config is passed to the repository;
- analytics access writes `developer.provider_analytics_accessed`;
- report endpoint writes `developer.provider_analytics_exported`;
- audit metadata contains provider ID/slug, environment, bucket, window days, and report kind only;
- response and logs do not contain raw user IDs, request IDs, tokens, endpoint URLs, or raw metadata.

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-provider-analytics-route.test.ts
```

Expected: fail because the route/service does not exist.

- [x] **Step 2: Implement provider analytics service**

The service must:

- resolve current user through existing developer route flow;
- verify active provider membership before calling repository;
- clamp range and bucket using config;
- enforce `providerAnalytics.exportEnabled` on report endpoint;
- pass `providerAnalytics.smallCountThreshold` into repository requests;
- reject cross-environment requests;
- call repository;
- write access/export audit events;
- log only safe diagnostics using existing request logger context;
- return typed errors with safe messages.

- [x] **Step 3: Register API bundle dependency**

Add `providerAnalyticsRepository` to `ApiServiceBundle`, app service guards, unsupported test fallback, and Kysely factory construction.

- [x] **Step 4: Add route and OpenAPI schemas**

Add routes:

- `GET /developer/providers/:providerId/analytics`
- `GET /developer/providers/:providerId/analytics/report`

Add JSON schemas from shared audit read schemas or matching HTTP schemas. Ensure generated docs have stable operation IDs.

- [x] **Step 5: Verify API package**

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-provider-analytics-route.test.ts api-service-factory.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/api typecheck
```

Expected: pass.

- [x] **Step 6: Review gate**

Audit, observability, and security are applicable. Confirm membership is enforced before repository access and audit metadata is safe.

Task 4 review outcome: initial independent reviews found missing stable OpenAPI operation IDs, missing durable audit events for denied analytics access, and an unsafe disabled-export audit failure path. Repaired with stable operation IDs in route/tests/generated OpenAPI, safe deny audit events before repository access, and fail-closed sanitized unavailable handling for audit writer failures. Fresh spec and code-quality/audit/observability/security reviews passed.

## Task 5: Developer Analytics Dashboard UI

**Files:**
- Modify: `apps/web/src/lib/developer-api-client.ts`
- Modify: `apps/web/src/lib/developer-api-client.test.ts`
- Modify: `apps/web/src/components/developer/developer-shell.tsx`
- Modify: `apps/web/src/components/developer/developer-shell.test.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.tsx`
- Create: `apps/web/src/app/developer/analytics/page.tsx`
- Modify: `apps/web/src/app/developer/developer-routes.test.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.test.tsx`

- [x] **Step 1: Write failing web tests**

Cover:

- developer route file exists for `/developer/analytics`;
- developer shell includes Analytics navigation;
- API client parses analytics/report responses;
- API client rejects unsafe analytics DTO fields or malformed date/bucket fields;
- analytics section renders provider selector, summary cards, denial categories, trend buckets, validation health, empty state, and report summary;
- analytics section renders privacy suppression text when `privacy.suppressed` is true or bucket rows are suppressed;
- UI does not render raw request IDs, actor IDs, endpoint URLs, raw metadata, or raw payload strings from malformed responses.

Run:

```bash
pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-routes.test.tsx developer-shell.test.tsx developer-portal-view.test.tsx
```

Expected: fail because analytics UI/client does not exist.

- [x] **Step 2: Add client methods and types**

Implement:

- `getProviderAnalyticsSummary(providerId, filters)`
- `getProviderAnalyticsReport(providerId, filters)`
- `ProviderAnalyticsSummary`
- `ProviderAnalyticsReport`

Use strict runtime parsing and existing safe developer API error handling.

- [x] **Step 3: Add analytics route and navigation**

Add route file and update developer shell navigation. Include `analytics` in `DeveloperSection`.

- [x] **Step 4: Add dashboard section**

Add `DeveloperAnalyticsSection` to `DeveloperPortalView` with:

- selected provider membership;
- loading/error states for analytics;
- cards for totals;
- trend and denial category summaries;
- validation health;
- report summary action.

- [x] **Step 5: Verify web package**

Run:

```bash
pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-routes.test.tsx developer-shell.test.tsx developer-portal-view.test.tsx
pnpm --filter @pine-connect/web lint
pnpm --filter @pine-connect/web typecheck
```

Expected: pass.

- [x] **Step 6: Review gate**

Audit eligibility: not applicable for client-only rendering. Observability/security applicable for safe rendering and no secret leakage.

Review result: spec and code/security review gates passed after adding Analytics navigation assertions, malformed-response fail-closed coverage, and stale report response guards.

## Task 6: Docs, Generated OpenAPI, Roadmap, And Phase Tracker

**Files:**
- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/developer-guide/provider-onboarding/provider-analytics.md`
- Modify: `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated: `apps/docs/docs/api-reference/generated/*provider*analytics*`

- [x] **Step 1: Generate OpenAPI docs**

Run:

```bash
pnpm docs:openapi
```

Expected: generated provider analytics API docs appear under `apps/docs/docs/api-reference/generated`.

- [x] **Step 2: Add provider analytics docs**

Document:

- safe aggregate-only analytics;
- retention/bucket configuration;
- small-count suppression behavior;
- provider membership scoping;
- report summary is not billing;
- no raw user, prompt, token, endpoint, or provider payload exposure.

- [x] **Step 3: Update roadmaps**

Mark Slice 48 completed locally only after verification passes. Keep commercial reporting as Slice 51 residual.

- [x] **Step 4: Verify docs**

Run:

```bash
pnpm --filter @pine-connect/docs build
rg -n "provider analytics|Provider analytics|Slice 48" apps/docs docs/superpowers/plans docs/product
```

Expected: docs build passes and roadmap references are consistent.

- [x] **Step 5: Review gate**

Audit/observability eligibility: not applicable for docs. Security/masking review must confirm docs contain no real secrets, tokens, cookies, auth codes, endpoint secrets, or raw production data.

Review result: docs generation, docs build, roadmap references, and masking-sensitive wording were checked locally; docs contain config names and safe example patterns only.

## Task 7: Final Verification, Commit, Merge, And Cleanup

**Files:**
- All Slice 48 files.

- [x] **Step 1: Full verification**

Run from the Slice 48 worktree:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @pine-connect/docs build
git diff --check
git status --short
```

Expected: all commands pass; status shows only intended Slice 48 files before commit.

- [x] **Step 2: Final review**

Run final spec, code quality, audit, observability, and security/masking review across the whole slice.

- [x] **Step 3: Commit**

Run:

```bash
git add <intended Slice 48 files>
git commit -m "feat: add provider analytics dashboard"
```

- [x] **Step 4: Merge to local main**

From `/Users/arelligoutham/Desktop/pine-connect`:

```bash
git status --short
git merge --ff-only codex/slice-48-provider-analytics-dashboard
pnpm lint
pnpm typecheck
pnpm test
```

- [x] **Step 5: Cleanup**

Run:

```bash
git worktree remove /Users/arelligoutham/Desktop/pine-connect/.worktrees/slice-48-provider-analytics-dashboard
git worktree prune
git branch -d codex/slice-48-provider-analytics-dashboard
git status --short
```

Expected: main is clean, branch is deleted, only primary worktree remains.

Task 7 review outcome: full workspace lint, typecheck, test, docs build, `git diff --check`, focused
`RUN_DB_TESTS=true` DB verification, and final spec/code-quality/audit/observability/security review passed
before local merge and cleanup.
