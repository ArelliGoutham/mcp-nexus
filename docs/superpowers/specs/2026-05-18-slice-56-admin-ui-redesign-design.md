# Slice 56 Admin UI Redesign Design Spec

Status: ready for review
Date: 2026-05-18
Phase: Phase 6 UI/UX and Docs Modernization
Roadmap: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
Design source: `docs/design/mcp-nexus-interface-design-system.md`
Process: `docs/engineering/agent-development-process.md`

## Goal

Replace the existing admin surfaces with the approved MCP Nexus governance console: compact,
operational, responsive, and safe by default. The redesign must preserve the existing backend admin
API contracts, server-side RBAC, audit behavior, masked security views, runtime policy controls, and
commercial/reporting authorization boundaries.

## Current Problem

The current admin UI is functional and broad, but it still reads as a registry-management workspace
with many large cards, section-specific labels, and dense nested content. Admin users need a calmer
console that lets them quickly answer:

1. What is the governance posture right now?
2. What needs review or approval?
3. Which providers, MCP servers, tools, policies, operations, audit events, and account controls
   need attention?
4. Which actions are unavailable because of the current role?

The implementation should modernize the admin experience without changing server authority. UI
hiding, disabled states, and role labels are only presentation; existing server APIs remain the
source of truth for access, mutation, masking, and audit.

## Non-Negotiable Boundaries

- Do not change backend RBAC, audit, masking, runtime allow/deny, approval, provider review,
  marketplace review, commercial, or security behavior in this slice unless an existing server API
  already supports the exact UI behavior.
- Do not add UI-only authorization. Every sensitive mutation must still go through the current
  admin API client and server-side authorization policy.
- Do not expose raw provider tokens, refresh tokens, authorization codes, cookies, API keys,
  passwords, session tokens, endpoint auth references, raw endpoint URLs with credentials, raw
  provider payloads, raw tool arguments, raw audit metadata, or internal vault identifiers.
- Do not hardcode changing operational values such as counts, environments, role capability text,
  provider names, connector names, audit event lists, policy state, queue sizes, report periods, or
  status values. Render these from existing admin API responses, `AdminSessionResponse`, and runtime
  configuration.
- Do not invent backend features for organizations, policies, operations, audit, marketplace,
  commercial, or settings. If a surface lacks an API, show only navigation, safe empty state, or an
  explicit "not available from current APIs" state.
- Use existing MCP Nexus tokens and primitives introduced in Slice 53 and the product shell from
  Slice 54. Avoid new one-off color systems.
- Keep the product name `MCP Nexus` in UI-facing text where new admin copy is introduced. Existing
  safe API error messages may still say Pine Connect until a separate copy migration changes them.

## Existing Surfaces To Preserve

The current implementation is centered around:

- `apps/web/src/components/admin/admin-shell.tsx`
- `apps/web/src/components/admin/admin-registry-overview.tsx`
- `apps/web/src/components/admin/admin-access-state.tsx`
- `apps/web/src/components/admin/admin-runtime-safety-controls.tsx`
- `apps/web/src/lib/admin-api-client.ts`
- Admin route pages under `apps/web/src/app/admin/`
- Tests under `apps/web/src/components/admin/`, `apps/web/src/app/admin/`, and
  `apps/web/src/app/admin/admin-ui-style.test.ts`

The redesigned UI may split admin display logic into focused helpers and subcomponents, but it must
keep the current route structure and API clients unless a local refactor is required to make the
screen maintainable.

## Information Architecture

Primary admin sections must be compact and aligned with the design system:

- Overview: governance summary, policy posture, pending review queue, active connector posture,
  operations health, and recent masked audit signals.
- Organizations: organization marketplace policy lookup and template application where current APIs
  support it.
- Providers: provider lifecycle and status management.
- MCP: MCP servers, endpoints, endpoint validation evidence, and safe endpoint metadata.
- Tool policy: reviewed tool metadata, risk/default permission/default visibility, preview import,
  and runtime policy posture.
- Marketplace: listing review, publish/unpublish, and verification badges.
- Operations: provider/MCP/tool operations summary.
- Audit: masked security and admin events.
- Account and settings: current admin identity, role/capability summary, links to security/account
  surfaces, and future notification/environment settings only when backed by existing data.

The route names may remain compatible with existing routes such as `/admin/mcp-servers` and
`/admin/organization-policy`, but navigation labels should be shorter and calmer where practical.

## Admin Navigation

Desktop requirements:

- Top bar shows `MCP Nexus Admin`, current organization/environment context when available from
  existing data, current role, and current user identity.
- Left nav is compact, sticky, and grouped by job:
  - Governance: Overview, Organizations, Policies, Audit.
  - Registry: Providers, MCP, Tools, Marketplace.
  - Operations: Operations, Commercial, Runtime Safety.
  - Account: Account, Developer portal, Customer portal.
- Active nav uses `aria-current="page"` through existing shell primitives.
- Role and capability are visible but not visually loud.
- Disabled or inaccessible surfaces show a readable reason from `AdminSessionResponse.adminAccess`
  or existing safe API errors.

Mobile requirements:

- Top bar shows `Admin`, current role if available, org/environment context if available, and a menu
  button.
- Admin navigation opens as a drawer or uses the existing mobile nav primitive if drawer support is
  not yet available.
- Mobile primary links should prioritize Overview, Organizations, MCP, Operations, and Audit.
- Avoid desktop sidebars on mobile.

## Governance Overview

Primary user question: "What needs governance attention right now?"

Required content:

- Page title: `Governance overview`.
- Small summary tiles sourced from `AdminRegistrySummary`, `AdminOperationsSummary`,
  submission review queues, marketplace listing state, and organization policy data when available.
- Policy status area that uses current organization policy APIs when the user has
  `canReadOrganizationMarketplacePolicy`; otherwise show a safe unavailable/role-limited state.
- Pending reviews:
  - Provider submissions.
  - MCP server submissions.
  - Submission review checklist state.
  - Marketplace listing reviews.
  - Tool preview evidence awaiting import, where current API data supports it.
- Active connector posture:
  - Providers.
  - MCP servers.
  - Endpoints.
  - Tools.
  - Disabled objects.
  - High-risk and restricted tool counts when already returned by existing APIs.
- Audit timeline panel for security admins only, using masked audit event data.
- Safe loading, empty, partial-error, and access-denied states.

Layout rules:

- No large chart wall.
- No marketing hero.
- No big red/green dashboard overload.
- Summary tiles are compact and secondary to actionable queues.
- Desktop may use a three-area layout: summary and policy left, review queue center, audit timeline
  right.
- Mobile stacks summary, reviews, policy, and audit link/section in that order.

## Organizations And Policies

Primary user question: "How is an organization governed?"

Required content:

- Organization policy lookup using the existing organization ID input unless an existing API already
  provides a list or switcher.
- Template list from `listOrganizationMarketplacePolicyTemplates`.
- Loaded organization policy summary from `getOrganizationMarketplacePolicy`.
- Change preview before saving policy changes.
- Mutations only when `canMutateOrganizationMarketplacePolicy` is true.
- Read-only helper text for users who can inspect but not mutate policy.
- Inline validation and page-level safe error summary for long forms.

Layout rules:

- Use accordions or stacked sections on mobile.
- Save action is disabled until there are changes.
- Template application and direct policy save must keep using existing API-client validation and safe
  error handling.
- Do not add an audit reason field unless the current server API accepts and stores one. If it does
  not, the UI may show server-provided audit eligibility copy but must not collect a misleading
  reason field.

## Providers, MCP, Tool Policy, And Marketplace

Primary user question: "What registry objects and marketplace entries need review?"

Required content:

- Providers:
  - Provider name, slug, description, lifecycle status, MCP count, active MCP count, tool count, and
    endpoint environment count.
  - Create/edit/status actions only when `canMutateRegistry` is true.
- MCP:
  - MCP server name, provider, category, auth boundary, status, endpoint count, active endpoint
    count, tool count, high-risk count, restricted count.
  - Endpoint metadata must show only safe host/path/transport/auth-type/has-auth-config-ref fields
    returned by current APIs.
- Tool policy:
  - Tool display name, description, risk level, default permission, default visibility, status, and
    discovered timestamp.
  - Edit/status actions only when `canMutateRegistry` is true.
- Marketplace:
  - Listing review groups, safe listing detail, review status, publish status, badge status, and
    allowed marketplace actions from current API data.
  - Long URLs or asset refs must wrap/truncate safely and never render sensitive URL material.

Responsive behavior:

- Desktop can use tables where comparison matters.
- Tables must use focused columns and right-aligned actions.
- Mobile converts rows into stacked list items/cards with 3 to 5 primary fields and a Details action.
- Secondary evidence and metadata appear in details rows, drawers, or inline expandable panels.

## Operations, Audit, Commercial, Runtime Safety, And Account

Operations:

- Show provider operations summary from `getAdminOperationsSummary`.
- Keep health status chips muted and precise.
- Do not duplicate registry counts if the overview already shows them unless the operations page is
  scoped to operational health.

Audit:

- Render only `AdminMaskedAuditEvent` fields.
- Required fields: event type, actor, target connector/org when present, timestamp, outcome, and safe
  message/metadata.
- Filters may be compact but must not dominate the screen.
- Long values wrap or truncate with safe copy controls only if the copied text is already masked.

Commercial:

- Preserve existing commercial profile and usage report behavior.
- Respect `canReadCommercial`, `canMutateCommercial`, and `canGenerateCommercialReports`.
- Do not display billing contact refs, account refs, report artifacts, or notes unless they pass the
  existing API-client safe display validation.

Runtime safety:

- Preserve existing safety-control component behavior and role-gated actions.
- High-risk safety controls require existing confirmation behavior where already implemented.

Account/settings:

- Show current admin identity, roles, and capability summary from `AdminSessionResponse`.
- Link to `/account`, `/admin/security`, `/developer`, and `/connectors`.
- Do not add editable notification or environment preferences unless existing APIs already support
  them.

## Data And State Model

Slice 56 should add pure display helpers only where they reduce component complexity. Expected
helpers may include:

- `AdminGovernanceSummary`: summary tiles, policy posture labels, pending review counts, active
  connector posture, and safe hrefs.
- `AdminNavigationGroup`: grouped nav labels, hrefs, active state, mobile priority, disabled reason.
- `AdminResponsiveRow`: common list/table display model for providers, MCP servers, tools,
  marketplace listings, operations rows, and audit rows.
- `AdminCapabilitySummary`: role, readable capability labels, mutation availability, and safe helper
  text derived from `AdminSessionResponse.adminAccess`.

These helpers must be pure and unit tested. They must not perform fetches, inspect cookies, infer
permissions beyond the explicit `adminAccess` fields, or sanitize by string replacement when a
structured safe field already exists.

## Accessibility

- Every nav, table/list action, form control, drawer, menu, and status chip must have accessible
  labels.
- Mobile action targets are at least 44px tall.
- Active navigation uses semantic current-state attributes.
- Disabled controls include a visible reason near the control.
- Loading states are screen-reader-readable text, not only spinners.
- Error states use safe messages and offer retry where the existing component can reload.
- Color is not the only status signal; use text labels and/or icons with chips.

## Responsive, Dark Mode, And Visual QA

Required viewport checks:

- 390px mobile.
- 430px large mobile.
- 768px tablet.
- 1024px small desktop.
- 1440px desktop.

Required visual checks:

- Light and dark mode for Overview, Organizations/Policies, MCP/Tool Policy, Operations, Audit, and
  Account/settings surfaces.
- No horizontal scrolling at 390px except inside intentionally scrollable code/pre blocks. Admin
  tables must convert to mobile rows before they become unreadable.
- Left nav is not shown on mobile.
- Text does not overlap chips, buttons, menus, or table/list cells.
- Dark-mode hover/focus states do not use light gray row backgrounds.
- Empty, loading, partial-error, access-denied, and read-only states are designed, not accidental.

## Security, Audit, And Observability Review Points

Each implementation task must include a review note covering:

- Spec alignment.
- Server-side RBAC boundary unchanged.
- No-secret rendering and no new raw-field display.
- Safe API error handling through `getAdminApiErrorMessage` or existing safe component behavior.
- Audit eligibility. UI-only display refactors generally do not add new audit events; mutation
  surfaces continue to rely on existing server audit behavior.
- Observability eligibility. UI-only display refactors generally do not add metrics/logs; new fetch
  behavior must avoid duplicate calls and preserve existing request/error behavior.
- Mobile, dark-mode, and accessibility impact.

## Acceptance Criteria

- Admin navigation is compact, grouped, role-aware, and works on desktop and mobile.
- `/admin` presents `Governance overview`, not a registry-first dashboard, while still rendering
  data from current admin API clients.
- Providers, MCP, tool policy, operations, audit, marketplace, commercial, runtime safety, and
  organization policy surfaces remain available through existing routes.
- Read-only, registry editor, security admin, organization admin, commercial, and runtime safety
  capabilities are visible through helper text and disabled states without weakening server RBAC.
- Loading, empty, error, denied, read-only, and partial-data states are safe and polished.
- Admin review and audit views do not expose raw secrets, raw provider payloads, endpoint auth
  references, tokens, cookies, API keys, client secrets, or raw URLs with credentials.
- Desktop tables/lists remain readable and mobile becomes list/detail instead of squeezed tables.
- No changing operational values are hardcoded.
- Focused tests, typecheck, lint, design smoke checks, visual QA, dark-mode checks, mobile checks,
  and a no-secret scan pass before final merge.

