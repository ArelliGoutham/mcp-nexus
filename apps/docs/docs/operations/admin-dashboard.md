---
title: Admin Dashboard
---

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enabled read-only registry visibility and server-side admin RBAC. Slice 22 adds provider and MCP server metadata management for `pine_admin`. Slice 23 adds environment-specific MCP endpoint management with safe display and audit boundaries. Slice 24 adds admin-triggered MCP tool discovery and tool metadata review. Slice 25 adds audited status-only controls for providers, MCP servers, endpoints, and tools. Slice 26 adds masked audit event viewing and a safe operations summary. Slice 31 adds runtime safety controls for layered rate limits and emergency kill switches. Slice 32 adds immutable audit receipt and alerting evidence for security-critical operations. Slice 41 adds a unified provider and MCP submission review queue with safe comments, checklist gates, admin/security decisions, and developer-visible feedback. Slice 46 adds [marketplace listing review](./marketplace-listing-review.md) with safe listing details, review decisions, publish eligibility, and publish/unpublish gates.

## Roles

- `pine_admin`: can read admin registry views and manage registry objects in mutation-enabled slices.
- `pine_security_admin`: can read admin registry views and security-oriented operational views.
- `pine_readonly_admin`: can read admin views without mutation rights.
- `end_user`: cannot access admin dashboard APIs or admin pages.

Audit event viewing is protected by the server-side `canViewSecurity` capability. In Slice 26, `pine_admin` and `pine_security_admin` can read masked audit events, while `pine_readonly_admin` can read operational summaries but cannot view audit event rows. React component visibility is not the authorization boundary; the API enforces the role and capability checks.

Runtime safety controls use separate server-side capabilities:

- `pine_readonly_admin` can read safe runtime safety summaries.
- `pine_admin` can read runtime safety summaries. It can activate provider or tool emergency disables only when the server-side runtime safety policy grants that specific activation capability.
- `pine_security_admin` can read runtime safety summaries, activate and deactivate emergency kill switches, and update runtime rate-limit policies.
- `end_user` cannot access runtime safety admin APIs.

Server-side capability flags are authoritative for runtime safety actions. Dashboard button visibility is an operator affordance only and is not the authorization boundary.

## Read-only APIs

- `GET /admin/session`
- `GET /admin/registry/summary`
- `GET /admin/audit-events`
- `GET /admin/operations/summary`
- `GET /admin/providers`
- `GET /admin/providers/:providerSlug`
- `GET /admin/providers/:providerSlug/mcp-servers`
- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools`
- `GET /admin/runtime-safety`
- `GET /admin/marketplace-listings`
- `GET /admin/marketplace-listings/:listingId`
- `GET /admin/reviews`
- `GET /admin/reviews/:resourceType/:resourceId`

## Provider And MCP Server Management

`pine_admin` can create and update provider company metadata and MCP server metadata from the admin dashboard.

Readonly and security-admin roles can inspect registry state but cannot mutate it. Provider and MCP server changes write masked audit events and do not expose endpoint URLs, auth config references, provider tokens, auth codes, cookies, callback state, or raw provider response bodies.

Mutation denials are logged with request and role context so operators can distinguish read-only admin access from attempted registry changes.

## Environment Endpoint Management

`pine_admin` can create and update MCP endpoint metadata per environment under an existing provider MCP server. Endpoint records capture environment, transport, auth type, auth config presence, and lifecycle status.

The admin UI and read APIs display endpoint host and path only. Raw endpoint URLs, URL query strings, URL credentials, and raw auth config references are write-only inputs and are not returned in admin endpoint list or mutation responses.

Production endpoints cannot use `authType: none`. Local, dev, and UAT no-auth endpoints remain available for deterministic testing, but production endpoints must use an OAuth-backed auth config reference that matches the MCP server auth boundary.

Endpoint changes write masked audit events with provider slug, MCP server slug, environment, safe host/path, transport, auth type, auth config presence, and previous/new status. Audit metadata must not contain raw endpoint URLs, auth config refs, tokens, secrets, cookies, auth codes, callback state, or provider response bodies.

## Tool Discovery And Review

`pine_admin` can trigger MCP `tools/list` discovery for an active configured MCP endpoint. Discovery stores sanitized tool metadata only: tool name, wire name, display name, description, schema structure, required scopes, and discovery timestamp.

Newly discovered tools are conservative by default:

- `status: draft`
- `defaultVisibility: hidden`
- `defaultPermission: ask_user`
- `riskLevel: medium`

Rediscovery refreshes discovered display/schema metadata and the discovery timestamp, but it preserves previously reviewed admin classification fields such as risk, default visibility, default permission, and status.

OAuth-backed provider endpoints currently return the safe operational failure `provider_auth_required_for_discovery` until service-account/provider discovery credentials are added. Local/dev/UAT no-auth endpoints can be discovered for controlled testing when endpoint policy allows them.

The admin dashboard does not render raw input or output schemas. It shows safe schema field counts and reviewed classification fields. Tool update forms let `pine_admin` review display name, description, risk, default permission, default visibility, and status. `pine_security_admin` and `pine_readonly_admin` can inspect tool metadata but cannot trigger discovery or update tool metadata.

Tool discovery and metadata updates write masked audit events. Audit metadata contains safe slugs, environment, endpoint environment, status, counts, failure code, changed field names, and request ID. It must not contain endpoint URLs, auth config refs, provider tokens, provider response bodies, cookies, auth codes, callback state, or raw schema examples/defaults.

## Provider Endpoint Validation Evidence

Slice 39 adds provider-side MCP endpoint validation evidence to admin review.
Provider developers can request validation for owned MCP endpoint submissions,
but Pine admins still control approval and production promotion.

Admin review uses:

- `GET /admin/mcp-server-submissions/:submissionId/validation-runs`
- `POST /admin/mcp-server-submissions/:submissionId/review`

The review endpoint accepts an optional `validationOverrideReason`. Approval
fails closed unless every submitted endpoint has a current latest validation run
with status `passed`. Missing, failed, blocked, running, queued, or stale
validation evidence blocks standard approval. The staleness threshold is
environment-configured with `MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS`.

Only security-visible admins can use a validation override. The override must
include an explicit reason and writes masked audit metadata. The audit metadata
captures safe identifiers, decision, validation status summary, and reason
length. It does not include endpoint URLs, auth config references, raw auth
metadata, headers, provider response bodies, tokens, cookies, auth codes,
passwords, API keys, OAuth client secrets, or request bodies.

Validation worker configuration is environment-driven:

- `MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER`
- `MCP_ENDPOINT_VALIDATION_QUEUE_NAME`
- `MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY`
- `MCP_ENDPOINT_VALIDATION_TIMEOUT_MS`
- `MCP_ENDPOINT_VALIDATION_MAX_RETRIES`
- `MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS`

Local and test environments can use the deterministic memory adapter.
Production must use the Redis/BullMQ adapter and fails closed during startup if
validation queue readiness cannot be verified.

Safe troubleshooting should use the validation run status, safe failure code,
safe failure message, check type, check status, retryability, safe HTTP status,
duration, environment, and request or run IDs. Operators should not ask
providers to paste raw endpoint URLs with credentials, raw auth references,
headers, tokens, OAuth metadata documents, provider response bodies, or
request/response captures into tickets, screenshots, logs, or docs.

## Tool Preview Review Handoff

Slice 40 adds sanitized MCP tool preview evidence to the admin MCP server
submission review surface. Provider developers can request `tools/list` preview
runs for owned submissions, but those records remain advisory until a Pine admin
imports them into the existing admin tool review workflow.

Admin review uses:

- `GET /admin/mcp-server-submissions/:submissionId/tool-previews`
- `POST /admin/tool-preview-runs/:previewRunId/import`

Read-only admins can inspect sanitized preview runs, tool items, masking
statuses, schema fingerprints, warnings, and advisory suggestions. Admins with
registry mutation capability can import completed preview runs. High-risk or
restricted advisory risk suggestions require security-visible admin capability
where policy requires it.

Importing preview evidence creates or updates admin-reviewable tool metadata
with conservative defaults and does not auto-enable runtime tools. Pine admins
retain final risk, status, default visibility, default permission, and customer
exposure decisions.

Tool preview import writes safe audit events:

- `admin.mcp_tool_preview_imported`
- `admin.mcp_tool_preview_import_denied`

Audit metadata contains safe run IDs, submission IDs, slugs, counts, decisions,
and reason codes only. Admin tool preview reads and imports must not expose raw
endpoint URLs, auth config references, raw auth metadata, tokens, cookies, API
keys, OAuth authorization codes, passwords, raw headers, raw provider response
bodies, or raw rejected schemas.

## Unified Submission Review Queue

Slice 41 adds a unified review queue for submitted provider profile drafts and
submitted MCP server drafts. The queue is separate from the legacy
provider-only and MCP-only review lists, but it promotes approved submissions
through the same controlled registry paths.

Admin review uses:

- `GET /admin/reviews`
- `GET /admin/reviews/:resourceType/:resourceId`
- `POST /admin/reviews/:resourceType/:resourceId/comments`
- `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
- `POST /admin/reviews/:resourceType/:resourceId/decision`

`pine_readonly_admin` can list the queue and read safe detail evidence, but it
cannot add comments, update checklist gates, or apply decisions. `pine_admin`
can process standard submissions. Production-sensitive approval gates,
validation overrides, high-risk tool preview gates, and restricted review gates
require a security-visible admin capability where policy requires it.

Review comments are safe text only. Pine Connect rejects unsafe comments before
persistence when they look like tokens, cookies, passwords, API keys, OAuth
authorization codes, endpoint URLs, or other secret-bearing material. Admins can
mark comments as internal-only or developer-visible. Developer-visible comments
are intended for actionable change requests and never include backend-only
metadata.

Review checklist state tracks safe standard and validation/tool-preview gates.
Checklist updates and decisions write masked audit events with safe resource
IDs, changed fields, decisions, and reason codes. Audit metadata does not store
raw comment bodies, endpoint URLs, auth config references, auth metadata,
provider response bodies, raw rejected schemas, tokens, cookies, auth codes,
passwords, or API keys.

Operational logs for review reads and mutations include request ID, actor user
ID where available, resource type, resource ID, safe result status, safe reason
code, and duration. Logs must not include raw comments, provider payloads,
endpoint URLs, auth refs, auth metadata, provider credentials, or rejected raw
schemas.

## Status Controls And Runtime Enforcement

`pine_admin` can change lifecycle status without opening full metadata edit forms. Status controls are available for provider companies, MCP servers, environment endpoints, and individual tools.

Status-only mutations accept only `draft`, `active`, `disabled`, or `archived`. Mutation responses return safe identifiers, display fields, `previousStatus`, and `newStatus`. They do not return raw endpoint URLs, auth config references, provider payloads, tokens, cookies, auth codes, callback state, or raw schema bodies.

`pine_readonly_admin` and `pine_security_admin` can inspect status labels but cannot change them. End users cannot access admin status APIs.

Runtime routing enforces registry status before downstream provider MCP calls. A provider, MCP server, endpoint, or tool must be `active` before a tool call can proceed. Disabled, draft, or archived records are denied before provider connection, permission, token vault, or downstream MCP execution work is attempted.

Status changes write masked audit events with safe slugs or IDs, request ID, runtime environment, `changedFields: ['status']`, `previousStatus`, and `newStatus`. Endpoint status audit metadata includes the endpoint environment but intentionally omits host/path, transport, auth type, auth-config presence, raw endpoint URLs, and auth config references.

Forbidden status mutation attempts do not write mutation audit events because no registry state changed. They follow the existing admin mutation-denial observability path and emit safe structured warning logs with request ID, actor, and role context.

## Runtime Safety Controls

The admin dashboard can show runtime safety controls for emergency disable records and rate-limit policies. The read surface returns safe DTOs only: scope, environment, active state, registry slugs or IDs, tool wire name, risk class, retry metadata, timestamps, and actor aliases. It does not return provider payloads, raw endpoint URLs, auth config references, credentials, cookies, callback state, Redis keys, database URLs, or raw user identifiers.

Emergency kill switches can target four scopes:

- `provider`
- `mcp_server`
- `endpoint`
- `tool`

An active emergency kill switch takes priority over normal active registry status. Runtime routing checks emergency controls before external MCP calls, and more specific matching controls are reported when multiple records apply to the same target.

Runtime rate limits are layered and cumulative. A tool call can be denied by a user, user-provider, user-provider-MCP, user-provider-MCP-endpoint, or user-provider-MCP-tool policy. Production limit values are not documented as fixed numbers and must come from environment configuration or runtime policy storage. High-risk or restricted tools can use stricter configured policies than low-risk read-only tools.

Production runtime safety fails closed. If Pine Connect cannot load runtime safety policy data, validate an evaluator response, or consume the configured rate-limit counter, the router denies the call before token-vault or downstream provider work and records the safe reason `runtime_safety_policy_unavailable`.

Rate-limit denials and emergency kill-switch denials write masked audit events with safe target metadata, scope or policy identifiers, retry/reset metadata when available, and request context. Kill-switch activation, deactivation, and rate-limit policy updates also write masked audit events. Admin mutation denials use safe structured warnings and access-denied responses without echoing submitted secret-like values.

Residual risk: runtime safety mutation services currently write their audit event after the repository mutation succeeds. Until a later transaction/outbox refactor makes the mutation and audit write atomic, a post-mutation audit failure can leave the safety record changed while surfacing the failure to the caller.

## Immutable Audit And Alerting Evidence

Slice 32 wraps enabled audit writers with immutable receipt and alert sinks. The primary database audit row remains query-optimized for the dashboard, while the immutable sink records hash-chain receipts with sequence, previous hash, event hash, algorithm, and sink ID. Alert sinks receive sanitized security alerts for direct kill-switch activation, repeated auth/routing failures, provider refresh or revoke failures, repeated runtime denials, high-risk tool-call spikes, repeated tool-call failures, and immutable audit write failures.

Local and development environments can use deterministic memory sinks or append-only file sinks for evidence. Production requires file sinks, fail-closed immutable audit behavior, and absolute file paths through `IMMUTABLE_AUDIT_SINK=file`, `IMMUTABLE_AUDIT_FAIL_CLOSED=true`, `IMMUTABLE_AUDIT_FILE_PATH`, `ALERT_SINK=file`, and `ALERT_FILE_PATH`.

Run sanitized local smoke evidence with:

```bash
pnpm smoke:phase3:audit-alerting
```

The smoke does not start services or require network access. Its output contains only safe synthetic event metadata, source/config evidence, hash-chain receipt summaries, and alert coverage rows. It must not include provider tokens, refresh tokens, auth codes, cookies, callback state, endpoint URLs, database URLs, Redis URLs, auth config references, raw user identifiers, or provider payloads.

## High-Risk Tool Confirmation Evidence

Slice 33 requires high-risk and restricted tool calls to pause for explicit user confirmation before Pine Connect resolves provider credentials or routes to external MCPs. The router denies unconfirmed calls with `confirmation_required`, and approved retries are scoped to the same user, provider, MCP server, tool, and request intent.

MCP clients should handle `confirmation_required` by presenting the returned confirmation URL to the signed-in user. After approval, the client retries the same tool call once with the returned confirmation token in Pine Connect's reserved confirmation argument field. Clients must not store confirmation tokens, log them, place them in history, or reuse them. Expired, reused, or request-mismatched approvals must start a fresh confirmation flow.

Run sanitized local smoke evidence with:

```bash
pnpm smoke:phase3:high-risk-confirmation
```

The smoke does not start services or require network access. Its output contains only safe synthetic result codes and sanitized metadata proving confirmation-required behavior, one-time consumption, expiry protection, mismatch protection, and safe-output checks. It must not include provider tokens, refresh tokens, auth codes, cookies, callback state, endpoint URLs, raw tool arguments, confirmation tokens, token hashes, database URLs, Redis URLs, auth config references, raw user identifiers, or provider payloads.

## Audit Viewer And Operations Summary

The admin dashboard can show a masked audit event viewer for security-capable admins and an operations summary for admin roles. The audit viewer reads `GET /admin/audit-events`, which requires `canViewSecurity`. The operations summary reads `GET /admin/operations/summary`, which is available to admin roles with normal admin dashboard read access.

Audit filters are parsed server-side and reject invalid values without echoing raw query input. Supported filters include event type, target type, environment, decision, actor alias/source value, created-after, created-before, and a bounded limit. The default limit is 50 and the API caps the limit at 100.

Audit and operations load failures use safe operational states. Invalid filters return a safe validation error. Audit or operations reader failures return a safe unavailable state with request context suitable for support, but without provider payloads, endpoint URLs, credentials, cookies, auth codes, callback state, or raw metadata.

The audit read model masks persisted metadata before returning it to the dashboard. Metadata may include safe slugs, target identifiers, environment, decision, status names, field names, counts, and redaction markers. It must not expose provider tokens, refresh tokens, authorization codes, cookies, callback state, endpoint URLs, provider response bodies, database URLs, Redis URLs, auth config references, or raw user identifiers. Actor identifiers are returned as deterministic aliases instead of raw user IDs.

The operations summary reports registry and recent audit-signal-derived health for the current runtime environment. It is useful for seeing configured provider/server/endpoint/tool totals, active/degraded/unavailable provider counts, and the most recent denied/error audit signal that may explain degraded health.

Known limitation: Slice 26 does not perform live credentialed provider health probes. Provider health is derived from registry status plus recent masked audit decisions and error signals. Active provider probing, provider-specific credentials, and probe scheduling remain later production hardening work.

## Mutation APIs

- `POST /admin/providers`
- `PATCH /admin/providers/:providerSlug`
- `PATCH /admin/providers/:providerSlug/status`
- `POST /admin/providers/:providerSlug/mcp-servers`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/status`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment/status`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools/discover`
- `PATCH /admin/tools/:toolId`
- `PATCH /admin/tools/:toolId/status`
- `POST /admin/runtime-safety/kill-switches`
- `POST /admin/runtime-safety/kill-switches/:id/deactivate`
- `POST /admin/runtime-safety/rate-limit-policies`
- `POST /admin/reviews/:resourceType/:resourceId/comments`
- `PATCH /admin/reviews/:resourceType/:resourceId/checklist`
- `POST /admin/reviews/:resourceType/:resourceId/decision`

## Masking boundary

The admin dashboard overview must not expose provider tokens, refresh tokens, auth codes, session cookies, callback state, raw provider response bodies, raw endpoint URLs, endpoint query strings, URL credentials, auth config references, database URLs, Redis URLs, raw user identifiers, or raw schema example/default/const values.
