# Slice 63: Docs And Developer Portal Experience Parity

> **Process:** Follow `docs/engineering/agent-development-process.md`. Documentation changes must pass
> link/no-secrets review and avoid real credentials, callback states, provider evidence, or tokens.

**Status:** Ready for implementation  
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

- [ ] Spec check: compare docs and developer routes to the prototype and Slice 61 primitives.
- [ ] Red: add/adjust tests for docs brand/nav actions and developer shell/access-state behavior.
- [ ] Green: update docs shell brand, top actions, sidebar, right rail, hover, code, callout, and
  content spacing to align with the MCP Nexus docs prototype.
- [ ] Green: ensure developer portal consumes shared MCP Nexus shell and access-state primitives.
- [ ] Green: remove stale Pine Connect labels from docs/developer surfaces that have been rebranded
  to MCP Nexus, while preserving historical/product docs where appropriate.
- [ ] No-secrets review after task: docs/examples must not contain raw tokens, API keys, passwords,
  session cookies, auth codes, or provider secrets.
- [ ] Audit eligibility check after task: not applicable for static docs/visual developer portal
  presentation changes unless behavior is changed.
- [ ] Observability eligibility check after task: not applicable unless request handling changes.
- [ ] Code quality check: keep docs navigation and content rendering separated.
- [ ] Focused verification: docs typecheck/build if available, affected web tests, and web typecheck.
- [ ] Final verification: `git diff --check`.

## Acceptance Criteria

- Docs route visually matches the approved MCP Nexus docs direction closely enough for stakeholder
  review.
- Docs left hover/active states and right rail are visible and accessible in light and dark themes.
- Developer portal denied and empty states are not plain text.
- Changed docs do not expose secrets or production-only data.

## Residual Boundary

This slice does not publish SDK packages or change generated OpenAPI semantics.
