# Slice 38 MCP Server And Endpoint Submission Workflow Design

**Status:** Draft for implementation
**Date:** 2026-05-14
**Phase:** Phase 4 External Developer Onboarding

## Context

Slice 37 added provider company profile submissions. External provider developers can now create provider profile drafts for providers they own through MCP Nexus memberships, submit them for MCP Nexus review, and MCP Nexus admins can approve, reject, or request changes.

Slice 38 extends that pattern to provider-hosted MCP servers and their environment-scoped endpoints. Developers still cannot publish directly to the production registry. They prepare MCP server metadata and endpoint metadata; MCP Nexus records the draft, validates ownership and state transitions, and MCP Nexus admins review the submitted configuration before it is promoted into the registry.

## Goals

- Let active provider developers draft MCP server submissions for owned provider organizations.
- Let developers include one or more endpoint environment submissions under the MCP server draft.
- Capture endpoint transport, auth type, auth boundary, and safe auth metadata without exposing raw endpoint secrets in reads, logs, audit, OpenAPI examples, or UI.
- Reject production no-auth endpoints at the API and repository boundary.
- Let MCP Nexus admins review submitted MCP server and endpoint submissions.
- Promote approved submissions into the controlled registry via existing admin registry repository methods.
- Preserve audit, observability, RBAC, and environment separation boundaries.

## Non-Goals

- No public marketplace listing.
- No direct developer registry mutation.
- No provider self-approval for production.
- No validation job queue yet; Slice 39 owns validation execution.
- No tool discovery preview yet; Slice 40 owns tool preview and handoff.
- No long-lived raw endpoint credential read path for developers or browsers.

## Actor Model

- `provider_developer`: can list, create, edit, and submit MCP server submissions for providers where they have an active provider developer membership.
- `end_user`: cannot access developer submission routes.
- `pine_readonly_admin`: can list submissions, but cannot approve/reject/request changes.
- `pine_admin`: can approve, reject, or request changes for submitted lower-environment MCP server submissions.
- `pine_admin` with security visibility: required for any approval containing production endpoints. In the current RBAC model `pine_admin` has `canViewSecurity=true`; later Slice 41 can tighten this to explicit security-admin co-approval when the unified review queue exists.

## Data Model

Add two submission tables:

### `mcp_server_submissions`

Stores one developer-owned MCP server submission lifecycle record.

Important columns:

- `provider_id`: provider organization being submitted under.
- `mcp_server_id`: optional existing registry MCP server row for update flows.
- `created_by_user_id`, `updated_by_user_id`, `submitted_by_user_id`, `reviewed_by_user_id`.
- `status`: `draft`, `submitted`, `changes_requested`, `approved`, `rejected`.
- `provider_slug`, `mcp_server_slug`, `mcp_server_display_name`, `description`, `category_slug`, `auth_boundary`.
- `review_comment`.
- timestamps for created, updated, submitted, and reviewed.

### `mcp_endpoint_submissions`

Stores one environment-scoped endpoint under a server submission.

Important columns:

- `server_submission_id`: owning MCP server submission.
- `environment`: `local`, `dev`, `uat`, `prod`.
- `endpoint_url`: raw backend-only URL used for approval/promotion. It must pass the existing URL constraints and must not contain credentials.
- `transport`: `streamable_http` or `sse`.
- `auth_type`: `none` or `oauth2`.
- `auth_config_ref`: backend-only registry auth configuration reference for OAuth endpoints. It is required when `auth_type` is `oauth2`, must match the selected auth boundary, and is never returned as a raw value by developer/admin read APIs.
- `auth_metadata`: JSON object with safe non-secret auth metadata only.
- `auth_secret_fingerprint`: optional non-reversible marker when a write-only secret was provided.
- `auth_secret_last_provided_at`: timestamp marker for write-only secret submission.
- `status`: draft/active/disabled/archived style registry status to apply on approval.
- timestamps.

The API never returns `endpoint_url`, `auth_config_ref`, `auth_secret_fingerprint`, `auth_secret_last_provided_at`, raw auth config references, auth codes, bearer tokens, client secrets, cookies, passwords, or provider API keys. Developer/admin DTOs expose safe endpoint host/path, environment, transport, auth type, `hasAuthConfigRef`, `hasAuthMetadata`, and `hasAuthSecret`.

## State Machine

MCP server submission status mirrors provider submissions:

```text
draft -> submitted -> approved
draft -> submitted -> rejected
draft -> submitted -> changes_requested -> draft -> submitted
```

Rules:

- Developers can edit only `draft` and `changes_requested` submissions.
- Updating a `changes_requested` submission resets it to `draft`, clears review comment, and clears submit metadata.
- Developers can submit only `draft` and `changes_requested` submissions.
- Admins can review only `submitted` submissions.
- Approval promotes the server and endpoint rows into the admin registry.

## Security Rules

- Ownership is resolved server-side from `provider_developer_memberships`, not UI state.
- Developers cannot create submissions for providers without active membership.
- Developers cannot update or submit approved/rejected submissions.
- Production no-auth endpoints are rejected before persistence.
- OAuth endpoints must include a backend-only auth config reference matching the chosen auth boundary. Provider-boundary submissions use `provider-auth-config:<providerSlug>` and MCP-server-boundary submissions use `mcp-auth-config:<mcpServerSlug>`.
- OAuth endpoint auth metadata must be safe, non-secret, and optional. Write-only auth secret input only creates a non-reversible presence marker.
- Endpoint URLs must use `http` or `https` and must not include URL credentials.
- Audit metadata must include IDs, slugs, status, environment counts, endpoint environments, and reasons only. It must not include endpoint URLs, auth metadata values, auth secrets, review comments, descriptions, provider responses, tokens, cookies, or API keys.

## API Boundary

Developer routes:

- `GET /developer/mcp-server-submissions`
- `POST /developer/mcp-server-submissions`
- `PATCH /developer/mcp-server-submissions/:submissionId`
- `POST /developer/mcp-server-submissions/:submissionId/submit`

Admin routes:

- `GET /admin/mcp-server-submissions`
- `POST /admin/mcp-server-submissions/:submissionId/review`

Review body:

```json
{
  "decision": "approve",
  "reviewComment": "Approved after endpoint review."
}
```

Developer create/update body:

```json
{
  "providerId": "00000000-0000-4000-8000-000000000001",
  "mcpServerSlug": "checkout",
  "mcpServerDisplayName": "Checkout MCP",
  "description": "Checkout and cart MCP tools.",
  "categorySlug": "commerce",
  "authBoundary": "mcp_server",
  "endpoints": [
    {
      "environment": "dev",
      "endpointUrl": "https://dev-provider.example.com/mcp",
      "transport": "streamable_http",
      "authType": "oauth2",
      "authMetadata": {
        "issuerUrl": "https://auth.provider.example.com",
        "scopeHint": "orders.read carts.write"
      },
      "authConfigRef": "mcp-auth-config:checkout",
      "authSecret": "write-only value",
      "status": "draft"
    }
  ]
}
```

Safe API response:

```json
{
  "submission": {
    "id": "00000000-0000-4000-8000-000000000100",
    "providerSlug": "pinecommerce",
    "mcpServerSlug": "checkout",
    "status": "draft",
    "authBoundary": "mcp_server",
    "endpoints": [
      {
        "id": "00000000-0000-4000-8000-000000000200",
        "environment": "dev",
        "endpointHost": "dev-provider.example.com",
        "endpointPath": "/mcp",
        "transport": "streamable_http",
        "authType": "oauth2",
        "hasAuthConfigRef": true,
        "hasAuthMetadata": true,
        "hasAuthSecret": true,
        "status": "draft"
      }
    ]
  }
}
```

## UI Boundary

Developer portal:

- Add MCP server submission cards to `/developer/submissions`.
- Add a create/edit form for MCP server metadata and endpoint rows.
- Show safe endpoint host/path and flags only.
- Show production no-auth rejection as a safe user-facing error.
- Do not render raw endpoint URL after submit, auth secret, or auth metadata values.

Admin portal:

- Add MCP server submission queue under registry/admin review surfaces.
- Show approve/reject/request-changes for mutable admins.
- Hide mutation controls for read-only admins.
- Indicate production endpoint submissions as security-sensitive.
- Never render raw endpoint URL or secret metadata.

## Audit And Observability

Audit event types to add:

- `developer.mcp_server_submission_created`
- `developer.mcp_server_submission_updated`
- `developer.mcp_server_submission_submitted`
- `developer.mcp_server_submission_access_denied`
- `admin.mcp_server_submission_approved`
- `admin.mcp_server_submission_rejected`
- `admin.mcp_server_submission_changes_requested`

Audit metadata:

- request ID
- actor ID
- provider ID and slug
- submission ID
- MCP server slug
- status/review status
- endpoint environment list
- endpoint count
- safe reason

No endpoint URLs, auth metadata values, auth secrets, descriptions, business metadata values, provider response bodies, tokens, cookies, passwords, auth codes, or API keys.

Observability:

- Route-level expected failures log `requestId` and safe reasons.
- Repository and service failures return safe 503 messages without leaking raw DB/provider details.
- Validation-job observability is deferred to Slice 39.

## Acceptance Criteria

- Developers can create, edit, list, and submit MCP server submissions for owned providers.
- Developers cannot create or mutate submissions for unowned providers.
- Developers cannot mutate approved/rejected submissions.
- Production no-auth endpoint submissions are rejected.
- Endpoint secret input is accepted only as write-only input and never appears in reads, audit, UI, or generated docs.
- MCP Nexus admins can approve lower-environment submissions and promote safe registry rows.
- MCP Nexus admins can approve production endpoint submissions only through security-visible admin review.
- Read-only admins can list but cannot approve/reject/request changes.
- Generated OpenAPI docs include developer/admin submission routes without credential examples.
