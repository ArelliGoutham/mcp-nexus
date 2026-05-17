# Slice 56 Admin UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the admin portal into the MCP Nexus governance console while preserving existing backend RBAC, audit, masking, runtime policy, and admin API behavior.

**Architecture:** Keep existing Next.js admin routes and `admin-api-client` contracts. Introduce focused pure view-model helpers and small admin UI components where needed, then refactor the current shell and registry overview into compact governance, registry, policy, operations, audit, commercial, runtime safety, and account surfaces using existing MCP Nexus tokens and primitives.

**Tech Stack:** Next.js app router, React client components, TypeScript, Vitest with Testing Library, existing admin API client, MCP Nexus product shell/primitives, CSS tokens from Slice 53, browser/Playwright visual QA, no-secrets scans.

---

## Required Process

All implementation work must follow `docs/engineering/agent-development-process.md`.

For every task below, complete this review block before moving to the next task:

- [ ] Spec check: cite the Slice 56 design-spec section covered by the task.
- [ ] TDD red check: failing focused test was written and failed for the expected reason before
  implementation.
- [ ] TDD green check: minimal implementation passed the focused test.
- [ ] TDD refactor check: cleanup was performed only after green, then focused tests still passed.
- [ ] Audit review: confirm whether the task is audit-eligible. UI-only refactors should state that
  existing server audit events remain unchanged.
- [ ] Observability review: confirm whether the task changes fetch behavior, error handling, logs,
  metrics, or retry behavior.
- [ ] Security review: confirm no raw tokens, secrets, auth refs, cookies, API keys, endpoint URLs
  with credentials, raw provider payloads, raw audit metadata, or unsafe commercial details are
  rendered.
- [ ] Code quality review: confirm boundaries, naming, duplication, type safety, and file size.
- [ ] Accessibility review: confirm labels, current state, disabled reasons, focus, and mobile target
  sizing.
- [ ] Mobile/dark-mode review: confirm responsive and dark-mode impact for the changed surface.
- [ ] Commit checkpoint: commit the completed task before starting the next task.

Use subagent-driven development by default:

- [ ] Dispatch a spec-check subagent before Task 1 to compare this plan against
  `docs/superpowers/specs/2026-05-18-slice-56-admin-ui-redesign-design.md`,
  `docs/design/mcp-nexus-interface-design-system.md`, and the existing admin tests.
- [ ] For each implementation task, dispatch an implementation subagent with only that task's owned
  files.
- [ ] After each task, dispatch a code-quality/security review subagent and resolve findings before
  continuing.
- [ ] Keep each task commit focused. Do not batch unrelated admin surfaces into one commit.

## Owned Files For This Planning Slice

This planning worker may edit only:

- `docs/superpowers/specs/2026-05-18-slice-56-admin-ui-redesign-design.md`
- `docs/superpowers/plans/2026-05-18-slice-56-admin-ui-redesign.md`

Implementation workers must use the file ownership assigned by the coordinator for their task.

## Expected Implementation Files

Likely files to modify:

- `apps/web/src/components/admin/admin-shell.tsx`: grouped compact desktop/mobile admin navigation,
  role/capability display, account links.
- `apps/web/src/components/admin/admin-shell.test.tsx`: navigation, current-state, account, mobile,
  and capability tests.
- `apps/web/src/components/admin/admin-registry-overview.tsx`: governance overview composition,
  compact admin section layouts, responsive list/table rendering, safe states.
- `apps/web/src/components/admin/admin-registry-overview.test.tsx`: overview, providers, MCP, tool
  policy, organization policy, marketplace, operations, audit, commercial, and masking tests.
- `apps/web/src/components/admin/admin-access-state.tsx`: safe admin sign-in/denied/error state
  polish if needed.
- `apps/web/src/components/admin/admin-access-state.test.tsx`: accessible safe state tests if the
  component changes.
- `apps/web/src/components/admin/admin-runtime-safety-controls.tsx`: visual alignment only if needed;
  do not change safety behavior.
- `apps/web/src/components/admin/admin-runtime-safety-controls.test.tsx`: runtime safety regression
  tests if visual refactor touches behavior.
- `apps/web/src/components/admin/admin-view-model.ts`: recommended pure display helpers for
  governance summaries, nav groups, capability summaries, responsive rows, status labels, and safe
  empty/error text.
- `apps/web/src/components/admin/admin-view-model.test.ts`: focused tests for helper output and
  no-secret behavior.
- `apps/web/src/app/admin/admin-routes.test.tsx`: update expected route list only if route files are
  intentionally added or renamed. Prefer keeping existing route compatibility.
- `apps/web/src/app/admin/admin-ui-style.test.ts`: CSS contract updates for sticky nav, wrapping
  metadata, responsive tables/lists, dark mode, and no oversized audit metadata.
- `apps/web/src/app/globals.css`: admin responsive layout, grouped nav, governance overview,
  compact tables/lists, empty/error/loading states, dark mode, and mobile drawer/list behavior.
- `docs/design/phase-6-visual-qa-checklist.md`: add Slice 56 admin visual QA evidence rows after
  implementation.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`: mark Slice 56 complete only after local
  verification and merge.

Files to avoid changing unless the coordinator explicitly expands scope:

- Backend routes, services, repositories, policies, audit emitters, masking helpers, and database
  migrations.
- `apps/web/src/lib/admin-api-client.ts`, except for type-only display support needed for existing
  API responses. Do not relax validation or safe-message filtering.

## Task 0: Spec Check And Baseline Inventory

**Files:**
- Read: `docs/superpowers/specs/2026-05-18-slice-56-admin-ui-redesign-design.md`
- Read: `docs/design/mcp-nexus-interface-design-system.md`
- Read: `docs/engineering/agent-development-process.md`
- Read: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Read: `apps/web/src/components/admin/admin-shell.tsx`
- Read: `apps/web/src/components/admin/*.test.tsx`
- No code changes.

- [ ] Run baseline tests:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx admin-shell.test.tsx admin-access-state.test.tsx admin-runtime-safety-controls.test.tsx
pnpm --filter @pine-connect/web test -- admin-routes.test.tsx admin-ui-style.test.ts
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected: current admin tests, typecheck, and lint pass before redesign begins. If any fail, record
the failure and ask the coordinator whether to fix baseline issues in a separate slice.

- [ ] Inventory current admin surfaces and API calls:

```bash
rg -n "activeSection|listAdmin|getAdmin|reviewAdmin|updateAdmin|createAdmin|deleteAdmin|AdminSectionHero|Operations summary|Audit events|Organization policy|Marketplace|Commercial" apps/web/src/components/admin apps/web/src/lib/admin-api-client.ts
```

Expected: a list of current sections and admin API client functions used by the UI.

- [ ] Dispatch a spec-check subagent with this prompt:

```text
Review Slice 56 plan/spec against the design system and current admin surfaces. Identify missing
admin sections, unsafe data-display risks, hardcoded changing values, backend scope creep, and test
gaps. Do not edit files.
```

- [ ] Resolve the spec-check notes by updating the implementation task list only if the coordinator
  agrees the gap belongs in Slice 56.

- [ ] Complete the required review block for Task 0.

## Task 1: Admin View-Model Contracts

**Files:**
- Create: `apps/web/src/components/admin/admin-view-model.ts`
- Create: `apps/web/src/components/admin/admin-view-model.test.ts`

- [ ] Write failing tests for pure display helpers. Cover:
  - Grouped nav labels and mobile priority.
  - Capability summary from `AdminSessionResponse.adminAccess`.
  - Governance summary counts from existing registry, operations, review, marketplace, audit, and
    policy inputs.
  - Safe status labels for unknown statuses without hardcoded operational counts.
  - Secret rejection for suspicious metadata in display helper output.

Recommended test command:

```bash
pnpm --filter @pine-connect/web test -- admin-view-model.test.ts
```

Expected red result: fail because `admin-view-model.ts` does not exist.

- [ ] Implement minimal pure helpers. Required exports:
  - `buildAdminNavigationGroups(session, activeSection)`.
  - `buildAdminCapabilitySummary(session.adminAccess)`.
  - `buildAdminGovernanceSummary(input)`.
  - `buildAdminResponsiveRows(input)`.
  - `formatAdminStatusLabel(value)`.
  - `assertSafeAdminDisplayText(value)` or an equivalent helper used only for display-derived text.

Implementation constraints:

- No fetches.
- No cookies.
- No browser APIs.
- No inference beyond explicit `adminAccess` fields.
- No string-based "sanitizing" of unsafe API fields. Prefer excluding unsafe fields entirely.
- Unknown statuses must render as readable text, not crash.

- [ ] Run the focused test and confirm it passes:

```bash
pnpm --filter @pine-connect/web test -- admin-view-model.test.ts
```

- [ ] Refactor helper names and types for clarity, then rerun the focused test.

- [ ] Run typecheck and lint:

```bash
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

- [ ] Complete the required review block for Task 1.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-view-model.ts apps/web/src/components/admin/admin-view-model.test.ts
git commit -m "feat: add admin display view models"
```

## Task 2: Compact Admin Navigation And Account Context

**Files:**
- Modify: `apps/web/src/components/admin/admin-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify if needed: `apps/web/src/app/globals.css`
- Modify if needed: `apps/web/src/app/admin/admin-ui-style.test.ts`

- [ ] Write failing tests for:
  - Desktop nav groups: Governance, Registry, Operations, Account.
  - Required links: Overview, Organizations, Providers, MCP, Tools, Marketplace, Operations, Audit,
    Commercial, Runtime Safety, Account, Developer portal, Customer portal.
  - Active section uses `aria-current="page"`.
  - Role and current email display from `AdminSessionResponse`.
  - Mobile nav prioritizes Overview, Organizations, MCP, Operations, Audit.
  - No `#` placeholder hrefs.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-shell.test.tsx
```

Expected red result: fail on missing grouped labels or updated compact link labels.

- [ ] Implement the minimal shell change using existing `McpNexusProductShell`, `MnChip`, and the
  Task 1 navigation helper.

Constraints:

- Keep existing route compatibility.
- Do not remove profile menu links.
- Do not introduce hardcoded organization/environment labels unless they come from props or existing
  loaded admin data.
- Keep role/capability visible but visually quiet.

- [ ] Add CSS only if existing shell primitives cannot express grouped compact nav. Use MCP Nexus
  tokens and keep dark mode covered.

- [ ] Run focused and style tests:

```bash
pnpm --filter @pine-connect/web test -- admin-shell.test.tsx admin-ui-style.test.ts
```

- [ ] Refactor duplicated nav constants into the helper or a single local constant, then rerun tests.

- [ ] Complete the required review block for Task 2.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-shell.tsx apps/web/src/components/admin/admin-shell.test.tsx apps/web/src/app/globals.css apps/web/src/app/admin/admin-ui-style.test.ts
git commit -m "feat: compact admin navigation"
```

## Task 3: Governance Overview

**Files:**
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/app/admin/admin-ui-style.test.ts`

- [ ] Write failing tests for `/admin` default rendering:
  - Heading is `Governance overview`.
  - Summary tiles render providers, MCP servers, endpoints, tools, disabled objects, pending reviews,
    active/degraded/unavailable providers when API data is available.
  - Approval queue renders provider submissions, MCP server submissions, submission reviews, and
    marketplace review groups when returned by existing clients.
  - Security admins see masked audit timeline; non-security admins do not fetch or render audit
    events.
  - Partial load failures show safe section-level error text without blocking all available data.
  - No raw `authConfigRef`, `endpointUrl`, `token`, `secret`, `cookie`, raw provider URL, or raw
    audit metadata appears in `document.body.textContent`.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected red result: fail because the default heading/content is still registry-first or because new
overview regions do not exist.

- [ ] Refactor default section rendering to `Governance overview`.

Implementation constraints:

- Use only existing load results from `getAdminRegistrySummary`, `listAdminProviders`,
  `listAdminMcpServers`, `listAdminSubmissionReviews`, submission APIs, marketplace listing APIs,
  operations summary, policy templates, and masked audit APIs.
- Do not add new backend calls unless the existing admin API client already exposes them.
- Avoid duplicate fetches when switching from overview to section-specific routes.
- Keep existing mutation handlers unchanged.

- [ ] Add compact overview regions:
  - `Governance summary`.
  - `Policy posture`.
  - `Approval queue`.
  - `Connector posture`.
  - `Audit timeline` for security admins.

- [ ] Add safe empty/loading/partial-error states for each region.

- [ ] Run focused tests:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

- [ ] Refactor large render blocks into local subcomponents or separate admin components only if it
  reduces complexity without changing behavior.

- [ ] Run typecheck and lint:

```bash
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

- [ ] Complete the required review block for Task 3.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-registry-overview.tsx apps/web/src/components/admin/admin-registry-overview.test.tsx apps/web/src/app/globals.css apps/web/src/app/admin/admin-ui-style.test.ts
git commit -m "feat: add admin governance overview"
```

## Task 4: Organizations And Policy Surface

**Files:**
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify if needed: `apps/web/src/app/globals.css`

- [ ] Write failing tests for organization policy UX:
  - `/admin/organization-policy` renders a compact Organizations/Policies surface.
  - Users with `canReadOrganizationMarketplacePolicy` but no registry access do not fetch registry
    summary/providers.
  - Read-only admins see templates and loaded policy but disabled mutation buttons with visible
    reason text.
  - Mutating org admins can load, edit, and save policies through existing API client calls.
  - Template apply remains disabled/read-only when mutation capability is false.
  - Safe error messages render for invalid organization IDs, failed template load, and failed save.
  - No raw IDs or secret-like values from unsafe response fields appear outside safe fields already
    validated by the API client.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx
```

Expected red result: fail on new compact surface labels, disabled reason text, or responsive region
labels.

- [ ] Refactor the organization policy section into compact policy summary, template list, loaded
  organization policy, change preview, and edit form regions.

Constraints:

- Keep organization ID input unless an existing list/switcher API already exists.
- Do not add an audit reason field unless the current server API accepts it.
- Keep stale-load protection for organization policy requests.
- Keep `canReadOrganizationMarketplacePolicy` and `canMutateOrganizationMarketplacePolicy`
  behavior unchanged.

- [ ] Run focused tests and refactor.

- [ ] Complete the required review block for Task 4.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-registry-overview.tsx apps/web/src/components/admin/admin-registry-overview.test.tsx apps/web/src/app/globals.css
git commit -m "feat: refine admin organization policy surface"
```

## Task 5: Providers, MCP, Tool Policy, And Marketplace Responsive Lists

**Files:**
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/app/admin/admin-ui-style.test.ts`

- [ ] Write failing tests for compact list/table behavior:
  - Providers page uses compact rows with safe provider metadata and role-gated actions.
  - MCP page uses compact server rows and safe endpoint details from `endpointHost`,
    `endpointPath`, `transport`, `authType`, and `hasAuthConfigRef`.
  - Tool policy page uses compact tool rows with risk/default permission/default visibility/status.
  - Marketplace page groups listings by status and keeps review/publish/badge controls role-gated.
  - Mobile CSS converts admin tables/rows into stacked list cards before content becomes unreadable.
  - Unsafe URL, token, secret, endpoint auth ref, raw payload, unsafe asset ref, and provider
    response material do not render.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx admin-ui-style.test.ts
```

Expected red result: fail on new responsive class contracts or compact row regions.

- [ ] Implement compact rows and responsive list wrappers while preserving existing mutation
  handlers:
  - Provider create/edit/status.
  - MCP server create/edit/status.
  - Endpoint create/edit/status.
  - Tool edit/status/discovery/import.
  - Provider/MCP submission decisions.
  - Marketplace review/publish/unpublish/badge grant/revoke.

Constraints:

- Do not change API payload shapes.
- Do not add new mutation paths.
- Do not display endpoint auth config refs or raw endpoint URLs.
- Long safe strings wrap with `overflow-wrap:anywhere`.

- [ ] Run focused tests and refactor repeated row markup only after green.

- [ ] Complete the required review block for Task 5.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-registry-overview.tsx apps/web/src/components/admin/admin-registry-overview.test.tsx apps/web/src/app/globals.css apps/web/src/app/admin/admin-ui-style.test.ts
git commit -m "feat: make admin registry surfaces responsive"
```

## Task 6: Operations, Audit, Commercial, Runtime Safety, And Account States

**Files:**
- Modify: `apps/web/src/components/admin/admin-registry-overview.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify if needed: `apps/web/src/components/admin/admin-runtime-safety-controls.tsx`
- Modify if needed: `apps/web/src/components/admin/admin-runtime-safety-controls.test.tsx`
- Modify if needed: `apps/web/src/components/admin/admin-access-state.tsx`
- Modify if needed: `apps/web/src/components/admin/admin-access-state.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [ ] Write failing tests for:
  - Operations page fetches only operations summary and renders health rows without registry/audit
    fetches.
  - Audit page fetches masked audit events only when `canViewSecurity` is true.
  - Audit rows show event type, actor, target, timestamp, outcome, and safe metadata/message.
  - Commercial page respects `canReadCommercial`, `canMutateCommercial`, and
    `canGenerateCommercialReports`.
  - Runtime safety page behavior remains unchanged if visual alignment touches it.
  - Sign-in, denied, loading, and error states use safe copy and no secrets.
  - Account/settings area shows identity, role, capability summary, and safe cross-portal links
    without adding unsupported editable settings.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx admin-runtime-safety-controls.test.tsx admin-access-state.test.tsx
```

Expected red result: fail on compact account/settings or new audit/operations region labels.

- [ ] Implement compact operations, audit, commercial, runtime safety wrapper, and account/settings
  states.

Constraints:

- Preserve runtime safety action confirmations and server authority.
- Preserve commercial safe-display validation.
- Do not add local logging of audit metadata or commercial report artifacts.
- Do not add editable account/settings fields unsupported by existing APIs.

- [ ] Run focused tests and refactor.

- [ ] Complete the required review block for Task 6.

- [ ] Commit:

```bash
git add apps/web/src/components/admin/admin-registry-overview.tsx apps/web/src/components/admin/admin-registry-overview.test.tsx apps/web/src/components/admin/admin-runtime-safety-controls.tsx apps/web/src/components/admin/admin-runtime-safety-controls.test.tsx apps/web/src/components/admin/admin-access-state.tsx apps/web/src/components/admin/admin-access-state.test.tsx apps/web/src/app/globals.css
git commit -m "feat: polish admin operations audit and account states"
```

## Task 7: Responsive CSS, Dark Mode, And Visual QA Evidence

**Files:**
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/app/admin/admin-ui-style.test.ts`
- Modify: `docs/design/phase-6-visual-qa-checklist.md`

- [ ] Write failing CSS contract tests for:
  - Admin left nav hidden on mobile and sticky on desktop.
  - Admin mobile drawer/bottom nav is visible at mobile breakpoints.
  - Admin tables/rows convert to stacked list cards on mobile.
  - Audit metadata and endpoint metadata wrap safely.
  - Dark-mode admin rows do not use light gray hover backgrounds.
  - Empty/error/loading surfaces use MCP Nexus token colors, not legacy green/lime or raw colors.

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-ui-style.test.ts
```

Expected red result: fail on new CSS contracts.

- [ ] Implement CSS using existing MCP Nexus tokens:
  - `--mn-bg`, `--mn-surface`, `--mn-border`, `--mn-text`, `--mn-text-muted`.
  - Status token classes for green/amber/red/accent/neutral chips.
  - `@media` breakpoints aligned to 390px, 430px, 768px, 1024px, and 1440px QA targets.

- [ ] Run focused CSS contract tests.

- [ ] Start the local web app for visual QA:

```bash
pnpm --filter @pine-connect/web dev
```

Use an available port if the default is occupied.

- [ ] Capture or manually verify these routes at 390px, 430px, 768px, 1024px, and 1440px in light
  and dark mode:
  - `/admin`
  - `/admin/organization-policy`
  - `/admin/providers`
  - `/admin/mcp-servers`
  - `/admin/tool-policy`
  - `/admin/marketplace`
  - `/admin/operations`
  - `/admin/audit`
  - `/admin/commercial`
  - `/admin/security`
  - `/account` from the admin profile link

Visual QA expected:

- No horizontal scrolling at 390px except intentionally scrollable code/pre blocks.
- Text does not overlap chips/buttons/actions.
- Mobile nav does not render desktop sidebar.
- Summary tiles remain compact.
- Audit rows and endpoint metadata wrap safely.
- Empty/error/loading/read-only states are visible and calm.
- Dark-mode hover/focus states are not light gray.

- [ ] Update `docs/design/phase-6-visual-qa-checklist.md` with Slice 56 evidence, including any
  browser automation limitation if screenshots cannot be captured locally.

- [ ] Complete the required review block for Task 7.

- [ ] Commit:

```bash
git add apps/web/src/app/globals.css apps/web/src/app/admin/admin-ui-style.test.ts docs/design/phase-6-visual-qa-checklist.md
git commit -m "test: add admin visual qa evidence"
```

## Task 8: Final Verification, No-Secret Scan, And Merge Gate

**Files:**
- Modify after successful verification: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- No app code changes unless a verification failure requires a focused fix and repeat of the task
  review block.

- [ ] Run focused admin tests:

```bash
pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx admin-shell.test.tsx admin-access-state.test.tsx admin-runtime-safety-controls.test.tsx admin-routes.test.tsx admin-ui-style.test.ts
```

Expected: pass.

- [ ] Run the full web test suite:

```bash
pnpm --filter @pine-connect/web test
```

Expected: pass.

- [ ] Run typecheck and lint:

```bash
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected: pass.

- [ ] Run Phase 6 smoke checks:

```bash
pnpm smoke:phase6:design-system
pnpm smoke:phase6:shell-auth-theme
```

Expected: pass.

- [ ] Run a no-secret scan over changed files and rendered test output:

```bash
git diff --check
git diff --cached --check
rg -n "(refreshToken|authorizationCode|sessionToken|clientSecret|client_secret|apiKey|api_key|bearer\\s+|sk_live|sk_test|xox[baprs]-|token=|secret=|password=|endpointUrl|authConfigRef|providerResponse|rawPayload|cookie)" apps/web/src/components/admin apps/web/src/app/globals.css docs/design/phase-6-visual-qa-checklist.md docs/product/2026-05-05-pine-connect-phase-tracker.md
```

Expected: no unsafe newly rendered secrets. Existing allowlisted test fixtures must be documented
and must assert that those strings are not rendered.

- [ ] Run route smoke verification against the local dev server:

```bash
pnpm --filter @pine-connect/web dev
```

Then verify HTTP 200 or successful rendered page for the admin routes listed in Task 7. Stop the dev
server before final handoff.

- [ ] Update `docs/product/2026-05-05-pine-connect-phase-tracker.md` only after all verification and
visual QA gates are complete.

- [ ] Complete final compliance review:

```text
Audit eligibility: applicable for existing admin mutation surfaces; UI-only redesign added no new
audit event requirements.
Audit compliance: passed because existing mutation APIs and server audit behavior remain unchanged
and review/mutation tests still pass.
Observability eligibility: applicable only if fetch behavior changed.
Observability compliance: passed because no duplicate admin fetches were introduced, errors remain
safe, and no client logs/metrics with sensitive data were added.
Security compliance: passed because no raw tokens, auth refs, endpoint URLs with credentials, raw
provider payloads, raw audit metadata, cookies, API keys, or client secrets render in tests or visual
QA.
```

- [ ] Commit phase tracker update:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: mark slice 56 admin redesign complete"
```

- [ ] Final merge gate:
  - [ ] Working tree contains only intended Slice 56 files.
  - [ ] All commits are focused and ordered by task.
  - [ ] `git status --short` is clean.
  - [ ] No unreviewed generated artifacts remain.
  - [ ] Browser screenshot visual QA evidence is recorded after supervised service restart.
  - [ ] No-secret scan has no unreviewed findings.
  - [ ] Coordinator approves merge to the phase branch.
