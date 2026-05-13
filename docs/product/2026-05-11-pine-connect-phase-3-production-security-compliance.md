# Pine Connect Phase 3 Production Security And Compliance Documentation

**Status:** Draft for product, security, and engineering alignment  
**Date:** 2026-05-11  
**Product:** Pine Connect  
**Phase:** Phase 3 - Production Security And Compliance Controls

## Product Goal

Phase 3 makes Pine Connect safe to operate with sensitive user, provider, and tool-call data in production.

Phase 1 proved the secure MCP gateway and user/provider connection model. Phase 2 made the internal registry manageable through RBAC-protected admin workflows. Phase 3 hardens the production boundary: token encryption, revoke/delete handling, immutable audit evidence, alerting, strict production environment controls, masking guarantees, emergency disable controls, rate limits, and high-risk tool confirmation policy.

Phase 3 does not change Pine Connect into a public marketplace or external developer onboarding product. It makes the existing gateway and management system production-ready for sensitive integrations.

## Product Boundary

In scope:

- KMS-backed token encryption for provider access and refresh tokens.
- Encryption key versioning and safe re-encryption migration.
- Refresh token rotation support.
- Provider token revoke and delete handling.
- Immutable audit storage boundary.
- Alerting for suspicious tool calls, repeated denials, token failures, and provider outages.
- Strict production block for no-auth MCP endpoints.
- Required masking policies for logs, traces, audit reads, admin views, and evidence templates.
- Provider risk review checklist.
- High-risk tool confirmation design and enforcement boundary.
- Rate limiting per user, provider, MCP server, and tool.
- Emergency kill switch per provider, MCP server, endpoint, and tool.
- Production release evidence for security and compliance controls.

Out of scope:

- External provider self-service onboarding. That belongs to Phase 4.
- Marketplace discovery, billing, commercial listing, and enterprise analytics. Those belong to Phase 5.
- Full SOC 2 certification package. Phase 3 creates technical controls and evidence foundations, not the full audit program.
- Replacing Keycloak as the identity provider.
- Hosting partner MCP servers inside Pine Connect.
- Changing the Phase 2 admin portal into a public developer dashboard.

## Design Principles

### Fail Closed In Production

Production controls must deny unsafe behavior when configuration is missing, ambiguous, or unhealthy.

Examples:

- KMS mode must fail startup or token writes if required key configuration is missing.
- Production token encryption must use KMS mode with a non-fake provider and configured key ID.
- No-auth MCP endpoints must be blocked in production even if a database record exists.
- Tools with unknown or restricted risk classification must not be exposed to end users by default.
- Emergency-disabled providers, MCP servers, endpoints, or tools must be blocked before downstream routing.
- Runtime safety policy storage and rate-limit counters must fail closed in production. If Pine Connect cannot load emergency controls or consume configured rate-limit counters, routing is denied with a safe runtime safety reason before external MCP execution.

### Secrets Never Leave The Vault Boundary

Provider access tokens, refresh tokens, auth codes, token exchange payloads, cookies, callback state, ciphertext, plaintext token material, and raw provider credentials must never appear in public APIs, admin APIs, logs, traces, alerts, screenshots, evidence docs, or MCP responses.

Phase 3 keeps the vault abstraction from Phase 1/2 but replaces production encryption internals with a KMS-backed adapter. All token read/write paths must remain behind the vault service boundary.

Key ID, key version, and algorithm are safe operational metadata. They can support admin evidence and re-encryption planning when returned without ciphertext or plaintext token material.

### Runtime Policy Beats UI State

Admin UI controls are not sufficient security controls. Provider status, tool status, environment policy, risk policy, rate limits, and emergency kill switches must be enforced in the runtime routing path before Pine Connect calls an external MCP.

### Audit Evidence Is Durable And Tamper-Evident

Audit events are already written for major actions. Phase 3 adds an immutable audit storage boundary so production audit evidence cannot be edited or disabled silently.

The primary application database can keep query-optimized audit rows, but production audit also needs append-only evidence storage with integrity metadata.

### Masking Is A Required Contract

Masking is not a best-effort UI feature. It is a required cross-cutting policy for:

- Application logs.
- Admin API responses.
- Admin UI audit metadata.
- OpenTelemetry attributes.
- Validation evidence.
- Error responses.
- Background job logs.

Sensitive fields must be masked before leaving trusted service boundaries.

### Security Controls Remain Testable Locally

Local development must remain productive. Phase 3 should provide local adapters for KMS, immutable audit, and alerting that prove behavior without requiring cloud infrastructure.

Local mode and fake-KMS adapters are lower-environment only. Local adapters must be clearly marked and blocked from production configuration.

## Security Personas

### Pine Security Admin

Reviews audit trails, provider risk, suspicious behavior, masking evidence, emergency controls, and high-risk tool policy. This role owns most Phase 3 controls.

### Pine Admin

Continues to manage providers, MCP servers, endpoints, tools, and statuses. Pine admins can request or apply allowed status changes but cannot bypass security policy.

### On-Call Operator

Responds to urgent provider outages, repeated tool-call failures, suspicious routing behavior, and emergency disable events. The operator needs safe alerts, dashboards, and kill-switch visibility.

### Compliance Reviewer

Reviews immutable audit evidence, masking evidence, access decisions, and production release evidence. This persona needs sanitized evidence, not raw production data.

### End User

Connects providers and grants tool permissions. Phase 3 adds safer high-risk tool confirmation behavior without exposing internal security complexity.

## Core Security Stories

### Use Production KMS For Token Encryption

As Pine Connect security, I want provider tokens encrypted with a production KMS-backed adapter, so that token compromise risk is reduced and encryption can be governed outside application code.

Acceptance criteria:

- Production token encryption uses a KMS-backed envelope encryption adapter.
- Token records store safe encryption metadata: key ID, key version, and algorithm.
- Local mode and fake-KMS remain available only in lower environments.
- Production startup fails closed unless KMS mode has a non-fake provider and key ID.
- Token values, plaintext token material, and ciphertext are never returned by APIs or written to logs, alerts, screenshots, or evidence docs.
- Encryption adapter and startup/config failures are observable through safe errors that do not include secrets.
- Tests prove local/dev adapters are blocked by production policy.

### Rotate Refresh Tokens Safely

As Pine Connect security, I want refresh token rotation support, so that provider OAuth credentials stay valid without retaining stale refresh tokens.

Acceptance criteria:

- Refresh responses can replace access and refresh tokens atomically.
- Previous refresh token versions are not retained after successful rotation unless an explicit encrypted grace policy exists.
- Failed refresh attempts mark the connection reconnect-required when retry policy is exhausted.
- Refresh failures write masked audit events.

### Revoke Or Delete Provider Credentials

As an end user or admin acting under policy, I want provider credentials revoked or deleted safely, so that Pine Connect no longer has usable provider access.

Acceptance criteria:

- User disconnect can revoke provider tokens when a provider revocation endpoint exists.
- User disconnect deletes or tombstones vault token material after revoke best effort.
- Admin disable and emergency kill switch do not delete user tokens by default; they block runtime use.
- Deletion/revoke events are audit-recorded without token values.

### Preserve Immutable Audit Evidence

As a compliance reviewer, I want append-only audit evidence, so that production security decisions can be reviewed later without relying only on mutable database rows.

Acceptance criteria:

- Production audit writes include an immutable sink.
- Audit sink failures have explicit fail-open or fail-closed policy by event severity.
- Security-critical events fail closed when immutable audit cannot be written.
- Immutable audit records include integrity metadata such as hash chain or object digest.
- Audit reads remain masked.

### Alert On Suspicious Or Unsafe Behavior

As an on-call operator, I want alerts for suspicious patterns and provider failures, so that unsafe behavior is detected quickly.

Acceptance criteria:

- Alert rules exist for repeated permission denials, repeated provider auth failures, repeated provider routing failures, emergency kill-switch activation, and high-risk tool-call spikes.
- Alerts include safe metadata only.
- Local alert adapter records deterministic evidence without external systems.
- Alerting cannot include provider tokens, auth codes, cookies, callback state, or raw provider response bodies.

### Block No-Auth MCPs In Production

As Pine Connect security, I want no-auth MCP endpoints blocked in production, so that test fixtures or insecure endpoints cannot be promoted accidentally.

Acceptance criteria:

- Production API writes reject no-auth endpoint creation or promotion.
- Runtime policy rejects any production no-auth endpoint even if the record exists.
- Release-gate checks fail when production no-auth endpoints are detected.
- Local and dev no-auth testing remains supported.

Slice 30 enforces this boundary in three places:

- Admin write path: production no-auth endpoint creation, endpoint updates, and status-only activation are rejected before repository mutation.
- Runtime path: production no-auth endpoints are denied with `no_auth_mcp_blocked` even when an unsafe database record exists or lower-environment no-auth config is accidentally enabled.
- Release gate: `pnpm smoke:phase3:guardrails` scans registry state and fails release evidence when production no-auth endpoints are detected.

Local and dev no-auth endpoints remain available only for controlled fixture validation.
Release evidence must not include endpoint URLs, auth config refs, tokens, auth codes, cookies, callback state, database URLs, Redis URLs, or raw provider response bodies.

### Enforce Rate Limits

As Pine Connect security, I want rate limits per user, provider, MCP server, and tool, so that unsafe or runaway tool calls are contained.

Acceptance criteria:

- Runtime checks apply layered rate limits before downstream MCP calls.
- Layered scopes are cumulative: user, user-provider, user-provider-MCP, user-provider-MCP-endpoint, and user-provider-MCP-tool.
- Limits are configurable by environment, scope, and risk class.
- Production limit values must come from configuration or runtime policy storage, not hardcoded domain defaults or documentation examples.
- Production denies with `runtime_safety_policy_unavailable` when policy data or rate-limit counters cannot be validated.
- Rate-limit denials write masked audit events.
- High-risk and restricted tools can have stricter limits than read-only tools.

Slice 31 enforces rate limits in the runtime routing path before provider token use or downstream MCP calls. The implementation keeps rate-limit counter keys payload-free and safe for operational metadata, and it records only safe scope, policy, retry, and target fields in audit/observability surfaces.

### Activate Emergency Kill Switches

As a security admin or on-call operator, I want emergency kill switches, so that unsafe provider or tool behavior can be stopped immediately.

Acceptance criteria:

- Emergency disable can target provider, MCP server, endpoint, or tool.
- Emergency status takes priority over normal active status.
- Runtime routing checks emergency status before external MCP calls.
- Activation and removal write immutable audit-eligible events.
- Customer and admin UIs show safe disabled states.

Slice 31 supports emergency disable scopes for providers, MCP servers, endpoints, and tools. More specific active controls take priority when multiple records match the same runtime target. Kill-switch decisions write masked runtime denial audit events with safe slugs or IDs only; activation, deactivation, and denied mutation attempts use the admin runtime safety authorization path and never expose provider payloads, endpoint URLs, credentials, cookies, callback state, or raw user identifiers.

Runtime safety RBAC is separate from ordinary registry mutation:

- `pine_readonly_admin` can read safe runtime safety summaries.
- `pine_admin` can read safe runtime safety summaries. It can activate provider or tool emergency disables only when the server-side runtime safety policy grants that specific activation capability.
- `pine_security_admin` can activate emergency kill switches.
- Only `pine_security_admin` can deactivate emergency kill switches.
- Only `pine_security_admin` can update runtime rate-limit policies.
- `end_user` cannot access runtime safety admin APIs.

Server-side capability flags are authoritative for runtime safety actions. Admin UI controls may hide unavailable actions, but UI visibility is not the authorization boundary.

### Require Confirmation For High-Risk Tools

As an end user, I want additional confirmation before high-risk actions, so that Pine Connect does not execute irreversible actions without explicit approval.

Acceptance criteria:

- Tools classified as high-risk write or restricted require confirmation policy.
- Runtime routing denies high-risk calls without a valid confirmation token or supported client confirmation flow.
- Confirmation records are short-lived, scoped to user, tool, connector, and request intent.
- Approval credentials are one-time use: successful retry consumes the approval, and reuse, expiry, or changed request intent denies with `confirmation_required`.
- Confirmation audit events do not store sensitive prompt or provider payload data.

MCP client retry behavior:

1. The first high-risk or restricted tool call can return `confirmation_required` with a safe confirmation URL and session identifier.
2. The client opens or presents that confirmation URL to the signed-in user.
3. After the user approves, the confirmation page returns a one-time confirmation token for immediate retry.
4. The client retries the same tool call with the original request intent plus the returned confirmation token in Pine Connect's reserved confirmation argument field.
5. The client must not persist, log, display in history, or reuse the confirmation token. A changed tool, connector, user, or request intent requires a new confirmation session.

The retry flow documentation intentionally omits token examples and secret-like placeholders.

## Phase 3 Architecture

Phase 3 keeps the modular monolith architecture and strengthens existing boundaries.

```text
apps/web customer/admin routes
  -> apps/api routes
      -> auth, registry, vault, router, audit, policy, alerting services
          -> packages/db repositories
          -> packages/security adapters
              -> KMS, immutable audit sink, alert sink, rate-limit store
```

Recommended module ownership:

- `packages/vault`: token encryption orchestration and adapter interface.
- `packages/security`: production security policies, risk checks, KMS adapter contracts, and kill-switch policy.
- `packages/audit`: immutable audit sink interface, hash/integrity metadata, masked audit read models.
- `packages/router`: runtime enforcement for status, kill switch, rate limits, and high-risk confirmation.
- `apps/api/src/routes/admin-route.ts`: admin security APIs and route composition.
- `apps/web/src/components/admin/*`: security admin UI for kill switch, audit, and operations views.
- `apps/web/src/components/*`: customer high-risk confirmation UI where required.
- `scripts/smoke/*`: deterministic local release-gate evidence.

Routes parse and authorize requests. Runtime security policy belongs in services and packages, not React components.

## Data And API Surface

Phase 3 should add or harden APIs around security controls.

Likely admin APIs:

- `GET /admin/security/vault/status`
- `POST /admin/security/vault/reencrypt`
- `GET /admin/security/audit/immutable-status`
- `GET /admin/security/alerts`
- `POST /admin/security/kill-switches`
- `PATCH /admin/security/kill-switches/:killSwitchId`
- `GET /admin/security/rate-limits`
- `PATCH /admin/security/rate-limits/:policyId`
- `GET /admin/security/provider-risk-reviews`
- `POST /admin/security/provider-risk-reviews`

Likely user/runtime APIs:

- `POST /connectors/:providerSlug/:mcpServerSlug/disconnect`
- `POST /connectors/:providerSlug/:mcpServerSlug/revoke`
- `POST /tools/:toolId/confirm`
- `GET /tools/:toolId/confirmation-status`

Likely internal service contracts:

- `TokenEncryptionAdapter`
- `ImmutableAuditSink`
- `AlertSink`
- `RateLimitPolicyStore`
- `EmergencyPolicyEvaluator`
- `HighRiskConfirmationService`

All APIs must return safe DTOs and must not expose token material, raw provider errors, KMS plaintext data keys, audit sink credentials, or alert sink credentials.

## Phase 3 Implementation Slices

### Slice 28: KMS Token Encryption Foundation

Goal: Replace production token encryption internals with a KMS-backed adapter while preserving local/dev testability.

Deliverables:

- Vault adapter boundary review.
- KMS envelope encryption interface.
- Local deterministic fake KMS for lower-environment tests only.
- Production fail-closed config validation.
- Key ID, key version, and algorithm metadata on token records.
- Re-encryption planning hooks.
- Safe encryption adapter/config failure observability without secrets.
- Tests proving production cannot use local-only encryption.

Audit note: Slice 28 does not introduce a new token lifecycle mutation. Existing
`vault.token_stored` audit remains the correct audit boundary because this slice
changes encryption metadata and persistence shape, while token create/refresh/
revoke semantics continue to be audited by their existing lifecycle events.

### Slice 29: Token Rotation, Revoke, And Disconnect Hardening

Goal: Make provider credential lifecycle production-safe.

Deliverables:

- Atomic refresh token rotation.
- Provider token revoke adapter.
- User disconnect and revoke flows.
- Tombstone/delete behavior for vault token material.
- Masked audit events for lifecycle actions.
- Reconnect-required policy hardening.

### Slice 30: Production Environment Guardrails

Goal: Prevent insecure lower-environment assumptions from reaching production.

Deliverables:

- Production no-auth endpoint write and runtime blocks.
- Promotion guardrails for endpoint auth type.
- Release-gate checks for insecure production registry state.
- Environment policy docs and tests.

### Slice 31: Rate Limits And Emergency Kill Switches

Goal: Add runtime safety controls that can stop unsafe or runaway tool calls quickly.

Deliverables:

- Layered per-user/provider/MCP/tool rate limits.
- Risk-based default rate limit policy.
- Emergency kill-switch records.
- Admin kill-switch controls.
- Runtime enforcement before downstream MCP calls.
- Audit events for denials and kill-switch changes.

### Slice 32: Immutable Audit And Alerting

Goal: Create durable security evidence and operational alert hooks.

Deliverables:

- Immutable audit sink interface and local adapter.
- Hash/integrity metadata.
- Alert sink interface and local adapter.
- Alert rules for suspicious patterns.
- Security-critical audit fail-closed policy.
- Masked alert and audit evidence docs.

Implementation status: complete. Slice 32 writes security-relevant audit events through a composite writer that preserves the primary database audit row and appends a hash-chain receipt to the immutable sink. Local and development environments can use deterministic memory sinks; file sinks write append-only JSONL records with restricted file permissions for local release evidence. Production config requires `IMMUTABLE_AUDIT_SINK=file`, `IMMUTABLE_AUDIT_FAIL_CLOSED=true`, an absolute `IMMUTABLE_AUDIT_FILE_PATH`, `ALERT_SINK=file`, and an absolute `ALERT_FILE_PATH`.

Alerting now covers direct kill-switch activation, provider refresh/revoke failures, repeated auth failures, repeated routing failures, repeated runtime denials, high-risk tool-call spikes, repeated generic tool-call failures, and immutable audit write failures. The deterministic release evidence command is:

```bash
pnpm smoke:phase3:audit-alerting
```

The smoke does not start services or read runtime secret values. It generates sanitized immutable hash-chain evidence, alert coverage evidence, sink configuration evidence, and sensitive-output checks from safe synthetic events and committed source/config.

Residual risk: admin runtime safety mutation services still write their audit events after repository mutation. Until a later transaction/outbox refactor moves those mutation and audit writes into a single atomic boundary, a post-mutation audit failure can leave the repository change applied while surfacing the failure to the caller.

### Slice 33: High-Risk Tool Confirmation

Goal: Require explicit user confirmation before high-risk or restricted tool execution.

Deliverables:

- Confirmation policy model.
- Short-lived confirmation sessions.
- Customer confirmation UI.
- MCP/runtime confirmation denial messages.
- Tests proving high-risk tools cannot execute without confirmation.
- Sanitized smoke evidence proving confirmation-required behavior, one-time consumption, expiry protection, mismatch protection, and safe output checks.

Slice 33 implementation status: runtime, API, customer UI, and sanitized evidence are implemented. Run the deterministic release-gate smoke with:

```bash
pnpm smoke:phase3:high-risk-confirmation
```

The smoke does not start services or read runtime secret values. Its output contains only safe synthetic result codes and sanitized metadata, and it rejects provider tokens, refresh tokens, auth codes, cookies, callback state, endpoint URLs, raw tool arguments, confirmation tokens, token hashes, database URLs, Redis URLs, auth config references, raw user identifiers, and provider payloads before rendering JSON or markdown.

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

Implemented local release gate:

```bash
pnpm smoke:phase3:security-release
```

The command writes sanitized evidence to `docs/templates/phase-3-security-release-evidence.md` and fails closed when required evidence is missing, blocked, or unsafe.

Local release evidence is Codex-owned. Live provider validation, managed cloud KMS configuration, object-lock storage, SIEM/PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.

## Phase 3 Release Criteria

Phase 3 can be called complete when:

- Production vault mode uses KMS-backed encryption and fails closed if misconfigured.
- Provider refresh token rotation is supported safely.
- User disconnect/revoke flows remove or invalidate provider credential material.
- Production no-auth MCPs are blocked at write, promotion, and runtime boundaries.
- Emergency kill switches block provider/tool execution before downstream calls.
- Rate limits apply before external MCP calls and emit safe audit events.
- Immutable audit evidence exists for security-critical decisions.
- Alerting exists for suspicious routing, auth, denial, and provider failure patterns.
- High-risk tool calls require explicit confirmation.
- Logs, traces, audit views, alerts, and release evidence are masked by policy.
- Phase 3 release-gate evidence is sanitized and repeatable locally.

## Documentation And Testing Requirements

Every Phase 3 slice must follow:

- `docs/engineering/agent-development-process.md`
- TDD for security controls.
- Spec compliance review.
- Code-quality review.
- Audit eligibility review.
- Observability eligibility review.
- Masking review.
- Final verification before merge.

Minimum verification for Phase 3 security slices:

- Unit tests for policy decisions.
- API tests for RBAC and fail-closed behavior.
- Runtime router tests for deny-before-downstream-call behavior.
- Vault tests proving token material is never returned or logged.
- Audit/masking tests for every new event and admin view.
- Release-gate smoke evidence for production guardrails, runtime safety, immutable audit alerting, and high-risk confirmation.

## Open Decisions

- Which production KMS provider is first: AWS KMS, GCP Cloud KMS, Azure Key Vault, or a cloud-agnostic envelope interface with one first adapter.
- Which managed production immutable audit adapter follows the local append-only file sink: object storage, database-backed outbox, or both.
- Which managed alert sink follows the local file sink: webhook, Slack, PagerDuty, CloudWatch/EventBridge, or deployment-specific operations tooling.
- Whether `pine_security_admin` alone can activate emergency kill switches or whether dual approval is required in production.
- Whether future native MCP client UI affordances should replace the safe browser-confirmation fallback for high-risk confirmation.
