# Phase 13 Playground Service Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. Each slice must use focused implementation subagents
> plus separate spec, code quality, security, SDK impact, audit, observability, and verification
> reviews before completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build MCP Nexus Playground as a standalone deployable service and modular monolith
package without coupling existing API/web/docs runtime packages to playground code.

**Architecture:** Phase 13 creates `apps/playground` as a separately deployed app and
`packages/playground` as the playground domain package. The playground talks to MCP Nexus APIs over
HTTP when runtime data is needed; the existing `apps/api`, `apps/web`, `apps/docs`, and portal
packages must not import `packages/playground`.

**Tech Stack:** Next.js 15, React 19, TypeScript, `packages/config`, `packages/security`, optional
SDK client contracts, Node.js smoke scripts, pnpm workspace scripts, sanitized evidence templates,
and existing MCP Nexus design tokens. Dockerfiles and container image definitions are deferred to
the final project deployment phase.

---

## Scope Decision

Phase 13 creates a separate playground service, not an embedded portal feature.

In scope:

- `apps/playground`
- `packages/playground`
- environment-driven config
- simulation-first MCP client playground
- sandbox-only local/mock execution with explicit gates
- sanitized evidence export
- independent smoke and release evidence

Out of scope:

- imports from `apps/api`, `apps/web`, or `apps/docs` into playground internals;
- imports from existing runtime apps into `packages/playground`;
- default portal links into the playground;
- production provider execution;
- real payment execution;
- real provider credential handling;
- public deployment or hostname provisioning.
- Dockerfile or final container image creation.

## Required Process

- [ ] Strictly follow `docs/engineering/agent-development-process.md` for every coding task.
- [ ] Use a dedicated worktree per slice or per tightly coupled slice group.
- [ ] Dispatch implementation subagents only; Phase 13 implementation must not be completed inline.
- [ ] Give each subagent a single slice, owned files, and explicit non-overlap boundaries.
- [ ] Run independent tasks in parallel subagents only when their owned files and responsibilities do
      not overlap.
- [ ] Run dependent tasks, shared-file changes, and integration checkpoints sequentially through
      scoped subagents.
- [ ] Run spec review after each slice against the Phase 13 product doc and this roadmap.
- [ ] Run code quality review after each slice.
- [ ] Run security review after each slice.
- [ ] Run SDK impact review after each slice.
- [ ] Run audit and observability eligibility review after each slice.
- [ ] Run UI/UX standards review for every playground surface against the MCP Nexus app standards
      and `docs/design/mcp-nexus-design-prototype.html`.
- [ ] Run focused verification before committing each slice.
- [ ] Reject completion if playground code introduces reverse dependencies into `apps/api`,
      `apps/web`, `apps/docs`, or non-playground runtime packages.
- [ ] Reject completion if generated evidence or logs include secrets, raw prompts, raw tool args,
      provider payloads, auth codes, cookies, tokens, database URLs, Redis URLs, or private keys.

## Implementation Slices

### Slice 95: Playground Service Foundation

Status: Complete locally.

Evidence:

- Added standalone `apps/playground` workspace app on port 3003.
- Added isolated `packages/playground` domain/config package.
- Added environment-driven playground config defaults in `.env.example`.
- Added lockfile workspace importers for playground app/package reproducibility.
- Added `pnpm smoke:phase13:playground-boundary` to verify required files, no Dockerfiles under
  `apps/playground`, and no reverse runtime imports from existing apps or non-playground runtime
  packages.
- Verified MCP Nexus-aligned starter workbench shell with dark app styling, logo mark treatment,
  cyan actions, bordered panels, and muted metadata labels.
- No portal links, Dockerfiles, production image definitions, or live MCP execution were added.

Goal: Create the standalone playground service and domain package boundary without adding runtime
links from existing portals.

Owned files:

- Create `apps/playground/package.json`
- Create `apps/playground/tsconfig.json`
- Create `apps/playground/src/*`
- Create `packages/playground/package.json`
- Create `packages/playground/tsconfig.json`
- Create `packages/playground/src/index.ts`
- Create `packages/playground/src/config.ts`
- Create `packages/playground/src/config.test.ts`
- Modify `pnpm-workspace.yaml` if needed
- Modify `.env.example`

Tasks:

- [x] Add `apps/playground` as an independently runnable workspace app.
- [x] Add `packages/playground` with `src/index.ts` as the only public package entry point.
- [x] Add playground config parsing:
      - `PLAYGROUND_ENABLED`
      - `PLAYGROUND_PUBLIC_BASE_URL`
      - `PLAYGROUND_API_BASE_URL`
      - `PLAYGROUND_AUTH_MODE`
      - `PLAYGROUND_EXECUTION_MODE`
      - `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION`
      - `PLAYGROUND_EVIDENCE_TTL_DAYS`
      - `PLAYGROUND_MAX_RUN_STEPS`
      - `PLAYGROUND_MAX_EVIDENCE_BYTES`
      - `PLAYGROUND_SERVICE_AUDIENCE`
- [x] Add tests proving disabled-by-default behavior and production execution blocked by default.
- [x] Do not add Dockerfiles in this phase; document that container image creation is deferred to
      the final deployment phase.
- [x] Add verification that existing apps and non-playground runtime packages do not import
      `packages/playground`.

Required verification:

```bash
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground-app typecheck
rg -n "packages/playground|@pine-connect/playground" apps/api apps/web apps/docs packages --glob '!packages/playground/**'
git diff --check
```

Security review:

- Confirm no service token, hostname, endpoint, role, provider, connector, tool, or environment is
  hardcoded.
- Confirm no Dockerfile or production image build definition is added during Phase 13.

SDK impact:

- Usually not applicable unless the playground consumes SDK client contracts. If it does, verify the
  SDK contract remains compatible and no SDK package begins depending on playground code.

### Slice 96: Playground Scenario Catalog

Goal: Build a deterministic scenario catalog for common MCP Nexus flows without executing external
providers.

Owned files:

- Create `packages/playground/src/scenarios.ts`
- Create `packages/playground/src/scenarios.test.ts`
- Create `packages/playground/src/types.ts`
- Modify `packages/playground/src/index.ts`

Tasks:

- [ ] Define scenario types:
      - `PlaygroundScenario`
      - `PlaygroundScenarioStep`
      - `PlaygroundActorProfile`
      - `PlaygroundEnvironmentProfile`
- [ ] Add scenarios:
      - AI client OAuth start;
      - `initialize`;
      - `tools/list`;
      - allowed `tools/call`;
      - denied `tools/call`;
      - high-risk confirmation required;
      - rate-limit blocked;
      - kill-switch blocked;
      - reconnect required.
- [ ] Add stable scenario IDs and display labels.
- [ ] Add tests that scenario IDs are unique and scenario steps are deterministic.
- [ ] Add tests that no scenario embeds real provider URLs, tokens, cookies, auth codes, or raw
      provider payloads.

Required verification:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
git diff --check
```

### Slice 97: MCP Client Simulator

Goal: Simulate MCP client messages and responses for Claude-like, ChatGPT-like, and generic MCP
client profiles.

Owned files:

- Create `packages/playground/src/mcp-client-simulator.ts`
- Create `packages/playground/src/mcp-client-simulator.test.ts`
- Modify `packages/playground/src/types.ts`
- Modify `packages/playground/src/index.ts`

Tasks:

- [ ] Define safe MCP request and response types for:
      - `initialize`;
      - `notifications/initialized`;
      - `tools/list`;
      - `tools/call`.
- [ ] Add client profiles:
      - `generic_mcp_client`;
      - `claude_desktop_like`;
      - `chatgpt_connector_like`.
- [ ] Generate sanitized JSON-RPC examples.
- [ ] Redact or reject secret-bearing fields in generated examples.
- [ ] Add tests for deterministic output and secret rejection.

Required verification:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
git diff --check
```

### Slice 98: Permission And Runtime Safety Simulator

Goal: Simulate permission, risk, confirmation, rate-limit, kill-switch, and reconnect decisions
without invoking the real gateway.

Owned files:

- Create `packages/playground/src/policy-simulator.ts`
- Create `packages/playground/src/policy-simulator.test.ts`
- Modify `packages/playground/src/types.ts`
- Modify `packages/playground/src/index.ts`

Tasks:

- [ ] Define `PlaygroundPolicyInput`.
- [ ] Define `PlaygroundPolicyDecision`.
- [ ] Implement decisions:
      - allowed;
      - denied missing permission;
      - denied missing provider scope;
      - confirmation required;
      - rate-limit blocked;
      - kill-switch blocked;
      - reconnect required;
      - playground disabled;
      - production execution blocked.
- [ ] Include safe reason codes and human-readable explanations.
- [ ] Add tests for each decision path.
- [ ] Add tests proving the simulator never produces raw secrets in decision traces.

Required verification:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
git diff --check
```

### Slice 99: Playground App UI Shell

Goal: Add the standalone playground UI shell with MCP Nexus app design language and no dependency on
existing portal navigation.

Owned files:

- Create `apps/playground/src/app/*` or equivalent app routes
- Create `apps/playground/src/components/*`
- Create `apps/playground/src/styles/*`
- Create `apps/playground/src/lib/*`
- Create focused UI tests where the stack supports them

Tasks:

- [ ] Add a first-screen usable playground, not a landing page.
- [ ] Add panels:
      - scenario catalog;
      - actor/context selector;
      - connector/tool selector;
      - simulated AI-client transcript;
      - MCP JSON-RPC viewer;
      - policy decision trace;
      - evidence preview.
- [ ] Make simulation versus sandbox execution visually distinct.
- [ ] Use MCP Nexus theme tokens, logo style, top-bar treatment, panel styling, button treatment,
      typography, metadata sizing, and access-state patterns from the app surfaces and
      `docs/design/mcp-nexus-design-prototype.html`.
- [ ] Reject any new visual language that does not match the customer, admin, developer, and docs
      MCP Nexus standards.
- [ ] Avoid portal top/side nav duplication from existing apps.
- [ ] Add a disabled state when `PLAYGROUND_ENABLED=false`.

Required verification:

```bash
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app test
git diff --check
```

### Slice 100: Playground Server Routes And Run State

Goal: Add playground-owned server routes for run creation, step simulation, and evidence preview.

Owned files:

- Create `apps/playground/src/app/api/playground/scenarios/route.ts`
- Create `apps/playground/src/app/api/playground/runs/route.ts`
- Create `apps/playground/src/app/api/playground/runs/[runId]/route.ts`
- Create `apps/playground/src/app/api/playground/runs/[runId]/steps/route.ts`
- Create `apps/playground/src/app/api/playground/runs/[runId]/evidence/route.ts`
- Create `apps/playground/src/server/*`
- Create route tests where practical

Tasks:

- [ ] Serve scenarios from `packages/playground`.
- [ ] Create bounded playground runs.
- [ ] Add run step simulation.
- [ ] Enforce `PLAYGROUND_MAX_RUN_STEPS`.
- [ ] Enforce `PLAYGROUND_MAX_EVIDENCE_BYTES`.
- [ ] Return safe errors for disabled, unauthorized, unsafe mode, not found, and evidence too large.
- [ ] Avoid writing playground routes into `apps/api`.

Required verification:

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
rg -n "playground" apps/api
git diff --check
```

### Slice 101: Sandbox Local MCP Runner

Goal: Add optional sandbox execution for approved local/mock MCP targets only.

Owned files:

- Create `packages/playground/src/sandbox-runner.ts`
- Create `packages/playground/src/sandbox-runner.test.ts`
- Modify `apps/playground/src/server/*`
- Modify `.env.example`

Tasks:

- [ ] Add sandbox target configuration through environment or safe API response.
- [ ] Block sandbox execution unless:
      - playground is enabled;
      - execution mode is `sandbox`;
      - production execution is false;
      - target is explicitly sandbox-safe;
      - tool is not restricted or confirmation is simulated.
- [ ] Add bounded timeouts.
- [ ] Store only sanitized summaries.
- [ ] Add tests for every blocked path.

Required verification:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
git diff --check
```

### Slice 102: Evidence Export And Release Gate

Goal: Add sanitized evidence export and Phase 13 release smoke coverage.

Owned files:

- Create `docs/templates/phase-13-playground-release-evidence.md`
- Create `scripts/smoke/phase-13-playground-release-report.mjs`
- Create `scripts/smoke/phase-13-playground-release-report.test.mjs`
- Modify `package.json`
- Modify `docs/product/2026-05-05-pine-connect-phase-tracker.md`

Tasks:

- [ ] Generate `.tmp/phase-13-playground-release-evidence.md`.
- [ ] Verify service separation:
      - playground app exists;
      - playground package exists;
      - no playground Dockerfile exists;
      - existing API/web/docs runtime packages do not import playground.
- [ ] Verify safety boundaries:
      - production execution blocked by default;
      - generated evidence has no secrets;
      - no raw provider payloads, raw prompts, or raw MCP tool arguments.
- [ ] Add root script `smoke:phase13:playground-release`.
- [ ] Update phase tracker with local completion/residual operator-owned work.

Required verification:

```bash
pnpm smoke:phase13:playground-release
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

## Final Phase 13 Verification

Run these before Phase 13 is considered locally complete:

```bash
pnpm smoke:phase13:playground-release
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/docs check
git diff --check
git ls-files '.tmp/**' 'outputs/**' '*.tgz' '*.tar.gz'
```

Completion requires:

- no reverse runtime imports from existing API/web/docs packages into playground;
- no Dockerfiles or final container image build definitions added during Phase 13;
- no tracked generated evidence artifacts;
- no secrets in docs, scripts, configs, tests, screenshots, or evidence;
- explicit residual operator-owned deployment work documented;
- final subagent review returns PASS.
