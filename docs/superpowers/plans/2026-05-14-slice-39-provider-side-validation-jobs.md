# Slice 39 Provider-Side Validation Jobs Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`. Implementation is running in the Slice 39 isolated worktree with inline implementation only unless the user changes that instruction. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let provider developers run safe asynchronous validation against owned MCP endpoint submissions before Pine approval, and make validation evidence visible to developers and Pine admins.

**Architecture:** Add persisted validation run/check tables, a validation repository/service, a queue abstraction with Redis/BullMQ adapter for deployable environments, a safe validation client for reachability/MCP/OAuth metadata checks, developer/admin APIs, UI evidence surfaces, and an approval gate in MCP server submission review. Queue payloads carry only validation run IDs; raw endpoint details stay backend-only and provider responses are never stored.

**Tech Stack:** TypeScript, Fastify, Zod, Kysely/PostgreSQL, Redis/BullMQ, Vitest, Next.js React components, OpenAPI/Docusaurus docs, existing audit/observability/config patterns.

---

## Required Process

- Follow `docs/engineering/agent-development-process.md`.
- Use TDD: write failing tests first, confirm red, implement, confirm green.
- Keep implementation inside the Slice 39 worktree until merge.
- Do not hardcode changing environment values. Queue names, worker concurrency, validation timeout, retry counts, and validation staleness thresholds must come from config.
- Do not store provider secrets, endpoint URLs, auth refs, tokens, cookies, auth codes, API keys, passwords, OAuth client secrets, raw OAuth metadata, raw HTTP headers, request bodies, or provider response bodies in validation runs, checks, audit metadata, logs, UI, or generated docs.
- Use focused verification after each task, then broader verification before merge.
- Every task is complete only after recording its own spec, audit,
  observability, security, code-quality, and verification checkpoint. Do not
  defer those reviews to the end of the slice.

## Files

Create:

- `packages/db/src/migrations/0015_create_mcp_endpoint_validation_runs.ts`
- `packages/db/src/developer/kysely-mcp-endpoint-validation-repository.ts`
- `packages/db/src/__tests__/mcp-endpoint-validation-repository.test.ts`
- `apps/api/src/developer/mcp-endpoint-validation-service.ts`
- `apps/api/src/developer/mcp-endpoint-validation-queue.ts`
- `apps/api/src/developer/mcp-endpoint-validation-worker.ts`
- `apps/api/src/developer/mcp-endpoint-validation-client.ts`
- `apps/api/src/developer/bullmq-mcp-endpoint-validation-queue.ts`
- `apps/api/src/__tests__/developer-mcp-endpoint-validation-route.test.ts`
- `apps/api/src/__tests__/mcp-endpoint-validation-worker.test.ts`

Modify:

- `apps/api/package.json`
- `pnpm-lock.yaml`
- `.env.example`
- `packages/config/src/config-schema.ts`
- `packages/config/src/__tests__/config-schema.test.ts`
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
- `apps/api/src/admin/admin-mcp-server-submission-review-service.ts`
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
- `apps/docs/docs/operations/admin-dashboard.md`
- `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Task 1: Persistence Model

- [x] Add a failing migration-provider test expecting `0015_create_mcp_endpoint_validation_runs`.
- [x] Add failing repository tests for:
  - [x] creating a validation run and check rows for an owned endpoint submission.
  - [x] listing validation history for a developer-owned submission.
  - [x] listing validation evidence for admin review.
  - [x] claiming a queued validation run.
  - [x] writing sanitized check results and final run status.
  - [x] reading backend-only validation target details by validation run ID.
  - [x] retrieving latest validation status per endpoint submission.
  - [x] proving raw endpoint URL, auth config ref, auth metadata values, and response bodies are not returned in safe reads.
- [x] Add `0015_create_mcp_endpoint_validation_runs.ts` migration with `mcp_endpoint_validation_runs` and `mcp_endpoint_validation_checks`.
- [x] Add `McpEndpointValidationRunTable` and `McpEndpointValidationCheckTable` to `PineDatabase`.
- [x] Add `KyselyMcpEndpointValidationRepository`.
- [x] Export validation repository and input/output types from `@pine-connect/db`.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-endpoint-validation-repository.test.ts`

Expected repository behavior:

- Safe read methods expose validation status, environment, transport, auth type, safe host/path, safe summary, safe failure code/message, check rows, timestamps, duration, and safe metadata only.
- Backend-only target reads are available only to the worker/service boundary and include raw endpoint URL/auth details needed for validation.
- Latest validation lookup is deterministic by completed/created timestamp.
- Validation result writes reject unknown status/check values.

## Task 2: Config And Queue Adapter

- [x] Add failing config tests for validation queue config:
  - [x] local defaults are deterministic and safe.
  - [x] production requires Redis/BullMQ adapter.
  - [x] queue name, worker concurrency, timeout, retry count, and stale-after seconds validate ranges.
  - [x] invalid Redis URL still fails through existing Redis validation.
- [x] Add `bullmq` dependency to `apps/api`.
- [x] Add validation queue config to `PineConfig`.
- [x] Add `McpEndpointValidationQueue` port.
- [x] Add in-memory queue adapter for tests/local deterministic execution.
- [x] Add BullMQ queue adapter that enqueues only `{ validationRunId, requestId }`.
- [x] Add service-factory wiring and readiness check.
- [x] Ensure production startup fails closed if BullMQ validation queue readiness fails.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/config test -- config-schema.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- api-service-factory.test.ts`

Expected queue behavior:

- Queue payloads never contain endpoint URL, auth config ref, auth metadata, tokens, provider response bodies, or user request bodies.
- Queue names and concurrency come from config.
- Redis/BullMQ readiness is checked at startup when the adapter is BullMQ.
- API service bundle exposes validation queue/repository surfaces needed by routes and worker.

## Task 3: Safe Validation Client And Worker

- [x] Add failing validation-client tests for:
  - [x] HTTP/network failure maps to safe retryable error.
  - [x] non-2xx status maps to safe status/code without body storage.
  - [x] invalid JSON maps to safe failure.
  - [x] event-stream MCP JSON-RPC response parses safely.
  - [x] JSON-RPC error maps to safe failure without raw error payload.
  - [x] valid `initialize` response returns safe protocol facts.
  - [x] valid `tools/list` response returns safe tool count only.
  - [x] OAuth challenge/resource metadata validation returns safe facts.
- [x] Add failing worker tests for:
  - [x] no-auth endpoint passes reachability, `initialize`, and `tools/list`.
  - [x] no-auth endpoint fails safely when `initialize` fails.
  - [x] no-auth endpoint fails safely when `tools/list` is invalid.
  - [x] OAuth endpoint passes metadata/challenge validation without storing raw metadata.
  - [x] OAuth endpoint fails safely when metadata is missing or unsafe.
  - [x] worker marks run `blocked` for unsupported transport or missing backend-only target.
  - [x] worker writes safe audit events and logs no secrets.
- [x] Implement `McpEndpointValidationClient`.
- [x] Implement `McpEndpointValidationWorker`.
- [x] Reuse existing provider MCP parsing patterns where practical, but keep validation return types safe.
- [x] Add worker-safe audit writes for start/completion/failure.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- mcp-endpoint-validation-worker.test.ts`

Expected worker behavior:

- Worker claims a queued run before reading backend-only target details.
- Worker never stores raw upstream body/header/request payload.
- Worker records `passed`, `failed`, or `blocked` with safe check details.
- Worker failure path is deterministic and does not leave runs stuck in `running`.

## Task 4: Developer Validation Service And Routes

- [x] Add failing route tests for:
  - [x] unauthenticated developer validation access returns 401.
  - [x] end user access returns 403.
  - [x] inactive provider membership returns 403.
  - [x] developer can list validation runs for an owned submission.
  - [x] developer cannot list validation runs for an unowned submission.
  - [x] developer can request validation for owned endpoint submission in `draft`, `changes_requested`, or `submitted` state.
  - [x] developer cannot request validation for approved/rejected submission.
  - [x] endpoint ID must belong to the submission.
  - [x] queue failure returns safe 503 and no raw infrastructure detail.
  - [x] audit metadata for request/denial is safe.
- [x] Implement `DeveloperMcpEndpointValidationService`.
- [x] Add developer route schemas:
  - [x] `GET /developer/mcp-server-submissions/:submissionId/validation-runs`
  - [x] `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs`
  - [x] optional `GET /developer/validation-runs`
- [x] Add OpenAPI response schemas for validation run DTOs.
- [x] Wire service into `registerDeveloperRoute`.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- developer-mcp-endpoint-validation-route.test.ts`

Expected developer API behavior:

- Ownership uses server-side provider memberships.
- Validation request creates persisted run/check rows before enqueue.
- Response includes safe validation run DTO.
- Error messages are actionable and sanitized.

## Task 5: Admin Evidence And Approval Gate

- [x] Add failing admin route/service tests for:
  - [x] read-only admin can list validation evidence.
  - [x] non-admin cannot list validation evidence.
  - [x] approval is denied when validation is missing.
  - [x] approval is denied when latest validation failed.
  - [x] approval is denied when latest validation is blocked.
  - [x] approval is denied when validation is stale.
  - [x] approval succeeds when all endpoint latest validations passed.
  - [x] security-visible override can approve with safe reason.
  - [x] override without security visibility is denied.
  - [x] override audit metadata is safe.
- [x] Add admin validation evidence route:
  - [x] `GET /admin/mcp-server-submissions/:submissionId/validation-runs`
- [x] Extend `adminMcpServerSubmissionReviewSchema` with optional `validationOverrideReason`.
- [x] Update `AdminMcpServerSubmissionReviewService` to enforce validation gate before promotion.
- [x] Add config-driven validation staleness threshold.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- admin-mcp-server-submission-route.test.ts`

Expected approval behavior:

- Approval fails closed unless validation evidence is current and passed.
- Security override is explicit, audited, and safe.
- Standard admin cannot silently ignore failed validation.

## Task 6: Web API Clients And Developer UI

- [x] Add failing developer API client tests for validation run list/create and safe error mapping.
- [x] Add failing developer portal tests for:
  - [x] `/developer/validation` loads live validation runs.
  - [x] provider-owned filters render from session memberships.
  - [x] run validation action calls the API.
  - [x] queued/running/passed/failed/blocked states render.
  - [x] safe failure messages render.
  - [x] raw endpoint URL/auth refs/auth metadata values do not render.
- [x] Implement developer API client validation DTO validators.
- [x] Implement `/developer/validation` history view.
- [x] Add latest validation badges/actions to MCP server submission cards.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`

Expected developer UI behavior:

- Uses API data only.
- Shows safe host/path and status, not raw endpoint URL.
- Lets developers retry validation where allowed.
- Keeps zero/error/loading states usable.

## Task 7: Admin UI Evidence And Review Controls

- [x] Add failing admin API client tests for validation evidence list and review override input.
- [x] Add failing admin overview tests for:
  - [x] validation evidence appears in MCP server review queue.
  - [x] approve is disabled when validation failed/missing.
  - [x] security-visible override controls are shown only when permitted.
  - [x] safe validation reasons render.
  - [x] raw endpoint URL/auth metadata/provider responses do not render.
- [x] Implement admin API client validators.
- [x] Extend MCP server submission review queue with validation evidence.
- [x] Add override reason input when allowed.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`

Expected admin UI behavior:

- Admins see validation evidence before approval.
- Approval controls communicate validation block reasons safely.
- Override is visible only to security-visible admins.

## Task 8: Docs, OpenAPI, And Roadmap

- [x] Update developer guide with endpoint validation workflow.
- [x] Update operations docs with queue/worker config and safe troubleshooting.
- [x] Update Phase 4 roadmap Slice 39 status and residual boundaries.
- [x] Update phase tracker.
- [x] Regenerate OpenAPI docs if route changes require generated docs.
- [x] Run:
  - [x] `pnpm --filter @pine-connect/api test -- openapi-generation.test.ts`
  - [x] `pnpm docs:openapi`
  - [x] `pnpm --filter @pine-connect/docs build`

Docs must explicitly state:

- Validation jobs store only sanitized evidence.
- OAuth endpoints validate challenge/metadata differently from no-auth endpoints.
- Pine admins still control approval.
- Failed validation blocks approval unless security override policy is used.

## Task Compliance Ledger

> Process note: Every task is complete only after its own spec, audit,
> observability, security, code-quality, and verification checkpoint is
> recorded. This ledger is maintained task-by-task and must not be deferred to
> the end of the slice.

### Task 1 Compliance Review

- Spec review: passed against the Slice 39 data model and safe DTO requirements.
- Audit review: applicable because validation persistence supports provider
  review and approval decisions. Passed: safe read methods exclude raw endpoint
  URLs, auth refs, raw auth metadata, provider responses, tokens, cookies, auth
  codes, API keys, passwords, and request bodies.
- Observability review: applicable because repository status transitions feed
  queue/worker troubleshooting. Passed: persisted statuses, timestamps,
  duration fields, safe codes, and request IDs provide safe diagnostic context.
- Security review: passed. Backend-only target reads are separated from safe
  developer/admin reads, and ownership-scoped queries are server-side.
- Code-quality review: passed with typed repository DTOs and migration-provider
  coverage.
- Verification: passed with `pnpm --filter @pine-connect/db test -- migration-provider.test.ts`
  and `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-endpoint-validation-repository.test.ts`.

### Task 2 Compliance Review

- Spec review: passed against config-driven queue, timeout, retry, concurrency,
  and production adapter requirements.
- Audit review: not directly applicable because queue configuration does not
  itself perform user or admin decisions.
- Observability review: applicable because queue adapter/readiness affects
  production worker behavior. Passed: queue names, concurrency, timeout, retry
  count, stale-after threshold, and adapter mode are environment-configured;
  production fails closed if BullMQ readiness fails.
- Security review: passed. Queue payloads contain only validation run ID and
  request ID, and production cannot silently use the memory adapter.
- Code-quality review: passed with queue port isolation and config-schema range
  validation.
- Verification: passed with `pnpm --filter @pine-connect/config test -- config-schema.test.ts`
  and `pnpm --filter @pine-connect/api test -- api-service-factory.test.ts`.

### Task 3 Compliance Review

- Spec review: passed against safe validation client, worker state machine, MCP
  checks, OAuth checks, and no-secret-storage requirements.
- Audit review: applicable because validation worker start, completion, and
  failure affect provider approval evidence. Passed: worker audit metadata is
  sanitized and excludes endpoint URLs, auth refs, raw headers, provider bodies,
  tokens, cookies, auth codes, API keys, passwords, and secrets.
- Observability review: applicable because the worker performs external calls
  and retries. Passed: checks record safe status, retryability, duration, safe
  HTTP status, safe code/message, environment, and run/request IDs without raw
  upstream payloads. Worker lifecycle and check logs emit structured safe fields
  for request ID, validation run ID, endpoint submission ID, provider/MCP slugs,
  environment, status, safe failure code, retryability, and duration; focused
  tests assert those logs exclude endpoint URLs, auth refs, secrets, tokens,
  auth codes, and provider payloads.
- Security review: passed. Worker claims queued runs before backend target
  access, stores only safe evidence, and maps unsupported or unsafe cases to
  `blocked` or sanitized failures.
- Code-quality review: passed after lint/typecheck fixes for safe OAuth metadata
  parsing, in-memory queue async shape, and mock-aware tests.
- Verification: passed with `pnpm --filter @pine-connect/api test -- mcp-endpoint-validation-worker.test.ts`.

### Task 4 Compliance Review

- Spec review: passed against developer ownership, safe route DTO, queue failure,
  and non-terminal submission requirements.
- Audit review: applicable because developer validation requests and denials
  affect provider onboarding. Passed: request/denial audit metadata is safe and
  ownership decisions are server-side.
- Observability review: applicable because route errors and queue failures must
  be diagnosable. Passed: queue failures return safe 503 errors without
  infrastructure detail, and request IDs remain available.
- Security review: passed. Only active provider developers with ownership can
  list or request validation, endpoint IDs must belong to the submission, and
  approved/rejected submissions cannot request validation.
- Code-quality review: passed with typed service boundaries and route schema
  coverage.
- Verification: passed with `pnpm --filter @pine-connect/api test -- developer-mcp-endpoint-validation-route.test.ts`.

### Task 5 Compliance Review

- Spec review: passed against admin evidence, approval gate, staleness, and
  security override requirements.
- Audit review: applicable because admin approval, denial, and validation
  override are security-sensitive review decisions. Passed: override metadata is
  safe and captures explicit reason evidence without secret values.
- Observability review: applicable because approval blocks need safe operational
  diagnosis. Passed: missing, failed, blocked, stale, queued, or running
  validation states return safe action-oriented reasons.
- Security review: passed. Approval fails closed unless every endpoint has a
  current passed validation or a security-visible admin supplies an explicit
  audited override.
- Code-quality review: passed with route/service tests for every gate branch.
- Verification: passed with `pnpm --filter @pine-connect/api test -- admin-mcp-server-submission-route.test.ts`.

### Task 6 Compliance Review

- Spec review: passed against developer validation history, action, status, and
  safe rendering requirements.
- Audit review: not directly applicable because this task adds developer
  read/action UI over already audited APIs.
- Observability review: applicable for user-facing validation error states.
  Passed: UI surfaces safe queued/running/passed/failed/blocked states and safe
  failure messages only.
- Security review: passed. UI uses API DTOs only and does not render raw
  endpoint URLs, auth refs, raw auth metadata, or provider response bodies.
- Code-quality review: passed with API client validators and portal component
  tests.
- Verification: passed with `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx`.

### Task 7 Compliance Review

- Spec review: passed against admin validation evidence display, approval block,
  and security-visible override controls.
- Audit review: not directly applicable because this task adds admin UI controls
  over already audited review APIs.
- Observability review: applicable for admin review/debug states. Passed: admin
  UI shows safe validation evidence and block reasons without raw provider
  payloads.
- Security review: passed. Approval is disabled when validation evidence is
  missing or failed; override controls render only for security-visible admins
  and require a non-empty reason.
- Code-quality review: passed with admin client validators and overview tests.
- Verification: passed with `pnpm --filter @pine-connect/web test -- admin-api-client.test.ts admin-registry-overview.test.tsx`.

### Task 8 Compliance Review

- Spec review: passed against developer guide, operations docs, OpenAPI, roadmap,
  and tracker requirements.
- Audit review: applicable because docs describe audit-sensitive provider
  validation and override behavior. Passed: docs explicitly warn against
  storing or pasting secrets, endpoint URLs with credentials, headers, raw OAuth
  metadata, provider responses, tokens, cookies, auth codes, API keys,
  passwords, OAuth client secrets, and request bodies.
- Observability review: applicable because docs define queue/worker
  troubleshooting. Passed: docs direct operators to safe status, code, message,
  retryability, duration, environment, and request/run IDs.
- Security review: passed. Docs state Pine admins retain approval control,
  approval fails closed, and only security-visible admins can use explicit
  audited validation overrides.
- Code-quality review: passed with regenerated OpenAPI docs and docs build.
- Verification: passed with `pnpm docs:openapi` and `pnpm --filter @pine-connect/docs build`.

## Task 9: Compliance Review And Final Verification

- [x] Re-read the Slice 39 design and verify every requirement is covered.
- [x] Audit review:
  - [x] confirm validation request, denial, worker start, worker completion/failure, and override events are safe.
  - [x] confirm metadata excludes endpoint URLs, auth refs, raw auth metadata, provider responses, tokens, auth codes, cookies, passwords, API keys, client secrets, and request bodies.
- [x] Observability review:
  - [x] confirm logs include request/run IDs, safe status, safe code, duration, and environment.
  - [x] confirm logs exclude raw endpoint URLs and secrets.
  - [x] confirm queue readiness failure is explicit and sanitized.
- [x] Security review:
  - [x] confirm ownership checks are server-side.
  - [x] confirm approval gate fails closed.
  - [x] confirm production config cannot silently use an in-memory queue.
- [x] Run focused package tests:
  - [x] `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- mcp-endpoint-validation-repository.test.ts`
  - [x] `pnpm --filter @pine-connect/config test -- config-schema.test.ts`
  - [x] `pnpm --filter @pine-connect/api test -- developer-mcp-endpoint-validation-route.test.ts mcp-endpoint-validation-worker.test.ts admin-mcp-server-submission-route.test.ts`
  - [x] `pnpm --filter @pine-connect/web test -- developer-api-client.test.ts developer-portal-view.test.tsx admin-api-client.test.ts admin-registry-overview.test.tsx`
- [x] Run broader checks:
  - [x] `pnpm test`
  - [x] `pnpm typecheck`
  - [x] `pnpm lint`
- [ ] Commit after successful verification:
  - `git add .`
  - `git commit -m "feat: add provider endpoint validation jobs"`

Commit remains intentionally pending until the user asks to commit or merge.

## Spec Coverage Checklist

- [x] Validation job queue using Redis/BullMQ.
- [x] Endpoint reachability validation.
- [x] MCP `initialize` validation.
- [x] MCP `tools/list` validation for endpoints where auth policy permits it.
- [x] OAuth metadata/challenge validation when auth is configured.
- [x] Safe validation result storage.
- [x] Provider-visible validation history.
- [x] Admin-visible validation evidence.
- [x] Sanitized failure reasons.
- [x] Failed/missing/stale validation blocks approval.
- [x] Explicit security override path is available and audited.
- [x] No raw provider response bodies or secrets are stored.
- [x] Developers see actionable safe errors.
- [x] Pine admins can see validation evidence during review.
