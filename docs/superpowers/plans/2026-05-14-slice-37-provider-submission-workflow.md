# Slice 37 Provider Submission Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add provider company metadata submissions so external provider developers can draft and submit provider profiles for Pine admin review without direct registry publishing.

**Architecture:** Add a focused provider submission repository and application services between Fastify routes and Kysely persistence. Developer routes enforce active provider membership before mutation; admin review routes use existing admin RBAC and promote approved submissions through controlled registry mutation logic. Web UI consumes safe DTOs from API clients and does not hardcode provider data.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, Docusaurus docs, OpenAPI generation.

---

## Required Process

- Follow `docs/engineering/agent-development-process.md`.
- Use inline implementation only in this worktree.
- Use TDD: write failing tests first, confirm red, implement, confirm green.
- Run focused tests before broader verification.
- Do not write provider secrets, tokens, auth codes, session cookies, API keys, passwords, or endpoint secrets to submission rows, logs, UI, or audit metadata.

## Files

Create:

- `packages/db/src/migrations/0013_create_provider_submissions.ts`
- `packages/db/src/developer/kysely-provider-submission-repository.ts`
- `packages/db/src/__tests__/provider-submission-repository.test.ts`
- `apps/api/src/developer/provider-submission-service.ts`
- `apps/api/src/admin/admin-provider-submission-review-service.ts`
- `apps/api/src/__tests__/developer-provider-submission-route.test.ts`
- `apps/api/src/__tests__/admin-provider-submission-route.test.ts`

Modify:

- `packages/db/src/database.ts`
- `packages/db/src/migrator.ts`
- `packages/db/src/__tests__/migration-provider.test.ts`
- `packages/db/src/index.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/developer/developer-route.ts`
- `apps/api/src/routes/admin-route.ts`
- `apps/api/src/openapi/http-schemas.ts`
- `packages/auth/src/developer-authorization-policy.ts`
- `apps/web/src/lib/developer-api-client.ts`
- `apps/web/src/lib/developer-api-client.test.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/components/developer/developer-portal-view.tsx`
- `apps/web/src/components/developer/developer-portal-view.test.tsx`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Task 1: Persistence Model

- [x] Add a failing migration-provider test that expects `0013_create_provider_submissions`.
- [x] Add a failing repository test for creating, listing, updating, submitting, and reviewing provider submissions.
- [x] Add `0013_create_provider_submissions.ts` migration.
- [x] Add `ProviderSubmissionTable` and `provider_submissions` to `PineDatabase`.
- [x] Add `KyselyProviderSubmissionRepository` with safe DTO mapping.
- [x] Export repository and input/output types from `@pine-connect/db`.
- [x] Run:
  - `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- provider-submission-repository.test.ts`

Expected repository behaviors:

- `createDraft` inserts only metadata fields.
- `listForDeveloper(userId)` returns submissions for active memberships only.
- `updateDeveloperDraft` permits `draft` and `changes_requested` only.
- `submitDeveloperDraft` permits `draft` and `changes_requested` only.
- `listForAdminReview` returns safe submission rows ordered by status/update time.
- `reviewSubmission` permits `submitted` only.

## Task 2: Developer Submission Service And Routes

- [x] Add failing route tests for:
  - create owned draft.
  - reject unowned provider draft creation.
  - update owned draft.
  - reject update of approved submission.
  - submit owned draft.
  - write safe audit events.
- [x] Implement `ProviderSubmissionService` with Zod validation, membership checks, state-machine checks, and audit writes.
- [x] Add developer route schemas and endpoints to `registerDeveloperRoute`.
- [x] Add OpenAPI response schemas for provider submission DTOs.
- [x] Wire repository into `ApiServiceBundle` and service factory.
- [x] Run:
  - `pnpm --filter @pine-connect/api test -- developer-provider-submission-route.test.ts`

Expected developer API paths:

- `GET /developer/provider-submissions`
- `POST /developer/provider-submissions`
- `PATCH /developer/provider-submissions/:submissionId`
- `POST /developer/provider-submissions/:submissionId/submit`

## Task 3: Admin Review Service And Routes

- [x] Add failing admin route tests for:
  - read-only admin can list provider submissions.
  - read-only admin cannot approve/reject/request changes.
  - pine admin can request changes.
  - pine admin can reject.
  - pine admin can approve and update registry provider fields.
  - audit events are safe.
- [x] Implement `AdminProviderSubmissionReviewService`.
- [x] Add admin review routes to `registerAdminRoute`.
- [x] Reuse existing `canMutateRegistry` for review decisions.
- [x] Run:
  - `pnpm --filter @pine-connect/api test -- admin-provider-submission-route.test.ts`

Expected admin API paths:

- `GET /admin/provider-submissions`
- `POST /admin/provider-submissions/:submissionId/review`

## Task 4: Web API Clients And Developer UI

- [x] Add failing developer API client tests for list/create/update/submit provider submissions and safe error mapping.
- [x] Add failing developer portal tests for live submissions UI, draft form, submit action, and safe errors.
- [x] Implement developer API client methods and runtime validators.
- [x] Replace `/developer/submissions` placeholder with live submission view.
- [x] Run:
  - `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`

Expected developer UI behavior:

- Uses session memberships to populate provider selection.
- Loads submissions from API.
- Shows status counts from API data.
- Allows editing `draft` and `changes_requested` submissions.
- Allows submitting editable submissions.
- Does not display unknown or unsafe API fields.

## Task 5: Admin Review UI

- [x] Add failing admin API client tests for provider submission review APIs.
- [x] Add failing admin overview tests for provider submission queue and review controls.
- [x] Implement admin API client methods and validators.
- [x] Render provider submission review queue in admin UI.
- [x] Hide mutation controls for admins without `canMutateRegistry`.
- [x] Run:
  - `pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx`

Expected admin UI behavior:

- Shows submitted and non-terminal provider submissions.
- Shows approve/reject/request-changes actions only for mutable admins.
- Uses safe user-facing errors.

## Task 6: Docs, OpenAPI, And Roadmap

- [x] Update developer guide with provider submission lifecycle and review boundary.
- [x] Update Phase 4 roadmap Slice 37 status and residual boundaries.
- [x] Update phase tracker.
- [x] Regenerate OpenAPI docs if the repo script supports it.
- [x] Run docs/API verification:
  - `pnpm --filter @pine-connect/api test -- openapi-generation.test.ts`
  - `pnpm --filter @pine-connect/docs build`

## Task 7: Compliance Review And Final Verification

- [x] Re-read this spec and verify every requirement is covered.
- [x] Audit eligibility: applicable because submission lifecycle and admin registry review are security-sensitive mutations.
- [x] Verify audit metadata is masked and does not include free-form descriptions, business metadata values, URLs with credentials, secrets, tokens, auth codes, cookies, passwords, or API keys.
- [x] Observability eligibility: applicable because route failure behavior, DB failures, and approval side effects affect operational debugging.
- [x] Verify route logs include `requestId` and safe reasons on expected failures.
- [x] Run focused package tests:
  - `pnpm --filter @pine-connect/db test -- migration-provider.test.ts provider-submission-repository.test.ts`
  - `pnpm --filter @pine-connect/api test -- developer-provider-submission-route.test.ts admin-provider-submission-route.test.ts`
  - `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx admin-registry-overview.test.tsx`
- [x] Run broader checks:
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm lint`
- [x] Commit:
  - `git add .`
  - `git commit -m "feat: add provider submission workflow"`

## Spec Coverage Checklist

- [x] Provider submission draft model.
- [x] Provider profile form.
- [x] Support/contact metadata.
- [x] Category and business metadata capture.
- [x] State machine.
- [x] Pine admin review queue.
- [x] Audit events for state changes.
- [x] Developers can create/edit owned drafts.
- [x] Developers cannot publish directly to production registry.
- [x] Pine admins can approve, reject, or request changes.
- [x] Approved submissions update controlled registry provider records.
