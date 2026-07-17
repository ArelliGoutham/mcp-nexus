# Slice 40 Tool Discovery Preview And Review Handoff Design

**Status:** Draft for review  
**Date:** 2026-05-14  
**Phase:** Phase 4 External Developer Onboarding  
**Related roadmap:** `docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md`

## Context

Slice 39 gives provider developers a safe way to validate endpoint submissions before MCP Nexus approval. Validation can prove endpoint reachability, MCP protocol behavior, and OAuth metadata shape, but it intentionally stores only minimal safe validation facts.

Slice 40 builds the next developer-facing step: let providers preview the MCP tools their endpoint exposes and provide suggested metadata for MCP Nexus review. MCP Nexus still owns final tool enablement, risk classification, default permission, and production exposure decisions.

## Goals

- Let active provider developers preview sanitized `tools/list` output for owned endpoint submissions.
- Store safe tool preview records that are separate from live registry tool records.
- Let developers suggest display names, descriptions, categories, risk notes, and intended use cases.
- Surface provider suggestions in MCP Nexus admin review without applying them automatically.
- Let MCP Nexus admins import sanitized preview records into the existing Phase 2 tool discovery/review workflow.
- Ensure tool schemas and descriptions are size-limited, masked, and safe before display or persistence.
- Audit preview requests, suggestion changes, and admin handoff actions.

## Non-Goals

- No developer tool enablement.
- No developer control over runtime tool permissions.
- No automatic production exposure.
- No approval bypass.
- No billing/marketplace metadata.
- No storage of raw provider response bodies.
- No storage of endpoint URLs, auth config refs, auth metadata values, tokens, cookies, API keys, passwords, OAuth client secrets, or auth codes.

## Actor Model

| Actor | Expected Behavior |
| --- | --- |
| Unauthenticated user | Cannot access tool preview APIs. |
| `end_user` | Cannot access tool preview APIs. |
| `provider_developer` without active membership | Cannot preview or suggest tool metadata. |
| `provider_developer` with active membership | Can preview tools and submit suggestions for owned non-terminal submissions. |
| `pine_readonly_admin` | Can view sanitized preview records and suggestions. |
| `pine_admin` | Can import preview records into admin tool review workflow. |
| `pine_security_admin` or security-visible admin | Required to import previews for high-risk, restricted, or production-sensitive submissions where policy requires it. |

Ownership must be resolved server-side through provider developer memberships and the MCP server submission provider ID.

## Scope

In scope:

- Preview run persistence.
- Preview item persistence.
- Developer suggestions attached to preview items.
- Developer APIs for owned preview runs and suggestions.
- Admin APIs/UI for preview evidence and handoff.
- Safe import into the existing admin MCP tool discovery metadata model.
- Masking and size limits for tool schemas and descriptions.

Out of scope:

- Final unified review queue. Slice 41 owns that.
- Provider documentation build-out. Slice 42 owns that.
- Release evidence automation. Slice 43 owns that.

## Implementation Task Sheet Requirement

The implementation plan for this slice must run inline and treat each task as a
subagent-like unit. Every task must explicitly finish with:

- spec check against this design and the Phase 4 roadmap.
- code quality review against `docs/engineering/agent-development-process.md`.
- security review for RBAC, ownership, masking, and secret handling.
- audit review for eligible events and safe metadata.
- observability review for safe request/run/status logging.
- focused verification for the task before starting the next task.

These checks are required per task, not only at the end of the slice.

## Data Model

Add preview tables separate from live registry tables.

### `mcp_tool_preview_runs`

One run per endpoint submission preview request.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `server_submission_id uuid not null references mcp_server_submissions(id) on delete cascade`
- `endpoint_submission_id uuid not null references mcp_endpoint_submissions(id) on delete cascade`
- `validation_run_id uuid references mcp_endpoint_validation_runs(id) on delete set null`
- `provider_id uuid not null references providers(id) on delete restrict`
- `requested_by_user_id uuid references pine_users(id) on delete set null`
- `status text not null check in ('queued', 'running', 'completed', 'failed', 'blocked', 'imported')`
- `environment text not null check in ('local', 'dev', 'uat', 'prod')`
- `safe_failure_code text`
- `safe_failure_message text`
- `tool_count integer not null default 0`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `completed_at timestamptz`
- `imported_at timestamptz`
- `imported_by_user_id uuid references pine_users(id) on delete set null`

### `mcp_tool_preview_items`

One sanitized tool preview item returned by provider `tools/list`.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `preview_run_id uuid not null references mcp_tool_preview_runs(id) on delete cascade`
- `native_name text not null`
- `wire_name text not null`
- `display_name text not null`
- `description text`
- `input_schema jsonb not null default '{}'::jsonb`
- `output_schema jsonb not null default '{}'::jsonb`
- `schema_fingerprint text not null`
- `masking_status text not null check in ('clean', 'masked', 'rejected')`
- `safe_warnings jsonb not null default '[]'::jsonb`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `mcp_tool_preview_suggestions`

Developer-provided suggestions for MCP Nexus review.

Important columns:

- `id uuid primary key default gen_random_uuid()`
- `preview_item_id uuid not null references mcp_tool_preview_items(id) on delete cascade`
- `suggested_display_name text`
- `suggested_description text`
- `suggested_category_slug text`
- `suggested_risk_level text check in ('low', 'medium', 'high', 'restricted', 'unknown')`
- `suggested_default_permission text check in ('deny', 'allow_after_connection')`
- `developer_notes text`
- `updated_by_user_id uuid not null references pine_users(id) on delete restrict`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Data rules:

- Preview item schemas must be JSON objects after masking.
- Schema and description fields must have configured max sizes.
- Tool names and wire names must pass the same safe naming rules as live discovered tools.
- Suggestions are advisory only and never mutate live registry rows.

## Tool Preview Workflow

```text
validated endpoint -> preview requested -> preview running -> completed
validated endpoint -> preview requested -> blocked
completed -> suggestions updated -> admin import -> imported
```

Rules:

- Developers can request preview only for owned endpoint submissions.
- Developers can request preview only after required validation passed, unless policy explicitly allows lower-environment preview without validation.
- Developers can update suggestions only while the MCP server submission is not approved/rejected.
- Preview import is admin-only.
- Imported preview items become inputs to the existing admin tool review workflow, not active runtime tools by themselves.
- MCP Nexus admins retain final `riskLevel`, `defaultPermission`, `defaultVisibility`, and `status` decisions.

## API Boundary

Developer APIs:

- `GET /developer/mcp-server-submissions/:submissionId/tool-previews`
  - Lists safe preview runs and items for an owned submission.
- `POST /developer/mcp-server-submissions/:submissionId/endpoints/:endpointSubmissionId/tool-previews`
  - Requests a new preview run.
- `PATCH /developer/tool-preview-items/:previewItemId/suggestion`
  - Updates developer suggestions for an owned preview item.

Admin APIs:

- `GET /admin/mcp-server-submissions/:submissionId/tool-previews`
  - Lists safe preview runs, items, and suggestions for review.
- `POST /admin/tool-preview-runs/:previewRunId/import`
  - Imports sanitized preview items into the admin tool review workflow.

Safe developer preview DTO:

```json
{
  "id": "00000000-0000-4000-8000-000000000400",
  "status": "completed",
  "environment": "dev",
  "toolCount": 2,
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000401",
      "nativeName": "search_products",
      "wireName": "provider_checkout__search_products",
      "displayName": "Search products",
      "description": "Search provider product catalog.",
      "maskingStatus": "clean",
      "schemaFingerprint": "sha256:...",
      "inputSchema": { "type": "object", "properties": {} },
      "outputSchema": { "type": "object", "properties": {} },
      "suggestion": {
        "suggestedRiskLevel": "medium",
        "developerNotes": "Read-only catalog query."
      }
    }
  ]
}
```

No response may include endpoint URL, auth config ref, provider token, raw validation credential, raw provider response body, raw HTTP headers, cookies, auth codes, API keys, passwords, or client secrets.

## Masking And Schema Safety

Preview sanitization must:

- Reject non-object schemas.
- Reject or truncate fields above configured size limits.
- Mask obvious secret examples such as bearer tokens, API keys, cookies, passwords, and auth codes.
- Remove raw examples when they look like credentials or PII.
- Store schema fingerprints for change detection.
- Preserve enough shape for admin review and developer debugging.

If sanitization rejects any tool, the preview run should complete with a safe warning or fail with a safe code depending on policy. Raw rejected content must not be stored.

## UI Boundary

Developer portal:

- `/developer/validation` shows when tool preview is available after validation.
- `/developer/submissions` shows preview status on MCP server submission cards.
- A tool preview page/section shows sanitized tools and suggestion forms.
- Developers can edit suggestions but cannot choose runtime status.

Admin portal:

- MCP server review surfaces show preview evidence.
- Admins can import preview items into the existing tool review workflow.
- Admins see provider suggestions as advisory fields.
- Runtime-enabling controls remain existing admin tool metadata controls.

## Audit Requirements

Add audit events:

- `developer.mcp_tool_preview_requested`
- `developer.mcp_tool_preview_suggestion_updated`
- `developer.mcp_tool_preview_access_denied`
- `admin.mcp_tool_preview_imported`
- `admin.mcp_tool_preview_import_denied`

Audit metadata may include:

- `submissionId`
- `endpointSubmissionId`
- `previewRunId`
- `previewItemId`
- `providerId`
- `providerSlug`
- `mcpServerSlug`
- `environment`
- `toolCount`
- `changedFields`
- `safeFailureCode`
- `reason`

Audit metadata must not include schemas, descriptions, endpoint URLs, auth refs, provider response bodies, tokens, cookies, passwords, auth codes, API keys, client secrets, or raw developer notes.

## Observability Requirements

- Preview logs include request ID, preview run ID, submission ID, endpoint submission ID, status, tool count, duration, and safe failure code.
- Logs must not include raw tools/list bodies, raw schemas, endpoint URLs, auth refs, or secrets.
- Import logs include preview run ID and counts only.
- Masking rejection counts should be visible without raw content.

## Acceptance Criteria

- Developers can preview tools only for owned submissions.
- Developers cannot preview tools for unowned providers.
- Developers cannot enable, disable, or classify runtime tools.
- Tool preview data is sanitized before persistence and display.
- Developer suggestions are stored as advisory metadata only.
- MCP Nexus admins can import sanitized preview items into the existing admin tool review workflow.
- MCP Nexus admins retain final risk, status, visibility, and default permission decisions.
- Audit events are written for preview, suggestion, denial, and import actions.
- Logs, audit metadata, UI, and docs do not expose secrets or raw provider response bodies.
