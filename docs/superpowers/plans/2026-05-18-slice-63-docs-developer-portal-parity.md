# Slice 63: Docs And Developer Portal Experience Parity

> **Process:** Follow `docs/engineering/agent-development-process.md`. Documentation changes must pass
> link/no-secrets review and avoid real credentials, callback states, provider evidence, or tokens.

**Status:** Implemented
**Parent roadmap:** `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`  
**Prototype reference:** `docs/design/mcp-nexus-design-prototype.html#docs`

## Goal

Bring docs and developer onboarding surfaces up to MCP Nexus visual parity, including readable dark
theme styles, active/hover states, code/API panels, right-rail affordances, and developer access
state consistency.

## Ownership

- `apps/docs/src/components/*`
- `apps/docs/src/styles/docs.css`
- `apps/docs/src/lib/*` when navigation labels need correction
- Developer portal page components under `apps/web/src/components/developer/*`
- Focused docs/developer tests where available

## Tasks

- [x] Spec check: compared docs shell/sidebar/right rail and developer shell/access states to the
  prototype and Slice 61 primitives.
- [x] Red: added docs shell contract coverage for brand icon, search, actions, and navigation
  landmarks; reused developer shell/access-state tests from Slice 62.
- [x] Green: update docs shell brand, top actions, sidebar, right rail, hover, code, callout, and
  content spacing to align with the MCP Nexus docs prototype.
- [x] Green: ensure developer portal consumes shared MCP Nexus shell and access-state primitives.
- [x] Green: remove stale Pine Connect labels from docs/developer surfaces that have been rebranded
  to MCP Nexus, while preserving historical/product docs where appropriate.
- [x] No-secrets review after task: docs/examples must not contain raw tokens, API keys, passwords,
  session cookies, auth codes, or provider secrets.
- [x] Audit eligibility check after task: not applicable for static docs/visual developer portal
  presentation changes unless behavior is changed.
- [x] Observability eligibility check after task: not applicable unless request handling changes.
- [x] Code quality check: kept docs shell navigation/actions separate from content rendering.
- [x] Focused verification: docs shell test, docs typecheck/check, affected developer web tests.
- [x] Final verification: `git diff --check`.

## Verification

- `pnpm --filter @pine-connect/docs exec vitest run src/components/docs-shell.test.ts`
- `pnpm --filter @pine-connect/docs typecheck`
- `pnpm --filter @pine-connect/docs check`
- `pnpm --filter @pine-connect/web exec vitest run src/components/developer/developer-shell.test.tsx src/components/developer/developer-portal-view.test.tsx`
- `git diff --check`

## Acceptance Criteria

- Docs route visually matches the approved MCP Nexus docs direction closely enough for stakeholder
  review.
- Docs left hover/active states and right rail are visible and accessible in light and dark themes.
- Developer portal denied and empty states are not plain text.
- Changed docs do not expose secrets or production-only data.

## Residual Boundary

This slice does not publish SDK packages or change generated OpenAPI semantics.
