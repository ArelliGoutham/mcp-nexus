# Phase 3 Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Pine Connect Phase 3 production security and compliance controls on top of the Phase 1 gateway and Phase 2 admin dashboard.

**Architecture:** Continue the modular monolith model and harden existing auth, vault, registry, router, audit, masking, and admin boundaries. Security controls must be enforced server-side and in runtime routing before external MCP calls, with local adapters for deterministic testing and production adapters that fail closed when required configuration is missing.

**Tech Stack:** TypeScript, Fastify, Next.js, PostgreSQL/Kysely, Redis, BullMQ, Zod, Pino, OpenTelemetry-ready request context, Keycloak, KMS adapter interface, Vitest, Docusaurus/OpenAPI.

---

## Scope Decision

Phase 3 is production security hardening. It should not add marketplace workflows, external provider onboarding, billing, or commercial analytics.

Live Swiggy validation remains separately tracked as a user/operator-owned evidence activity because it needs approved credentials, OTP/provider challenge completion, callback allow-list confirmation, and sanitized runtime evidence.

## Implementation Slices

### Slice 28: KMS Token Encryption Foundation

Goal: Replace production token encryption internals with a KMS-backed envelope encryption adapter while preserving local/dev testability.

Deliverables:

- Vault adapter boundary review.
- KMS envelope encryption interface.
- Local deterministic fake KMS for tests.
- Production fail-closed config validation.
- Key ID, key version, and algorithm metadata on token records.
- Re-encryption planning hooks.
- Tests proving production cannot use local-only encryption.

Verification:

- Token values are never returned by APIs or logs.
- Local/dev can still use the local encryption adapter.
- Production config rejects local-only encryption.
- Existing provider token storage tests continue to pass.

### Slice 29: Token Rotation, Revoke, And Disconnect Hardening

Goal: Make provider credential lifecycle production-safe.

Deliverables:

- Atomic refresh token rotation.
- Provider token revoke adapter.
- User disconnect and revoke flows.
- Tombstone/delete behavior for vault token material.
- Masked audit events for lifecycle actions.
- Reconnect-required policy hardening.

Verification:

- Refresh rotation replaces stale refresh token material atomically.
- Disconnect removes or invalidates provider credentials.
- Revoke failures are recorded safely without exposing tokens.
- Existing reconnect-required behavior still works.

### Slice 30: Production Environment Guardrails

Goal: Prevent insecure lower-environment assumptions from reaching production.

Deliverables:

- Production no-auth endpoint write and runtime blocks.
- Promotion guardrails for endpoint auth type.
- Release-gate checks for insecure production registry state.
- Environment policy docs and tests.

Verification:

- No-auth MCP endpoints cannot be created, promoted, or routed in production.
- Local/dev no-auth testing remains supported.
- Release evidence fails when insecure production records exist.

### Slice 31: Rate Limits And Emergency Kill Switches

Goal: Add runtime safety controls that can stop unsafe or runaway tool calls quickly.

Deliverables:

- Layered per-user/provider/MCP/tool rate limits.
- Risk-based default rate limit policy.
- Emergency kill-switch records.
- Admin kill-switch controls.
- Runtime enforcement before downstream MCP calls.
- Audit events for denials and kill-switch changes.

Verification:

- Rate-limit denials happen before downstream MCP calls.
- Emergency-disabled providers/tools are blocked before downstream MCP calls.
- `pine_security_admin` and `pine_admin` permissions are enforced server-side.

### Slice 32: Immutable Audit And Alerting

Goal: Create durable security evidence and operational alert hooks.

Deliverables:

- Immutable audit sink interface and local adapter.
- Hash/integrity metadata.
- Alert sink interface and local adapter.
- Alert rules for suspicious patterns.
- Security-critical audit fail-closed policy.
- Masked alert and audit evidence docs.

Verification:

- Security-critical audit write failure follows configured fail-closed policy.
- Alerts include safe metadata only.
- Audit read models remain masked.
- Residual risk: admin runtime safety mutation services still write immutable audit evidence after repository mutation because the audit payload depends on persisted IDs and the service boundary has no shared transaction spanning repository and audit sinks. Moving fail-closed audit pre-mutation requires a broader transaction/outbox refactor and is out of scope for Slice 32.

### Slice 33: High-Risk Tool Confirmation

Goal: Require explicit user confirmation before high-risk or restricted tool execution.

Deliverables:

- Confirmation policy model.
- Short-lived confirmation sessions.
- Customer confirmation UI.
- MCP/runtime confirmation denial messages.
- Tests proving high-risk tools cannot execute without confirmation.

Verification:

- High-risk tools are denied without valid confirmation.
- Confirmation is scoped to user, connector, tool, and request intent.
- Expired confirmation cannot be reused.

### Slice 34: Phase 3 Security Release Gate

Goal: Produce repeatable evidence that Phase 3 controls are production-ready.

Deliverables:

- Security release-gate smoke command.
- KMS config evidence.
- No-auth production block evidence.
- Token lifecycle evidence.
- Audit immutability evidence.
- Alerting and kill-switch evidence.
- Masking evidence.
- Phase 3 docs and OpenAPI verification.

Verification:

- Release-gate evidence is sanitized.
- Phase 3 controls are traceable to product acceptance criteria.
- Docs and generated API reference are current.

Implementation evidence:

- `pnpm smoke:phase3:security-release`
- `docs/templates/phase-3-security-release-evidence.md`
- `apps/docs/docs/validation/phase-3-security-release-gate.md`

Completion boundary: local source/docs/OpenAPI evidence is automated; live provider and managed infrastructure evidence remains operator-owned.

## Current Focus

Start with Slice 28. The vault is the highest-risk production boundary because Pine Connect stores external provider credentials on behalf of users. KMS-backed encryption must be stable before adding revoke/delete, immutable audit, alerting, and confirmation controls.

## Cross-Slice Requirements

Every Phase 3 slice must follow:

- `docs/engineering/agent-development-process.md`
- TDD for security behavior.
- Spec compliance review.
- Code-quality review.
- Audit eligibility review.
- Observability eligibility review.
- Masking review.
- Final verification before merge.

Every Phase 3 implementation plan must explicitly identify:

- Whether the change is security-critical.
- Whether audit must fail open or fail closed.
- Which sensitive fields must be masked.
- Which lower-environment behavior remains available.
- Which production behavior fails closed.
