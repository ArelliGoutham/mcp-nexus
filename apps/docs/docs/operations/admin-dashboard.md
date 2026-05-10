---
title: Admin Dashboard
---

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enabled read-only registry visibility and server-side admin RBAC. Slice 22 adds provider and MCP server metadata management for `pine_admin`.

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

## Provider And MCP Server Management

`pine_admin` can create and update provider company metadata and MCP server metadata from the admin dashboard.

Readonly and security-admin roles can inspect registry state but cannot mutate it. Provider and MCP server changes write masked audit events and do not expose endpoint URLs, auth config references, provider tokens, auth codes, cookies, callback state, or raw provider response bodies.

Mutation denials are logged with request and role context so operators can distinguish read-only admin access from attempted registry changes.

## Mutation APIs

- `POST /admin/providers`
- `PATCH /admin/providers/:providerSlug`
- `POST /admin/providers/:providerSlug/mcp-servers`
- `PATCH /admin/providers/:providerSlug/mcp-servers/:mcpServerSlug`

## Masking boundary

The admin dashboard overview must not expose provider tokens, refresh tokens, auth codes, session cookies, callback state, raw provider response bodies, endpoint query strings, or auth config references.
