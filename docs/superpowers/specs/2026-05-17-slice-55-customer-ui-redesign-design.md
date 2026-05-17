# Slice 55 Customer UI Redesign Design Spec

Status: ready for review
Date: 2026-05-17
Phase: Phase 6 UI/UX and Docs Modernization
Roadmap: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
Design source: `docs/design/mcp-nexus-interface-design-system.md`
Prototype source: `docs/design/mcp-nexus-design-prototype.html`

## Goal

Replace the customer-facing MCP Nexus portal with a simple, compact connector experience that works
well from desktop browsers and mobile AI-client webviews while preserving existing backend contracts,
server-side authorization, runtime policy, audit, masking, and high-risk confirmation behavior.

## Current Problem

The current customer portal is functional but still exposes too much operational shape to end users:
large connector cards, repeated metadata chips, multiple full-page grids, and permission entry points
that look closer to an admin dashboard than a customer connector workflow.

The redesign must make three jobs obvious:

1. Browse approved connectors.
2. See what is already connected or needs attention.
3. Review and change tool permissions before AI clients use those tools.

## Non-Negotiable Boundaries

- Do not change API routes, auth contracts, registry persistence, policy decisions, audit events,
  masking behavior, provider OAuth behavior, or high-risk confirmation semantics in this slice.
- Do not expose provider tokens, refresh tokens, auth codes, session cookies, API keys, client
  secrets, endpoint auth references, raw provider payloads, or internal vault identifiers.
- Do not make customer pages depend on admin terms such as registry editor, endpoint auth ref, RBAC,
  provider submission workflow, commercial operator, policy template slug, or review queue.
- Do not re-enable the custom Keycloak theme. The current product decision is default Keycloak for
  credential screens; Slice 55 starts after the user returns from identity-provider login.
- Use the existing MCP Nexus design tokens and primitives from Slice 53 and the product shell from
  Slice 54.
- Keep environment-specific labels and URLs data-driven from existing API responses or runtime
  config. Do not add hardcoded environment values.

## Design Approach

Use a list-first customer information architecture:

- `/connectors` becomes the customer landing and catalog page, with a short dashboard summary, search,
  filters, and compact connector rows.
- `/connected` focuses only on active, attention-needed, and disconnected connector states.
- `/permissions` focuses only on permission review entry points and high-level permission posture.
- `/connectors/:providerSlug/:mcpServerSlug` becomes the connector detail page with one primary
  action, connection state, readable capability summary, and a compact tool preview.
- `/connectors/:providerSlug/:mcpServerSlug/connect` becomes the agent-entry connection review screen.
- `/connectors/:providerSlug/:mcpServerSlug/permissions` becomes the explicit permission review and
  save screen.

The customer portal should feel like a focused access panel, not a dashboard. Desktop can use a
two-column layout when it helps comparison. Mobile must stay list-first with one primary action per
screen.

## Screen Requirements

### `/connectors`: Customer Landing And Catalog

Primary user question: "What can I connect?"

Required content:

- A compact hero section with product context and two actions: browse connectors and review
  connected connectors.
- Summary counts for available connectors, connected connectors, and permissions needing review.
- Search input scoped to connector display name, provider display name, category, and description.
- Category filters based on catalog `categorySlug` values, displayed as customer-readable labels.
- Compact connector rows/cards with:
  - Connector icon initials.
  - Connector display name.
  - Provider display name.
  - Short description.
  - Status chip: available, connected, needs review, blocked, or unavailable.
  - Tool count only when present.
  - One primary action: view, connect, reconnect, or review.
- Empty state for no catalog connectors.
- Error state using safe messages from `getConnectorApiErrorMessage`.

Layout rules:

- Do not show every tool or permission inline on this page.
- Avoid large repeated card grids for the default desktop view.
- Use rows on desktop and cards on mobile, with identical content hierarchy.

### `/connected`: Connected Connectors

Primary user question: "What is already connected?"

Required content:

- Active connections first.
- Needs-action connections second, including reconnect-required, revoked, denied, policy-blocked, or
  unavailable states when those states can be derived from existing responses.
- Empty state with a direct link to browse connectors.
- Per connector:
  - Connector name and provider name.
  - Connection state label.
  - Last-known connected timestamp when available.
  - Tool count when present.
  - Actions: manage permissions, open connector, reconnect, disconnect when the current backend
    supports the action.

Layout rules:

- Do not fetch or display audit history on this page.
- Do not show raw scopes as the primary label. Convert known scopes to readable labels.

### `/permissions`: Permission Review Overview

Primary user question: "What can connected tools do?"

Required content:

- Plain-language explanation that permissions control which tools can be used by AI clients.
- Summary groups:
  - Allowed tools.
  - Denied tools.
  - Defaults still in effect.
  - High-risk tools requiring confirmation, when visible from existing tool metadata.
- Connector list with permission posture:
  - No review needed.
  - Review recommended.
  - Denied tools present.
  - High-risk tools present.
- Entry action for each connector: review permissions.

Layout rules:

- Do not expose raw tool IDs as prominent labels.
- Raw wire names may appear only as secondary developer metadata when already shown safely by the
  API and only on detail screens, not on the overview.

### Connector Detail

Primary user question: "Is this connector safe and useful for me?"

Required content:

- Connector display name, provider display name, and description.
- Connection state and primary action.
- Readable capability summary derived from visible tools.
- Compact tool preview with display names, descriptions, risk labels, and default permission.
- Link to full permissions.
- Disconnect action only when the connector is currently connected.

Layout rules:

- Primary action must not compete with secondary metadata.
- Tool metadata uses 12 to 13px secondary text, matching the design system.

### Agent-Entry Connection Flow

Primary user question: "This AI client sent me here; should I approve this connector?"

Required content:

- AI-client context when provided by the consumed link result.
- Connector identity and provider identity.
- Requested action: connect connector or manage permissions.
- Readable permission groups:
  - Read tool list and metadata.
  - Call approved tools.
  - High-risk actions require confirmation.
- Clear continue, cancel/back, and sign-in states.
- Mobile-first layout suitable for embedded webviews.
- Status states for missing link, invalid link, consumed link, expired link, local no-auth connection,
  provider OAuth redirect, and unsupported connector auth type.

Layout rules:

- Never say "go to provider page" without explaining whether that is provider OAuth or an external
  checkout/runtime action.
- If OAuth redirect is required, the screen must say the user is leaving MCP Nexus to authorize with
  the provider.

### Connector Permission Review

Primary user question: "Which tools can this connector use?"

Required content:

- Connector identity.
- Permission groups by risk level and default permission.
- Per-tool row with:
  - Display name.
  - Short description.
  - Risk label.
  - Effective permission.
  - Source label, converted to customer-readable language.
  - Allow, deny, and use default actions.
- Explicit save/apply action when local state batching is introduced. If the current implementation
  keeps immediate mutations, the UI must label each mutation clearly and show the result after each
  action.
- Error state that does not leak server internals.

Layout rules:

- Use a table-like list on desktop and stacked rows on mobile.
- Dangerous or high-risk actions must use clear labels and status text.

## Data And State Model

Slice 55 may add client-side view models that transform existing API responses into display-focused
data. These view models must remain pure and testable.

Expected derived models:

- `CustomerConnectorSummary`: catalog row status, readable category, provider display label, primary
  action, metadata chips, and safe hrefs.
- `CustomerConnectionSummary`: connected status group, reconnect flag, disconnect capability, and
  readable state text.
- `CustomerPermissionSummary`: permission counts, risk grouping, effective permission labels, and
  review status.
- `AgentEntrySummary`: missing-link, unauthenticated, validating, valid, invalid, OAuth redirect,
  local-complete, permissions-loaded, and error states.

The implementation can choose exact file names, but the recommended boundary is a focused helper near
the existing customer components, for example
`apps/web/src/components/customer/customer-portal-view-model.ts`.

## Accessibility

- Every interactive control must be keyboard reachable.
- Active navigation must use semantic current-state attributes when the existing primitive supports
  them.
- Search and filter controls need labels.
- Status chips must not rely on color alone.
- Mobile action buttons must stay at least 44px tall.
- Loading states must use plain text that screen readers can read.

## Responsive Behavior

Desktop:

- Keep the existing product shell and sidebar.
- Use compact rows for catalog and connected lists.
- Use two-column detail layouts only where the secondary panel materially helps.

Mobile:

- Hide secondary side panels behind stacked sections.
- Keep one primary call to action visible near the top.
- Avoid horizontal scrolling for connector rows, permission rows, or metadata.
- Keep search and filters usable with thumb-sized controls.

## Security And Observability Review Points

Each implementation task must include a short review note covering:

- Spec alignment.
- No-secret rendering.
- UI-only boundary confirmation.
- Error-message safety.
- Audit/observability impact. Most Slice 55 tasks should say "no new audit events" because this is a
  UI-only redesign; permission mutation and disconnect actions continue to use existing API behavior.
- Performance impact, especially duplicate catalog/status fetches.

## Acceptance Criteria

- Customer landing does not show every connector, every permission, and every audit event at once.
- Catalog search and category filters work without changing backend APIs.
- Connected connectors page distinguishes active and attention-needed states.
- Permissions overview uses customer-readable permission language.
- Connector detail and agent-entry screens explain provider OAuth and local connection states clearly.
- Permission review never leaks secrets or raw provider payloads.
- Desktop and mobile screenshots match the MCP Nexus visual direction: compact, calm, and list-first.
- Existing customer API behavior and server-side security gates remain unchanged.
- Default Keycloak remains active for credential screens.

## Out Of Scope

- Admin UI redesign. That remains Slice 56.
- Markdoc docs migration. That remains Slice 57.
- Scalar API reference and SDK docs. That remains Slice 58.
- Custom Keycloak theme reintroduction.
- New backend policy decisions, new API routes, or new persistence tables.
- Provider-owned embedded UI hosting.
- Payment or checkout routing.
