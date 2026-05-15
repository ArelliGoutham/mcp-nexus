# Slice 40 Tool Discovery Preview And Review Handoff Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Implementation is inline-only for this slice unless the user changes that instruction. Treat each task as an isolated “subagent-like” unit: finish the task’s TDD loop, spec check, code-quality check, security review, audit review, observability review, and focused verification before moving to the next task.

**Goal:** Let provider developers preview sanitized MCP `tools/list` metadata for owned endpoint submissions, suggest advisory metadata, and hand sanitized preview records to Pine admins without enabling runtime tools automatically.

**Architecture:** Add preview persistence separate from live registry tables, reuse the safe provider MCP discovery client and sanitizer patterns, expose developer-owned preview/suggestion APIs, expose admin review/import APIs, and render preview evidence in developer/admin portals. Import writes into the existing admin tool review workflow with conservative defaults; Pine admins keep final runtime risk, visibility, status, and permission decisions.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Vitest, Next.js React components, OpenAPI/Docusaurus docs, existing audit/observability/config patterns.

---

## Required Process

- Work inside `.worktrees/slice-40-tool-discovery-preview` on branch `codex/slice-40-tool-discovery-preview`.
- Follow `docs/engineering/agent-development-process.md`.
- Use TDD for every behavior change: write failing tests first, run them red, implement minimal code, run green, then refactor.
- Do not use subagents for this slice. Perform the same checks inline after each task.
- Do not hardcode changing environment values. Tool preview size limits and allowed preview-without-validation behavior must come from config.
- Do not store endpoint URLs, auth config refs, auth metadata values, tokens, cookies, auth codes, API keys, passwords, OAuth client secrets, raw HTTP headers, provider response bodies, or raw rejected schemas in preview tables, audit metadata, logs, UI, or docs.
- Developer suggestions are advisory only. They must never mutate runtime `mcp_tools` rows directly.
- Every task is complete only after its own task gate below is checked.

## Per-Task Inline Gate

Every task must end with these completed checks before the next task starts:

- [ ] **Spec check:** Compare the task output against `docs/superpowers/specs/2026-05-14-slice-40-tool-discovery-preview-and-review-handoff-design.md` and the Phase 4 roadmap.
- [ ] **Code-quality check:** Confirm route handlers stay thin, business logic lives in services/repositories, exported types have useful names, and no unrelated refactors were introduced.
- [ ] **Security review:** Confirm ownership/RBAC is server-side and secrets/raw provider data cannot reach safe reads, UI, logs, or audit metadata.
- [ ] **Audit review:** Confirm audit-eligible behavior writes safe events or explicitly record why audit is not applicable.
- [ ] **Observability review:** Confirm request IDs, run IDs, safe status, counts, and safe failure codes are logged where operationally useful without raw schemas or secrets.
- [ ] **Focused verification:** Run the task-specific commands listed in that task and record the result.

## Files

Create:

- `packages/db/src/migrations/0016_create_mcp_tool_preview_runs.ts`
- `packages/db/src/developer/kysely-mcp-tool-preview-repository.ts`
- `packages/db/src/__tests__/mcp-tool-preview-repository.test.ts`
- `apps/api/src/developer/mcp-tool-preview-sanitizer.ts`
- `apps/api/src/developer/mcp-tool-preview-service.ts`
- `apps/api/src/admin/admin-mcp-tool-preview-import-service.ts`
- `apps/api/src/__tests__/developer-mcp-tool-preview-route.test.ts`
- `apps/api/src/__tests__/admin-mcp-tool-preview-route.test.ts`

Modify:

- `packages/db/src/database.ts`
- `packages/db/src/migrator.ts`
- `packages/db/src/index.ts`
- `packages/db/src/__tests__/migration-provider.test.ts`
- `packages/config/src/config-schema.ts`
- `packages/config/src/__tests__/config-schema.test.ts`
- `.env.example`
- `packages/audit/src/audit-schemas.ts`
- `apps/api/src/runtime/api-service-factory.ts`
- `apps/api/src/developer/developer-route.ts`
- `apps/api/src/routes/admin-route.ts`
- `apps/api/src/openapi/http-schemas.ts`
- `apps/api/src/admin/admin-tool-discovery-service.ts`
- `apps/web/src/lib/developer-api-client.ts`
- `apps/web/src/lib/developer-api-client.test.ts`
- `apps/web/src/lib/admin-api-client.ts`
- `apps/web/src/lib/admin-api-client.test.ts`
- `apps/web/src/components/developer/developer-portal-view.tsx`
- `apps/web/src/components/developer/developer-portal-view.test.tsx`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- `apps/docs/docs/developer-guide/provider-developer-membership.md`
- `apps/docs/docs/operations/admin-dashboard.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Task 1: Preview Persistence Model

- [x] Add a failing migration-provider test expecting `0016_create_mcp_tool_preview_runs`.
- [x] Add failing repository tests for:
  - [x] creating a preview run for an owned endpoint submission.
  - [x] inserting sanitized preview items with schema fingerprints.
  - [x] listing preview runs/items/suggestions for a developer-owned submission.
  - [x] denying developer reads for unowned submissions.
  - [x] listing preview runs/items/suggestions for admin review.
  - [x] upserting developer suggestions for owned preview items.
  - [x] marking preview runs imported after admin handoff.
  - [x] proving safe reads do not return endpoint URL, auth config ref, auth metadata, provider response bodies, raw rejected content, or secrets.
- [x] Add `0016_create_mcp_tool_preview_runs.ts` with:
  - [x] `mcp_tool_preview_runs`
  - [x] `mcp_tool_preview_items`
  - [x] `mcp_tool_preview_suggestions`
  - [x] uniqueness on preview item native/wire name per run.
  - [x] FK cascade from submissions/endpoints to preview runs.
- [x] Add table types to `PineDatabase`.
- [x] Add `KyselyMcpToolPreviewRepository`.
- [x] Export repository and safe read/input types from `@pine-connect/db`.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 1.

Task 1 inline gate:

- [x] Spec check: persistence tables and safe read models match the Slice 40 design; request ID was added for traceability without storing endpoint/auth details.
- [x] Code-quality check: persistence logic is isolated in the DB package, route/service code is untouched, and repository methods expose focused safe read/write operations.
- [x] Security review: tests assert endpoint URLs, auth config refs, auth metadata values, raw provider bodies, and obvious secrets are absent from safe reads.
- [x] Audit review: not applicable in Task 1 because no behavior route or actor-facing mutation is exposed yet.
- [x] Observability review: not applicable in Task 1 because no runtime worker/route/log path is introduced yet; `request_id` is persisted for later service logs.
- [x] Focused verification: `pnpm --filter @pine-connect/db test -- migration-provider.test.ts` and `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts` passed.

Expected behavior:

- Preview tables are separate from live `mcp_tools`.
- Safe read DTOs include only sanitized tool names, wire names, display names, descriptions, schemas, fingerprints, masking status, safe warnings, suggestions, counts, and timestamps.
- Backend-only fields required for preview execution are resolved through validation/submission repositories, not returned through preview safe reads.

## Task 2: Config And Sanitization Boundary

- [x] Add failing config tests for tool preview limits:
  - [x] max tool count per preview run.
  - [x] max description length.
  - [x] max serialized schema bytes.
  - [x] max developer notes length.
  - [x] lower-environment preview-without-validation flag defaults to false outside local.
- [x] Add tool preview config to `PineConfig` and `.env.example`.
- [x] Extract/reuse discovery sanitizer rules from `AdminToolDiscoveryService` into `mcp-tool-preview-sanitizer.ts`.
- [x] Add failing sanitizer tests covering:
  - [x] valid `tools/list` metadata produces bounded preview items.
  - [x] duplicate native/wire names are rejected safely.
  - [x] non-object schemas are rejected or replaced with safe warning according to policy.
  - [x] oversized schemas/descriptions are truncated or rejected without storing raw content.
  - [x] bearer tokens, cookies, API keys, passwords, auth codes, and obvious PII examples are masked.
  - [x] schema fingerprints are stable for equivalent sanitized schemas.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/config test -- config-schema.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- mcp-tool-preview-sanitizer.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 2.

Task 2 inline gate:

- [x] Spec check: `toolPreview` config now covers all configured limits and local-only validation bypass behavior required by the design; sanitizer rejects non-object schemas, duplicates, oversized schemas, and masks risky content before persistence.
- [x] Code-quality check: sanitizer logic is isolated under `apps/api/src/developer`, admin discovery reuses it, config parsing stays in `@pine-connect/config`, and no route handlers were expanded.
- [x] Security review: tests assert raw tokens, bearer strings, API keys, passwords, auth codes, cookies, emails, phone-like examples, and oversized raw schema contents do not appear in sanitizer results.
- [x] Audit review: not applicable in Task 2 because this task adds pure config/sanitization functions and no actor-facing route or mutation.
- [x] Observability review: not applicable in Task 2 because no runtime service/log path is introduced; the sanitizer returns safe failure codes for later route logs.
- [x] Focused verification: `pnpm --filter @pine-connect/config test -- config-schema.test.ts`, `pnpm --filter @pine-connect/api test -- mcp-tool-preview-sanitizer.test.ts`, and `pnpm --filter @pine-connect/api test -- admin-tool-discovery-service.test.ts` passed.

Expected behavior:

- Sanitization is deterministic and reusable by developer preview and admin discovery paths.
- Sanitizer never logs or returns raw rejected schemas or descriptions.
- Limits are config-driven and documented in `.env.example`.

## Task 3: Developer Preview Service And Routes

- [x] Add failing developer route tests for:
  - [x] unauthenticated preview access returns 401.
  - [x] `end_user` preview access returns 403.
  - [x] inactive provider membership returns 403.
  - [x] developer can list preview runs for an owned submission.
  - [x] developer cannot list preview runs for an unowned submission.
  - [x] developer can request preview for an owned endpoint with current passed validation.
  - [x] preview request is denied when latest validation is missing, failed, blocked, stale, running, or queued.
  - [x] local-only preview-without-validation policy works only when config allows it.
  - [x] provider MCP `tools/list` failures return safe messages.
  - [x] route responses never include endpoint URL, auth refs, auth metadata, raw schemas rejected by sanitizer, raw provider body, headers, or secrets.
- [x] Implement `DeveloperMcpToolPreviewService`.
- [x] Add developer routes:
  - [x] `GET /developer/mcp-server-submissions/:submissionId/tool-previews`
  - [x] `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`
- [x] Wire provider MCP `listTools` through the existing router client using backend-only endpoint target details.
- [x] Write audit events:
  - [x] `developer.mcp_tool_preview_requested`
  - [x] `developer.mcp_tool_preview_access_denied`
- [x] Add structured logs with request ID, preview run ID, submission ID, endpoint submission ID, status, tool count, duration, and safe failure code.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- developer-mcp-tool-preview-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 3.

Task 3 inline gate:

- [x] Spec check: developer preview access matches the Slice 40 design and Phase 4 roadmap; preview runs require provider developer role, active membership, owned submission, editable submission/endpoint states, and fresh validation except the configured local lower-environment bypass.
- [x] Code-quality check: route handlers remain thin, preview business rules live in `DeveloperMcpToolPreviewService`, backend-only endpoint resolution is isolated in the preview repository, and service factory wiring uses explicit typed surfaces.
- [x] Security review: tests cover unauthenticated, `end_user`, inactive membership, unowned submission, missing/failed/blocked/running/queued/stale validation, and provider failure paths; safe responses and audit calls do not include endpoint URLs, auth refs, auth metadata, raw provider bodies, headers, or secrets.
- [x] Audit review: preview requests write `developer.mcp_tool_preview_requested`; role/membership/validation denials write `developer.mcp_tool_preview_access_denied` with safe IDs and reasons only.
- [x] Observability review: preview routes log request ID, preview run ID where available, submission ID, endpoint submission ID, status, tool count, duration, and safe failure code without raw schemas or backend auth details.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- developer-mcp-tool-preview-route.test.ts` passed after regenerating OpenAPI docs with `pnpm docs:openapi`; `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts` passed; `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts` passed.

Expected behavior:

- Ownership is resolved server-side through active provider developer memberships.
- Developers can preview sanitized tools but cannot enable, classify, or expose runtime tools.
- Preview request queueing is not required in Slice 40; the service may run synchronously with configured timeout because Slice 39 already validated endpoint reachability and protocol behavior.

## Task 4: Developer Suggestions

- [x] Add failing developer route tests for:
  - [x] developer can update suggestions for an owned preview item.
  - [x] developer cannot update suggestions for an unowned preview item.
  - [x] developer cannot update suggestions after the MCP server submission is approved or rejected.
  - [x] invalid category/risk/default permission values fail safely.
  - [x] suggestions are advisory and do not mutate live `mcp_tools`.
  - [x] audit metadata contains changed field names only, not raw developer notes.
- [x] Add route:
  - [x] `PATCH /developer/tool-preview-items/:previewItemId/suggestion`
- [x] Add Zod schema for suggestion updates.
- [x] Add audit event:
  - [x] `developer.mcp_tool_preview_suggestion_updated`
- [ ] Run:
  - [x] `pnpm --filter @pine-connect/api test -- developer-mcp-tool-preview-route.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 4.

Task 4 inline gate:

- [x] Spec check: advisory suggestion updates match the Slice 40 design; developers can edit owned preview item suggestions while submitted/editable, terminal submissions are denied, and no suggestion path mutates live runtime `mcp_tools`.
- [x] Code-quality check: route parsing is thin, suggestion authorization/audit logic lives in `DeveloperMcpToolPreviewService`, and persistence ownership/non-terminal enforcement lives in `KyselyMcpToolPreviewRepository`.
- [x] Security review: server-side role, active membership, preview item ownership, and submission status checks are enforced; invalid enum values return safe 400 responses; developer notes are not copied into audit metadata or logs.
- [x] Audit review: successful updates write `developer.mcp_tool_preview_suggestion_updated` with safe IDs and `changedFields` only; denied updates reuse the preview denial audit path with safe reason codes.
- [x] Observability review: suggestion updates carry `requestId` through the service and audit event for traceability; no raw notes, schemas, endpoint URLs, auth refs, or provider payloads are logged.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- developer-mcp-tool-preview-route.test.ts`, `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts`, and `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts` passed.

Expected behavior:

- Suggestions can include display name, description, category slug, risk level, default permission, and developer notes within configured size limits.
- Suggestions are visible to admins as advisory fields only.

## Task 5: Admin Preview Review And Import Handoff

- [x] Add failing admin route/service tests for:
  - [x] read-only admin can list preview evidence and suggestions.
  - [x] non-admin cannot list preview evidence.
  - [x] `pine_admin` can import clean/accepted preview items into existing tool review records with draft/hidden/ask-user defaults.
  - [x] standard admin cannot import rejected preview items.
  - [x] security-visible admin is required for high-risk/restricted suggested risk imports where policy requires it.
  - [x] import does not auto-enable runtime tools.
  - [x] import audit metadata includes counts and safe IDs only.
  - [x] import denial audit metadata is safe.
- [x] Implement `AdminMcpToolPreviewImportService`.
- [x] Add admin routes:
  - [x] `GET /admin/mcp-server-submissions/:submissionId/tool-previews`
  - [x] `POST /admin/tool-preview-runs/:previewRunId/import`
- [x] Reuse existing registry `recordDiscoveredMcpTools` / admin tool discovery workflow for the final handoff.
- [x] Add audit events:
  - [x] `admin.mcp_tool_preview_imported`
  - [x] `admin.mcp_tool_preview_import_denied`
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- admin-mcp-tool-preview-route.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- admin-tool-discovery-service.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 5.

Task 5 inline gate:

- [x] Spec check: admin preview review and import handoff matches the Slice 40 design; admin APIs list safe evidence, import sanitized accepted preview items through the existing registry discovery handoff, and keep runtime status/risk/default permission/final exposure decisions under Pine admin review.
- [x] Code-quality check: admin routes remain thin, import decisions live in `AdminMcpToolPreviewImportService`, safe import target resolution lives in `KyselyMcpToolPreviewRepository`, and no unrelated registry or runtime control refactor was introduced.
- [x] Security review: admin RBAC is server-side; non-admin access is denied; high-risk/restricted suggestions require security visibility; rejected preview items cannot be imported; admin DTOs omit raw developer notes and never expose endpoint URLs, auth refs, auth metadata, raw provider payloads, or secrets.
- [x] Audit review: successful imports write `admin.mcp_tool_preview_imported`; denied imports write `admin.mcp_tool_preview_import_denied`; metadata contains safe IDs, slugs, counts, and reason codes only.
- [x] Observability review: import/list paths carry request IDs and safe run/submission IDs through service/audit paths; no raw schemas, provider responses, endpoint URLs, or auth material are logged.
- [x] Focused verification: `pnpm --filter @pine-connect/api test -- admin-mcp-tool-preview-route.test.ts`, `pnpm --filter @pine-connect/api test -- admin-mcp-tool-preview-route.test.ts developer-mcp-tool-preview-route.test.ts openapi-generation.test.ts`, `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts`, and `pnpm --filter @pine-connect/audit test -- audit-schemas.test.ts` passed.

Expected behavior:

- Admin import creates or updates reviewable tool metadata but keeps conservative defaults.
- Pine admins retain final status, risk, default permission, default visibility, and runtime exposure decisions.

## Task 6: Web API Clients And Developer UI

- [x] Add failing developer API client tests for preview list, preview request, suggestion update, and safe error mapping.
- [x] Add failing developer portal tests for:
  - [x] validation page shows tool preview availability after a passed validation.
  - [x] preview section renders sanitized tool names, descriptions, schemas, masking status, warnings, and fingerprints.
  - [x] suggestion form submits advisory metadata.
  - [x] preview and suggestion errors are safe.
  - [x] raw endpoint URLs, auth refs, auth metadata, provider body, raw secret examples, tokens, cookies, passwords, auth codes, and API keys do not render.
- [x] Implement developer API client DTO validators.
- [x] Add developer portal preview/suggestion UI.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`
- [x] Complete the **Per-Task Inline Gate** for Task 6.

Task 6 inline gate:

- [x] Spec check: developer UI now exposes the Slice 40 preview workflow only after safe validation context, renders sanitized preview evidence, and keeps developer suggestions advisory through the preview suggestion API.
- [x] Code-quality check: API DTO validation stays in `developer-api-client.ts`, React state/loading remains localized to `DeveloperValidationSection`, and no unrelated portal sections were refactored.
- [x] Security review: component and client tests assert endpoint URLs, auth refs, auth metadata, raw provider payloads, tokens, passwords, API keys, and raw secret examples do not survive into parsed DTOs or rendered DOM.
- [x] Audit review: not directly applicable in Task 6 because web UI calls already-audited API mutations; no client-side audit writer exists.
- [x] Observability review: UI surfaces safe preview statuses, request completion messages, counts, fingerprints, masking status, and safe failure text without raw schemas beyond sanitized DTOs or backend-only auth material.
- [x] Focused verification: `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx` passed.

Expected behavior:

- Developer UI is driven only by safe API DTOs.
- Developers can understand discovered tool shape and provide suggestions without seeing backend-only endpoint/auth details.

## Task 7: Admin UI Review Handoff

- [x] Add failing admin API client tests for preview evidence list and import action.
- [x] Add failing admin UI tests for:
  - [x] MCP server submission review shows preview runs/items/suggestions.
  - [x] import action is visible only for admin users with mutation capability.
  - [x] imported preview status renders.
  - [x] runtime controls remain separate from preview suggestions.
  - [x] raw schemas beyond safe sanitized DTOs, endpoint URLs, auth refs, auth metadata, raw provider bodies, and secrets do not render.
- [x] Implement admin API client DTO validators.
- [x] Add admin review/import UI.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`
- [x] Complete the **Per-Task Inline Gate** for Task 7.

Task 7 inline gate:

- [x] Spec check: admin review handoff matches the Slice 40 design; admins can load sanitized preview evidence, inspect advisory developer suggestions, and import completed preview runs into the existing admin tool review surface without creating a second runtime control plane.
- [x] Code-quality check: DTO validation/safe mapping stays in `admin-api-client.ts`, review rendering is localized to the MCP server submission queue, route business logic remains server-side, and no unrelated dashboard sections were refactored.
- [x] Security review: import visibility is driven by server-resolved `canMutateRegistry`, read-only admins can only inspect evidence, admin safe mappers strip endpoint URLs/auth refs/provider payload fields, and tests assert secrets/raw provider data are absent from client results and rendered DOM.
- [x] Audit review: UI does not write audit events directly; import/list calls use the already-audited admin preview APIs from Task 5, and Task 7 avoids adding unaudited client-side bypasses.
- [x] Observability review: UI surfaces safe preview status, run counts, masking status, warnings, fingerprints, imported status, and safe error messages while leaving request IDs/server logs to the backend API path added in Task 5.
- [x] Focused verification: `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx` passed.

Expected behavior:

- Admins can view provider suggestions and import sanitized items into existing review controls.
- Preview evidence does not become a second runtime control surface.

## Task 8: OpenAPI, Docs, Roadmap, And Final Verification

- [x] Add/update OpenAPI schemas for developer/admin preview DTOs and mutation bodies.
- [x] Update Docusaurus docs:
  - [x] developer onboarding preview guidance.
  - [x] admin dashboard review/import guidance.
  - [x] security note that preview schemas are sanitized and advisory.
- [x] Update Phase 4 roadmap status for Slice 40.
- [x] Update phase tracker with implemented capabilities and residual boundaries.
- [x] Run:
  - [x] `pnpm typecheck`
  - [x] `pnpm lint`
  - [x] `pnpm test`
  - [x] `pnpm --filter @pine-connect/docs build`
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts`
- [x] Complete the **Per-Task Inline Gate** for Task 8.

Task 8 inline gate:

- [x] Spec check: generated OpenAPI, developer docs, admin docs, the Phase 4 roadmap, and the product tracker document safe developer preview, advisory suggestions, admin import handoff, and the residual Slice 41/provider-auth boundary.
- [x] Code-quality check: preview response schemas are centralized in `apps/api/src/openapi/http-schemas.ts`, route handlers stay thin, generated docs are produced through the existing OpenAPI pipeline, and follow-up fixes were limited to exact-optional route typing and a stale time-sensitive test fixture.
- [x] Security review: generated docs and schemas expose sanitized DTOs only; no endpoint URL, auth config ref, auth metadata, raw provider response, token, cookie, auth code, API key, password, or raw rejected schema is added to preview safe surfaces.
- [x] Audit review: docs and API schema coverage include `developer.mcp_tool_preview_requested`, `developer.mcp_tool_preview_access_denied`, `developer.mcp_tool_preview_suggestion_updated`, `admin.mcp_tool_preview_imported`, and `admin.mcp_tool_preview_import_denied`; Task 8 adds no unaudited runtime behavior.
- [x] Observability review: docs/API surfaces include safe statuses, counts, request IDs, run IDs, schema fingerprints, masking status, and safe failure codes; generated docs avoid raw schemas beyond sanitized DTOs and avoid backend-only auth material.
- [x] Focused verification: `pnpm --filter @pine-connect/api exec vitest run src/__tests__/openapi-generation.test.ts`, `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-tool-preview-repository.test.ts`, `pnpm typecheck`, `pnpm lint`, `pnpm --filter @pine-connect/docs build`, focused API route/factory checks, and `pnpm test` passed. Docs build emitted only existing generated-doc/CSS minimizer warnings.

Expected behavior:

- Generated API docs include safe preview endpoints.
- Docs avoid real credentials, provider secrets, raw callback state, raw schemas, and raw provider responses.
- The branch is ready for focused merge after final verification.

## Completion Checklist

- [x] All task gates are checked.
- [x] No preview code stores or displays raw provider response bodies or secrets.
- [x] Developers can preview/suggest only for owned submissions.
- [x] Developers cannot enable tools for users.
- [x] Pine admins retain final risk/status/permission/visibility decisions.
- [x] Audit events are safe and covered.
- [x] Observability is safe and useful.
- [x] Focused and broad verification commands pass.
- [x] Commit only Slice 40 changes.
