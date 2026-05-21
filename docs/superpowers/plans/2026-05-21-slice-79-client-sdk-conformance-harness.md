# Slice 79 Client And SDK Conformance Harness

> **Process:** Follow `docs/engineering/agent-development-process.md`. This slice is test-first:
> add the failing smoke test, implement the source-derived report, run focused and broader
> verification, then complete spec, audit, observability, security, and code-quality review.

## Goal

Provide one deterministic local command that proves Phase 9 app-distribution and SDK foundations are
coherent without live AI-client, production, package publication, or customer validation.

## Scope

- Add `pnpm smoke:phase9:client-sdk-conformance`.
- Add a source-derived report for distribution profiles, public OAuth/MCP metadata references, SDK
  package exports, SDK docs/examples, no-secrets checks, and blocked manual validation groups.
- Add `docs/templates/phase-9-client-sdk-conformance-evidence.md`.
- Update the Phase 9 roadmap and phase tracker.

## Tasks

- [x] Spec check: confirm Slice 79 requirements in the Phase 9 roadmap.
- [x] Red test: add the conformance report test and verify it fails while the implementation is
  missing.
- [x] Implement the conformance report and package script.
- [x] Generate deterministic evidence.
- [x] Security review: reject live-looking bearer tokens, callback query strings, private keys,
  credential URLs, and raw evidence wording in docs/examples/evidence.
- [x] Audit review: not audit-eligible because this adds local source/evidence checks only.
- [x] Observability review: not runtime-observability eligible because no request handling,
  routing, external provider calls, workers, or production telemetry paths changed.
- [x] Code quality review: keep the report deterministic, small, source-derived, and free of
  environment-specific hardcoding beyond stable generated timestamps.
- [x] Verification: run focused smoke tests, the package smoke command, docs checks, and diff checks.

## Acceptance

- `node --test scripts/smoke/phase-9-client-sdk-conformance-report.test.mjs` passes.
- `pnpm smoke:phase9:client-sdk-conformance` passes and writes the evidence template.
- `pnpm --filter @pine-connect/docs check` passes.
- `git diff --check` passes.
- Evidence states that manual/live validation remains blocked by default.
