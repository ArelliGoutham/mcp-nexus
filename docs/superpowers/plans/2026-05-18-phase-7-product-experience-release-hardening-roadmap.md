# Phase 7 Product Experience Release Hardening Roadmap

> **For agentic workers:** Phase 7 work must follow `docs/engineering/agent-development-process.md`.
> Use focused implementation slices with explicit write ownership. Every slice must include spec
> compliance, code quality, audit eligibility, observability eligibility, visual QA, and final
> verification before completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** Implemented locally through Slice 65; pending operator-owned manual visual evidence capture and production rollout approval.

**Goal:** Turn the MCP Nexus product experience from implemented screens into a consistent,
release-ready product surface across customer, admin, developer, docs, auth, and access-state
flows.

**Design source of truth:** `docs/design/mcp-nexus-interface-design-system.md`

**Prototype reference:** `docs/design/mcp-nexus-design-prototype.html`

**Architecture:** Phase 7 is an experience-hardening phase. It keeps backend contracts,
authorization, marketplace logic, runtime policy, audit, masking, and security gates intact while
standardizing navigation ownership, page layouts, visual states, documentation shell, and release
evidence. UI changes must continue to consume environment-driven configuration and existing API
contracts rather than hardcoded operational values.

**Tech Stack:** Next.js/React product UI, shared MCP Nexus tokens/primitives, Markdoc/Next docs
shell, generated OpenAPI/Scalar docs, Keycloak default credential screens, Vitest, Playwright or
browser visual QA, accessibility checks, link checks, no-secrets scans, and existing smoke scripts.

---

## Scope Decision

Phase 7 is not a feature expansion phase. It is the final consolidation pass needed before the UI,
docs, and portal experience can be treated as release-grade.

In scope:

- Single-source navigation ownership for every portal.
- Removal of duplicate route navigation when a side navigation already exists.
- Consistent MCP Nexus logo, icon, button, hover, focus, dropdown, empty, denied, loading, and error
  states across customer, admin, developer, docs, and auth-adjacent pages.
- Docs shell parity with the approved MCP Nexus docs prototype.
- Developer portal parity with the customer/admin MCP Nexus surfaces.
- Access-denied and sign-in-required surfaces that are actionable and do not look like plain text.
- Responsive visual QA across desktop and mobile widths.
- Repeatable screenshot, accessibility, link, and no-secrets release evidence.

Out of scope:

- New marketplace backend behavior.
- New provider onboarding workflow behavior.
- New billing, payment, x402, or settlement execution.
- New provider embedded UI/runtime app hosting.
- Custom Keycloak credential ownership or password proxying.
- Changes to server-side RBAC, audit, masking, runtime safety, rate limits, or approval policy unless
  a separate backend slice explicitly approves them.

## Implementation Slices

### Slice 60: Navigation Ownership And Portal Information Architecture

Status: Implemented locally in `docs/superpowers/plans/2026-05-18-slice-60-navigation-ownership-portal-ia.md`.

Goal: Make navigation predictable by ensuring each route appears in exactly one primary navigation
region per viewport.

Deliverables:

- [x] Customer portal top navigation contains only global/cross-surface actions not present in the
  side navigation.
- [x] Admin portal top navigation contains only global status/session actions when the side
  navigation owns admin routes.
- [x] Developer portal top navigation contains only global status/session actions when the side
  navigation owns developer routes.
- [x] Mobile navigation remains explicit and reachable without duplicating desktop side navigation
  in a confusing way.
- [x] Route labels, aria labels, active states, and hover states are consistent.
- [x] Navigation tests protect against route duplication regressions.

Verification:

- [x] Customer, admin, and developer shells do not show the same route in both top and side nav on
  desktop.
- [x] Mobile navigation still exposes the expected primary tasks.
- [x] Keyboard focus order remains understandable.
- [x] No route href falls back to hash-anchor navigation unless the page is intentionally a same-page
  anchor document.

Residual boundary:

- This slice does not redesign page content beyond navigation ownership and active/hover states.

### Slice 61: MCP Nexus Visual Parity And Design Token Correction

Status: Implemented locally in `docs/superpowers/plans/2026-05-18-slice-61-mcp-nexus-visual-parity-token-correction.md`.

Goal: Align product surfaces with the approved prototype and remove leftover Pine Connect visual
language.

Deliverables:

- [x] MCP Nexus logo/icon usage matches the prototype across customer, admin, developer, docs, and
  account surfaces.
- [x] Buttons, chips, badges, dropdowns, cards, panels, form fields, and hover states use shared MCP
  Nexus primitives.
- [x] Left navigation hover and active states match the approved dark and light theme colors.
- [x] Page hero panels, status cards, empty states, and CTA buttons match the prototype proportions
  without oversized floating cards.
- [x] Access-denied, not-authorized, loading, empty, and policy-blocked states use the same visual
  pattern and clear next actions.
- [x] Existing hardcoded color drift is moved into shared tokens where practical.

Verification:

- [x] Visual QA compares key routes against `docs/design/mcp-nexus-design-prototype.html`.
- [x] Dark mode does not use unreadable low-contrast text or light hover states.
- [x] Light mode remains usable and does not inherit dark-only contrast assumptions.
- [x] Buttons and chips do not overflow or resize unexpectedly on common desktop and mobile widths.

Residual boundary:

- This slice updates visual parity only. It does not change server contracts or authorization
  behavior.

### Slice 62: Auth, Account, And Access-State Experience Hardening

Status: Implemented locally in `docs/superpowers/plans/2026-05-18-slice-62-auth-account-access-state-hardening.md`.

Goal: Make auth-adjacent pages and account surfaces coherent without taking credential ownership
away from Keycloak.

Deliverables:

- [x] `/auth/pine-connect` authorization context uses MCP Nexus primitives and clear safe copy.
- [x] Sign-in-required account states guide users to sign in without implying MCP Nexus collects
  credentials.
- [x] Account pages show identity, roles, workspace, session state, theme preference, reset session,
  and logout controls consistently.
- [x] Admin/developer/customer access denied pages share an actionable pattern with safe role/context
  explanation.
- [x] Default Keycloak credential screens remain the active local default unless a separate approved
  Keycloak-theme slice is reopened.
- [x] Tests cover access-state copy and links without snapshotting brittle layout details.

Verification:

- [x] MCP Nexus never proxies passwords or captures Keycloak credential fields in app code.
- [x] Sign-in, sign-out, reset-login-session, and denied states remain safe when user profile data is
  absent.
- [x] Audit eligibility is reviewed for every auth/session-affecting change.
- [x] No token, auth code, cookie, or session secret appears in UI, logs, tests, or docs.

Residual boundary:

- Custom Keycloak login theme work remains disabled unless separately approved.

### Slice 63: Docs And Developer Portal Experience Parity

Status: Implemented locally in `docs/superpowers/plans/2026-05-18-slice-63-docs-developer-portal-parity.md`.

Goal: Bring docs and developer onboarding surfaces up to the same MCP Nexus quality bar as customer
and admin pages.

Deliverables:

- [x] Docs shell matches the approved docs prototype information architecture.
- [x] Docs left nav hover, active, section label, code block, API panel, button, and right-rail styles
  match MCP Nexus tokens.
- [x] Developer portal uses MCP Nexus shell, logo, side navigation, account menu, access states, and
  empty states consistently.
- [x] Provider/developer docs link to the correct generated API and SDK surfaces.
- [x] Docusaurus-era visual language and stale Pine Connect labels are removed where the route is
  rebranded to MCP Nexus.
- [x] Docs pages avoid exposing real tokens, callback state, provider credentials, endpoint auth refs,
  or raw provider evidence.

Verification:

- [x] Docs route renders desktop and mobile without clipped side navigation or unreadable hover
  states.
- [x] Developer portal denied and authorized states are visually consistent.
- [x] Link checks pass for changed docs.
- [x] No-secrets scan passes for docs and examples.

Residual boundary:

- This slice does not publish SDK packages or change generated OpenAPI semantics.

### Slice 64: Phase 7 Release Gate And Visual Evidence

Status: Implemented locally in `docs/superpowers/plans/2026-05-18-slice-64-phase-7-release-gate-visual-evidence.md`.

Goal: Add repeatable evidence that the product experience is ready for broader review.

Deliverables:

- [x] Phase 7 smoke command for core customer, admin, developer, docs, account, and auth context
  routes.
- [x] Visual QA checklist with desktop and mobile route matrix.
- [x] Screenshot capture script or documented browser workflow for local evidence.
- [x] Accessibility checklist for keyboard navigation, focus visibility, landmarks, and contrast.
- [x] Link-check and no-secrets evidence for docs and UI examples.
- [x] Phase 7 release evidence template with local versus operator-owned boundaries.

Verification:

- [x] Smoke command exits nonzero on missing route, render failure, duplicated navigation regression,
  or missing critical copy.
- [x] Evidence template can be filled without copying tokens, cookies, auth codes, API keys, or raw
  provider payloads.
- [x] Residual production/operator-owned items are explicitly listed.

Residual boundary:

- Phase 7 local evidence does not replace live third-party provider validation, production
  allow-list changes, managed observability routing, or production rollout approval.

### Slice 65: Phase 7 Visual QA Release Closeout

Status: Implemented locally in `docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md`.

Goal: Convert the Phase 7 evidence template into a sanitized manual visual/accessibility evidence
collector with optional strict release gating.

Deliverables:

- [x] Phase 7 smoke report accepts optional sanitized manual visual QA evidence JSON.
- [x] Phase 7 smoke report accepts optional sanitized accessibility QA evidence JSON.
- [x] Manual evidence parser rejects callback URLs, token-like values, unknown routes, duplicate
  rows, invalid statuses, and malformed JSON.
- [x] Default smoke command remains source-gate compatible and records manual QA as pending.
- [x] `PHASE7_REQUIRE_MANUAL_EVIDENCE=true` blocks release closeout until every manual visual and
  accessibility row passes.
- [x] Evidence markdown records source, manual visual, accessibility, strict release, no-secrets, and
  residual operator-owned boundaries.

Verification:

- [x] Focused report tests cover source-gate compatibility, strict release mode, manual evidence
  success, and secret rejection.
- [x] Default smoke command regenerates deterministic evidence without requiring browser artifacts.
- [x] Strict mode can be used after operator browser QA to prove every manual route and accessibility
  row has sanitized pass evidence.

Residual boundary:

- Browser screenshot capture and live third-party provider validation remain operator-owned.
- Strict release mode proves the evidence JSON is complete and sanitized; it does not itself perform
  browser automation or production rollout approval.

## Cross-Slice Gates

Every Phase 7 slice must report:

- [x] Spec compliance against this roadmap and the active slice plan.
- [x] Code quality and architecture boundary review.
- [x] Audit eligibility and audit compliance result.
- [x] Observability eligibility and observability compliance result.
- [x] Focused tests.
- [x] Broader relevant tests or a clear reason they could not run.
- [x] Visual QA route evidence where the slice touches UI.
- [x] No-secrets review for UI copy, docs, logs, tests, and fixtures.

## Suggested Execution Order

1. Slice 60 first, because navigation ownership affects every portal screenshot.
2. Slice 61 second, because visual primitives and parity fixes reduce later page-by-page churn.
3. Slice 62 third, because account/auth/access-state pages are the highest-risk UX boundaries.
4. Slice 63 fourth, because docs and developer portal parity should consume the corrected tokens.
5. Slice 64 after the pages stabilize, because it codifies the initial evidence template.
6. Slice 65 last, because it closes the local release gate with sanitized manual visual and
   accessibility evidence handling.

## Phase Completion Criteria

Phase 7 is complete when:

- [x] Customer, admin, developer, docs, account, and auth-context surfaces have consistent MCP Nexus
  navigation and visual language.
- [x] Duplicate desktop route navigation is removed where side navigation owns those routes.
- [x] Access-denied and sign-in-required states are actionable and consistent.
- [x] Docs match the approved MCP Nexus docs direction closely enough for stakeholder review.
- [x] Local automated evidence exists and strict manual visual/accessibility evidence mode is
  available without allowing secrets into the repository.
- [x] The remaining work list contains only intentionally deferred product features or operator-owned
  production rollout items.
