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

## Slice 56 Admin Routes

Inspect the admin governance console in desktop and mobile viewports for these routes:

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

Expected result for each route:

- The desktop left navigation is compact, grouped, sticky, and hidden on mobile.
- Mobile navigation prioritizes Overview, Organizations, MCP, Operations, and Audit.
- Governance summary, policy posture, approval queue, connector posture, operations, and masked
  audit regions do not overlap or introduce horizontal scrolling.
- Endpoint metadata, audit metadata, marketplace copy, and commercial references wrap safely.
- Disabled/read-only states include visible reasons while server-side RBAC remains authoritative.
- No endpoint auth references, raw endpoint URLs with credentials, raw provider payloads, raw audit
  metadata, cookies, tokens, API keys, client secrets, or billing/contact references render.

Slice 56 controller note: local long-running dev servers were intentionally not started for this
implementation run. Slice 56 implementation and command verification are complete; screenshot-based
browser QA was not completed and remains pending service restart / Phase 6 release-gate evidence.
Do not treat final visual QA as passed until supervised browser screenshots are captured.

## Slice 58 Docs Routes

Inspect the API reference and SDK documentation in desktop and mobile viewports for these routes:

- `/api-reference`
- `/sdks`
- `/sdks/auth`
- `/sdks/connectors`
- `/sdks/permissions`
- `/sdks/tool-calls`
- `/sdks/reconnect-and-errors`

Expected result for each route:

- Scalar renders from `/openapi/pine-connect-api.json` inside the MCP Nexus docs shell.
- Request execution, generated client snippets, auth persistence, telemetry, developer tools, and
  Scalar Agent are disabled by default.
- Local try-it remains gated to explicit local development opt-in and local HTTP API origins.
- SDK code blocks scroll horizontally on mobile instead of widening the page.
- SDK pages avoid unsupported package install claims and use only generic HTTP or application-local
  helper examples.
- No tokens, cookies, auth codes, API keys, client secrets, endpoint auth references, provider
  credentials, raw provider payloads, private URLs, or generated credential snippets render.

Slice 58 controller note: a short-lived docs server and Chrome CDP session were started for visual
QA, then shut down. Evidence screenshots were captured under
`/tmp/pine-connect-phase6-slice58-cdp/` for `/api-reference` and `/sdks` in desktop/mobile and
light/dark combinations:

- `/tmp/pine-connect-phase6-slice58-cdp/api-reference-desktop-light.png`
- `/tmp/pine-connect-phase6-slice58-cdp/api-reference-desktop-dark.png`
- `/tmp/pine-connect-phase6-slice58-cdp/api-reference-mobile-light.png`
- `/tmp/pine-connect-phase6-slice58-cdp/sdks-desktop-light.png`
- `/tmp/pine-connect-phase6-slice58-cdp/sdks-mobile-light.png`
- `/tmp/pine-connect-phase6-slice58-cdp/sdks-mobile-dark.png`

CDP layout metrics checked `/api-reference`, `/sdks`, `/sdks/auth`, `/sdks/connectors`,
`/sdks/permissions`, `/sdks/tool-calls`, and `/sdks/reconnect-and-errors` at 390px in light and dark
themes, plus `/api-reference` and `/sdks` at 1200px in light and dark themes. Each checked route
reported `scrollWidth <= innerWidth`. Static Next build, docs route/link/schema/secrets checks,
focused Scalar config tests, SDK content checks, and the Scalar API reference smoke report passed
locally.

## Slice Boundary

Slice 53 proves the design foundation only. It does not approve full customer, admin, auth, docs, or
API-reference screen replacement. Later slices must attach screenshots and browser QA evidence for
their owned surfaces.
