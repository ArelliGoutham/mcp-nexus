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

- [x] Add failing migration-provider test expecting `0017_create_submission_review_workflow`.
- [x] Add failing repository tests for:
  - [x] creating append-only review events for provider submissions.
  - [x] creating append-only review events for MCP server submissions.
  - [x] upserting current checklist state.
  - [x] listing review queue summaries sorted by latest activity.
  - [x] reading admin review detail with internal and developer-visible events.
  - [x] reading developer-visible events for owned resources only.
  - [x] denying developer-visible reads for unowned resources.
  - [x] proving safe reads never return endpoint URLs, auth config refs, auth metadata, raw provider bodies, raw rejected schemas, or secrets.
- [x] Add `0017_create_submission_review_workflow.ts` with:
  - [x] `submission_review_events`
  - [x] `submission_review_checklists`
  - [x] resource type checks for `provider_submission` and `mcp_server_submission`.
  - [x] visibility checks for `internal` and `developer_visible`.
  - [x] indexes for resource lookup, provider lookup, visibility lookup, and latest activity ordering.
- [x] Add table types to `PineDatabase`.
- [x] Add `KyselySubmissionReviewRepository`.
- [x] Export repository and safe read/input types from `@pine-connect/db`.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 1.

Task 1 inline gate:

- [x] Spec check: persistence supports unified queue, review events, checklist state, admin detail, and developer-visible feedback from the design.
- [x] Code-quality check: persistence logic is isolated in the DB package; repository methods expose safe, focused operations.
- [x] Security review: tests prove safe reads omit secrets, endpoint/auth internals, internal-only notes from developer-visible DTOs, and raw provider data.
- [x] Audit review: not applicable in Task 1 because no actor-facing route or mutation is exposed yet.
- [x] Observability review: not applicable in Task 1 because no runtime route/log path is introduced yet.
- [x] Focused verification: `pnpm --filter @pine-connect/db test -- migration-provider.test.ts` passed with 9 files / 20 tests; `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts` passed with 23 files / 119 tests. Additional DB `typecheck` and `lint` passed.

## Task 2: Safe Review DTOs, Comment Scrubbing, And Audit Events

- [x] Add failing audit schema tests for:
  - [x] `admin.review_comment_added`
  - [x] `admin.review_checklist_updated`
  - [x] `admin.review_decision_denied`
  - [x] `developer.review_feedback_accessed`
  - [x] `developer.review_feedback_access_denied`
- [x] Add failing API unit tests for safe comment validation:
  - [x] rejects bearer tokens.
  - [x] rejects cookies.
  - [x] rejects API keys.
  - [x] rejects passwords.
  - [x] rejects OAuth authorization codes.
  - [x] rejects endpoint URLs in developer-visible comments.
  - [x] accepts safe change-request text.
- [x] Implement shared review DTO and comment scrubber in `apps/api/src/admin/admin-review-workflow-service.ts`.
- [x] Add OpenAPI schema placeholders in `apps/api/src/openapi/http-schemas.ts` for review queue/detail/comment/checklist/decision DTOs.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 2.

Task 2 inline gate:

- [x] Spec check: DTOs and validation match the admin/developer API boundary and masking requirements.
- [x] Code-quality check: scrubbing is reusable and not duplicated across routes.
- [x] Security review: unsafe comments are rejected before persistence and developer-visible DTOs cannot carry internal notes.
- [x] Audit review: new event types exist and tests cover safe event names.
- [x] Observability review: no runtime logs yet; safe denial reason codes are returned for later route logging.
- [x] Focused verification: `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts` passed with 5 files / 146 tests; `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts` passed with 42 files / 545 tests. Additional audit/API lint and typecheck passed.

## Task 3: Admin Unified Review Queue And Detail APIs

- [x] Add failing admin route tests for:
  - [x] unauthenticated access returns 401.
  - [x] `end_user` and `provider_developer` access returns 403.
  - [x] `pine_readonly_admin` can list unified review queue.
  - [x] `pine_readonly_admin` can read unified review detail.
  - [x] queue includes provider submissions and MCP server submissions.
  - [x] detail includes safe validation and tool preview summary for MCP server submissions.
  - [x] detail omits endpoint URLs, auth refs, auth metadata, raw provider bodies, raw schemas, internal secrets, and developer-invisible comments where not applicable.
- [x] Implement `AdminReviewWorkflowService.listQueue`.
- [x] Implement `AdminReviewWorkflowService.getDetail`.
- [x] Add routes:
  - [x] `GET /admin/reviews`
  - [x] `GET /admin/reviews/:resourceType/:resourceId`
- [x] Add structured logs with request ID, actor user ID, resource type, resource ID, provider ID, queue count/detail result, safe reason code, and duration.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 3.

Task 3 inline gate:

- [x] Spec check: admin queue/detail APIs match the unified review queue and evidence requirements.
- [x] Code-quality check: routes parse input, authorize, log safe status, and call `AdminReviewWorkflowService`; DTO and metadata scrubbing remain in the service.
- [x] Security review: all admin authorization is server-side and safe DTO tests cover omitted endpoint URLs, auth refs, auth metadata, raw provider bodies, raw schemas, and secrets.
- [x] Audit review: read-only list/detail access does not require mutation audit; no audit event is written for admin reads.
- [x] Observability review: logs include request ID, actor user ID, resource type, resource ID, provider ID where available, queue count/detail result, reason codes, and duration without raw comments, endpoint URLs, or auth material.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts` passed with 42 files / 550 tests after regenerating `apps/docs/static/openapi/pine-connect-api.json`. Additional API `typecheck` and `lint` passed.

## Task 4: Admin Comments, Checklist, And Decision APIs

- [x] Add failing admin route tests for:
  - [x] read-only admin cannot add comments.
  - [x] read-only admin cannot update checklist.
  - [x] read-only admin cannot approve/reject/request changes.
  - [x] `pine_admin` can add internal safe comments.
  - [x] `pine_admin` can add developer-visible safe comments.
  - [x] `pine_admin` can request changes with developer-visible safe feedback.
  - [x] `pine_admin` can reject standard submissions.
  - [x] `pine_admin` can approve standard submissions when gates pass.
  - [x] security-visible admin is required for production endpoint approval, validation override, and high-risk/restricted checklist gates.
  - [x] unsafe comments are rejected and not persisted.
  - [x] audit metadata includes safe IDs, decision, changed fields, and reason codes only.
- [x] Implement `AdminReviewWorkflowService.addComment`.
- [x] Implement `AdminReviewWorkflowService.updateChecklist`.
- [x] Implement `AdminReviewWorkflowService.applyDecision`.
- [x] Route decisions through existing provider/MCP review services for registry promotion and validation gates.
- [x] Add routes:
  - [x] `POST /admin/reviews/:resourceType/:resourceId/comments`
  - [x] `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
  - [x] `POST /admin/reviews/:resourceType/:resourceId/decision`
- [x] Write audit events:
  - [x] `admin.review_comment_added`
  - [x] `admin.review_checklist_updated`
  - [x] `admin.review_decision_denied`
  - [x] existing provider/MCP review decision events.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- admin-mcp-server-submission-route.test.ts admin-provider-submission-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 4.

Task 4 inline gate:

- [x] Spec check: comments, checklist, and decisions match the Slice 41 workflow and keep existing provider/MCP promotion paths.
- [x] Code-quality check: decision orchestration is in `AdminReviewWorkflowService`; provider/MCP review services remain focused and reusable.
- [x] Security review: RBAC checks are server-side, unsafe comments are rejected before persistence, current admin access enforces security-visible gate decisions, and existing provider/MCP services retain terminal-state checks.
- [x] Audit review: mutation and denial events write safe metadata only; tests assert review comments are not copied into audit metadata.
- [x] Observability review: mutation logs include request/resource/decision/reason metadata without raw comments or secrets.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts` passed with 42 files / 561 tests; `pnpm --filter @pine-connect/api test -- admin-review-workflow-route.test.ts admin-mcp-server-submission-route.test.ts admin-provider-submission-route.test.ts` passed with 42 files / 561 tests; `pnpm --filter @pine-connect/api typecheck` passed; `pnpm --filter @pine-connect/api lint` passed.

## Task 5: Developer-Visible Review Feedback APIs

- [x] Add failing developer route tests for:
  - [x] unauthenticated access returns 401.
  - [x] `end_user` access returns 403.
  - [x] provider developer can list review feedback for owned provider and MCP submissions.
  - [x] provider developer can read feedback detail for owned resources.
  - [x] provider developer cannot read unowned review feedback.
  - [x] internal-only review events never appear in developer responses.
  - [x] safe review comments and change-request reason codes are visible.
  - [x] developer feedback access audit metadata contains safe IDs only.
- [x] Implement `ReviewFeedbackService`.
- [x] Add routes:
  - [x] `GET /developer/reviews`
  - [x] `GET /developer/reviews/:resourceType/:resourceId`
- [x] Write audit events:
  - [x] `developer.review_feedback_accessed`
  - [x] `developer.review_feedback_access_denied`
- [x] Add structured logs with request ID, actor user ID, provider ID, resource type, resource ID, safe status, safe reason code, and duration.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- developer-review-feedback-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 5.

Task 5 inline gate:

- [x] Spec check: developer APIs expose only developer-visible feedback for owned submissions through `GET /developer/reviews` and `GET /developer/reviews/:resourceType/:resourceId`.
- [x] Code-quality check: provider ownership is resolved through `submissionReviewRepository.getDeveloperDetail` / `listDeveloperFeedbackForUser`; UI state is not trusted.
- [x] Security review: tests cover unauthenticated, wrong role, unowned resource, and internal-comment isolation; response metadata is sanitized again at the service boundary.
- [x] Audit review: `developer.review_feedback_accessed` and `developer.review_feedback_access_denied` are covered with safe IDs, safe reason codes, and no comment bodies.
- [x] Observability review: route logs include request ID, actor user ID, scope/resource IDs, safe status/reason, event counts, provider IDs, and duration only.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- developer-review-feedback-route.test.ts` passed with 43 files / 566 tests after OpenAPI regeneration.
- [x] Type/lint verification: `pnpm --filter @pine-connect/api typecheck` and `pnpm --filter @pine-connect/api lint` passed.

## Task 6: Web Clients And Admin Review UI

- [x] Add failing admin API client tests for:
  - [x] review queue parsing.
  - [x] review detail parsing.
  - [x] comment mutation safe error mapping.
  - [x] checklist mutation safe error mapping.
  - [x] decision mutation safe error mapping.
  - [x] stripping unexpected raw endpoint/auth/provider response fields from parsed DTOs.
- [x] Add failing admin UI tests for:
  - [x] unified review queue renders provider and MCP submissions.
  - [x] review detail renders validation/tool preview/checklist evidence.
  - [x] read-only admins see read-only copy and no mutation buttons.
  - [x] Pine admins see standard decision controls.
  - [x] security-required gates show disabled or required reason controls when needed.
  - [x] internal/developer-visible comment controls render safely.
  - [x] raw endpoint URLs, auth refs, auth metadata, provider bodies, raw schemas, and secrets do not render.
- [x] Implement admin API client methods and DTO validators.
- [x] Add admin review queue/detail UI to `AdminRegistryOverview`.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`
- [x] Complete the **Per-Task Inline Gate** for Task 6.

Task 6 inline gate:

- [x] Spec check: admin UI matches queue/detail/checklist/comment/decision requirements.
  Evidence: `AdminRegistryOverview` renders the unified provider/MCP queue, safe detail events, checklist gates, comment controls, checklist update control, and decision controls from `/admin/reviews`.
- [x] Code-quality check: DTO parsing stays in the API client; UI stays presentational and does not enforce authorization by itself.
  Evidence: `admin-api-client.ts` owns the review DTO validators and safe reconstructors; UI uses capability flags from `/admin/session`.
- [x] Security review: parsed DTOs and rendered DOM omit backend-only fields and secrets.
  Evidence: client/UI tests inject raw endpoint URLs, auth refs, auth metadata, provider bodies, and secrets and assert they do not render.
- [x] Audit review: not directly applicable because the web UI calls already-audited API mutations.
  Evidence: UI mutations call comment/checklist/decision API routes; backend Task 4 route tests cover audit writes.
- [x] Observability review: UI surfaces safe statuses/reason codes; backend owns request logs.
  Evidence: UI renders safe checklist, evidence, event status, reason code, and safe mutation/load errors only.
- [x] Focused verification: record focused web admin test result.
  Evidence: `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx` -> 23 files, 197 tests passed. `pnpm --filter @pine-connect/web typecheck` passed. `pnpm --filter @pine-connect/web lint` passed.

## Task 7: Web Developer Feedback UI

- [x] Add failing developer API client tests for:
  - [x] review feedback list parsing.
  - [x] review feedback detail parsing.
  - [x] safe error mapping.
  - [x] stripping unexpected internal comments or secret-like fields.
- [x] Add failing developer UI tests for:
  - [x] provider submission cards show latest developer-visible review status.
  - [x] MCP submission cards show latest developer-visible review status.
  - [x] change-request comments render safe feedback.
  - [x] internal review notes do not render.
  - [x] raw endpoint/auth/provider response fields and secrets do not render.
- [x] Implement developer API client review methods and DTO validators.
- [x] Add developer feedback sections to existing provider/MCP submission UI.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`
- [x] Complete the **Per-Task Inline Gate** for Task 7.

Task 7 inline gate:

- [x] Spec check: developer portal surfaces owned, developer-visible review feedback for provider and MCP submissions.
  Evidence: submission cards render latest review status, validation/tool-preview summary, checklist status, and developer-visible review events from `/developer/reviews`.
- [x] Code-quality check: API client handles safe DTO parsing; portal components do not duplicate ownership checks.
  Evidence: `developer-api-client.ts` validates and reconstructs safe review DTOs while `DeveloperSubmissionsSection` only maps review details by resource key and renders the feedback panel.
- [x] Security review: tests prove internal notes and raw secret-like fields do not render.
  Evidence: client/UI tests inject internal notes, endpoint URLs, auth refs, auth metadata, provider response values, token-like fields, and secret-like metadata and assert they are not rendered.
- [x] Audit review: not directly applicable because the web UI calls already-audited API reads.
  Evidence: no new mutation or server audit path changed in Task 7.
- [x] Observability review: UI exposes safe review states and reason codes only.
  Evidence: UI renders safe review status, validation/tool-preview status, checklist status, safe messages, and safe load errors without raw backend-only metadata.
- [x] Focused verification: record focused web developer test result.
  Evidence: red checks failed first for missing `listDeveloperReviewFeedback` / `getDeveloperReviewFeedback` and missing feedback UI. `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx` passed with 23 files / 203 tests; `pnpm --filter @pine-connect/web typecheck` passed; `pnpm --filter @pine-connect/web lint` passed.

## Task 8: OpenAPI, Docs, Roadmap, And Final Verification

- [x] Add/update OpenAPI schemas and generated docs for:
  - [x] `GET /admin/reviews`
  - [x] `GET /admin/reviews/:resourceType/:resourceId`
  - [x] `POST /admin/reviews/:resourceType/:resourceId/comments`
  - [x] `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
  - [x] `POST /admin/reviews/:resourceType/:resourceId/decision`
  - [x] `GET /developer/reviews`
  - [x] `GET /developer/reviews/:resourceType/:resourceId`
- [x] Update Docusaurus docs:
  - [x] admin dashboard review queue guidance.
  - [x] developer review feedback guidance.
  - [x] security note for safe comments and internal-note boundaries.
- [x] Update Phase 4 roadmap status for Slice 41.
- [x] Update phase tracker with implemented capabilities and residual boundaries.
- [x] Run:
  - [x] `pnpm typecheck`
  - [x] `pnpm lint`
  - [x] `pnpm test`
  - [x] `pnpm --filter @pine-connect/docs build`
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 8.

Task 8 inline gate:

- [x] Spec check: docs and roadmap describe the unified queue, checklist gates, safe comments, developer-visible feedback, and residual Slice 42/43 boundaries.
  Evidence: admin docs describe unified review APIs, safe comments, checklist gates, RBAC, audit, and logs; developer docs describe owned developer-visible feedback; roadmap marks Slice 41 complete and keeps release-gate/operator-owned work explicit.
- [x] Code-quality check: generated docs use existing OpenAPI scripts; route schemas stay centralized.
  Evidence: `pnpm docs:openapi` regenerated OpenAPI JSON and Docusaurus API docs from `apps/api/src/openapi/http-schemas.ts` and route schemas; no ad hoc generated API docs were hand-written.
- [x] Security review: docs and schemas avoid real credentials, endpoint secrets, auth refs, auth metadata, tokens, cookies, auth codes, passwords, API keys, provider bodies, and raw schemas.
  Evidence: admin/developer docs explicitly document the secret boundary and generated schemas use safe DTOs; no real credential material was added.
- [x] Audit review: docs list audit events without exposing raw comment bodies or secrets.
  Evidence: docs describe masked review audit metadata, safe IDs, changed fields, decisions, and reason codes, and explicitly state raw comment bodies and secret-like fields are excluded.
- [x] Observability review: docs mention safe request/resource/status logging without raw comments or backend-only details.
  Evidence: admin docs describe request ID, actor ID, resource type, resource ID, safe status, safe reason code, and duration logging while excluding raw comments and backend-only provider/auth details.
- [x] Focused verification: record broad verification command results and any warnings.
  Evidence: `pnpm docs:openapi` passed; `pnpm typecheck` passed; `pnpm lint` passed; `pnpm test` passed with root smoke tests plus all workspace suites; `pnpm --filter @pine-connect/docs build` passed with non-blocking generated `SchemaTabs` and CSS minimizer warnings; `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- submission-review-repository.test.ts` passed with 23 files / 119 tests.

## Completion Checklist

- [x] All task gates are checked.
- [x] Unified review queue covers provider and MCP server submissions.
- [x] Read-only admins cannot mutate review state.
- [x] Provider developers see only developer-visible feedback for owned submissions.
- [x] Internal notes never appear in developer APIs or UI.
- [x] Unsafe review comments are rejected before persistence.
- [x] Security-visible admin is required for production-sensitive and high-risk approval gates.
- [x] Existing provider/MCP registry promotion paths remain the only approval promotion mechanism.
- [x] Audit events are safe and covered.
- [x] Observability is safe and useful.
- [x] Focused and broad verification commands pass.
- [x] Commit only Slice 41 changes.
