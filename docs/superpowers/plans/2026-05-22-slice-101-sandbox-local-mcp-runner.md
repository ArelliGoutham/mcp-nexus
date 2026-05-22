# Slice 101 Sandbox Local MCP Runner Implementation Plan

**Status:** Planned
**Date:** 2026-05-22
**Phase:** Phase 13 - Playground Service
**Slice:** 101
**Branch:** `codex/slice-101-sandbox-local-mcp-runner`
**Worktree:** `.worktrees/slice-101-sandbox-local-mcp-runner`

## Objective

Add an optional sandbox execution path for the standalone MCP Nexus Playground service.
The sandbox must run only explicitly configured local/mock MCP targets, never production
providers, never raw external provider payloads, and never shell or container commands.

Slice 101 extends the Slice 100 run-step route so a playground run can either:

- continue deterministic simulation with `simulate_next_step`; or
- execute a bounded, sanitized mock sandbox step with `run_sandbox_step`.

The output remains a safe summary suitable for the playground UI and release evidence.

## Required References

Implementation agents must read and follow:

- `docs/engineering/agent-development-process.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`
- `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- `docs/superpowers/plans/2026-05-22-slice-100-playground-server-routes-and-run-state.md`

## Non-Negotiable Boundaries

- Use subagent-driven development for implementation and review.
- Use TDD or nearest practical test-first verification for every behavior change.
- Do not add Dockerfiles, compose files, image build definitions, or deployment manifests.
- Do not import from `apps/api`, `apps/web`, or `apps/docs` into `apps/playground` or
  `packages/playground`.
- Do not link existing portals to the playground.
- Do not add production provider calls, production MCP routing, shell execution, process spawning,
  or network calls.
- Do not persist real user, provider, admin, developer, organization, token, or audit data.
- Keep changing values environment-driven. No environment-specific endpoints, credentials, roles,
  tenant IDs, hostnames, or sandbox target IDs may be hardcoded into runtime config.
- Outputs must not include secrets, raw prompts, raw tool arguments, raw MCP payloads, auth codes,
  cookies, tokens, private keys, database URLs, Redis URLs, or provider payloads.

## Product Behavior

### Existing Simulation Path

`POST /api/playground/runs/[runId]/steps` with:

```json
{ "action": "simulate_next_step" }
```

must continue to append a deterministic simulated step. This path remains allowed when
`PLAYGROUND_EXECUTION_MODE=simulation` and when `PLAYGROUND_EXECUTION_MODE=sandbox`.

### New Sandbox Path

`POST /api/playground/runs/[runId]/steps` with:

```json
{
  "action": "run_sandbox_step",
  "targetId": "configured-target-id",
  "simulateConfirmation": false
}
```

must:

- require `PLAYGROUND_ENABLED=true`;
- require `PLAYGROUND_AUTH_MODE=disabled` for this local slice, matching Slice 100 local-mode
  behavior;
- require `PLAYGROUND_EXECUTION_MODE=sandbox`;
- require `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=false`;
- require the chosen target to be explicitly configured and sandbox safe;
- require the scenario/provider profile to match the configured target profile;
- require the tool to be allowed on the target;
- block restricted tools unless `simulateConfirmation=true`;
- apply a bounded timeout from config;
- append only a sanitized step summary;
- never expose raw request arguments or target payloads.

## Configuration Contract

Add to `PlaygroundRuntimeConfig`:

```ts
readonly sandboxDefaultTimeoutMs: number;
readonly sandboxTargets: readonly PlaygroundSandboxTargetConfig[];
```

Add new environment variables:

```text
PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS=250
PLAYGROUND_SANDBOX_TARGETS_JSON=[]
```

`PLAYGROUND_SANDBOX_TARGETS_JSON` is a JSON array of target configs:

```json
[
  {
    "id": "local_mock_catalog",
    "label": "Local mock catalog",
    "providerProfile": "mock_provider",
    "transport": "mock",
    "sandboxSafe": true,
    "allowedTools": ["mock_search_records"],
    "restrictedTools": [],
    "timeoutMs": 250
  }
]
```

Validation rules:

- array only, maximum 20 targets;
- `id`, `label`, and `providerProfile` must be non-empty, whitespace-free for IDs/profile,
  bounded-length strings;
- `transport` must be `mock`;
- `sandboxSafe` must be boolean;
- `allowedTools` and `restrictedTools` must be bounded arrays of safe tool names;
- `timeoutMs`, if provided, must be an integer within safe bounds;
- secret-bearing config is rejected.

No configured target should be enabled by default. Local users must opt in through env.

## API Contract Changes

Extend `PlaygroundCreateStepRequest` from:

```ts
{ action: 'simulate_next_step' }
```

to:

```ts
type PlaygroundCreateStepRequest =
  | { action: 'simulate_next_step' }
  | {
      action: 'run_sandbox_step';
      targetId?: string;
      simulateConfirmation?: boolean;
    };
```

The route still rejects unknown actions such as `run_real_tool`.

Add safe API error codes:

```ts
playground_sandbox_blocked
playground_sandbox_timeout
```

Safe messages must not mention raw target payloads or user-supplied values.

## Package Design

Create `packages/playground/src/sandbox-runner.ts`.

The runner is a pure local module with no app imports and no side effects outside local timers.

Core exported types:

```ts
export type PlaygroundSandboxTransport = 'mock';

export interface PlaygroundSandboxTargetConfig {
  readonly id: string;
  readonly label: string;
  readonly providerProfile: string;
  readonly transport: PlaygroundSandboxTransport;
  readonly sandboxSafe: boolean;
  readonly allowedTools: readonly string[];
  readonly restrictedTools: readonly string[];
  readonly timeoutMs?: number;
}

export interface PlaygroundSandboxRunInput {
  readonly enabled: boolean;
  readonly executionMode: PlaygroundExecutionMode;
  readonly allowProductionExecution: boolean;
  readonly target: PlaygroundSandboxTargetConfig;
  readonly providerProfile: string;
  readonly toolName: string;
  readonly riskLevel: PlaygroundPolicyRiskLevel;
  readonly simulateConfirmation: boolean;
  readonly timeoutMs: number;
}

export interface PlaygroundSandboxRunSummary {
  readonly targetId: string;
  readonly providerProfile: string;
  readonly transport: PlaygroundSandboxTransport;
  readonly toolName: string;
  readonly status: 'executed' | 'blocked' | 'timed_out';
  readonly decision: PlaygroundPolicyDecisionKind;
  readonly reasonCode: PlaygroundPolicyReasonCode;
  readonly timeoutMs: number;
  readonly elapsedMs: number;
  readonly safeResultSummary: string;
}
```

Core exported functions:

```ts
export function findPlaygroundSandboxTarget(
  targets: readonly PlaygroundSandboxTargetConfig[],
  input: { readonly targetId?: string; readonly providerProfile: string },
): PlaygroundSandboxTargetConfig | undefined;

export async function runPlaygroundSandboxTarget(
  input: PlaygroundSandboxRunInput,
): Promise<PlaygroundSandboxRunSummary>;
```

The runner must:

- block when playground disabled;
- block when execution mode is not `sandbox`;
- block when production execution is allowed;
- block when target is missing or not sandbox safe;
- block when target provider profile does not match the scenario provider profile;
- block when tool is not allowed;
- block high-risk/restricted tools unless confirmation is simulated;
- apply a timeout with `Promise.race`;
- return sanitized summaries only;
- verify summaries through existing safe JSON checks.

## App Integration

Modify `apps/playground/src/server/playground-run-service.ts`:

- keep `listScenarios`, `createRun`, and `getRun` behavior compatible with Slice 100;
- allow simulation mode and sandbox mode for read/list/create/simulated steps;
- add `runSandboxStep(runId, input)` to `PlaygroundRunService`;
- route sandbox action through the package runner;
- store only sandbox summary metadata under the step summary;
- never store raw arguments or raw target payloads;
- preserve `PLAYGROUND_MAX_RUN_STEPS`;
- keep request IDs and safe route envelopes unchanged.

Modify `apps/playground/src/app/api/playground/runs/[runId]/steps/route.ts`:

- parse the new union request;
- use `simulateNextStep` for `simulate_next_step`;
- use `runSandboxStep` for `run_sandbox_step`;
- keep runtime gates before parsing body for disabled/unauthorized/unsafe production modes where
  possible, but allow `sandbox` mode only for sandbox action.

## Test Plan

### Task 1: Spec, Baseline, And Boundary Review

- [ ] Confirm active worktree and branch.
- [ ] Read required references.
- [ ] Run baseline focused tests:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground-app test
pnpm smoke:phase13:playground-boundary
```

- [ ] Commit this plan before implementation.

### Task 2: Sandbox Config Contract

Red tests:

- [ ] `loadPlaygroundRuntimeConfig` defaults `sandboxDefaultTimeoutMs` and `sandboxTargets`.
- [ ] `PLAYGROUND_SANDBOX_DEFAULT_TIMEOUT_MS` parses within safe bounds and rejects invalid values.
- [ ] `PLAYGROUND_SANDBOX_TARGETS_JSON` parses valid mock target config.
- [ ] invalid JSON, non-array, too many targets, unsupported transport, unsafe target shapes,
      whitespace IDs, oversized arrays, and secret-bearing target config are rejected.

Green implementation:

- [ ] Add config types.
- [ ] Add parser helpers.
- [ ] Update `.env.example`.
- [ ] Export target config types where needed.

Focused verification:

```bash
pnpm --filter @pine-connect/playground test -- config.test.ts
```

### Task 3: Package Sandbox Runner

Red tests:

- [ ] Executes a safe mock target and returns only a bounded sanitized summary.
- [ ] Blocks disabled playground.
- [ ] Blocks non-sandbox execution mode.
- [ ] Blocks production execution.
- [ ] Blocks unsafe targets.
- [ ] Blocks provider profile mismatch.
- [ ] Blocks unallowed tools.
- [ ] Blocks restricted/high-risk tools unless `simulateConfirmation=true`.
- [ ] Times out when mock execution exceeds configured timeout.
- [ ] Rejects secret-bearing target or result values.

Green implementation:

- [ ] Create `packages/playground/src/sandbox-runner.ts`.
- [ ] Export runner types/functions from `packages/playground/src/index.ts`.
- [ ] Reuse existing safe JSON checks.
- [ ] Do not add external dependencies.

Focused verification:

```bash
pnpm --filter @pine-connect/playground test -- sandbox-runner.test.ts
pnpm --filter @pine-connect/playground typecheck
```

### Task 4: App Route And Run Service Integration

Red tests:

- [ ] Step route accepts `{ "action": "run_sandbox_step" }` only when sandbox mode is enabled and
      a sandbox-safe target is configured.
- [ ] Step route blocks sandbox action in simulation mode with safe `playground_sandbox_blocked`.
- [ ] Step route blocks sandbox action when no target is configured.
- [ ] Step route blocks restricted/high-risk tools unless confirmation is simulated.
- [ ] Step route stores no raw args, no raw prompts, no raw provider payloads, no tokens, no auth
      codes, and no provider response body.
- [ ] Evidence preview includes only sanitized sandbox summary.
- [ ] Unknown actions remain invalid input.

Green implementation:

- [ ] Extend `PlaygroundCreateStepRequest`.
- [ ] Add safe error codes.
- [ ] Extend `PlaygroundRunService`.
- [ ] Route sandbox step execution through the package runner.
- [ ] Keep Slice 100 unsupported method and request-ID behavior unchanged.

Focused verification:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-api-contracts.test.ts playground-api-errors.test.ts playground-run-service.test.ts 'runs/[runId]/steps/route.test.ts' 'runs/[runId]/evidence/route.test.ts'
pnpm --filter @pine-connect/playground-app typecheck
```

### Task 5: Reviews And Full Slice Verification

Run subagent reviews:

- [ ] Spec compliance review against this plan and Phase 13 docs.
- [ ] Security review.
- [ ] Audit/observability review.
- [ ] SDK impact review.
- [ ] Architecture and boundary review.

Required final commands:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
pnpm smoke:phase13:playground-boundary
rg -n "playground" apps/api || true
rg -n "from ['\"](?:.*apps/api|.*apps/web|.*apps/docs)|@pine-connect/(?:api|web|docs)" apps/playground/src packages/playground/src || true
find apps/playground packages/playground -iname '*dockerfile*' -o -name 'Dockerfile'
git diff --check
```

## Completion Report Template

```text
Slice 101 completed.

SDK impact: not applicable because Slice 101 adds playground-internal sandbox runner behavior for
the standalone playground service and does not change public MCP Nexus SDK packages, public gateway
contracts, OAuth flows, connector flows, provider onboarding flows, marketplace APIs, or SDK docs.

Security impact: applicable
Security compliance: passed
Security verification: sandbox runner gates enabled/auth/execution/production/target/tool/
confirmation/timeout paths, rejects secret-bearing config and outputs, stores only sanitized
summaries, and preserves app/package boundaries.

Audit eligibility: not applicable because Slice 101 does not access real user, provider, registry,
policy, token, or production tool-call data and does not write production audit infrastructure.

Observability eligibility: applicable because Slice 101 adds request handling and timeout/error
paths in the playground service.
Observability compliance: passed
Observability verification: route responses preserve safe request IDs and safe JSON errors; durable
metrics/traces remain deferred because Phase 13 playground has no metrics sink or trace exporter.

Verification:
- <commands and results>

Residual risk:
- Sandbox execution is mock/local only and intentionally does not start external MCP processes,
  Docker containers, or network calls in this slice.
```

