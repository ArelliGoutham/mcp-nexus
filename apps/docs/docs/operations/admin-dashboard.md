---
title: Admin Dashboard
---

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enabled read-only registry visibility and server-side admin RBAC. Slice 22 adds provider and MCP server metadata management for `pine_admin`. Slice 23 adds environment-specific MCP endpoint management with safe display and audit boundaries. Slice 24 adds admin-triggered MCP tool discovery and tool metadata review. Slice 25 adds audited status-only controls for providers, MCP servers, endpoints, and tools.

## Roles

- `pine_admin`: can read admin registry views and manage registry objects in mutation-enabled slices.
- `pine_security_admin`: can read admin registry views and security-oriented operational views.
- `pine_readonly_admin`: can read admin views without mutation rights.
- `end_user`: cannot access admin dashboard APIs or admin pages.

## Read-only APIs

- `GET /admin/session`
- `GET /admin/registry/summary`
- `GET /admin/providers`
- `GET /admin/providers/:providerSlug`
- `GET /admin/providers/:providerSlug/mcp-servers`
- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `GET /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/tools`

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

## Status Controls And Runtime Enforcement

`pine_admin` can change lifecycle status without opening full metadata edit forms. Status controls are available for provider companies, MCP servers, environment endpoints, and individual tools.

Status-only mutations accept only `draft`, `active`, `disabled`, or `archived`. Mutation responses return safe identifiers, display fields, `previousStatus`, and `newStatus`. They do not return raw endpoint URLs, auth config references, provider payloads, tokens, cookies, auth codes, callback state, or raw schema bodies.

`pine_readonly_admin` and `pine_security_admin` can inspect status labels but cannot change them. End users cannot access admin status APIs.

Runtime routing enforces registry status before downstream provider MCP calls. A provider, MCP server, endpoint, or tool must be `active` before a tool call can proceed. Disabled, draft, or archived records are denied before provider connection, permission, token vault, or downstream MCP execution work is attempted.

Status changes write masked audit events with safe slugs or IDs, request ID, runtime environment, `changedFields: ['status']`, `previousStatus`, and `newStatus`. Endpoint status audit metadata includes the endpoint environment but intentionally omits host/path, transport, auth type, auth-config presence, raw endpoint URLs, and auth config references.

Forbidden status mutation attempts do not write mutation audit events because no registry state changed. They follow the existing admin mutation-denial observability path and emit safe structured warning logs with request ID, actor, and role context.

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

## Masking boundary

The admin dashboard overview must not expose provider tokens, refresh tokens, auth codes, session cookies, callback state, raw provider response bodies, raw endpoint URLs, endpoint query strings, URL credentials, auth config references, or raw schema example/default/const values.
