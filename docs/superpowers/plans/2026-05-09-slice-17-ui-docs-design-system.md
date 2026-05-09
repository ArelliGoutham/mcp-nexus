# Slice 17 UI And Docs Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved Pine Connect design system to the customer portal, create an admin UI visual foundation, and refresh the Docusaurus docs portal without changing backend behavior.

**Architecture:** Keep the current modular monolith and frontend app split. `apps/web` receives shared product UI tokens and component classes for customer/admin surfaces; `apps/docs` receives Docusaurus CSS overrides and improved MDX content. Backend APIs, auth, MCP OAuth, routing, vaulting, permissions, and audit behavior remain unchanged.

**Tech Stack:** Next.js 15, React 19, plain CSS design tokens, Docusaurus 3, Docusaurus OpenAPI docs, Vitest + Testing Library for web UI tests, TypeScript typecheck, ESLint.

---

## Source Of Truth

- Design guide: `docs/design/pine-connect-design-system.md`
- Required process: `docs/engineering/agent-development-process.md`
- Temporary approved visual reference: `/tmp/pine-connect-ui-visualization.html` when available locally

All agents must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance, audit/observability eligibility checks, code quality review, and verification-before-completion.

## Scope Boundaries

In scope:
- Customer portal visual refresh for connector catalog, connector details, connector action, and auth screens.
- Admin UI visual foundation as a static route backed by local presentation data only.
- Docusaurus visual refresh and docs landing page content using existing docs engine.
- Tests that assert semantic structure, safe auth behavior, and key visual class hooks.

Out of scope:
- Backend behavior changes.
- New admin mutation APIs.
- New auth, provider OAuth, permission, audit, or MCP routing behavior.
- Replacing Docusaurus.
- Adding a third-party UI kit.

## File Map

**Shared/product UI:**
- Modify: `apps/web/src/app/globals.css` — Pine Connect design tokens, customer/admin layout classes, cards, badges, buttons, responsive behavior.
- Modify: `apps/web/src/components/user-portal-shell.tsx` — customer shell topbar/sidebar structure.
- Modify: `apps/web/src/components/connector-catalog-view.tsx` — customer catalog hero, stats, connector cards.
- Modify: `apps/web/src/components/connector-detail-view.tsx` — detail hero, status cards, tool rows.
- Modify: `apps/web/src/components/connector-action-view.tsx` — permission/connect action layout with design-system classes.
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx` — auth screen styling only; preserve form/link field safety.
- Create: `apps/web/src/app/admin/page.tsx` — static admin visual foundation route.
- Create: `apps/web/src/components/admin-dashboard-view.tsx` — admin shell, registry stats, provider/MCP cards, tool policy preview.
- Create: `apps/web/src/components/__tests__/admin-dashboard-view.test.tsx` — admin foundation tests.

**Docs UI:**
- Modify: `apps/docs/src/css/custom.css` — Docusaurus token mapping, navbar/sidebar/toc/code/card/API row styling.
- Modify: `apps/docs/docs/intro.md` — developer portal homepage with cards, API preview, local command block.
- Modify: `apps/docs/docs/api-reference/overview.md` — richer API overview and endpoint rows.
- Modify: `apps/docs/docs/validation/overview.md` — validation overview cards and runbook links.
- Modify: `apps/docs/docusaurus.config.ts` — navbar label/actions updates only if needed by CSS/content.

**Tests/checks:**
- Modify: `apps/web/src/app/page.test.tsx`
- Modify: `apps/web/src/app/auth/pine-connect/page.test.tsx`
- Modify: existing component tests only where class/structure assertions need updates.

---

### Task 1: Add Web Design Tokens And Shell Foundation

**Files:**
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/components/user-portal-shell.tsx`
- Modify: `apps/web/src/app/page.test.tsx`

- [ ] **Step 1: Write failing shell test for design-system structure**

Update `apps/web/src/app/page.test.tsx` to assert the customer portal exposes the new semantic shell hooks while preserving existing connector behavior.

```tsx
it('renders the Pine Connect design-system customer shell', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            authenticated: true,
            user: { id: 'u1', email: 'user@example.com', displayName: 'User', roles: ['end_user'] },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            categories: [],
          }),
      }),
  );

  const { container } = render(createElement(HomePage));

  expect(screen.getByRole('banner')).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Customer sections' })).toBeTruthy();
  expect(container.querySelector('.pc-app-shell')).toBeTruthy();
  expect(container.querySelector('.pc-topbar')).toBeTruthy();
  expect(container.querySelector('.pc-sidebar-panel')).toBeTruthy();
});
```

- [ ] **Step 2: Run shell test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/web test -- page
```

Expected: fail because `.pc-app-shell`, `.pc-topbar`, `.pc-sidebar-panel`, and `Customer sections` nav do not exist yet.

- [ ] **Step 3: Implement design tokens and customer shell classes**

In `apps/web/src/app/globals.css`, replace the existing root and shell styles with Pine Connect tokens from `docs/design/pine-connect-design-system.md`. Keep existing class names as aliases where practical so incremental tasks do not break.

Add these foundations:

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
  --pc-font-sans: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --pc-font-mono: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
}
```

Add reusable classes:

```css
.pc-app-shell {
  min-height: 100vh;
  background: linear-gradient(180deg, var(--pc-bg), #ffffff 52%);
  color: var(--pc-ink);
}

.pc-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 64px;
  padding: 0 22px;
  border-bottom: 1px solid var(--pc-border);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(18px);
}

.pc-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--pc-ink-strong);
  font-weight: 900;
}

.pc-brand-mark {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 12px;
  background: var(--pc-brand);
  color: var(--pc-accent);
  font-weight: 900;
}

.pc-app-body {
  display: grid;
  grid-template-columns: minmax(220px, 250px) 1fr;
  min-height: calc(100vh - 64px);
}

.pc-sidebar {
  padding: 18px;
  border-right: 1px solid var(--pc-border);
  background: rgba(255, 255, 255, 0.72);
}

.pc-sidebar-panel {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-sm);
}

.pc-workspace {
  display: grid;
  align-content: start;
  gap: 22px;
  padding: 28px;
}
```

Update `apps/web/src/components/user-portal-shell.tsx` to render:

```tsx
<main className="pc-app-shell app-shell">
  <header className="pc-topbar" role="banner">
    <a className="pc-brand" href="/connectors">
      <span className="pc-brand-mark">PC</span>
      <span>Pine Connect</span>
    </a>
    <nav className="pc-topnav" aria-label="Customer sections">
      <a className="active" href="/connectors">Connectors</a>
      <a href="/connectors">Permissions</a>
      <a href="/connectors">Activity</a>
      <a href="/auth/pine-connect">Account</a>
    </nav>
  </header>
  <div className="pc-app-body">
    <aside className="pc-sidebar" aria-label="Customer workspace">
      <nav className="pc-sidebar-panel">
        <span className="pc-sidebar-title">Workspace</span>
        <a className="pc-sidebar-link active" href="/connectors">Connectors</a>
        <a className="pc-sidebar-link" href="/connectors">Connected</a>
        <a className="pc-sidebar-link" href="/connectors">Permissions</a>
        <a className="pc-sidebar-link" href="/auth/pine-connect">Account</a>
      </nav>
    </aside>
    <section className="pc-workspace workspace" aria-label="Connector workspace">
      {children}
    </section>
  </div>
</main>
```

- [ ] **Step 4: Run shell test and verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/web test -- page
```

Expected: pass.

- [ ] **Step 5: Commit Task 1**

```bash
git add apps/web/src/app/globals.css apps/web/src/components/user-portal-shell.tsx apps/web/src/app/page.test.tsx
git commit -m "style: apply Pine Connect web shell tokens"
```

---

### Task 2: Refresh Customer Connector Catalog And Detail Views

**Files:**
- Modify: `apps/web/src/components/connector-catalog-view.tsx`
- Modify: `apps/web/src/components/connector-detail-view.tsx`
- Modify: `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Modify: `apps/web/src/components/__tests__/connector-detail-view.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [ ] **Step 1: Write failing catalog/detail visual structure tests**

In `connector-catalog-view.test.tsx`, add assertions after authenticated catalog render:

```tsx
expect(screen.getByText('Connect approved MCP services to your AI client')).toBeTruthy();
expect(container.querySelector('.pc-hero-panel')).toBeTruthy();
expect(container.querySelector('.pc-stat-grid')).toBeTruthy();
expect(container.querySelector('.pc-connector-card')).toBeTruthy();
```

In `connector-detail-view.test.tsx`, add assertions after detail render:

```tsx
expect(container.querySelector('.pc-detail-hero')).toBeTruthy();
expect(container.querySelector('.pc-status-grid')).toBeTruthy();
expect(container.querySelector('.pc-tool-row')).toBeTruthy();
expect(screen.getByText('Visible tools')).toBeTruthy();
```

- [ ] **Step 2: Run component tests and verify RED**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-catalog-view connector-detail-view
```

Expected: fail because the new design classes and updated headings do not exist.

- [ ] **Step 3: Add catalog/detail CSS components**

In `apps/web/src/app/globals.css`, add:

```css
.pc-hero-panel,
.pc-detail-hero {
  display: grid;
  gap: 16px;
  padding: 28px;
  border: 1px solid var(--pc-border);
  border-radius: 22px;
  background: linear-gradient(135deg, #ffffff 0%, #f2f8f3 70%, var(--pc-accent-soft) 100%);
  box-shadow: var(--pc-shadow-md);
}

.pc-hero-panel h2,
.pc-detail-hero h2 {
  margin: 0;
  color: var(--pc-ink-strong);
  font-size: 36px;
  line-height: 1.1;
}

.pc-stat-grid,
.pc-status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  gap: 12px;
}

.pc-stat-card,
.pc-status-card,
.pc-connector-card,
.pc-tool-row {
  border: 1px solid var(--pc-border);
  border-radius: 16px;
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-sm);
}

.pc-stat-card,
.pc-status-card {
  display: grid;
  gap: 5px;
  padding: 14px;
}

.pc-connector-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 14px;
}

.pc-connector-card {
  display: grid;
  gap: 14px;
  padding: 18px;
}

.pc-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.pc-entity-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pc-entity-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: var(--pc-brand-soft);
  color: var(--pc-brand);
  font-weight: 900;
}

.pc-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  background: var(--pc-surface-muted);
  color: var(--pc-muted-strong);
  font-size: 11px;
  font-weight: 850;
}

.pc-badge-success { background: #e5f7eb; color: var(--pc-green); }
.pc-badge-warning { background: #fff2e8; color: var(--pc-orange); }
.pc-badge-accent { background: var(--pc-accent-soft); color: var(--pc-ink-strong); }

.pc-tool-list {
  display: grid;
  gap: 10px;
}

.pc-tool-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
}
```

- [ ] **Step 4: Update catalog markup**

In `connector-catalog-view.tsx`, replace the authenticated catalog header with a `pc-hero-panel` containing:

```tsx
<header className="pc-hero-panel workspace-header">
  <p className="eyebrow">User portal</p>
  <h2>Connect approved MCP services to your AI client</h2>
  <p>Browse registered provider MCPs, complete authentication, and control which tools Pine Connect can expose.</p>
  <div className="connector-actions">
    <a className="auth-primary-action" href="/connectors">Connect new service</a>
    <a className="auth-secondary-action" href="/connectors">Manage permissions</a>
  </div>
</header>
```

Add a stat grid before connector groups:

```tsx
<section className="pc-stat-grid" aria-label="Connector summary">
  <article className="pc-stat-card"><span>Categories</span><strong>{catalog.categories.length}</strong></article>
  <article className="pc-stat-card"><span>Providers</span><strong>{providerCount}</strong></article>
  <article className="pc-stat-card"><span>Connectors</span><strong>{connectorCount}</strong></article>
  <article className="pc-stat-card"><span>Audit status</span><strong>Enabled</strong></article>
</section>
```

Compute counts inside the component:

```tsx
const providerCount = catalog.categories.reduce((count, category) => count + category.providers.length, 0);
const connectorCount = catalog.categories.reduce(
  (count, category) => count + category.providers.reduce((providerTotal, provider) => providerTotal + provider.connectors.length, 0),
  0,
);
```

Render connector cards with `.pc-connector-card`, `.pc-card-top`, `.pc-entity-title`, `.pc-entity-icon`, and badges.

- [ ] **Step 5: Update detail markup**

In `connector-detail-view.tsx`, use `.pc-detail-hero`, `.pc-status-grid`, `.pc-status-card`, `.pc-tool-list`, `.pc-tool-row`, and update the tools heading to `Visible tools`.

- [ ] **Step 6: Run component tests and verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-catalog-view connector-detail-view
```

Expected: pass.

- [ ] **Step 7: Commit Task 2**

```bash
git add apps/web/src/app/globals.css apps/web/src/components/connector-catalog-view.tsx apps/web/src/components/connector-detail-view.tsx apps/web/src/components/__tests__/connector-catalog-view.test.tsx apps/web/src/components/__tests__/connector-detail-view.test.tsx
git commit -m "style: refresh customer connector views"
```

---

### Task 3: Refresh Auth And Connector Action Screens

**Files:**
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx`
- Modify: `apps/web/src/app/auth/pine-connect/page.test.tsx`
- Modify: `apps/web/src/components/connector-action-view.tsx`
- Modify: `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [ ] **Step 1: Update tests for auth/action design hooks while preserving security assertions**

In `page.test.tsx`, add to the first auth render test:

```tsx
expect(screen.getByText('Secure MCP authorization')).toBeTruthy();
expect(document.querySelector('.pc-auth-card')).toBeTruthy();
expect(document.querySelector('.pc-auth-summary')).toBeTruthy();
```

Do not remove existing assertions that raw OAuth/code/token values are not rendered.

In `connector-action-view.test.tsx`, add after permission action render:

```tsx
expect(container.querySelector('.pc-action-panel')).toBeTruthy();
expect(container.querySelector('.pc-permission-row')).toBeTruthy();
```

- [ ] **Step 2: Run tests and verify RED**

Run:

```bash
pnpm --filter @pine-connect/web test -- auth/pine-connect connector-action-view
```

Expected: fail on missing visual hooks.

- [ ] **Step 3: Add auth/action CSS**

In `apps/web/src/app/globals.css`, restyle auth with:

```css
.auth-shell {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 32px;
  background: radial-gradient(circle at top right, var(--pc-accent-soft), transparent 32%), var(--pc-bg);
}

.pc-auth-card {
  display: grid;
  gap: 24px;
  width: min(100%, 760px);
  padding: 34px;
  border: 1px solid var(--pc-border);
  border-radius: 24px;
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-lg);
}

.pc-auth-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.pc-action-panel {
  display: grid;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--pc-border);
  border-radius: 18px;
  background: var(--pc-surface);
  box-shadow: var(--pc-shadow-sm);
}

.pc-permission-row {
  display: grid;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--pc-border);
  border-radius: 16px;
  background: var(--pc-surface);
}
```

- [ ] **Step 4: Update auth page markup**

Wrap auth content in `.pc-auth-card`. Add eyebrow text `Secure MCP authorization`. Add `.pc-auth-summary` with client and scope summary. Preserve hidden inputs, links, and sanitization behavior exactly.

- [ ] **Step 5: Update connector action markup**

Wrap status and permission content in `.pc-action-panel`. Apply `.pc-permission-row` to permission tool articles. Keep button behavior unchanged.

- [ ] **Step 6: Run tests and verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/web test -- auth/pine-connect connector-action-view
```

Expected: pass.

- [ ] **Step 7: Commit Task 3**

```bash
git add apps/web/src/app/globals.css apps/web/src/app/auth/pine-connect/page.tsx apps/web/src/app/auth/pine-connect/page.test.tsx apps/web/src/components/connector-action-view.tsx apps/web/src/components/__tests__/connector-action-view.test.tsx
git commit -m "style: refresh auth and connector action screens"
```

---

### Task 4: Add Admin UI Visual Foundation

**Files:**
- Create: `apps/web/src/app/admin/page.tsx`
- Create: `apps/web/src/components/admin-dashboard-view.tsx`
- Create: `apps/web/src/components/__tests__/admin-dashboard-view.test.tsx`
- Modify: `apps/web/src/app/globals.css`

- [ ] **Step 1: Write failing admin dashboard test**

Create `apps/web/src/components/__tests__/admin-dashboard-view.test.tsx`:

```tsx
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminDashboardView } from '../admin-dashboard-view.js';

describe('AdminDashboardView', () => {
  afterEach(() => cleanup());

  it('renders the registry management visual foundation', () => {
    const { container } = render(<AdminDashboardView />);

    expect(screen.getByRole('heading', { name: 'Register providers, discover tools, and govern MCP access' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Admin sections' })).toBeTruthy();
    expect(screen.getByText('Provider: Swiggy')).toBeTruthy();
    expect(screen.getByText('Food MCP')).toBeTruthy();
    expect(screen.getByText('Instamart MCP')).toBeTruthy();
    expect(container.querySelector('.pc-admin-shell')).toBeTruthy();
    expect(container.querySelector('.pc-admin-card')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run admin test and verify RED**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-dashboard-view
```

Expected: fail because files do not exist.

- [ ] **Step 3: Implement static admin dashboard view**

Create `apps/web/src/components/admin-dashboard-view.tsx` with a static component. It must not call backend APIs yet.

Use this structure:

```tsx
const providerMcpServers = [
  { name: 'Food MCP', endpoint: 'POST /food', auth: 'OAuth', tools: 34, highRisk: 5, status: 'Active' },
  { name: 'Instamart MCP', endpoint: 'POST /in', auth: 'OAuth', tools: 21, highRisk: 7, status: 'Active' },
  { name: 'Dineout MCP', endpoint: 'POST /dineout', auth: 'OAuth', tools: 16, highRisk: 4, status: 'Draft' },
];

export function AdminDashboardView() {
  return (
    <main className="pc-app-shell pc-admin-shell">
      <header className="pc-topbar" role="banner">
        <a className="pc-brand" href="/admin"><span className="pc-brand-mark">PC</span><span>Pine Connect Admin</span></a>
        <nav className="pc-topnav" aria-label="Admin sections">
          <a className="active" href="/admin">Registry</a>
          <a href="/admin">Providers</a>
          <a href="/admin">MCP Servers</a>
          <a href="/admin">Tool Policy</a>
          <a href="/admin">Audit</a>
        </nav>
        <span className="pc-badge pc-badge-accent">Local</span>
      </header>
      <div className="pc-app-body">
        <aside className="pc-sidebar" aria-label="Admin workspace">
          <nav className="pc-sidebar-panel">
            <span className="pc-sidebar-title">Management</span>
            <a className="pc-sidebar-link active" href="/admin">Dashboard</a>
            <a className="pc-sidebar-link" href="/admin">Providers</a>
            <a className="pc-sidebar-link" href="/admin">MCP Servers</a>
            <a className="pc-sidebar-link" href="/admin">Discovered tools</a>
            <a className="pc-sidebar-link" href="/admin">Audit log</a>
          </nav>
        </aside>
        <section className="pc-workspace" aria-label="Admin registry workspace">
          <header className="pc-hero-panel">
            <p className="eyebrow">Registry management</p>
            <h2>Register providers, discover tools, and govern MCP access</h2>
            <p>Admins configure externally hosted MCP servers, inspect their tools, classify risk, and define default policy before users connect them.</p>
            <div className="connector-actions"><a className="auth-primary-action" href="/admin">Register MCP server</a><a className="auth-secondary-action" href="/admin">Run discovery</a></div>
          </header>
          <section className="pc-stat-grid" aria-label="Registry summary">
            <article className="pc-stat-card"><span>Providers</span><strong>4</strong></article>
            <article className="pc-stat-card"><span>MCP servers</span><strong>9</strong></article>
            <article className="pc-stat-card"><span>Discovered tools</span><strong>124</strong></article>
            <article className="pc-stat-card"><span>Policy exceptions</span><strong>11</strong></article>
          </section>
          <section className="section-head"><div><h3>Provider: Swiggy</h3><p>One company can register multiple MCP servers with shared or distinct auth.</p></div></section>
          <section className="pc-connector-grid">
            {providerMcpServers.map((server) => (
              <article className="pc-connector-card pc-admin-card" key={server.name}>
                <div className="pc-card-top"><div><h4>{server.name}</h4><small>{server.endpoint} - {server.auth}</small></div><span className="pc-badge pc-badge-success">{server.status}</span></div>
                <p>{server.tools} tools discovered with {server.highRisk} high-risk actions.</p>
                <div className="connector-actions"><a className="auth-secondary-action" href="/admin">Discover tools</a><a className="auth-secondary-action" href="/admin">Policy</a></div>
              </article>
            ))}
          </section>
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Create admin route**

Create `apps/web/src/app/admin/page.tsx`:

```tsx
import { AdminDashboardView } from '../../components/admin-dashboard-view.js';

export default function AdminPage() {
  return <AdminDashboardView />;
}
```

- [ ] **Step 5: Add admin-specific CSS only if needed**

In `globals.css`, add minimal admin aliases:

```css
.pc-admin-shell .pc-topbar {
  background: rgba(255, 255, 255, 0.9);
}

.pc-admin-card h4,
.pc-admin-card p {
  margin: 0;
}
```

- [ ] **Step 6: Run admin test and verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/web test -- admin-dashboard-view
```

Expected: pass.

- [ ] **Step 7: Commit Task 4**

```bash
git add apps/web/src/app/admin/page.tsx apps/web/src/components/admin-dashboard-view.tsx apps/web/src/components/__tests__/admin-dashboard-view.test.tsx apps/web/src/app/globals.css
git commit -m "feat: add admin console visual foundation"
```

---

### Task 5: Refresh Docusaurus Theme Shell And Landing Pages

**Files:**
- Modify: `apps/docs/src/css/custom.css`
- Modify: `apps/docs/docs/intro.md`
- Modify: `apps/docs/docs/api-reference/overview.md`
- Modify: `apps/docs/docs/validation/overview.md`
- Modify: `apps/docs/docusaurus.config.ts`

- [ ] **Step 1: Add Docusaurus design tokens and shell CSS**

Update `apps/docs/src/css/custom.css` with the full token set from `docs/design/pine-connect-design-system.md`, then map Docusaurus variables:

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
  --pc-code-bg: #092323;
  --pc-code-bg-soft: #0d2a2a;
  --pc-code-border: #193d3d;
  --pc-code-text: #d8fff0;
  --pc-code-muted: #88aaa4;
  --pc-shadow-sm: 0 2px 10px rgba(0, 52, 52, 0.04);
  --pc-shadow-md: 0 10px 40px rgba(0, 52, 52, 0.05);
  --ifm-color-primary: var(--pc-brand);
  --ifm-color-primary-dark: #002b2b;
  --ifm-color-primary-darker: #002525;
  --ifm-color-primary-light: #004747;
  --ifm-background-color: var(--pc-bg);
  --ifm-font-family-base: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --ifm-font-family-monospace: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  --ifm-navbar-height: 64px;
  --ifm-global-radius: 12px;
  --ifm-code-border-radius: 10px;
}
```

Add CSS for `.navbar`, `.theme-doc-sidebar-container`, `.menu__link`, `.table-of-contents`, `.theme-doc-markdown`, `.pc-doc-hero`, `.pc-doc-grid`, `.pc-doc-card`, `.pc-api-row`, `.pc-method`, and `.pc-code-preview`.

- [ ] **Step 2: Refresh docs homepage content**

Replace `apps/docs/docs/intro.md` content with MDX-compatible HTML/Markdown:

```mdx
---
title: Pine Connect
slug: /
---

<section className="pc-doc-hero">
  <p className="pc-eyebrow">Secure MCP gateway</p>
  <h1>Build, secure, and validate Pine Connect integrations</h1>
  <p>Pine Connect is a secure MCP registry and gateway. Users connect Pine Connect once from an AI client, then Pine Connect exposes approved tools from registered external MCP servers through policy, permission, audit, masking, and routing controls.</p>
  <div className="pc-doc-actions">
    <a className="pc-doc-primary" href="/developer-guide/local-setup">Start local</a>
    <a className="pc-doc-secondary" href="/api-reference/overview">OpenAPI reference</a>
    <a className="pc-doc-secondary" href="/validation/overview">Validation runbooks</a>
  </div>
</section>

<section className="pc-doc-grid">
  <a className="pc-doc-card" href="/architecture/overview"><strong>Architecture</strong><span>Understand the modular monolith, registry, gateway, auth, vault, permissions, audit, and routing boundaries.</span></a>
  <a className="pc-doc-card" href="/developer-guide/local-setup"><strong>Local setup</strong><span>Run API, web, docs, Keycloak, Postgres, Redis, and local MCP fixtures.</span></a>
  <a className="pc-doc-card" href="/api-reference/overview"><strong>API reference</strong><span>Browse generated OpenAPI pages and MCP endpoint notes.</span></a>
  <a className="pc-doc-card" href="/validation/demo-readiness"><strong>Demo readiness</strong><span>Validate Claude, Keycloak, provider MCP routing, and evidence capture.</span></a>
</section>

<section className="pc-code-preview">
  <div className="pc-code-header"><span>Claude / mcp-remote</span><span>local</span></div>

```bash
npx -y mcp-remote http://localhost:4000/mcp \
  --allow-http \
  --transport http-first
```
</section>
```

- [ ] **Step 3: Refresh API overview and validation overview**

Use `.pc-api-row` and `.pc-doc-card` classes in `api-reference/overview.md` and `validation/overview.md`. Include endpoint rows for:

```mdx
<div className="pc-api-row"><span className="pc-method pc-method-post">POST</span><code>/oauth/register</code><span>Dynamic MCP client registration</span></div>
<div className="pc-api-row"><span className="pc-method pc-method-get">GET</span><code>/.well-known/oauth-protected-resource</code><span>MCP protected resource metadata</span></div>
<div className="pc-api-row"><span className="pc-method pc-method-post">POST</span><code>/mcp</code><span>Streamable HTTP JSON-RPC transport</span></div>
```

- [ ] **Step 4: Update navbar labels if needed**

In `docusaurus.config.ts`, keep the route structure but use labels matching the design system:

```ts
items: [
  { type: 'docSidebar', sidebarId: 'mainSidebar', position: 'left', label: 'Docs' },
  { to: '/api-reference/overview', label: 'API Reference', position: 'left' },
  { to: '/validation/overview', label: 'Validation', position: 'left' },
  { to: '/operations/overview', label: 'Operations', position: 'left' },
]
```

- [ ] **Step 5: Build docs and verify GREEN**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected: Docusaurus build succeeds with no broken links.

- [ ] **Step 6: Commit Task 5**

```bash
git add apps/docs/src/css/custom.css apps/docs/docs/intro.md apps/docs/docs/api-reference/overview.md apps/docs/docs/validation/overview.md apps/docs/docusaurus.config.ts
git commit -m "style: refresh Docusaurus developer portal"
```

---

### Task 6: End-To-End Visual Verification

**Files:**
- No production code changes expected.
- May update docs if verification reveals mismatched instructions.

- [ ] **Step 1: Run full focused web verification**

Run:

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected: all pass.

- [ ] **Step 2: Run docs verification**

Run:

```bash
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/docs build
```

Expected: all pass.

- [ ] **Step 3: Start local visual servers**

Run in separate terminals or sessions:

```bash
pnpm --filter @pine-connect/web dev
pnpm --filter @pine-connect/docs dev
```

Expected:
- Web: `http://localhost:3000`
- Docs: `http://localhost:3002`

- [ ] **Step 4: Manual/browser visual checks**

Open and inspect:

```text
http://localhost:3000/auth/pine-connect
http://localhost:3000/connectors
http://localhost:3000/admin
http://localhost:3002/
http://localhost:3002/api-reference/overview
http://localhost:3002/validation/overview
```

Verify:
- No overlapping text at desktop width.
- Mobile layout collapses to one column below 920px.
- Customer and admin shells use the same tokens.
- Docs homepage, API overview, and validation overview use the same design language.
- Auth page still does not render raw OAuth code/token/state values.

- [ ] **Step 5: Audit and observability compliance review**

Report:

```text
Audit eligibility: not applicable because this slice changes visual frontend/docs presentation only and does not add or change auth, provider, permission, audit, token, or tool-call decisions.
Audit compliance: not applicable.
Observability eligibility: not applicable because this slice does not change request handling, provider routing, external calls, token refresh, queues, cache, rate limits, or error handling behavior.
Observability compliance: not applicable.
```

- [ ] **Step 6: Code quality and spec compliance review**

Check:
- `docs/design/pine-connect-design-system.md` tokens are applied consistently.
- No backend behavior changed.
- No new secrets or raw tokens in UI text or docs examples.
- No giant component was created beyond the static admin foundation.
- The admin foundation is clearly visual/static and not mistaken for live registry management.

- [ ] **Step 7: Final commit if verification-only docs changed**

If any final docs tweaks were required:

```bash
git add <changed-files>
git commit -m "docs: align UI refresh verification notes"
```

If no changes were needed, do not create an empty commit.

---

## Final Completion Report Requirements

The implementing agent must report:

- Commits created.
- Files changed by area: web customer UI, web admin UI, docs.
- Verification commands and exact pass/fail results.
- Manual visual URLs checked.
- Audit eligibility/compliance result.
- Observability eligibility/compliance result.
- Residual risk, especially any pages that are static visual foundation only.
