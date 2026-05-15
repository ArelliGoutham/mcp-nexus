# Slice 41 Review And Approval Workflow Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Implementation is inline-only for this slice unless the user changes that instruction. Treat each task as an isolated “subagent-like” unit: finish the task’s TDD loop, spec check, code-quality check, security review, audit review, observability review, and focused verification before moving to the next task.

**Goal:** Provide Pine admin/security admin workflows for reviewing provider and MCP submissions through one safe review queue, with checklist gates, safe comments, developer-visible feedback, audit events, and registry promotion through existing approval paths.

**Architecture:** Add a review activity/checklist persistence layer separate from submission lifecycle tables, create one unified review service that wraps existing provider/MCP review services, expose admin/developer review APIs, and render the workflow in admin/developer portals. Existing provider/MCP review routes stay compatible, but new behavior converges through shared review policy and audit-safe DTOs.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, OpenAPI/Docusaurus docs, existing audit/config/observability patterns.

---

## Required Process

- Work inside `.worktrees/slice-41-review-approval-workflow` on branch `codex/slice-41-review-approval-workflow`.
- Follow `docs/engineering/agent-development-process.md`.
- Use TDD for every behavior change: write failing tests first, run them red, implement minimal code, run green, then refactor.
- Do not use dispatched subagents. Perform the same checks inline after each task.
- Do not hardcode changing environment values. Security checklist and approval-gate behavior must be config/policy-driven or derived from existing admin access capabilities.
- Do not store endpoint URLs, auth config refs, auth metadata values, tokens, cookies, auth codes, API keys, passwords, OAuth client secrets, raw HTTP headers, provider response bodies, raw rejected schemas, or internal-only notes in developer-visible surfaces.
- Review comments are safe text only. Reject unsafe comments before persistence instead of storing ambiguous masked secrets.
- Every task is complete only after its own task gate below is checked.

## Per-Task Inline Gate

Every task must end with these completed checks before the next task starts:

- [ ] **Spec check:** Compare the task output against `docs/superpowers/specs/2026-05-15-slice-41-review-and-approval-workflow-design.md` and the Phase 4 roadmap.
- [ ] **Code-quality check:** Confirm route handlers stay thin, business logic lives in services/repositories, exported types have useful names, and no unrelated refactors were introduced.
- [ ] **Security review:** Confirm RBAC, provider ownership, comment visibility, checklist capability checks, and secret masking are server-side.
- [ ] **Audit review:** Confirm audit-eligible behavior writes safe events or explicitly record why audit is not applicable.
- [ ] **Observability review:** Confirm request IDs, resource IDs, safe statuses, decisions, and reason codes are logged where operationally useful without raw comments or secrets.
- [ ] **Focused verification:** Run the task-specific commands listed in that task and record the result.

## Files

Create:

- `packages/db/src/migrations/0017_create_submission_review_workflow.ts`
- `packages/db/src/developer/kysely-submission-review-repository.ts`
- `packages/db/src/__tests__/submission-review-repository.test.ts`
- `apps/api/src/admin/admin-review-workflow-service.ts`
- `apps/api/src/developer/review-feedback-service.ts`
- `apps/api/src/__tests__/admin-review-workflow-route.test.ts`
- `apps/api/src/__tests__/developer-review-feedback-route.test.ts`

Modify:

- `packages/db/src/database.ts`
- `packages/db/src/migrator.ts`
- `packages/db/src/index.ts`
- `packages/db/src/__tests__/migration-provider.test.ts`
- `packages/audit/src/audit-schemas.ts`
- `packages/audit/src/__tests__/audit-schemas.test.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/routes/admin-route.ts`
- `apps/api/src/developer/developer-route.ts`
- `apps/api/src/admin/admin-provider-submission-review-service.ts`
- `apps/api/src/admin/admin-mcp-server-submission-review-service.ts`
- `apps/api/src/openapi/http-schemas.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/lib/admin-api-client.test.ts`
- `apps/web/src/lib/developer-api-client.ts`
- `apps/web/src/lib/developer-api-client.test.ts`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- `apps/web/src/components/developer/developer-portal-view.tsx`
- `apps/web/src/components/developer/developer-portal-view.test.tsx`
- `apps/docs/docs/operations/admin-dashboard.md`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Task 1: Review Persistence Foundation

- [ ] Add failing migration-provider test expecting `0017_create_submission_review_workflow`.
- [ ] Add failing repository tests for:
  - [ ] creating append-only review events for provider submissions.
  - [ ] creating append-only review events for MCP server submissions.
  - [ ] upserting current checklist state.
  - [ ] listing review queue summaries sorted by latest activity.
  - [ ] reading admin review detail with internal and developer-visible events.
  - [ ] reading developer-visible events for owned resources only.
  - [ ] denying developer-visible reads for unowned resources.
  - [ ] proving safe reads never return endpoint URLs, auth config refs, auth metadata, raw provider bodies, raw rejected schemas, or secrets.
- [ ] Add `0017_create_submission_review_workflow.ts` with:
  - [ ] `submission_review_events`
  - [ ] `submission_review_checklists`
  - [ ] resource type checks for `provider_submission` and `mcp_server_submission`.
  - [ ] visibility checks for `internal` and `developer_visible`.
  - [ ] indexes for resource lookup, provider lookup, visibility lookup, and latest activity ordering.
- [ ] Add table types to `PineDatabase`.
- [ ] Add `KyselySubmissionReviewRepository`.
- [ ] Export repository and safe read/input types from `@pine-connect/db`.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - [ ] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 1.

Task 1 inline gate:

- [ ] Spec check: persistence supports unified queue, review events, checklist state, admin detail, and developer-visible feedback from the design.
- [ ] Code-quality check: persistence logic is isolated in the DB package; repository methods expose safe, focused operations.
- [ ] Security review: tests prove safe reads omit secrets, endpoint/auth internals, internal-only notes from developer-visible DTOs, and raw provider data.
- [ ] Audit review: not applicable in Task 1 because no actor-facing route or mutation is exposed yet.
- [ ] Observability review: not applicable in Task 1 because no runtime route/log path is introduced yet.
- [ ] Focused verification: record the migration-provider and repository test results.

## Task 2: Safe Review DTOs, Comment Scrubbing, And Audit Events

- [ ] Add failing audit schema tests for:
  - [ ] `admin.review_comment_added`
  - [ ] `admin.review_checklist_updated`
  - [ ] `admin.review_decision_denied`
  - [ ] `developer.review_feedback_accessed`
  - [ ] `developer.review_feedback_access_denied`
- [ ] Add failing API unit tests for safe comment validation:
  - [ ] rejects bearer tokens.
  - [ ] rejects cookies.
  - [ ] rejects API keys.
  - [ ] rejects passwords.
  - [ ] rejects OAuth authorization codes.
  - [ ] rejects endpoint URLs in developer-visible comments.
  - [ ] accepts safe change-request text.
- [ ] Implement shared review DTO and comment scrubber in `apps/api/src/admin/admin-review-workflow-service.ts`.
- [ ] Add OpenAPI schema placeholders in `apps/api/src/openapi/http-schemas.ts` for review queue/detail/comment/checklist/decision DTOs.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts`
  - [ ] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 2.

Task 2 inline gate:

- [ ] Spec check: DTOs and validation match the admin/developer API boundary and masking requirements.
- [ ] Code-quality check: scrubbing is reusable and not duplicated across routes.
- [ ] Security review: unsafe comments are rejected before persistence and developer-visible DTOs cannot carry internal notes.
- [ ] Audit review: new event types exist and tests cover safe event names.
- [ ] Observability review: no runtime logs yet; verify safe reason codes are available for later route logging.
- [ ] Focused verification: record audit and focused API test results.

## Task 3: Admin Unified Review Queue And Detail APIs

- [ ] Add failing admin route tests for:
  - [ ] unauthenticated access returns 401.
  - [ ] `end_user` and `provider_developer` access returns 403.
  - [ ] `pine_readonly_admin` can list unified review queue.
  - [ ] `pine_readonly_admin` can read unified review detail.
  - [ ] queue includes provider submissions and MCP server submissions.
  - [ ] detail includes safe validation and tool preview summary for MCP server submissions.
  - [ ] detail omits endpoint URLs, auth refs, auth metadata, raw provider bodies, raw schemas, internal secrets, and developer-invisible comments where not applicable.
- [ ] Implement `AdminReviewWorkflowService.listQueue`.
- [ ] Implement `AdminReviewWorkflowService.getDetail`.
- [ ] Add routes:
  - [ ] `GET /admin/reviews`
  - [ ] `GET /admin/reviews/:resourceType/:resourceId`
- [ ] Add structured logs with request ID, actor user ID, resource type, resource ID, provider ID, queue count/detail result, safe reason code, and duration.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 3.

Task 3 inline gate:

- [ ] Spec check: admin queue/detail APIs match the unified review queue and evidence requirements.
- [ ] Code-quality check: routes only parse input and call services; service composes existing submission/validation/preview repositories.
- [ ] Security review: all admin authorization is server-side and safe DTO tests cover omitted secrets.
- [ ] Audit review: read-only list/detail access does not require mutation audit; document if no audit event is written for admin reads.
- [ ] Observability review: logs include request/resource/status metadata without raw comments, endpoint URLs, or auth material.
- [ ] Focused verification: record focused admin route test result.

## Task 4: Admin Comments, Checklist, And Decision APIs

- [ ] Add failing admin route tests for:
  - [ ] read-only admin cannot add comments.
  - [ ] read-only admin cannot update checklist.
  - [ ] read-only admin cannot approve/reject/request changes.
  - [ ] `pine_admin` can add internal safe comments.
  - [ ] `pine_admin` can add developer-visible safe comments.
  - [ ] `pine_admin` can request changes with developer-visible safe feedback.
  - [ ] `pine_admin` can reject standard submissions.
  - [ ] `pine_admin` can approve standard submissions when gates pass.
  - [ ] security-visible admin is required for production endpoint approval, validation override, and high-risk/restricted checklist gates.
  - [ ] unsafe comments are rejected and not persisted.
  - [ ] audit metadata includes safe IDs, decision, changed fields, and reason codes only.
- [ ] Implement `AdminReviewWorkflowService.addComment`.
- [ ] Implement `AdminReviewWorkflowService.updateChecklist`.
- [ ] Implement `AdminReviewWorkflowService.applyDecision`.
- [ ] Route decisions through existing provider/MCP review services for registry promotion and validation gates.
- [ ] Add routes:
  - [ ] `POST /admin/reviews/:resourceType/:resourceId/comments`
  - [ ] `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
  - [ ] `POST /admin/reviews/:resourceType/:resourceId/decision`
- [ ] Write audit events:
  - [ ] `admin.review_comment_added`
  - [ ] `admin.review_checklist_updated`
  - [ ] `admin.review_decision_denied`
  - [ ] existing provider/MCP review decision events.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
  - [ ] `pnpm --filter @pine-connect/api test -- admin-mcp-server-submission-route.test.ts admin-provider-submission-route.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 4.

Task 4 inline gate:

- [ ] Spec check: comments, checklist, and decisions match the Slice 41 workflow and keep existing promotion paths.
- [ ] Code-quality check: decision orchestration is in the review service; provider/MCP review services remain focused and reusable.
- [ ] Security review: RBAC, security-visible gates, unsafe comment rejection, and terminal-state checks are covered server-side.
- [ ] Audit review: mutation and denial events write safe metadata only; comment bodies are not copied to audit metadata.
- [ ] Observability review: mutation logs include request/resource/decision/reason metadata without raw comments or secrets.
- [ ] Focused verification: record focused admin route and compatibility route test results.

## Task 5: Developer-Visible Review Feedback APIs

- [ ] Add failing developer route tests for:
  - [ ] unauthenticated access returns 401.
  - [ ] `end_user` access returns 403.
  - [ ] provider developer can list review feedback for owned provider and MCP submissions.
  - [ ] provider developer can read feedback detail for owned resources.
  - [ ] provider developer cannot read unowned review feedback.
  - [ ] internal-only review events never appear in developer responses.
  - [ ] safe review comments and change-request reason codes are visible.
  - [ ] developer feedback access audit metadata contains safe IDs only.
- [ ] Implement `ReviewFeedbackService`.
- [ ] Add routes:
  - [ ] `GET /developer/reviews`
  - [ ] `GET /developer/reviews/:resourceType/:resourceId`
- [ ] Write audit events:
  - [ ] `developer.review_feedback_accessed`
  - [ ] `developer.review_feedback_access_denied`
- [ ] Add structured logs with request ID, actor user ID, provider ID, resource type, resource ID, safe status, safe reason code, and duration.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/api test -- developer-review-feedback-route.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 5.

Task 5 inline gate:

- [ ] Spec check: developer APIs expose only developer-visible feedback for owned submissions.
- [ ] Code-quality check: provider ownership is resolved in the service/repository, not UI state.
- [ ] Security review: tests cover unauthenticated, wrong role, unowned resource, and internal-comment isolation.
- [ ] Audit review: access and denied events are safe and covered.
- [ ] Observability review: logs include safe ownership/result metadata without internal notes or secrets.
- [ ] Focused verification: record focused developer route test result.

## Task 6: Web Clients And Admin Review UI

- [ ] Add failing admin API client tests for:
  - [ ] review queue parsing.
  - [ ] review detail parsing.
  - [ ] comment mutation safe error mapping.
  - [ ] checklist mutation safe error mapping.
  - [ ] decision mutation safe error mapping.
  - [ ] stripping unexpected raw endpoint/auth/provider response fields from parsed DTOs.
- [ ] Add failing admin UI tests for:
  - [ ] unified review queue renders provider and MCP submissions.
  - [ ] review detail renders validation/tool preview/checklist evidence.
  - [ ] read-only admins see read-only copy and no mutation buttons.
  - [ ] Pine admins see standard decision controls.
  - [ ] security-required gates show disabled or required reason controls when needed.
  - [ ] internal/developer-visible comment controls render safely.
  - [ ] raw endpoint URLs, auth refs, auth metadata, provider bodies, raw schemas, and secrets do not render.
- [ ] Implement admin API client methods and DTO validators.
- [ ] Add admin review queue/detail UI to `AdminRegistryOverview`.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`
- [ ] Complete the **Per-Task Inline Gate** for Task 6.

Task 6 inline gate:

- [ ] Spec check: admin UI matches queue/detail/checklist/comment/decision requirements.
- [ ] Code-quality check: DTO parsing stays in the API client; UI stays presentational and does not enforce authorization by itself.
- [ ] Security review: parsed DTOs and rendered DOM omit backend-only fields and secrets.
- [ ] Audit review: not directly applicable because the web UI calls already-audited API mutations.
- [ ] Observability review: UI surfaces safe statuses/reason codes; backend owns request logs.
- [ ] Focused verification: record focused web admin test result.

## Task 7: Web Developer Feedback UI

- [ ] Add failing developer API client tests for:
  - [ ] review feedback list parsing.
  - [ ] review feedback detail parsing.
  - [ ] safe error mapping.
  - [ ] stripping unexpected internal comments or secret-like fields.
- [ ] Add failing developer UI tests for:
  - [ ] provider submission cards show latest developer-visible review status.
  - [ ] MCP submission cards show latest developer-visible review status.
  - [ ] change-request comments render safe feedback.
  - [ ] internal review notes do not render.
  - [ ] raw endpoint/auth/provider response fields and secrets do not render.
- [ ] Implement developer API client review methods and DTO validators.
- [ ] Add developer feedback sections to existing provider/MCP submission UI.
- [ ] Run:
  - [ ] `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`
- [ ] Complete the **Per-Task Inline Gate** for Task 7.

Task 7 inline gate:

- [ ] Spec check: developer UI shows owned, developer-visible feedback only.
- [ ] Code-quality check: API client handles safe DTO parsing; portal components do not duplicate ownership checks.
- [ ] Security review: tests prove internal notes and raw secret-like fields do not render.
- [ ] Audit review: not directly applicable because the web UI calls already-audited API reads.
- [ ] Observability review: UI exposes safe review states and reason codes only.
- [ ] Focused verification: record focused web developer test result.

## Task 8: OpenAPI, Docs, Roadmap, And Final Verification

- [ ] Add/update OpenAPI schemas and generated docs for:
  - [ ] `GET /admin/reviews`
  - [ ] `GET /admin/reviews/:resourceType/:resourceId`
  - [ ] `POST /admin/reviews/:resourceType/:resourceId/comments`
  - [ ] `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
  - [ ] `POST /admin/reviews/:resourceType/:resourceId/decision`
  - [ ] `GET /developer/reviews`
  - [ ] `GET /developer/reviews/:resourceType/:resourceId`
- [ ] Update Docusaurus docs:
  - [ ] admin dashboard review queue guidance.
  - [ ] developer review feedback guidance.
  - [ ] security note for safe comments and internal-note boundaries.
- [ ] Update Phase 4 roadmap status for Slice 41.
- [ ] Update phase tracker with implemented capabilities and residual boundaries.
- [ ] Run:
  - [ ] `pnpm typecheck`
  - [ ] `pnpm lint`
  - [ ] `pnpm test`
  - [ ] `pnpm --filter @pine-connect/docs build`
  - [ ] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts`
- [ ] Complete the **Per-Task Inline Gate** for Task 8.

Task 8 inline gate:

- [ ] Spec check: docs and roadmap describe the unified queue, checklist gates, safe comments, developer-visible feedback, and residual Slice 42/43 boundaries.
- [ ] Code-quality check: generated docs use existing OpenAPI scripts; route schemas stay centralized.
- [ ] Security review: docs and schemas avoid real credentials, endpoint secrets, auth refs, auth metadata, tokens, cookies, auth codes, passwords, API keys, provider bodies, and raw schemas.
- [ ] Audit review: docs list audit events without exposing raw comment bodies or secrets.
- [ ] Observability review: docs mention safe request/resource/status logging without raw comments or backend-only details.
- [ ] Focused verification: record broad verification command results and any warnings.

## Completion Checklist

- [ ] All task gates are checked.
- [ ] Unified review queue covers provider and MCP server submissions.
- [ ] Read-only admins cannot mutate review state.
- [ ] Provider developers see only developer-visible feedback for owned submissions.
- [ ] Internal notes never appear in developer APIs or UI.
- [ ] Unsafe review comments are rejected before persistence.
- [ ] Security-visible admin is required for production-sensitive and high-risk approval gates.
- [ ] Existing provider/MCP registry promotion paths remain the only approval promotion mechanism.
- [ ] Audit events are safe and covered.
- [ ] Observability is safe and useful.
- [ ] Focused and broad verification commands pass.
- [ ] Commit only Slice 41 changes.
