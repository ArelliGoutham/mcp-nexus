# Slice 49 Verification Badges And Trust Evidence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Inline execution is not allowed for Phase 5 unless the user explicitly overrides it for this slice. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe evidence-backed marketplace verification badges across persistence, APIs, audit, OpenAPI, docs, and user/provider/admin UI surfaces.

**Architecture:** Add a code-owned verification badge catalog and a persisted listing-badge assignment table. Admin/security-admin services mutate badges with strict policy and audit gates, while developer and user marketplace surfaces receive safe read-only projections.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, OpenAPI generation, Docusaurus, existing Pine Connect audit/logging/masking patterns.

---

## Required References

- `docs/engineering/agent-development-process.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`
- `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- `docs/superpowers/specs/2026-05-16-slice-49-verification-badges-trust-evidence-design.md`

## Worktree

- Branch: `codex/slice-49-verification-badges`
- Worktree: `.worktrees/slice-49-verification-badges`

## Cross-Task Review Gate

After each implementation task:

- [ ] **Independent review:** Use a fresh reviewer agent or a clearly separate review pass before starting the next task. Do not let the implementer self-review replace independent review.
- [ ] **Spec check:** Confirm the task output matches the Slice 49 design and Phase 5 roadmap.
- [ ] **Code-quality review:** Check boundaries, file size, exports, TSDoc, no route-owned business logic, no duplicated schemas where shared schemas are appropriate.
- [ ] **Audit review:** Confirm whether the task is audit-eligible and whether audit behavior is implemented or explicitly not applicable.
- [ ] **Observability review:** Confirm safe request/repository diagnostics, no raw evidence, no secrets.
- [ ] **Security/masking review:** Confirm no raw evidence, endpoint URLs, tokens, auth codes, cookies, session IDs, provider payloads, raw validation bodies, or unsafe reviewer notes can leak.
- [ ] **Focused verification:** Run the exact focused test/lint command for that task before marking it complete.

## File Ownership Map

### Badge Catalog And Audit Types

- Create: `packages/registry/src/marketplace-verification-badges.ts`
- Modify: `packages/registry/src/index.ts`
- Modify: `packages/registry/src/__tests__/marketplace-verification-badges.test.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`

### Database Persistence

- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/migrations/0020_create_marketplace_verification_badges.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/developer/kysely-marketplace-listing-repository.ts`
- Modify: `packages/db/src/developer/index.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-repository.test.ts`
- Create: `packages/db/src/__tests__/marketplace-verification-badge-repository.test.ts`

### API Services And Routes

- Create: `apps/api/src/admin/admin-marketplace-badge-service.ts`
- Modify: `apps/api/src/admin/admin-marketplace-listing-service.ts`
- Modify: `apps/api/src/developer/marketplace-listing-service.ts`
- Modify: `apps/api/src/marketplace/user-marketplace-service.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/developer/developer-route.ts`
- Modify: `apps/api/src/routes/marketplace-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/admin-marketplace-badge-route.test.ts`
- Create: `apps/api/src/__tests__/developer-marketplace-badge-route.test.ts`
- Modify: `apps/api/src/__tests__/marketplace-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`

### Web UI

- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/lib/developer-api-client.ts`
- Modify: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.test.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.test.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.test.tsx`

### Docs And Roadmap

- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/developer-guide/provider-onboarding/verification-badges.md`
- Modify: `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated by command: `apps/docs/docs/api-reference/generated/*badge*`

## Task 1: Badge Catalog And Audit Contract

**Files:**
- Create: `packages/registry/src/marketplace-verification-badges.ts`
- Modify: `packages/registry/src/index.ts`
- Modify: `packages/registry/src/__tests__/marketplace-verification-badges.test.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/__tests__/audit-schemas.test.ts`

- [x] **Step 1: Write failing catalog tests**

Cover:

- all required badge keys exist;
- each badge has a stable label, description, sensitivity, eligible listing statuses, and environment policy;
- `production_ready` is security-sensitive and `prod`-only;
- lower-environment badge labels do not imply production readiness;
- unknown badge keys are rejected.

Run:

```bash
pnpm --filter @pine-connect/registry test -- marketplace-verification-badges.test.ts
```

Expected: fail because the catalog does not exist.

- [x] **Step 2: Implement catalog**

Create a code-owned catalog with exported helpers:

- `marketplaceVerificationBadgeCatalog`
- `marketplaceVerificationBadgeKeys`
- `getMarketplaceVerificationBadge`
- `isMarketplaceVerificationBadgeKey`
- `canGrantMarketplaceBadgeForListingStatus`
- `canGrantMarketplaceBadgeForEnvironment`

- [x] **Step 3: Write failing audit schema tests**

Cover:

- strict metadata is accepted for `MARKETPLACE_BADGE_GRANTED`, `MARKETPLACE_BADGE_REVOKED`, and `MARKETPLACE_BADGE_ACCESS_DENIED`;
- metadata rejects evidence summaries, endpoint URLs, auth refs, tokens, raw payload fields, emails, and unknown keys.

Run:

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
```

Expected: fail because badge audit event types are missing.

- [x] **Step 4: Add audit events**

Add strict metadata schemas and event types. Metadata must contain only listing/provider/MCP identifiers and slugs, badge key, environment, and reason/status fields.

- [x] **Step 5: Verify packages**

Run:

```bash
pnpm --filter @pine-connect/registry test -- marketplace-verification-badges.test.ts
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
pnpm --filter @pine-connect/registry lint
pnpm --filter @pine-connect/audit lint
pnpm --filter @pine-connect/registry typecheck
pnpm --filter @pine-connect/audit typecheck
```

- [x] **Step 6: Review gate**

Audit eligibility: applicable because badge grant/revoke events are added. Observability eligibility: not applicable because this task defines types only.

## Task 2: Badge Persistence And Repository Projections

**Files:**
- Modify: `packages/db/src/database.ts`
- Create: `packages/db/src/migrations/0020_create_marketplace_verification_badges.ts`
- Modify: `packages/db/src/migrator.ts`
- Modify: `packages/db/src/developer/kysely-marketplace-listing-repository.ts`
- Modify: `packages/db/src/developer/index.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/db/src/__tests__/migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/auth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- Modify: `packages/db/src/__tests__/registry-migration-provider.test.ts`
- Create: `packages/db/src/__tests__/marketplace-verification-badge-repository.test.ts`

- [x] **Step 1: Write failing migration/repository tests**

Cover:

- migration provider includes `0020_create_marketplace_verification_badges`;
- active badge uniqueness per listing, key, and environment;
- revoked badge history is retained;
- admin reads include active and revoked rows;
- developer reads exclude actor IDs and show safe status/guidance;
- user marketplace list/detail projections include active badges only;
- unsafe evidence summaries are not accepted by the repository/service boundary.

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- marketplace-verification-badge-repository.test.ts migration-provider.test.ts
```

Expected: fail because table/repository methods do not exist.

- [x] **Step 2: Add database table and types**

Add `marketplace_verification_badges` with:

- UUID primary key;
- listing ID FK;
- badge key;
- environment;
- safe evidence summary;
- status;
- grant/revoke actor IDs and timestamps;
- updated timestamp;
- partial unique active index on listing ID, badge key, and environment.

- [x] **Step 3: Add repository DTOs and methods**

Extend the marketplace listing repository with methods:

- `listBadgesForAdmin(listingId)`
- `listBadgesForDeveloper({ listingId, userId })`
- `listActiveBadgesForListings(listingIds)`
- `grantBadge(input)`
- `revokeBadge(input)`

Keep storage infrastructure in the Kysely repository, not route handlers.

- [x] **Step 4: Verify DB package**

Run:

```bash
RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- marketplace-verification-badge-repository.test.ts migration-provider.test.ts
pnpm --filter @pine-connect/db lint
pnpm --filter @pine-connect/db typecheck
```

- [x] **Step 5: Review gate**

Audit eligibility: not applicable because repository methods do not emit audit directly. Observability eligibility: applicable because persistence needs bounded queries and indexed projections.

## Task 3: Admin Badge Service And Routes

**Files:**
- Create: `apps/api/src/admin/admin-marketplace-badge-service.ts`
- Modify: `apps/api/src/routes/admin-route.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/admin-marketplace-badge-route.test.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [x] **Step 1: Write failing service/route tests**

Cover:

- `pine_admin` can grant standard badges for eligible listings;
- `pine_admin` cannot grant security-sensitive badges;
- `pine_security_admin` can grant sensitive badges for eligible listings;
- `pine_readonly_admin` cannot mutate;
- `production_ready` requires `prod`;
- unpublished/unapproved listings are blocked according to catalog rules;
- unsafe evidence summaries are rejected and audited as deny;
- revoke keeps history and audits allow/deny.

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-marketplace-badge-route.test.ts
```

Expected: fail because routes/services do not exist.

- [x] **Step 2: Implement admin badge service**

Service owns:

- role/capability enforcement;
- listing state and environment policy;
- evidence summary normalization;
- audit event emission;
- safe error codes.

Routes only parse input and call the service.

- [x] **Step 3: Register admin routes and OpenAPI schemas**

Add:

- `GET /admin/marketplace/listings/:listingId/badges`
- `POST /admin/marketplace/listings/:listingId/badges`
- `POST /admin/marketplace/listings/:listingId/badges/:badgeId/revoke`

- [x] **Step 4: Verify API focused tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- admin-marketplace-badge-route.test.ts api-service-factory.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/api typecheck
```

- [x] **Step 5: Review gate**

Audit eligibility: applicable. Observability eligibility: applicable because this is a security-sensitive admin mutation surface.

## Task 4: Developer And User Badge Projections

**Files:**
- Modify: `apps/api/src/developer/marketplace-listing-service.ts`
- Modify: `apps/api/src/marketplace/user-marketplace-service.ts`
- Modify: `apps/api/src/developer/developer-route.ts`
- Modify: `apps/api/src/routes/marketplace-route.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Create: `apps/api/src/__tests__/developer-marketplace-badge-route.test.ts`
- Modify: `apps/api/src/__tests__/marketplace-route.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [x] **Step 1: Write failing API projection tests**

Cover:

- developer badge status is visible only for owned listings;
- developer badge status excludes actor IDs and raw internal notes;
- user marketplace list/detail include only active badges;
- revoked badges never appear in user marketplace responses;
- lower-environment badges include environment labels;
- blocked/unpublished listings do not leak badge status to users.

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-marketplace-badge-route.test.ts marketplace-route.test.ts
```

Expected: fail because DTOs/routes do not include badges.

- [x] **Step 2: Implement developer route/service projection**

Add `GET /developer/marketplace-listings/:listingId/badges` and safe DTOs.

- [x] **Step 3: Add user marketplace badge projections**

Extend list/detail DTOs with `badges`, populated only from active safe badge rows for visible published listings.

- [x] **Step 4: Verify API focused tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- developer-marketplace-badge-route.test.ts marketplace-route.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/api lint
pnpm --filter @pine-connect/api typecheck
```

- [x] **Step 5: Review gate**

Audit eligibility: not applicable for reads unless denied access is already audited by the existing route pattern. Observability eligibility: applicable because marketplace and developer read projections are user-facing request paths.

## Task 5: Web Badge Rendering And Admin Controls

**Files:**
- Modify: `apps/web/src/lib/admin-api-client.ts`
- Modify: `apps/web/src/lib/developer-api-client.ts`
- Modify: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/components/developer/developer-portal-view.test.tsx`
- Modify: `apps/web/src/components/marketplace-listing-grid-view.test.tsx`
- Modify: `apps/web/src/components/marketplace-listing-detail-view.test.tsx`

- [x] **Step 1: Write failing web tests**

Cover:

- marketplace cards render badge labels with environment scope;
- marketplace detail renders safe summary and does not render raw evidence fields;
- developer portal shows active/missing badge guidance;
- admin marketplace cards render grant/revoke controls and sensitive badge labels;
- lower-environment badges never render as production-ready trust.

Run:

```bash
pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx developer-portal-view.test.tsx admin-registry-overview.test.tsx
```

Expected: fail because UI types/rendering are missing.

- [x] **Step 2: Update API clients**

Add badge DTO types and fetch helpers for admin/developer badge APIs. Keep runtime validation strict and safe.

- [x] **Step 3: Update components**

Render badges as compact chips on user views, badge guidance in developer marketplace sections, and grant/revoke controls in admin marketplace review cards.

- [x] **Step 4: Verify web focused tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx developer-portal-view.test.tsx admin-registry-overview.test.tsx
pnpm --filter @pine-connect/web lint
pnpm --filter @pine-connect/web typecheck
```

- [x] **Step 5: Review gate**

Audit eligibility: not applicable because UI cannot authorize mutations. Observability eligibility: not applicable. Security/masking review is applicable because UI must not display unsafe evidence.

## Task 6: Docs, Generated OpenAPI, Roadmap Reconciliation

**Files:**
- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/developer-guide/provider-onboarding/verification-badges.md`
- Modify: `apps/docs/docs/developer-guide/provider-onboarding/overview.md`
- Modify: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Generated: `apps/docs/static/openapi/pine-connect-api.json`
- Generated: `apps/docs/docs/api-reference/generated/*badge*`

- [x] **Step 1: Generate OpenAPI artifacts**

Run:

```bash
pnpm --filter @pine-connect/api generate:openapi
```

Expected: generated API artifacts include admin/developer badge routes and no sensitive fields.

- [x] **Step 2: Write docs**

Document:

- badge catalog and meaning;
- role requirements;
- provider evidence guidance;
- lower-environment scope warnings;
- API references through generated OpenAPI links.

- [x] **Step 3: Reconcile roadmap and tracker**

Mark Slice 49 deliverables and verification complete only after implementation verification passes. Keep Slice 50 as the next residual boundary.

- [x] **Step 4: Verify docs**

Run:

```bash
pnpm --filter @pine-connect/docs build
rg -n "token|refresh_token|authorization code|password|secret" apps/docs/docs/developer-guide/provider-onboarding/verification-badges.md docs/superpowers/specs/2026-05-16-slice-49-verification-badges-trust-evidence-design.md
```

Expected: docs build exits 0; sensitive terms appear only in prohibitions, not examples.

- [x] **Step 5: Review gate**

Audit eligibility: not applicable. Observability eligibility: not applicable. Security/masking review is applicable because docs/examples must not include secrets.

## Task 7: Final Verification And Merge Readiness

**Files:**
- All Slice 49 files.

- [x] **Step 1: Run focused verification**

Run all focused package commands from Tasks 1-6 again if any related files changed after their focused pass.

- [x] **Step 2: Run full verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @pine-connect/docs build
git diff --check
```

- [x] **Step 3: Final spec compliance review**

Confirm every Slice 49 design requirement and roadmap deliverable is implemented or explicitly documented as out of scope.

- [x] **Step 4: Final audit/observability/security review**

Report:

```text
Audit eligibility: applicable
Audit compliance: passed
Observability eligibility: applicable
Observability compliance: passed
Security/masking compliance: passed
```

- [x] **Step 5: Commit and prepare merge**

Commit with:

```bash
git add .
git commit -m "feat: add marketplace verification badges"
```

Use `superpowers:finishing-a-development-branch` before merging to local main.
