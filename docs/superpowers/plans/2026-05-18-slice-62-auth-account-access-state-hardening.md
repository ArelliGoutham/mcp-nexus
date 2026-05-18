# Slice 62: Auth, Account, And Access-State Experience Hardening

> **Process:** Follow `docs/engineering/agent-development-process.md`. Auth-adjacent work must pass
> explicit audit, observability, and no-secrets review before completion.

**Status:** Implemented  
**Parent roadmap:** `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`  
**Design source:** `docs/design/mcp-nexus-design-prototype.html`

## Goal

Replace plain text sign-in, denied, loading, and error surfaces with a consistent MCP Nexus pattern
that tells the user what happened, why it happened, and the next safe action, without implying MCP
Nexus owns credentials.

## Ownership

- `apps/web/src/components/mcp-nexus/*`
- `apps/web/src/components/admin/admin-access-state.tsx`
- `apps/web/src/components/developer/developer-portal-view.tsx`
- Customer/account/auth-adjacent components that render sign-in-required states
- Focused tests for affected states

## Tasks

- [x] Spec check: identified admin access states, developer loading/sign-in/denied/unavailable
  states, and the customer connector sign-in-required state as the Slice 62 scope.
- [x] Red: added failing tests for actionable denied and sign-in-required copy.
- [x] Green: add a reusable MCP Nexus access-state card primitive with icon, title, description,
  details, and actions.
- [x] Green: migrated admin access denied/sign-in, developer access denied/sign-in/loading/error,
  and customer connector sign-in-required states to the shared pattern.
- [x] Green: keep default Keycloak credential screens active; do not add custom login capture or
  password proxy behavior.
- [x] Security review after task: verify no token, auth code, cookie, session secret, password field,
  or provider credential appears in app code, tests, logs, or docs.
- [x] Audit eligibility check after task: applicable for auth/session-adjacent UX; verify no new
  audit event is required because no auth decision or mutation behavior changes.
- [x] Observability eligibility check after task: not applicable unless request/session handling is
  changed.
- [x] Code quality check: denied/sign-in markup now lives in `McpNexusAccessStateCard`.
- [x] Focused verification: affected component tests and web typecheck.
- [x] Final verification: `git diff --check`.

## Verification

- `pnpm --filter @pine-connect/web exec vitest run src/components/admin/admin-access-state.test.tsx src/components/developer/developer-portal-view.test.tsx src/components/__tests__/connector-catalog-view.test.tsx`
- `pnpm --filter @pine-connect/web typecheck`
- `git diff --check`

## Acceptance Criteria

- Denied states are visually distinct and actionable in customer, admin, and developer contexts.
- Sign-in-required states clearly state that Keycloak handles credentials.
- Reset session and logout controls remain visible only where the page already exposes them.
- No server-side RBAC, session, OAuth, or credential flow changes are introduced.

## Residual Boundary

Custom Keycloak theme work remains disabled and out of scope.
