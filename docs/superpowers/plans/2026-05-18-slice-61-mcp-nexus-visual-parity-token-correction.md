# Slice 61: MCP Nexus Visual Parity And Design Token Correction

> **Process:** Follow `docs/engineering/agent-development-process.md`. Use test-first where practical,
> keep changes environment/config driven, avoid hardcoded operational values, and run the compliance
> gates before committing.

**Status:** Implemented locally  
**Parent roadmap:** `docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md`  
**Design source:** `docs/design/mcp-nexus-interface-design-system.md` and
`docs/design/mcp-nexus-design-prototype.html`

## Goal

Bring shared MCP Nexus visual primitives closer to the approved prototype so customer, admin,
developer, auth-adjacent, and docs surfaces use one visual language instead of a mix of Pine Connect
and MCP Nexus styling.

## Ownership

- `apps/web/src/components/mcp-nexus/*`
- `apps/web/src/styles/mcp-nexus-*.css`
- Focused shell tests under `apps/web/src/components/**`

## Tasks

- [x] Spec check: confirm Slice 60 navigation ownership remains intact before editing.
- [x] Red: add or update focused tests that protect MCP Nexus brand mark rendering, profile menu
  controls, and sidebar active/hover affordance classes without brittle snapshots.
- [x] Green: replace leftover `PC` brand mark usage in shared shells with the MCP Nexus grid icon.
- [x] Green: update profile dropdown actions to use icon + label rows and a clear theme switch
  affordance.
- [x] Green: tune shared sidebar, tab, button, profile, and panel primitives so light and dark hover
  states remain visible and consistent with the prototype.
- [x] Review: verify no route, role, tenant, credential, or endpoint value is hardcoded in visual
  primitives.
- [x] Code quality check: keep shell behavior in React components and visual-only rules in shared
  CSS tokens/primitives.
- [x] Audit eligibility check after task: not applicable because this slice only changes shared
  visual presentation and tests, not auth/session decisions or mutations.
- [x] Observability eligibility check after task: not applicable because this is visual-only.
- [x] Focused verification: shell tests and web typecheck.
- [x] Final verification: `git diff --check`.

## Verification Notes

- `pnpm --filter @pine-connect/web exec vitest run src/components/mcp-nexus/product-shell.test.tsx src/components/admin/admin-shell.test.tsx src/components/developer/developer-shell.test.tsx src/components/__tests__/user-portal-shell.test.tsx`
- `pnpm --filter @pine-connect/web typecheck`
- `git diff --check`

## Acceptance Criteria

- MCP Nexus logo/icon is consistent across shared product shells.
- Profile menu has clear, accessible actions and theme switching.
- Sidebar active and hover states are readable in light and dark themes.
- Existing route navigation de-duplication from Slice 60 still passes.
- No backend contract, audit event, token handling, RBAC, or provider routing behavior changes.

## Residual Boundary

This slice does not redesign every page body. It corrects shared primitives so later slices can
consume consistent styling.
