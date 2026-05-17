# Pine Connect UI/UX Redesign Direction

**Status:** Superseded by the approved MCP Nexus Phase 6 UI/UX and docs modernization direction
**Date:** 2026-05-15
**Product:** Pine Connect
**Related backlog:** `docs/product/2026-05-14-pine-connect-future-implementation-ideas.md`

> Current source of truth: use `docs/design/mcp-nexus-interface-design-system.md` and
> `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`.
> The accepted Phase 6 direction uses the MCP Nexus visual system, complete customer/admin UI
> replacement, Keycloak theme alignment, Markdoc-authored docs, and Scalar API reference. The older
> Pine Connect green/Docusaurus direction below is retained for historical context only.

## Context

Pine Connect currently has working customer, admin, developer, and docs surfaces, but future product work needs a clearer visual and UX direction before any broad redesign. The design direction below is based on visual brainstorming for customer connector management, admin management, and SDK/provider documentation.

The direction intentionally separates product UI from documentation UI:

- Customer and admin product surfaces should feel simple, calm, and focused.
- Docs and SDK pages can use a more Stripe-docs-inspired reference layout with stronger navigation, search, cards, and code examples.

## Goals

- Make customer connector management simple enough for a non-technical user.
- Keep the customer landing dashboard minimal and avoid showing all product data at once.
- Split customer data into focused tabs: all connectors, connected connectors, and permissions.
- Make admin workflows discreet and operationally useful without feeling like a dense command center.
- Keep security and review gates explicit while avoiding alarming or overloaded UI.
- Use Stripe-like typography and documentation hierarchy where appropriate.
- Preserve Pine Connect's existing security, masking, audit, RBAC, and approval boundaries.

## Non-Goals

- No implementation in this spec.
- No full brand redesign, logo redesign, or marketing landing page.
- No change to Pine Connect's security model, authorization model, or approval gates.
- No public marketplace UX in this iteration.
- No payment or embedded-provider-UI design in this iteration.
- No dependency on Stripe's proprietary font. Use a licensed or system-available equivalent.

## Typography Direction

Use a Stripe-like typography feel across product and docs surfaces:

```css
font-family: "Söhne", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
```

Implementation must not assume the project has a license for Stripe's proprietary font. If no licensed brand font is provided, use `Inter` or the system stack.

Typography should use:

- Normal letter spacing.
- Moderate weights, not heavy all-bold UI.
- Clear hierarchy through size, spacing, and color rather than large text blocks.
- Compact labels and status chips with restrained font weights.

## Customer Portal Direction

### Customer Information Architecture

The customer portal should use this primary navigation:

- Home
- All connectors
- Connected
- Permissions
- Activity
- Account

Each page should own one job. The customer must not see connector discovery, connected connector management, and permission toggles all on the same landing dashboard.

### Home Dashboard

Approved direction: minimal landing dashboard.

Home should show only:

- A short heading and one-sentence purpose.
- Primary actions such as `Browse connectors` and `Review permissions`.
- Small status counts:
  - connected services
  - permission reviews
  - reconnect needed
- One quiet recent or next-action connector summary.

Home should not show:

- Full connector grids.
- Full permission toggle lists.
- Dense tables.
- Admin or developer concepts.
- Large explanatory text blocks.

### All Connectors

Purpose: connector discovery only.

The page should include:

- Search.
- Small category filters such as all, food, grocery, commerce.
- Simple connector cards with provider logo/initial, display name, short category/summary, and one action.
- Actions such as `Connect` for available connectors and `View` for details.

The page should avoid:

- Permission controls.
- Connected-state management controls beyond simple status.
- Dense metadata tables.

### Connected

Purpose: manage already-linked services.

The page should include:

- Active, needs action, and disconnected filters.
- One row/card per connected service.
- Visible state such as ready, permission review, or reconnect required.
- Small metadata such as allowed tool count or high-risk tools disabled.
- Primary actions such as `Manage permissions`, `Review`, or `Disconnect`.

The page should avoid:

- Full marketplace browsing.
- Tool-level permission toggle lists.
- Admin validation or review terminology.

### Permissions

Purpose: connector-specific permission control.

The page should include:

- Connector selector.
- Permission groups such as allowed tools and needs review.
- Risk labels for read-only, write action, high-risk, and confirmation-required tools.
- Toggle controls.
- One primary save action.

The page should avoid:

- Mixing permissions for every connector into one long undifferentiated list.
- Exposing internal registry or admin risk-review details.
- Scary security language unless the user is about to allow a high-risk action.

## Admin Console Direction

### Admin Information Architecture

The admin console should use focused sections:

- Home
- Registry
- Review
- Security
- Audit
- Operations

Admin UI should be table-capable but not visually dense. The tone should be discreet, quiet, and controlled.

### Admin Home

Approved direction: light overview.

Admin Home should show:

- Small platform counts, such as providers, open reviews, and security gates.
- A short `Needs attention` list.
- One primary action such as `Add provider`.

Admin Home should not show:

- Large operational dashboards.
- Multi-table cockpit layouts.
- Security-heavy charts by default.

### Registry And Review

Registry and review tabs should use:

- Focused filtered tables.
- Muted status chips.
- Safe provider, endpoint, environment, validation, and action summaries.
- One clear row action such as `Open`, `View`, or `Review`.

Registry and review tabs should avoid:

- Exposing raw endpoint URLs or secret-like metadata.
- Showing every provider field at once.
- Combining registry editing, validation details, audit, and security approval into one overloaded view.

### Security Detail

Security and approval detail screens should use:

- Quiet evidence checklist.
- Masked details only.
- Explicit decision controls.
- Clear action boundaries for request changes, reject, and approve with security sign-off.
- Audit-safe comments and reasons.

Security detail screens should avoid:

- Alarmist visual styling.
- Raw provider payloads.
- Raw endpoint URLs, tokens, auth metadata, cookies, auth codes, API keys, client secrets, or provider response bodies.
- Hiding server-side policy behind UI-only affordances.

## Docs And SDK Direction

Docs and SDK pages may follow the accepted Stripe-docs-inspired direction.

Use:

- Persistent left navigation.
- Strong search.
- Product/use-case cards.
- Clear content hierarchy.
- Right-side code/reference panels where useful.
- TypeScript-first examples for SDKs.
- Separate examples for consumer, provider, and admin SDKs.

Docs should still follow Pine Connect safety rules:

- No real tokens.
- No real provider credentials.
- No callback states, cookies, API keys, or client secrets.
- Examples should use fake domains, fake IDs, or placeholders that cannot be mistaken for real secrets.

## Visual Style

Use a restrained operational palette:

- Ink: deep navy text.
- Background: light cool gray.
- Panels: white.
- Lines: subtle blue-gray.
- Primary action: Pine green.
- Secondary accents: restrained blue, amber, red, and purple only where semantically useful.

Do not use:

- Heavy gradients.
- Decorative blobs or orbs.
- Overly dark dashboard shells for customer pages.
- One-note purple or dark-blue palettes.
- Oversized cards inside cards.
- Marketing-style hero layouts for product surfaces.

## Component Rules

Use:

- Top navigation for customer portal.
- Simple tabs or segmented controls for focused views.
- Search fields where lists can grow.
- Status chips for state.
- Toggles for binary tool permissions.
- Compact connector cards for customer discovery.
- Simple rows/cards for connected connector management.
- Filtered tables for admin registry and review.
- Evidence checklists for security approval details.

Avoid:

- Showing all data on landing dashboards.
- Nested cards.
- Long explanatory text blocks inside product UI.
- Dense multi-panel admin screens by default.
- UI state as a substitute for server-side authorization.

## Security And Data Boundaries

The redesign must preserve existing Pine Connect rules:

- Customer UI never sees provider tokens, refresh tokens, auth codes, cookies, API keys, client secrets, raw provider payloads, or raw endpoint secrets.
- Admin UI uses masked summaries and safe operational metadata.
- Developer/provider docs avoid credential-looking examples.
- Admin mutations remain server-side RBAC protected.
- Sensitive admin/security decisions remain audit-eligible.
- Permission changes remain explicit and user-controlled.
- High-risk tool actions remain confirmation-gated where required by runtime policy.

## Acceptance Criteria

- Customer Home feels minimal and action-oriented.
- Customer All Connectors, Connected, and Permissions pages each have one clear purpose.
- Customer permission review is understandable without admin/security terminology.
- Admin Home feels calm and discreet.
- Admin Registry and Review use focused tables rather than dense command-center layouts.
- Admin Security Detail shows evidence and decisions clearly without exposing sensitive data.
- Docs and SDK pages use the accepted Stripe-like documentation direction.
- Typography follows the Stripe-like stack with a licensed/system-safe implementation.
- UI text fits in compact views without overlap.
- The design can be implemented incrementally without changing backend authorization, masking, audit, or runtime policy contracts.

## Future Implementation Notes

Implementation should now happen through the Phase 6 roadmap:

- `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`

The original slice idea below is superseded but kept to show how the redesign thinking evolved:

1. Design tokens and typography foundation.
2. Customer Home redesign.
3. Customer All Connectors, Connected, and Permissions page redesign.
4. Admin Home redesign.
5. Admin Registry/Review simplification.
6. Admin Security Detail simplification.
7. Docs/SDK visual alignment.

Each implementation slice should include focused UI tests and at least one browser visual QA pass before completion.
