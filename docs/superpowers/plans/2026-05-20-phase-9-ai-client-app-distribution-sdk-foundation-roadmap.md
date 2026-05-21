# Phase 9 AI Client App Distribution And SDK Foundation Roadmap

> **For agentic workers:** Phase 9 work must follow `docs/engineering/agent-development-process.md`.
> Use focused implementation slices with explicit write ownership. Every implementation task must
> include spec compliance, code quality, audit eligibility, observability eligibility, security
> review, focused verification, and no-secrets evidence before completion. Steps use checkbox
> (`- [ ]`) syntax for tracking.

**Status:** Locally complete. Manual AI-client, production, and customer validation remain
deferred/operator-owned until explicitly scheduled.

**Goal:** Prepare MCP Nexus for private/workspace AI-client app distribution and first SDK adoption
without weakening the gateway, OAuth, vault, permission, masking, audit, and runtime safety
boundaries.

**Product doc:** `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md`

**Architecture:** Phase 9 keeps the existing MCP gateway as the runtime source of truth. It adds
profile-driven AI-client app distribution readiness, typed SDK foundations, docs/examples, and
automated conformance reports. SDKs accept caller-supplied access tokens and route all behavior
through MCP Nexus APIs or MCP endpoints; they never capture credentials or store provider secrets.

**Tech Stack:** TypeScript, pnpm workspaces, Zod schemas, generated OpenAPI/Scalar docs, Markdoc
docs, Fastify API routes where needed, MCP OAuth metadata, Vitest, Node smoke scripts, no-secrets
scans, and sanitized release evidence templates.

---

## Scope Decision

Phase 9 does not perform public app submission or live/manual AI-client validation. It prepares the
product for those steps with automated evidence and documented operator handoff.

In scope:

- ChatGPT/OpenAI Apps SDK readiness path for private and workspace distribution.
- MCP Apps compatibility references and profile checks.
- AI-client distribution profile model and docs.
- Consumer TypeScript SDK foundation.
- Provider SDK foundation for local metadata validation and submission preparation.
- SDK docs, examples, and safe error-handling guidance.
- Automated app-distribution and SDK conformance evidence.
- Phase 9 release gate with manual/live validation blocked by default.

Out of scope:

- Public app-directory submission.
- Live ChatGPT, Claude, or production validation.
- Provider-owned embedded UI app hosting or approval.
- Payment routing, x402, settlement, and revenue-share execution.
- Custom Keycloak credential capture.
- Replacing the existing gateway, OAuth, registry, marketplace, or runtime safety domains.

## Implementation Slices

### Slice 73: Phase 9 Product And Distribution Contract Foundation

Status: Complete.

Goal: Establish the Phase 9 product contract, profile vocabulary, and automated evidence boundaries
before SDK or app-distribution implementation begins.

Deliverables:

- [x] Phase 9 product doc and roadmap linked from the phase tracker.
- [x] AI-client distribution profile vocabulary:
  - `generic_remote_mcp`
  - `chatgpt_private`
  - `chatgpt_workspace`
  - `chatgpt_public_review`
  - `claude_style_remote`
- [x] Distribution profile status model:
  - `not_started`
  - `automated_ready`
  - `manual_validation_blocked`
  - `manual_validation_passed`
  - `public_submission_blocked`
- [x] No-secrets evidence rules for app-distribution and SDK docs.
- [x] Initial `pnpm smoke:phase9:distribution-contract` report.

Evidence:

- Smoke report proves profile names, statuses, and blocked manual validation states are present.
- Docs distinguish portable MCP behavior from ChatGPT/OpenAI-specific Apps SDK behavior.
- No live AI-client, production, OAuth callback query, token, cookie, provider payload, or raw tool
  argument appears in generated evidence.
- `node --test scripts/smoke/phase-9-distribution-contract-report.test.mjs` covers vocabulary,
  package script wiring, default blocked manual evidence, generated output, malformed evidence
  rejection, and no-secrets rejection.
- `pnpm smoke:phase9:distribution-contract` writes
  `docs/templates/phase-9-distribution-contract-evidence.md` with source status `pass` and manual
  validation status `blocked`.
- `pnpm --filter @pine-connect/docs check` passes for the updated product and roadmap docs.

### Slice 74: ChatGPT And MCP Apps Distribution Readiness

Status: Complete.

Goal: Prepare MCP Nexus for ChatGPT/OpenAI Apps SDK and MCP Apps-compatible distribution without
public submission or provider-owned embedded UI execution.

Deliverables:

- [x] ChatGPT/OpenAI Apps SDK readiness guide.
- [x] MCP Apps compatibility guide.
- [x] App metadata checklist for name, description, privacy, support, terms, scopes, auth, and
  public URLs.
- [x] Portable MCP versus ChatGPT-specific capability matrix.
- [x] Automated source-level checks that required public metadata, scopes, and OAuth endpoints can
  be described for each distribution profile.
- [x] `pnpm smoke:phase9:apps-readiness` evidence.

Evidence:

- App-readiness evidence remains blocked by default for live ChatGPT connection, workspace
  publication, public review, and manual OAuth callback validation.
- The compatibility guide references OpenAI Apps SDK and MCP Apps docs, but implementation remains
  anchored in MCP Nexus gateway behavior.
- No provider-owned UI app hosting, payment execution, or public app submission is included.
- `node --test scripts/smoke/phase-9-apps-readiness-report.test.mjs` covers profile vocabulary,
  metadata checklist IDs, capability matrix IDs, blocked manual groups, generated output, malformed
  evidence rejection, and no-secrets rejection.
- `pnpm smoke:phase9:apps-readiness` writes
  `docs/templates/phase-9-apps-readiness-evidence.md` with source status `pass` and manual/live app
  validation status `blocked`.
- `pnpm --filter @pine-connect/docs check` passes for the added authored docs pages.

### Slice 75: Consumer TypeScript SDK Foundation

Status: Complete.

Goal: Create the first typed SDK surface for applications that call MCP Nexus-approved tools.

Deliverables:

- [x] Workspace package, likely `packages/sdk-client`, published internally as
  `@pine-connect/client` until the final package name is chosen.
- [x] `McpNexusClient` constructor with `baseUrl`, caller-supplied `accessToken`, optional
  `fetch`, timeout, and request ID options.
- [x] Typed methods for:
  - connector listing;
  - connected connector listing;
  - permission state lookup;
  - approved tool call;
  - current session/profile lookup when a stable API exists.
- [x] Typed SDK outcomes for:
  - unauthenticated;
  - forbidden;
  - permission denied;
  - provider reconnect required;
  - high-risk confirmation required;
  - rate limited;
  - unavailable;
  - unknown safe error.
- [x] Unit tests using a mock fetch adapter.
- [x] SDK package typecheck, lint, and build wiring.

Evidence:

- SDK tests prove the access token is sent only as an authorization header and is never included in
  thrown error messages or debug metadata.
- Tests cover typed errors and request ID propagation.
- SDK examples use placeholder token variables only, not live-looking token values.
- `pnpm --filter @pine-connect/client test`, `typecheck`, `lint`, and `build` pass.

### Slice 76: Consumer SDK Docs, Examples, And Contract Tests

Status: Complete.

Goal: Make the consumer SDK understandable and verifiable without live production accounts.

Deliverables:

- [x] Markdoc SDK docs for installation, initialization, connector listing, permission checks, tool
  calls, reconnect handling, high-risk confirmation handling, and rate-limit handling.
- [x] Example files under a safe examples directory that run against a mock or local API endpoint.
- [x] SDK/OpenAPI drift smoke check so SDK examples stay aligned with generated API contracts.
- [x] Docs inventory and Scalar links from the SDK guide.
- [x] `pnpm smoke:phase9:sdk-docs` evidence.

Evidence:

- Docs checks and typecheck pass.
- Smoke evidence proves example files avoid tokens, cookies, callback query strings, provider
  credentials, and raw prompt/tool payloads.
- Manual npm publishing remains blocked by default.
- `node --test scripts/smoke/phase-9-sdk-docs-report.test.mjs` covers vocabulary, package script
  wiring, source checks, default blocked manual evidence, generated output, malformed manual evidence,
  and no-secrets rejection.
- `pnpm smoke:phase9:sdk-docs` writes `docs/templates/phase-9-sdk-docs-evidence.md` with source
  status `pass` and SDK publication evidence status `blocked`.
- Example files under `examples/sdk-client` run against mock fetch adapters only.

### Slice 77: Provider SDK Foundation

Status: Complete.

Goal: Create local provider helper APIs for describing and validating provider MCP submissions
before they reach MCP Nexus review.

Deliverables:

- [x] Workspace package, likely `packages/sdk-provider`, published internally as
  `@pine-connect/provider` until the final package name is chosen.
- [x] Provider, MCP server, endpoint, and tool metadata builders.
- [x] Local validation for provider slug, MCP server slug, endpoint URL policy, tool name,
  description, input schema presence, risk class, permission group, and confirmation requirement.
- [x] Sanitized submission artifact export.
- [x] Unit tests proving invalid metadata fails locally and exported artifacts do not include
  secrets.

Evidence:

- Provider SDK does not host arbitrary provider runtime code inside MCP Nexus.
- Validation aligns with existing developer submission concepts and does not weaken server-side
  review.
- Exported examples contain only sanitized metadata and safe placeholder URLs.
- `pnpm --filter @pine-connect/provider test` covers sanitized artifact export, unsafe endpoint
  URL rejection, endpoint auth-boundary rules, production no-auth guardrails, high-risk
  confirmation metadata, and secret-like schema/metadata stripping.
- `pnpm --filter @pine-connect/provider typecheck`, `lint`, and `build` pass.

### Slice 78: SDK Authentication, Error, Audit, And Observability Safety Review

Status: Complete.

Goal: Harden cross-SDK behavior before the SDK surfaces expand.

Deliverables:

- [x] Shared SDK redaction helper for tokens, cookies, auth codes, provider secrets, and callback
  query strings.
- [x] Shared SDK error shape and safe serialization policy.
- [x] Request/correlation ID propagation tests for SDK client calls.
- [x] SDK security guide for access-token management and logging.
- [x] `pnpm smoke:phase9:sdk-safety` evidence.

Evidence:

- No SDK error path serializes raw access tokens, provider credentials, cookies, auth codes, or raw
  tool arguments.
- Audit eligibility is reviewed for any new API behavior; documentation-only SDK guidance is marked
  not audit-eligible when it does not change runtime behavior.
- Observability eligibility is reviewed for SDK request/correlation ID behavior.
- `pnpm --filter @pine-connect/sdk-safety test` covers redaction, JSON masking, error
  serialization, request ID normalization, and sensitive evidence rejection.
- `node --test scripts/smoke/phase-9-sdk-safety-report.test.mjs` and
  `pnpm smoke:phase9:sdk-safety` pass.

### Slice 79: AI Client And SDK Automated Conformance Harness

Status: Complete.

Goal: Provide one automated command that proves Phase 9 app-distribution and SDK foundations are
coherent without live manual testing.

Deliverables:

- [x] `pnpm smoke:phase9:client-sdk-conformance`.
- [x] Source-derived conformance report covering:
  - distribution profiles;
  - public OAuth/MCP metadata references;
  - SDK package exports;
  - SDK docs/examples;
  - no-secrets checks;
  - blocked manual validation groups.
- [x] `docs/templates/phase-9-client-sdk-conformance-evidence.md`.
- [x] Tests for malformed evidence rejection and secret-looking value rejection.

Evidence:

- The conformance report passes locally with manual/live validation groups blocked by default.
- Evidence fails if docs or examples contain token-like values, callback URLs with query strings,
  private keys, database/Redis URLs with credentials, unredacted provider exchange bodies,
  unredacted prompts, or unredacted tool inputs.
- `node --test scripts/smoke/phase-9-client-sdk-conformance-report.test.mjs` covers source checks,
  generated output, default output path, manual validation blocking, and secret-looking evidence
  rejection.
- `pnpm smoke:phase9:client-sdk-conformance` writes
  `docs/templates/phase-9-client-sdk-conformance-evidence.md` with source status `pass` and
  manual/live validation status `blocked`.

### Slice 80: Phase 9 Release Gate And Future Phase Decision

Status: Complete.

Goal: Close Phase 9 with local release evidence and a clear next-phase decision.

Deliverables:

- [x] `pnpm smoke:phase9:release-gate`.
- [x] `docs/templates/phase-9-release-gate-evidence.md`.
- [x] Phase tracker updates.
- [x] Release notes for AI-client app distribution and SDK foundation.
- [x] Future phase recommendation:
  - provider-owned embedded UI apps;
  - payments and checkout handoff;
  - public app-directory submission;
  - SDK publishing and package renaming;
  - live customer beta hardening.

Evidence:

- Release gate can pass only when all Phase 9 automated smoke reports pass.
- Manual/live validation, production rollout, public submission, payments, and provider-owned UI apps
  remain explicit blocked/deferred evidence groups.
- Phase tracker records that Phase 9 local completion is automated readiness, not manual acceptance.
- `node --test scripts/smoke/phase-9-release-gate-report.test.mjs` covers release-gate source IDs,
  deferred evidence groups, generated output, default output path, and sensitive evidence rejection.
- `pnpm smoke:phase9:release-gate` writes `docs/templates/phase-9-release-gate-evidence.md` with
  source status `pass` and deferred evidence status `blocked`.

## Cross-Slice Gates

Every Phase 9 implementation slice must report:

- [ ] Spec compliance against the Phase 9 product doc and active slice plan.
- [ ] Code quality and architecture boundary review.
- [ ] Audit eligibility and audit compliance result.
- [ ] Observability eligibility and observability compliance result.
- [ ] Security review for auth, tokens, metadata, SDK examples, docs, and evidence.
- [ ] Focused tests.
- [ ] Relevant broader tests or a clear reason they could not run.
- [ ] No-secrets evidence for docs, examples, scripts, generated artifacts, and release templates.

## Completion Rule

Phase 9 local completion does not mean ChatGPT, Claude, production, public app submission, npm
publishing, or customer beta validation has passed. Phase 9 is locally complete only when MCP Nexus
has automated evidence for app-distribution readiness, SDK package foundations, safe examples,
source-derived conformance checks, and a release gate that keeps manual/live validation blocked by
default until the user schedules it.
