# Slice 99 Playground App UI Shell Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone MCP Nexus Playground UI shell that is the usable first screen, follows
the MCP Nexus app design language, and has no dependency on existing portal navigation.

**Architecture:** Keep Slice 99 inside `apps/playground` and consume only public exports from
`@pine-connect/playground`. The UI shell renders deterministic playground scenarios, MCP transcript
examples, policy decisions, and sanitized evidence summaries without calling live providers or
importing internals from `apps/api`, `apps/web`, `apps/docs`, or existing portal packages.

**Tech Stack:** Next.js app router, React server components, TypeScript, Vitest with Testing
Library, playground-local CSS, public `@pine-connect/playground` package exports, MCP Nexus design
tokens and app-shell patterns. Dockerfiles and container image definitions are out of scope.

---

## Source Requirements

- Follow `docs/engineering/agent-development-process.md` exactly for implementation, review, and
  completion reporting.
- Follow Phase 13 in `docs/product/2026-05-05-pine-connect-phase-tracker.md`.
- Follow `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`.
- Follow the Slice 99 entry in
  `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`.
- Use `docs/design/mcp-nexus-design-prototype.html` only as visual reference; do not import code
  or assets from existing portals.

## Scope

In scope:

- Replace the current starter page with a standalone technical workbench UI.
- Render the explicit panels:
  - scenario catalog;
  - actor/context selector;
  - connector/tool selector;
  - simulated AI-client transcript;
  - MCP JSON-RPC viewer;
  - policy decision trace;
  - evidence preview;
  - disabled state.
- Add or update tests in `apps/playground/src/app/page.test.tsx`.
- If the page becomes too large, split into playground-owned components under
  `apps/playground/src/components/`.
- Preserve the existing standalone app boundary and use playground-local styling.

Out of scope:

- Dockerfiles, container images, deployment manifests, or final production hostname work.
- Server routes, run persistence, evidence export APIs, sandbox execution, or live MCP execution.
- Links from existing customer, admin, developer, docs, or API portals into the playground.
- Imports from existing `apps/api`, `apps/web`, `apps/docs`, or docs packages into playground
  internals.
- Imports from existing portal navigation, shells, layouts, or route helpers.
- Production provider execution or raw provider payload display.

## File Ownership

Slice 99 implementation agents may modify only:

- `apps/playground/src/app/page.tsx`
- `apps/playground/src/app/page.test.tsx`
- `apps/playground/src/app/globals.css`
- `apps/playground/src/components/playground-workbench.tsx` if a split is needed
- `apps/playground/src/components/playground-workbench.test.tsx` if a component split is used
- `apps/playground/src/lib/playground-workbench-model.ts` if a view-model split is needed
- `apps/playground/src/lib/playground-workbench-model.test.ts` if a view-model split is used

Do not edit:

- `apps/api/**`
- `apps/web/**`
- `apps/docs/**`
- `packages/playground/**`
- `package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- Dockerfiles or deployment files
- Any Phase 13 roadmap, product, or tracker document during Slice 99 implementation

This plan file is the only file created by this spec-writing task.

## Architecture Boundaries

- `apps/playground` may import public exports from `@pine-connect/playground`.
- `apps/playground` must not import source files from `packages/playground/src/*` directly.
- `apps/playground` must not import from `apps/api`, `apps/web`, `apps/docs`, or existing portal
  shells/navigation/components.
- Existing portals must not link into the playground in this slice.
- The playground first screen must be self-contained and reachable through the playground app root.
- The page may remain a server component; do not introduce client state unless a tested interaction
  requires it.
- All displayed data must be deterministic, synthetic, and safe for screenshots and local evidence.

## UI/UX Standards

- The first screen is the playground workbench, not a landing page or marketing hero.
- Use MCP Nexus application design language: dark shell, compact top bar, logo mark treatment,
  technical panel density, restrained borders, cyan action/focus states, muted metadata labels, and
  clear denied/disabled states.
- Do not duplicate existing customer/admin/developer portal navigation.
- Do not add decorative gradients, orbs, marketing cards, or a new unrelated palette.
- Cards/panels should use 8px or similarly restrained radii unless preserving the existing
  playground shell style requires a small local exception.
- Buttons must have visible focus states, clear disabled styling, and accessible names.
- Status badges must distinguish simulation, sandbox, blocked, allowed, denied, confirmation, and
  disabled states without relying on color alone.
- The UI must make simulated versus sandbox execution visually obvious.
- Copy must not imply simulation success proves production readiness.

## Accessibility And Responsive Requirements

- Use semantic landmarks: one `main`, one top-level `h1`, named sections, and labelled controls.
- Use form controls for scenario, actor/context, connector, and tool selection, even if values are
  static in this slice.
- Associate labels with selects through `label` text or `aria-label`.
- Use `aria-live="polite"` for the disabled state or current run summary if it changes later.
- Use `aria-disabled` and native `disabled` where controls are unavailable.
- All interactive elements must be keyboard reachable and visible on focus.
- Desktop layout should support a dense multi-panel workbench.
- Tablet/mobile layout should collapse to a single column without horizontal scrolling at 320px.
- Preformatted JSON panels must wrap or scroll internally without overflowing the viewport.
- Text must not overlap or require viewport-width font scaling.

## Security And Data-Hygiene Review

Slice 99 is security-impacting because it displays simulated MCP, policy, and evidence data in the
browser. Completion requires:

- No raw prompts, raw MCP tool arguments, provider payloads, provider tokens, access tokens, refresh
  tokens, cookies, auth codes, passwords, API keys, private keys, database URLs, Redis URLs, or live
  endpoints in page markup, tests, CSS, snapshots, or comments.
- JSON-RPC examples must come from `@pine-connect/playground` sanitized public helpers.
- Evidence preview must be a bounded synthetic summary, not a real export.
- Disabled state must be visible when `PLAYGROUND_ENABLED=false`.
- Production execution must remain visually blocked when `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=false`.
- Browser storage must not be introduced in this slice.
- Network calls must not be introduced in this slice.
- No new dependencies.

Required completion statement:

```text
Security impact: applicable
Security compliance: passed
Security verification: reviewed Slice 99 UI markup, tests, CSS, and displayed fixture data for secret-bearing values; ran focused playground UI tests and grep boundary checks.
```

## SDK Impact Review

Slice 99 should not modify SDK packages or public MCP Nexus API contracts.

Required completion statement:

```text
SDK impact: not applicable because Slice 99 only renders the standalone playground UI from existing public playground package exports and does not change SDK packages, API routes, request/response schemas, auth headers, OAuth flows, connector flows, or documented SDK behavior.
```

If an implementation agent discovers a required SDK-impacting change, stop and create a new plan;
do not expand Slice 99.

## Audit And Observability Eligibility

Slice 99 does not add server routes, run creation, live API access, sandbox execution, audit writes,
logs, metrics, or traces.

Required completion statements:

```text
Audit eligibility: not applicable because Slice 99 renders deterministic local UI state and does not create playground runs, access real user/provider/registry/policy data, execute sandbox tools, export evidence, or mutate security-sensitive state.
Observability eligibility: not applicable because Slice 99 adds no request handling, MCP tool calls, provider routing, external calls, queues, cache/rate-limit behavior, retries, timeouts, or production allow/deny execution paths.
```

If later tasks add server calls or run state, those belong to Slice 100 or later.

## Subagent-Driven Process

Use `superpowers:subagent-driven-development` for implementation.

Recommended non-overlap task split:

- Subagent A owns `apps/playground/src/app/page.test.tsx` and defines failing UI coverage.
- Subagent B owns `apps/playground/src/lib/playground-workbench-model.ts` and
  `apps/playground/src/lib/playground-workbench-model.test.ts` if a view-model split is needed.
- Subagent C owns `apps/playground/src/components/playground-workbench.tsx` if a component split is
  needed.
- Subagent D owns `apps/playground/src/app/page.tsx` and `apps/playground/src/app/globals.css`.

Run these sequentially if they touch the same file. `page.test.tsx`, `page.tsx`, and
`globals.css` are shared integration files, so final integration must be sequential with a review
checkpoint before completion.

Every subagent must report:

- failing test command and expected failure;
- implementation files touched;
- focused passing verification;
- spec compliance;
- SDK impact;
- security review;
- audit/observability eligibility;
- architecture boundary review;
- residual risk.

## TDD Implementation Tasks

### Task 1: Expand Page-Level Tests For Required Panels

**Files:**

- Modify: `apps/playground/src/app/page.test.tsx`

- [ ] **Step 1: Add failing tests for the required workbench panels**

Add these tests to `apps/playground/src/app/page.test.tsx` after the existing disabled default state
test. Keep the existing environment setup.

```tsx
it('renders every required standalone playground panel', () => {
  render(<PlaygroundHomePage />);

  expect(screen.getByRole('region', { name: /scenario catalog/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /actor and context/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /connector and tool/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /simulated ai-client transcript/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /mcp json-rpc viewer/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /policy decision trace/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /evidence preview/i })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: /playground disabled state/i })).toBeInTheDocument();
});

it('renders scenario, actor, connector, and tool selectors as labelled controls', () => {
  render(<PlaygroundHomePage />);

  expect(screen.getByLabelText(/scenario/i)).toHaveValue('allowed-tools-call');
  expect(screen.getByLabelText(/actor context/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/connector/i)).toHaveValue('mock_records_connector');
  expect(screen.getByLabelText(/tool/i)).toHaveValue('mock_record.search');
});
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- page.test.tsx
```

Expected: FAIL because the current page does not expose all named workbench panel regions or
labelled selectors.

### Task 2: Add Tests For Simulation State, JSON-RPC, Policy Trace, Evidence, And Boundaries

**Files:**

- Modify: `apps/playground/src/app/page.test.tsx`

- [ ] **Step 1: Add failing tests for safe rendered content and boundary expectations**

Add these tests to `apps/playground/src/app/page.test.tsx`.

```tsx
it('renders simulated transcript, json-rpc, policy trace, and sanitized evidence without secrets', () => {
  render(<PlaygroundHomePage />);

  expect(screen.getByText(/Generic MCP client/i)).toBeInTheDocument();
  expect(screen.getByText(/"jsonrpc": "2.0"/i)).toBeInTheDocument();
  expect(screen.getByText(/permission_and_scope_allowed/i)).toBeInTheDocument();
  expect(screen.getByText(/Synthetic evidence preview/i)).toBeInTheDocument();
  expect(screen.getByText(/raw prompts/i)).toBeInTheDocument();

  const renderedText = document.body.textContent ?? '';
  expect(renderedText).not.toMatch(/Bearer\s+/i);
  expect(renderedText).not.toMatch(/refresh[_-]?token/i);
  expect(renderedText).not.toMatch(/access[_-]?token/i);
  expect(renderedText).not.toMatch(/api[_-]?key/i);
  expect(renderedText).not.toMatch(/set-cookie|cookie:/i);
  expect(renderedText).not.toMatch(/postgres(?:ql)?:\/\//i);
  expect(renderedText).not.toMatch(/redis(?:s)?:\/\//i);
});

it('keeps the playground disabled and production-blocked states visible', () => {
  render(<PlaygroundHomePage />);

  expect(screen.getByText(/Playground disabled/i)).toBeInTheDocument();
  expect(screen.getByText(/Set PLAYGROUND_ENABLED=true/i)).toBeInTheDocument();
  expect(screen.getByText(/Production execution blocked/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /run simulation/i })).toBeDisabled();
  expect(screen.getByRole('button', { name: /export preview/i })).toBeDisabled();
});

it('does not render links to existing portals from the playground shell', () => {
  render(<PlaygroundHomePage />);

  const hrefs = Array.from(document.querySelectorAll('a')).map((link) => link.getAttribute('href'));
  expect(hrefs).toEqual(['/']);
  expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /developer/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /^docs$/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /connectors portal/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- page.test.tsx
```

Expected: FAIL because the current starter shell does not render the transcript, JSON-RPC viewer,
policy trace, evidence preview, disabled action states, or portal-link boundary coverage.

### Task 3: Optional View-Model Split For Deterministic Display Data

**Files:**

- Create if needed: `apps/playground/src/lib/playground-workbench-model.ts`
- Create if needed: `apps/playground/src/lib/playground-workbench-model.test.ts`
- Modify if created: `apps/playground/src/app/page.tsx`

Use this split if `page.tsx` would otherwise mix domain selection, evidence summaries, and JSX.
Skip this task only if the implementation stays readable in `page.tsx`.

- [ ] **Step 1: Write failing model tests if the split is used**

Create `apps/playground/src/lib/playground-workbench-model.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { createPlaygroundWorkbenchModel } from './playground-workbench-model.js';

describe('createPlaygroundWorkbenchModel', () => {
  it('returns deterministic safe workbench defaults', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: false,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });

    expect(model.selectedScenarioId).toBe('allowed-tools-call');
    expect(model.connector.id).toBe('mock_records_connector');
    expect(model.tool.name).toBe('mock_record.search');
    expect(model.disabledState.enabled).toBe(false);
    expect(model.productionExecutionLabel).toBe('Production execution blocked');
    expect(model.evidencePreview.title).toBe('Synthetic evidence preview');
  });

  it('keeps model text free of secret-bearing values', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: false,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });

    expect(JSON.stringify(model)).not.toMatch(/Bearer\s+|refresh[_-]?token|access[_-]?token|api[_-]?key|cookie|postgres(?:ql)?:\/\/|redis(?:s)?:\/\//i);
  });
});
```

- [ ] **Step 2: Run the model test and confirm it fails**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-workbench-model.test.ts
```

Expected: FAIL because the model module does not exist.

- [ ] **Step 3: Implement the smallest model**

Create `apps/playground/src/lib/playground-workbench-model.ts` with data derived from public
`@pine-connect/playground` exports only. Keep all values synthetic.

```ts
import {
  createPlaygroundMcpConversationExample,
  playgroundScenarios,
  simulatePlaygroundPolicyDecision,
} from '@pine-connect/playground';

type ModelInput = {
  enabled: boolean;
  executionMode: 'simulation' | 'sandbox';
  allowProductionExecution: boolean;
};

export const createPlaygroundWorkbenchModel = (input: ModelInput) => {
  const scenario = playgroundScenarios.find((item) => item.id === 'allowed-tools-call') ?? playgroundScenarios[0];
  const transcript = createPlaygroundMcpConversationExample('generic_mcp_client');
  const connector = {
    id: 'mock_records_connector',
    label: 'Mock records connector',
    connectionState: 'connected' as const,
  };
  const tool = {
    name: 'mock_record.search',
    label: 'Search synthetic records',
    riskLevel: 'low' as const,
  };
  const decision = simulatePlaygroundPolicyDecision({
    playgroundEnabled: input.enabled,
    executionMode: input.executionMode,
    allowProductionExecution: input.allowProductionExecution,
    actor: {
      id: 'synthetic_actor',
      role: 'workspace_user',
      grantedPermissions: ['mock_record.read'],
      grantedProviderScopes: ['mock.read'],
    },
    connector: {
      id: connector.id,
      killSwitchState: 'inactive',
      connectionState: 'connected',
    },
    tool: {
      name: tool.name,
      requiredPermission: 'mock_record.read',
      requiredProviderScopes: ['mock.read'],
      riskLevel: tool.riskLevel,
    },
    runtime: {
      requestedExecutionEnvironment: 'simulation',
      rateLimitState: 'available',
      confirmationState: 'not_required',
    },
    request: {
      scenarioId: scenario.id,
      requestLabel: 'synthetic_preview_request',
      argumentsProfile: 'synthetic_low_risk_lookup',
    },
  });

  return {
    selectedScenarioId: scenario.id,
    scenario,
    actorContext: scenario.actor,
    environmentContext: scenario.environment,
    connector,
    tool,
    transcript,
    decision,
    disabledState: {
      enabled: input.enabled,
      label: input.enabled ? 'Playground enabled' : 'Playground disabled',
      detail: input.enabled
        ? 'Simulation controls are available for synthetic playground scenarios.'
        : 'Set PLAYGROUND_ENABLED=true to enable interactive playground controls.',
    },
    productionExecutionLabel: input.allowProductionExecution
      ? 'Production execution allowed'
      : 'Production execution blocked',
    evidencePreview: {
      title: 'Synthetic evidence preview',
      summary:
        'Preview includes scenario id, client profile, policy reason code, and sanitized trace count. It excludes raw prompts, raw tool arguments, provider payloads, tokens, and cookies.',
    },
  };
};
```

- [ ] **Step 4: Run the model test and confirm it passes**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-workbench-model.test.ts
```

Expected: PASS.

### Task 4: Implement The Workbench UI Shell

**Files:**

- Modify: `apps/playground/src/app/page.tsx`
- Create if needed: `apps/playground/src/components/playground-workbench.tsx`

- [ ] **Step 1: Implement the minimum UI that satisfies the page tests**

Keep `export const dynamic = 'force-dynamic';`. Load runtime config from
`@pine-connect/playground`. Render only playground-owned shell markup.

If keeping the UI in `page.tsx`, structure it like this:

```tsx
import {
  createPlaygroundMcpConversationExample,
  loadPlaygroundRuntimeConfig,
  playgroundScenarios,
  simulatePlaygroundPolicyDecision,
} from '@pine-connect/playground';

export const dynamic = 'force-dynamic';

export default function PlaygroundHomePage() {
  const config = loadPlaygroundRuntimeConfig();
  const scenario = playgroundScenarios.find((item) => item.id === 'allowed-tools-call') ?? playgroundScenarios[0];
  const transcript = createPlaygroundMcpConversationExample('generic_mcp_client');
  const decision = simulatePlaygroundPolicyDecision({
    playgroundEnabled: config.enabled,
    executionMode: config.executionMode,
    allowProductionExecution: config.allowProductionExecution,
    actor: {
      id: 'synthetic_actor',
      role: 'workspace_user',
      grantedPermissions: ['mock_record.read'],
      grantedProviderScopes: ['mock.read'],
    },
    connector: {
      id: 'mock_records_connector',
      killSwitchState: 'inactive',
      connectionState: 'connected',
    },
    tool: {
      name: 'mock_record.search',
      requiredPermission: 'mock_record.read',
      requiredProviderScopes: ['mock.read'],
      riskLevel: 'low',
    },
    runtime: {
      requestedExecutionEnvironment: 'simulation',
      rateLimitState: 'available',
      confirmationState: 'not_required',
    },
    request: {
      scenarioId: scenario.id,
      requestLabel: 'synthetic_preview_request',
      argumentsProfile: 'synthetic_low_risk_lookup',
    },
  });
  const disabled = !config.enabled;

  return (
    <main className="playground-shell">
      <header className="playground-topbar">
        <a className="playground-brand" href="/" aria-label="MCP Nexus Playground home">
          <span className="playground-brand-mark">MN</span>
          <span>MCP Nexus Playground</span>
        </a>
        <span className="playground-account-pill">Standalone simulation service</span>
      </header>

      <section className="playground-workbench" aria-labelledby="playground-title">
        <div className="playground-titlebar">
          <p className="playground-eyebrow">MCP Nexus Playground</p>
          <h1 id="playground-title">MCP simulation workbench</h1>
          <p className="playground-copy">
            Simulate client transcripts, connector policy decisions, and sanitized evidence without
            linking to existing portals or running production providers.
          </p>
        </div>

        <section className="playground-panel" role="region" aria-label="Playground disabled state" aria-live="polite">
          <p className="playground-panel-kicker">Access state</p>
          <h2>{disabled ? 'Playground disabled' : 'Playground enabled'}</h2>
          <p>
            {disabled
              ? 'Set PLAYGROUND_ENABLED=true to enable interactive playground controls.'
              : 'Synthetic simulation controls are available.'}
          </p>
          <p className="playground-status-pill">{config.allowProductionExecution ? 'Production execution allowed' : 'Production execution blocked'}</p>
        </section>

        <section className="playground-panel" role="region" aria-label="Scenario catalog">
          <label htmlFor="playground-scenario">Scenario</label>
          <select id="playground-scenario" defaultValue={scenario.id} disabled={disabled}>
            {playgroundScenarios.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <p>{scenario.summary}</p>
        </section>

        <section className="playground-panel" role="region" aria-label="Actor and context">
          <label htmlFor="playground-actor-context">Actor context</label>
          <select id="playground-actor-context" defaultValue={scenario.actor.id} disabled={disabled}>
            <option value={scenario.actor.id}>{scenario.actor.role} - {scenario.actor.permissionPosture}</option>
          </select>
          <dl>
            <dt>Environment</dt>
            <dd>{scenario.environment.mode}</dd>
            <dt>Provider</dt>
            <dd>{scenario.environment.providerProfile}</dd>
          </dl>
        </section>

        <section className="playground-panel" role="region" aria-label="Connector and tool">
          <label htmlFor="playground-connector">Connector</label>
          <select id="playground-connector" defaultValue="mock_records_connector" disabled={disabled}>
            <option value="mock_records_connector">Mock records connector</option>
          </select>
          <label htmlFor="playground-tool">Tool</label>
          <select id="playground-tool" defaultValue="mock_record.search" disabled={disabled}>
            <option value="mock_record.search">mock_record.search</option>
          </select>
        </section>

        <section className="playground-panel" role="region" aria-label="Simulated AI-client transcript">
          <h2>Simulated AI-client transcript</h2>
          <p>{transcript.profile.label}</p>
          <ol>
            {transcript.messages.map((message) => (
              <li key={message.id}>{message.label}</li>
            ))}
          </ol>
        </section>

        <section className="playground-panel" role="region" aria-label="MCP JSON-RPC viewer">
          <h2>MCP JSON-RPC viewer</h2>
          <pre>{JSON.stringify(transcript.messages[0]?.message ?? {}, null, 2)}</pre>
        </section>

        <section className="playground-panel" role="region" aria-label="Policy decision trace">
          <h2>Policy decision trace</h2>
          <p>{decision.reasonCode}</p>
          <ol>
            {decision.trace.map((step) => (
              <li key={step.id}>{step.gate}: {step.outcome}</li>
            ))}
          </ol>
        </section>

        <section className="playground-panel" role="region" aria-label="Evidence preview">
          <h2>Synthetic evidence preview</h2>
          <p>
            Preview includes scenario id, client profile, policy reason code, and sanitized trace
            count. It excludes raw prompts, raw tool arguments, provider payloads, tokens, and
            cookies.
          </p>
          <button type="button" disabled={disabled}>Export preview</button>
        </section>

        <div className="playground-actions" aria-label="Playground actions">
          <button type="button" disabled={disabled}>Run simulation</button>
        </div>
      </section>
    </main>
  );
}
```

- [ ] **Step 2: Run the page tests**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- page.test.tsx
```

Expected: PASS after markup and accessible names match the tests.

### Task 5: Apply MCP Nexus Playground Styling

**Files:**

- Modify: `apps/playground/src/app/globals.css`

- [ ] **Step 1: Update CSS after tests protect required markup**

Keep existing tokens where possible. Add responsive workbench rules for panels, controls, status
badges, and JSON viewers. Required styling properties:

```css
.playground-workbench {
  display: grid;
  grid-template-columns: minmax(280px, 0.75fr) minmax(420px, 1.25fr);
  gap: 16px;
  width: min(1440px, calc(100% - 48px));
  margin: 24px auto;
}

.playground-titlebar,
.playground-panel {
  border: 1px solid var(--playground-border);
  border-radius: 8px;
  background: linear-gradient(180deg, #111827, var(--playground-panel));
  box-shadow: var(--playground-shadow);
}

.playground-titlebar {
  grid-column: 1 / -1;
  padding: 24px;
}

.playground-panel {
  min-width: 0;
  padding: 18px;
}

.playground-panel label {
  display: block;
  margin: 12px 0 6px;
  color: var(--playground-muted);
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
}

.playground-panel select,
.playground-panel button {
  width: 100%;
  min-height: 40px;
  border: 1px solid var(--playground-border);
  border-radius: 6px;
  color: var(--playground-text);
  background: #0f172a;
  font: inherit;
}

.playground-panel select:disabled,
.playground-panel button:disabled {
  cursor: not-allowed;
  opacity: 0.62;
}

.playground-status-pill {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--playground-accent-border);
  border-radius: 999px;
  color: var(--playground-accent);
  background: var(--playground-accent-soft);
  font-size: 12px;
  font-weight: 760;
}

.playground-panel pre {
  max-height: 360px;
  overflow: auto;
  padding: 14px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 6px;
  background: #020617;
  color: #d1e9ff;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 900px) {
  .playground-topbar {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
    padding: 14px 18px;
  }

  .playground-workbench {
    grid-template-columns: 1fr;
    width: min(100% - 28px, 720px);
  }
}
```

Adjust class names to the final markup. Preserve focus-visible styling and `letter-spacing: 0`.

- [ ] **Step 2: Run focused tests after CSS changes**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- page.test.tsx
```

Expected: PASS.

### Task 6: Boundary, Security, And Quality Verification

**Files:**

- No new files unless a previous task used optional splits.

- [ ] **Step 1: Run focused playground app checks**

Run:

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
```

Expected: all pass.

- [ ] **Step 2: Run import-boundary checks**

Run:

```bash
rg -n "from ['\\\"](@pine-connect/(api|web|docs)|\\.\\./\\.\\./api|\\.\\./\\.\\./web|\\.\\./\\.\\./docs|apps/api|apps/web|apps/docs)" apps/playground/src || true
rg -n "playground" apps/api apps/web apps/docs || true
```

Expected: no forbidden imports from existing API/web/docs packages into playground internals, and
no new links from existing portals into the playground.

- [ ] **Step 3: Run secret-hygiene checks for Slice 99 files**

Run:

```bash
rg -n "Bearer |refresh[_-]?token|access[_-]?token|api[_-]?key|set-cookie|cookie:|postgres(?:ql)?://|redis(?:s)?://|-----BEGIN .*PRIVATE KEY-----|raw[_-]?prompt|raw[_-]?tool|raw[_-]?provider" apps/playground/src/app/page.tsx apps/playground/src/app/page.test.tsx apps/playground/src/app/globals.css apps/playground/src/components apps/playground/src/lib || true
```

Expected: no secret-bearing fixture data. Mentions in tests that assert absence are acceptable only
when they are regex checks and do not include real values.

- [ ] **Step 4: Confirm Dockerfiles remain out of scope**

Run:

```bash
find apps/playground -maxdepth 2 -iname '*dockerfile*' -o -name 'Dockerfile'
```

Expected: no output.

- [ ] **Step 5: Run final repository whitespace verification**

Run:

```bash
git diff --check
```

Expected: no output.

## Completion Checklist

- [ ] `apps/playground/src/app/page.test.tsx` covers all explicit panels.
- [ ] `apps/playground/src/app/page.test.tsx` covers disabled default state.
- [ ] `apps/playground/src/app/page.test.tsx` covers labelled selectors.
- [ ] `apps/playground/src/app/page.test.tsx` covers safe JSON-RPC, policy trace, and evidence
      preview rendering.
- [ ] UI shell has no existing portal navigation imports or links.
- [ ] Existing portals have no new links into playground.
- [ ] No imports from existing API/web/docs packages into playground internals.
- [ ] Dockerfiles remain out of scope and are not created.
- [ ] Security/data-hygiene review is complete.
- [ ] SDK impact review is complete.
- [ ] Audit/observability eligibility review is complete.
- [ ] Responsive and accessibility review is complete.
- [ ] Final verification commands pass.

## Final Verification Commands

Run before claiming Slice 99 complete:

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
rg -n "from ['\\\"](@pine-connect/(api|web|docs)|\\.\\./\\.\\./api|\\.\\./\\.\\./web|\\.\\./\\.\\./docs|apps/api|apps/web|apps/docs)" apps/playground/src || true
rg -n "playground" apps/api apps/web apps/docs || true
find apps/playground -maxdepth 2 -iname '*dockerfile*' -o -name 'Dockerfile'
git diff --check
```

Completion report must include changed files, commands run, security review result, SDK impact
result, audit/observability eligibility result, and residual risks.
