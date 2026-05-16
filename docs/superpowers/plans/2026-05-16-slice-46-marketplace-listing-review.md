# Slice 46 Implementation Plan: Marketplace Listing Data Model And Admin Review

> **Required execution workflow:** Phase 5 implementation slices must use `superpowers:subagent-driven-development`. Use this plan with worker subagents for implementation and independent review subagents after each task. Inline implementation is not allowed for this slice unless the user explicitly overrides.

**Design spec:** `docs/superpowers/specs/2026-05-16-slice-46-marketplace-listing-review-design.md`

**Phase context:** `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`

**Process requirements:** `docs/engineering/agent-development-process.md`

## Current Status

Status: implemented and verified locally in `codex/slice-46-marketplace-listing-review`.

This slice adds internal marketplace listing persistence, provider-developer draft submission APIs, Pine admin review/publish APIs, safe audit events, OpenAPI docs, and admin/developer UI surfaces. End-user discovery remains Slice 47.

## Worktree

Use an isolated worktree:

```bash
git worktree add .worktrees/slice-46-marketplace-listing-review -b codex/slice-46-marketplace-listing-review main
cd .worktrees/slice-46-marketplace-listing-review
```

## Subagent Execution Contract

Every task below must follow this loop:

1. Worker subagent reads the design spec, this plan, and the relevant source files.
2. Worker writes failing tests first.
3. Worker implements only its assigned ownership scope.
4. Worker runs focused verification.
5. Review subagent checks the task for:
   - spec compliance
   - TDD evidence
   - code quality
   - audit safety
   - observability coverage
   - security/RBAC/masking boundaries
6. Main agent integrates results and updates this plan before starting the next task.

Workers are not alone in the codebase. They must not revert unrelated edits, and they must adjust around other task changes.

## Task 1: Persistence And Repository Foundation

**Owner:** DB worker.

**Files likely owned:**

- `packages/db/src/migrations/0018_create_marketplace_listings.ts`
- `packages/db/src/database.ts`
- `packages/db/src/developer/kysely-marketplace-listing-repository.ts`
- `packages/db/src/developer/index.ts`
- `packages/db/src/__tests__/marketplace-listing-repository.test.ts`

**Test first:**

- Repository can create a draft listing.
- Repository enforces one listing per provider/MCP server.
- Repository lists developer-owned listings safely.
- Repository rejects invalid state transitions.
- Repository publishes only eligible statuses.
- Repository never returns endpoint URLs, auth refs, tokens, secret fields, raw review notes, or raw validation payloads.

**Implementation:**

- Add `marketplace_listings` table and indexes.
- Add Kysely table type.
- Add repository methods:
  - `createDraft`
  - `listForDeveloper`
  - `findForDeveloper`
  - `updateDeveloperDraft`
  - `submitDeveloperDraft`
  - `listForAdmin`
  - `findForAdmin`
  - `reviewListing`
  - `publishListing`
  - `unpublishListing`
  - `getPublishEligibility`
- Keep all returned DTOs safe.

**Focused verification:**

```bash
pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts
pnpm --filter @pine-connect/db lint
```

**Review gate:**

- Independent review confirms migration constraints, state machine, safe projections, and no hardcoded environment-specific values.

## Task 2: Audit Schema And Safe Event Metadata

**Owner:** Audit worker.

**Files likely owned:**

- `packages/audit/src/audit-schemas.ts`
- `packages/audit/src/__tests__/audit-schemas.test.ts`
- docs touched only if audit package already documents events.

**Test first:**

- Each new marketplace audit event validates.
- Unsafe fields are rejected or masked.
- Event metadata accepts safe IDs, status transitions, decisions, environment slugs, and reason codes.

**Implementation:**

- Add explicit marketplace listing audit event types:
  - `MARKETPLACE_LISTING_CREATED`
  - `MARKETPLACE_LISTING_UPDATED`
  - `MARKETPLACE_LISTING_SUBMITTED`
  - `MARKETPLACE_LISTING_REVIEWED`
  - `MARKETPLACE_LISTING_PUBLISHED`
  - `MARKETPLACE_LISTING_UNPUBLISHED`
  - `MARKETPLACE_LISTING_ACCESS_DENIED`
  - `MARKETPLACE_LISTING_PUBLISH_DENIED`
- Reuse existing audit masking helpers.
- Do not include raw listing text, endpoint URL, auth refs, or review body in audit metadata.

**Focused verification:**

```bash
pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts
pnpm --filter @pine-connect/audit lint
```

**Review gate:**

- Independent review confirms audit metadata is safe and append-only semantics remain intact.

## Task 3: Developer Marketplace Listing API

**Owner:** Developer API worker.

**Files likely owned:**

- `apps/api/src/developer/marketplace-listing-service.ts`
- `apps/api/src/routes/developer-route.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/__tests__/developer-marketplace-listing-route.test.ts`
- `apps/api/src/openapi/http-schemas.ts`

**Test first:**

- Unauthenticated requests fail with 401.
- Non-member developer cannot create/list/update/submit listings for a provider.
- Developer can create, update, and submit only owned listings.
- Developer cannot update submitted, approved, or published listings.
- Developer cannot publish or unpublish.
- Cross-provider MCP server references are rejected.
- Responses are safe.

**Implementation:**

- Add Zod request/response schemas.
- Add provider membership checks using existing developer membership services.
- Add developer routes:
  - `GET /developer/marketplace-listings`
  - `POST /developer/marketplace-listings`
  - `PATCH /developer/marketplace-listings/:listingId`
  - `POST /developer/marketplace-listings/:listingId/submit`
- Emit safe audit events for successful and denied operations.
- Add OpenAPI route metadata.

**Focused verification:**

```bash
pnpm --filter @pine-connect/api test -- developer-marketplace-listing-route.test.ts
pnpm --filter @pine-connect/api lint
```

**Review gate:**

- Independent review confirms provider ownership, error semantics, audit coverage, and no unsafe response fields.

## Task 4: Admin Review, Publish, And Unpublish API

**Owner:** Admin API worker.

**Files likely owned:**

- `apps/api/src/admin/admin-marketplace-listing-service.ts`
- `apps/api/src/routes/admin-route.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/__tests__/admin-marketplace-listing-route.test.ts`
- `apps/api/src/openapi/http-schemas.ts`

**Test first:**

- Non-admin requests fail with 403.
- Pine admin can list/review listings.
- Admin cannot publish before approval.
- Admin cannot publish inactive provider/MCP/endpoint listings.
- Non-security admin cannot publish production or security-sensitive listings.
- Pine security admin can publish security-sensitive eligible listings.
- Admin can unpublish published listings.
- Review, publish, unpublish, and denial decisions emit safe audit events.

**Implementation:**

- Add admin service with explicit publish eligibility checks.
- Add admin routes:
  - `GET /admin/marketplace-listings`
  - `GET /admin/marketplace-listings/:listingId`
  - `POST /admin/marketplace-listings/:listingId/review`
  - `POST /admin/marketplace-listings/:listingId/publish`
  - `POST /admin/marketplace-listings/:listingId/unpublish`
- Add typed 409 errors for invalid transitions and publish eligibility failures.
- Add structured safe observability fields for all state-changing operations.
- Add OpenAPI route metadata.

**Focused verification:**

```bash
pnpm --filter @pine-connect/api test -- admin-marketplace-listing-route.test.ts
pnpm --filter @pine-connect/api lint
```

**Review gate:**

- Independent review confirms RBAC, security-admin gate, eligibility logic, audit safety, and observability fields.

## Task 5: Developer And Admin Web UI

**Owner:** Web UI worker.

**Files likely owned:**

- `apps/web/src/lib/developer-api-client.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/components/developer/*`
- `apps/web/src/components/admin/*`
- relevant route pages under `apps/web/src/app`
- focused component tests.

**Test first:**

- Developer listing UI renders owned listing drafts from API data.
- Developer UI submits editable listings and hides publish controls.
- Admin listing UI renders review queues and safe details.
- Admin publish action shows security-required state.
- UI does not hardcode changing provider/MCP/listing values.
- UI never renders endpoint URLs, auth refs, tokens, secrets, or raw review notes.

**Implementation:**

- Add developer marketplace listing section for draft/update/submit.
- Add admin marketplace listing review section for review/publish/unpublish.
- Keep left navigation sticky and route-specific.
- Keep metadata compact and readable.
- Reuse Phase 4 shell styling without card-like full-page floating containers.

**Focused verification:**

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web lint
```

**Review gate:**

- Independent review confirms no hardcoded live data, route-specific rendering, accessible controls, and safe UI masking.

## Task 6: OpenAPI Generation And Docs

**Owner:** Docs/OpenAPI worker.

**Files likely owned:**

- `apps/docs/docs/api-reference/generated/*`
- `apps/docs/docs/developer-guide/*`
- `apps/docs/docs/operations/*`
- `apps/docs/sidebars.ts`
- OpenAPI generation outputs.

**Test first:**

- API OpenAPI generation test fails until new routes are included.
- Docs build catches sidebar and generated-page errors.

**Implementation:**

- Regenerate OpenAPI docs for all new developer/admin marketplace listing endpoints.
- Add developer guide page for listing draft submission.
- Add admin operations page for listing review and publish gates.
- Document 403 and 409 cases.
- Document safe-data boundary and what is intentionally excluded from marketplace listings.

**Focused verification:**

```bash
pnpm --filter @pine-connect/api test -- openapi-generation.test.ts
pnpm --filter @pine-connect/docs build
```

**Review gate:**

- Independent review confirms docs match implementation and do not include secret-bearing examples.

## Task 7: End-To-End Slice Verification

**Owner:** Main agent with independent review agent.

**Verification commands:**

```bash
pnpm lint
pnpm test
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/db test
pnpm --filter @pine-connect/audit test
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/docs build
```

If full `pnpm test` is too slow or blocked by unrelated repo issues, run the package-level commands above and document the blocker with exact failing command output.

**Manual smoke checks after services start:**

- Provider developer can draft and submit a marketplace listing.
- Pine admin sees submitted listing.
- Pine admin can approve but cannot publish if provider/MCP/endpoint is inactive.
- Pine security admin can publish production/security-sensitive eligible listing.
- Non-security admin receives a clear denial for security-sensitive publish.
- Audit log shows safe marketplace listing events.
- Admin UI route pages render only their own content.

## Completion Criteria

Slice 46 is complete only when:

- All tasks have subagent worker and review evidence.
- Tests were written before implementation for each task.
- All new endpoints have OpenAPI coverage.
- All state-changing operations are audited safely.
- Admin and developer UI use live API data.
- Security-sensitive publish gates are enforced.
- No response, log, audit event, or doc exposes endpoint URLs, auth refs, tokens, secrets, raw review notes, or raw validation bodies.
- This plan is updated with final verification evidence.
- Changes are merged locally into `main` only after the user asks for merge or after an explicit completion/merge instruction.

## Implementation Evidence

Completed in this worktree:

- Marketplace listing persistence and repository state machine with one listing per provider/MCP server pair.
- Developer-owned draft/list/update/submit APIs scoped to active provider memberships.
- Pine admin review, publish, and unpublish APIs with security-visible admin publish gates.
- Safe marketplace listing audit events and safe metadata schemas.
- Developer portal listing management UI backed by live API data.
- Admin marketplace review UI backed by live API data, including security-admin publish handling.
- Generated OpenAPI pages and Docusaurus developer/admin operations docs.

Subagent review evidence:

- Task 6 docs/OpenAPI worker completed `pnpm docs:openapi`, `pnpm --filter @pine-connect/api exec vitest run src/__tests__/openapi-generation.test.ts`, and `pnpm --filter @pine-connect/docs build`.
- Task 6 independent review approved generated endpoint coverage, sidebar links, 403/409 docs, and safe-data boundary wording.
- Final independent review found two issues: security-admin publish was unreachable in the admin UI, and admin operations docs incorrectly listed missing security-admin capability as a `409` case.
- A focused fix worker updated the admin UI gate and operations doc, then passed `pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-registry-overview.test.tsx` and `pnpm --filter @pine-connect/docs build`.
- Re-review approved the security-admin publish fix and documentation correction.

Final automated verification:

- `pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts` passed.
- `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts` passed.
- `pnpm --filter @pine-connect/api exec vitest run src/__tests__/admin-marketplace-listing-route.test.ts src/__tests__/developer-marketplace-listing-route.test.ts src/__tests__/openapi-generation.test.ts src/__tests__/api-service-factory.test.ts` passed.
- `pnpm --filter @pine-connect/web exec vitest run src/lib/admin-api-client.test.ts src/lib/developer-api-client.test.ts src/components/admin/admin-registry-overview.test.tsx src/components/developer/developer-portal-view.test.tsx` passed.
- `pnpm lint` passed.
- `pnpm typecheck` passed.
- `pnpm test` passed.
- `pnpm --filter @pine-connect/docs build` passed. Docusaurus emitted existing non-blocking generated-doc warnings for `@theme/SchemaTabs` default export and CSS minimizer font size, but exited successfully.
- Post-review focused checks passed: `pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-registry-overview.test.tsx src/lib/admin-api-client.test.ts`, `pnpm --filter @pine-connect/web lint`, and `pnpm --filter @pine-connect/docs build`.

Residual boundary:

- End-user marketplace discovery, user listing detail, search, and connection entry from marketplace listings remain Slice 47.
- No live service smoke was run in this step; coverage is automated package, docs, lint, typecheck, and final review evidence.
