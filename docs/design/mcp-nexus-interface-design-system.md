# MCP Nexus Interface Design System

Status: approved Phase 6 visual and interaction direction
Last updated: 2026-05-17
Applies to: customer UI, admin console, docs UI, SDK/API reference surfaces
Reference mockups:

![MCP Nexus customer and admin UI reference](./assets/mcp-nexus-customer-admin-ui-reference.png)

![MCP Nexus docs UI reference](./assets/mcp-nexus-docs-ui-reference.png)

## Purpose

This document is the visual and interaction source of truth for Phase 6: the complete MCP Nexus
UI/UX and docs modernization.
It replaces the earlier green-heavy Pine Connect direction with a quieter, documentation-grade
product interface: white surfaces, near-black text, precise borders, restrained teal/blue accents,
Stripe-like typography, compact components, and low visual noise.

The design must work especially well for users arriving from AI chat agents on mobile. A user may
tap a connector authorization link from a mobile chat, review permissions in a webview, connect a
tool, and return to the agent. The UI must therefore be simple, thumb-friendly, fast to scan, and
progressively disclosed. Desktop can show more context, but mobile is the critical path for
customer-facing flows.

## Phase 6 Adoption

Phase 6 should treat the approved HTML prototype as the interaction baseline:

- Prototype: [`mcp-nexus-design-prototype.html`](./mcp-nexus-design-prototype.html)
- Phase roadmap: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`

Phase 6 is not a cosmetic CSS pass. It is a full product-surface cleanup across:

- Customer connector access, connected connectors, permissions, account/profile, sign-in, and
  mobile agent-entry flows.
- Admin governance, policies, organizations, connector review, audit, and settings flows.
- The Keycloak-hosted login theme so credential handling remains in Keycloak while the surrounding
  experience feels like MCP Nexus.
- Docs and SDK pages, migrated away from Docusaurus into the accepted Markdoc plus Scalar direction.
- Light and dark theme tokens, hover states, focus states, status icons, chips, empty states, and
  mobile layouts.

Phase 6 must preserve all server-side security, RBAC, masking, audit, runtime policy, high-risk
confirmation, and provider-review boundaries from earlier phases.

## Design Principles

### Calm Infrastructure

MCP Nexus handles connector access, authorization, policy, and audit. The UI should feel trustworthy
without feeling heavy. Avoid loud dashboard styling, dense analytics panels, decorative gradients,
and unnecessary explanations. Every screen should answer one job clearly.

### Useful Before Impressive

The interface should look polished, but the priority is clarity. Favor plain labels, direct actions,
and readable permission summaries. The customer UI is not a command center. The admin UI is not a
marketing dashboard. Docs are not a landing page.

### Mobile First For Customer Flows

Assume the customer is often in a mobile browser or embedded webview opened by an AI chat agent.
The mobile UI must not be a squeezed desktop table. It should become list-first, sheet-based, and
single-action focused.

### One Visual Language

Customer, admin, docs, and SDK pages should share the same typography, color tokens, border system,
icon style, status chips, form controls, and spacing rhythm. Differences should come from workflow
needs, not from separate visual brands.

### Progressive Disclosure

Landing screens show only the minimum useful status. Detailed connector lists, connected resources,
permission history, policy evidence, and audit details belong in tabs, drawers, detail pages, or
expandable rows.

## Brand And Tone

Use the product name `MCP Nexus` in UI copy, docs, and mockups. Avoid new Pine-branded text in new
product surfaces unless a migration compatibility note requires it.

Tone should be:

- Clear and technical.
- Short and action-oriented.
- Calm rather than enthusiastic.
- Specific about permissions and risk.
- Free of internal implementation terminology on customer screens.

Do not use long educational copy inside the application shell. Explanations belong in docs,
tooltips, helper sheets, or learn-more links.

## Visual References

The accepted direction borrows the discipline of modern API documentation interfaces:

- White and off-white surfaces.
- Crisp black and gray typography.
- Tight navigation.
- Strong information hierarchy.
- Small, precise status chips.
- Minimal accents.
- Clear code/API presentation.
- Compact but breathable layouts.

Do not clone Stripe's brand, colors, copy, or proprietary type. Use the same level of restraint and
typographic polish, not the same identity.

## Color System

Use semantic tokens. Avoid raw colors in components except during initial prototyping.

```css
:root {
  --mn-bg: #f7f9fb;
  --mn-surface: #ffffff;
  --mn-surface-raised: #ffffff;
  --mn-surface-subtle: #f3f6f8;
  --mn-surface-tint: #eef8fa;

  --mn-text: #111827;
  --mn-text-strong: #0b1220;
  --mn-text-muted: #475467;
  --mn-text-soft: #667085;
  --mn-text-disabled: #98a2b3;

  --mn-border: #d0d7de;
  --mn-border-subtle: #e5e7eb;
  --mn-border-strong: #b8c2cc;

  --mn-accent: #007c89;
  --mn-accent-hover: #006b75;
  --mn-accent-pressed: #005862;
  --mn-accent-soft: #e6f7f9;
  --mn-accent-border: #a8e0e5;

  --mn-blue: #2563eb;
  --mn-blue-soft: #eff6ff;
  --mn-green: #16a34a;
  --mn-green-soft: #ecfdf3;
  --mn-amber: #d97706;
  --mn-amber-soft: #fffbeb;
  --mn-red: #dc2626;
  --mn-red-soft: #fef2f2;

  --mn-code-bg: #101828;
  --mn-code-surface: #182230;
  --mn-code-border: #344054;
  --mn-code-text: #f9fafb;
  --mn-code-muted: #98a2b3;

  --mn-focus: #0ea5e9;
  --mn-shadow-xs: 0 1px 2px rgba(16, 24, 40, 0.05);
  --mn-shadow-sm: 0 2px 8px rgba(16, 24, 40, 0.06);
  --mn-shadow-md: 0 12px 28px rgba(16, 24, 40, 0.08);
}
```

### Palette Rules

- Primary interface background is `--mn-bg`.
- Cards, panels, rows, sheets, dialogs, and nav bars use `--mn-surface`.
- Primary text uses near-black, not tinted green or navy.
- Accent color is used for active nav, primary buttons, links, and selected states only.
- Success, warning, and danger colors are status signals, not decorative colors.
- Avoid purple-heavy, dark-blue-heavy, beige, tan, brown, orange, or gradient-first palettes.
- Avoid color fills on large areas. Prefer borders and small chips.
- Do not use colored backgrounds behind full sections unless the section is a status-specific alert.

### Status Colors

Use status chips with small dots or icons:

- Available: accent-soft background, accent text.
- Connected: green-soft background, green text.
- Needs review: amber-soft background, amber text.
- Blocked or revoked: red-soft background, red text.
- Draft or inactive: surface-subtle background, muted text.

Status chips should be 24 to 28px tall on desktop and 28 to 32px tall on mobile.

## Typography

The typography should feel close to Stripe docs: crisp, slightly compact, and highly readable.
Do not depend on Stripe's proprietary font.

```css
:root {
  --mn-font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --mn-font-mono: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
}
```

If a licensed brand font is added later, it may replace `Inter` only if it preserves the same compact
technical feel.

### Type Scale

Desktop:

- Page title: 30 to 36px, weight 650 to 750, line-height 1.15.
- Section title: 18 to 22px, weight 650 to 750, line-height 1.25.
- Panel title: 14 to 16px, weight 650 to 750.
- Body: 14 to 15px, weight 400 to 500, line-height 1.55.
- Metadata: 12 to 13px, weight 450 to 550.
- Nav labels: 13px, weight 550 to 650.
- Buttons: 13 to 14px, weight 650.
- Table headers: 11 to 12px, uppercase optional, weight 650, muted.
- Code: 12 to 13px, monospace.

Mobile:

- Page title: 24 to 28px.
- Section title: 17 to 20px.
- Panel title: 15 to 16px.
- Body: 14 to 15px.
- Metadata: 12 to 13px.
- Button label: 14px.

Rules:

- Letter spacing should be `0` for most UI text.
- Do not use negative letter spacing.
- Avoid all-caps except table headers, section eyebrow labels, and short status labels.
- Keep line length under 75 characters for reading content.
- Keep customer UI copy short enough to scan in 3 to 5 seconds.

## Spacing And Shape

Use an 8px spacing grid with 4px available for micro alignment.

```css
:root {
  --mn-space-1: 4px;
  --mn-space-2: 8px;
  --mn-space-3: 12px;
  --mn-space-4: 16px;
  --mn-space-5: 20px;
  --mn-space-6: 24px;
  --mn-space-8: 32px;
  --mn-space-10: 40px;
  --mn-space-12: 48px;

  --mn-radius-xs: 4px;
  --mn-radius-sm: 6px;
  --mn-radius-md: 8px;
  --mn-radius-lg: 12px;
  --mn-radius-sheet: 16px;
}
```

Radius rules:

- Buttons: 6 to 8px.
- Inputs: 6 to 8px.
- Rows: 8px max.
- Cards and panels: 8px desktop, 10 to 12px mobile sheets.
- Modals and bottom sheets: 16px top radius.
- Do not use large pill cards or oversized rounded rectangles.
- Avoid nested cards. A panel may contain rows; a card should not contain another card.

Shadow rules:

- Default UI should rely on borders, not shadows.
- Use `--mn-shadow-xs` for floating nav or menus.
- Use `--mn-shadow-sm` for popovers, sheets, and dialogs.
- Use `--mn-shadow-md` only for active overlays.

## Icon System

Use Lucide icons where available. Icons should be functional, not decorative.

Global icon rules:

- Stroke width: 1.75px or 2px.
- Size desktop: 16px for nav and metadata, 18px for buttons, 20px for cards.
- Size mobile: 18px for nav, 20px for list rows, 22px for bottom nav active icons.
- Icon containers: 32 to 36px square desktop, 40px square mobile.
- Do not mix filled emoji-style icons with Lucide line icons.
- Do not use brand logos as generic icons. Connector logos are allowed only for connector identity.
- Tooltips are required for icon-only desktop controls.
- On mobile, icon-only controls need accessible labels and visible text when the action is not obvious.

Recommended icon mapping:

- Dashboard or overview: `LayoutDashboard`.
- Connectors: `Plug`, `Cable`, or `Puzzle`.
- Connected state: `Link2` or `CheckCircle2`.
- Permissions: `ShieldCheck`.
- Search: `Search`.
- Filter: `SlidersHorizontal`.
- Add/request connector: `Plus`.
- Open details: `ArrowRight`.
- More actions: `MoreHorizontal`.
- Review: `ClipboardCheck`.
- Policies: `Shield`.
- Audit: `ScrollText` or `ListChecks`.
- Organizations: `Building2`.
- Settings: `Settings`.
- Warning: `TriangleAlert`.
- Blocked/revoked: `CircleSlash`.
- Copy code/API key: `Copy`.
- External link: `ExternalLink`.
- Mobile menu: `Menu`.
- Close sheet: `X`.
- Back: `ChevronLeft`.

## Layout System

### Breakpoints

Use behavior-based breakpoints rather than arbitrary redesigns:

- Small mobile: 320 to 374px.
- Standard mobile: 375 to 430px.
- Large mobile: 431 to 599px.
- Tablet: 600 to 899px.
- Small desktop: 900 to 1199px.
- Desktop: 1200px and above.

### Desktop Shell

Desktop product shell:

- Height: full viewport.
- Top bar: 64px.
- Left nav for admin: 240px.
- Customer tabs: horizontal top nav when space allows.
- Content max width: 1180 to 1280px for customer pages.
- Admin content may use full width, but panels should align to a clear grid.
- Main content padding: 32px desktop, 24px small desktop.

### Mobile Shell

Mobile shell:

- Top bar: 56px.
- Bottom nav: 64 to 72px when primary sections are needed.
- Content padding: 16px.
- Safe area padding for iOS bottom and top.
- Sticky primary action at bottom only when a single action dominates the flow.
- Use bottom sheets for filters, permission details, connector actions, and review decisions.

Mobile must not show desktop sidebars. Convert:

- Left sidebar to bottom nav or drawer.
- Right detail panel to bottom sheet or inline section below the selected row.
- Tables to stacked list rows.
- Wide stats to 2-column or horizontal snap cards.
- Permission check panel to a stepper or expandable checklist.

## Navigation

### Customer Navigation

Desktop:

- Brand left: MCP Nexus mark and text.
- Primary tabs: Dashboard, Connectors, Connected, Permissions.
- Search right: compact global connector search.
- Profile/organization avatar at far right.

Mobile:

- Top bar: brand, search icon, profile/avatar.
- Bottom nav: Dashboard, Connectors, Connected, Permissions.
- Search opens a full-screen command sheet or focused search page.
- Connector detail uses a back button, not hidden breadcrumbs.

Customer navigation rules:

- Keep the active section visibly underlined or softly tinted.
- Do not show admin or developer sections to customers.
- Do not expose internal statuses such as `draft`, `registry`, or `submission`.
- Use labels customers understand: Available, Connected, Needs review, Permission changed.

### Admin Navigation

Desktop:

- Top bar with org switcher and user role.
- Left nav: Overview, Organizations, Connectors, Policies, Audit, Settings.
- Optional top tabs only for section-local filters.

Mobile:

- Top bar: Admin, org switcher, menu.
- Admin nav opens as a drawer.
- Critical actions require confirmation sheets.
- Audit and policy rows become vertically stacked cards.

Admin navigation rules:

- Keep admin surfaces discreet and operational.
- Make role and capability visible but not visually loud.
- Separate read-only, registry editor, and security admin capabilities through disabled states and helper text.

### Docs Navigation

Docs should follow the clean reference direction:

- Top nav: Docs, API Reference, SDKs, Changelog.
- Left docs nav: Start, Connectors, Auth, SDKs, Admin.
- Right side: Scalar API reference panel, code sample, API playground, or table of contents on
  large desktop.
- Mobile: docs nav becomes a drawer, table of contents becomes an in-page accordion.

Phase 6 docs should use Markdoc for authored docs and Scalar for generated API reference pages.

## Core Components

### Buttons

Primary button:

- Background: `--mn-accent`.
- Text: `--mn-accent-contrast`; use white in light mode and a dark contrast color if the dark-mode
  accent is bright cyan.
- Height desktop: 36 to 40px.
- Height mobile: 44 to 48px.
- Radius: 6 to 8px.
- Padding desktop: 12 to 16px horizontal.
- Padding mobile: 16px horizontal.
- Include icons for actions such as connect, request, review, copy, and open.

Secondary button:

- Background: white.
- Border: `--mn-border`.
- Text: `--mn-text`.
- Hover: `--mn-surface-subtle`.

Tertiary button:

- Background: transparent.
- Border: none.
- Text: accent or muted.
- Use for lower-priority row actions and learn-more links.

Danger button:

- Use only for revoke, disconnect, block, or delete.
- Prefer a secondary-danger style first; destructive primary red should be rare.

Button rules:

- Do not place more than two primary actions in one visible area.
- Mobile sticky actions should use one primary and one text secondary at most.
- Loading state keeps button width stable.
- Disabled state must include a visible reason near the control.

### Inputs And Search

Search:

- Desktop search height: 36px.
- Mobile search height: 44px.
- Prefix icon: `Search`.
- Placeholder examples: "Search connectors", "Search audit", "Search docs".
- Add keyboard shortcut hints only on desktop.

Text inputs:

- Height desktop: 38 to 42px.
- Height mobile: 44 to 48px.
- Border: `--mn-border`.
- Focus: 2px focus ring using `--mn-focus`, plus accent border.
- Labels above fields, not placeholders only.

Selects:

- Use native select for simple forms.
- Use searchable combobox for organization switcher, connector selection, and policy templates.

### Cards And Panels

Use cards only for:

- Individual connector summaries.
- Repeated dashboard stat tiles.
- Permission review modules.
- Admin review items.
- Docs quick-start links.
- Dialogs, sheets, and popovers.

Do not use cards for every page section. Full page sections should be plain content blocks.

Card anatomy:

- Header row: icon/logo, title, status.
- Body: one sentence or two metadata lines.
- Footer: one primary action or one row of small actions.
- Border: 1px subtle.
- Shadow: none by default.
- Hover desktop: border darkens, background changes slightly.
- Mobile: no hover assumptions; use press state.

### Tables

Desktop admin tables are acceptable when comparison matters.

Table rules:

- Header height: 36 to 40px.
- Row height: 52 to 64px.
- Use muted headers.
- Keep actions right-aligned.
- Keep status near the item name or in a dedicated status column.
- Use horizontal scrolling only as a last resort.

Mobile table conversion:

- Each row becomes a list item/card.
- Show 3 to 5 primary fields.
- Hide secondary fields behind "Details".
- Actions move to a menu or bottom sheet.

### List Rows

Customer connector discovery should prefer rows over dense cards on desktop.

Row anatomy:

- Connector logo: 32px desktop, 40px mobile.
- Connector name: primary line.
- Category or short description: secondary line.
- Status chip.
- Permission summary.
- Primary action.

Mobile row:

- Logo and title left.
- Status top right.
- Category below title.
- Permission summary as chips.
- Primary action full width or trailing button depending on density.

### Chips And Badges

Use chips for short state, scope, risk, and permission labels.

Chip rules:

- Height: 24 to 28px desktop, 28 to 32px mobile.
- Radius: 999px is allowed for chips only.
- Font size: 12px.
- Optional dot: 6px.
- Do not use more than 4 visible chips in one row; collapse extras.

### Tooltips, Popovers, And Sheets

Desktop:

- Tooltips for icon-only actions and uncommon terms.
- Popovers for short contextual controls.
- Dialogs for high-risk confirmations.

Mobile:

- Replace tooltips with info rows, inline helper text, or bottom sheets.
- Bottom sheets should be dismissible with close icon and swipe where supported.
- Sheet header must include title and close action.
- Primary action should remain visible at sheet bottom for long content.

## Customer UI

The customer UI is the main product experience for non-admin users. It must feel simple,
compact, and low-pressure.

### Customer Information Architecture

Primary customer sections:

- Dashboard: minimal overview and next action.
- Connectors: all available connectors.
- Connected: active connections and reconnect/disconnect flows.
- Permissions: permission reviews, changes, and audit-friendly history.

Do not combine all data on the landing dashboard. The dashboard should be a calm entry point.

### Customer Dashboard

Desktop layout:

- Header: "Connector access" with one sentence of context.
- Small stat tiles: Available, Connected, Needs review.
- Primary action: Request connector or Browse connectors.
- Recent relevant activity only if there is something useful.
- One compact "Permission check" panel if an action is pending.

Mobile layout:

- Header with page title and one short description.
- 2-column stat grid or horizontal scroll stat cards.
- One primary action.
- "Needs review" appears as a prominent but calm task row.
- Available connectors preview shows 3 rows max.

Dashboard rules:

- No large hero.
- No big charts.
- No dense multi-column analytics.
- No long paragraph explanations.
- No admin risk language.

### Customer Connectors Page

Purpose: find and connect available MCP connectors.

Desktop:

- Top row: page title, search, filter, request connector.
- Connector list uses rows.
- Right-side permission check panel can show selected connector details.
- Category filters may appear as compact segmented controls.

Mobile:

- Search at top.
- Filters open in bottom sheet.
- Connector list is full-width.
- Tapping a connector opens a detail sheet/page.
- Connect action sits in the detail sheet bottom action area.

Connector row required fields:

- Connector logo or generic plug icon.
- Connector name.
- Category.
- Short description.
- Availability status.
- Permission summary.
- Connect/request action.

Connector row optional fields:

- Verified badge.
- Provider name.
- Popularity or "Used by org" signal.
- Required scopes count.

### Customer Connected Page

Purpose: manage active connector relationships.

Required content:

- Connected connector list.
- Last used or last authorized date.
- Permission summary.
- Health state: connected, attention needed, reconnect required.
- Actions: view details, reconnect, disconnect.

Desktop:

- Use rows with a details drawer or side panel.
- Show only important metadata in the row.

Mobile:

- Use stacked rows.
- "Reconnect" or "Review" can be inline when urgent.
- "Disconnect" should be inside a secondary actions sheet.

### Customer Permissions Page

Purpose: let users understand what connectors can do.

Page sections:

- Pending reviews.
- Recently changed permissions.
- Active permissions by connector.
- Revoked or expired permissions.

Permission copy must be human-readable:

- "Read available tools and resources."
- "Call approved tools on your behalf."
- "Refresh access when you are not actively using the app."
- "View connector metadata."

Avoid internal scope labels as primary copy. Internal scope names can appear in advanced details.

Mobile permission review:

- Step 1: connector identity and provider.
- Step 2: permission checklist.
- Step 3: data handling summary.
- Step 4: connect/approve action.

Each step should fit on one mobile screen where practical.

### Connector Detail

Connector detail should be the bridge between docs-level accuracy and customer simplicity.

Required sections:

- Header: logo, name, category, status.
- What this connector enables.
- Permissions requested.
- Data access summary.
- Provider trust signals.
- Recent organization usage if available.
- Actions: connect, request approval, disconnect, reconnect.

Mobile:

- Detail opens as a full page for multi-step flows or a bottom sheet for quick preview.
- The connect button remains sticky at the bottom.
- Permission details are accordion rows.

### Customer Empty States

Empty states should be useful and short.

Examples:

- No connected connectors: "No connectors are connected yet." Action: "Browse connectors".
- No pending reviews: "No permission reviews need attention."
- No search results: "No connectors match this search." Action: clear filters.

Avoid illustrations unless they are small and product-specific.

## Admin Console

The admin console is for governance, review, policy, and audit. It should feel discreet,
structured, and capable without visual drama.

### Admin Information Architecture

Primary admin sections:

- Overview: policy status, pending reviews, active connector posture.
- Organizations: org-level controls and marketplace policy.
- Connectors: registry, submissions, endpoint/tool metadata.
- Policies: allowlists, blocklists, templates, runtime rules.
- Audit: security and admin activity.
- Settings: roles, environment, notification preferences.

### Admin Overview

Desktop layout:

- Page title: "Governance overview".
- Policy status table.
- Small summary tiles for pending reviews and active connectors.
- Approval queue table.
- Audit timeline right panel.

Mobile layout:

- Summary tiles stack first.
- Approval queue becomes a review list.
- Policy status appears as expandable rows.
- Audit timeline is a separate tab or section below primary tasks.

Overview rules:

- No dense chart wall.
- No large metric hero.
- No red/green visual overload.
- Keep risk signals visible but quiet.

### Admin Approval Queue

Approval queue fields:

- Connector.
- Organization.
- Request type.
- Risk level.
- Requested by.
- Requested time.
- Action.

Risk level display:

- Low: green chip.
- Medium: amber chip.
- High: red chip.
- Unknown: neutral chip.

Desktop action:

- Primary row action: Review.
- Secondary menu: approve, reject, view evidence if safe.

Mobile action:

- Row tap opens review sheet/page.
- Approve/reject decisions require explicit confirmation.
- High-risk approvals require full-screen confirmation with reason.

### Admin Policies

Policies must be readable and auditable.

Policy page layout:

- Organization selector.
- Policy status summary.
- Template selector.
- Allowlist/blocklist sections.
- Change preview before save.
- Audit reason field for sensitive changes.

Mobile:

- Organization selector at top.
- Policy sections are accordions.
- Editing opens focused forms.
- Save action is sticky, but disabled until there are changes.

### Admin Audit

Audit UI should prioritize scanability and safe disclosure.

Audit row fields:

- Event type.
- Actor.
- Target connector/org.
- Timestamp.
- Outcome.
- Safe message.

Rules:

- Never expose raw tokens, secrets, URLs with credentials, or sensitive payloads.
- Long values must wrap or truncate with safe copy controls.
- Filters should be available but not dominate the screen.
- Mobile audit rows show event, actor, timestamp, and outcome first.

### Admin Forms

Form rules:

- Group fields by job.
- Use labels above controls.
- Put helper text below the field.
- Required fields use text or validation, not only color.
- Errors appear inline and in a page-level summary for long forms.
- Destructive actions require confirmation and audit reason when relevant.

## Docs And SDK UI

Docs should keep the accepted clean reference direction and should be implemented with:

- **Markdoc** for authored documentation content, guides, callouts, code examples, SDK pages,
  changelog entries, and reusable documentation components.
- **Scalar** for generated OpenAPI/API reference rendering from the existing OpenAPI artifact.

This replaces the earlier Docusaurus direction for future work. Existing Docusaurus content should
be migrated, not copied blindly. Keep the content that is still accurate, remove outdated generated
page noise, and rebuild the information architecture around the MCP Nexus product experience.

Reference decisions:

- Markdoc is a Markdown-based publishing format and framework with custom tags, validation, and
  renderers suitable for structured docs content.
- Scalar should render the OpenAPI reference from the generated API document and inherit MCP Nexus
  typography, color, dark mode, and layout tokens.

Official implementation references, checked on 2026-05-17:

- Markdoc with Next.js: <https://markdoc.dev/docs/nextjs>
- Scalar API Reference for Fastify: <https://scalar.com/products/api-references/integrations/fastify>

Phase 6 should use these references when implementing docs. The Markdoc guide is the baseline for
`@markdoc/next.js`, `@markdoc/markdoc`, page extensions, schema configuration, custom tags, custom
nodes, frontmatter, partials, and docs layouts. The Scalar Fastify guide is the baseline for adding
`@scalar/fastify-api-reference`, exposing a reference route, and wiring the reference to the
generated OpenAPI document such as `/openapi.json`.

### Docs Shell

Desktop:

- Top nav with Docs, API Reference, SDKs, Changelog.
- Left sidebar for hierarchy.
- Center reading column.
- Right API reference, code sample, or table of contents.
- Search should work across authored Markdoc content and API reference metadata.
- The docs landing page should be a real product documentation entry point, not a marketing hero.

Mobile:

- Top nav with menu and search.
- Sidebar opens as drawer.
- API examples collapse below content.
- Code blocks horizontally scroll.
- Table of contents appears as "On this page" accordion.

### API Reference

API reference panels should look integrated, not bolted on. Scalar should be themed so API
reference navigation, method rows, request/response panels, typography, and dark mode match the
rest of MCP Nexus.

Panel anatomy:

- Method and endpoint.
- Short description.
- Auth requirement.
- Parameters.
- Request example.
- Response preview.
- Try-it action where safe.

Rules:

- Use dark code panels sparingly.
- Keep request/response text readable.
- Never use credential-looking fake secrets.
- Mobile API examples collapse by default.
- Do not expose production hostnames, internal endpoint URLs, auth references, tokens, cookies,
  client secrets, or raw provider payloads in examples.
- Generated OpenAPI content should be checked for safe examples before publishing.

### SDK Pages

SDK pages should emphasize:

- Install command.
- Initialize client.
- Authenticate.
- List connectors.
- Start authorization.
- Verify permissions.
- Call MCP tools.
- Handle revoked or expired access.

Use language tabs only when the examples are ready. Do not show placeholder SDK languages.

### Docs Migration Requirements

The Markdoc plus Scalar migration should include:

- A content inventory of current Docusaurus pages.
- A route mapping from old Docusaurus paths to new docs paths.
- Redirects for any existing docs URLs that users or agents may have saved.
- Markdoc schemas for callouts, tabs, API links, SDK install blocks, security notes, and release
  evidence callouts.
- A Scalar API reference route backed by the generated OpenAPI JSON.
- Shared design tokens with the product app, including dark mode and hover states.
- Link checking and build validation in CI.
- A no-secrets scan over examples, OpenAPI descriptions, generated snippets, and static assets.

## Mobile Agent Flows

Because MCP Nexus will often be invoked from AI chat agents, mobile flows need special treatment.

### Entry From Chat

A user may arrive from:

- Claude or another MCP-capable client.
- A mobile app webview.
- A deep link from a chat message.
- A connector authorization redirect.

Entry screen rules:

- Show connector identity immediately.
- Show requesting client name when available.
- Show organization/account context.
- Show only the permissions needed for the decision.
- Provide one clear primary action.
- Provide a safe cancel/back action.

### Permission Review From Chat

Recommended mobile order:

1. Connector and client identity.
2. Permission checklist.
3. Data handling summary.
4. Account/organization selection if required.
5. Approve/connect action.
6. Success screen with return-to-agent action.

The success screen should be very small:

- "GitHub is connected."
- "You can return to your AI client."
- Button: "Back to agent" when a return URL exists.

### Webview Constraints

Design for:

- No browser chrome assumptions.
- Safe area insets.
- 320px width minimum.
- Slow mobile networks.
- Keyboard covering bottom controls.
- Back button ambiguity in embedded browsers.

Implementation requirements:

- Use sticky bottom action areas carefully.
- Avoid multi-column controls.
- Avoid hover-only details.
- Avoid hidden focus states.
- Keep primary actions reachable by thumb.
- Save state across redirects where possible.

## Accessibility

Minimum requirements:

- Text contrast meets WCAG AA.
- Focus rings are visible and consistent.
- Touch targets are at least 44px on mobile.
- Icon-only buttons have accessible labels.
- Form errors are announced and visible.
- Color is never the only status signal.
- Status chips include text.
- Tables have proper headers on desktop.
- Mobile list conversions preserve all important relationships.
- Modals and sheets trap focus and return focus on close.

## Interaction States

Every component must define:

- Default.
- Hover where desktop applies.
- Pressed.
- Focus.
- Loading.
- Disabled.
- Error.
- Empty.
- Success.

Loading states:

- Use skeleton rows for lists and tables.
- Keep page layout stable.
- Avoid spinner-only full screens except initial boot.

Error states:

- State what failed.
- State what the user can do.
- Hide sensitive internal details.
- Provide retry when possible.

Success states:

- Keep them brief.
- Confirm the resulting state.
- Offer the next useful action.

## Content Guidelines

Customer copy:

- Use "connector", "permission", "connected", "review", "account".
- Avoid "registry", "submission", "policy template", "runtime adapter", "scope string".
- Explain permissions as capabilities, not protocols.

Admin copy:

- Use accurate governance terms.
- Keep audit and security wording precise.
- Avoid overexplaining common admin actions.

Docs copy:

- Use direct task-based headings.
- Prefer examples over paragraphs.
- Keep SDK and API examples short.

Button labels:

- Connect.
- Review.
- Approve.
- Reject.
- Reconnect.
- Disconnect.
- View details.
- Request connector.
- Apply template.
- Save changes.
- Copy.

Avoid vague labels:

- Submit.
- Continue, unless it is a stepper.
- Manage, unless no better verb exists.
- Learn more as the only action.

## Responsive Layout Details

### Customer Dashboard

Desktop:

```text
Top nav
Page header + request action
3 stat tiles
Available connectors list | Permission check panel
```

Mobile:

```text
Top bar
Page title
Horizontal stat cards
Needs review task row
Available connector preview rows
Bottom nav
```

### Customer Connector Detail

Desktop:

```text
Connector list | Detail panel
```

Mobile:

```text
Connector list
Tap row
Full-page detail or bottom sheet
Sticky connect action
```

### Admin Overview

Desktop:

```text
Top bar
Left nav | Policy status + stats + approval queue | Audit timeline
```

Mobile:

```text
Top bar
Summary stack
Approval queue list
Policy status accordions
Audit link/section
Drawer nav
```

### Docs

Desktop:

```text
Top nav
Left docs nav | Content | API panel / TOC
```

Mobile:

```text
Top nav
Content
Collapsible API examples
On this page accordion
Drawer nav
```

## Implementation Notes

Use this order when applying the redesign:

1. Introduce shared tokens for color, typography, spacing, radius, shadow, and focus.
2. Normalize app shell: top bar, nav, page container, responsive behavior.
3. Redesign customer dashboard using the minimal landing model.
4. Redesign customer connector, connected, and permissions tabs.
5. Redesign admin shell and overview.
6. Convert admin tables to responsive list/card views on mobile.
7. Align docs shell and API reference with the same typography and token set.
8. Audit mobile webview flows opened from AI chat agents.
9. Run visual QA at 390px, 430px, 768px, 1024px, and 1440px widths.

Do not start by changing every page at once. The safest first slice is shared tokens plus the
customer dashboard and connector list, because that establishes the mobile-first pattern.

## Design QA Checklist

Before a redesigned screen is considered ready:

- The page works at 390px width without horizontal scrolling.
- Primary action is visible and thumb reachable on mobile.
- No text overlaps controls.
- No button label wraps awkwardly.
- No card contains another card.
- Stats do not dominate the landing dashboard.
- Customer pages avoid admin terminology.
- Admin pages keep risk and audit information visible but quiet.
- Every icon-only action has a label or tooltip.
- Hover states are not required to understand mobile UI.
- Code blocks scroll horizontally on mobile.
- Loading and error states are designed.
- Empty states are short and useful.
- Color is not the only status indicator.
- The visual palette still reads as mostly white, black, gray, and restrained teal/blue.

## Explicit Non-Goals

- Do not create a marketing landing page as the first product screen.
- Do not use decorative blobs, gradient orbs, or stock imagery.
- Do not use a one-note green, purple, dark slate, beige, or orange palette.
- Do not preserve the earlier green/lime design tokens for new UI work.
- Do not rely on Docusaurus-specific design assumptions for future docs.
- Do not expose raw internal scope strings as the primary customer permission language.
- Do not make mobile a reduced desktop table.
- Do not add dense admin dashboards unless the workflow genuinely requires the density.
