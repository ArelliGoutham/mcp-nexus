---
title: Slice 11B Validation Runbook
---

Slice 11B validates Pine Connect end to end after the documentation portal and
OpenAPI foundation are in place.

Validation scope:

- Local no-auth MCP can be registered and called in local/dev.
- Local no-auth MCP is blocked in prod configuration.
- Live Swiggy MCP can be configured for the target environment.
- A user can connect Swiggy auth where credentials and callback allow-lists are
  available.
- A user can grant Swiggy tool permissions.
- An approved Swiggy tool call can route through Pine Connect.
- An unapproved Swiggy tool call is blocked before the downstream provider.
- Audit events and logs remain masked.

Do not record real Swiggy credentials or tokens in this document.
