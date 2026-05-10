---
title: Admin Dashboard
---

The Pine Connect admin dashboard is the internal management surface for registry and operational workflows.

Slice 21 enables read-only registry visibility and server-side admin RBAC. It does not enable admin mutations.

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

## Masking boundary

The admin dashboard overview must not expose provider tokens, refresh tokens, auth codes, session cookies, callback state, raw provider response bodies, endpoint query strings, or auth config references.
