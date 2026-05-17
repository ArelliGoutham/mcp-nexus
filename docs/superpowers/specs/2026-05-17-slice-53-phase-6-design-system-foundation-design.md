# Slice 53 Phase 6 Design System Foundation Design

Status: draft for user review
Date: 2026-05-17
Phase: 6 UI/UX And Docs Modernization
Roadmap: `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
Design source: `docs/design/mcp-nexus-interface-design-system.md`
Prototype reference: `docs/design/mcp-nexus-design-prototype.html`

## Purpose

Slice 53 creates the reusable MCP Nexus design foundation used by later Phase 6 customer, admin,
auth, docs, and API-reference slices. It does not redesign full screens. It gives later slices a
stable token system, primitive component contract, visual QA checklist, and contract tests so UI work
does not drift back into the older green/lime Pine Connect styling.

## Problem

The current app styling grew screen-by-screen. It still contains Pine Connect-era `--pc-*` tokens,
large rounded shells, green/lime accents, inconsistent metadata sizing, and component-specific CSS
that makes later redesign work fragile. Before replacing customer and admin screens, Phase 6 needs a
small, explicit foundation that:

- names the approved MCP Nexus tokens,
- makes light/dark mode behavior deterministic,
- defines primitive UI contracts,
- keeps implementation route-neutral,
- avoids changing backend behavior,
- gives later slices a visual QA checklist.

## Goals

- Add a shared MCP Nexus token CSS module for product UI surfaces.
- Preserve existing screens while making the new token system available.
- Add reusable primitive components for buttons, icon buttons, avatars, chips, tabs, panels, fields,
  tables, toasts, drawers, and mobile bottom navigation.
- Add contract tests that fail when core tokens/primitives are missing or when forbidden old design
  choices leak into the new foundation.
- Add a Phase 6 visual QA checklist derived from the approved prototype.
- Add docs that explain how later Phase 6 slices should consume the foundation.

## Non-Goals

- Do not replace customer portal screens in this slice.
- Do not replace admin console screens in this slice.
- Do not implement Keycloak theme changes in this slice.
- Do not migrate Docusaurus to Markdoc in this slice.
- Do not add Scalar API reference in this slice.
- Do not change backend API contracts, RBAC, audit, masking, runtime policy, marketplace policy, or
  high-risk confirmation behavior.
- Do not add marketplace, SDK, payment, x402, embedded UI, or commercial runtime behavior.

## Proposed Architecture

### Token Layer

Create `apps/web/src/styles/mcp-nexus-tokens.css`.

Responsibilities:

- Define `--mn-*` semantic tokens from `docs/design/mcp-nexus-interface-design-system.md`.
- Define dark mode overrides under `[data-theme='dark']`.
- Define motion and focus tokens.
- Define a small compatibility shim where needed so old screens can keep rendering while new slices
  migrate to `--mn-*`.
- Avoid raw component styling. The token layer should be primitives-neutral.

The token layer must include at least:

- surface tokens,
- text tokens,
- border tokens,
- accent tokens,
- status tokens,
- code tokens,
- focus tokens,
- shadow tokens,
- font tokens,
- spacing tokens,
- radius tokens,
- z-index tokens,
- motion tokens,
- breakpoint custom media comments or documented breakpoint constants.

### Primitive Component Layer

Create `apps/web/src/components/mcp-nexus/primitives.tsx`.

Responsibilities:

- Export small, route-neutral React components.
- Avoid API calls, auth calls, local storage, routing logic, feature flags, and backend assumptions.
- Accept icons as `ReactNode` slots so later slices can use `lucide-react` icons without coupling the
  primitive package to a specific route.
- Use deterministic class names prefixed with `mn-`.
- Preserve accessibility basics: labels for icon buttons, aria-selected for tabs, role/label support
  for drawers/toasts, visible text for destructive actions, and keyboard-safe native controls.

Primitive exports:

- `MnButton`
- `MnIconButton`
- `MnAvatar`
- `MnChip`
- `MnTabs`
- `MnPanel`
- `MnField`
- `MnTable`
- `MnToast`
- `MnDrawer`
- `MnMobileBottomNav`

Create `apps/web/src/components/mcp-nexus/index.ts` to re-export public primitives.

Create `apps/web/src/styles/mcp-nexus-primitives.css`.

Responsibilities:

- Define primitive CSS using only `--mn-*` tokens.
- Keep desktop and mobile dimensions stable.
- Avoid nested-card styling.
- Define dark-mode hover/focus states.
- Convert table primitives to list-like blocks on narrow mobile widths.

### Contract Test Layer

Create `scripts/smoke/phase-6-design-system-contract.test.mjs`.

Responsibilities:

- Verify the token CSS contains required semantic token names.
- Verify dark mode overrides exist.
- Verify primitive exports exist.
- Verify primitive CSS uses `--mn-*` tokens and does not introduce old Pine Connect green/lime
  design tokens.
- Verify the visual QA checklist exists and references required viewport categories and light/dark
  states.

Add package script:

```json
"smoke:phase6:design-system": "node scripts/smoke/phase-6-design-system-contract.test.mjs"
```

### Documentation Layer

Create `docs/design/phase-6-visual-qa-checklist.md`.

Responsibilities:

- Translate the approved MCP Nexus prototype into a practical QA checklist.
- List required viewport checks.
- List required light/dark checks.
- List required primitive checks.
- List no-secrets and accessibility checks.
- State that Slice 53 does not approve screen replacement by itself.

## Component API Contract

### `MnButton`

Props:

```ts
type MnButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';
type MnButtonSize = 'sm' | 'md' | 'lg';

interface MnButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: MnButtonVariant;
  readonly size?: MnButtonSize;
  readonly leadingIcon?: React.ReactNode;
  readonly trailingIcon?: React.ReactNode;
  readonly fullWidth?: boolean;
}
```

Behavior:

- Defaults to `variant="primary"` and `size="md"`.
- Keeps width stable when disabled or loading text changes in later slices.
- Uses native `button` semantics.

### `MnIconButton`

Props:

```ts
interface MnIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly variant?: 'ghost' | 'secondary' | 'danger';
  readonly size?: 'sm' | 'md' | 'lg';
}
```

Behavior:

- Requires a visible accessible name through `aria-label={label}`.
- Uses square dimensions from token-backed CSS.

### `MnAvatar`

Props:

```ts
interface MnAvatarProps {
  readonly name: string;
  readonly imageUrl?: string;
  readonly size?: 'sm' | 'md' | 'lg';
}
```

Behavior:

- Uses initials fallback.
- Does not fetch or infer user data.

### `MnChip`

Props:

```ts
type MnChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

interface MnChipProps {
  readonly children: React.ReactNode;
  readonly tone?: MnChipTone;
  readonly dot?: boolean;
}
```

Behavior:

- Uses 12px metadata text.
- Supports optional dot centered vertically.

### `MnTabs`

Props:

```ts
interface MnTabItem {
  readonly id: string;
  readonly label: string;
  readonly href?: string;
  readonly icon?: React.ReactNode;
}

interface MnTabsProps {
  readonly items: readonly MnTabItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}
```

Behavior:

- Uses anchor elements when `href` is present.
- Uses `aria-current="page"` for active links.

### `MnPanel`

Props:

```ts
interface MnPanelProps {
  readonly children: React.ReactNode;
  readonly title?: string;
  readonly eyebrow?: string;
  readonly actions?: React.ReactNode;
}
```

Behavior:

- Provides a simple bordered panel, not nested card decoration.

### `MnField`

Props:

```ts
interface MnFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly children: React.ReactNode;
}
```

Behavior:

- Provides stable label, hint, and error slots.
- Does not own validation.

### `MnTable`

Props:

```ts
interface MnTableColumn<Row> {
  readonly key: string;
  readonly header: string;
  readonly render: (row: Row) => React.ReactNode;
}

interface MnTableProps<Row> {
  readonly columns: readonly MnTableColumn<Row>[];
  readonly rows: readonly Row[];
  readonly getRowKey: (row: Row) => string;
  readonly ariaLabel: string;
}
```

Behavior:

- Desktop renders a table.
- Mobile CSS converts rows to stacked blocks.
- Does not add sorting, filtering, or data fetching.

### `MnToast`

Props:

```ts
interface MnToastProps {
  readonly tone?: 'info' | 'success' | 'warning' | 'danger';
  readonly title: string;
  readonly children?: React.ReactNode;
}
```

Behavior:

- Uses `role="status"` for non-danger tones.
- Uses `role="alert"` for danger.

### `MnDrawer`

Props:

```ts
interface MnDrawerProps {
  readonly open: boolean;
  readonly title: string;
  readonly children: React.ReactNode;
  readonly footer?: React.ReactNode;
}
```

Behavior:

- Slice 53 provides static markup and classes only.
- Focus trapping and animated open/close behavior remain owned by later screen slices if needed.

### `MnMobileBottomNav`

Props:

```ts
interface MnMobileNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon?: React.ReactNode;
}

interface MnMobileBottomNavProps {
  readonly items: readonly MnMobileNavItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}
```

Behavior:

- Hidden by default on desktop through CSS.
- Visible on mobile breakpoints.
- Uses safe-area bottom padding.

## Security, Audit, And Observability

Audit eligibility: not applicable for runtime audit-event creation because Slice 53 creates UI
tokens, primitives, tests, and design QA documentation only.

Observability eligibility: not applicable for runtime logging/metrics because Slice 53 does not
change request handling, routing, provider calls, queues, rate limits, database behavior, or error
handling.

Security/masking requirements:

- Primitive props must not accept tokens, cookies, auth codes, API keys, provider payloads, or raw
  audit metadata as special fields.
- Docs and examples must not include production hostnames, real user identifiers, credentials, raw
  provider responses, raw prompts, or raw tool-call arguments.
- UI primitives must not imply client-side authorization. Later screens must keep server-side RBAC.

## Accessibility Requirements

- Every icon-only primitive requires an accessible label.
- Focus-visible states must be token-backed and visible in light and dark themes.
- Chip dots and status indicators must be centered.
- Tables must not squeeze unreadably below mobile breakpoints.
- Buttons and inputs must meet mobile touch-size targets.
- Color contrast must be checked for text, chips, focus rings, and disabled states.

## Acceptance Criteria

- `apps/web/src/styles/mcp-nexus-tokens.css` exists and defines the required `--mn-*` tokens.
- `apps/web/src/styles/mcp-nexus-primitives.css` exists and uses the `--mn-*` token system.
- `apps/web/src/components/mcp-nexus/primitives.tsx` exports every primitive listed in this spec.
- `apps/web/src/components/mcp-nexus/index.ts` re-exports the primitive API.
- `apps/web/src/app/globals.css` imports the MCP Nexus token and primitive CSS modules.
- `scripts/smoke/phase-6-design-system-contract.test.mjs` verifies the contract.
- `package.json` exposes `smoke:phase6:design-system`.
- `docs/design/phase-6-visual-qa-checklist.md` exists and references the prototype, required
  viewports, light/dark states, accessibility checks, and no-secrets checks.
- Focused and broad verification pass.

## Verification Commands

Focused:

```bash
node --test scripts/smoke/phase-6-design-system-contract.test.mjs
pnpm smoke:phase6:design-system
pnpm --filter @pine-connect/web test -- --run apps/web/src/components/mcp-nexus/primitives.test.tsx
```

Broad:

```bash
pnpm lint
pnpm typecheck
pnpm test
git diff --check
rg -n "token|refresh_token|authorization code|password|secret|payment credential|card number|raw payload|provider response body|raw prompt|raw tool" apps/web/src/components/mcp-nexus apps/web/src/styles docs/design/phase-6-visual-qa-checklist.md docs/superpowers/specs/2026-05-17-slice-53-phase-6-design-system-foundation-design.md docs/superpowers/plans/2026-05-17-slice-53-phase-6-design-system-foundation.md
```

Expected sensitive scan result: only boundary/prohibition language, never secret values.

## Residual Boundaries

- Screen replacement starts in Slice 54 and later.
- Keycloak theming starts in Slice 54.
- Customer UI redesign starts in Slice 55.
- Admin UI redesign starts in Slice 56.
- Docs platform migration starts in Slice 57.
- Scalar API reference starts in Slice 58.
- Visual release evidence is finalized in Slice 59.
