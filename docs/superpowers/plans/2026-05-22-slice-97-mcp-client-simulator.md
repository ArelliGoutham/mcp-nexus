# Slice 97 MCP Client Simulator Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Strictly follow
> `docs/engineering/agent-development-process.md`. REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` only. Execute independent tasks in parallel subagents
> only when their write sets do not overlap. This slice touches shared package type and export files,
> so implementation should run sequentially through scoped subagents. Steps use checkbox (`- [ ]`)
> syntax for tracking.

**Goal:** Build deterministic, sanitized MCP client request/response examples for Claude-like,
ChatGPT-like, and generic MCP client profiles without executing providers or leaking real user,
provider, prompt, token, cookie, URL, or MCP tool-argument data.

**Product Goal:** Give Playground users a safe simulated AI-client transcript and JSON-RPC viewer
for the core MCP messages used by MCP Nexus: `initialize`, `notifications/initialized`,
`tools/list`, and `tools/call`. The simulator must help reviewers understand client differences
while producing evidence-safe examples that can later feed UI, permission-safety simulation, and
sanitized export workflows.

**Architecture:** `packages/playground` owns static simulator contracts, client profiles, sanitized
JSON-RPC example generation, and data-hygiene tests. The simulator is pure TypeScript and must not
call MCP Nexus APIs, provider APIs, OAuth providers, remote MCP servers, databases, Redis, queues,
browsers, local network services, Docker, or external provider SDKs. Existing `apps/api`, `apps/web`,
`apps/docs`, portal packages, SDK packages, and non-playground runtime packages must not import
`packages/playground`.

**Tech Stack:** TypeScript, Vitest, pnpm workspaces, `packages/playground`, deterministic in-memory
fixtures, JSON-RPC 2.0-shaped objects, sanitized placeholders, and no Dockerfiles.

---

## Process References

- Phase 13 product spec:
  `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md`
- Phase 13 roadmap:
  `docs/superpowers/plans/2026-05-22-phase-13-playground-service-roadmap.md`
- Required process:
  `docs/engineering/agent-development-process.md`
- Foundation catalog style and hygiene:
  `docs/superpowers/plans/2026-05-22-slice-96-playground-scenario-catalog.md`

## Scope

In scope:

- [ ] Define safe MCP JSON-RPC request and response types for:
      - `initialize`;
      - `notifications/initialized`;
      - `tools/list`;
      - `tools/call`.
- [ ] Add simulator client profiles:
      - `generic_mcp_client`;
      - `claude_desktop_like`;
      - `chatgpt_connector_like`.
- [ ] Generate deterministic, sanitized JSON-RPC request and response examples for each profile.
- [ ] Redact or reject secret-bearing fields in generated examples.
- [ ] Add tests for deterministic output.
- [ ] Add tests for secret rejection and redaction behavior.
- [ ] Export simulator types and functions from `packages/playground/src/index.ts`.
- [ ] Keep all examples safe for logs, screenshots, docs, SDK-adjacent samples, and release
      evidence.

Out of scope:

- [ ] External provider execution.
- [ ] Live MCP server execution.
- [ ] Live URLs, production URLs, provider URLs, callback URLs, redirect URLs, or tenant URLs.
- [ ] Tokens, cookies, auth codes, passwords, private keys, API keys, bearer tokens, access tokens,
      refresh tokens, session tokens, npm tokens, database URLs, or Redis URLs.
- [ ] Raw provider payloads.
- [ ] Raw prompts.
- [ ] Raw real MCP tool arguments.
- [ ] Raw upstream errors or raw client transcript captures from real users.
- [ ] OAuth redirects, callback handling, token exchange, token refresh, reconnect execution, or
      provider token storage.
- [ ] Calls to `apps/api`, `apps/web`, `apps/docs`, portal internals, SDK internals, databases,
      Redis, queues, KMS, Keycloak, browsers, local network services, or remote hosts.
- [ ] Dockerfiles, container image build definitions, production deployment manifests, or release
      publication scripts.
- [ ] UI implementation in `apps/playground`.
- [ ] Reverse dependencies from existing apps/packages into `packages/playground`.

## File Ownership

Create:

- [ ] `packages/playground/src/mcp-client-simulator.ts`
- [ ] `packages/playground/src/mcp-client-simulator.test.ts`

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
- [ ] Dockerfiles or container image build definitions.

Do not create:

- [ ] `apps/playground/Dockerfile`
- [ ] Any Dockerfile under `apps/playground`
- [ ] Any Dockerfile under `packages/playground`
- [ ] Any production image build definition

## Architecture Boundary Constraints

- [ ] Keep `packages/playground` as a leaf package for this slice.
- [ ] Do not add imports from existing runtime apps or packages into `packages/playground` unless
      they are already allowed package-level dependencies from earlier Phase 13 playground slices.
- [ ] Do not add imports from `apps/api`, `apps/web`, `apps/docs`, portal packages, SDK packages, or
      non-playground runtime packages to `packages/playground`.
- [ ] Do not add reverse imports from existing apps/packages to `@pine-connect/playground`.
- [ ] Do not add HTTP clients, provider SDKs, browser automation, database clients, Redis clients,
      queue clients, KMS clients, OAuth clients, Docker clients, or network execution helpers.
- [ ] Keep simulator behavior deterministic and generated from local constants only.
- [ ] Expose public package surface only through `packages/playground/src/index.ts`.
- [ ] Keep MCP client simulation separate from later permission/runtime safety simulation. This
      slice shapes JSON-RPC examples only; it does not evaluate real policy or execute tools.

## Safe JSON-RPC Contract

Define these exported types in `packages/playground/src/types.ts`:

- [ ] `PlaygroundMcpClientProfileId`
- [ ] `PlaygroundMcpJsonRpcVersion`
- [ ] `PlaygroundMcpJsonRpcId`
- [ ] `PlaygroundMcpMethod`
- [ ] `PlaygroundMcpSafeJsonValue`
- [ ] `PlaygroundMcpSafeJsonObject`
- [ ] `PlaygroundMcpJsonRpcRequest`
- [ ] `PlaygroundMcpJsonRpcNotification`
- [ ] `PlaygroundMcpJsonRpcSuccessResponse`
- [ ] `PlaygroundMcpJsonRpcErrorResponse`
- [ ] `PlaygroundMcpJsonRpcMessage`
- [ ] `PlaygroundMcpInitializeRequest`
- [ ] `PlaygroundMcpInitializeResponse`
- [ ] `PlaygroundMcpInitializedNotification`
- [ ] `PlaygroundMcpToolsListRequest`
- [ ] `PlaygroundMcpToolsListResponse`
- [ ] `PlaygroundMcpToolsCallRequest`
- [ ] `PlaygroundMcpToolsCallResponse`
- [ ] `PlaygroundMcpClientProfile`
- [ ] `PlaygroundMcpConversationExample`

Contract expectations:

- [ ] `PlaygroundMcpJsonRpcVersion` is exactly `'2.0'`.
- [ ] `PlaygroundMcpMethod` is a closed union of:
      - `'initialize'`;
      - `'notifications/initialized'`;
      - `'tools/list'`;
      - `'tools/call'`.
- [ ] `PlaygroundMcpJsonRpcId` allows only deterministic safe strings or numbers, such as
      `'mock_rpc_001'`, `'mock_rpc_002'`, and `1`.
- [ ] Requests have `{ jsonrpc: '2.0', id, method, params }`.
- [ ] Notifications have `{ jsonrpc: '2.0', method, params }` and no `id`.
- [ ] Success responses have `{ jsonrpc: '2.0', id, result }`.
- [ ] Error responses have `{ jsonrpc: '2.0', id, error: { code, message, data? } }`.
- [ ] Error `message` values are safe, user-actionable summaries only.
- [ ] Error `data` values contain safe reason codes and sanitized labels only.
- [ ] `PlaygroundMcpSafeJsonValue` must not be an untyped escape hatch for raw payload dumping;
      it exists only for synthetic strings, numbers, booleans, null, readonly arrays, and readonly
      objects.
- [ ] `initialize` examples include synthetic protocol and capability fields only.
- [ ] `notifications/initialized` examples include no credentials, URLs, user messages, or tool
      arguments.
- [ ] `tools/list` examples include synthetic tool descriptors only, with names such as
      `mock_search_records` and `mock_create_summary`.
- [ ] `tools/call` examples use synthetic argument summaries only, such as
      `{ "recordCategory": "sample_records", "limit": 3 }`.
- [ ] Do not include timestamps that vary by clock time, random IDs, UUID generation, process IDs,
      local paths, hostnames, ports, locale-dependent strings, environment-variable-dependent
      values, or package-version-dependent values.

## Client Profile Contract

Define three exported client profiles in `packages/playground/src/mcp-client-simulator.ts`:

- [ ] `generic_mcp_client`
- [ ] `claude_desktop_like`
- [ ] `chatgpt_connector_like`

Each `PlaygroundMcpClientProfile` must include:

- [ ] `id`: one of the profile IDs above.
- [ ] `label`: stable human-readable label.
- [ ] `summary`: one sentence describing the simulated client style without naming real accounts,
      users, tenants, hosts, tokens, URLs, or proprietary payloads.
- [ ] `clientName`: synthetic JSON-RPC client name, for example `Generic MCP Client Simulator`.
- [ ] `clientVersion`: deterministic simulation version such as `playground-simulated`.
- [ ] `capabilityStyle`: closed union for display and tests, such as `minimal`, `desktop`, or
      `connector`.
- [ ] `requestOrder`: readonly ordered list of the four required methods.
- [ ] `toolCallStyle`: safe description of how examples should shape arguments, not real arguments.

Profile behavior expectations:

- [ ] `generic_mcp_client` uses minimal, neutral capabilities and generic tool call examples.
- [ ] `claude_desktop_like` uses desktop-oriented synthetic client metadata and local-config-like
      wording only when it remains safe and non-executable.
- [ ] `chatgpt_connector_like` uses connector-oriented synthetic metadata and hosted-client-like
      wording only when it remains safe and contains no live URLs, cookies, auth codes, OAuth
      details, or connector tokens.
- [ ] Profile differences must affect deterministic labels, capability summaries, request IDs, and
      example argument shape only.
- [ ] Profile differences must not introduce real provider behavior, external execution,
      authentication, headers, cookies, URLs, account identifiers, or raw prompts.

## Simulator API Contract

Implement these exports in `packages/playground/src/mcp-client-simulator.ts`:

- [ ] `playgroundMcpClientProfiles`
- [ ] `getPlaygroundMcpClientProfile(profileId)`
- [ ] `createPlaygroundMcpConversationExample(profileId)`
- [ ] `sanitizePlaygroundMcpJsonValue(value)`
- [ ] `assertPlaygroundMcpJsonValueIsSafe(value)`

API expectations:

- [ ] `playgroundMcpClientProfiles` is a readonly ordered list in this exact order:
      - `generic_mcp_client`;
      - `claude_desktop_like`;
      - `chatgpt_connector_like`.
- [ ] `getPlaygroundMcpClientProfile('generic_mcp_client')` returns the generic profile.
- [ ] `getPlaygroundMcpClientProfile` returns `undefined` for unknown IDs; it does not throw for
      normal lookup misses.
- [ ] `createPlaygroundMcpConversationExample(profileId)` returns a stable
      `PlaygroundMcpConversationExample` containing:
      - profile metadata;
      - ordered JSON-RPC messages;
      - one example each for `initialize`, `notifications/initialized`, `tools/list`, and
        `tools/call`;
      - sanitized request and response objects where applicable.
- [ ] `createPlaygroundMcpConversationExample` throws a safe error for an unknown profile ID.
- [ ] `sanitizePlaygroundMcpJsonValue(value)` recursively redacts values only when a field is
      explicitly safe to preserve as a display placeholder but its value is unsafe, for example
      `displaySecretPlaceholder: '[REDACTED]'`.
- [ ] `assertPlaygroundMcpJsonValueIsSafe(value)` rejects unsafe keys and unsafe value patterns with
      a safe error message that does not echo the secret.
- [ ] Reject unsafe examples during generation. Do not silently ship a simulator example that
      contains a token, cookie, auth code, live URL, raw prompt, raw provider payload, or raw real
      MCP tool arguments.

## Sanitization And Rejection Rules

Reject these credential-bearing field names anywhere in generated examples:

- [ ] `access_token`
- [ ] `refresh_token`
- [ ] `id_token`
- [ ] `api_key`
- [ ] `apikey`
- [ ] `cookie`
- [ ] `set-cookie`
- [ ] `auth_code`
- [ ] `password`
- [ ] `private_key`
- [ ] `client_secret`
- [ ] `session`
- [ ] `rawPrompt`
- [ ] `raw_provider_payload`
- [ ] `providerPayload`
- [ ] `raw_tool_args`
- [ ] `realToolArgs`

Special field-name handling:

- [ ] Allow JSON-RPC error objects to use numeric `error.code`; reject string values that look like
      OAuth authorization codes or credentials.
- [ ] Allow MCP capability keys such as `prompts` only when values are empty or safe boolean
      capability descriptors; reject raw prompt text fields such as `prompt`, `system_prompt`,
      `developer_prompt`, and `user_prompt`.

Reject these value patterns anywhere in generated examples:

- [ ] `Bearer ` token-like strings.
- [ ] JWT-like strings with three base64url segments.
- [ ] Private key markers.
- [ ] Database URL schemes such as `postgres://`, `postgresql://`, or `mysql://`.
- [ ] Redis URL schemes such as `redis://` or `rediss://`.
- [ ] Live HTTP or HTTPS URLs.
- [ ] Localhost, loopback, private-network, or production hostname strings.
- [ ] OAuth authorization codes.
- [ ] Cookie header-like strings.
- [ ] Strings that look like access tokens, refresh tokens, npm tokens, GitHub tokens, Slack tokens,
      or OpenAI API keys.
- [ ] Raw provider payload markers such as `provider_response`, `upstream_payload`, or
      `raw_payload`.
- [ ] Raw prompt markers such as `system_prompt`, `developer_prompt`, `user_prompt`, or
      `conversation`.
- [ ] Raw real MCP argument markers such as `raw_args`, `toolArgs`, or `argumentsFromUser`.

Allow these safe substitutes:

- [ ] Deterministic synthetic IDs such as `mock_rpc_001`, `mock_tool_call_001`, and
      `mock_request_initialize`.
- [ ] Reserved non-routable labels without URL shape, such as `reserved_example_origin`.
- [ ] Tool names prefixed with `mock_`.
- [ ] Capability names that describe shape only, such as `tools`, `resources`, and `prompts` when
      the value is empty or a safe boolean capability.
- [ ] Redaction marker `[REDACTED]` only in tests that directly exercise sanitizer behavior.

## Detailed TDD Checklist

### Task 1: Define MCP Simulator Types

**Files:**

- Modify: `packages/playground/src/types.ts`
- Create: `packages/playground/src/mcp-client-simulator.test.ts`

- [ ] **Red:** Add type-and-shape tests that import planned simulator exports and assert the profile
      IDs and JSON-RPC method names exist. Run the focused test and confirm it fails because
      simulator exports do not exist.
- [ ] **Green:** Add the exported MCP JSON-RPC, client profile, and conversation example types to
      `packages/playground/src/types.ts`.
- [ ] **Green:** Keep types narrow enough to prevent arbitrary raw payload dumping.
- [ ] **Refactor:** Add TSDoc only for exported cross-module types where it clarifies safe
      simulation and data-hygiene usage.

### Task 2: Add Client Profiles

**Files:**

- Create: `packages/playground/src/mcp-client-simulator.ts`
- Modify: `packages/playground/src/index.ts`
- Modify: `packages/playground/src/mcp-client-simulator.test.ts`

- [ ] **Red:** Add tests expecting the three required profile IDs in deterministic order.
- [ ] **Red:** Add tests expecting `getPlaygroundMcpClientProfile` to return the generic profile and
      `undefined` for an unknown profile.
- [ ] **Green:** Add `playgroundMcpClientProfiles` as a readonly ordered list.
- [ ] **Green:** Add `getPlaygroundMcpClientProfile`.
- [ ] **Green:** Export simulator types and profile helpers from `packages/playground/src/index.ts`.
- [ ] **Refactor:** Keep profile definitions static and readable. Avoid factories unless they remove
      obvious duplication without hiding the data.

### Task 3: Generate JSON-RPC Examples

**Files:**

- Modify: `packages/playground/src/mcp-client-simulator.ts`
- Modify: `packages/playground/src/mcp-client-simulator.test.ts`

- [ ] **Red:** Add tests expecting `createPlaygroundMcpConversationExample('generic_mcp_client')`
      to return exactly ordered methods:
      - `initialize`;
      - `notifications/initialized`;
      - `tools/list`;
      - `tools/call`.
- [ ] **Red:** Add tests asserting request and response shapes use JSON-RPC version `'2.0'`.
- [ ] **Red:** Add tests asserting notifications have no `id`.
- [ ] **Red:** Add tests asserting responses use the same deterministic `id` as their requests.
- [ ] **Green:** Implement deterministic JSON-RPC example generation for the generic profile.
- [ ] **Green:** Extend the same generator to the Claude-like and ChatGPT-like profiles.
- [ ] **Refactor:** Keep generation pure. Do not read environment variables, time, randomness,
      process metadata, host metadata, local paths, ports, or package metadata.

### Task 4: Prove Determinism

**Files:**

- Modify: `packages/playground/src/mcp-client-simulator.test.ts`

- [ ] **Red:** Add a stable serialization test for all profiles and all generated conversation
      examples.
- [ ] **Red:** Add a repeated-generation test that serializes the same profile twice and expects
      byte-for-byte identical JSON.
- [ ] **Green:** Remove any dynamic values from generated examples.
- [ ] **Green:** Confirm generated profile order, method order, message order, and response IDs are
      stable.
- [ ] **Refactor:** Prefer deterministic constants over runtime builders when builders add no
      clarity.

### Task 5: Enforce Secret Rejection And Redaction

**Files:**

- Modify: `packages/playground/src/mcp-client-simulator.ts`
- Modify: `packages/playground/src/mcp-client-simulator.test.ts`

- [ ] **Red:** Add serialized-example tests that fail when generated content includes:
      - live URLs;
      - localhost or loopback strings;
      - token-like values;
      - cookie-like values;
      - auth-code-like values;
      - JWT-like values;
      - private key markers;
      - database URLs;
      - Redis URLs;
      - raw provider payload markers;
      - raw prompt markers;
      - raw real MCP tool-argument markers.
- [ ] **Red:** Add direct sanitizer tests that reject secret-bearing keys and unsafe values.
- [ ] **Red:** Add direct sanitizer tests that redact allowed-but-sensitive display values only when
      the intended behavior is redaction, not acceptance.
- [ ] **Green:** Implement recursive sanitizer and safety assertion helpers.
- [ ] **Green:** Call the safety assertion during conversation example generation so unsafe
      generated examples fail closed.
- [ ] **Refactor:** Centralize deny-patterns in the test file and production sanitizer without
      exporting implementation-only regular expressions unless consumers need them.

### Task 6: Package Boundary Review

**Files:**

- Modify only owned files if fixes are needed.

- [ ] Confirm no existing app or non-playground runtime package imports `@pine-connect/playground`.
- [ ] Confirm this slice did not add imports from SDK internals, app internals, provider SDKs, HTTP
      clients, databases, Redis, queues, KMS, OAuth clients, browser tooling, or Docker tooling.
- [ ] Confirm no Dockerfiles or image build definitions were added.
- [ ] Confirm public exports remain limited to `packages/playground/src/index.ts`.
- [ ] Confirm generated examples cannot be executed against a live MCP server or provider by
      copying a URL, token, cookie, auth code, or raw tool argument from the test data.

## SDK, Security, Audit, And Observability Expectations

SDK impact:

- [ ] Treat this slice as SDK-adjacent but not SDK-contract-changing by default.
- [ ] Do not modify SDK package source, docs, examples, package metadata, exports, or release
      evidence.
- [ ] Do not make SDK packages import `@pine-connect/playground`.
- [ ] Do not make `packages/playground` import SDK internals.
- [ ] If implementation changes public API routes, SDK-mirrored schemas, auth flows, OAuth flows,
      connector flows, tool permission flows, runtime safety decisions, or exported SDK contracts,
      stop and update the plan before coding because that becomes SDK-impacting work.
- [ ] Completion report must state:

```text
SDK impact: not applicable because Slice 97 adds simulation-only playground MCP client examples and does not change SDK packages or public API contracts.
```

Security expectations:

- [ ] Treat this slice as security-impacting because it generates example JSON-RPC payloads that
      could be copied into docs, screenshots, logs, or evidence.
- [ ] Verify generated examples contain no secrets, credentials, live URLs, raw provider payloads,
      raw prompts, raw real MCP tool arguments, database URLs, Redis URLs, cookies, auth codes, or
      private keys.
- [ ] Verify sanitizer tests cover both generated examples and direct unsafe inputs.
- [ ] Verify no dependency or import creates external execution, credential storage, token refresh,
      browser exposure, or network behavior.
- [ ] Completion report must state:

```text
Security impact: applicable
Security compliance: passed
Security verification: pnpm --filter @pine-connect/playground test; pnpm --filter @pine-connect/playground typecheck; data-hygiene tests for simulator examples and sanitizer rejection
```

Audit eligibility:

- [ ] Static simulator generation does not emit audit events.
- [ ] Do not add audit writers, persistence, event buses, queues, request handlers, or API calls.
- [ ] Ensure any audit-like metadata in examples is synthetic, deterministic, and masked.
- [ ] Completion report must state:

```text
Audit eligibility: not applicable because Slice 97 adds static simulation-only MCP client examples and does not execute auth, permission, runtime, admin, provider, or audit actions.
```

Observability eligibility:

- [ ] Static simulator generation does not emit logs, metrics, or traces.
- [ ] Do not add logging, tracing, metric clients, request IDs from real requests, telemetry
      exporters, network calls, or runtime request handling.
- [ ] Synthetic correlation labels are allowed only if deterministic and clearly fake.
- [ ] Completion report must state:

```text
Observability eligibility: not applicable because Slice 97 adds deterministic static simulator examples and no runtime request handling, external calls, logging, metrics, or traces.
```

## Review Gates

Spec compliance review:

- [ ] Compare implementation against Phase 13 roadmap Slice 97.
- [ ] Confirm safe MCP request and response types exist for `initialize`,
      `notifications/initialized`, `tools/list`, and `tools/call`.
- [ ] Confirm all three client profiles exist with stable IDs and deterministic order.
- [ ] Confirm JSON-RPC examples are generated for every profile.
- [ ] Confirm generated examples contain no external provider execution paths.
- [ ] Confirm generated examples contain no live URLs, tokens, cookies, auth codes, raw provider
      payloads, raw prompts, or raw real MCP tool arguments.
- [ ] Confirm no Dockerfiles were added.
- [ ] Confirm no reverse dependencies from existing apps/packages into playground were added.

Code quality review:

- [ ] Confirm MCP simulator types are cohesive and not overly broad raw-object dumping grounds.
- [ ] Confirm generated examples are readable, deterministic, and easy to extend.
- [ ] Confirm exported types and functions have useful names.
- [ ] Confirm helper functions are pure and side-effect free.
- [ ] Confirm tests cover profile order, method order, deterministic output, sanitizer rejection,
      and generated example data hygiene.

Security review:

- [ ] Confirm serialized simulator output contains no secrets, credentials, live endpoints, real
      provider data, raw provider payloads, raw prompts, raw real MCP tool arguments, database URLs,
      Redis URLs, cookies, auth codes, or private keys.
- [ ] Confirm unsafe generated examples fail closed before export.
- [ ] Confirm safe errors do not echo rejected secret values.
- [ ] Confirm no dependency was added that creates unexpected network or credential behavior.

SDK impact review:

- [ ] Confirm SDK package source, docs, examples, package metadata, exports, and release evidence are
      unchanged.
- [ ] Confirm no SDK package depends on playground code.
- [ ] Confirm no public API contract or SDK-mirrored schema changed.

Audit and observability review:

- [ ] Confirm the slice adds no audit emission, logging, tracing, metrics, queues, request handling,
      provider routing, or external calls.
- [ ] Confirm simulator examples that describe correlation or diagnostic concepts use synthetic
      masked metadata only.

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

- [ ] `pnpm --filter @pine-connect/playground test` passes.
- [ ] `pnpm --filter @pine-connect/playground typecheck` passes.
- [ ] `git diff --check` passes.
- [ ] Boundary search shows no reverse imports from existing runtime apps/packages.
- [ ] Dockerfile search shows no Dockerfiles in playground paths.

## Completion Report Requirements

Final implementation report must include:

- [ ] Files changed.
- [ ] Client profiles added.
- [ ] JSON-RPC methods covered.
- [ ] Tests and checks run.
- [ ] SDK impact statement.
- [ ] Security impact and compliance statement.
- [ ] Audit eligibility statement.
- [ ] Observability eligibility statement.
- [ ] Boundary review result.
- [ ] Any residual risk or follow-up.

Do not commit unless the user explicitly asks for a commit.
