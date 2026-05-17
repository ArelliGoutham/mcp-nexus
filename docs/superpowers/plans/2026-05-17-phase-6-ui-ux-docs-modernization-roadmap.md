# Phase 6 UI/UX And Docs Modernization Roadmap

> **For agentic workers:** Phase 6 work must follow `docs/engineering/agent-development-process.md`.
> Use focused implementation slices with explicit write ownership. Do not mix product UI, auth
> theming, and docs-platform migration in the same worker unless the user explicitly asks for a
> single inline pass. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** Approved for implementation planning after Phase 5 validation.

**Goal:** Replace the current functional product surfaces with the approved MCP Nexus UI/UX
direction and migrate documentation to a cleaner Markdoc plus Scalar docs platform.

**Design source of truth:** `docs/design/mcp-nexus-interface-design-system.md`

**Prototype reference:** `docs/design/mcp-nexus-design-prototype.html`

**Architecture:** Phase 6 is a product experience and documentation-platform phase. It keeps the
existing backend contracts, authorization boundaries, registry controls, runtime policy, audit,
masking, and release gates intact while replacing the user-facing shell, customer flows, admin
flows, auth theme, and docs implementation.

**Tech Stack:** Next.js/React product UI, shared CSS design tokens, Keycloak login theme assets,
Markdoc-authored docs content, Scalar API reference rendering from generated OpenAPI, existing
OpenAPI generation, TypeScript, Vitest, Playwright/browser visual QA, accessibility checks, link
checks, and no-secrets scans.

**Official docs implementation references, checked on 2026-05-17:**

- Markdoc with Next.js: <https://markdoc.dev/docs/nextjs>
- Scalar API Reference for Fastify: <https://scalar.com/products/api-references/integrations/fastify>

These links are implementation references for the Phase 6 docs work. Markdoc should guide authored
docs rendering, schemas, tags, nodes, frontmatter, partials, and layout integration. Scalar should
guide OpenAPI reference rendering, Fastify route registration when serving from the API app, and
configuration that points the reference at the generated OpenAPI artifact.

---

## Scope Decision

Phase 6 is not marketplace feature expansion and not a backend rewrite. It is a complete UI/UX and
docs modernization using the approved MCP Nexus direction.

In scope:

- Shared MCP Nexus design tokens for light mode, dark mode, hover states, focus states, typography,
  borders, buttons, chips, icon tiles, lists, tables, forms, sheets, and mobile navigation.
- Product shell redesign for customer, admin, docs entry, sign-in, profile/account, and agent-flow
  mock paths.
- Customer dashboard, connector list, connected connectors, permission review, account/profile, and
  mobile agent-entry flows.
- Admin governance overview, organizations, connectors, policies, audit, and settings flows.
- Keycloak-hosted login theme so Keycloak continues to own credentials, MFA, reset password,
  required actions, and session cookies.
- Docs migration from Docusaurus to Markdoc-authored content.
- Scalar API reference integration backed by the generated OpenAPI artifact.
- SDK and API docs information architecture aligned with the approved docs reference design.
- Route redirects from old docs URLs where users or agents may have saved links.
- Dark-mode visual QA across customer, admin, docs, auth, profile, and agent-flow screens.

Out of scope:

- New marketplace backend behavior beyond already planned Phase 5 work.
- SDK publication to package registries.
- Payment gateway routing, x402 payment execution, settlement, or revenue share.
- Provider-owned embedded UI hosting.
- Changing Keycloak credential ownership or proxying user passwords through MCP Nexus.
- Replacing server-side authorization, masking, audit, runtime policy, or approval gates with UI-only
  behavior.

## Implementation Slices

### Slice 53: Phase 6 Design System Foundation

Status: Implemented and merged to local `main`.

Implementation plan: `docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md`.

Design spec: `docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md`

Goal: Convert the approved prototype into reusable product and docs design primitives.

Deliverables:

- [x] Shared MCP Nexus CSS/token module for light and dark modes.
- [x] Typography, spacing, radius, border, shadow, status, and focus tokens.
- [x] Button, icon button, avatar, dropdown, tab, chip, row, table, panel, form, toast, drawer, and
  mobile-bottom-nav primitives.
- [x] Dark-mode hover/focus state matrix.
- [x] Accessibility baseline for focus visibility, color contrast, and keyboard navigation.
- [x] Visual QA checklist based on `docs/design/mcp-nexus-design-prototype.html`.

Verification:

- [x] Tokens avoid the old green/lime Docusaurus direction.
- [x] Dark-mode hover states never use light gray row backgrounds.
- [x] SVG icons, chip dots, and circular status indicators are centered in all primitives.
- [x] Mobile viewport does not collapse tables into unreadable squeezed layouts.

Residual boundary:

- This slice establishes primitives only. Screen-by-screen replacement starts in Slice 54.

### Slice 54: Product Shell, Profile, Auth Theme, And Navigation

Status: Implemented and merged to local `main`.

Implementation plan: `docs/superpowers/plans/2026-05-17-slice-54-product-shell-profile-auth-theme.md`.

Design spec: `docs/superpowers/specs/2026-05-17-slice-54-product-shell-profile-auth-theme-design.md`

Goal: Implement the new MCP Nexus shell before replacing individual screen content.

Deliverables:

- [x] Product top navigation and mobile bottom navigation.
- [x] Profile avatar dropdown with view profile, security, theme toggle, and logout actions.
- [x] Profile/account page with identity, organization, auth provider, sessions, security, and
  preferences.
- [x] Light/dark theme persistence.
- [x] Auth context screen for "sign in before connector approval" flows.
- [x] Visible customer, admin, developer, auth, and page metadata brand labels use MCP Nexus while
  backend contracts remain Pine Connect-compatible.
- [x] Default Keycloak remains active for credential screens after local review. Custom Keycloak
  theme assets are not active in the local realm or Docker defaults.

Verification:

- [x] Default Keycloak still owns credential collection, validation, MFA, password reset, required
  actions, and session cookies.
- [x] MCP Nexus never proxies passwords or captures Keycloak credential fields in the product app.
- [x] Profile dropdown and theme switch are keyboard accessible.
- [x] Logout path still clears MCP Nexus and Keycloak sessions as designed.

Residual boundary:

- Connector and admin screen content remains existing until Slices 55 and 56.

### Slice 55: Customer UI Redesign

Status: Implementation complete after local CLI verification. Browser screenshot visual QA remains
release-gate evidence because local screen-capture automation was unavailable in this run.

Implementation plan: `docs/superpowers/plans/2026-05-17-slice-55-customer-ui-redesign.md`.

Design spec: `docs/superpowers/specs/2026-05-17-slice-55-customer-ui-redesign-design.md`

Goal: Replace the customer portal with the approved simple, compact, mobile-friendly connector
experience.

Deliverables:

- [x] Minimal customer landing dashboard with only key counts and next actions.
- [x] All connectors tab/page with search, category filters, status chips, and compact rows/cards.
- [x] Connected connectors tab/page with active, needs action, and disconnected states.
- [x] Permission review tab/page with readable permission groups and explicit save actions.
- [x] Agent-entry connector approval flow optimized for mobile webviews.
- [x] Empty, denied, blocked, revoked, reconnect, and policy-blocked states.

Verification:

- [x] Customer landing page does not show every connector, every permission, and every audit event at
  once.
- [x] Users can find available connectors, connected connectors, and permission details without
  understanding admin terms.
- [x] Permission summaries never expose provider tokens, refresh tokens, auth codes, cookies, API
  keys, client secrets, endpoint auth refs, or raw provider payloads.
- [x] Mobile screens are list-first and action-focused.

Local verification evidence:

- `pnpm --filter @pine-connect/web test`: passed, 28 test files and 299 tests.
- `pnpm --filter @pine-connect/web typecheck`: passed.
- `pnpm --filter @pine-connect/web lint`: passed.
- `pnpm smoke:phase6:design-system`: passed, 6 checks.
- `pnpm smoke:phase6:shell-auth-theme`: passed, 3 checks.
- The six Slice 55 customer routes listed in `docs/design/phase-6-visual-qa-checklist.md` rendered
  HTTP 200 locally on the controller dev server.
- Browser screenshot visual QA remains a Phase 6 release-gate evidence item because local
  screen-capture/browser automation permissions were unavailable in this run.

Residual boundary:

- Server-side connector, permission, runtime policy, masking, and high-risk confirmation behavior
  must remain unchanged unless a separate backend slice explicitly approves it.

### Slice 56: Admin UI Redesign

Goal: Replace admin surfaces with the approved discreet governance console.

Deliverables:

- [ ] Compact admin navigation.
- [ ] Governance overview with policy state, pending reviews, active connectors, and approval queue.
- [ ] Organizations, connectors, policies, audit, and settings sections.
- [ ] Aligned audit timeline and activity indicators.
- [ ] Focused tables with safe row actions and muted status chips.
- [ ] Admin empty/error/loading states.

Verification:

- [ ] Admin screens feel operational and calm, not like dense marketing dashboards.
- [ ] Admin review and audit views never expose raw secrets, raw provider payloads, endpoint auth
  references, tokens, cookies, API keys, or client secrets.
- [ ] Admin actions remain server-side RBAC protected and audit eligible.
- [ ] Tables remain readable at desktop widths and become list/detail flows on mobile.

Residual boundary:

- Phase 6 does not loosen admin/security approval requirements from Phases 2-5.

### Slice 57: Markdoc Docs Platform Migration

Goal: Replace Docusaurus as the future docs platform with a Markdoc-authored docs experience.

Deliverables:

- [ ] Decide whether `apps/docs` becomes a Next.js docs app or a Markdoc renderer hosted inside the
  existing Next.js app.
- [ ] Install and configure Markdoc rendering for authored docs content.
- [ ] Follow the official Markdoc Next.js guide for `@markdoc/next.js`, `@markdoc/markdoc`,
  `pageExtensions`, schema path/configuration, custom tags, custom nodes, frontmatter, partials, and
  docs layout behavior.
- [ ] Markdoc schemas for callouts, tabs, SDK install blocks, security notes, API links, changelog
  entries, release evidence callouts, and provider/admin/customer audience labels.
- [ ] Content inventory of existing Docusaurus pages.
- [ ] Migration map from existing docs routes to new Markdoc routes.
- [ ] Redirects for old docs URLs.
- [ ] Search/indexing strategy for authored docs content.
- [ ] Docs shell using the approved MCP Nexus navigation, typography, dark mode, and mobile drawer.

Verification:

- [ ] Existing docs content is migrated intentionally, not blindly copied.
- [ ] Inaccurate or duplicated generated API pages are removed or replaced by Scalar.
- [ ] Markdoc pages build without runtime code execution inside content.
- [ ] Links are checked.
- [ ] Docs examples pass no-secrets scanning.

Residual boundary:

- API reference rendering is Slice 58. Markdoc owns authored docs content, not generated endpoint
  rendering.

### Slice 58: Scalar API Reference And SDK Docs

Goal: Replace generated Docusaurus OpenAPI pages with a Scalar-backed API reference and clean SDK
documentation.

Deliverables:

- [ ] Keep existing OpenAPI generation as the source artifact.
- [ ] Add a Scalar API reference route backed by the generated OpenAPI JSON.
- [ ] Use the official Scalar Fastify integration as the implementation reference if the API app
  serves the reference route: install `@scalar/fastify-api-reference`, register a route prefix such
  as `/reference`, and configure it with the generated OpenAPI URL such as `/openapi.json`.
- [ ] Theme Scalar to match MCP Nexus typography, colors, borders, dark mode, and mobile behavior.
- [ ] Disable or gate unsafe "try it" behavior where a local or production environment could perform
  real mutations without explicit user context.
- [ ] Add SDK overview, access-token guidance, authorization flow, connector listing, permission
  verification, tool-call, reconnect, and error-handling docs in Markdoc.
- [ ] Add provider, customer, and admin API grouping.
- [ ] Add safe example data rules for generated examples and hand-written SDK snippets.

Verification:

- [ ] Scalar renders the generated OpenAPI artifact locally.
- [ ] API examples do not contain real hostnames where unsafe, tokens, cookies, auth codes, API keys,
  client secrets, provider OAuth values, or raw provider responses.
- [ ] SDK docs explain access-token handling without encouraging browser storage of long-lived
  secrets.
- [ ] API reference is usable on mobile.
- [ ] Old generated Docusaurus API pages have redirects or replacements.

Residual boundary:

- This slice documents SDK usage but does not publish SDK packages unless a later phase explicitly
  approves SDK publication.

### Slice 59: Phase 6 Release Gate

Goal: Prove the UI/UX and docs migration is safe to release.

Deliverables:

- [x] Phase 6 visual regression checklist.
- [ ] Browser screenshots for customer, admin, docs, auth, profile, and mobile agent flows in light
  and dark themes.
- [ ] Accessibility evidence for keyboard navigation, focus visibility, labels, and contrast must
  remain blocked unless the release-gate artifact records sanitized pass evidence.
- [ ] Link-check evidence for docs redirects and internal docs links remains blocked until the
  release-gate artifact records sanitized pass evidence.
- [ ] Markdoc build evidence.
- [ ] Scalar OpenAPI render evidence.
- [ ] No-secrets scan evidence for docs, examples, screenshots where applicable, and generated
  OpenAPI content remains blocked until the release-gate artifact records sanitized pass evidence.
- [x] Release notes explaining Docusaurus replacement and new docs URLs.
- [x] `pnpm smoke:phase6:release-gate` deterministic release-gate report implemented.

Verification:

- [ ] `pnpm lint`, `pnpm typecheck`, focused UI tests, docs build, and release-gate smoke checks pass.
- [ ] Mobile viewport QA passes for customer authorization and docs/API reference.
- [ ] Dark mode QA passes for row hover, icon alignment, dropdowns, chips, forms, and code panels.
- [ ] Route redirects preserve important old docs URLs.
- [ ] Phase 6 release remains blocked unless
  `docs/templates/phase-6-release-gate-evidence.md` reports `phase6ReleaseStatus: pass`.

Residual boundary:

- Production rollout of the redesigned docs domain, DNS, cache, and hosting remains operator-owned.
- Local route/browser evidence may be supplied as sanitized manual evidence when local services are
  unavailable; Slice 59 does not start long-running services.

## Cross-Slice Requirements

Every Phase 6 slice must explicitly identify:

- Which surface it owns: product shell, customer, admin, auth theme, docs, API reference, or release
  gate.
- Which existing files and routes it replaces.
- Which old routes need redirects.
- Which security/audit/masking behavior must remain unchanged.
- Which viewport sizes were visually checked.
- Which light/dark theme states were checked.
- Which examples were scanned for secrets.

Every Phase 6 implementation must preserve:

- Existing backend authorization and RBAC.
- Existing Keycloak credential ownership.
- Existing provider token and user token masking.
- Existing audit eligibility.
- Existing high-risk confirmation behavior.
- Existing marketplace policy and organization controls.

## Dependency Notes

Phase 6 depends on:

- Phase 1 customer auth, connector, permission, and docs foundations.
- Phase 2 admin registry, audit, operations, and policy surfaces.
- Phase 3 production security controls and high-risk confirmation flows.
- Phase 4 provider/developer onboarding and generated OpenAPI foundations.
- Phase 5 marketplace, organization policy, commercial usage reporting, and release-gate evidence.

Phase 6 should start after current Phase 5 worktrees are merged or explicitly stabilized, because
it will touch broad UI and docs surfaces that Phase 5 slices are still changing.

## External Reference Decisions

Checked on 2026-05-17:

- Markdoc: https://markdoc.dev/docs/overview
- Markdoc with Next.js: https://markdoc.dev/docs/nextjs
- Scalar API Reference: https://scalar.com/products/api-references
- Scalar API Reference for Fastify: https://scalar.com/products/api-references/integrations/fastify
- Scalar React integration: https://scalar.com/products/api-references/integrations/react
