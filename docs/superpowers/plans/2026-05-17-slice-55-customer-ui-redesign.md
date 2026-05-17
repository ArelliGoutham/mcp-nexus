# Slice 55 Customer UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the customer-facing MCP Nexus portal with a compact, mobile-friendly connector workflow that keeps backend security behavior unchanged.

**Architecture:** Keep the existing Next.js routes and connector API client. Add pure customer view-model helpers for catalog, connection, permission, and agent-entry display state, then refactor customer components to render compact list-first pages using the Slice 53 MCP Nexus tokens and Slice 54 product shell.

**Tech Stack:** Next.js app router, React client components, TypeScript, Vitest with Testing Library, existing connector API client, MCP Nexus CSS tokens and primitives, Playwright/browser visual QA, no-secrets scans.

---

## Required Process

All implementation must follow `docs/engineering/agent-development-process.md`.

For each task below, complete this review block before moving to the next task:

- Spec check: point to the Slice 55 design requirement covered by the task.
- Code quality check: note file boundaries, naming, duplication, and type safety.
- Security check: confirm no secrets, tokens, raw provider payloads, endpoint auth refs, cookies,
  auth codes, API keys, or client secrets are rendered.
- Observability check: confirm whether the task changes audit/metrics behavior. UI-only tasks should
  state that existing API audit behavior is unchanged.
- Performance check: confirm the task does not add unnecessary duplicate API calls or expensive
  render loops.
- Accessibility check: confirm keyboard labels, focus behavior, and mobile control sizing.
- Commit checkpoint: commit the completed task before starting the next task.

## Files And Responsibilities

- Modify `apps/web/src/components/connector-catalog-view.tsx`: customer landing and all connectors
  list.
- Modify `apps/web/src/components/connected-connectors-view.tsx`: connected connector state groups.
- Modify `apps/web/src/components/permissions-overview-view.tsx`: permission review overview.
- Modify `apps/web/src/components/connector-detail-view.tsx`: compact connector detail page.
- Modify `apps/web/src/components/connector-action-view.tsx`: mobile-first agent-entry connect and
  permission screens.
- Modify `apps/web/src/components/user-portal-shell.tsx`: customer navigation labels only if needed
  for the new information architecture.
- Create `apps/web/src/components/customer/customer-portal-view-model.ts`: pure display helpers for
  catalog, connected, permission, and agent-entry states.
- Create `apps/web/src/components/customer/customer-portal-view-model.test.ts`: focused unit tests
  for safe derived labels, filters, counts, and no-secret behavior.
- Modify `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`: landing/catalog user
  behavior tests.
- Modify `apps/web/src/components/__tests__/connected-connectors-view.test.tsx`: connected state
  grouping tests.
- Modify `apps/web/src/components/__tests__/permissions-overview-view.test.tsx`: readable permission
  overview tests.
- Modify `apps/web/src/components/__tests__/connector-detail-view.test.tsx`: detail action and tool
  preview tests.
- Modify `apps/web/src/components/__tests__/connector-action-view.test.tsx`: agent-entry and
  permission mutation tests.
- Modify `apps/web/src/app/globals.css`: responsive customer list, filter, empty, state, and compact
  permission styles using existing MCP Nexus tokens.
- Modify `docs/design/phase-6-visual-qa-checklist.md`: add Slice 55 customer visual QA checks after
  implementation.
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`: mark Slice 55 complete after
  verification and local merge.

## Task 1: Customer View-Model Contracts

**Files:**
- Create `apps/web/src/components/customer/customer-portal-view-model.ts`
- Create `apps/web/src/components/customer/customer-portal-view-model.test.ts`

- [ ] **Step 1: Write failing tests for catalog display state**

Create `apps/web/src/components/customer/customer-portal-view-model.test.ts` with tests that assert:

```ts
import { describe, expect, it } from 'vitest';
import {
  buildCustomerConnectorSummaries,
  getReadableCategoryLabel,
} from './customer-portal-view-model.js';
import type { ConnectorCatalogResponse } from '../../lib/connector-api-client.js';

const catalog: ConnectorCatalogResponse = {
  categories: [
    {
      categorySlug: 'quick_commerce',
      providers: [
        {
          providerDisplayName: 'Swiggy',
          providerSlug: 'swiggy',
          connectors: [
            {
              authBoundary: 'provider_oauth',
              authType: 'oauth2',
              categorySlug: 'quick_commerce',
              description: 'Order groceries and restaurant food.',
              mcpServerDisplayName: 'Food MCP',
              mcpServerSlug: 'food',
              providerDisplayName: 'Swiggy',
              providerSlug: 'swiggy',
              toolCount: 34,
              transport: 'streamable_http',
            },
          ],
        },
      ],
    },
  ],
};

describe('customer portal view model', () => {
  it('creates compact connector summaries without raw auth boundary as primary copy', () => {
    const summaries = buildCustomerConnectorSummaries(catalog, new Map());

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      categoryLabel: 'Quick commerce',
      displayName: 'Food MCP',
      href: '/connectors/swiggy/food',
      providerDisplayName: 'Swiggy',
      statusLabel: 'Available',
      toolLabel: '34 tools',
    });
    expect(summaries[0]?.secondaryMetadata).not.toContain('provider_oauth');
  });

  it('formats category slugs for customer labels', () => {
    expect(getReadableCategoryLabel('local_testing')).toBe('Local testing');
    expect(getReadableCategoryLabel(null)).toBe('General');
  });
});
```

- [ ] **Step 2: Run the failing tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- customer-portal-view-model.test.ts
```

Expected result: the test file fails because `customer-portal-view-model.ts` does not exist.

- [ ] **Step 3: Implement minimal view-model helpers**

Create `apps/web/src/components/customer/customer-portal-view-model.ts` with exported helpers:

```ts
import type {
  ConnectorCatalogItem,
  ConnectorCatalogResponse,
  ConnectorConnectionStatusResponse,
  ConnectorPermissionTool,
} from '../../lib/connector-api-client.js';

export type CustomerConnectorStatus = 'available' | 'connected' | 'needs_review';

export interface CustomerConnectorSummary {
  readonly categoryLabel: string;
  readonly description: string;
  readonly displayName: string;
  readonly href: string;
  readonly initials: string;
  readonly permissionHref: string;
  readonly primaryActionHref: string;
  readonly primaryActionLabel: string;
  readonly providerDisplayName: string;
  readonly secondaryMetadata: readonly string[];
  readonly status: CustomerConnectorStatus;
  readonly statusLabel: string;
  readonly toolLabel: string;
}

export function buildCustomerConnectorSummaries(
  catalog: ConnectorCatalogResponse,
  connectionStatuses: ReadonlyMap<string, ConnectorConnectionStatusResponse>,
): readonly CustomerConnectorSummary[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) =>
      provider.connectors.map((connector) => {
        const key = getConnectorKey(connector.providerSlug, connector.mcpServerSlug);
        const status = connectionStatuses.get(key);
        const connected = status?.connected === true;

        return {
          categoryLabel: getReadableCategoryLabel(connector.categorySlug ?? category.categorySlug),
          description: connector.description ?? 'No description available',
          displayName: connector.mcpServerDisplayName,
          href: `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`,
          initials: getConnectorInitials(connector.mcpServerDisplayName),
          permissionHref: `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/permissions`,
          primaryActionHref: connected
            ? `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/permissions`
            : `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}/connect`,
          primaryActionLabel: connected ? 'Review permissions' : 'Connect',
          providerDisplayName: provider.providerDisplayName,
          secondaryMetadata: [
            getReadableAuthType(connector.authType),
            getReadableTransport(connector.transport),
          ],
          status: connected ? 'connected' : 'available',
          statusLabel: connected ? 'Connected' : 'Available',
          toolLabel: formatToolCount(connector.toolCount ?? 0),
        };
      }),
    ),
  );
}

export function getConnectorKey(providerSlug: string, mcpServerSlug: string): string {
  return `${providerSlug}/${mcpServerSlug}`;
}

export function getReadableCategoryLabel(categorySlug: string | null): string {
  if (categorySlug === null || categorySlug.trim() === '') return 'General';
  return categorySlug
    .split('_')
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}${part.slice(1)}`)
    .join(' ');
}

export function getConnectorInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatToolCount(toolCount: number): string {
  return toolCount === 1 ? '1 tool' : `${toolCount} tools`;
}

export function summarizePermissionTools(tools: readonly ConnectorPermissionTool[]) {
  return {
    allowed: tools.filter((tool) => tool.permission === 'allow').length,
    denied: tools.filter((tool) => tool.permission === 'deny').length,
    highRisk: tools.filter((tool) => tool.riskLevel === 'high').length,
    total: tools.length,
  };
}

function getReadableAuthType(authType: string): string {
  if (authType === 'oauth2') return 'Provider login';
  if (authType === 'none') return 'No provider login';
  return 'Configured login';
}

function getReadableTransport(transport: string): string {
  if (transport === 'streamable_http') return 'Remote MCP';
  return 'MCP server';
}
```

- [ ] **Step 4: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- customer-portal-view-model.test.ts
```

Expected result: pass.

- [ ] **Step 5: Review and commit Task 1**

Run:

```bash
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Record the required review block, then commit:

```bash
git add apps/web/src/components/customer/customer-portal-view-model.ts apps/web/src/components/customer/customer-portal-view-model.test.ts
git commit -m "feat: add customer portal display view models"
```

## Task 2: Customer Landing And Catalog Redesign

**Files:**
- Modify `apps/web/src/components/connector-catalog-view.tsx`
- Modify `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Modify `apps/web/src/app/globals.css`

- [ ] **Step 1: Add failing catalog behavior tests**

Extend `connector-catalog-view.test.tsx` to assert:

```ts
expect(await screen.findByRole('heading', { name: /Connect approved MCP services/i })).toBeInTheDocument();
expect(screen.getByRole('searchbox', { name: /Search connectors/i })).toBeInTheDocument();
expect(screen.getByRole('button', { name: /Quick commerce/i })).toBeInTheDocument();
expect(screen.getByRole('link', { name: /Connect Food MCP/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food/connect',
);
expect(screen.queryByText(/provider_oauth/i)).not.toBeInTheDocument();
```

Add a second test that types into the search input and confirms non-matching connectors are hidden.

- [ ] **Step 2: Run failing catalog tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-catalog-view.test.tsx
```

Expected result: fail because the current catalog page lacks the compact search and filter contract.

- [ ] **Step 3: Refactor catalog rendering**

Update `ConnectorCatalogView` so it:

- Loads session and catalog exactly as today.
- Builds summaries through `buildCustomerConnectorSummaries`.
- Stores `searchQuery` and `activeCategory`.
- Renders compact `customer-toolbar`, `customer-summary-strip`, and `customer-connector-list`
  sections.
- Filters summaries in memory by display name, provider display name, category label, and
  description.
- Uses customer-readable metadata from the view model.

- [ ] **Step 4: Add responsive catalog CSS**

Add styles to `apps/web/src/app/globals.css` using existing `--mn-*` tokens:

- `.customer-summary-strip`
- `.customer-toolbar`
- `.customer-filter-row`
- `.customer-connector-list`
- `.customer-connector-row`
- `.customer-connector-meta`
- `.customer-primary-action`

Desktop should show compact rows. Mobile should stack each row as a card without horizontal scroll.

- [ ] **Step 5: Run catalog verification**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-catalog-view.test.tsx customer-portal-view-model.test.ts
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected result: pass.

- [ ] **Step 6: Review and commit Task 2**

Record the required review block, then commit:

```bash
git add apps/web/src/components/connector-catalog-view.tsx apps/web/src/components/__tests__/connector-catalog-view.test.tsx apps/web/src/app/globals.css
git commit -m "feat: redesign customer connector catalog"
```

## Task 3: Connected Connectors Redesign

**Files:**
- Modify `apps/web/src/components/connected-connectors-view.tsx`
- Modify `apps/web/src/components/__tests__/connected-connectors-view.test.tsx`
- Modify `apps/web/src/components/customer/customer-portal-view-model.ts`
- Modify `apps/web/src/components/customer/customer-portal-view-model.test.ts`
- Modify `apps/web/src/app/globals.css`

- [ ] **Step 1: Add failing connected-state tests**

Extend tests to assert:

```ts
expect(await screen.findByRole('heading', { name: /Connected connectors/i })).toBeInTheDocument();
expect(screen.getByText(/Active/i)).toBeInTheDocument();
expect(screen.getByRole('link', { name: /Manage Food MCP permissions/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food/permissions',
);
expect(screen.queryByText(/endpoint auth/i)).not.toBeInTheDocument();
```

Add a no-connected-connectors test that expects a clear empty state and a browse connectors link.

- [ ] **Step 2: Run failing connected tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- connected-connectors-view.test.tsx
```

Expected result: fail on new grouping and labels.

- [ ] **Step 3: Implement connected summaries**

Add `buildCustomerConnectionSummaries` to the view-model helper. It should group statuses into:

- `active`
- `needs_action`
- `disconnected`

Use readable labels:

- `Connected`
- `Reconnect required`
- `Not connected`

- [ ] **Step 4: Refactor connected view**

Render the connected page in sections:

- Active connectors.
- Needs attention.
- Empty state when there are no connected connectors.

Keep existing disconnect and permission route behavior unchanged.

- [ ] **Step 5: Run connected verification**

Run:

```bash
pnpm --filter @pine-connect/web test -- connected-connectors-view.test.tsx customer-portal-view-model.test.ts
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected result: pass.

- [ ] **Step 6: Review and commit Task 3**

Record the required review block, then commit:

```bash
git add apps/web/src/components/connected-connectors-view.tsx apps/web/src/components/__tests__/connected-connectors-view.test.tsx apps/web/src/components/customer/customer-portal-view-model.ts apps/web/src/components/customer/customer-portal-view-model.test.ts apps/web/src/app/globals.css
git commit -m "feat: redesign connected connector states"
```

## Task 4: Permissions Overview Redesign

**Files:**
- Modify `apps/web/src/components/permissions-overview-view.tsx`
- Modify `apps/web/src/components/__tests__/permissions-overview-view.test.tsx`
- Modify `apps/web/src/components/customer/customer-portal-view-model.ts`
- Modify `apps/web/src/components/customer/customer-portal-view-model.test.ts`
- Modify `apps/web/src/app/globals.css`

- [ ] **Step 1: Add failing permission overview tests**

Add tests that expect:

```ts
expect(await screen.findByRole('heading', { name: /Permissions/i })).toBeInTheDocument();
expect(screen.getByText(/Permissions control which tools AI clients can use/i)).toBeInTheDocument();
expect(screen.getByRole('link', { name: /Review Food MCP permissions/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food/permissions',
);
expect(screen.queryByText(/client_secret/i)).not.toBeInTheDocument();
```

- [ ] **Step 2: Run failing permission tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- permissions-overview-view.test.tsx
```

Expected result: fail because the current overview is catalog-entry oriented.

- [ ] **Step 3: Implement readable permission posture helpers**

Add helper functions that label connectors as:

- `No review needed`
- `Review recommended`
- `Denied tools present`
- `High-risk tools present`

When the overview has only catalog data, the helper should produce a conservative neutral label such
as `Review available tools`.

- [ ] **Step 4: Refactor permissions overview**

Render:

- A compact explanation.
- Summary cards for connectors with tools, high-risk visible tools when known, denied tools when
  known, and defaults in effect when known.
- Connector rows with one review action.

- [ ] **Step 5: Run permission overview verification**

Run:

```bash
pnpm --filter @pine-connect/web test -- permissions-overview-view.test.tsx customer-portal-view-model.test.ts
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected result: pass.

- [ ] **Step 6: Review and commit Task 4**

Record the required review block, then commit:

```bash
git add apps/web/src/components/permissions-overview-view.tsx apps/web/src/components/__tests__/permissions-overview-view.test.tsx apps/web/src/components/customer/customer-portal-view-model.ts apps/web/src/components/customer/customer-portal-view-model.test.ts apps/web/src/app/globals.css
git commit -m "feat: redesign customer permission overview"
```

## Task 5: Connector Detail And Permission Review Redesign

**Files:**
- Modify `apps/web/src/components/connector-detail-view.tsx`
- Modify `apps/web/src/components/connector-action-view.tsx`
- Modify `apps/web/src/components/__tests__/connector-detail-view.test.tsx`
- Modify `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- Modify `apps/web/src/app/globals.css`

- [ ] **Step 1: Add failing connector detail tests**

Assert:

```ts
expect(await screen.findByRole('heading', { name: /Food MCP/i })).toBeInTheDocument();
expect(screen.getByRole('link', { name: /Connect Food MCP/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food/connect',
);
expect(screen.getByRole('link', { name: /Review permissions/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food/permissions',
);
expect(screen.queryByText(/provider_oauth/i)).not.toBeInTheDocument();
```

- [ ] **Step 2: Add failing connector permission tests**

Assert that the permission screen shows readable grouped rows and that allow, deny, and use default
actions remain wired to existing API functions.

- [ ] **Step 3: Run failing detail/action tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-detail-view.test.tsx connector-action-view.test.tsx
```

Expected result: fail on new labels and grouping.

- [ ] **Step 4: Refactor connector detail page**

Keep existing data loading and mutation behavior. Render:

- One detail hero.
- Connection summary.
- Primary action row.
- Capability summary.
- Compact tool preview.

- [ ] **Step 5: Refactor permission review screen**

For `manage_permissions`, render tool permissions as grouped customer rows with readable source
labels. If mutations remain immediate, label each action as immediate and show the updated effective
permission after the API response.

- [ ] **Step 6: Run detail/action verification**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-detail-view.test.tsx connector-action-view.test.tsx
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected result: pass.

- [ ] **Step 7: Review and commit Task 5**

Record the required review block, then commit:

```bash
git add apps/web/src/components/connector-detail-view.tsx apps/web/src/components/connector-action-view.tsx apps/web/src/components/__tests__/connector-detail-view.test.tsx apps/web/src/components/__tests__/connector-action-view.test.tsx apps/web/src/app/globals.css
git commit -m "feat: redesign connector detail and permissions"
```

## Task 6: Agent-Entry Connection Flow

**Files:**
- Modify `apps/web/src/components/connector-action-view.tsx`
- Modify `apps/web/src/components/__tests__/connector-action-view.test.tsx`
- Modify `apps/web/src/app/globals.css`

- [ ] **Step 1: Add failing agent-entry tests**

Assert the connect action screen covers:

```ts
expect(await screen.findByRole('heading', { name: /Approve connector access/i })).toBeInTheDocument();
expect(screen.getByText(/This AI client is asking to connect/i)).toBeInTheDocument();
expect(screen.getByText(/Provider login required/i)).toBeInTheDocument();
expect(screen.getByRole('link', { name: /Back to connector/i })).toHaveAttribute(
  'href',
  '/connectors/swiggy/food',
);
```

Also test missing-link behavior:

```ts
expect(screen.getByText(/Start the connector action again/i)).toBeInTheDocument();
```

- [ ] **Step 2: Run failing agent-entry tests**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-action-view.test.tsx
```

Expected result: fail on the new agent-entry copy and layout.

- [ ] **Step 3: Refactor connect action layout**

Render:

- AI-client context when available from the consumed result.
- Connector identity.
- Permission intent summary.
- Provider OAuth explanation when `authType` is `oauth2`.
- Local completion explanation when `authType` is `none`.
- Missing, invalid, valid, completing, connected, and reconnect-required status panels.

- [ ] **Step 4: Run agent-entry verification**

Run:

```bash
pnpm --filter @pine-connect/web test -- connector-action-view.test.tsx
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
```

Expected result: pass.

- [ ] **Step 5: Review and commit Task 6**

Record the required review block, then commit:

```bash
git add apps/web/src/components/connector-action-view.tsx apps/web/src/components/__tests__/connector-action-view.test.tsx apps/web/src/app/globals.css
git commit -m "feat: redesign agent connector approval flow"
```

## Task 7: Responsive QA, Visual QA, And Docs

**Files:**
- Modify `docs/design/phase-6-visual-qa-checklist.md`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`

- [ ] **Step 1: Run full web verification**

Run:

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
pnpm smoke:phase6:design-system
pnpm smoke:phase6:shell-auth-theme
```

Expected result: pass.

- [ ] **Step 2: Run browser visual QA**

Start or reuse local services, then inspect:

- `http://localhost:3000/connectors`
- `http://localhost:3000/connected`
- `http://localhost:3000/permissions`
- `http://localhost:3000/connectors/<provider>/<mcp>`
- `http://localhost:3000/connectors/<provider>/<mcp>/connect`
- `http://localhost:3000/connectors/<provider>/<mcp>/permissions`

Check desktop and mobile widths. Confirm no horizontal scroll, no overlapping text, and no secret
data rendering.

- [ ] **Step 3: Update docs**

Update the visual QA checklist with the actual customer pages checked. Update the phase tracker and
Phase 6 roadmap to mark Slice 55 complete only after verification passes.

- [ ] **Step 4: Final no-secret and whitespace checks**

Run:

```bash
rg -n "token|secret|cookie|auth code|refresh|client_secret|endpointAuth|rawProvider" apps/web/src/components apps/web/src/app docs/design/phase-6-visual-qa-checklist.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md
git diff --check
```

Expected result: no unsafe rendering additions and no whitespace errors.

- [ ] **Step 5: Review and commit Task 7**

Record the required review block, then commit:

```bash
git add docs/design/phase-6-visual-qa-checklist.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md
git commit -m "docs: record slice 55 customer UI validation"
```

## Final Merge Gate

- [ ] Confirm `git status --short` is clean.
- [ ] Confirm all Task 7 verification commands passed.
- [ ] Merge the Slice 55 worktree branch to local `main`.
- [ ] Remove the Slice 55 worktree after merge.
- [ ] Keep default Keycloak active unless the user explicitly re-approves a custom Keycloak theme.

## Spec Coverage Self-Review

- Minimal landing dashboard: Task 2.
- All connectors with search and filters: Task 2.
- Connected connectors states: Task 3.
- Permission review overview: Task 4.
- Connector detail and permission review: Task 5.
- Agent-entry flow: Task 6.
- Empty/error/mobile states: Tasks 2 through 7.
- No-secret and UI-only security boundary: required per-task review block and Task 7 final scan.
