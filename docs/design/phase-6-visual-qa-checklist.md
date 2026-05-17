# Phase 6 MCP Nexus Visual QA Checklist

Status: required for Phase 6 UI and docs slices
Reference prototype: `docs/design/mcp-nexus-design-prototype.html`
Design source: `docs/design/mcp-nexus-interface-design-system.md`

## Required Viewports

- 320px small mobile.
- 375px standard mobile.
- 430px large mobile.
- 600px tablet.
- 900px small desktop.
- 1200px desktop.

## Required Theme States

- Light theme default.
- Dark theme default.
- Light theme hover and focus.
- Dark theme hover and focus.
- Disabled controls in both themes.
- Status chips in both themes.

## Primitive Checks

- Buttons keep stable height and readable labels.
- Icon buttons have accessible labels and visible focus rings.
- Avatar initials remain centered.
- Chip dots are vertically centered.
- Tabs expose current page state.
- Panels do not create nested card stacks.
- Fields show label, hint, error, and focus states.
- Tables convert to stacked list rows below mobile breakpoints.
- Drawers and mobile bottom nav respect safe-area spacing.

## Accessibility Checks

- Focus visibility is obvious on keyboard navigation.
- Touch targets are at least 44px on mobile where action density allows it.
- Color contrast is checked for text, muted text, chips, disabled states, and focus rings.
- Icon-only controls have accessible labels.
- Mobile screens do not rely on hover-only disclosure.

## No-secrets Checks

- No screenshots, docs examples, or test fixtures include tokens, refresh tokens, authorization codes,
  passwords, client secrets, API keys, cookies, provider response bodies, raw prompts, raw tool-call
  arguments, payment credentials, card numbers, customer identifiers, tenant identifiers, or account
  identifiers.
- Use sanitized labels such as `example-provider`, `example-org`, `safe-reference`, and `local`.

## Slice 55 Customer Routes

Inspect the customer portal in desktop and mobile viewports for these routes:

- `/connectors`
- `/connected`
- `/permissions`
- `/connectors/<provider>/<mcp>`
- `/connectors/<provider>/<mcp>/connect`
- `/connectors/<provider>/<mcp>/permissions`

Expected result for each route:

- No horizontal scroll at the required mobile, tablet, or desktop viewport widths.
- No overlapping headings, row metadata, status text, buttons, tabs, or permission labels.
- No tokens, secrets, cookies, auth codes, refresh values, client secrets, endpoint auth references,
  or raw provider payloads render in the UI.
- Mobile primary and secondary actions are at least 44px tall where they are directly actionable.
- Default Keycloak credential screens remain out of scope for Slice 55 customer visual QA.

Slice 55 controller note: the routes above rendered HTTP 200 locally during implementation review.
Screenshot-based browser QA still belongs to the Phase 6 release gate when screen-capture automation
is available.

## Slice Boundary

Slice 53 proves the design foundation only. It does not approve full customer, admin, auth, docs, or
API-reference screen replacement. Later slices must attach screenshots and browser QA evidence for
their owned surfaces.
