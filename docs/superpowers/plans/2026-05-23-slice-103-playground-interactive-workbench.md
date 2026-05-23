# Slice 103: Playground Interactive Workbench

**Status:** Complete  
**Phase:** Phase 13 - Playground Service  
**Date:** 2026-05-23

## Goal

Wire the standalone MCP Nexus Playground workbench UI to the existing playground-owned API routes
so a local operator can create a simulation run, step through deterministic MCP behavior, and view
sanitized evidence from the browser.

## Required Process

- Follow `docs/engineering/agent-development-process.md`.
- Use TDD: write a failing UI test before implementation.
- Keep the playground standalone; do not link existing portals to the playground.
- Do not add Dockerfiles, deployment manifests, public hostnames, or production execution.
- Keep all environment-specific values config-driven.

## Scope

In scope:

- Enable the scenario/client controls when the playground is enabled.
- Add a run action that creates a playground run through `POST /api/playground/runs`.
- Add a simulation step action through `POST /api/playground/runs/{runId}/steps`.
- Render run status, step timeline, safe reason codes, and sanitized evidence preview.
- Add safe loading and error states using the API error body.

Out of scope:

- Real provider execution.
- Production execution.
- Authentication integration beyond existing route gates.
- Portal-to-playground navigation links.
- Dockerfiles or deployment image definitions.

## Owned Files

- `apps/playground/src/components/playground-workbench.tsx`
- `apps/playground/src/app/page.test.tsx`
- `apps/playground/src/server/playground-route-runtime.ts`
- `apps/playground/src/server/playground-route-runtime.test.ts`
- `apps/playground/src/app/globals.css`
- `docs/superpowers/plans/2026-05-23-slice-103-playground-interactive-workbench.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Tasks

- [x] Red: add UI tests for enabled controls, run creation, step simulation, evidence fetch, and safe
      API error rendering.
- [x] Green: convert the workbench to a client-side interactive component.
- [x] Green: add a client profile selector using existing API contract values.
- [x] Green: wire run creation and next-step simulation to the existing API routes.
- [x] Green: wire evidence preview fetch and render sanitized JSON.
- [x] Green: keep local run state stable across route runtime module reloads.
- [x] Refactor: keep fetch helpers local, typed, and secret-safe.
- [x] Update Phase 13 tracker with Slice 103 completion notes.
- [x] Run focused playground app tests and typecheck.
- [x] Run Phase 13 release smoke.

## Security Review Requirements

- No raw prompts, raw tool arguments, provider payloads, tokens, cookies, auth codes, database URLs,
  Redis URLs, private keys, or request authorization values may render in the workbench.
- API errors must use safe server-provided messages only.
- Production execution remains blocked by existing server route gates.

## SDK Impact

SDK impact is not expected because the change only wires playground-local UI to playground-local API
routes and does not modify public API or SDK packages.

## Audit And Observability Eligibility

The browser-only UI wiring is not audit-eligible by itself. Server routes already own run state and
safe response boundaries. Future persisted run history or authenticated playground usage would need
audit events.

## Verification

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm smoke:phase13:playground-release
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

Completed verification:

```bash
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app test -- playground-route-runtime.test.ts
pnpm --filter @pine-connect/playground-app test -- page.test.tsx
pnpm --filter @pine-connect/playground-app lint
pnpm smoke:phase13:playground-release
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

Browser verification:

- Loaded `http://localhost:3003` from the Slice 103 worktree.
- Clicked `Run simulation`, then `Export evidence preview`.
- Confirmed run timeline, `playground-sanitized-json`, and `permission_and_scope_allowed` rendered.
- Confirmed the DOM did not contain obvious `Bearer`, access-token, or cookie leak patterns.
