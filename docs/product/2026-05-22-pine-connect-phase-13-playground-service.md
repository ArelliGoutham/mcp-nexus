# Pine Connect Phase 13 Playground Service

**Status:** Planned
**Date:** 2026-05-22
**Product:** MCP Nexus
**Phase:** Phase 13 - Playground Service

## Product Goal

Phase 13 creates a standalone MCP Nexus Playground service for safe MCP simulation,
provider validation rehearsal, permission-policy exploration, and sanitized evidence
generation.

The playground lives in the same repository but deploys as its own service, pod,
image, hostname, and URL. It must not become a feature embedded inside the main
customer, admin, developer, API, or docs runtime surfaces.

## Starting State

MCP Nexus already has:

- customer, admin, developer, and docs web surfaces;
- MCP gateway, registry, permissions, security, audit, router, SDK, and validation
  packages;
- release evidence smoke scripts for previous phases;
- provider onboarding and marketplace workflows;
- production guardrails for high-risk tools, rate limits, kill switches, masking,
  and audit evidence;
- SDK readiness and operator-owned publication handoff.

The repository does not yet have a standalone playground app or playground domain
package.

## Product Boundary

In scope:

- a new standalone `apps/playground` deployable;
- a new `packages/playground` domain package;
- playground-specific server routes owned by `apps/playground`, not `apps/api`;
- environment-driven playground configuration;
- MCP client simulation for `initialize`, `tools/list`, and `tools/call`;
- permission, policy, risk, confirmation, rate-limit, kill-switch, and reconnect
  simulation;
- sandbox-only local/mock MCP tool execution after explicit safety gates;
- sanitized playground run evidence export;
- playground smoke/release evidence gate;
- docs that describe the playground as a separate deployment surface.

Out of scope:

- importing `packages/playground` from `apps/api`, `apps/web`, `apps/docs`, or
  non-playground runtime services;
- adding default navigation links from customer, admin, or developer portals into
  the playground;
- production provider execution from the playground;
- storing real provider tokens, access tokens, refresh tokens, cookies, API keys,
  auth codes, passwords, raw provider payloads, raw MCP tool arguments, or raw AI
  prompts in playground state or evidence;
- replacing existing admin, developer, customer, or docs surfaces;
- making the playground the source of truth for registry, permission, policy, or
  audit data.
- Dockerfile or container image creation. Containerization is deferred to the final
  project deployment phase.

## Deployment Boundary

The intended deployment shape is separate from the main product runtime:

```text
mcp-nexus-api              api.<environment-domain>
mcp-nexus-web              app.<environment-domain>
mcp-nexus-admin            admin.<environment-domain>
mcp-nexus-developer        developer.<environment-domain>
mcp-nexus-docs             docs.<environment-domain>
mcp-nexus-playground       playground.<environment-domain>
```

The playground service talks to MCP Nexus APIs over HTTP where it needs runtime
data. It must not bypass the service boundary by importing API route handlers,
application services, or database repositories owned by the main API service.

Dockerfiles and production image build definitions are intentionally deferred to
the final deployment phase. Phase 13 may document the expected deployment
boundary, but it must not create Dockerfiles.

## Modular Monolith Boundary

Phase 13 keeps the repo modular while preserving future service extraction:

```text
apps/playground
  -> packages/playground
  -> packages/config
  -> packages/security
  -> packages/sdk-client where HTTP client contracts are needed

apps/api
  -> no dependency on packages/playground

apps/web
  -> no dependency on packages/playground

apps/docs
  -> may document the playground
  -> no runtime dependency on packages/playground
```

`packages/playground` owns only playground domain logic:

- scenario definitions;
- simulated MCP request and response generation;
- policy-decision trace shaping;
- evidence sanitization;
- playground run state types;
- local/mock sandbox execution rules.

It does not own:

- registry persistence;
- user, provider, admin, or developer identity;
- provider token vaulting;
- runtime MCP gateway routing;
- production audit storage;
- production permissions.

## Implementation Process Requirements

All Phase 13 coding must strictly follow
`docs/engineering/agent-development-process.md`.

Implementation must use subagent-driven development for every slice. Independent
tasks with non-overlapping write sets should run in parallel subagents. Dependent
tasks, shared-file changes, and integration checkpoints must run sequentially to
avoid merge conflicts and incomplete review.

Every implementation subagent must complete the required process gates before a
task is accepted:

- TDD or the nearest practical test-first verification;
- spec compliance review;
- SDK impact review;
- security review;
- audit eligibility review;
- observability eligibility review;
- code quality and architecture boundary review;
- final focused verification.

Inline implementation is not the default execution mode for Phase 13. If a task
cannot be safely parallelized, it should still be assigned to a scoped subagent
and run sequentially.

## Configuration Requirements

All changing behavior must be environment-driven:

```text
PLAYGROUND_ENABLED=false
PLAYGROUND_PUBLIC_BASE_URL=http://localhost:3003
PLAYGROUND_API_BASE_URL=http://localhost:4000
PLAYGROUND_AUTH_MODE=disabled|oauth|service-token
PLAYGROUND_EXECUTION_MODE=simulation|sandbox
PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=false
PLAYGROUND_EVIDENCE_TTL_DAYS=7
PLAYGROUND_MAX_RUN_STEPS=50
PLAYGROUND_MAX_EVIDENCE_BYTES=262144
PLAYGROUND_SERVICE_AUDIENCE=mcp-nexus-playground
```

No hostname, environment, provider, connector, tool, role, token, service account,
or sandbox endpoint value may be hardcoded into the playground runtime.

## Security Requirements

The playground must fail closed by default:

- disabled unless `PLAYGROUND_ENABLED=true`;
- simulation-only unless `PLAYGROUND_EXECUTION_MODE=sandbox`;
- no production execution unless a future explicit product decision allows it;
- no sandbox execution unless the target is marked sandbox-safe by configuration
  or API response;
- no restricted or high-risk action execution without explicit simulated
  confirmation behavior;
- no secret-bearing fields in browser storage, server logs, traces, audit metadata,
  screenshots, or evidence exports.

The playground must distinguish:

- simulated decisions;
- sandbox local/mock execution;
- operator-owned live verification outside the playground.

It must never imply that a simulated pass proves production readiness.

## Audit And Observability Requirements

Playground actions are audit-eligible when they access real user, provider,
registry, or policy data through MCP Nexus APIs. The playground must emit or
request safe audit events for:

- playground run created;
- scenario executed;
- policy decision simulated;
- sandbox execution attempted;
- sandbox execution blocked;
- evidence exported.

Audit metadata must include:

- request ID or correlation ID;
- actor identity where available;
- playground run ID;
- scenario ID;
- environment;
- decision;
- safe reason code.

Audit metadata must not include secrets, raw prompts, raw tool arguments, provider
tokens, provider payloads, cookies, auth codes, or unmasked user data.

Observability must include:

- structured request IDs;
- safe scenario and step identifiers;
- bounded execution timeouts;
- blocked-versus-executed counters;
- safe error codes for disabled, unauthorized, unsafe target, production blocked,
  rate limited, and evidence-too-large states.

## User Experience Requirements

The playground UI should feel like a technical workbench, not a marketing page.
The first screen should be the usable playground.

The playground visual system must stay aligned with the MCP Nexus application
UI/UX standards used by the customer, admin, and developer portals:

- use the MCP Nexus dark shell, logo mark treatment, typography, spacing, border,
  panel, and action-button patterns from `docs/design/mcp-nexus-design-prototype.html`;
- reuse existing app design tokens or define playground-local tokens with the
  same values and semantics when the service must remain standalone;
- keep navigation, buttons, badges, empty states, denied states, metadata labels,
  and cards visually consistent with the product app surfaces;
- avoid introducing a new palette, marketing hero composition, decorative card
  style, or unrelated UI framework visual language;
- keep playground-specific UI distinct only where the product requires it, such
  as simulation versus sandbox execution state.

Core panels:

- scenario catalog;
- actor and environment context;
- connector and tool selector;
- simulated AI-client transcript;
- MCP JSON-RPC request and response viewer;
- permission and policy decision trace;
- sanitized evidence preview;
- export controls.

The UI must make simulated versus sandbox-executed results visually obvious.

## Completion Criteria

Phase 13 is locally complete when:

- `apps/playground` exists as an independently runnable and independently
  buildable service;
- `packages/playground` owns playground domain logic with no reverse dependency
  from existing API/web/docs runtime packages;
- configuration is environment-driven;
- simulation mode supports MCP client, tool list, tool call, policy, permission,
  confirmation, rate-limit, kill-switch, and reconnect-required scenarios;
- sandbox execution is limited to explicitly safe local/mock targets;
- generated evidence is sanitized and size-bounded;
- playground docs and smoke reports prove service separation and safety boundaries;
- all slices pass spec, SDK impact, security, audit, observability, code quality,
  and verification reviews.

## Residual Operator-Owned Work

The following remains outside local completion:

- provisioning a real playground hostname;
- deploying the playground pod/image to shared infrastructure;
- creating Dockerfiles and final container image build definitions;
- creating service credentials for non-local environments;
- connecting managed logs, metrics, and traces;
- allowing any live third-party provider execution;
- publishing playground availability to customers or external developers.
