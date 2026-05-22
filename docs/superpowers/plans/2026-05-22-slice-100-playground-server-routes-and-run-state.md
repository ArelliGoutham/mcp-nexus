# Slice 100 Playground Server Routes And Run State Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. Each task has a review gate before the next task is
> accepted. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add playground-owned server routes for run creation, deterministic step simulation, and
sanitized evidence preview.

**Architecture:** Slice 100 keeps all request handling and run state inside `apps/playground`.
Routes call playground-local server services under `apps/playground/src/server/*` and consume only
public exports from `@pine-connect/playground`; they do not import from `apps/api`, `apps/web`,
`apps/docs`, or portal packages. Run state uses a bounded in-memory store owned by the playground
server process for this slice; durable persistence is out of scope for Slice 100.

**Tech Stack:** Next.js app router route handlers, TypeScript, Vitest, public
`@pine-connect/playground` package exports, environment-driven `loadPlaygroundRuntimeConfig`,
playground-local server modules, deterministic JSON response contracts, and existing Phase 13
boundary smoke checks.

---

## Source Requirements

- Follow `docs/engineering/agent-development-process.md` exactly for TDD, reviews, verification,
  SDK impact, security, audit, observability, and completion reporting.
- Follow `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`.
- Follow the Slice 100 section in
  `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`.
- Treat `docs/superpowers/plans/2026-05-22-slice-99-playground-app-ui-shell.md` as the UI
  predecessor: Slice 99 preview-only controls may become backed by these routes in a later UI
  slice, but Slice 100 does not modify the UI shell.

## Scope

In scope:

- Add playground-owned app API routes:
  - `GET /api/playground/scenarios`
  - `POST /api/playground/runs`
  - `GET /api/playground/runs/[runId]`
  - `POST /api/playground/runs/[runId]/steps`
  - `GET /api/playground/runs/[runId]/evidence`
- Add `apps/playground/src/server/*` modules for route contracts, request IDs, config gates,
  authorization gates, in-memory run storage, simulation orchestration, evidence shaping, and safe
  error responses.
- Add route or server tests under `apps/playground/src/app/api/**` and
  `apps/playground/src/server/**`.
- Enforce `PLAYGROUND_MAX_RUN_STEPS` and `PLAYGROUND_MAX_EVIDENCE_BYTES`.
- Return safe request IDs in response headers and JSON bodies where practical.

Out of scope:

- Any code under `apps/api/**`, `apps/web/**`, or `apps/docs/**`.
- Imports from `apps/api`, `apps/web`, `apps/docs`, portal shells, portal navigation, API route
  handlers, API repositories, or API services.
- Portal links to the playground.
- Dockerfiles, container image definitions, deployment manifests, or production hostname work.
- Production provider execution, external MCP calls, real provider payloads, real credentials,
  browser storage, database persistence, Redis persistence, queues, workers, or production audit
  writes.
- SDK package changes or public SDK contract changes.
- UI changes outside tests that directly exercise server modules or route handlers.

## File Ownership

Slice 100 implementation agents may create or modify only these likely files:

- Create: `apps/playground/src/app/api/playground/scenarios/route.ts`
- Create: `apps/playground/src/app/api/playground/scenarios/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/steps/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/steps/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/evidence/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/evidence/route.test.ts`
- Create: `apps/playground/src/server/playground-api-contracts.ts`
- Create: `apps/playground/src/server/playground-api-errors.ts`
- Create: `apps/playground/src/server/playground-api-request.ts`
- Create: `apps/playground/src/server/playground-run-store.ts`
- Create: `apps/playground/src/server/playground-run-service.ts`
- Create: `apps/playground/src/server/playground-evidence-service.ts`
- Create: `apps/playground/src/server/playground-secret-redaction.ts`
- Create: matching focused tests under `apps/playground/src/server/*.test.ts`

Do not edit:

- `apps/api/**`
- `apps/web/**`
- `apps/docs/**`
- `packages/playground/**`
- `package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- Dockerfiles or deployment files
- Existing product docs
- Existing Phase 13 roadmap or Slice 99 plan during Slice 100 implementation

This plan file is the only file created by this spec-writing task.

## Route Contract

All route responses must be JSON and include `x-playground-request-id` when a request ID can be
created. JSON bodies must include the same safe `requestId` value.

Successful response shape:

```ts
type PlaygroundApiSuccess<T> = {
  ok: true;
  requestId: string;
  data: T;
};
```

Safe error response shape:

```ts
type PlaygroundApiErrorBody = {
  ok: false;
  requestId: string;
  error: {
    code:
      | 'playground_disabled'
      | 'playground_unauthorized'
      | 'playground_unsafe_mode'
      | 'playground_not_found'
      | 'playground_invalid_input'
      | 'playground_max_steps'
      | 'playground_evidence_too_large';
    message: string;
    safeReason: string;
  };
};
```

Safe error mapping:

| Condition | Status | Code | Safe reason |
| --- | ---: | --- | --- |
| `PLAYGROUND_ENABLED=false` | 403 | `playground_disabled` | `Set PLAYGROUND_ENABLED=true for this standalone service.` |
| `PLAYGROUND_AUTH_MODE` requires auth and no accepted playground-local authorization is present | 401 | `playground_unauthorized` | `A playground request authorization header is required.` |
| `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true`, unsafe execution mode, or non-simulation execution request | 403 | `playground_unsafe_mode` | `Production execution and external provider calls are blocked in Slice 100.` |
| Unknown `runId` or `scenarioId` | 404 | `playground_not_found` | `The requested playground resource was not found.` |
| Malformed JSON, unknown client profile, invalid step request, oversized field, or unsupported method | 400 | `playground_invalid_input` | `The request body does not match the playground route contract.` |
| Step count would exceed `PLAYGROUND_MAX_RUN_STEPS` | 409 | `playground_max_steps` | `The run reached its configured step limit.` |
| Evidence preview would exceed `PLAYGROUND_MAX_EVIDENCE_BYTES` | 413 | `playground_evidence_too_large` | `The sanitized evidence preview exceeds the configured byte limit.` |

Route-specific data contracts:

```ts
type PlaygroundScenarioListResponse = {
  scenarios: readonly {
    id: string;
    label: string;
    summary: string;
    actor: unknown;
    environment: unknown;
    stepCount: number;
  }[];
};

type PlaygroundCreateRunRequest = {
  scenarioId: string;
  clientProfileId?: 'generic_mcp_client' | 'claude_desktop_like' | 'chatgpt_connector_like';
};

type PlaygroundRunResponse = {
  run: {
    id: string;
    scenarioId: string;
    clientProfileId: string;
    status: 'created' | 'running' | 'completed' | 'blocked';
    createdAt: string;
    updatedAt: string;
    stepCount: number;
    maxSteps: number;
    evidenceBytes: number;
  };
};

type PlaygroundCreateStepRequest = {
  action: 'simulate_next_step';
};

type PlaygroundStepResponse = {
  run: PlaygroundRunResponse['run'];
  step: {
    id: string;
    index: number;
    scenarioStepId: string;
    label: string;
    kind: string;
    decision: string;
    reasonCode: string;
    mcpMessages: readonly unknown[];
    trace: readonly unknown[];
    createdAt: string;
  };
};

type PlaygroundEvidencePreviewResponse = {
  run: PlaygroundRunResponse['run'];
  evidence: {
    title: 'Synthetic evidence preview';
    format: 'playground-sanitized-json';
    byteLength: number;
    generatedAt: string;
    summary: {
      scenarioId: string;
      clientProfileId: string;
      runId: string;
      stepCount: number;
      status: string;
    };
    steps: readonly unknown[];
  };
};
```

## Storage Approach

Slice 100 uses a bounded in-memory run store owned by `apps/playground/src/server` only.

Rules:

- Store is module-local to `apps/playground`; do not export it from package boundaries.
- Store must be deterministic for tests:
  - inject `now()` and `idFactory()` into the store/service in tests;
  - default production-local IDs may use `crypto.randomUUID()`;
  - timestamps use ISO strings.
- Store is bounded by environment-derived limits:
  - each run enforces `config.maxRunSteps`;
  - each evidence preview enforces `config.maxEvidenceBytes`;
  - string inputs have explicit maximum lengths before storage;
  - stored step payloads are sanitized summaries, not raw prompts or raw tool arguments.
- Store does not contain secrets:
  - no tokens, cookies, auth codes, passwords, API keys, private keys, database URLs, Redis URLs,
    provider payloads, raw prompts, raw MCP tool arguments, or live endpoints;
  - tests must assert serialized store/run/evidence output does not match secret-bearing patterns.
- Store is process-local and ephemeral:
  - data disappears on process restart;
  - cross-instance consistency is not promised;
  - durable storage is outside Slice 100 and must be planned as a separate slice.

## Security Rules

Routes must fail closed and remain simulation-only.

Required rules:

- `PLAYGROUND_ENABLED=false` blocks scenarios, run creation, run retrieval, step simulation, and
  evidence preview with `playground_disabled`.
- If `PLAYGROUND_AUTH_MODE=disabled`, routes may accept local requests without identity but must not
  imply a real actor.
- If `PLAYGROUND_AUTH_MODE=oauth` or `service-token`, Slice 100 must either validate a
  playground-local test authorization contract or fail closed with `playground_unauthorized`. Do not
  import auth helpers from `apps/api`.
- `PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true` must fail closed with `playground_unsafe_mode`; this
  matches the existing config posture where production execution is unsupported.
- No external HTTP calls, MCP calls, provider calls, browser storage, database access, Redis access,
  queue jobs, workers, or production execution.
- Do not accept or store raw prompts, raw tool arguments, provider payloads, tokens, cookies, auth
  codes, passwords, private keys, API keys, database URLs, or Redis URLs.
- Sanitize every route input before it can reach the run store.
- Evidence preview is generated from sanitized run state only.
- Logs, if any are introduced, must contain only request ID, route name, safe error code, scenario
  ID, run ID, and counts.

## Observability And Audit Eligibility

Audit eligibility: not applicable for production audit writes in Slice 100 because routes do not
access real user, provider, registry, or policy data, do not execute sandbox tools, and do not cross
the standalone app boundary to call production audit infrastructure. Do not import audit writers
from `apps/api`.

Observability eligibility: applicable because Slice 100 adds server request handlers and safe error
paths.

Exact handling:

- Add `createPlaygroundRequestContext(request)` in
  `apps/playground/src/server/playground-api-request.ts`.
- Read an inbound `x-request-id` only if it is a short safe token matching
  `/^[A-Za-z0-9._:-]{1,80}$/u`; otherwise generate `pgreq_<safe-id>`.
- Return `x-playground-request-id` on every route response where practical.
- Include `requestId` in every success and error JSON body.
- Phase 13 blocked-versus-executed counters are explicitly deferred out of Slice 100 because this
  slice does not introduce a metrics sink, trace exporter, queue, or durable telemetry store. Slice
  100 must still expose safe status/error codes and request IDs so a later observability slice can
  derive counters without raw prompts, raw tool arguments, provider payloads, or credentials.
- Do not write production audit events in this slice.
- Do not add metrics or trace exporters in this slice.
- Structured logs are optional; if an implementation adds them, tests must verify no secret-bearing
  values are logged.

## SDK Impact Review

SDK impact: not applicable by default because these routes are playground-internal app API
contracts for the standalone playground service and do not change public MCP Nexus API contracts,
SDK packages, SDK docs, auth headers, OAuth flows, connector flows, or documented SDK behavior.

If implementation discovers that a public SDK or documented API contract must change, stop Slice
100 and create a new plan. Do not expand this slice into SDK work.

## Architecture Boundaries

- Route handlers parse the request, build a request context, call a server service, and convert
  known errors into safe JSON responses.
- `playground-run-service.ts` owns use cases: list scenarios, create run, get run, simulate step.
- `playground-run-store.ts` owns in-memory persistence and bound checks.
- `playground-evidence-service.ts` owns sanitized evidence preview shaping and byte-limit checks.
- `playground-api-contracts.ts` owns route request/response types and narrow parsers.
- `playground-api-errors.ts` owns typed errors and response conversion.
- `playground-secret-redaction.ts` owns secret-pattern checks and rejection helpers.
- Business decisions do not live directly in route handlers.

## Subagent-Driven Execution

Use `superpowers:subagent-driven-development` for implementation. Recommended task split:

- Subagent A: request/error/secret contract tests and modules under `apps/playground/src/server`.
- Subagent B: in-memory store and run service tests/modules under `apps/playground/src/server`.
- Subagent C: scenarios and runs route tests/handlers.
- Subagent D: get-run, steps, and evidence route tests/handlers.
- Subagent E: boundary, security, SDK, audit/observability, and final verification review.

Run Subagent A before B, B before C/D, and E after all route handlers exist. C and D may run in
parallel only after B is accepted and only if their owned route files do not overlap.

Every subagent must report:

- failing test command and expected failure;
- implementation files touched;
- focused passing verification;
- spec compliance against this plan and the Phase 13 product doc;
- SDK impact;
- security review;
- audit and observability eligibility;
- architecture boundary review;
- residual risk.

## TDD Implementation Tasks

### Task 1: Safe API Contracts, Request IDs, Errors, And Secret Rejection

**Files:**

- Create: `apps/playground/src/server/playground-api-contracts.ts`
- Create: `apps/playground/src/server/playground-api-errors.ts`
- Create: `apps/playground/src/server/playground-api-request.ts`
- Create: `apps/playground/src/server/playground-secret-redaction.ts`
- Create: `apps/playground/src/server/playground-api-contracts.test.ts`
- Create: `apps/playground/src/server/playground-api-errors.test.ts`
- Create: `apps/playground/src/server/playground-api-request.test.ts`
- Create: `apps/playground/src/server/playground-secret-redaction.test.ts`

- [ ] **Step 1: Write failing tests for request IDs and safe errors**

Cover:

- inbound safe `x-request-id` is reused;
- unsafe inbound request ID is replaced;
- generated IDs start with `pgreq_`;
- every known error maps to the exact status/code table in this plan;
- error JSON includes `ok: false`, `requestId`, `error.code`, `error.message`, and
  `error.safeReason`;
- error JSON never echoes raw input.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-api-request.test.ts playground-api-errors.test.ts
```

Expected: FAIL because the server modules do not exist.

- [ ] **Step 2: Write failing tests for input parsing and secret rejection**

Cover:

- valid create-run body accepts `scenarioId` and optional `clientProfileId`;
- invalid JSON returns `playground_invalid_input`;
- unknown client profile returns `playground_invalid_input`;
- step body accepts only `{ "action": "simulate_next_step" }`;
- bodies containing `Bearer`, `refresh_token`, `access_token`, `api_key`, `set-cookie`, `cookie:`,
  `password`, `private key`, `postgres://`, `postgresql://`, `redis://`, or `rediss://` are
  rejected before storage.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-api-contracts.test.ts playground-secret-redaction.test.ts
```

Expected: FAIL because the parser and secret rejection modules do not exist.

- [ ] **Step 3: Implement the minimal server contract modules**

Implement only the contract, request context, error, and secret-pattern helpers needed for the
tests. Keep exported types and functions playground-local under `apps/playground/src/server`.

- [ ] **Step 4: Run focused tests and confirm they pass**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-api-contracts.test.ts playground-api-errors.test.ts playground-api-request.test.ts playground-secret-redaction.test.ts
```

Expected: PASS.

**Review Gate 1:**

- [ ] Confirm no files outside `apps/playground/src/server/*` were changed for this task.
- [ ] Confirm no imports from `apps/api`, `apps/web`, or `apps/docs`.
- [ ] Confirm secret-bearing input is rejected before any store/service call.
- [ ] Report SDK impact as not applicable unless a public contract was changed.
- [ ] Report observability eligibility as applicable with request ID handling covered.

### Task 2: Bounded In-Memory Run Store

**Files:**

- Create: `apps/playground/src/server/playground-run-store.ts`
- Create: `apps/playground/src/server/playground-run-store.test.ts`

- [ ] **Step 1: Write failing tests for deterministic bounded storage**

Cover:

- `createRun` stores `id`, `scenarioId`, `clientProfileId`, status, ISO timestamps, zero steps,
  `maxSteps`, and zero evidence bytes;
- injected `idFactory()` and `now()` make output deterministic;
- `getRun` returns a copy that callers cannot mutate into stored state;
- adding steps increments `stepCount` and updates `updatedAt`;
- adding a step beyond `maxRunSteps` throws `playground_max_steps`;
- stored run serialization does not contain secret-bearing patterns.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-run-store.test.ts
```

Expected: FAIL because the run store does not exist.

- [ ] **Step 2: Implement the minimal in-memory store**

Implement a module-local `Map`-backed store factory with dependency injection for tests. Do not add
database, Redis, queue, browser storage, or filesystem persistence.

- [ ] **Step 3: Run focused store tests and confirm they pass**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-run-store.test.ts
```

Expected: PASS.

**Review Gate 2:**

- [ ] Confirm the store is process-local and bounded by per-run `maxRunSteps`.
- [ ] Confirm the store contains sanitized summaries only.
- [ ] Confirm no durable persistence or external calls were introduced.
- [ ] Confirm no package files, lockfiles, Dockerfiles, or product docs changed.

### Task 3: Run Service And Evidence Preview Service

**Files:**

- Create: `apps/playground/src/server/playground-run-service.ts`
- Create: `apps/playground/src/server/playground-run-service.test.ts`
- Create: `apps/playground/src/server/playground-evidence-service.ts`
- Create: `apps/playground/src/server/playground-evidence-service.test.ts`

- [ ] **Step 1: Write failing tests for scenarios, run creation, get run, and step simulation**

Cover:

- scenarios are served from public `@pine-connect/playground` exports;
- disabled config rejects scenario listing and run actions with `playground_disabled`;
- production execution opt-in rejects run actions with `playground_unsafe_mode`;
- auth modes other than `disabled` fail closed with `playground_unauthorized` unless the
  implementation defines a playground-local accepted authorization contract in this task;
- unknown scenario ID returns `playground_not_found`;
- create run defaults to `generic_mcp_client`;
- get run returns the persisted run summary;
- step simulation appends deterministic sanitized step summaries;
- step simulation never performs external calls;
- max steps returns `playground_max_steps`.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-run-service.test.ts
```

Expected: FAIL because the run service does not exist.

- [ ] **Step 2: Write failing tests for evidence preview**

Cover:

- evidence is derived from sanitized stored run state only;
- evidence includes title, format, byte length, generated timestamp, run summary, and sanitized
  steps;
- unknown run ID returns `playground_not_found`;
- evidence larger than `maxEvidenceBytes` returns `playground_evidence_too_large`;
- serialized evidence does not contain raw prompts, raw MCP tool args, provider payloads, tokens,
  cookies, auth codes, passwords, private keys, database URLs, or Redis URLs.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-evidence-service.test.ts
```

Expected: FAIL because the evidence service does not exist.

- [ ] **Step 3: Implement run and evidence services**

Use public exports from `@pine-connect/playground` for scenarios, MCP transcript examples, and
policy decisions. Keep all generated run steps deterministic and sanitized. Service code may call
the in-memory store and local contract helpers only.

- [ ] **Step 4: Run focused service tests and confirm they pass**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- playground-run-service.test.ts playground-evidence-service.test.ts
```

Expected: PASS.

**Review Gate 3:**

- [ ] Confirm run services import from `@pine-connect/playground`, not `packages/playground/src/*`.
- [ ] Confirm no route handler owns business decisions.
- [ ] Confirm disabled, unauthorized, unsafe mode, not found, max steps, and evidence-too-large
      paths are covered by tests.
- [ ] Confirm security review covers stored state and evidence output.

### Task 4: Scenarios And Create-Run Routes

**Files:**

- Create: `apps/playground/src/app/api/playground/scenarios/route.ts`
- Create: `apps/playground/src/app/api/playground/scenarios/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/route.test.ts`

- [ ] **Step 1: Write failing route tests for `GET /api/playground/scenarios`**

Cover:

- enabled config returns `200`, `ok: true`, `requestId`, scenario summaries, and
  `x-playground-request-id`;
- disabled config returns `403` with `playground_disabled`;
- non-disabled auth mode without accepted authorization returns `401 playground_unauthorized`;
- production opt-in returns `403` with `playground_unsafe_mode`;
- response body does not contain secret-bearing patterns.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- scenarios/route.test.ts
```

Expected: FAIL because the scenarios route does not exist.

- [ ] **Step 2: Write failing route tests for `POST /api/playground/runs`**

Cover:

- valid body creates a run and returns `201`;
- missing or unknown scenario ID returns `playground_not_found` or `playground_invalid_input` as
  appropriate;
- disabled config returns `playground_disabled`;
- non-disabled auth mode without accepted authorization returns `playground_unauthorized`;
- production opt-in returns `playground_unsafe_mode`;
- secret-bearing body is rejected with `playground_invalid_input`;
- response includes `x-playground-request-id`.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- runs/route.test.ts
```

Expected: FAIL because the runs route does not exist.

- [ ] **Step 3: Implement scenarios and create-run route handlers**

Route handlers must parse request input, create request context, call the run service, and map
known errors to safe JSON. Keep route files thin.

- [ ] **Step 4: Run focused route tests and confirm they pass**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- scenarios/route.test.ts runs/route.test.ts
```

Expected: PASS.

**Review Gate 4:**

- [ ] Confirm route files live under `apps/playground/src/app/api/playground/**`.
- [ ] Confirm no `apps/api` files changed and no portal links were added.
- [ ] Confirm route handlers return request IDs in headers and bodies.
- [ ] Confirm no production audit writes or external calls were added.

### Task 5: Get-Run, Step Simulation, And Evidence Routes

**Files:**

- Create: `apps/playground/src/app/api/playground/runs/[runId]/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/steps/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/steps/route.test.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/evidence/route.ts`
- Create: `apps/playground/src/app/api/playground/runs/[runId]/evidence/route.test.ts`

- [ ] **Step 1: Write failing route tests for `GET /api/playground/runs/[runId]`**

Cover:

- existing run returns `200`, run summary, and request ID;
- unknown run returns `404 playground_not_found`;
- disabled config returns `403 playground_disabled`;
- non-disabled auth mode without accepted authorization returns `401 playground_unauthorized`;
- unsafe config returns `403 playground_unsafe_mode`;
- response is secret-free.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- runs/\\[runId\\]/route.test.ts
```

Expected: FAIL because the get-run route does not exist.

- [ ] **Step 2: Write failing route tests for `POST /api/playground/runs/[runId]/steps`**

Cover:

- valid `{ "action": "simulate_next_step" }` appends and returns one deterministic step;
- invalid action returns `400 playground_invalid_input`;
- unknown run returns `404 playground_not_found`;
- disabled config returns `403 playground_disabled`;
- non-disabled auth mode without accepted authorization returns `401 playground_unauthorized`;
- unsafe config returns `403 playground_unsafe_mode`;
- max steps returns `409 playground_max_steps`;
- step response contains sanitized MCP messages and policy trace only;
- no external calls are made.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- runs/\\[runId\\]/steps/route.test.ts
```

Expected: FAIL because the steps route does not exist.

- [ ] **Step 3: Write failing route tests for `GET /api/playground/runs/[runId]/evidence`**

Cover:

- existing run returns `200`, synthetic evidence preview, byte length, and request ID;
- unknown run returns `404 playground_not_found`;
- disabled config returns `403 playground_disabled`;
- non-disabled auth mode without accepted authorization returns `401 playground_unauthorized`;
- evidence larger than configured limit returns `413 playground_evidence_too_large`;
- response is secret-free and contains no raw prompts, raw tool args, provider payloads, tokens,
  cookies, auth codes, passwords, private keys, database URLs, or Redis URLs.

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- runs/\\[runId\\]/evidence/route.test.ts
```

Expected: FAIL because the evidence route does not exist.

- [ ] **Step 4: Implement get-run, steps, and evidence route handlers**

Keep handlers thin. Use local service methods, contract parsers, request context helpers, and safe
error conversion.

- [ ] **Step 5: Run focused route tests and confirm they pass**

Run:

```bash
pnpm --filter @pine-connect/playground-app test -- runs/\\[runId\\]/route.test.ts runs/\\[runId\\]/steps/route.test.ts runs/\\[runId\\]/evidence/route.test.ts
```

Expected: PASS.

**Review Gate 5:**

- [ ] Confirm step simulation remains deterministic and simulation-only.
- [ ] Confirm evidence is bounded by `PLAYGROUND_MAX_EVIDENCE_BYTES`.
- [ ] Confirm no raw prompts, raw tool args, provider payloads, or credentials appear in route
      responses or tests.
- [ ] Confirm no route imports from `apps/api`, `apps/web`, or `apps/docs`.

### Task 6: Boundary, Compliance, And Final Verification

**Files:**

- No new implementation files unless a missing test is discovered under the allowed Slice 100 file
  set.

- [ ] **Step 1: Run app route and server tests**

Run:

```bash
pnpm --filter @pine-connect/playground-app test
```

Expected: PASS.

- [ ] **Step 2: Run typecheck**

Run:

```bash
pnpm --filter @pine-connect/playground-app typecheck
```

Expected: PASS.

- [ ] **Step 3: Run lint**

Run:

```bash
pnpm --filter @pine-connect/playground-app lint
```

Expected: PASS.

- [ ] **Step 4: Run Phase 13 boundary smoke**

Run:

```bash
pnpm smoke:phase13:playground-boundary
```

Expected: PASS.

- [ ] **Step 5: Verify no Slice 100 additions under `apps/api`**

Run:

```bash
rg -n "playground" apps/api || true
```

Expected: no Slice 100 additions. Existing historical matches, if any, must be inspected and
reported as pre-existing or unrelated.

- [ ] **Step 6: Run whitespace diff check**

Run:

```bash
git diff --check
```

Expected: PASS with no whitespace errors.

- [ ] **Step 7: Complete required reviews**

Report exactly:

```text
SDK impact: not applicable because Slice 100 introduces playground-internal app API routes for the standalone playground service and does not change SDK packages, public MCP Nexus API contracts, auth headers, OAuth flows, connector flows, or documented SDK behavior.
Security impact: applicable
Security compliance: passed
Security verification: reviewed Slice 100 route handlers, server services, run store, evidence output, tests, and grep boundary checks for secret-bearing values and production execution paths.
Audit eligibility: not applicable because Slice 100 does not access real user, provider, registry, or policy data, does not execute sandbox tools, and does not import or write production audit infrastructure across app boundaries.
Audit compliance: not applicable
Observability eligibility: applicable because Slice 100 adds server request handlers and safe error paths.
Observability compliance: passed
Observability verification: route responses include safe request IDs in x-playground-request-id headers and JSON bodies; blocked-versus-executed counters are explicitly deferred to a later observability/release slice because Slice 100 adds no metrics sink, trace exporter, queue, or durable telemetry store; no production audit, metrics, or trace exporters were added.
```

**Review Gate 6:**

- [ ] Confirm `git diff --name-only` contains only allowed Slice 100 files.
- [ ] Confirm `rg -n "from ['\\\"](?:.*apps/api|.*apps/web|.*apps/docs)|@pine-connect/(?:api|web|docs)" apps/playground/src || true`
      shows no forbidden imports.
- [ ] Confirm `find apps/playground -iname '*dockerfile*' -o -name 'Dockerfile'` shows no
      Dockerfiles.
- [ ] Confirm every route has tests for disabled state, unauthorized auth mode, production opt-in
      fail-closed, limits, and no secrets.

## Required Final Verification Commands

Run these before claiming Slice 100 implementation complete:

```bash
pnpm --filter @pine-connect/playground-app test
pnpm --filter @pine-connect/playground-app typecheck
pnpm --filter @pine-connect/playground-app lint
pnpm smoke:phase13:playground-boundary
rg -n "playground" apps/api || true
git diff --check
```

## Completion Criteria

Slice 100 is complete only when:

- All five playground-owned route handlers exist under `apps/playground/src/app/api/playground/**`.
- Server logic lives under `apps/playground/src/server/**`.
- Run state is bounded, deterministic in tests, in-memory, process-local, and secret-free.
- Disabled, unauthorized, unsafe mode, not found, invalid input, max steps, and evidence-too-large
  errors use the safe error contract.
- Evidence preview is sanitized and bounded by `PLAYGROUND_MAX_EVIDENCE_BYTES`.
- Step simulation is deterministic and does not call external providers.
- No `apps/api`, `apps/web`, `apps/docs`, portal link, Dockerfile, package file, lockfile, or
  existing product doc changes were made.
- SDK impact, security, audit eligibility, observability eligibility, architecture boundary, and
  final verification reports are complete.
