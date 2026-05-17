# Pine Connect Design System

> Superseded direction: use
> [MCP Nexus Interface Design System](./mcp-nexus-interface-design-system.md) for new customer UI,
> admin UI, docs UI, and SDK/API reference work. This file records the earlier Pine Connect
> green/Docusaurus direction and should not guide new visual design unless explicitly revived.
> Phase 6 tracks the replacement direction in
> `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`: MCP Nexus
> product UI, Markdoc-authored docs, and Scalar API reference.

This guide records the original visual direction for Pine Connect docs and product UI. It is kept
for historical context only. Do not use it as the source of truth when styling new `apps/docs`,
`apps/web`, or shared UI component work.

## Design Intent

Pine Connect should feel like a secure infrastructure product for developers:

- Quiet, focused, and technical.
- High-trust rather than marketing-heavy.
- Dense enough for repeated docs usage.
- Friendly enough for onboarding and demos.
- Consistent across documentation, generated API reference, and app workflows.

The visual language is based on a deep green brand core, lime accent, soft off-white surfaces, restrained borders, compact rounded elements, and clear code/API presentation.

## Brand Tokens

### Color Palette

Use these semantic tokens instead of raw colors wherever possible.

```css
:root {
  --pc-bg: #f7faf8;
  --pc-surface: #ffffff;
  --pc-surface-soft: #f1f6f2;
  --pc-surface-muted: #eef5ef;

  --pc-ink: #0a2f2f;
  --pc-ink-strong: #003434;
  --pc-muted: #5f6f6b;
  --pc-muted-strong: #33504d;

  --pc-border: #dfe8e2;
  --pc-border-strong: #c8d8cf;

  --pc-brand: #003434;
  --pc-brand-hover: #004d4d;
  --pc-brand-soft: #e6efef;

  --pc-accent: #d0f255;
  --pc-accent-hover: #c2e84a;
  --pc-accent-soft: #eef8ba;

  --pc-blue: #2367ff;
  --pc-green: #118040;
  --pc-orange: #f97316;
  --pc-red: #dc2626;

  --pc-code-bg: #092323;
  --pc-code-bg-soft: #0d2a2a;
  --pc-code-border: #193d3d;
  --pc-code-text: #d8fff0;
  --pc-code-muted: #88aaa4;

  --pc-shadow-sm: 0 2px 10px rgba(0, 52, 52, 0.04);
  --pc-shadow-md: 0 10px 40px rgba(0, 52, 52, 0.05);
  --pc-shadow-lg: 0 18px 55px rgba(0, 52, 52, 0.10);
}
```

### Dark Mode

Dark mode should use the same brand logic, not invert into a generic gray theme.

```css
[data-theme='dark'] {
  --pc-bg: #0a1c1c;
  --pc-surface: #0f2828;
  --pc-surface-soft: #14302a;
  --pc-surface-muted: #102525;

  --pc-ink: #e6efef;
  --pc-ink-strong: #f3fff8;
  --pc-muted: #94a8a3;
  --pc-muted-strong: #c4d4cf;

  --pc-border: #1a3838;
  --pc-border-strong: #285252;

  --pc-brand: #d0f255;
  --pc-brand-hover: #dcf57a;
  --pc-brand-soft: #14302a;

  --pc-accent: #d0f255;
  --pc-accent-hover: #dcf57a;
  --pc-accent-soft: #203818;

  --pc-code-bg: #071a1a;
  --pc-code-bg-soft: #0d2525;
  --pc-code-border: #1a3838;
  --pc-code-text: #d8fff0;
  --pc-code-muted: #8fb5ad;
}
```

## Typography

Use a modern sans-serif for UI and docs text, and a readable monospace for code.

Recommended stack:

```css
--pc-font-sans: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
--pc-font-mono: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
```

Type rules:

- Page hero headings: 42-74px, tight line-height, strong weight.
- Docs page headings: 28-36px, tight but readable.
- Section headings: 18-22px.
- Body text: 15-16px with 1.65-1.75 line-height.
- Sidebar/nav labels: 12-14px, semibold or bold.
- Code/API text: 12-14px monospace.

Avoid negative letter spacing except on large headings. Use normal letter spacing for small text and buttons.

## Layout Principles

### Documentation Shell

The docs UI should keep the Docusaurus mental model:

- Top navbar for primary product/docs sections.
- Secondary horizontal nav for major docs topics.
- Left sidebar for docs hierarchy.
- Main content panel for reading.
- Right table of contents for long pages.

The redesign should make that shell feel more like a developer portal:

- Sticky translucent topbar with border and subtle blur.
- Rounded sidebar panel with active item treatment.
- Main content panel with stronger page header.
- Cards and API summaries on high-level pages.
- Compact table of contents with active section marker.

### Page Widths

```css
--pc-container-max: 1440px;
--pc-doc-sidebar-width: 290px;
--pc-doc-toc-width: 250px;
--pc-doc-gap: 24px;
```

Use a three-column docs layout on desktop:

```text
290px sidebar | flexible content | 250px toc
```

Collapse to a single column below roughly 1160px. Hide or move the right table of contents on smaller screens.

## Core Components

### Buttons

Buttons use rounded pill shapes and compact height.

Primary:

- Background: `--pc-accent`
- Text: `--pc-ink-strong`
- Border: transparent
- Height: 38-46px
- Radius: 999px
- Font: 13-14px, bold

Secondary:

- Background: `--pc-surface`
- Text: `--pc-ink-strong`
- Border: `--pc-border`
- Shadow: `--pc-shadow-sm`

Use icon plus label when the action benefits from quick recognition. Keep docs CTAs short: "Start local", "OpenAPI", "Copy command", "Read guide".

### Cards

Cards are used for landing page links, docs section summaries, API previews, and validation guides.

```css
.pc-card {
  border: 1px solid var(--pc-border);
  border-radius: 16px;
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-sm);
}

.pc-card:hover {
  border-color: var(--pc-border-strong);
  box-shadow: var(--pc-shadow-md);
  transform: translateY(-2px);
}
```

Use cards for repeated items and navigational groups. Avoid nesting cards inside cards.

### Navbar

Navbar structure:

- Left: Pine Connect mark and "Developer Docs" label.
- Center: Docs, API Reference, Validation, Operations, Changelog.
- Right: search control, OpenAPI shortcut, primary local setup action.

Visual rules:

- Height: 64px desktop.
- Background: translucent off-white with backdrop blur.
- Border bottom: subtle green-tinted border.
- Active item: soft brand background with brand text.
- Mobile: hide center nav and nonessential actions.

### Secondary Nav

Use the secondary nav for major docs topics:

- Get Started
- Gateway Architecture
- OAuth & MCP
- Provider Connections
- Permissions
- Audit & Masking
- Demo Readiness

Active item uses a 2px bottom border and brand text.

### Sidebar

Sidebar should feel like a structured docs control, not a default tree.

Rules:

- Panel background: translucent `--pc-surface`
- Radius: 18px
- Section labels: uppercase 11px with muted text
- Links: 13px, semibold, 10-12px vertical padding
- Active link: brand background, white text in light mode
- Badges: small pill for "new", "beta", or generated content

### Table Of Contents

TOC should be compact and quiet.

- Panel radius: 18px
- Heading: uppercase 12px
- Links: 13px muted
- Active link: left border plus brand text

### Code Blocks

Code blocks should use the Pine Connect dark code surface across docs and app UI.

```css
.pc-code {
  overflow: hidden;
  border: 1px solid var(--pc-code-border);
  border-radius: 16px;
  background: var(--pc-code-bg);
  color: var(--pc-code-text);
}

.pc-code-header {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  background: var(--pc-code-bg-soft);
  color: var(--pc-code-muted);
  padding: 10px 14px;
  font-size: 12px;
  font-weight: 700;
}
```

Use this treatment for shell commands, JSON examples, MCP config snippets, and API examples.

### API Endpoint Rows

Generated and hand-authored API pages should use consistent endpoint rows.

```text
METHOD | /path/:param | short purpose
```

Method colors:

- GET: green
- POST: blue
- PUT/PATCH: orange
- DELETE: red

Rows should have:

- White/surface background.
- 1px border.
- 14px radius.
- Monospace path.
- Compact metadata on the right.

### Callouts

Callouts should be semantic and restrained:

- Info: blue border/background.
- Success: green border/background.
- Warning: orange border/background.
- Danger: red border/background.

Each callout should support an optional strong lead phrase followed by normal text.

## Docusaurus Mapping

Apply the design through Docusaurus CSS variables first.

```css
:root {
  --ifm-color-primary: var(--pc-brand);
  --ifm-background-color: var(--pc-bg);
  --ifm-font-family-base: var(--pc-font-sans);
  --ifm-font-family-monospace: var(--pc-font-mono);
  --ifm-navbar-height: 64px;
  --ifm-global-radius: 12px;
  --ifm-code-border-radius: 10px;
}
```

Then style Docusaurus classes:

- `.navbar`
- `.navbar__brand`
- `.navbar__item`
- `.theme-doc-sidebar-container`
- `.menu`
- `.menu__link`
- `.table-of-contents`
- `.theme-doc-markdown`
- `.theme-code-block`
- `.pagination-nav`
- `.breadcrumbs`
- `.alert`
- `.tabs`

Use swizzling only when CSS cannot reach the needed structure.

## App UI Mapping

For `apps/web` and any shared product UI, map the same tokens into the app theme.

Recommended component equivalents:

- Product header: same topbar treatment as docs.
- Settings panels: same `pc-card` surface.
- Connector cards: card pattern with icon block and status badge.
- Permission controls: compact rows with method/status pill styling.
- Audit views: table rows with muted metadata and strong semantic badges.
- Auth screens: centered panel using `--pc-surface`, `--pc-shadow-lg`, and primary accent CTA.

The docs and app should share the same colors, button radii, shadow scale, and code/API presentation. The app can be denser, but it should not introduce a separate visual language.

## Landing Page Pattern

Use this structure for high-level docs pages:

1. Eyebrow badge: product area or audience.
2. Large page heading.
3. Short explanation.
4. Primary and secondary actions.
5. Four compact stat or concept tiles.
6. Card grid for next steps.
7. Code/API preview block.

This works for:

- Docs homepage.
- API reference overview.
- Validation overview.
- Operations overview.

## Accessibility

Minimum requirements:

- Text contrast must meet WCAG AA.
- Focus states must be visible on links, buttons, sidebar items, tabs, and search.
- Active navigation must not rely only on color. Use border, background, or position marker.
- Touch targets should be at least 38px high for primary controls.
- Code blocks must scroll horizontally on mobile.
- Mobile nav must not hide essential docs navigation entirely.

## Implementation Order

When applying this design:

1. Add global tokens and Docusaurus variable mapping.
2. Restyle navbar, secondary nav, footer, body background, and typography.
3. Restyle docs sidebar and table of contents.
4. Restyle markdown content, cards, callouts, code blocks, tabs, and pagination.
5. Restyle generated OpenAPI pages and endpoint surfaces.
6. Add a custom docs landing page using MDX/React components.
7. Mirror the same tokens in app UI.

## Non-Goals

- Do not migrate Docusaurus to Next.js for this design.
- Do not clone another brand's docs exactly.
- Do not make the docs feel like a marketing landing page.
- Do not add decorative gradients or background shapes that reduce readability.
- Do not introduce a second unrelated UI kit for the app.

## Reference Preview

The accepted visual direction from the mockup includes:

- Translucent sticky topbar.
- Horizontal topic nav below the main navbar.
- Large docs landing hero.
- Dark Pine Connect code terminal.
- Rounded docs sidebar and TOC panels.
- White content panel with gradient-tinted page header.
- Card grid for next steps.
- Compact API endpoint rows.
- Lime accent primary actions.

Use this guide to reproduce that scheme consistently across both docs and product UI.
