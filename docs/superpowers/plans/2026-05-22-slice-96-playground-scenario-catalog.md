# Slice 96 Playground Scenario Catalog Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. This slice has shared package type and export files, so
> most implementation work should run sequentially through scoped subagents. Steps use checkbox
> (`- [ ]`) syntax for tracking.

**Goal:** Build a deterministic scenario catalog for common MCP Nexus playground flows without
executing external providers, without embedding real provider data, and without coupling existing
runtime apps or packages to playground code.

**Product Goal:** Give Playground users and SDK-adjacent reviewers a stable, safe catalog of MCP
Nexus flow examples that can drive UI, simulator, and evidence workflows in later slices. The
catalog must explain common allow, deny, safety, rate-limit, kill-switch, reconnect, and OAuth-start
states using sanitized, deterministic data only.

**Architecture:** `packages/playground` owns scenario definitions, scenario types, deterministic
catalog exports, and tests. Scenario data is static domain data. It must not call MCP Nexus APIs,
provider APIs, OAuth providers, remote MCP servers, databases, Redis, queues, browsers, or local
network services. Existing `apps/api`, `apps/web`, `apps/docs`, portal packages, SDK packages, and
non-playground runtime packages must not import `packages/playground`.

**Tech Stack:** TypeScript, Vitest, pnpm workspaces, `packages/playground`, sanitized in-memory
fixtures, and no Dockerfiles.

---

## Process References

- Phase 13 product spec:
  `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`
- Phase 13 roadmap:
  `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- Required process:
  `docs/engineering/agent-development-process.md`
- Foundation slice:
  `docs/superpowers/plans/2026-05-22-slice-95-playground-service-foundation.md`

## Scope

In scope:

- Define strongly typed playground scenario contracts.
- Add a deterministic scenario catalog for the required MCP Nexus flows.
- Export the scenario catalog and types from `packages/playground/src/index.ts`.
- Add tests for unique scenario IDs.
- Add tests proving scenario steps are deterministic.
- Add tests proving scenario content contains no real provider URLs, tokens, cookies, auth codes, or
  raw provider payloads.
- Keep scenario data simulation-only and safe for logs, screenshots, docs, SDK examples, and release
  evidence.

Out of scope:

- External provider execution.
- Real OAuth redirects, callback handling, token exchange, token refresh, or provider reconnect.
- Real MCP server execution.
- Real provider URLs.
- Tokens, cookies, auth codes, session IDs, API keys, private keys, database URLs, Redis URLs, or
  other secrets.
- Raw provider payloads, raw MCP tool arguments from a real user, raw prompts, or raw upstream error
  bodies.
- Dockerfiles or container image build definitions.
- UI implementation in `apps/playground`.
- Calls to `apps/api`, `apps/web`, `apps/docs`, portal internals, SDK internals, databases, Redis,
  queues, KMS, Keycloak, browsers, or remote hosts.
- Reverse dependencies from existing apps/packages into `packages/playground`.

## File Ownership

Create:

- `packages/playground/src/scenarios.ts`
- `packages/playground/src/scenarios.test.ts`
- `packages/playground/src/types.ts`

Modify:

- `packages/playground/src/index.ts`

Do not modify:

- `apps/api/**`
- `apps/web/**`
- `apps/docs/**`
- `apps/playground/**`
- `packages/sdk-client/**`
- `packages/sdk-provider/**`
- `packages/sdk-safety/**`
- any non-playground runtime package
- Dockerfiles or container image build definitions

Do not create:

- `apps/playground/Dockerfile`
- any Dockerfile under `apps/playground`
- any Dockerfile under `packages/playground`
- any production image build definition

## Architecture Boundary Constraints

- [ ] Keep `packages/playground` as a leaf package for this slice.
- [ ] Do not add imports from existing runtime apps or packages into `packages/playground` unless
      they are already allowed package-level dependencies from Slice 95.
- [ ] Do not add imports from `apps/api`, `apps/web`, `apps/docs`, portal packages, SDK packages, or
      non-playground runtime packages to `packages/playground`.
- [ ] Do not add reverse imports from existing apps/packages to `@pine-connect/playground`.
- [ ] Do not add HTTP clients, provider SDKs, browser automation, database clients, Redis clients,
      queue clients, KMS clients, or OAuth clients.
- [ ] Keep all scenario data deterministic, static, and generated from local constants only.
- [ ] Expose public package surface only through `packages/playground/src/index.ts`.
- [ ] Keep scenario behavior separate from later simulator execution. This slice defines catalog
      data; it does not run scenarios.

## Scenario Contract

Define these exported types in `packages/playground/src/types.ts`:

- [ ] `PlaygroundScenario`
- [ ] `PlaygroundScenarioStep`
- [ ] `PlaygroundActorProfile`
- [ ] `PlaygroundEnvironmentProfile`

Contract expectations:

- [ ] `PlaygroundScenario.id` is stable, unique, lowercase, machine-readable, and safe for URLs or
      evidence filenames.
- [ ] `PlaygroundScenario.label` is stable and human-readable.
- [ ] `PlaygroundScenario.summary` describes the scenario without mentioning real providers,
      tenants, users, hosts, credentials, or payloads.
- [ ] `PlaygroundScenario.actor` references a sanitized `PlaygroundActorProfile`.
- [ ] `PlaygroundScenario.environment` references a sanitized `PlaygroundEnvironmentProfile`.
- [ ] `PlaygroundScenario.steps` is an ordered readonly list of deterministic
      `PlaygroundScenarioStep` objects.
- [ ] `PlaygroundScenarioStep.id` is stable within its scenario.
- [ ] `PlaygroundScenarioStep.label` is human-readable and concise.
- [ ] `PlaygroundScenarioStep.kind` uses a closed union suited to catalog display, such as
      `client_request`, `gateway_decision`, `user_action`, `server_response`, or `safety_event`.
- [ ] `PlaygroundScenarioStep.input` and `PlaygroundScenarioStep.output` contain only sanitized,
      synthetic example data.
- [ ] `PlaygroundScenarioStep.expectedDecision` uses a closed union for outcomes such as `allow`,
      `deny`, `confirmation_required`, `blocked`, or `reconnect_required`.
- [ ] `PlaygroundActorProfile` contains synthetic actor metadata only, such as role, client profile,
      organization label, and permission posture.
- [ ] `PlaygroundEnvironmentProfile` contains synthetic environment metadata only, such as
      `sandbox`, `mock`, feature flags, and safety gates.
- [ ] Use `readonly` arrays and `as const` where practical so catalog data cannot be mutated by
      consumers.
- [ ] Do not include timestamps that vary by clock time, random IDs, UUID generation, process IDs,
      local paths, hostnames, ports, locale-dependent strings, or environment-variable-dependent
      values.

## Required Scenarios

Add exactly these initial catalog scenarios unless implementation review identifies a duplicate
that must be split for clarity:

- [ ] AI client OAuth start.
- [ ] `initialize`.
- [ ] `tools/list`.
- [ ] allowed `tools/call`.
- [ ] denied `tools/call`.
- [ ] high-risk confirmation required.
- [ ] rate-limit blocked.
- [ ] kill-switch blocked.
- [ ] reconnect required.

Scenario expectations:

- [ ] AI client OAuth start uses a placeholder redirect target such as
      `https://example.invalid/oauth/authorize` only if a URL-shaped value is necessary. Prefer
      semantic placeholders over URL strings when possible.
- [ ] `initialize` shows synthetic JSON-RPC initialization shape only and no live endpoint.
- [ ] `tools/list` lists synthetic tool descriptors with non-provider-specific names.
- [ ] allowed `tools/call` demonstrates a sanitized allowed runtime decision.
- [ ] denied `tools/call` demonstrates a sanitized policy denial with a safe reason code.
- [ ] high-risk confirmation required demonstrates a safe pending-confirmation decision without
      user secrets, raw prompts, or raw tool arguments.
- [ ] rate-limit blocked demonstrates synthetic quota metadata without real tenant identifiers.
- [ ] kill-switch blocked demonstrates a synthetic emergency disable state without real admin,
      provider, or incident identifiers.
- [ ] reconnect required demonstrates synthetic expired connection state without refresh tokens,
      auth codes, cookies, or provider payloads.

## Security And Data-Hygiene Rules

- [ ] No external provider execution.
- [ ] No real provider URLs.
- [ ] No real hosts, tenant domains, callback URLs, redirect URIs, or service base URLs.
- [ ] No access tokens, refresh tokens, bearer tokens, API keys, npm tokens, service tokens, session
      tokens, JWTs, cookies, auth codes, passwords, private keys, database URLs, or Redis URLs.
- [ ] No raw provider payloads.
- [ ] No raw prompts.
- [ ] No raw MCP tool arguments captured from real users.
- [ ] No real user names, emails, organization names, provider company names, customer names,
      endpoint IDs, connection IDs, audit IDs, trace IDs, or request IDs.
- [ ] Use clearly synthetic IDs, for example `scenario_actor_reader`,
      `sandbox_connection_reconnect_required`, or `mock_request_001`.
- [ ] Use reserved documentation domains such as `example.invalid` only when a URL-shaped field is
      unavoidable.
- [ ] Prefer structured reason codes such as `permission_denied`, `rate_limit_exceeded`,
      `kill_switch_active`, and `provider_reconnect_required`.
- [ ] Tests must scan serialized scenario content for high-risk secret and provider-data patterns.
- [ ] Any field that resembles a credential must be renamed, removed, or replaced with a safe
      placeholder that cannot be mistaken for a real secret.

## SDK Impact Expectations

- [ ] Treat this slice as SDK-adjacent but not SDK-contract-changing by default.
- [ ] Do not modify SDK package source, metadata, examples, package exports, or docs.
- [ ] Do not make SDK packages import `@pine-connect/playground`.
- [ ] Do not make `packages/playground` import SDK internals.
- [ ] If implementation changes public MCP request/response shapes that SDKs mirror, stop and update
      the plan before coding because that would become SDK-impacting work.
- [ ] Completion report must state:

```text
SDK impact: not applicable because Slice 96 adds simulation-only playground catalog data and does not change SDK packages or public API contracts.
```

## Audit And Observability Expectations

Audit eligibility:

- [ ] Catalog-only static data does not emit audit events.
- [ ] Do not add audit writers, persistence, event buses, queues, or API calls.
- [ ] Ensure scenario examples that describe audit-like outcomes use masked, synthetic metadata only.
- [ ] Completion report must state:

```text
Audit eligibility: not applicable because Slice 96 adds static simulation catalog data and does not execute auth, permission, runtime, admin, or provider actions.
```

Observability eligibility:

- [ ] Catalog-only static data does not emit logs, metrics, or traces.
- [ ] Do not add logging, tracing, metric clients, request IDs from real requests, or telemetry
      exporters.
- [ ] Scenario examples may include synthetic correlation labels only if they are deterministic and
      clearly fake.
- [ ] Completion report must state:

```text
Observability eligibility: not applicable because Slice 96 adds deterministic static catalog data and no runtime request handling or external calls.
```

## Detailed Task Checklist

### Task 1: Define Scenario Types

**Files:**

- Create: `packages/playground/src/types.ts`

- [ ] **Red:** Add type-focused tests in `packages/playground/src/scenarios.test.ts` that import the
      planned catalog and assert each scenario has an ID, label, actor, environment, and at least
      one step. Run the focused test and confirm it fails because the catalog/types do not exist.
- [ ] **Green:** Create `packages/playground/src/types.ts` with the exported scenario, step, actor,
      and environment contracts.
- [ ] **Green:** Keep contracts generic enough for later simulator slices but specific enough to
      prevent unstructured raw payload dumping.
- [ ] **Refactor:** Add TSDoc only for exported cross-module types where it clarifies safe usage and
      data hygiene.

### Task 2: Add Scenario Catalog

**Files:**

- Create: `packages/playground/src/scenarios.ts`
- Modify: `packages/playground/src/index.ts`

- [ ] **Red:** Add tests expecting the nine required scenario IDs to be present in a deterministic
      order. Run the focused test and confirm it fails before catalog implementation.
- [ ] **Green:** Add `playgroundScenarios` as a readonly ordered catalog in
      `packages/playground/src/scenarios.ts`.
- [ ] **Green:** Add any helper exports needed for stable lookup, such as
      `getPlaygroundScenarioById`, only if tests or consumers need them in this slice.
- [ ] **Green:** Export scenario types and catalog exports from `packages/playground/src/index.ts`.
- [ ] **Refactor:** Keep scenario definitions readable and local. Avoid introducing factories,
      dynamic builders, or runtime validation unless they remove clear duplication.

### Task 3: Enforce Unique IDs

**Files:**

- Create/modify: `packages/playground/src/scenarios.test.ts`

- [ ] **Red:** Add a test that fails when duplicate scenario IDs exist.
- [ ] **Red:** Add a test that fails when duplicate step IDs exist within a scenario.
- [ ] **Green:** Ensure every scenario ID is unique.
- [ ] **Green:** Ensure every step ID is unique within its scenario.
- [ ] **Refactor:** Keep ID checks generic so later scenarios receive the same protection.

### Task 4: Prove Determinism

**Files:**

- Create/modify: `packages/playground/src/scenarios.test.ts`

- [ ] **Red:** Add a snapshot or stable serialization test for the complete catalog.
- [ ] **Red:** Add assertions that scenario order and step order are stable.
- [ ] **Green:** Remove any dynamic values from scenario data.
- [ ] **Green:** Confirm repeated serialization of `playgroundScenarios` produces the same output.
- [ ] **Refactor:** Prefer deterministic static objects over runtime builders.

### Task 5: Prove Data Hygiene

**Files:**

- Create/modify: `packages/playground/src/scenarios.test.ts`

- [ ] **Red:** Add serialized-catalog tests that reject:
      - real provider URLs;
      - common token/cookie/auth-code field names;
      - JWT-like strings;
      - bearer-token-like strings;
      - private key markers;
      - database URLs;
      - Redis URLs;
      - raw provider payload markers.
- [ ] **Green:** Sanitize scenario content until all data-hygiene tests pass.
- [ ] **Green:** Ensure examples use synthetic MCP Nexus concepts and reserved placeholders only.
- [ ] **Refactor:** Centralize deny-patterns in the test file so future catalog additions inherit the
      same checks.

### Task 6: Package Boundary Review

**Files:**

- Modify only owned files if fixes are needed.

- [ ] Confirm no existing app or non-playground runtime package imports `@pine-connect/playground`.
- [ ] Confirm this slice did not add imports from SDK internals, app internals, provider SDKs, HTTP
      clients, databases, Redis, queues, KMS, or OAuth clients.
- [ ] Confirm no Dockerfiles or image build definitions were added.
- [ ] Confirm public exports remain limited to `packages/playground/src/index.ts`.

## Review Gates

Spec compliance review:

- [ ] Compare implementation against the Phase 13 roadmap Slice 96 section.
- [ ] Confirm all nine required scenarios exist.
- [ ] Confirm no external provider execution exists.
- [ ] Confirm no real URLs, tokens, cookies, auth codes, or raw provider payloads exist.
- [ ] Confirm no Dockerfiles were added.
- [ ] Confirm no reverse dependencies from existing apps/packages into playground were added.

Code quality review:

- [ ] Confirm scenario types are cohesive and not overly broad raw-object dumping grounds.
- [ ] Confirm catalog data is readable, deterministic, and easy to extend.
- [ ] Confirm exported types and functions have useful names.
- [ ] Confirm no business logic was hidden in route handlers, scripts, or app code.
- [ ] Confirm tests cover uniqueness, determinism, and data hygiene.

Security review:

- [ ] Confirm the serialized catalog contains no secrets, credentials, real endpoints, real provider
      data, raw provider payloads, raw prompts, raw tool args, database URLs, Redis URLs, or private
      keys.
- [ ] Confirm scenario examples cannot trigger external execution.
- [ ] Confirm no dependency was added that creates unexpected network or credential behavior.

SDK impact review:

- [ ] Confirm SDK package source, docs, examples, package metadata, exports, and release evidence are
      unchanged.
- [ ] Confirm no SDK package depends on playground code.
- [ ] Confirm no public API contract or SDK-mirrored schema changed.

Audit and observability review:

- [ ] Confirm the slice adds no audit emission, logging, tracing, metrics, queues, request handling,
      or external calls.
- [ ] Confirm scenario examples that describe audit or observability concepts use synthetic masked
      metadata only.

## Required Verification

Run these commands before completion:

```bash
pnpm --filter @pine-connect/playground test
pnpm --filter @pine-connect/playground typecheck
git diff --check
```

Recommended boundary check before final report:

```bash
rg -n "packages/playground|@pine-connect/playground" apps/api apps/web apps/docs packages --glob '!packages/playground/**'
find apps/playground packages/playground -iname '*Dockerfile*' -o -iname 'Dockerfile'
```

Expected result:

- `pnpm --filter @pine-connect/playground test` passes.
- `pnpm --filter @pine-connect/playground typecheck` passes.
- `git diff --check` passes.
- Boundary search shows no reverse imports from existing runtime apps/packages.
- Dockerfile search shows no Dockerfiles in playground paths.

## Completion Report Requirements

Final implementation report must include:

- [ ] Files changed.
- [ ] Scenarios added.
- [ ] Tests and checks run.
- [ ] SDK impact statement.
- [ ] Security impact and compliance statement.
- [ ] Audit eligibility statement.
- [ ] Observability eligibility statement.
- [ ] Boundary review result.
- [ ] Any residual risk or follow-up.

Do not commit unless the user explicitly asks for a commit.
