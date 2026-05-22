# Slice 98 Permission And Runtime Safety Simulator Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. This slice touches shared package type and export
> files, so implementation must run sequentially through scoped subagents. Steps use checkbox
> (`- [ ]`) syntax for tracking. Do not commit unless the user explicitly asks for a commit.

**Goal:** Build a deterministic, sanitized permission and runtime safety simulator for the Phase 13
Playground package that evaluates allow, deny, confirmation, rate-limit, kill-switch, reconnect,
disabled-playground, and production-blocked decisions without invoking the real gateway or any
external system.

**Architecture:** `packages/playground` owns pure TypeScript policy simulation for synthetic
playground inputs and evidence-safe decision traces. The simulator uses local constants and typed
inputs only, exports through `packages/playground/src/index.ts`, and must not call APIs, SDKs,
browsers, databases, Redis, OAuth providers, KMS, queues, Docker, HTTP, environment variables,
time, randomness, process metadata, or host metadata.

**Tech Stack:** TypeScript, Vitest, pnpm workspace scripts, existing `packages/playground` safe JSON
types and sanitizer helpers, deterministic in-memory fixtures, and no runtime infrastructure.

---

## Process References

- [ ] Read and follow `docs/engineering/agent-development-process.md` before implementation.
- [ ] Read the Phase 13 product spec:
      `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`.
- [ ] Read the Phase 13 roadmap:
      `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`.
- [ ] Read the preceding MCP simulator plan:
      `docs/superpowers/plans/2026-05-22-slice-97-mcp-client-simulator.md`.
- [ ] Read current playground package context:
      - `packages/playground/src/types.ts`
      - `packages/playground/src/index.ts`
      - `packages/playground/src/scenarios.ts`
      - `packages/playground/src/mcp-client-simulator.ts`

## Scope

In scope:

- [ ] Define `PlaygroundPolicyInput`.
- [ ] Define `PlaygroundPolicyDecision`.
- [ ] Define narrow supporting types for decision kinds, reason codes, runtime context, tool
      context, connector context, actor context, provider scope context, confirmation state,
      rate-limit state, kill-switch state, connection state, required action, and deterministic
      trace events.
- [ ] Implement `simulatePlaygroundPolicyDecision(input)` as a pure local function.
- [ ] Implement these required decisions:
      - `allowed`
      - `denied_missing_permission`
      - `denied_missing_provider_scope`
      - `confirmation_required`
      - `rate_limit_blocked`
      - `kill_switch_blocked`
      - `reconnect_required`
      - `playground_disabled`
      - `production_execution_blocked`
- [ ] Include safe reason codes and human-readable explanations for every decision.
- [ ] Include deterministic decision traces that contain only sanitized synthetic labels and
      summaries.
- [ ] Add tests for every decision path.
- [ ] Add tests for deterministic serialization.
- [ ] Add tests proving decision traces and summaries never contain raw secrets, URLs, prompts, raw
      provider payloads, raw real MCP args, cookies, auth codes, DB URLs, Redis URLs, or private
      keys.
- [ ] Export policy simulator types and functions from `packages/playground/src/index.ts`.

Out of scope:

- [ ] API routes.
- [ ] Browser UI.
- [ ] Provider SDKs.
- [ ] MCP gateway execution.
- [ ] Database access.
- [ ] Redis access.
- [ ] OAuth execution.
- [ ] KMS access.
- [ ] HTTP calls.
- [ ] Queue jobs.
- [ ] Docker or container files.
- [ ] Sandbox runner safety evaluation, including `sandboxSafe`. Slice 98 intentionally does not
      model sandbox execution safety; that contract is deferred to Slice 101.
- [ ] Environment reads.
- [ ] Time, clock, date, timeout, or timer reads.
- [ ] Randomness, UUID generation, process metadata, host metadata, local path reads, ports, or
      package-version reads.
- [ ] Raw provider payloads.
- [ ] Raw prompts.
- [ ] Raw real MCP tool arguments.
- [ ] Real provider scopes, real tenant identifiers, real user identifiers, real URLs, credentials,
      cookies, auth codes, tokens, private keys, database URLs, Redis URLs, or service endpoints.

## File Ownership

Create:

- [ ] `packages/playground/src/policy-simulator.ts`
- [ ] `packages/playground/src/policy-simulator.test.ts`

Modify:

- [ ] `packages/playground/src/types.ts`
- [ ] `packages/playground/src/index.ts`

Do not modify:

- [ ] `apps/api/**`
- [ ] `apps/web/**`
- [ ] `apps/docs/**`
- [ ] `apps/playground/**`
- [ ] `packages/sdk-client/**`
- [ ] `packages/sdk-provider/**`
- [ ] `packages/sdk-safety/**`
- [ ] Any non-playground runtime package.
- [ ] Dockerfiles or production image build definitions.
- [ ] Root package scripts unless a verification command is already missing and the owner approves
      a separate plan update.

## Architecture Boundary Constraints

- [ ] Keep `packages/playground` as a leaf package for this slice.
- [ ] Do not add imports from `apps/api`, `apps/web`, `apps/docs`, portal packages, SDK packages,
      provider SDKs, HTTP clients, database clients, Redis clients, queue clients, OAuth clients,
      KMS clients, browser tooling, Docker tooling, or Node runtime metadata helpers.
- [ ] Do not add reverse imports from existing apps/packages to `@pine-connect/playground`.
- [ ] Reuse the existing safe JSON data boundary from `packages/playground/src/types.ts`:
      `PlaygroundMcpSafeJsonValue` and `PlaygroundMcpSafeJsonObject`.
- [ ] Reuse the existing sanitizer helper from `packages/playground/src/mcp-client-simulator.ts`:
      `assertPlaygroundMcpJsonValueIsSafe`.
- [ ] Expose the public package surface only through `packages/playground/src/index.ts`.
- [ ] Keep the policy simulator separate from MCP JSON-RPC example generation. Slice 98 evaluates
      simulated safety decisions; Slice 97 generates sanitized MCP client transcripts.
- [ ] Keep the policy simulator separate from future sandbox execution. Slice 98 must never call a
      local MCP server, remote MCP server, provider API, or sandbox runner.

## Decision Contract

Evaluation order is deterministic and fail-closed:

1. Playground enabled gate.
2. Production execution gate.
3. Kill-switch gate.
4. Provider reconnect gate.
5. Rate-limit gate.
6. Tool permission gate.
7. Provider scope gate.
8. Confirmation gate.
9. Allow decision.

Required decision kinds:

```ts
export type PlaygroundPolicyDecisionKind =
  | 'allowed'
  | 'confirmation_required'
  | 'denied_missing_permission'
  | 'denied_missing_provider_scope'
  | 'kill_switch_blocked'
  | 'playground_disabled'
  | 'production_execution_blocked'
  | 'rate_limit_blocked'
  | 'reconnect_required';
```

Required reason codes:

```ts
export type PlaygroundPolicyReasonCode =
  | 'connector_kill_switch_active'
  | 'high_risk_confirmation_required'
  | 'missing_provider_scope'
  | 'missing_tool_permission'
  | 'permission_and_scope_allowed'
  | 'playground_disabled'
  | 'production_execution_blocked'
  | 'provider_reconnect_required'
  | 'rate_limit_exceeded';
```

Required human-readable explanations:

```ts
const decisionExplanations = {
  allowed:
    'The simulated tool call is allowed because playground, execution, connection, quota, permission, provider scope, and confirmation gates passed.',
  denied_missing_permission:
    'The simulated tool call is denied because the actor is missing the required playground tool permission.',
  denied_missing_provider_scope:
    'The simulated tool call is denied because the actor connection is missing a required synthetic provider scope.',
  confirmation_required:
    'The simulated tool call is paused because high-risk actions require explicit simulated confirmation before execution.',
  rate_limit_blocked:
    'The simulated tool call is blocked because the synthetic playground rate limit has been reached.',
  kill_switch_blocked:
    'The simulated tool call is blocked because the connector kill switch is active.',
  reconnect_required:
    'The simulated tool call is blocked until the synthetic provider connection is reconnected.',
  playground_disabled:
    'The simulated tool call is blocked because the playground is disabled.',
  production_execution_blocked:
    'The simulated tool call is blocked because production execution is not allowed in the playground.',
} as const satisfies Record<PlaygroundPolicyDecisionKind, string>;
```

Trace requirements:

- [ ] Every decision returns `trace` with deterministic step IDs such as `trace_001`.
- [ ] Every trace step has `gate`, `outcome`, `reasonCode`, `explanation`, and sanitized
      `metadata`.
- [ ] Trace order follows the evaluation order above.
- [ ] Blocked decisions include the blocking trace step and no later gate steps.
- [ ] Allowed decisions include all passing gate steps and a final allow step.
- [ ] Trace metadata uses synthetic labels only:
      - `scenarioId`
      - `actorId`
      - `connectorId`
      - `toolName`
      - `permission`
      - `riskLevel`
      - `executionMode`
      - `requestedExecutionEnvironment`
      - `requiredProviderScopes`
      - `grantedProviderScopes`
      - `rateLimitState`
      - `killSwitchState`
      - `connectionState`
      - `confirmationState`
- [ ] Trace metadata must not include raw URLs, prompts, raw provider payloads, raw real MCP args,
      cookies, auth codes, DB URLs, Redis URLs, private keys, tokens, secrets, headers, provider
      responses, local paths, hostnames, ports, process IDs, request headers, or real account data.

## Type Contract

Add these types to `packages/playground/src/types.ts` after the existing MCP simulator types:

```ts
/** Execution mode requested by a deterministic playground policy simulation. */
export type PlaygroundPolicyExecutionMode = 'production' | 'sandbox' | 'simulation';

/** Synthetic execution environment label used by playground policy decisions. */
export type PlaygroundPolicyExecutionEnvironment = 'mock' | 'production' | 'sandbox';

/** Synthetic tool risk level used by confirmation simulation. */
export type PlaygroundPolicyRiskLevel = 'high' | 'low' | 'medium';

/** Simulated confirmation state for high-risk playground actions. */
export type PlaygroundPolicyConfirmationState =
  | 'confirmed'
  | 'not_required'
  | 'required_not_confirmed';

/** Simulated rate-limit state for a playground run. */
export type PlaygroundPolicyRateLimitState = 'available' | 'blocked';

/** Simulated connector kill-switch state. */
export type PlaygroundPolicyKillSwitchState = 'active' | 'inactive';

/** Simulated provider connection health state. */
export type PlaygroundPolicyConnectionState = 'connected' | 'reconnect_required';

/** Deterministic gate names used in playground policy decision traces. */
export type PlaygroundPolicyGate =
  | 'allow'
  | 'confirmation'
  | 'kill_switch'
  | 'playground_enabled'
  | 'production_execution'
  | 'provider_reconnect'
  | 'provider_scope'
  | 'rate_limit'
  | 'tool_permission';

/** Gate outcome used in deterministic playground policy decision traces. */
export type PlaygroundPolicyTraceOutcome = 'blocked' | 'passed' | 'requires_action';

/** Required action shown to users for simulated policy decisions. */
export type PlaygroundPolicyRequiredAction =
  | 'confirm_high_risk_action'
  | 'disable_connector_kill_switch'
  | 'enable_playground'
  | 'grant_provider_scope'
  | 'grant_tool_permission'
  | 'none'
  | 'reconnect_provider'
  | 'use_simulation_or_sandbox'
  | 'wait_for_rate_limit_window';

/** Final decision kind returned by the playground permission and runtime safety simulator. */
export type PlaygroundPolicyDecisionKind =
  | 'allowed'
  | 'confirmation_required'
  | 'denied_missing_permission'
  | 'denied_missing_provider_scope'
  | 'kill_switch_blocked'
  | 'playground_disabled'
  | 'production_execution_blocked'
  | 'rate_limit_blocked'
  | 'reconnect_required';

/** Safe, stable reason code for simulated policy decisions and evidence. */
export type PlaygroundPolicyReasonCode =
  | 'connector_kill_switch_active'
  | 'high_risk_confirmation_required'
  | 'missing_provider_scope'
  | 'missing_tool_permission'
  | 'permission_and_scope_allowed'
  | 'playground_disabled'
  | 'production_execution_blocked'
  | 'provider_reconnect_required'
  | 'rate_limit_exceeded';

/** Synthetic actor context for local playground policy simulation. */
export interface PlaygroundPolicyActorContext {
  readonly id: string;
  readonly label: string;
  readonly grantedPermissions: readonly string[];
  readonly grantedProviderScopes: readonly string[];
}

/** Synthetic connector context for local playground policy simulation. */
export interface PlaygroundPolicyConnectorContext {
  readonly id: string;
  readonly label: string;
  readonly killSwitchState: PlaygroundPolicyKillSwitchState;
  readonly connectionState: PlaygroundPolicyConnectionState;
}

/** Synthetic tool context for local playground policy simulation. */
export interface PlaygroundPolicyToolContext {
  readonly name: string;
  readonly label: string;
  readonly requiredPermission: string;
  readonly requiredProviderScopes: readonly string[];
  readonly riskLevel: PlaygroundPolicyRiskLevel;
}

/** Synthetic runtime context for local playground policy simulation. */
export interface PlaygroundPolicyRuntimeContext {
  readonly requestedExecutionEnvironment: PlaygroundPolicyExecutionEnvironment;
  readonly rateLimitState: PlaygroundPolicyRateLimitState;
  readonly confirmationState: PlaygroundPolicyConfirmationState;
}

/** Synthetic request labels for local playground policy simulation. */
export interface PlaygroundPolicyRequestContext {
  readonly scenarioId: string;
  readonly requestLabel: string;
  readonly argumentsProfile: string;
}

/** Input for deterministic local playground permission and runtime safety simulation. */
export interface PlaygroundPolicyInput {
  readonly playgroundEnabled: boolean;
  readonly executionMode: PlaygroundPolicyExecutionMode;
  /**
   * Fail-closed production execution opt-in attempt.
   *
   * When true, this simulator blocks the request instead of enabling production execution.
   */
  readonly allowProductionExecution: boolean;
  readonly actor: PlaygroundPolicyActorContext;
  readonly connector: PlaygroundPolicyConnectorContext;
  readonly tool: PlaygroundPolicyToolContext;
  readonly runtime: PlaygroundPolicyRuntimeContext;
  readonly request: PlaygroundPolicyRequestContext;
}

/** One deterministic, sanitized step in a playground policy decision trace. */
export interface PlaygroundPolicyDecisionTraceStep {
  readonly id: string;
  readonly gate: PlaygroundPolicyGate;
  readonly outcome: PlaygroundPolicyTraceOutcome;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly explanation: string;
  readonly metadata: PlaygroundMcpSafeJsonObject;
}

/** Final deterministic playground permission and runtime safety decision. */
export interface PlaygroundPolicyDecision {
  readonly decision: PlaygroundPolicyDecisionKind;
  readonly allowed: boolean;
  readonly canExecute: boolean;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly explanation: string;
  readonly requiredAction: PlaygroundPolicyRequiredAction;
  readonly trace: readonly PlaygroundPolicyDecisionTraceStep[];
  readonly safeSummary: PlaygroundMcpSafeJsonObject;
}
```

## Detailed TDD Checklist

### Task 1: Define Policy Simulator Types

**Files:**

- Modify: `packages/playground/src/types.ts`
- Create: `packages/playground/src/policy-simulator.test.ts`

- [ ] **Red:** Create `packages/playground/src/policy-simulator.test.ts` with imports for the
      planned public API and type contracts. Use this exact initial test content:

```ts
import { describe, expect, it } from 'vitest';

import type { PlaygroundPolicyDecisionKind, PlaygroundPolicyInput } from './index.js';
import { simulatePlaygroundPolicyDecision } from './index.js';

const requiredDecisionKinds = [
  'allowed',
  'denied_missing_permission',
  'denied_missing_provider_scope',
  'confirmation_required',
  'rate_limit_blocked',
  'kill_switch_blocked',
  'reconnect_required',
  'playground_disabled',
  'production_execution_blocked',
] as const satisfies readonly PlaygroundPolicyDecisionKind[];

const basePolicyInput = {
  playgroundEnabled: true,
  executionMode: 'simulation',
  allowProductionExecution: false,
  actor: {
    id: 'synthetic_actor_operator',
    label: 'Synthetic operator',
    grantedPermissions: ['mock_record_read'],
    grantedProviderScopes: ['mock_records_read'],
  },
  connector: {
    id: 'synthetic_connector_records',
    label: 'Synthetic records connector',
    killSwitchState: 'inactive',
    connectionState: 'connected',
  },
  tool: {
    name: 'mock_search_records',
    label: 'Mock search records',
    requiredPermission: 'mock_record_read',
    requiredProviderScopes: ['mock_records_read'],
    riskLevel: 'low',
  },
  runtime: {
    requestedExecutionEnvironment: 'mock',
    rateLimitState: 'available',
    confirmationState: 'not_required',
  },
  request: {
    scenarioId: 'allowed-tools-call',
    requestLabel: 'mock_policy_request_allowed',
    argumentsProfile: 'synthetic_low_risk_lookup',
  },
} as const satisfies PlaygroundPolicyInput;

describe('playground policy simulator contract', () => {
  it('exports every required decision kind through deterministic simulations', () => {
    const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

    expect(requiredDecisionKinds).toContain(decision.decision);
    expect(decision.decision).toBe('allowed');
  });
});
```

- [ ] **Red:** Run the focused test and confirm it fails because `PlaygroundPolicyDecisionKind`,
      `PlaygroundPolicyInput`, and `simulatePlaygroundPolicyDecision` are not exported:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected failure:

```text
FAIL packages/playground/src/policy-simulator.test.ts
Error: Failed to resolve import or missing export for simulatePlaygroundPolicyDecision
```

- [ ] **Green:** Add the type contract from the "Type Contract" section to
      `packages/playground/src/types.ts`.
- [ ] **Green:** Do not add broad `Record<string, unknown>` or `unknown` escape hatches to the
      exported policy input or decision types. Use `PlaygroundMcpSafeJsonObject` for metadata.
- [ ] **Refactor:** Keep TSDoc concise and focused on exported cross-module types. Do not add
      comments that restate property names.

### Task 2: Implement Allowed Decision And Public Export

**Files:**

- Create: `packages/playground/src/policy-simulator.ts`
- Modify: `packages/playground/src/index.ts`
- Modify: `packages/playground/src/policy-simulator.test.ts`

- [ ] **Red:** Extend `packages/playground/src/policy-simulator.test.ts` with an allowed decision
      assertion:

```ts
it('allows a simulated low-risk tool call when every safety gate passes', () => {
  const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

  expect(decision).toMatchObject({
    decision: 'allowed',
    allowed: true,
    canExecute: true,
    reasonCode: 'permission_and_scope_allowed',
    requiredAction: 'none',
    explanation:
      'The simulated tool call is allowed because playground, execution, connection, quota, permission, provider scope, and confirmation gates passed.',
  });
  expect(decision.trace.map((step) => step.gate)).toEqual([
    'playground_enabled',
    'production_execution',
    'kill_switch',
    'provider_reconnect',
    'rate_limit',
    'tool_permission',
    'provider_scope',
    'confirmation',
    'allow',
  ]);
  expect(decision.trace.map((step) => step.id)).toEqual([
    'trace_001',
    'trace_002',
    'trace_003',
    'trace_004',
    'trace_005',
    'trace_006',
    'trace_007',
    'trace_008',
    'trace_009',
  ]);
});
```

- [ ] **Red:** Run the focused test and confirm it fails because the simulator implementation is
      missing or returns the wrong decision:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected failure:

```text
FAIL packages/playground/src/policy-simulator.test.ts
ReferenceError: simulatePlaygroundPolicyDecision is not defined
```

- [ ] **Green:** Create `packages/playground/src/policy-simulator.ts` with the pure local simulator
      API. Use this implementation shape and keep all values deterministic:

```ts
import type {
  PlaygroundMcpSafeJsonObject,
  PlaygroundPolicyDecision,
  PlaygroundPolicyDecisionKind,
  PlaygroundPolicyDecisionTraceStep,
  PlaygroundPolicyGate,
  PlaygroundPolicyInput,
  PlaygroundPolicyReasonCode,
  PlaygroundPolicyRequiredAction,
  PlaygroundPolicyTraceOutcome,
} from './types.js';
import { assertPlaygroundMcpJsonValueIsSafe } from './mcp-client-simulator.js';

const decisionExplanations = {
  allowed:
    'The simulated tool call is allowed because playground, execution, connection, quota, permission, provider scope, and confirmation gates passed.',
  denied_missing_permission:
    'The simulated tool call is denied because the actor is missing the required playground tool permission.',
  denied_missing_provider_scope:
    'The simulated tool call is denied because the actor connection is missing a required synthetic provider scope.',
  confirmation_required:
    'The simulated tool call is paused because high-risk actions require explicit simulated confirmation before execution.',
  rate_limit_blocked:
    'The simulated tool call is blocked because the synthetic playground rate limit has been reached.',
  kill_switch_blocked:
    'The simulated tool call is blocked because the connector kill switch is active.',
  reconnect_required:
    'The simulated tool call is blocked until the synthetic provider connection is reconnected.',
  playground_disabled:
    'The simulated tool call is blocked because the playground is disabled.',
  production_execution_blocked:
    'The simulated tool call is blocked because production execution is not allowed in the playground.',
} as const satisfies Record<PlaygroundPolicyDecisionKind, string>;

type DecisionDefinition = {
  readonly decision: PlaygroundPolicyDecisionKind;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly requiredAction: PlaygroundPolicyRequiredAction;
  readonly gate: PlaygroundPolicyGate;
  readonly outcome: PlaygroundPolicyTraceOutcome;
};

const decisionDefinitions = {
  allowed: {
    decision: 'allowed',
    reasonCode: 'permission_and_scope_allowed',
    requiredAction: 'none',
    gate: 'allow',
    outcome: 'passed',
  },
  denied_missing_permission: {
    decision: 'denied_missing_permission',
    reasonCode: 'missing_tool_permission',
    requiredAction: 'grant_tool_permission',
    gate: 'tool_permission',
    outcome: 'blocked',
  },
  denied_missing_provider_scope: {
    decision: 'denied_missing_provider_scope',
    reasonCode: 'missing_provider_scope',
    requiredAction: 'grant_provider_scope',
    gate: 'provider_scope',
    outcome: 'blocked',
  },
  confirmation_required: {
    decision: 'confirmation_required',
    reasonCode: 'high_risk_confirmation_required',
    requiredAction: 'confirm_high_risk_action',
    gate: 'confirmation',
    outcome: 'requires_action',
  },
  rate_limit_blocked: {
    decision: 'rate_limit_blocked',
    reasonCode: 'rate_limit_exceeded',
    requiredAction: 'wait_for_rate_limit_window',
    gate: 'rate_limit',
    outcome: 'blocked',
  },
  kill_switch_blocked: {
    decision: 'kill_switch_blocked',
    reasonCode: 'connector_kill_switch_active',
    requiredAction: 'disable_connector_kill_switch',
    gate: 'kill_switch',
    outcome: 'blocked',
  },
  reconnect_required: {
    decision: 'reconnect_required',
    reasonCode: 'provider_reconnect_required',
    requiredAction: 'reconnect_provider',
    gate: 'provider_reconnect',
    outcome: 'blocked',
  },
  playground_disabled: {
    decision: 'playground_disabled',
    reasonCode: 'playground_disabled',
    requiredAction: 'enable_playground',
    gate: 'playground_enabled',
    outcome: 'blocked',
  },
  production_execution_blocked: {
    decision: 'production_execution_blocked',
    reasonCode: 'production_execution_blocked',
    requiredAction: 'use_simulation_or_sandbox',
    gate: 'production_execution',
    outcome: 'blocked',
  },
} as const satisfies Record<PlaygroundPolicyDecisionKind, DecisionDefinition>;

const hasEveryValue = (availableValues: readonly string[], requiredValues: readonly string[]) =>
  requiredValues.every((requiredValue) => availableValues.includes(requiredValue));

const createTraceMetadata = (input: PlaygroundPolicyInput): PlaygroundMcpSafeJsonObject => ({
  scenarioId: input.request.scenarioId,
  actorId: input.actor.id,
  connectorId: input.connector.id,
  toolName: input.tool.name,
  permission: input.tool.requiredPermission,
  riskLevel: input.tool.riskLevel,
  executionMode: input.executionMode,
  requestedExecutionEnvironment: input.runtime.requestedExecutionEnvironment,
  requiredProviderScopes: input.tool.requiredProviderScopes,
  grantedProviderScopes: input.actor.grantedProviderScopes,
  rateLimitState: input.runtime.rateLimitState,
  killSwitchState: input.connector.killSwitchState,
  connectionState: input.connector.connectionState,
  confirmationState: input.runtime.confirmationState,
});

const createTraceStep = (
  traceIndex: number,
  gate: PlaygroundPolicyGate,
  outcome: PlaygroundPolicyTraceOutcome,
  reasonCode: PlaygroundPolicyReasonCode,
  explanation: string,
  metadata: PlaygroundMcpSafeJsonObject,
): PlaygroundPolicyDecisionTraceStep => ({
  id: `trace_${String(traceIndex).padStart(3, '0')}`,
  gate,
  outcome,
  reasonCode,
  explanation,
  metadata,
});

const createDecision = (
  input: PlaygroundPolicyInput,
  definition: DecisionDefinition,
  trace: readonly PlaygroundPolicyDecisionTraceStep[],
): PlaygroundPolicyDecision => {
  const explanation = decisionExplanations[definition.decision];
  const decision: PlaygroundPolicyDecision = {
    decision: definition.decision,
    allowed: definition.decision === 'allowed',
    canExecute: definition.decision === 'allowed',
    reasonCode: definition.reasonCode,
    explanation,
    requiredAction: definition.requiredAction,
    trace,
    safeSummary: {
      decision: definition.decision,
      reasonCode: definition.reasonCode,
      scenarioId: input.request.scenarioId,
      requestLabel: input.request.requestLabel,
      connectorId: input.connector.id,
      toolName: input.tool.name,
      argumentsProfile: input.request.argumentsProfile,
    },
  };

  assertPlaygroundMcpJsonValueIsSafe(decision);
  return decision;
};

export const simulatePlaygroundPolicyDecision = (
  input: PlaygroundPolicyInput,
): PlaygroundPolicyDecision => {
  assertPlaygroundMcpJsonValueIsSafe(input);

  const metadata = createTraceMetadata(input);
  const trace: PlaygroundPolicyDecisionTraceStep[] = [];
  const addTrace = (
    gate: PlaygroundPolicyGate,
    outcome: PlaygroundPolicyTraceOutcome,
    reasonCode: PlaygroundPolicyReasonCode,
    explanation: string,
  ) => {
    trace.push(createTraceStep(trace.length + 1, gate, outcome, reasonCode, explanation, metadata));
  };
  const block = (decisionKind: PlaygroundPolicyDecisionKind): PlaygroundPolicyDecision => {
    const definition = decisionDefinitions[decisionKind];
    addTrace(
      definition.gate,
      definition.outcome,
      definition.reasonCode,
      decisionExplanations[decisionKind],
    );
    return createDecision(input, definition, trace);
  };
  const pass = (gate: PlaygroundPolicyGate): void => {
    addTrace(gate, 'passed', 'permission_and_scope_allowed', `${gate} gate passed.`);
  };

  if (!input.playgroundEnabled) {
    return block('playground_disabled');
  }
  pass('playground_enabled');

  if (
    input.executionMode === 'production' ||
    input.runtime.requestedExecutionEnvironment === 'production' ||
    input.allowProductionExecution
  ) {
    return block('production_execution_blocked');
  }
  pass('production_execution');

  if (input.connector.killSwitchState === 'active') {
    return block('kill_switch_blocked');
  }
  pass('kill_switch');

  if (input.connector.connectionState === 'reconnect_required') {
    return block('reconnect_required');
  }
  pass('provider_reconnect');

  if (input.runtime.rateLimitState === 'blocked') {
    return block('rate_limit_blocked');
  }
  pass('rate_limit');

  if (!input.actor.grantedPermissions.includes(input.tool.requiredPermission)) {
    return block('denied_missing_permission');
  }
  pass('tool_permission');

  if (!hasEveryValue(input.actor.grantedProviderScopes, input.tool.requiredProviderScopes)) {
    return block('denied_missing_provider_scope');
  }
  pass('provider_scope');

  if (input.tool.riskLevel === 'high' && input.runtime.confirmationState !== 'confirmed') {
    return block('confirmation_required');
  }
  pass('confirmation');

  const allowDefinition = decisionDefinitions.allowed;
  addTrace(
    allowDefinition.gate,
    allowDefinition.outcome,
    allowDefinition.reasonCode,
    decisionExplanations.allowed,
  );
  return createDecision(input, allowDefinition, trace);
};
```

- [ ] **Green:** Modify `packages/playground/src/index.ts` to export the new types and simulator:

```ts
export type {
  PlaygroundPolicyActorContext,
  PlaygroundPolicyConfirmationState,
  PlaygroundPolicyConnectionState,
  PlaygroundPolicyConnectorContext,
  PlaygroundPolicyDecision,
  PlaygroundPolicyDecisionKind,
  PlaygroundPolicyDecisionTraceStep,
  PlaygroundPolicyExecutionEnvironment,
  PlaygroundPolicyExecutionMode,
  PlaygroundPolicyGate,
  PlaygroundPolicyInput,
  PlaygroundPolicyKillSwitchState,
  PlaygroundPolicyRateLimitState,
  PlaygroundPolicyReasonCode,
  PlaygroundPolicyRequestContext,
  PlaygroundPolicyRequiredAction,
  PlaygroundPolicyRiskLevel,
  PlaygroundPolicyRuntimeContext,
  PlaygroundPolicyToolContext,
  PlaygroundPolicyTraceOutcome,
} from './types.js';
export { simulatePlaygroundPolicyDecision } from './policy-simulator.js';
```

- [ ] **Green:** Run the focused test:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected result:

```text
PASS packages/playground/src/policy-simulator.test.ts
```

- [ ] **Refactor:** Keep helper functions in `policy-simulator.ts` local unless another playground
      module needs them in a later slice. Do not export decision maps or regex internals.

### Task 3: Add Required Decision Path Tests

**Files:**

- Modify: `packages/playground/src/policy-simulator.test.ts`
- Modify: `packages/playground/src/policy-simulator.ts` only if a failing test reveals a decision
      gap.

- [ ] **Red:** Add a nested override helper to the test file:

```ts
type PolicyInputOverrides = Partial<
  Omit<PlaygroundPolicyInput, 'actor' | 'connector' | 'request' | 'runtime' | 'tool'>
> & {
  readonly actor?: Partial<PlaygroundPolicyInput['actor']>;
  readonly connector?: Partial<PlaygroundPolicyInput['connector']>;
  readonly request?: Partial<PlaygroundPolicyInput['request']>;
  readonly runtime?: Partial<PlaygroundPolicyInput['runtime']>;
  readonly tool?: Partial<PlaygroundPolicyInput['tool']>;
};

const makePolicyInput = (overrides: PolicyInputOverrides = {}): PlaygroundPolicyInput => ({
  ...basePolicyInput,
  ...overrides,
  actor: {
    ...basePolicyInput.actor,
    ...overrides.actor,
  },
  connector: {
    ...basePolicyInput.connector,
    ...overrides.connector,
  },
  runtime: {
    ...basePolicyInput.runtime,
    ...overrides.runtime,
  },
  tool: {
    ...basePolicyInput.tool,
    ...overrides.tool,
  },
  request: {
    ...basePolicyInput.request,
    ...overrides.request,
  },
});
```

- [ ] **Red:** Add table-driven tests for every required decision:

```ts
const decisionCases = [
  {
    name: 'allows a safe low-risk simulated call',
    input: makePolicyInput(),
    expectedDecision: 'allowed',
    expectedReasonCode: 'permission_and_scope_allowed',
    expectedRequiredAction: 'none',
    expectedAllowed: true,
  },
  {
    name: 'denies when the actor is missing the required tool permission',
    input: makePolicyInput({
      actor: {
        grantedPermissions: [],
      },
    }),
    expectedDecision: 'denied_missing_permission',
    expectedReasonCode: 'missing_tool_permission',
    expectedRequiredAction: 'grant_tool_permission',
    expectedAllowed: false,
  },
  {
    name: 'denies when the actor is missing a required provider scope',
    input: makePolicyInput({
      actor: {
        grantedProviderScopes: [],
      },
    }),
    expectedDecision: 'denied_missing_provider_scope',
    expectedReasonCode: 'missing_provider_scope',
    expectedRequiredAction: 'grant_provider_scope',
    expectedAllowed: false,
  },
  {
    name: 'requires confirmation for unconfirmed high-risk calls',
    input: makePolicyInput({
      tool: {
        riskLevel: 'high',
      },
      runtime: {
        confirmationState: 'required_not_confirmed',
      },
    }),
    expectedDecision: 'confirmation_required',
    expectedReasonCode: 'high_risk_confirmation_required',
    expectedRequiredAction: 'confirm_high_risk_action',
    expectedAllowed: false,
  },
  {
    name: 'blocks when the synthetic rate limit is reached',
    input: makePolicyInput({
      runtime: {
        rateLimitState: 'blocked',
      },
    }),
    expectedDecision: 'rate_limit_blocked',
    expectedReasonCode: 'rate_limit_exceeded',
    expectedRequiredAction: 'wait_for_rate_limit_window',
    expectedAllowed: false,
  },
  {
    name: 'blocks when the connector kill switch is active',
    input: makePolicyInput({
      connector: {
        killSwitchState: 'active',
      },
    }),
    expectedDecision: 'kill_switch_blocked',
    expectedReasonCode: 'connector_kill_switch_active',
    expectedRequiredAction: 'disable_connector_kill_switch',
    expectedAllowed: false,
  },
  {
    name: 'blocks when provider reconnect is required',
    input: makePolicyInput({
      connector: {
        connectionState: 'reconnect_required',
      },
    }),
    expectedDecision: 'reconnect_required',
    expectedReasonCode: 'provider_reconnect_required',
    expectedRequiredAction: 'reconnect_provider',
    expectedAllowed: false,
  },
  {
    name: 'blocks when the playground is disabled',
    input: makePolicyInput({
      playgroundEnabled: false,
    }),
    expectedDecision: 'playground_disabled',
    expectedReasonCode: 'playground_disabled',
    expectedRequiredAction: 'enable_playground',
    expectedAllowed: false,
  },
  {
    name: 'blocks when production execution is requested',
    input: makePolicyInput({
      executionMode: 'production',
      runtime: {
        requestedExecutionEnvironment: 'production',
      },
    }),
    expectedDecision: 'production_execution_blocked',
    expectedReasonCode: 'production_execution_blocked',
    expectedRequiredAction: 'use_simulation_or_sandbox',
    expectedAllowed: false,
  },
] as const;

describe('playground policy simulator decisions', () => {
  it.each(decisionCases)(
    '$name',
    ({ input, expectedAllowed, expectedDecision, expectedReasonCode, expectedRequiredAction }) => {
      const decision = simulatePlaygroundPolicyDecision(input);

      expect(decision.decision).toBe(expectedDecision);
      expect(decision.reasonCode).toBe(expectedReasonCode);
      expect(decision.requiredAction).toBe(expectedRequiredAction);
      expect(decision.allowed).toBe(expectedAllowed);
      expect(decision.canExecute).toBe(expectedAllowed);
      expect(decision.explanation).toBeTruthy();
      expect(decision.trace.length).toBeGreaterThan(0);
      expect(decision.trace.at(-1)?.reasonCode).toBe(expectedReasonCode);
    },
  );
});
```

- [ ] **Red:** Add tests proving production execution is blocked even if an input attempts to opt in:

```ts
it('blocks production execution even when allowProductionExecution is true', () => {
  const decision = simulatePlaygroundPolicyDecision(
    makePolicyInput({
      allowProductionExecution: true,
    }),
  );

  expect(decision.decision).toBe('production_execution_blocked');
  expect(decision.reasonCode).toBe('production_execution_blocked');
});
```

- [ ] **Red:** Add tests proving high-risk calls can be allowed after simulated confirmation:

```ts
it('allows a high-risk simulated call after explicit simulated confirmation', () => {
  const decision = simulatePlaygroundPolicyDecision(
    makePolicyInput({
      tool: {
        riskLevel: 'high',
      },
      runtime: {
        confirmationState: 'confirmed',
      },
    }),
  );

  expect(decision.decision).toBe('allowed');
  expect(decision.allowed).toBe(true);
  expect(decision.trace.map((step) => step.gate)).toContain('confirmation');
});
```

- [ ] **Red:** Run focused tests and confirm all new cases fail before completing the simulator
      logic:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected failure before implementation is complete:

```text
FAIL packages/playground/src/policy-simulator.test.ts
AssertionError: expected decision path to match required simulator behavior
```

- [ ] **Green:** Complete or adjust `simulatePlaygroundPolicyDecision` so all decision cases pass
      using the deterministic evaluation order in this plan.
- [ ] **Green:** Keep all block decisions fail-closed. Do not fall through to `allowed` after any
      blocked gate.
- [ ] **Refactor:** Keep explanations centralized so tests can enforce safe stable strings without
      duplicating business rules across branches.

### Task 4: Prove Determinism, Trace Safety, And Secret Rejection

**Files:**

- Modify: `packages/playground/src/policy-simulator.test.ts`
- Modify: `packages/playground/src/policy-simulator.ts` only if data hygiene tests expose unsafe
      output.

- [ ] **Red:** Add serialized-output safety patterns to the test file:

```ts
const unsafeSerializedPatterns = [
  /https?:\/\/[^\s"]+/iu,
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/iu,
  /\blocalhost\b/iu,
  /\b(?:127\.0\.0\.1|0\.0\.0\.0|::1)\b/u,
  /\b(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\b/u,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:postgres|postgresql|mysql|redis|rediss):\/\/[^\s"]+/iu,
  /\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|auth[_-]?code)\b/iu,
  /\b(?:cookie|set-cookie|password|private[_-]?key|client[_-]?secret|session)\b/iu,
  /\b(?:provider_response|upstream_payload|raw_payload|raw[_-]?provider[_-]?payload)\b/iu,
  /\b(?:system_prompt|developer_prompt|user_prompt|raw[_-]?prompt|conversation)\b/iu,
  /\b(?:raw_args|toolArgs|argumentsFromUser|raw[_-]?tool[_-]?args|realToolArgs)\b/u,
] as const;

const expectSafeSerializedPolicyDecision = (value: unknown) => {
  const serialized = JSON.stringify(value);

  for (const unsafePattern of unsafeSerializedPatterns) {
    expect(serialized).not.toMatch(unsafePattern);
  }
};
```

- [ ] **Red:** Add determinism tests for repeated simulation:

```ts
it('returns byte-for-byte deterministic decisions for repeated inputs', () => {
  for (const { input } of decisionCases) {
    const firstDecision = simulatePlaygroundPolicyDecision(input);
    const secondDecision = simulatePlaygroundPolicyDecision(input);

    expect(JSON.stringify(secondDecision)).toBe(JSON.stringify(firstDecision));
  }
});
```

- [ ] **Red:** Add trace and summary safety tests for every decision path:

```ts
it('serializes every decision without unsafe data patterns', () => {
  for (const { input } of decisionCases) {
    const decision = simulatePlaygroundPolicyDecision(input);

    expectSafeSerializedPolicyDecision(decision);
  }
});

it('keeps trace metadata sanitized and synthetic', () => {
  const decision = simulatePlaygroundPolicyDecision(basePolicyInput);

  for (const traceStep of decision.trace) {
    expect(traceStep.metadata).toMatchObject({
      scenarioId: 'allowed-tools-call',
      actorId: 'synthetic_actor_operator',
      connectorId: 'synthetic_connector_records',
      toolName: 'mock_search_records',
    });
    expectSafeSerializedPolicyDecision(traceStep);
  }
});
```

- [ ] **Red:** Add unsafe input rejection tests that verify safe errors do not echo rejected values:

```ts
it('rejects unsafe policy input without echoing secret values', () => {
  const unsafeSecret = 'Bearer secret-token-value';
  const unsafeInput = makePolicyInput({
    request: {
      argumentsProfile: unsafeSecret,
    },
  });

  expect(() => simulatePlaygroundPolicyDecision(unsafeInput)).toThrow(
    'Unsafe playground MCP JSON value.',
  );

  try {
    simulatePlaygroundPolicyDecision(unsafeInput);
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(unsafeSecret);
  }
});

it('rejects raw prompt, provider payload, and raw tool-argument markers in policy input', () => {
  const unsafeInputs = [
    makePolicyInput({
      request: {
        argumentsProfile: 'raw_prompt',
      },
    }),
    makePolicyInput({
      request: {
        argumentsProfile: 'raw_provider_payload',
      },
    }),
    makePolicyInput({
      request: {
        argumentsProfile: 'raw_tool_args',
      },
    }),
  ];

  for (const unsafeInput of unsafeInputs) {
    expect(() => simulatePlaygroundPolicyDecision(unsafeInput)).toThrow(
      'Unsafe playground MCP JSON value.',
    );
  }
});
```

- [ ] **Red:** Run the focused test and confirm unsafe-output cases fail if output contains a live
      URL, token-like string, cookie-like string, auth code, DB URL, Redis URL, private key marker,
      raw prompt marker, raw provider payload marker, or raw real MCP arg marker:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected failure before hygiene enforcement is complete:

```text
FAIL packages/playground/src/policy-simulator.test.ts
AssertionError: expected serialized decision not to match unsafe pattern
```

- [ ] **Green:** Ensure `simulatePlaygroundPolicyDecision` calls
      `assertPlaygroundMcpJsonValueIsSafe(input)` before evaluating gates and
      `assertPlaygroundMcpJsonValueIsSafe(decision)` before returning.
- [ ] **Green:** Remove any unsafe or dynamic data from trace metadata and summaries.
- [ ] **Refactor:** Keep test unsafe patterns aligned with the existing MCP simulator tests so
      policy traces and MCP transcript examples share the same data-hygiene bar.

### Task 5: Enforce Gate Precedence And Package Boundaries

**Files:**

- Modify: `packages/playground/src/policy-simulator.test.ts`
- Modify: `packages/playground/src/policy-simulator.ts` only if precedence tests expose ordering
      mistakes.

- [ ] **Red:** Add precedence tests for fail-closed gate order:

```ts
it('evaluates playground disabled before production execution', () => {
  const decision = simulatePlaygroundPolicyDecision(
    makePolicyInput({
      playgroundEnabled: false,
      executionMode: 'production',
      runtime: {
        requestedExecutionEnvironment: 'production',
      },
    }),
  );

  expect(decision.decision).toBe('playground_disabled');
  expect(decision.trace.map((step) => step.gate)).toEqual(['playground_enabled']);
});

it('evaluates kill switch before reconnect and rate limit gates', () => {
  const decision = simulatePlaygroundPolicyDecision(
    makePolicyInput({
      connector: {
        killSwitchState: 'active',
        connectionState: 'reconnect_required',
      },
      runtime: {
        rateLimitState: 'blocked',
      },
    }),
  );

  expect(decision.decision).toBe('kill_switch_blocked');
  expect(decision.trace.map((step) => step.gate)).toEqual([
    'playground_enabled',
    'production_execution',
    'kill_switch',
  ]);
});

it('evaluates missing permission before missing provider scope', () => {
  const decision = simulatePlaygroundPolicyDecision(
    makePolicyInput({
      actor: {
        grantedPermissions: [],
        grantedProviderScopes: [],
      },
    }),
  );

  expect(decision.decision).toBe('denied_missing_permission');
  expect(decision.trace.map((step) => step.gate)).toEqual([
    'playground_enabled',
    'production_execution',
    'kill_switch',
    'provider_reconnect',
    'rate_limit',
    'tool_permission',
  ]);
});
```

- [ ] **Red:** Run the focused test and confirm any incorrect precedence fails:

```bash
pnpm --filter @pine-connect/playground test -- policy-simulator.test.ts
```

Expected failure before precedence is correct:

```text
FAIL packages/playground/src/policy-simulator.test.ts
AssertionError: expected trace gate order to equal deterministic gate order
```

- [ ] **Green:** Adjust `simulatePlaygroundPolicyDecision` to match the evaluation order in this
      plan exactly.
- [ ] **Green:** Confirm `policy-simulator.ts` imports only from:
      - `./types.js`
      - `./mcp-client-simulator.js`
- [ ] **Green:** Confirm `policy-simulator.test.ts` imports only from:
      - `vitest`
      - `./index.js`
- [ ] **Refactor:** Keep the policy simulator under 250 lines if practical. If it grows beyond that
      due to legitimate explicitness, keep the structure simple and do not split files because Slice
      98 owns only one simulator implementation file.

### Task 6: Export Surface And Typecheck

**Files:**

- Modify: `packages/playground/src/index.ts`
- Modify: `packages/playground/src/types.ts`
- Modify owned files only if typecheck exposes errors.

- [ ] **Red:** Run typecheck after the tests compile against planned public exports:

```bash
pnpm --filter @pine-connect/playground typecheck
```

Expected failure before exports are complete:

```text
error TS2305: Module './index.js' has no exported member
```

- [ ] **Green:** Add policy type exports to the existing `export type` blocks in
      `packages/playground/src/index.ts`.
- [ ] **Green:** Add `simulatePlaygroundPolicyDecision` to value exports in
      `packages/playground/src/index.ts`.
- [ ] **Green:** Preserve existing config, scenario, and MCP simulator exports.
- [ ] **Green:** Run typecheck:

```bash
pnpm --filter @pine-connect/playground typecheck
```

Expected result:

```text
Exit code 0
```

- [ ] **Refactor:** Keep export ordering readable and grouped by domain. Do not remove or rename
      existing Slice 95, Slice 96, or Slice 97 exports.

## SDK, Security, Audit, And Observability Expectations

SDK impact:

- [ ] Treat this slice as SDK-adjacent but not SDK-contract-changing by default.
- [ ] Do not modify SDK package source, docs, examples, package metadata, exports, release scripts,
      or release evidence.
- [ ] Do not make SDK packages import `@pine-connect/playground`.
- [ ] Do not make `packages/playground` import SDK internals.
- [ ] If implementation changes public API routes, SDK-mirrored schemas, auth flows, OAuth flows,
      connector flows, tool permission flows, provider onboarding flows, runtime safety decisions
      outside this simulation-only package, or exported SDK contracts, stop and update the plan
      before coding because that becomes SDK-impacting work.
- [ ] Completion report must state:

```text
SDK impact: not applicable because Slice 98 adds simulation-only playground policy types and pure local decision logic under @pine-connect/playground; it does not change SDK packages or public API contracts.
SDK compliance: not applicable
SDK verification: reverse import scan confirms no SDK package imports @pine-connect/playground and no SDK package files changed.
```

Security impact:

- [ ] Treat this slice as security-impacting because it models permission and runtime safety
      decisions and produces traces that may later appear in UI, logs, screenshots, docs, or
      evidence.
- [ ] Verify generated decisions, traces, explanations, and summaries contain no secrets,
      credentials, live URLs, raw provider payloads, raw prompts, raw real MCP tool arguments,
      database URLs, Redis URLs, cookies, auth codes, or private keys.
- [ ] Verify unsafe input is rejected before decision evaluation and safe errors do not echo the
      rejected value.
- [ ] Verify no dependency or import creates external execution, credential storage, token refresh,
      browser exposure, network behavior, environment reads, time reads, randomness, process
      metadata reads, or host metadata reads.
- [ ] Completion report must state:

```text
Security impact: applicable
Security compliance: passed
Security verification: pnpm --filter @pine-connect/playground test; pnpm --filter @pine-connect/playground typecheck; pnpm --filter @pine-connect/playground lint; pnpm --filter @pine-connect/playground build; policy simulator data-hygiene tests for deterministic traces and unsafe input rejection
```

Audit eligibility:

- [ ] Static simulator generation does not emit audit events.
- [ ] Do not add audit writers, persistence, event buses, queues, request handlers, API calls,
      route handlers, or audit storage.
- [ ] Ensure audit-like trace metadata is synthetic, deterministic, masked, and safe.
- [ ] Document that future playground server routes that call this simulator and access real user,
      provider, registry, or policy data are audit-eligible.
- [ ] Completion report must state:

```text
Audit eligibility: not applicable because Slice 98 adds pure local simulation-only policy decisions and does not execute auth, permission, runtime, admin, provider, sandbox, or audit actions.
Audit compliance: not applicable
```

Observability eligibility:

- [ ] Static simulator generation does not emit logs, metrics, traces, spans, counters, request IDs,
      telemetry exporters, or runtime diagnostics.
- [ ] Do not add logging, tracing, metric clients, request handlers, provider routing, external
      calls, retry behavior, timeout behavior, queues, databases, Redis, or cache behavior.
- [ ] Document that future playground server routes that call this simulator in request handling are
      observability-eligible.
- [ ] Completion report must state:

```text
Observability eligibility: not applicable because Slice 98 adds deterministic static simulator logic and no runtime request handling, external calls, logging, metrics, or traces.
Observability compliance: not applicable
```

## Review Gates

Spec compliance review:

- [ ] Confirm implementation follows
      `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`.
- [ ] Confirm implementation follows
      `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md` Slice 98.
- [ ] Confirm implementation follows
      `docs/superpowers/plans/2026-05-22-slice-97-mcp-client-simulator.md` sanitizer and data
      hygiene conventions where reused.
- [ ] Confirm `PlaygroundPolicyInput` and `PlaygroundPolicyDecision` exist and are exported.
- [ ] Confirm all required decision kinds are implemented and tested.
- [ ] Confirm every decision has a safe reason code and human-readable explanation.
- [ ] Confirm decision traces are deterministic and sanitized.
- [ ] Confirm simulator is pure/local and reads no APIs, SDKs, databases, Redis, OAuth, KMS, HTTP,
      queues, Docker, environment variables, time, randomness, process metadata, or host metadata.
- [ ] Confirm no Dockerfiles or image build definitions were added.
- [ ] Confirm no reverse dependencies from existing apps/packages into playground were added.

Code quality review:

- [ ] Confirm policy types are narrow and not raw payload dumping grounds.
- [ ] Confirm simulator branches are readable and follow the deterministic gate order.
- [ ] Confirm helper functions are pure and side-effect free.
- [ ] Confirm test fixtures are synthetic and deterministic.
- [ ] Confirm exported names are explicit and align with existing `Playground*` naming.
- [ ] Confirm implementation does not duplicate unrelated scenario or MCP transcript logic.
- [ ] Confirm package exports remain stable for existing config, scenario, and MCP simulator users.

Security review:

- [ ] Confirm serialized decisions contain no secrets, credentials, live endpoints, raw provider
      data, raw provider payloads, raw prompts, raw real MCP tool arguments, database URLs, Redis
      URLs, cookies, auth codes, or private keys.
- [ ] Confirm unsafe simulator inputs fail closed before evaluation.
- [ ] Confirm safe errors do not echo rejected secret values.
- [ ] Confirm production execution is always blocked for Phase 13.
- [ ] Confirm playground disabled state blocks before all later gates.
- [ ] Confirm no dependency was added that creates network, browser, credential, OAuth, KMS,
      database, Redis, queue, Docker, environment, time, randomness, process, or host behavior.

SDK impact review:

- [ ] Confirm SDK package source, docs, examples, package metadata, exports, and release evidence
      are unchanged.
- [ ] Confirm no SDK package depends on playground code.
- [ ] Confirm no public API route, SDK-mirrored schema, auth flow, OAuth flow, connector flow,
      provider onboarding flow, or SDK exported contract changed.

Audit and observability review:

- [ ] Confirm the slice adds no audit emission, logging, tracing, metrics, queues, request handling,
      provider routing, external calls, persistence, request IDs from real requests, or telemetry
      exporters.
- [ ] Confirm trace metadata that resembles diagnostic context is synthetic and masked.
- [ ] Confirm future integration notes are clear: app routes that call this simulator with real
      runtime context must add audit and observability handling in their own slices.

Boundary review:

- [ ] Confirm `packages/playground/src/policy-simulator.ts` imports only from allowed local package
      files.
- [ ] Confirm existing runtime apps and non-playground runtime packages do not import
      `@pine-connect/playground`.
- [ ] Confirm no Dockerfiles exist under `apps/playground` or `packages/playground`.
- [ ] Confirm no tracked generated evidence artifacts were created.

## Required Verification

Run these commands before completion:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground lint
pnpm --filter @pine-connect/playground build
git diff --check
rg -n "@pine-connect/playground|packages/playground" apps/api apps/web apps/docs packages --glob '!packages/playground/**'
find apps/playground packages/playground \( -iname '*Dockerfile*' -o -iname 'Dockerfile' \)
```

Expected result:

- [ ] `pnpm --filter @pine-connect/playground test` exits 0.
- [ ] `pnpm --filter @pine-connect/playground typecheck` exits 0.
- [ ] `pnpm --filter @pine-connect/playground lint` exits 0.
- [ ] `pnpm --filter @pine-connect/playground build` exits 0.
- [ ] `git diff --check` exits 0.
- [ ] Reverse import scan prints no reverse imports from `apps/api`, `apps/web`, `apps/docs`, or
      non-playground runtime packages.
- [ ] Dockerfile scan prints no Dockerfiles under playground paths.

Recommended additional boundary command:

```bash
pnpm smoke:phase13:playground-boundary
```

## Completion Report Requirements

Final implementation report must include:

- [ ] Files changed.
- [ ] Required decisions implemented.
- [ ] Safe reason codes and human-readable explanations added.
- [ ] Deterministic trace behavior summarized.
- [ ] Tests and checks run.
- [ ] SDK impact statement.
- [ ] Security impact and compliance statement.
- [ ] Audit eligibility statement.
- [ ] Observability eligibility statement.
- [ ] Reverse import scan result.
- [ ] Dockerfile scan result.
- [ ] Residual risk or follow-up.
- [ ] Explicit note that no commit was created unless the user separately asked for one.

Do not commit unless the user explicitly asks for a commit.
