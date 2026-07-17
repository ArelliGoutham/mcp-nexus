# Slice 39 Provider-Side Validation Jobs Design

**Status:** Implemented in Slice 39 worktree  
**Date:** 2026-05-14  
**Phase:** Phase 4 External Developer Onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Context

Slices 37 and 38 introduced controlled provider and MCP server submission workflows. Provider developers can now draft provider metadata, draft MCP server metadata, attach environment-scoped endpoint submissions, and submit those records for MCP Nexus review. MCP Nexus admins can promote approved records into the registry.

What is still missing is a production-grade validation loop before approval. Today the submitted endpoint metadata is structurally validated, but MCP Nexus does not yet run endpoint reachability checks, MCP protocol checks, OAuth metadata checks, or persist validation evidence for developer and admin review.

Slice 39 adds that validation layer without changing the core rule that developers do not publish directly to the registry.

## Goals

- Let active provider developers request validation for endpoint submissions they own.
- Run validation asynchronously through a Redis/BullMQ-backed job queue in deployable environments.
- Keep validation jobs resilient, observable, retry-aware, and safe to operate.
- Validate endpoint reachability without storing raw provider responses.
- Validate MCP protocol behavior through `initialize` and `tools/list` where endpoint auth policy allows it.
- Validate OAuth protected-resource and authorization-server metadata when endpoint auth is configured.
- Persist only sanitized validation results and safe failure reasons.
- Show provider-visible validation history in the developer portal.
- Show validation evidence in MCP Nexus admin MCP server submission review.
- Block approval when required validation checks are missing or failed, unless MCP Nexus policy explicitly allows a security-admin override.

## Non-Goals

- No direct developer registry mutation.
- No production self-approval.
- No provider marketplace listing.
- No tool discovery preview or developer tool suggestions. Slice 40 owns that.
- No unified submission review queue. Slice 41 owns that.
- No storage of raw upstream provider response bodies.
- No storage of bearer tokens, refresh tokens, auth codes, cookies, passwords, client secrets, API keys, or raw validation credentials in validation records.
- No long-running browser-based validation execution.

## Actor Model

| Actor | Expected Behavior |
| --- | --- |
| Unauthenticated user | Cannot access validation APIs. |
| `end_user` | Cannot access developer validation APIs or admin validation evidence APIs. |
| `provider_developer` without active membership | Cannot list or request validation. |
| `provider_developer` with active membership | Can list validation history and request validation for owned non-terminal MCP server submissions. |
| `pine_readonly_admin` | Can view safe validation evidence during review. |
| `pine_admin` | Can review submissions but cannot override failed validation without security visibility. |
| `pine_security_admin` or security-visible admin | Can apply explicit validation override when policy permits and a safe reason is provided. |

All ownership decisions must be resolved server-side from `provider_developer_memberships` and submission provider IDs. Browser state is not authorization.

## Data Model

Add two tables.

### `mcp_endpoint_validation_runs`

One row per developer/admin-triggered validation run for one endpoint submission.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `server_submission_id uuid not null references mcp_server_submissions(id) on delete cascade`
- `endpoint_submission_id uuid not null references mcp_endpoint_submissions(id) on delete cascade`
- `provider_id uuid not null references providers(id) on delete restrict`
- `requested_by_user_id uuid references pine_users(id) on delete set null`
- `queue_job_id text`
- `status text not null check in ('queued', 'running', 'passed', 'failed', 'blocked', 'cancelled')`
- `environment text not null check in ('local', 'dev', 'uat', 'prod')`
- `transport text not null check in ('streamable_http', 'sse')`
- `auth_type text not null check in ('none', 'oauth2')`
- `endpoint_host text not null`
- `endpoint_path text not null`
- `safe_summary text`
- `safe_failure_code text`
- `safe_failure_message text`
- `attempt_count integer not null default 0`
- `duration_ms integer`
- `started_at timestamptz`
- `completed_at timestamptz`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

The validation run stores safe endpoint host/path snapshots for display. It must not store the raw endpoint URL, auth config reference, auth metadata values, validation request body, upstream response body, authorization challenge header, bearer token, refresh token, cookie, API key, password, client secret, or auth code.

### `mcp_endpoint_validation_checks`

One row per check within a validation run.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `validation_run_id uuid not null references mcp_endpoint_validation_runs(id) on delete cascade`
- `check_type text not null check in ('reachability', 'mcp_initialize', 'mcp_tools_list', 'oauth_metadata')`
- `status text not null check in ('queued', 'running', 'passed', 'failed', 'skipped')`
- `safe_code text`
- `safe_message text`
- `http_status integer`
- `retryable boolean not null default false`
- `duration_ms integer`
- `safe_metadata jsonb not null default '{}'::jsonb`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

`safe_metadata` may store small sanitized facts such as `toolCount`, `protocolVersion`, `serverInfoPresent`, `wwwAuthenticatePresent`, `resourceMetadataPresent`, and `authorizationServerMetadataPresent`. It must never store raw response bodies, raw headers, raw URLs, tokens, secrets, or provider PII.

Indexes:

- `(server_submission_id, created_at desc)`
- `(endpoint_submission_id, created_at desc)`
- `(status, created_at desc)`
- `(validation_run_id, check_type)`

## Validation State Machine

Validation run status:

```text
queued -> running -> passed
queued -> running -> failed
queued -> running -> blocked
queued -> cancelled
running -> cancelled
```

Rules:

- Only non-terminal MCP server submissions can request new validation: `draft`, `changes_requested`, or `submitted`.
- Approved/rejected submissions are terminal and cannot accept new developer validation runs.
- A run is `passed` only when all required checks for that endpoint auth type pass.
- A run is `failed` when a required validation check fails safely.
- A run is `blocked` when MCP Nexus cannot safely perform validation due to missing internal capability, unsupported transport, missing OAuth metadata input, or queue/worker policy.
- A failed or blocked latest validation blocks approval unless a security-visible admin supplies an explicit safe override reason and policy allows override.

Required checks by endpoint auth type:

| Auth Type | Required Checks |
| --- | --- |
| `none` | reachability, MCP `initialize`, MCP `tools/list` |
| `oauth2` | reachability, OAuth challenge/resource metadata validation, authorization-server metadata validation when configured |

For `oauth2` endpoints, unauthenticated MCP `initialize` or `tools/list` may legitimately return an OAuth challenge. That is not automatically a failure if the challenge and configured metadata validate. Authenticated provider tool discovery remains Slice 40 or later unless MCP Nexus has an approved validation credential boundary.

## Queue Architecture

Use a queue port so tests and local development can run deterministically while deployable environments use Redis/BullMQ.

Interfaces:

- `McpEndpointValidationQueue`
  - `enqueue(input: { validationRunId: string; requestId: string }): Promise<{ queueJobId: string }>`
- `McpEndpointValidationWorker`
  - processes `validationRunId` payloads only.
- `McpEndpointValidationRepository`
  - creates runs/checks.
  - claims queued runs.
  - reads backend-only validation targets by run ID.
  - writes sanitized check results.
  - reads latest validation evidence for developer/admin views.

Queue payloads must contain only:

- `validationRunId`
- `requestId`

Queue payloads must not contain:

- endpoint URL
- provider token
- auth config reference
- auth metadata
- user input body
- raw provider response
- secret-like values

Runtime config:

- Add a validation queue adapter config value, for example `MCP_VALIDATION_QUEUE_ADAPTER=memory|bullmq`.
- Local/test can use memory for deterministic tests.
- Production must use BullMQ backed by `REDIS_URL`; startup should fail closed if production validation queue readiness cannot be verified.
- Queue names, concurrency, timeout, and retry counts must come from config, not hardcoded production values.

## Validation Client Boundary

Add a dedicated validation client rather than overloading runtime tool-call routing.

Expected safe client operations:

- `probeReachability(input)`
- `initialize(input)`
- `listTools(input)`
- `readOAuthMetadata(input)`

The validation client may reuse parsing utilities from `@mcp-nexus/router` where appropriate, but it must return safe result objects only:

- safe error code
- safe message
- HTTP status
- retryable flag
- attempt count
- duration
- sanitized parsed facts

It must not expose raw response text, raw event-stream payloads, raw headers, endpoint URLs, auth headers, or request bodies to callers outside the client boundary.

## API Boundary

Developer APIs:

- `GET /developer/mcp-server-submissions/:submissionId/validation-runs`
  - Lists safe validation history for an owned submission.
- `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/validation-runs`
  - Creates a validation run and enqueues it.
- Optional convenience:
  - `GET /developer/validation-runs`
  - Lists validation runs across owned active provider memberships for the developer portal validation page.

Admin APIs:

- `GET /admin/mcp-server-submissions/:submissionId/validation-runs`
  - Lists safe validation evidence for review.

Admin review update:

- Extend `POST /admin/mcp-server-submissions/:submissionId/review`.
- `approve` must fail when latest required validation for any endpoint is missing, failed, blocked, or stale.
- If policy allows override, request body accepts:

```json
{
  "decision": "approve",
  "reviewComment": "Approved after security review.",
  "validationOverrideReason": "Temporary approval for controlled UAT provider test."
}
```

Override rules:

- Requires `canViewSecurity`.
- Requires non-empty `validationOverrideReason`.
- Writes an audit event with safe reason and validation run IDs only.
- Never writes raw endpoint URLs, raw validation metadata, response bodies, or secrets.

## Safe DTOs

Developer/admin validation run DTO:

```json
{
  "id": "00000000-0000-4000-8000-000000000300",
  "submissionId": "00000000-0000-4000-8000-000000000100",
  "endpointSubmissionId": "00000000-0000-4000-8000-000000000200",
  "status": "passed",
  "environment": "dev",
  "transport": "streamable_http",
  "authType": "none",
  "endpointHost": "provider.example.com",
  "endpointPath": "/mcp",
  "safeSummary": "Endpoint accepted MCP initialize and returned 3 tools.",
  "checks": [
    {
      "checkType": "mcp_tools_list",
      "status": "passed",
      "safeCode": "tools_list_ok",
      "safeMessage": "Provider returned a valid MCP tools list.",
      "safeMetadata": {
        "toolCount": 3
      }
    }
  ],
  "createdAt": "2026-05-14T00:00:00.000Z",
  "completedAt": "2026-05-14T00:00:03.000Z"
}
```

No DTO may include raw endpoint URL, auth config reference, auth metadata values, provider response body, provider request body, bearer token, refresh token, cookie, client secret, password, API key, or auth code.

## UI Boundary

Developer portal `/developer/validation`:

- Load validation runs from API.
- Show owned provider filters from developer session memberships.
- Show MCP submission, endpoint environment, safe host/path, latest status, and safe failure reason.
- Let developers run validation for editable or submitted non-terminal endpoint submissions.
- Show progress states: queued, running, passed, failed, blocked.
- Show safe actionable errors only.

Developer portal `/developer/submissions`:

- Add latest validation status badges on MCP server submission cards.
- Add "Run validation" action per endpoint submission where allowed.

Admin portal MCP server review queue:

- Show latest validation evidence per endpoint.
- Disable approve when validation is missing or failed unless override controls are available.
- Show override controls only for security-visible admins.
- Do not expose raw endpoint URLs, auth refs, auth metadata values, or provider responses.

## Audit Requirements

Add audit events:

- `developer.mcp_endpoint_validation_requested`
- `developer.mcp_endpoint_validation_access_denied`
- `system.mcp_endpoint_validation_started`
- `system.mcp_endpoint_validation_completed`
- `system.mcp_endpoint_validation_failed`
- `admin.mcp_endpoint_validation_override_used`
- `admin.mcp_endpoint_validation_override_denied`

Audit metadata may include:

- `submissionId`
- `endpointSubmissionId`
- `validationRunId`
- `providerId`
- `providerSlug`
- `mcpServerSlug`
- `environment`
- `authType`
- `status`
- `safeFailureCode`
- `checkTypes`
- `overrideUsed`
- `reason`

Audit metadata must not include:

- endpoint URL
- auth config reference
- auth metadata values
- OAuth metadata raw URLs
- raw headers
- response bodies
- request bodies
- tokens
- cookies
- passwords
- client secrets
- API keys
- auth codes
- raw queue payloads containing secrets

## Observability Requirements

- Validation logs use `requestId`, `validationRunId`, `endpointSubmissionId`, provider slug, MCP server slug, environment, status, safe failure code, retryable flag, and duration.
- Logs must not include raw endpoint URL, auth config reference, raw metadata, tokens, response body, or request body.
- Queue readiness failures are explicit at startup when BullMQ is required.
- Validation worker failures fail closed and mark the run `failed` or `blocked` with safe code.
- Metrics should be recordable by status/check type/duration without cardinality-heavy raw endpoint values.

## Approval Gate

Admin approval of MCP server submissions must check validation evidence before promotion.

Rules:

- Every endpoint in the submission must have a latest non-stale validation run.
- Latest run must be `passed`, or admin approval must include a valid security override.
- Staleness threshold comes from config, not hardcoded production behavior.
- Failed or blocked validation cannot be ignored by standard `pine_admin`.
- Security override must be audited and visible in admin review history.

## Documentation

Update developer docs with:

- How to run endpoint validation.
- What each validation status means.
- How OAuth endpoint validation differs from no-auth local/dev endpoints.
- What data MCP Nexus stores and what it never stores.
- How MCP Nexus admins use validation evidence.

Update operations docs with:

- Queue adapter config.
- Redis/BullMQ readiness.
- Worker execution model.
- Sanitized troubleshooting.
- Approval override policy.

## Acceptance Criteria

- Provider developers can request validation only for endpoint submissions under owned providers.
- Developer validation APIs deny end users, unauthenticated users, and inactive memberships.
- Validation jobs enqueue using Redis/BullMQ adapter in deployable environments.
- Queue payload contains only validation run ID and safe request correlation data.
- Worker fetches backend-only endpoint details server-side and stores only sanitized results.
- No raw provider response bodies, endpoint URLs, auth refs, tokens, cookies, auth codes, API keys, passwords, client secrets, or raw OAuth metadata are stored in validation runs/checks, audit metadata, logs, UI DTOs, or generated docs.
- No-auth local/dev endpoints can pass reachability, MCP `initialize`, and MCP `tools/list` checks.
- OAuth endpoints validate protected-resource/authorization metadata and show safe outcomes.
- Developers can see validation history and actionable safe errors.
- MCP Nexus admins can see validation evidence during MCP server submission review.
- MCP server approval is blocked when validation evidence is missing, failed, blocked, or stale.
- Security-visible admin override is explicit, audited, and safe.
- OpenAPI docs include validation routes without secret examples.
