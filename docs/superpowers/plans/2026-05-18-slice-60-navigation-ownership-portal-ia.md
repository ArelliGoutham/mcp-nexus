# Slice 60 Navigation Ownership And Portal IA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. This slice
> must follow `docs/engineering/agent-development-process.md`. Steps use checkbox (`- [ ]`) syntax
> for tracking.

**Goal:** Ensure customer, admin, and developer route navigation appears in one primary desktop
navigation region, while global session/status actions remain available without duplicating side
navigation.

**Architecture:** Keep navigation de-duplication in the shared MCP Nexus product shell so each
portal can pass its existing route lists without hand-filtering every page. Portal-specific shell
tests assert top/side ownership boundaries, while page tests assert the user can still reach the
primary routes.

**Tech Stack:** Next.js/React, shared MCP Nexus shell primitives, Vitest, Testing Library, TypeScript.

**Status:** Implemented

---

## Product Requirements

- Desktop route navigation must not duplicate between top navigation and side navigation.
- Side navigation owns customer workspace routes, admin management routes, and developer workspace
  routes whenever it is present.
- Top navigation may keep actions/routes that are not represented in the side navigation, such as a
  global activity route or future cross-surface actions.
- Mobile navigation remains intentionally duplicated where needed because it is the mobile primary
  navigation, not a second desktop navigation.
- No route should regress to hash anchors when it represents a separate page.
- The implementation must not change backend authorization, RBAC, audit, masking, or runtime policy.

## Files

- Modify: `apps/web/src/components/mcp-nexus/product-shell.tsx`
- Modify: `apps/web/src/components/developer/developer-shell.tsx`
- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify: `apps/web/src/components/developer/developer-shell.test.tsx`
- Modify: `apps/web/src/components/__tests__/user-portal-shell.test.tsx`
- Modify: `apps/web/src/components/admin/admin-access-state.test.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`
- Modify: `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Modify: `apps/web/src/app/page.test.tsx`

## Task 1: Protect Shared Shell De-Duplication

**Files:**

- Modify: `apps/web/src/components/mcp-nexus/product-shell.tsx`
- Modify: `apps/web/src/components/developer/developer-shell.tsx`
- Test through portal shell/page tests listed in Tasks 2-4.

- [x] **Step 1: Add top-navigation filtering in the shared shell**

Add this calculation after `signOutHref` is resolved:

```ts
const sidebarNavigationIds = new Set(sidebarNavigation.map((item) => item.id));
const sidebarNavigationHrefs = new Set(sidebarNavigation.map((item) => item.href));
const uniqueTopNavigation = navigation.filter(
  (item) => !sidebarNavigationIds.has(item.id) && !sidebarNavigationHrefs.has(item.href),
);
```

- [x] **Step 2: Render top tabs only when they contain non-sidebar items**

Replace the unconditional `<MnTabs />` with:

```tsx
{uniqueTopNavigation.length === 0 ? null : (
  <MnTabs
    activeId={activeId}
    ariaLabel={topNavigationLabel}
    items={uniqueTopNavigation.map((item) => ({
      href: item.href,
      icon: item.icon,
      id: item.id,
      label: item.label,
    }))}
  />
)}
```

- [x] **Step 3: Run focused shell tests after Tasks 2-4 exist**

Before running the tests, confirm every portal that expects shared navigation behavior is using
`McpNexusProductShell`. If `DeveloperShell` still renders a custom `pc-topnav`, replace it with the
shared shell:

```tsx
return (
  <McpNexusProductShell
    activeId={activeSection}
    brandHref="/developer"
    brandLabel="MCP Nexus Developer"
    mobileNavigation={mobileNavigation}
    mobileNavigationLabel="Developer mobile navigation"
    navigation={topNavigation}
    profile={profile}
    sidebarNavigation={sidebarNavigation}
    sidebarNavigationLabel="Developer workspace links"
    sidebarTitle="MCP Nexus Developer"
    topActions={<MnChip>Provider workspace</MnChip>}
    topNavigationLabel="Developer sections"
    variant="developer"
    workspaceLabel="Developer onboarding workspace"
  >
    {children}
  </McpNexusProductShell>
);
```

- [x] **Step 4: Run focused shell tests after Tasks 2-4 exist**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run \
  src/components/admin/admin-shell.test.tsx \
  src/components/developer/developer-shell.test.tsx \
  src/components/__tests__/user-portal-shell.test.tsx
```

Expected: all selected tests pass.

## Task 2: Update Admin And Developer Shell Tests

**Files:**

- Modify: `apps/web/src/components/admin/admin-shell.test.tsx`
- Modify: `apps/web/src/components/developer/developer-shell.test.tsx`
- Modify: `apps/web/src/components/admin/admin-access-state.test.tsx`
- Modify: `apps/web/src/components/admin/admin-registry-overview.test.tsx`

- [x] **Step 1: Assert admin route tabs are not duplicated**

In `admin-shell.test.tsx`, replace expectations that route links exist in `Admin sections` with:

```ts
expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull();
```

Then assert the side navigation still exposes the route links:

```ts
const sidebar = screen.getByRole('navigation', { name: 'Admin management links' });
expect(within(sidebar).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/admin');
expect(within(sidebar).getByRole('link', { name: 'Providers' })).toHaveAttribute(
  'href',
  '/admin/providers',
);
```

- [x] **Step 2: Assert developer route tabs are not duplicated**

In `developer-shell.test.tsx`, replace expectations that route links exist in `Developer sections`
with:

```ts
expect(screen.queryByRole('navigation', { name: 'Developer sections' })).toBeNull();
```

Then assert the side navigation still exposes developer routes:

```ts
const sidebar = screen.getByRole('navigation', { name: 'Developer workspace links' });
expect(within(sidebar).getByRole('link', { name: 'Overview' })).toHaveAttribute(
  'href',
  '/developer',
);
expect(within(sidebar).getByRole('link', { name: 'Submissions' })).toHaveAttribute(
  'href',
  '/developer/submissions',
);
```

- [x] **Step 3: Update admin access-state and registry tests**

In admin access-state tests, query the side navigation:

```ts
const sidebar = screen.getByRole('navigation', { name: 'Admin management links' });
expect(within(sidebar).getByRole('link', { name: 'Audit' })).toHaveAttribute(
  'aria-current',
  'page',
);
```

In registry overview tests, use `Admin management links` when asserting the operations link:

```ts
within(screen.getByRole('navigation', { name: 'Admin management links' })).getByRole('link', {
  name: 'Operations',
});
```

- [x] **Step 4: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run \
  src/components/admin/admin-shell.test.tsx \
  src/components/developer/developer-shell.test.tsx \
  src/components/admin/admin-access-state.test.tsx \
  src/components/admin/admin-registry-overview.test.tsx
```

Expected: all selected tests pass.

## Task 3: Update Customer Shell And Page Tests

**Files:**

- Modify: `apps/web/src/components/__tests__/user-portal-shell.test.tsx`
- Modify: `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Modify: `apps/web/src/app/page.test.tsx`

- [x] **Step 1: Assert customer route links are side-nav owned**

In `user-portal-shell.test.tsx`, assert marketplace is no longer duplicated in the top bar:

```ts
expect(screen.getAllByRole('link', { name: /Marketplace/u })).toHaveLength(2);
const topNav = screen.getByRole('navigation', { name: 'Customer sections' });
expect(within(topNav).queryByRole('link', { name: 'Marketplace' })).toBeNull();
expect(within(topNav).getByRole('link', { name: 'Activity' })).toHaveAttribute(
  'href',
  '/activity',
);
```

- [x] **Step 2: Assert connector catalog side nav owns account and permission routes**

In `connector-catalog-view.test.tsx`, assert top nav does not contain duplicated side-nav routes:

```ts
const customerNav = screen.getByRole('navigation', { name: 'Customer sections' });
expect(within(customerNav).queryByRole('link', { name: 'Permissions' })).toBeNull();
expect(within(customerNav).queryByRole('link', { name: 'Account' })).toBeNull();
```

Then assert the side nav still has the links:

```ts
const sidebar = screen.getByRole('navigation', { name: 'Workspace' });
expect(within(sidebar).getByRole('link', { name: 'Workspace permissions' })).toHaveAttribute(
  'href',
  '/permissions',
);
expect(within(sidebar).getByRole('link', { name: 'Workspace account' })).toHaveAttribute(
  'href',
  '/account',
);
```

- [x] **Step 3: Update home page route reachability expectation**

In `page.test.tsx`, assert home uses the workspace side navigation for connector access:

```ts
const sidebar = screen.getByRole('navigation', { name: 'Workspace' });
expect(within(sidebar).getByRole('link', { name: 'Workspace connector catalog' })).toHaveAttribute(
  'href',
  '/connectors',
);
```

- [x] **Step 4: Run focused tests**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run \
  src/components/__tests__/user-portal-shell.test.tsx \
  src/components/__tests__/connector-catalog-view.test.tsx \
  src/app/page.test.tsx
```

Expected: all selected tests pass.

## Task 4: Verification And Compliance Review

**Files:**

- Verify: all modified files from Tasks 1-3.

- [x] **Step 1: Run full focused slice test set**

Run:

```bash
pnpm --filter @pine-connect/web exec vitest run \
  src/components/admin/admin-shell.test.tsx \
  src/components/developer/developer-shell.test.tsx \
  src/components/__tests__/user-portal-shell.test.tsx \
  src/components/admin/admin-access-state.test.tsx \
  src/components/__tests__/connector-catalog-view.test.tsx \
  src/app/page.test.tsx \
  src/components/admin/admin-registry-overview.test.tsx
```

Expected: all selected tests pass.

- [x] **Step 2: Run typecheck**

Run:

```bash
pnpm --filter @pine-connect/web typecheck
```

Expected: TypeScript exits cleanly.

- [x] **Step 3: Run diff hygiene**

Run:

```bash
git diff --check
```

Expected: no whitespace errors.

- [x] **Step 4: Compliance review**

Record in final notes:

```text
Spec compliance: passed
Audit eligibility: not applicable because navigation ownership does not change auth, registry,
runtime, provider, permission, tool-call, or admin mutation behavior.
Audit compliance: not applicable
Observability eligibility: not applicable because this only changes static navigation rendering and
tests, not request handling, external calls, queues, caches, policy decisions, or error handling.
Observability compliance: not applicable
Code quality: passed; shared shell owns generic top-nav de-duplication instead of portal-specific
hand filtering.
```

- [x] **Step 5: Commit**

Run:

```bash
git add \
  apps/web/src/components/mcp-nexus/product-shell.tsx \
  apps/web/src/components/developer/developer-shell.tsx \
  apps/web/src/components/admin/admin-shell.test.tsx \
  apps/web/src/components/developer/developer-shell.test.tsx \
  apps/web/src/components/__tests__/user-portal-shell.test.tsx \
  apps/web/src/components/admin/admin-access-state.test.tsx \
  apps/web/src/components/admin/admin-registry-overview.test.tsx \
  apps/web/src/components/__tests__/connector-catalog-view.test.tsx \
  apps/web/src/app/page.test.tsx
git commit -m "Deduplicate portal route navigation"
```

Expected: a focused commit containing only Slice 60 navigation ownership changes.

## Slice Completion Notes

This slice is complete when:

- Route links are not duplicated between desktop top nav and side nav.
- Tests assert customer, admin, and developer ownership boundaries.
- Focused tests and typecheck pass.
- The final response includes spec compliance, audit/observability eligibility, code quality, and
  verification results.
