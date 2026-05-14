# Slice 38 MCP Server And Endpoint Submission Workflow Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Subagents are intentionally disabled for this slice by user instruction; execute inline in this worktree. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let external provider developers submit MCP server metadata and environment-scoped endpoint details under providers they own, while Pine admins keep final approval and registry promotion control.

**Architecture:** Add repository-backed MCP server submission and endpoint submission models. Developer routes enforce active provider membership and never mutate the live registry. Admin review routes use existing admin RBAC and promote approved submissions through the existing registry repository. Endpoint URL and auth references are backend-only; API/UI reads expose only safe host/path and boolean flags.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, Docusaurus docs, OpenAPI generation.

---

## Required Process

- Follow `docs/engineering/agent-development-process.md`.
- Use inline implementation only in this worktree.
- Use TDD: write failing tests first, confirm red, implement, confirm green.
- Run focused tests before broader verification.
- Do not write provider secrets, endpoint secrets, tokens, auth codes, session cookies, API keys, passwords, OAuth client secrets, or raw auth metadata values into logs, audit metadata, UI reads, or generated docs.
- Environment-sensitive values must come from request data, config, or persisted records; no hardcoded provider/MCP examples in production paths.

## Files

Create:

- `packages/db/src/migrations/0014_create_mcp_server_submissions.ts`
- `packages/db/src/developer/kysely-mcp-server-submission-repository.ts`
- `packages/db/src/__tests__/mcp-server-submission-repository.test.ts`
- `apps/api/src/developer/mcp-server-submission-service.ts`
- `apps/api/src/admin/admin-mcp-server-submission-review-service.ts`
- `apps/api/src/__tests__/developer-mcp-server-submission-route.test.ts`
- `apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts`

Modify:

- `packages/db/src/database.ts`
- `packages/db/src/migrator.ts`
- `packages/db/src/__tests__/migration-provider.test.ts`
- `packages/db/src/__tests__/auth-migration-provider.test.ts`
- `packages/db/src/__tests__/mcp-oauth-migration-provider.test.ts`
- `packages/db/src/__tests__/registry-migration-provider.test.ts`
- `packages/db/src/index.ts`
- `packages/audit/src/audit-schemas.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/developer/developer-route.ts`
- `apps/api/src/routes/admin-route.ts`
- `apps/api/src/openapi/http-schemas.ts`
- `apps/web/src/lib/developer-api-client.ts`
- `apps/web/src/lib/developer-api-client.test.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/lib/admin-api-client.test.ts`
- `apps/web/src/components/developer/developer-portal-view.tsx`
- `apps/web/src/components/developer/developer-portal-view.test.tsx`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Task 1: Persistence Model

- [x] Add a failing migration-provider test expecting `0014_create_mcp_server_submissions`.
- [x] Add a failing repository test for creating, listing, updating, submitting, and reviewing MCP server submissions with endpoint rows.
- [x] Add a failing repository test proving production no-auth endpoints are rejected before persistence.
- [x] Add a failing repository test proving endpoint auth secret values are stored only as non-reversible presence markers and not returned in safe reads.
- [x] Add `0014_create_mcp_server_submissions.ts` migration.
- [x] Add `McpServerSubmissionTable`, `McpEndpointSubmissionTable`, and table mappings to `PineDatabase`.
- [x] Add `KyselyMcpServerSubmissionRepository` with safe DTO mapping.
- [x] Export repository and input/output types from `@pine-connect/db`.
- [x] Run:
  - `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-server-submission-repository.test.ts`

Expected repository behaviors:

- `createDraft` inserts server submission and endpoint rows transactionally.
- `listForDeveloper(userId)` returns submissions only for active provider memberships.
- `updateDeveloperDraft` permits `draft` and `changes_requested` only, replaces endpoint draft rows safely, and resets review metadata.
- `submitDeveloperDraft` permits `draft` and `changes_requested` only.
- `listForAdminReview` returns safe submission rows ordered by status/update time.
- `reviewSubmission` permits `submitted` only.
- Safe developer/admin read methods do not return raw `endpointUrl`, `authConfigRef`, `authSecret`, secret fingerprint, auth metadata values, or secret timestamps.
- A backend-only promotion method may return raw endpoint URL and auth config ref to the admin review service after RBAC approval checks pass; that data must never be sent to API responses, audit metadata, logs, or browser code.

## Task 2: Developer MCP Server Submission Service And Routes

- [x] Add failing route tests for:
  - list owned MCP server submissions.
  - create owned draft with lower-environment endpoint.
  - reject unowned provider draft creation.
  - reject production no-auth endpoint.
  - reject OAuth endpoint without boundary-valid auth config ref.
  - update owned editable draft.
  - reject update of approved/rejected submission.
  - submit owned editable draft.
  - write safe audit events without endpoint URLs or auth metadata values.
- [x] Implement `DeveloperMcpServerSubmissionService` with Zod validation, membership checks, state-machine checks, endpoint URL constraints, auth boundary checks, and audit writes.
- [x] Add developer route schemas and endpoints to `registerDeveloperRoute`.
- [x] Add OpenAPI response schemas for safe MCP server submission DTOs.
- [x] Wire repository into `ApiServiceBundle` and service factory.
- [x] Run:
  - `pnpm --filter @pine-connect/api test -- developer-mcp-server-submission-route.test.ts`

Expected developer API paths:

- `GET /developer/mcp-server-submissions`
- `POST /developer/mcp-server-submissions`
- `PATCH /developer/mcp-server-submissions/:submissionId`
- `POST /developer/mcp-server-submissions/:submissionId/submit`

## Task 3: Admin MCP Server Submission Review Service And Routes

- [x] Add failing admin route tests for:
  - read-only admin can list MCP server submissions.
  - read-only admin cannot approve/reject/request changes.
  - pine admin can request changes.
  - pine admin can reject.
  - pine admin can approve and promote server plus endpoints into the registry.
  - production endpoint approval requires security-visible admin capability.
  - audit events are safe and do not include endpoint URLs, auth refs, auth metadata values, or review comments.
- [x] Implement `AdminMcpServerSubmissionReviewService`.
- [x] Add admin review routes to `registerAdminRoute`.
- [x] Use `canMutateRegistry` for review decisions and `canViewSecurity` for production endpoint approvals.
- [x] Reuse existing registry repository methods for `upsertMcpServer` and `upsertMcpEndpoint`.
- [x] Run:
  - `pnpm --filter @pine-connect/api test -- admin-mcp-server-submission-route.test.ts`

Expected admin API paths:

- `GET /admin/mcp-server-submissions`
- `POST /admin/mcp-server-submissions/:submissionId/review`

## Task 4: Web API Clients And Developer UI

- [x] Add failing developer API client tests for list/create/update/submit MCP server submissions and safe error mapping.
- [x] Add failing developer portal tests for MCP server submission cards, endpoint form rows, submit action, production no-auth rejection, and safe masking.
- [x] Implement developer API client methods and runtime validators.
- [x] Extend `/developer/submissions` with MCP server submission section and form.
- [x] Ensure the UI never renders raw endpoint URLs after API reads, auth config refs, auth secrets, or raw auth metadata values.
- [x] Run:
  - `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`

Expected developer UI behavior:

- Uses session memberships to populate provider selection.
- Loads provider and MCP server submissions from API.
- Shows endpoint environment, transport, auth type, safe host/path, and masking flags.
- Allows editing `draft` and `changes_requested` MCP server submissions.
- Allows submitting editable MCP server submissions.
- Shows safe user-actionable validation errors.

## Task 5: Admin Review UI

- [x] Add failing admin API client tests for MCP server submission review APIs.
- [x] Add failing admin overview tests for MCP server submission queue and review controls.
- [x] Implement admin API client methods and validators.
- [x] Render MCP server submission review queue in admin UI.
- [x] Hide mutation controls for admins without `canMutateRegistry`.
- [x] Show production endpoint submissions as security-sensitive.
- [x] Run:
  - `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`

Expected admin UI behavior:

- Shows submitted and non-terminal MCP server submissions.
- Shows approve/reject/request-changes actions only for mutable admins.
- Uses safe user-facing errors.
- Does not expose raw endpoint URL, auth config ref, auth metadata values, or secrets.

## Task 6: Docs, OpenAPI, And Roadmap

- [x] Update developer guide with MCP server and endpoint submission lifecycle.
- [x] Update Phase 4 roadmap Slice 38 status and residual boundaries.
- [x] Update phase tracker.
- [x] Regenerate OpenAPI docs if the repo script supports it.
- [x] Run docs/API verification:
  - `pnpm --filter @pine-connect/api test -- openapi-generation.test.ts`
  - `pnpm --filter @pine-connect/docs build`

## Task 7: Compliance Review And Final Verification

- [x] Re-read the Slice 38 design and verify every requirement is covered.
- [x] Audit eligibility: applicable because MCP server submission, endpoint submission, and admin registry promotion are security-sensitive mutations.
- [x] Verify audit metadata is masked and does not include endpoint URLs, auth config refs, auth metadata values, review comments, descriptions, provider responses, tokens, auth codes, cookies, passwords, API keys, or endpoint secrets.
- [x] Observability eligibility: applicable because route failure behavior, DB failures, endpoint validation inputs, and approval side effects affect operational debugging.
- [x] Verify route logs include `requestId` and safe reasons on expected failures.
- [x] Run focused package tests:
  - `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-server-submission-repository.test.ts`
  - `pnpm --filter @pine-connect/api test -- developer-mcp-server-submission-route.test.ts admin-mcp-server-submission-route.test.ts`
  - `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx admin-api-client.test.ts admin-registry-overview.test.tsx`
- [x] Run broader checks:
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm lint`
- [x] Commit:
  - `git add .`
  - `git commit -m "feat: add mcp server submission workflow"`

## Spec Coverage Checklist

- [x] MCP server submission model.
- [x] Endpoint submission model with environment targeting.
- [x] Auth boundary selection.
- [x] Endpoint auth metadata capture without exposing secrets in reads.
- [x] Production endpoint submission requires admin/security review.
- [x] Production no-auth endpoint submissions are rejected.
- [x] Developers can submit dev/UAT endpoint metadata for owned providers.
- [x] Endpoint secrets are write-only and masked in all reads.
- [x] Pine admins can approve endpoint promotion into registry.
