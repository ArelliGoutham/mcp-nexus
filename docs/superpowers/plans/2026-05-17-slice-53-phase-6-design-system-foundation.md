# Slice 53 Phase 6 Design System Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Every task must end with spec compliance, code/content quality, security/masking, audit eligibility, observability eligibility, and focused verification before the next task starts.

**Goal:** Build the MCP Nexus design-system foundation that later Phase 6 customer, admin, auth, docs, and API-reference slices can reuse without replacing full screens yet.

**Architecture:** Add a route-neutral token layer, primitive component layer, contract test, and visual QA checklist. The work is frontend-only and docs-only: no backend contracts, RBAC, audit, masking, runtime policy, marketplace policy, or high-risk confirmation behavior changes.

**Tech Stack:** Next.js/React, TypeScript, CSS modules imported through `globals.css`, Node `node:test` smoke contracts, Vitest React component tests, existing `pnpm` workspace scripts.

---

## Reference Documents

- `docs/engineering/agent-development-process.md`
- `docs/design/mcp-nexus-interface-design-system.md`
- `docs/design/mcp-nexus-design-prototype.html`
- `docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md`
- `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- `apps/web/src/app/globals.css`
- `apps/web/src/components/user-portal-shell.tsx`
- `apps/web/src/components/admin/admin-shell.tsx`

## File Map

- Create `apps/web/src/styles/mcp-nexus-tokens.css`: semantic `--mn-*` token definitions, dark mode overrides, focus/motion/radius/spacing tokens, compatibility aliases.
- Create `apps/web/src/styles/mcp-nexus-primitives.css`: reusable primitive classes that consume only `--mn-*` tokens.
- Modify `apps/web/src/app/globals.css`: import the new token and primitive CSS files before existing legacy styles.
- Create `apps/web/src/components/mcp-nexus/primitives.tsx`: route-neutral React primitive components.
- Create `apps/web/src/components/mcp-nexus/index.ts`: public exports for the primitive layer.
- Create `apps/web/src/components/mcp-nexus/primitives.test.tsx`: Vitest/Testing Library contract tests for accessibility and class/API behavior.
- Create `scripts/smoke/phase-6-design-system-contract.test.mjs`: Node smoke contract tests for files, tokens, forbidden design drift, and docs checklist.
- Modify `package.json`: add `smoke:phase6:design-system`.
- Create `docs/design/phase-6-visual-qa-checklist.md`: practical QA checklist for later Phase 6 slices.
- Modify `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`: mark Slice 53 active/planned and link this plan/spec.
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`: record Phase 6 Slice 53 planning.

## Task 1: Contract Test And Package Script

**Files:**

- Create: `scripts/smoke/phase-6-design-system-contract.test.mjs`
- Modify: `package.json`

- [x] **Step 1: Write the failing smoke contract test**

Create `scripts/smoke/phase-6-design-system-contract.test.mjs`:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const requiredTokenNames = [
  '--mn-bg',
  '--mn-surface',
  '--mn-text',
  '--mn-text-muted',
  '--mn-border',
  '--mn-accent',
  '--mn-focus',
  '--mn-shadow-sm',
  '--mn-font-sans',
  '--mn-space-4',
  '--mn-radius-md',
  '--mn-motion-fast',
  '--mn-z-drawer',
];

const requiredPrimitiveExports = [
  'MnButton',
  'MnIconButton',
  'MnAvatar',
  'MnChip',
  'MnTabs',
  'MnPanel',
  'MnField',
  'MnTable',
  'MnToast',
  'MnDrawer',
  'MnMobileBottomNav',
];

async function read(path) {
  return fs.readFile(new URL(`../${path}`, import.meta.url), 'utf8');
}

test('MCP Nexus token CSS defines required semantic tokens and dark mode', async () => {
  const css = await read('apps/web/src/styles/mcp-nexus-tokens.css');

  for (const tokenName of requiredTokenNames) {
    assert.match(css, new RegExp(`${tokenName}\\s*:`, 'u'));
  }

  assert.match(css, /\\[data-theme=['"]dark['"]\\]/u);
  assert.doesNotMatch(css, /#d0f255|#c2e84a|--pc-accent/u);
});

test('MCP Nexus primitive CSS uses only the new token namespace for new classes', async () => {
  const css = await read('apps/web/src/styles/mcp-nexus-primitives.css');

  assert.match(css, /\\.mn-button/u);
  assert.match(css, /\\.mn-chip/u);
  assert.match(css, /\\.mn-mobile-bottom-nav/u);
  assert.match(css, /var\\(--mn-/u);
  assert.doesNotMatch(css, /var\\(--pc-/u);
});

test('MCP Nexus primitive exports are present', async () => {
  const source = await read('apps/web/src/components/mcp-nexus/primitives.tsx');
  const index = await read('apps/web/src/components/mcp-nexus/index.ts');

  for (const exportName of requiredPrimitiveExports) {
    assert.match(source, new RegExp(`export function ${exportName}\\b`, 'u'));
  }

  assert.match(index, /export \\* from '\\.\\/primitives\\.js';/u);
});

test('globals imports token and primitive CSS before legacy styles can consume them', async () => {
  const globals = await read('apps/web/src/app/globals.css');

  assert.match(globals, /@import '\\.\\.\\/styles\\/mcp-nexus-tokens\\.css';/u);
  assert.match(globals, /@import '\\.\\.\\/styles\\/mcp-nexus-primitives\\.css';/u);
});

test('Phase 6 visual QA checklist covers required states', async () => {
  const checklist = await read('docs/design/phase-6-visual-qa-checklist.md');

  assert.match(checklist, /mcp-nexus-design-prototype\\.html/u);
  assert.match(checklist, /320/u);
  assert.match(checklist, /430/u);
  assert.match(checklist, /1200/u);
  assert.match(checklist, /Light theme/u);
  assert.match(checklist, /Dark theme/u);
  assert.match(checklist, /Focus visibility/u);
  assert.match(checklist, /No-secrets/u);
});

test('package.json exposes the Phase 6 design system smoke script', async () => {
  const packageJson = JSON.parse(await read('package.json'));

  assert.equal(
    packageJson.scripts['smoke:phase6:design-system'],
    'node scripts/smoke/phase-6-design-system-contract.test.mjs',
  );
});
```

- [x] **Step 2: Run the smoke test and confirm it fails because files/script are missing**

Run:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
```

Expected: fail with `ENOENT` for `apps/web/src/styles/mcp-nexus-tokens.css` or package script assertion failure.

- [x] **Step 3: Add the package script**

In root `package.json`, add this script next to the other smoke scripts:

```json
"smoke:phase6:design-system": "node scripts/smoke/phase-6-design-system-contract.test.mjs"
```

- [x] **Step 4: Task 1 review gate**

Record in this plan:

```text
Spec compliance: pending until implementation tasks create the files under test.
Code quality: pass/fail
Audit eligibility: not applicable because this is a static design-system contract test.
Observability eligibility: not applicable because this does not affect runtime behavior.
Security/masking: pass/fail
Focused verification: node --test scripts/smoke/phase-6-design-system-contract.test.mjs fails for expected missing files.
```

Task 1 review result:

```text
Spec compliance: pass. Contract covered required files, token namespace, primitive exports, imports,
package script, and visual QA checklist.
Code quality: pass. Node smoke uses only built-in test/assert/fs APIs and stable repo-root pathing.
Audit eligibility: not applicable because this is a static design-system contract test.
Observability eligibility: not applicable because this does not affect runtime behavior.
Security/masking: pass. Contract requires no-secrets visual QA coverage and no old accent leakage in
new token files.
Focused verification: node --test scripts/smoke/phase-6-design-system-contract.test.mjs failed first
for expected missing files and script, then passed after implementation.
```

## Task 2: MCP Nexus Token Layer

**Files:**

- Create: `apps/web/src/styles/mcp-nexus-tokens.css`
- Modify: `apps/web/src/app/globals.css`

- [x] **Step 1: Create token CSS**

Create `apps/web/src/styles/mcp-nexus-tokens.css`:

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
  --mn-text-inverse: #ffffff;

  --mn-border: #d0d7de;
  --mn-border-subtle: #e5e7eb;
  --mn-border-strong: #b8c2cc;

  --mn-accent: #007c89;
  --mn-accent-hover: #006b75;
  --mn-accent-pressed: #005862;
  --mn-accent-soft: #e6f7f9;
  --mn-accent-border: #a8e0e5;
  --mn-accent-contrast: #ffffff;

  --mn-info: #2563eb;
  --mn-info-soft: #eff6ff;
  --mn-success: #16a34a;
  --mn-success-soft: #ecfdf3;
  --mn-warning: #d97706;
  --mn-warning-soft: #fffbeb;
  --mn-danger: #dc2626;
  --mn-danger-soft: #fef2f2;

  --mn-code-bg: #101828;
  --mn-code-surface: #182230;
  --mn-code-border: #344054;
  --mn-code-text: #f9fafb;
  --mn-code-muted: #98a2b3;

  --mn-focus: #0ea5e9;
  --mn-shadow-xs: 0 1px 2px rgba(16, 24, 40, 0.05);
  --mn-shadow-sm: 0 2px 8px rgba(16, 24, 40, 0.06);
  --mn-shadow-md: 0 12px 28px rgba(16, 24, 40, 0.08);

  --mn-font-sans:
    Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --mn-font-mono: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;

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

  --mn-motion-fast: 120ms ease;
  --mn-motion-base: 180ms ease;

  --mn-z-dropdown: 20;
  --mn-z-sticky: 30;
  --mn-z-drawer: 40;
  --mn-z-dialog: 50;
  --mn-z-toast: 60;

  color-scheme: light;
}

[data-theme='dark'] {
  --mn-bg: #0b1220;
  --mn-surface: #111827;
  --mn-surface-raised: #172033;
  --mn-surface-subtle: #1f2937;
  --mn-surface-tint: #102b32;

  --mn-text: #f9fafb;
  --mn-text-strong: #ffffff;
  --mn-text-muted: #cbd5e1;
  --mn-text-soft: #94a3b8;
  --mn-text-disabled: #64748b;
  --mn-text-inverse: #0b1220;

  --mn-border: #334155;
  --mn-border-subtle: #243244;
  --mn-border-strong: #475569;

  --mn-accent: #38bdf8;
  --mn-accent-hover: #7dd3fc;
  --mn-accent-pressed: #0ea5e9;
  --mn-accent-soft: #082f49;
  --mn-accent-border: #0ea5e9;
  --mn-accent-contrast: #082f49;

  --mn-info-soft: #172554;
  --mn-success-soft: #052e16;
  --mn-warning-soft: #451a03;
  --mn-danger-soft: #450a0a;

  --mn-code-bg: #020617;
  --mn-code-surface: #0f172a;
  --mn-code-border: #334155;
  --mn-code-text: #f8fafc;
  --mn-code-muted: #94a3b8;

  --mn-shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.35);
  --mn-shadow-sm: 0 2px 10px rgba(0, 0, 0, 0.38);
  --mn-shadow-md: 0 18px 40px rgba(0, 0, 0, 0.42);

  color-scheme: dark;
}

/* Phase 6 breakpoints: 320, 375, 430, 600, 900, 1200. Keep behavior-based usage in component CSS. */
```

- [x] **Step 2: Import token CSS before existing global styles**

At the top of `apps/web/src/app/globals.css`, add:

```css
@import '../styles/mcp-nexus-tokens.css';
@import '../styles/mcp-nexus-primitives.css';
```

These imports must be the first two rules in the file.

- [x] **Step 3: Run the contract test**

Run:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
```

Expected: still fails because primitive CSS/components/checklist are not created yet, but token assertions pass.

- [x] **Step 4: Task 2 review gate**

Record:

```text
Spec compliance: pass/fail
Code quality: pass/fail
Audit eligibility: not applicable because this is CSS token setup only.
Observability eligibility: not applicable because this does not affect runtime request handling.
Security/masking: pass/fail
Focused verification: token assertions pass; remaining failures are expected missing primitive/checklist files.
```

Task 2 review result:

```text
Spec compliance: pass. Token CSS defines the required semantic namespace, dark mode overrides, focus,
motion, radius, spacing, and layering tokens.
Code quality: pass. New styles are isolated under the `--mn-*` namespace and imported before legacy
styles.
Audit eligibility: not applicable because this is CSS token setup only.
Observability eligibility: not applicable because this does not affect runtime request handling.
Security/masking: pass. Token files do not contain secrets, runtime configuration, or legacy accent
values.
Focused verification: node --test scripts/smoke/phase-6-design-system-contract.test.mjs passed token,
globals, and package assertions while failing only for the expected missing primitive/checklist files.
```

## Task 3: Primitive CSS And React Components

**Files:**

- Create: `apps/web/src/styles/mcp-nexus-primitives.css`
- Create: `apps/web/src/components/mcp-nexus/primitives.tsx`
- Create: `apps/web/src/components/mcp-nexus/index.ts`
- Create: `apps/web/src/components/mcp-nexus/primitives.test.tsx`

- [x] **Step 1: Write primitive component tests**

Create `apps/web/src/components/mcp-nexus/primitives.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  MnAvatar,
  MnButton,
  MnChip,
  MnDrawer,
  MnField,
  MnIconButton,
  MnMobileBottomNav,
  MnPanel,
  MnTable,
  MnTabs,
  MnToast,
} from './primitives.js';

describe('MCP Nexus primitives', () => {
  it('renders accessible button and icon button primitives', () => {
    render(
      <>
        <MnButton leadingIcon={<span aria-hidden="true">+</span>}>Connect</MnButton>
        <MnIconButton label="Open filters" icon={<span aria-hidden="true">F</span>} />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Connect' })).toHaveClass('mn-button');
    expect(screen.getByRole('button', { name: 'Open filters' })).toHaveClass('mn-icon-button');
  });

  it('renders chips, avatar, panel, field, toast, and drawer with stable class names', () => {
    render(
      <>
        <MnAvatar name="MCP Nexus" />
        <MnChip tone="success" dot>
          Connected
        </MnChip>
        <MnPanel eyebrow="Governance" title="Policy summary">
          <p>Policy is active.</p>
        </MnPanel>
        <MnField id="search" label="Search connectors" hint="Use provider or connector name.">
          <input id="search" />
        </MnField>
        <MnToast tone="warning" title="Needs review">
          Permission changed.
        </MnToast>
        <MnDrawer open title="Connector details">
          <p>Details</p>
        </MnDrawer>
      </>,
    );

    expect(screen.getByText('MN')).toHaveClass('mn-avatar');
    expect(screen.getByText('Connected')).toHaveClass('mn-chip');
    expect(screen.getByText('Policy summary')).toBeInTheDocument();
    expect(screen.getByLabelText('Search connectors')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('mn-toast');
    expect(screen.getByRole('dialog', { name: 'Connector details' })).toHaveClass('mn-drawer');
  });

  it('renders tabs, table, and mobile bottom navigation with accessibility attributes', () => {
    render(
      <>
        <MnTabs
          activeId="connectors"
          ariaLabel="Customer sections"
          items={[
            { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
            { id: 'connectors', label: 'Connectors', href: '/connectors' },
          ]}
        />
        <MnTable
          ariaLabel="Connector rows"
          columns={[
            { key: 'name', header: 'Name', render: (row: { name: string }) => row.name },
            { key: 'status', header: 'Status', render: () => <MnChip>Available</MnChip> },
          ]}
          getRowKey={(row) => row.name}
          rows={[{ name: 'Swiggy' }]}
        />
        <MnMobileBottomNav
          activeId="connectors"
          ariaLabel="Mobile customer sections"
          items={[
            { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
            { id: 'connectors', label: 'Connectors', href: '/connectors' },
          ]}
        />
      </>,
    );

    expect(screen.getByRole('link', { name: 'Connectors' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('table', { name: 'Connector rows' })).toHaveClass('mn-table');
    expect(screen.getByRole('navigation', { name: 'Mobile customer sections' })).toHaveClass(
      'mn-mobile-bottom-nav',
    );
  });
});
```

- [x] **Step 2: Run primitive tests and confirm they fail**

Run:

```bash
pnpm --filter @pine-connect/web test -- --run apps/web/src/components/mcp-nexus/primitives.test.tsx
```

Expected: fail because `./primitives.js` does not exist.

- [x] **Step 3: Create primitive React components**

Create `apps/web/src/components/mcp-nexus/primitives.tsx`:

```tsx
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type MnButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';
type MnButtonSize = 'sm' | 'md' | 'lg';
type MnChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

function classes(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

export interface MnButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: MnButtonVariant;
  readonly size?: MnButtonSize;
  readonly leadingIcon?: ReactNode;
  readonly trailingIcon?: ReactNode;
  readonly fullWidth?: boolean;
}

export function MnButton({
  children,
  className,
  fullWidth = false,
  leadingIcon,
  size = 'md',
  trailingIcon,
  type = 'button',
  variant = 'primary',
  ...props
}: MnButtonProps) {
  return (
    <button
      className={classes(
        'mn-button',
        `mn-button-${variant}`,
        `mn-button-${size}`,
        fullWidth && 'mn-button-full',
        className,
      )}
      type={type}
      {...props}
    >
      {leadingIcon === undefined ? null : <span className="mn-button-icon">{leadingIcon}</span>}
      <span className="mn-button-label">{children}</span>
      {trailingIcon === undefined ? null : <span className="mn-button-icon">{trailingIcon}</span>}
    </button>
  );
}

export interface MnIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label: string;
  readonly icon: ReactNode;
  readonly variant?: 'ghost' | 'secondary' | 'danger';
  readonly size?: 'sm' | 'md' | 'lg';
}

export function MnIconButton({
  className,
  icon,
  label,
  size = 'md',
  type = 'button',
  variant = 'ghost',
  ...props
}: MnIconButtonProps) {
  return (
    <button
      aria-label={label}
      className={classes('mn-icon-button', `mn-icon-button-${variant}`, `mn-icon-button-${size}`, className)}
      type={type}
      {...props}
    >
      {icon}
    </button>
  );
}

export interface MnAvatarProps {
  readonly name: string;
  readonly imageUrl?: string;
  readonly size?: 'sm' | 'md' | 'lg';
}

export function MnAvatar({ imageUrl, name, size = 'md' }: MnAvatarProps) {
  const initials = name
    .split(/\\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join('');

  if (imageUrl !== undefined && imageUrl.trim() !== '') {
    return <img alt="" className={classes('mn-avatar', `mn-avatar-${size}`)} src={imageUrl} />;
  }

  return (
    <span className={classes('mn-avatar', `mn-avatar-${size}`)} aria-hidden="true">
      {initials || 'MN'}
    </span>
  );
}

export interface MnChipProps {
  readonly children: ReactNode;
  readonly tone?: MnChipTone;
  readonly dot?: boolean;
}

export function MnChip({ children, dot = false, tone = 'neutral' }: MnChipProps) {
  return (
    <span className={classes('mn-chip', `mn-chip-${tone}`)}>
      {dot ? <span className="mn-chip-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export interface MnTabItem {
  readonly id: string;
  readonly label: string;
  readonly href?: string;
  readonly icon?: ReactNode;
}

export interface MnTabsProps {
  readonly items: readonly MnTabItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}

export function MnTabs({ activeId, ariaLabel, items }: MnTabsProps) {
  return (
    <nav className="mn-tabs" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === activeId;
        const content = (
          <>
            {item.icon === undefined ? null : <span className="mn-tab-icon">{item.icon}</span>}
            <span>{item.label}</span>
          </>
        );

        if (item.href !== undefined) {
          return (
            <a
              aria-current={active ? 'page' : undefined}
              className={classes('mn-tab', active && 'mn-tab-active')}
              href={item.href}
              key={item.id}
            >
              {content}
            </a>
          );
        }

        return (
          <span aria-current={active ? 'page' : undefined} className={classes('mn-tab', active && 'mn-tab-active')} key={item.id}>
            {content}
          </span>
        );
      })}
    </nav>
  );
}

export interface MnPanelProps {
  readonly children: ReactNode;
  readonly title?: string;
  readonly eyebrow?: string;
  readonly actions?: ReactNode;
}

export function MnPanel({ actions, children, eyebrow, title }: MnPanelProps) {
  return (
    <section className="mn-panel">
      {eyebrow === undefined && title === undefined && actions === undefined ? null : (
        <header className="mn-panel-header">
          <div>
            {eyebrow === undefined ? null : <p className="mn-eyebrow">{eyebrow}</p>}
            {title === undefined ? null : <h2 className="mn-panel-title">{title}</h2>}
          </div>
          {actions}
        </header>
      )}
      <div className="mn-panel-body">{children}</div>
    </section>
  );
}

export interface MnFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly children: ReactNode;
}

export function MnField({ children, error, hint, id, label }: MnFieldProps) {
  return (
    <div className="mn-field">
      <label className="mn-field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint === undefined ? null : <p className="mn-field-hint">{hint}</p>}
      {error === undefined ? null : <p className="mn-field-error">{error}</p>}
    </div>
  );
}

export interface MnTableColumn<Row> {
  readonly key: string;
  readonly header: string;
  readonly render: (row: Row) => ReactNode;
}

export interface MnTableProps<Row> {
  readonly columns: readonly MnTableColumn<Row>[];
  readonly rows: readonly Row[];
  readonly getRowKey: (row: Row) => string;
  readonly ariaLabel: string;
}

export function MnTable<Row>({ ariaLabel, columns, getRowKey, rows }: MnTableProps<Row>) {
  return (
    <table className="mn-table" aria-label={ariaLabel}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col">
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={getRowKey(row)}>
            {columns.map((column) => (
              <td data-label={column.header} key={column.key}>
                {column.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface MnToastProps {
  readonly tone?: 'info' | 'success' | 'warning' | 'danger';
  readonly title: string;
  readonly children?: ReactNode;
}

export function MnToast({ children, title, tone = 'info' }: MnToastProps) {
  return (
    <aside className={classes('mn-toast', `mn-toast-${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      <strong>{title}</strong>
      {children === undefined ? null : <div>{children}</div>}
    </aside>
  );
}

export interface MnDrawerProps {
  readonly open: boolean;
  readonly title: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export function MnDrawer({ children, footer, open, title }: MnDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <section aria-label={title} className="mn-drawer" role="dialog">
      <header className="mn-drawer-header">
        <h2>{title}</h2>
      </header>
      <div className="mn-drawer-body">{children}</div>
      {footer === undefined ? null : <footer className="mn-drawer-footer">{footer}</footer>}
    </section>
  );
}

export interface MnMobileNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon?: ReactNode;
}

export interface MnMobileBottomNavProps {
  readonly items: readonly MnMobileNavItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}

export function MnMobileBottomNav({ activeId, ariaLabel, items }: MnMobileBottomNavProps) {
  return (
    <nav className="mn-mobile-bottom-nav" aria-label={ariaLabel}>
      {items.map((item) => (
        <a
          aria-current={item.id === activeId ? 'page' : undefined}
          className={classes('mn-mobile-bottom-nav-link', item.id === activeId && 'mn-mobile-bottom-nav-link-active')}
          href={item.href}
          key={item.id}
        >
          {item.icon === undefined ? null : <span className="mn-mobile-bottom-nav-icon">{item.icon}</span>}
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
```

- [x] **Step 4: Create primitive index**

Create `apps/web/src/components/mcp-nexus/index.ts`:

```ts
export * from './primitives.js';
```

- [x] **Step 5: Create primitive CSS**

Create `apps/web/src/styles/mcp-nexus-primitives.css`:

```css
.mn-button,
.mn-icon-button,
.mn-tab,
.mn-mobile-bottom-nav-link {
  transition:
    background-color var(--mn-motion-fast),
    border-color var(--mn-motion-fast),
    color var(--mn-motion-fast),
    box-shadow var(--mn-motion-fast);
}

.mn-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--mn-space-2);
  min-height: 40px;
  padding: 0 var(--mn-space-4);
  border: 1px solid transparent;
  border-radius: var(--mn-radius-md);
  font: 650 14px/1 var(--mn-font-sans);
  cursor: pointer;
}

.mn-button-sm {
  min-height: 34px;
  padding-inline: var(--mn-space-3);
  font-size: 13px;
}

.mn-button-lg {
  min-height: 46px;
  padding-inline: var(--mn-space-5);
}

.mn-button-full {
  width: 100%;
}

.mn-button-primary {
  color: var(--mn-accent-contrast);
  background: var(--mn-accent);
}

.mn-button-primary:hover {
  background: var(--mn-accent-hover);
}

.mn-button-secondary {
  color: var(--mn-text);
  border-color: var(--mn-border);
  background: var(--mn-surface);
}

.mn-button-secondary:hover {
  background: var(--mn-surface-subtle);
}

.mn-button-tertiary {
  color: var(--mn-accent);
  background: transparent;
}

.mn-button-danger {
  color: var(--mn-danger);
  border-color: color-mix(in srgb, var(--mn-danger) 32%, transparent);
  background: var(--mn-danger-soft);
}

.mn-button:disabled,
.mn-icon-button:disabled {
  color: var(--mn-text-disabled);
  cursor: not-allowed;
  opacity: 0.72;
}

.mn-button:focus-visible,
.mn-icon-button:focus-visible,
.mn-tab:focus-visible,
.mn-mobile-bottom-nav-link:focus-visible {
  outline: 2px solid var(--mn-focus);
  outline-offset: 2px;
}

.mn-button-icon,
.mn-tab-icon,
.mn-mobile-bottom-nav-icon {
  display: inline-grid;
  place-items: center;
}

.mn-icon-button {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid transparent;
  border-radius: var(--mn-radius-md);
  color: var(--mn-text-muted);
  background: transparent;
  cursor: pointer;
}

.mn-icon-button-sm {
  width: 32px;
  height: 32px;
}

.mn-icon-button-lg {
  width: 44px;
  height: 44px;
}

.mn-icon-button-secondary {
  border-color: var(--mn-border);
  background: var(--mn-surface);
}

.mn-icon-button-danger {
  color: var(--mn-danger);
  background: var(--mn-danger-soft);
}

.mn-avatar {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--mn-border);
  border-radius: 50%;
  color: var(--mn-text-strong);
  background: var(--mn-surface-subtle);
  font: 700 12px/1 var(--mn-font-sans);
}

.mn-avatar-sm {
  width: 28px;
  height: 28px;
  font-size: 11px;
}

.mn-avatar-lg {
  width: 44px;
  height: 44px;
  font-size: 14px;
}

.mn-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  padding: 0 10px;
  border: 1px solid var(--mn-border-subtle);
  border-radius: 999px;
  color: var(--mn-text-muted);
  background: var(--mn-surface-subtle);
  font: 650 12px/1 var(--mn-font-sans);
}

.mn-chip-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.mn-chip-accent {
  color: var(--mn-accent);
  border-color: var(--mn-accent-border);
  background: var(--mn-accent-soft);
}

.mn-chip-success {
  color: var(--mn-success);
  background: var(--mn-success-soft);
}

.mn-chip-warning {
  color: var(--mn-warning);
  background: var(--mn-warning-soft);
}

.mn-chip-danger {
  color: var(--mn-danger);
  background: var(--mn-danger-soft);
}

.mn-chip-info {
  color: var(--mn-info);
  background: var(--mn-info-soft);
}

.mn-tabs {
  display: flex;
  align-items: center;
  gap: var(--mn-space-1);
}

.mn-tab {
  display: inline-flex;
  align-items: center;
  gap: var(--mn-space-2);
  min-height: 36px;
  padding: 0 var(--mn-space-3);
  border-radius: var(--mn-radius-md);
  color: var(--mn-text-muted);
  font: 650 13px/1 var(--mn-font-sans);
  text-decoration: none;
}

.mn-tab:hover,
.mn-tab-active {
  color: var(--mn-text-strong);
  background: var(--mn-surface-subtle);
}

.mn-panel {
  border: 1px solid var(--mn-border-subtle);
  border-radius: var(--mn-radius-md);
  background: var(--mn-surface);
}

.mn-panel-header {
  display: flex;
  justify-content: space-between;
  gap: var(--mn-space-4);
  padding: var(--mn-space-4);
  border-bottom: 1px solid var(--mn-border-subtle);
}

.mn-panel-body {
  padding: var(--mn-space-4);
}

.mn-eyebrow {
  margin: 0 0 var(--mn-space-1);
  color: var(--mn-text-soft);
  font: 700 12px/1.2 var(--mn-font-sans);
  text-transform: uppercase;
}

.mn-panel-title {
  margin: 0;
  color: var(--mn-text-strong);
  font: 700 16px/1.25 var(--mn-font-sans);
}

.mn-field {
  display: grid;
  gap: var(--mn-space-2);
}

.mn-field-label {
  color: var(--mn-text);
  font: 650 13px/1.2 var(--mn-font-sans);
}

.mn-field :is(input, select, textarea) {
  min-height: 42px;
  border: 1px solid var(--mn-border);
  border-radius: var(--mn-radius-md);
  color: var(--mn-text);
  background: var(--mn-surface);
}

.mn-field :is(input, select, textarea):focus-visible {
  border-color: var(--mn-accent);
  outline: 2px solid var(--mn-focus);
  outline-offset: 1px;
}

.mn-field-hint,
.mn-field-error {
  margin: 0;
  font: 500 12px/1.4 var(--mn-font-sans);
}

.mn-field-hint {
  color: var(--mn-text-soft);
}

.mn-field-error {
  color: var(--mn-danger);
}

.mn-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  border: 1px solid var(--mn-border-subtle);
  border-radius: var(--mn-radius-md);
  overflow: hidden;
  background: var(--mn-surface);
}

.mn-table th,
.mn-table td {
  padding: var(--mn-space-3) var(--mn-space-4);
  border-bottom: 1px solid var(--mn-border-subtle);
  text-align: left;
}

.mn-table th {
  color: var(--mn-text-soft);
  background: var(--mn-surface-subtle);
  font: 700 12px/1.2 var(--mn-font-sans);
}

.mn-table td {
  color: var(--mn-text);
  font: 500 14px/1.4 var(--mn-font-sans);
}

.mn-table tr:last-child td {
  border-bottom: 0;
}

.mn-toast {
  display: grid;
  gap: var(--mn-space-1);
  padding: var(--mn-space-3);
  border: 1px solid var(--mn-border-subtle);
  border-radius: var(--mn-radius-md);
  color: var(--mn-text);
  background: var(--mn-surface);
  box-shadow: var(--mn-shadow-sm);
}

.mn-toast-success {
  border-color: color-mix(in srgb, var(--mn-success) 24%, var(--mn-border-subtle));
}

.mn-toast-warning {
  border-color: color-mix(in srgb, var(--mn-warning) 28%, var(--mn-border-subtle));
}

.mn-toast-danger {
  border-color: color-mix(in srgb, var(--mn-danger) 28%, var(--mn-border-subtle));
}

.mn-drawer {
  position: fixed;
  right: var(--mn-space-4);
  bottom: var(--mn-space-4);
  z-index: var(--mn-z-drawer);
  display: grid;
  width: min(420px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  border: 1px solid var(--mn-border);
  border-radius: var(--mn-radius-sheet);
  background: var(--mn-surface-raised);
  box-shadow: var(--mn-shadow-md);
}

.mn-drawer-header,
.mn-drawer-body,
.mn-drawer-footer {
  padding: var(--mn-space-4);
}

.mn-drawer-header {
  border-bottom: 1px solid var(--mn-border-subtle);
}

.mn-drawer-header h2 {
  margin: 0;
  font: 700 18px/1.25 var(--mn-font-sans);
}

.mn-drawer-footer {
  border-top: 1px solid var(--mn-border-subtle);
}

.mn-mobile-bottom-nav {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: var(--mn-z-sticky);
  display: none;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  padding: var(--mn-space-2) var(--mn-space-3) calc(var(--mn-space-2) + env(safe-area-inset-bottom));
  border-top: 1px solid var(--mn-border-subtle);
  background: color-mix(in srgb, var(--mn-surface) 94%, transparent);
  backdrop-filter: blur(16px);
}

.mn-mobile-bottom-nav-link {
  display: grid;
  place-items: center;
  gap: 3px;
  min-height: 52px;
  border-radius: var(--mn-radius-md);
  color: var(--mn-text-soft);
  font: 650 12px/1 var(--mn-font-sans);
  text-decoration: none;
}

.mn-mobile-bottom-nav-link-active {
  color: var(--mn-accent);
  background: var(--mn-accent-soft);
}

@media (max-width: 599px) {
  .mn-button {
    min-height: 44px;
  }

  .mn-icon-button {
    width: 40px;
    height: 40px;
  }

  .mn-mobile-bottom-nav {
    display: grid;
  }

  .mn-table,
  .mn-table thead,
  .mn-table tbody,
  .mn-table tr,
  .mn-table td {
    display: block;
  }

  .mn-table thead {
    display: none;
  }

  .mn-table tr {
    padding: var(--mn-space-3);
    border-bottom: 1px solid var(--mn-border-subtle);
  }

  .mn-table td {
    display: flex;
    justify-content: space-between;
    gap: var(--mn-space-4);
    padding: var(--mn-space-2) 0;
    border-bottom: 0;
  }

  .mn-table td::before {
    content: attr(data-label);
    color: var(--mn-text-soft);
    font-weight: 650;
  }
}
```

- [x] **Step 6: Run primitive tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- --run apps/web/src/components/mcp-nexus/primitives.test.tsx
```

Expected: pass.

- [x] **Step 7: Run smoke contract**

Run:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
```

Expected: still fails until the visual QA checklist exists.

- [x] **Step 8: Task 3 review gate**

Record:

```text
Spec compliance: pass/fail
Code quality: pass/fail
Audit eligibility: not applicable because primitives do not perform runtime mutations or access sensitive state.
Observability eligibility: not applicable because primitives do not perform request handling or external calls.
Security/masking: pass/fail
Focused verification: primitive Vitest command pass/fail; smoke contract expected state.
```

Task 3 review result:

```text
Spec compliance: pass. Primitive components and CSS cover buttons, icon buttons, avatars, chips,
tabs, panels, fields, tables, toasts, drawer, and mobile bottom navigation without route coupling.
Code quality: pass. Components are typed, export through a single index, and styles consume only
`--mn-*` variables for new classes.
Audit eligibility: not applicable because primitives do not perform runtime mutations or access
sensitive state.
Observability eligibility: not applicable because primitives do not perform request handling or
external calls.
Security/masking: pass. Primitives render caller-provided display content only and do not read
credentials, tokens, cookies, provider payloads, or tool arguments.
Focused verification: pnpm --filter @pine-connect/web test -- --run apps/web/src/components/mcp-nexus/primitives.test.tsx passed after initially failing for the missing primitive module.
```

## Task 4: Visual QA Checklist And Roadmap Wiring

**Files:**

- Create: `docs/design/phase-6-visual-qa-checklist.md`
- Modify: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [x] **Step 1: Create visual QA checklist**

Create `docs/design/phase-6-visual-qa-checklist.md`:

```md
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

## No-Secrets Checks

- No screenshots, docs examples, or test fixtures include tokens, refresh tokens, authorization codes,
  passwords, client secrets, API keys, cookies, provider response bodies, raw prompts, raw tool-call
  arguments, payment credentials, card numbers, customer identifiers, tenant identifiers, or account
  identifiers.
- Use sanitized labels such as `example-provider`, `example-org`, `safe-reference`, and `local`.

## Slice Boundary

Slice 53 proves the design foundation only. It does not approve full customer, admin, auth, docs, or
API-reference screen replacement. Later slices must attach screenshots and browser QA evidence for
their owned surfaces.
```

- [x] **Step 2: Update Phase 6 roadmap Slice 53 status**

In `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`, under
`### Slice 53: Phase 6 Design System Foundation`, add:

```md
Status: Planned in `docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md`.

Design spec: `docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md`
```

- [x] **Step 3: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add a Phase 6 progress note:

```md
- [ ] Start Slice 53 Phase 6 Design System Foundation. Slice 53 establishes MCP Nexus tokens,
  reusable primitives, contract tests, and visual QA checklist before screen replacement begins.
```

- [x] **Step 4: Run smoke contract**

Run:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
pnpm smoke:phase6:design-system
```

Expected: pass.

- [x] **Step 5: Task 4 review gate**

Record:

```text
Spec compliance: pass/fail
Content quality: pass/fail
Audit eligibility: not applicable because this is visual QA documentation and roadmap tracking.
Observability eligibility: not applicable because this does not affect runtime behavior.
Security/masking: pass/fail
Focused verification: smoke contract pass/fail
```

Task 4 review result:

```text
Spec compliance: pass. Visual QA checklist covers prototype reference, required viewports, light/dark
states, primitive checks, accessibility, and no-secrets review.
Content quality: pass. Checklist is practical for later screen slices and keeps Slice 53 boundary
explicit.
Audit eligibility: not applicable because this is visual QA documentation and roadmap tracking.
Observability eligibility: not applicable because this does not affect runtime behavior.
Security/masking: pass. Checklist explicitly forbids secrets, provider response bodies, raw prompts,
raw tool-call arguments, payment credentials, customer identifiers, tenant identifiers, and account
identifiers in evidence.
Focused verification: node --test scripts/smoke/phase-6-design-system-contract.test.mjs and
pnpm smoke:phase6:design-system passed.
```

## Task 5: Final Verification And Commit

**Files:**

- Modify: `docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md`

- [x] **Step 1: Run focused verification**

Run:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
pnpm smoke:phase6:design-system
pnpm --filter @pine-connect/web test -- --run apps/web/src/components/mcp-nexus/primitives.test.tsx
```

- [x] **Step 2: Run broad verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload|provider response body|raw prompt|raw tool" apps/web/src/components/mcp-nexus apps/web/src/styles docs/design/phase-6-visual-qa-checklist.md docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md
```

Expected:

- command exits are 0,
- sensitive scan returns only boundary/prohibition language,
- any existing unrelated warnings are documented with exact text.

- [x] **Step 3: Final review**

Check:

- all Slice 53 design requirements are represented,
- no full customer/admin/auth/docs screen replacement occurred,
- primitives are route-neutral,
- new CSS uses `--mn-*` tokens,
- old green/lime direction is not used in new foundation files,
- focus and mobile behavior are explicitly covered,
- audit and observability are correctly marked not applicable,
- no hardcoded environment-changing runtime values were added.

Final review result:

```text
Spec compliance: pass. Slice 53 adds the token layer, primitive layer, tests, package script, visual
QA checklist, roadmap status, and tracker status without replacing full product screens.
Code quality: pass. React primitives are route-neutral, typed, and covered by Vitest; new primitive
CSS consumes only `--mn-*` variables.
Audit eligibility: not applicable because this slice adds static UI primitives, CSS, tests, and docs
only.
Observability eligibility: not applicable because this slice does not add request handling, external
calls, runtime queues, logging, or metrics.
Security/masking: pass. No new runtime secret handling exists; sensitive scan returned only
boundary/prohibition language in docs/spec/plan.
Focused verification: node --test scripts/smoke/phase-6-design-system-contract.test.mjs passed;
pnpm smoke:phase6:design-system passed; pnpm --filter @pine-connect/web test -- --run
apps/web/src/components/mcp-nexus/primitives.test.tsx passed.
Broad verification: pnpm lint passed after workspace build artifacts were available; pnpm typecheck
passed; pnpm test passed; git diff --check passed; sensitive scan returned only expected
boundary/prohibition language.
```

- [x] **Step 4: Commit**

Run:

```bash
git add apps/web/src/styles/mcp-nexus-tokens.css \
  apps/web/src/styles/mcp-nexus-primitives.css \
  apps/web/src/app/globals.css \
  apps/web/src/components/mcp-nexus/primitives.tsx \
  apps/web/src/components/mcp-nexus/index.ts \
  apps/web/src/components/mcp-nexus/primitives.test.tsx \
  scripts/smoke/phase-6-design-system-contract.test.mjs \
  package.json \
  docs/design/phase-6-visual-qa-checklist.md \
  docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md \
  docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md \
  docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md \
  docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "feat: add phase 6 design system foundation"
```

## Execution Notes

- Do not merge until focused and broad verification pass.
- Do not start Slice 54 until Slice 53 is merged or explicitly paused.
- If a later task needs `lucide-react`, add that dependency in the screen slice that first renders
  concrete icons. Slice 53 primitives accept icon slots and do not require it.
- If browser visual QA is requested during implementation, start the web dev server and capture
  desktop and mobile screenshots of a temporary primitive preview route. Do not add that preview
  route unless the user approves it or the implementation task explicitly owns it.
