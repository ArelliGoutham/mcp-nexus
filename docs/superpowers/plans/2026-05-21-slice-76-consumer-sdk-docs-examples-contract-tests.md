# Slice 76: Consumer SDK Docs, Examples, And Contract Tests

**Date:** 2026-05-21  
**Phase:** Phase 9 AI Client App Distribution And SDK Foundation  
**Status:** In Progress  
**Process:** Follow `docs/engineering/agent-development-process.md`.

## Objective

Document the consumer TypeScript SDK foundation from Slice 75 with safe examples and an automated source contract. The SDK must stay production-minded: no published package claims, no hardcoded production origins, no secrets in docs/examples, and no raw provider payloads or tool arguments in evidence.

## Scope

1. Add authored SDK documentation for:
   - installation boundary and package status,
   - SDK initialization with caller-supplied MCP Nexus access tokens,
   - connector listing and connection status,
   - permission checks,
   - MCP tool calls through `/mcp`,
   - reconnect handling,
   - high-risk confirmation handling,
   - rate-limit handling,
   - API reference/Scalar handoff.
2. Add runnable local/mock TypeScript examples under a safe examples directory.
3. Add a Phase 9 SDK docs smoke report that verifies docs, examples, SDK source markers, OpenAPI/API-route alignment, and safe evidence constraints.
4. Update Phase 9 roadmap and tracker with Slice 76 completion evidence.

## Non-Goals

- Do not publish an SDK package.
- Do not add live access tokens, cookies, provider credentials, callback query strings, raw prompts, or raw tool arguments.
- Do not change SDK runtime behavior unless a contract gap is found.
- Do not start local services.

## Implementation Tasks

### Task 1: Smoke Contract First

- Add `scripts/smoke/phase-9-sdk-docs-report.test.mjs`.
- Assert the root package exposes `smoke:phase9:sdk-docs`.
- Assert the report exports stable guide/example/checklist identifiers.
- Assert sensitive evidence is rejected.
- Assert generated evidence is deterministic and defaults manual publishing to blocked.

### Task 2: SDK Documentation

- Add or update authored `.mdoc` SDK content under `apps/docs/src/content/sdks`.
- Add navigation entry for the consumer TypeScript SDK guide.
- Keep links root-relative and route-safe.
- Reference `/api-reference` instead of generated API internals.

### Task 3: Safe Examples

- Add `examples/sdk-client/` examples that use a mock `fetch` adapter or local placeholders.
- Examples must import `McpNexusClient` from `@pine-connect/client`.
- Examples must demonstrate connector listing, permission checks, tool call handling, reconnect handling, high-risk confirmation handling, and rate-limit handling.
- Examples must not contain live credentials or callback query strings.

### Task 4: Smoke Report Implementation

- Add `scripts/smoke/phase-9-sdk-docs-report.mjs`.
- Source-check the docs, navigation, examples, SDK source, and API route markers.
- Write deterministic evidence to `docs/templates/phase-9-sdk-docs-evidence.md`.
- Reuse Phase 9 no-secrets safeguards and add SDK-specific checks where necessary.

### Task 5: Verification And Review

- Run focused smoke tests.
- Run the smoke report.
- Run examples.
- Run docs checks.
- Run SDK client typecheck/lint/build where relevant.
- Run `git diff --check`.
- Complete spec, audit/observability, and code quality review before commit.

## Acceptance Criteria

- `pnpm smoke:phase9:sdk-docs` passes and writes sanitized evidence.
- `node --test scripts/smoke/phase-9-sdk-docs-report.test.mjs` passes.
- SDK docs include installation, initialization, connector listing, permissions, tool calls, reconnect, high-risk confirmation, rate limits, and API reference handoff.
- Examples run locally without network access and without real secrets.
- Docs checks pass.
- Phase 9 roadmap and phase tracker show Slice 76 complete.

