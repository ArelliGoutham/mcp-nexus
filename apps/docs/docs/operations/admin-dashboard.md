---
title: Admin Dashboard
---

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enabled read-only registry visibility and server-side admin RBAC. Slice 22 adds provider and MCP server metadata management for `pine_admin`. Slice 23 adds environment-specific MCP endpoint management with safe display and audit boundaries.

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

## Provider And MCP Server Management

`pine_admin` can create and update provider company metadata and MCP server metadata from the admin dashboard.

Readonly and security-admin roles can inspect registry state but cannot mutate it. Provider and MCP server changes write masked audit events and do not expose endpoint URLs, auth config references, provider tokens, auth codes, cookies, callback state, or raw provider response bodies.

Mutation denials are logged with request and role context so operators can distinguish read-only admin access from attempted registry changes.

## Environment Endpoint Management

`pine_admin` can create and update MCP endpoint metadata per environment under an existing provider MCP server. Endpoint records capture environment, transport, auth type, auth config presence, and lifecycle status.

The admin UI and read APIs display endpoint host and path only. Raw endpoint URLs, URL query strings, URL credentials, and raw auth config references are write-only inputs and are not returned in admin endpoint list or mutation responses.

Production endpoints cannot use `authType: none`. Local, dev, and UAT no-auth endpoints remain available for deterministic testing, but production endpoints must use an OAuth-backed auth config reference that matches the MCP server auth boundary.

Endpoint changes write masked audit events with provider slug, MCP server slug, environment, safe host/path, transport, auth type, auth config presence, and previous/new status. Audit metadata must not contain raw endpoint URLs, auth config refs, tokens, secrets, cookies, auth codes, callback state, or provider response bodies.

## Mutation APIs

- `POST /admin/providers`
- `PATCH /admin/providers/:providerSlug`
- `POST /admin/providers/:providerSlug/mcp-servers`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug`
- `POST /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug/endpoints/:environment`

## Masking boundary

The admin dashboard overview must not expose provider tokens, refresh tokens, auth codes, session cookies, callback state, raw provider response bodies, raw endpoint URLs, endpoint query strings, URL credentials, or auth config references.
