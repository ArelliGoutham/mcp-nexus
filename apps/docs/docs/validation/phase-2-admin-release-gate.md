---
title: Phase 2 Admin Release Gate
---

Phase 2 can be locally release-gated when the admin dashboard hardening checks below pass.

## Codex-Owned Admin Checks

- Admin portal routes are separate from the customer portal.
- Admin API access is enforced server-side.
- `end_user` cannot access admin APIs or admin pages.
- `pine_readonly_admin` can read admin views but cannot mutate registry objects.
- `pine_admin` can manage provider, MCP server, endpoint, and tool metadata.
- Tool discovery and metadata review workflows exist.
- Provider, MCP server, endpoint, and tool status controls affect runtime routing policy.
- Admin mutations write safe audit events.
- Audit and operations views return masked read models.
- Generated OpenAPI docs include admin session, registry, audit, operations, and mutation endpoints.

## Commands

```bash
pnpm smoke:phase2:admin-release
pnpm --filter @pine-connect/api test -- admin-route.test.ts openapi-generation.test.ts
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
pnpm --filter @pine-connect/docs build
pnpm typecheck
```

The evidence command writes `docs/templates/phase-2-admin-release-evidence.md`.

Command rows default to `pending`; after running the remaining commands, regenerate the evidence with `PHASE2_ADMIN_COMMAND_CHECKS_JSON` set to sanitized command summaries. Include only short pass/fail summaries, not raw command output or environment-specific values.

## RBAC Matrix

| Role | Registry read | Registry mutation | Security/audit view |
| --- | --- | --- | --- |
| `pine_admin` | allow | allow | allow |
| `pine_security_admin` | allow | deny | allow |
| `pine_readonly_admin` | allow | deny | deny |
| `end_user` | deny | deny | deny |

## Masking Boundary

Never include provider tokens, refresh tokens, auth codes, cookies, callback state, raw provider response bodies, endpoint URLs with query strings, database URLs, Redis URLs, unmasked user identifiers, or screenshots that reveal sensitive runtime material in release evidence.

## Status Rule

- **Phase 2 locally release-gated:** release checks pass and command evidence rows are sanitized.
- **Production-ready:** local gate plus deployment-specific Keycloak role mapping, database migration verification, audit sink configuration, log redaction verification, and environment-specific admin access checks.
