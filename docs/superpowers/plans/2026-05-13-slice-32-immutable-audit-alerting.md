# Slice 32 Immutable Audit And Alerting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Subagents must also follow `docs/engineering/agent-development-process.md` and `docs/engineering/module-boundaries.md`.

**Goal:** Add tamper-evident immutable audit evidence and safe operational alert hooks for security-critical Pine Connect events.

**Architecture:** Extend `@pine-connect/audit` with immutable sink and alert sink ports, local deterministic adapters, safe schemas, and a composite writer that wraps the existing database audit writer. Wire the composite writer from API service factory using environment-driven configuration so local/dev remain testable and production fails closed for security-critical audit evidence.

**Tech Stack:** TypeScript, Zod, Node `crypto`, Fastify API service factory, existing Kysely audit writer, `@pine-connect/config`, Vitest, Docusaurus docs, Node smoke scripts.

---

## Scope

In scope:

- Immutable audit sink interface and deterministic local adapter.
- Tamper-evident hash-chain receipt metadata.
- Alert sink interface and deterministic local adapter.
- Alert rules for suspicious or unsafe audit patterns.
- Security-critical audit fail-closed policy.
- Environment-driven config for immutable audit and alerting.
- API service factory wiring.
- Masked docs and smoke evidence.

Out of scope:

- Cloud-provider-specific immutable storage such as AWS S3 Object Lock, GCS retention lock, or SIEM integration. This slice defines ports and local/file adapters only.
- High-risk user confirmation. That is Slice 33.
- Release-gate aggregation across all Phase 3 controls. That is Slice 34.

## Security Policy

- Security critical: yes.
- Audit eligibility: applicable. This slice changes audit write behavior and alert emission for security-sensitive actions.
- Audit fail policy: immutable sink failures for security-critical events fail closed when `IMMUTABLE_AUDIT_FAIL_CLOSED=true`. Non-critical immutable failures publish a safe alert and do not block primary audit writes.
- Production fail-closed behavior: `PINE_ENV=prod` requires `IMMUTABLE_AUDIT_SINK=file`, `IMMUTABLE_AUDIT_FAIL_CLOSED=true`, `IMMUTABLE_AUDIT_FILE_PATH`, `ALERT_SINK=file`, and `ALERT_FILE_PATH`.
- Lower-environment behavior: local/dev may use `memory` sinks for deterministic tests or `file` sinks for local evidence.
- Sensitive fields: provider access tokens, refresh tokens, auth codes, callback state, cookies, API keys, endpoint URLs, auth config refs, provider response bodies, tool request payloads, raw prompts, database URLs, Redis URLs, and KMS material must not appear in immutable audit receipts, alerts, logs, smoke output, or docs.
- Observability: applicable. The composite writer emits safe failure reasons through alerts; errors thrown for fail-closed paths must not contain secret values or raw event metadata.

## Expected File Map

- Modify: `packages/audit/src/audit-ports.ts`
- Create: `packages/audit/src/immutable-audit-sink.ts`
- Create: `packages/audit/src/alert-sink.ts`
- Create: `packages/audit/src/composite-audit-event-writer.ts`
- Modify: `packages/audit/src/audit-schemas.ts`
- Modify: `packages/audit/src/index.ts`
- Create: `packages/audit/src/__tests__/immutable-audit-sink.test.ts`
- Create: `packages/audit/src/__tests__/alert-sink.test.ts`
- Create: `packages/audit/src/__tests__/composite-audit-event-writer.test.ts`
- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`
- Create: `scripts/smoke/phase-3-audit-alerting-report.mjs`
- Create: `scripts/smoke/phase-3-audit-alerting-report.test.mjs`
- Modify: `package.json`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md`

## Task 1: Add Immutable Audit Sink Domain

Security critical: yes. This task creates pure audit package behavior.

**Files:**

- Create: `packages/audit/src/immutable-audit-sink.ts`
- Modify: `packages/audit/src/audit-ports.ts`
- Modify: `packages/audit/src/index.ts`
- Create: `packages/audit/src/__tests__/immutable-audit-sink.test.ts`

- [ ] **Step 1: Write failing immutable sink tests**

Create `packages/audit/src/__tests__/immutable-audit-sink.test.ts` with tests that:

```ts
import { describe, expect, it } from 'vitest';
import { LocalImmutableAuditSink } from '../immutable-audit-sink.js';

const baseEvent = {
  eventType: 'admin.kill_switch_activated',
  actorUserId: '00000000-0000-4000-8000-000000000001',
  targetType: 'provider',
  targetId: 'provider_1',
  requestId: 'req_1',
  environment: 'local',
  decision: 'allow',
  reason: 'emergency_control_activated',
  metadata: { providerSlug: 'pinecommerce' },
} as const;

describe('LocalImmutableAuditSink', () => {
  it('appends audit events with deterministic hash chain receipts', async () => {
    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });

    const first = await sink.append(baseEvent);
    const second = await sink.append({ ...baseEvent, requestId: 'req_2' });

    expect(first).toMatchObject({
      sinkId: 'local-test',
      sequence: 1,
      previousHash: null,
      algorithm: 'sha256',
    });
    expect(first.eventHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(second.sequence).toBe(2);
    expect(second.previousHash).toBe(first.eventHash);
    expect(second.eventHash).not.toBe(first.eventHash);
  });

  it('rejects sensitive immutable audit metadata before append', async () => {
    const sink = new LocalImmutableAuditSink({ sinkId: 'local-test' });

    await expect(
      sink.append({
        ...baseEvent,
        metadata: { accessToken: 'secret' },
      }),
    ).rejects.toThrow(/sensitive/u);
  });
});
```

- [ ] **Step 2: Run the failing tests**

Run: `pnpm --filter @pine-connect/audit test -- immutable-audit-sink.test.ts`

Expected: FAIL because `../immutable-audit-sink.js` does not exist.

- [ ] **Step 3: Implement immutable sink and receipt types**

Create `packages/audit/src/immutable-audit-sink.ts` with:

- `ImmutableAuditReceipt`
- `ImmutableAuditSink`
- `LocalImmutableAuditSink`
- deterministic canonical JSON serialization
- SHA-256 hash chain using event content plus previous hash
- schema validation through existing `auditEventSchema`

Modify `packages/audit/src/audit-ports.ts` to export the port types if needed, and export the new module from `packages/audit/src/index.ts`.

- [ ] **Step 4: Run focused audit tests**

Run: `pnpm --filter @pine-connect/audit test -- immutable-audit-sink.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit Task 1**

Run:

```bash
git add packages/audit/src/immutable-audit-sink.ts packages/audit/src/audit-ports.ts packages/audit/src/index.ts packages/audit/src/__tests__/immutable-audit-sink.test.ts
git commit -m "feat(audit): add immutable audit sink"
```

## Task 2: Add Alert Sink And Safe Alert Rules

Security critical: yes. This task creates local alert evidence with safe metadata only.

**Files:**

- Create: `packages/audit/src/alert-sink.ts`
- Modify: `packages/audit/src/index.ts`
- Create: `packages/audit/src/__tests__/alert-sink.test.ts`

- [ ] **Step 1: Write failing alert sink tests**

Create tests that:

- publish a safe alert for `admin.kill_switch_activated`
- publish a repeated-denial alert after 3 matching denial events
- reject alert metadata containing sensitive keys such as `authorizationCode`

Use `LocalAlertSink`, `SecurityAlertEvaluator`, and `securityAlertSchema` names.

- [ ] **Step 2: Run failing alert tests**

Run: `pnpm --filter @pine-connect/audit test -- alert-sink.test.ts`

Expected: FAIL because alert module does not exist.

- [ ] **Step 3: Implement alert sink**

Create `packages/audit/src/alert-sink.ts` with:

- `SecurityAlert`
- `securityAlertSchema`
- `AlertSink`
- `LocalAlertSink`
- `SecurityAlertEvaluator`
- `evaluate(event)` rules for:
  - `admin.kill_switch_activated`
  - `provider.token_refresh_failed`
  - `provider.token_revoke_failed`
  - repeated `runtime.tool_call_denied`
  - repeated `runtime.rate_limit_denied`
  - repeated `mcp.tool_call_failed`

Use only safe event fields and already-validated metadata.

- [ ] **Step 4: Run focused alert tests**

Run: `pnpm --filter @pine-connect/audit test -- alert-sink.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit Task 2**

Run:

```bash
git add packages/audit/src/alert-sink.ts packages/audit/src/index.ts packages/audit/src/__tests__/alert-sink.test.ts
git commit -m "feat(audit): add safe alert sink"
```

## Task 3: Add Composite Audit Writer With Fail-Closed Policy

Security critical: yes. This task controls write behavior for security-critical events.

**Files:**

- Create: `packages/audit/src/composite-audit-event-writer.ts`
- Modify: `packages/audit/src/index.ts`
- Create: `packages/audit/src/__tests__/composite-audit-event-writer.test.ts`

- [ ] **Step 1: Write failing composite writer tests**

Create tests proving:

- primary DB writer and immutable sink are both called on success
- security-critical immutable failure rejects when fail closed
- non-critical immutable failure does not reject but emits an alert
- thrown errors do not include event metadata values

Critical event fixture: `admin.kill_switch_activated`.

Non-critical event fixture: `connectorcatalog.access`.

- [ ] **Step 2: Run failing composite tests**

Run: `pnpm --filter @pine-connect/audit test -- composite-audit-event-writer.test.ts`

Expected: FAIL because composite writer does not exist.

- [ ] **Step 3: Implement composite writer**

Create `CompositeAuditEventWriter` that:

1. validates event with `auditEventSchema`
2. writes primary writer first
3. appends immutable receipt
4. evaluates and publishes alerts
5. fails closed for critical immutable failures when configured
6. emits safe alert when immutable write fails but fail-closed does not apply

Include `isSecurityCriticalAuditEventType(eventType)` with explicit event type allowlist for security critical events.

- [ ] **Step 4: Run focused composite tests**

Run: `pnpm --filter @pine-connect/audit test -- composite-audit-event-writer.test.ts`

Expected: PASS.

- [ ] **Step 5: Run audit package checks**

Run:

```bash
pnpm --filter @pine-connect/audit test
pnpm --filter @pine-connect/audit typecheck
pnpm --filter @pine-connect/audit lint
```

Expected: PASS.

- [ ] **Step 6: Commit Task 3**

Run:

```bash
git add packages/audit/src/composite-audit-event-writer.ts packages/audit/src/index.ts packages/audit/src/__tests__/composite-audit-event-writer.test.ts
git commit -m "feat(audit): compose immutable audit and alerts"
```

## Task 4: Add Environment-Driven Audit And Alert Config

Security critical: yes. This task prevents unsafe production startup.

**Files:**

- Modify: `packages/config/src/config-schema.ts`
- Modify: `packages/config/src/__tests__/config-schema.test.ts`
- Modify: `.env.example`

- [ ] **Step 1: Write failing config tests**

Add tests that:

- local defaults to `immutableAudit.sink='memory'`, `immutableAudit.failClosed=false`, `alerting.sink='memory'`
- prod requires `IMMUTABLE_AUDIT_SINK=file`
- prod requires `IMMUTABLE_AUDIT_FAIL_CLOSED=true`
- prod requires `IMMUTABLE_AUDIT_FILE_PATH`
- prod requires `ALERT_SINK=file`
- prod requires `ALERT_FILE_PATH`

- [ ] **Step 2: Run failing config tests**

Run: `pnpm --filter @pine-connect/config test -- config-schema.test.ts`

Expected: FAIL because config fields do not exist.

- [ ] **Step 3: Implement config schema**

Add:

- `IMMUTABLE_AUDIT_SINK=memory|file|disabled`
- `IMMUTABLE_AUDIT_FAIL_CLOSED=true|false`
- `IMMUTABLE_AUDIT_FILE_PATH`
- `ALERT_SINK=memory|file|disabled`
- `ALERT_FILE_PATH`

Expose:

```ts
config.audit.immutable = {
  sink,
  failClosed,
  filePath,
}
config.alerting = {
  sink,
  filePath,
}
```

Fail production startup unless file sinks and fail-closed policy are configured.

- [ ] **Step 4: Update `.env.example`**

Add safe local defaults:

```dotenv
IMMUTABLE_AUDIT_SINK=memory
IMMUTABLE_AUDIT_FAIL_CLOSED=false
ALERT_SINK=memory
```

Include comments that production must use configured file paths or deployment-provided immutable/alert adapters.

- [ ] **Step 5: Run config checks**

Run:

```bash
pnpm --filter @pine-connect/config test -- config-schema.test.ts
pnpm --filter @pine-connect/config typecheck
pnpm --filter @pine-connect/config lint
```

Expected: PASS.

- [ ] **Step 6: Commit Task 4**

Run:

```bash
git add packages/config/src/config-schema.ts packages/config/src/__tests__/config-schema.test.ts .env.example
git commit -m "feat(config): require production audit evidence sinks"
```

## Task 5: Wire Composite Writer In API Runtime

Security critical: yes. This task makes immutable audit and alerting active in app runtime.

**Files:**

- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/__tests__/api-service-factory.test.ts`

- [ ] **Step 1: Write failing API factory tests**

Add tests that:

- local config wires a composite audit writer when audit is enabled
- production config rejects disabled immutable audit config through config validation
- disabled audit in local still uses disabled writer and does not instantiate immutable sink

- [ ] **Step 2: Run failing API factory tests**

Run: `pnpm --filter @pine-connect/api test -- api-service-factory.test.ts`

Expected: FAIL because factory has no composite writer behavior.

- [ ] **Step 3: Implement API wiring**

Modify `createApiServiceFactory` to:

- create `KyselyAuditEventWriter`
- wrap it with `CompositeAuditEventWriter` when `config.audit.enabled`
- create local in-memory immutable and alert sinks for `memory`
- create append-only JSONL file sinks for `file`
- keep disabled audit writer only when `config.audit.enabled === false`

File sink records must contain only validated safe receipts/alerts, one JSON record per line, and must not log raw event metadata on write failure.

- [ ] **Step 4: Run API factory tests**

Run: `pnpm --filter @pine-connect/api test -- api-service-factory.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit Task 5**

Run:

```bash
git add apps/api/src/runtime/api-service-factory.ts apps/api/src/__tests__/api-service-factory.test.ts
git commit -m "feat(api): wire immutable audit and alerts"
```

## Task 6: Add Smoke Evidence And Docs

Security critical: yes. This task adds sanitized evidence for release review.

**Files:**

- Create: `scripts/smoke/phase-3-audit-alerting-report.mjs`
- Create: `scripts/smoke/phase-3-audit-alerting-report.test.mjs`
- Modify: `package.json`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `apps/docs/docs/operations/admin-dashboard.md`

- [x] **Step 1: Write failing smoke test**

Create a Node test proving the smoke report:

- includes immutable audit hash-chain evidence
- includes an alert evidence row
- does not include sensitive keys
- reports production config requirements

Run: `node --test scripts/smoke/phase-3-audit-alerting-report.test.mjs`

Expected: FAIL because smoke script does not exist.

- [x] **Step 2: Implement smoke report**

Implement deterministic local report generation without reading `.env` secrets. The report should generate synthetic safe events through the audit package and assert no sensitive terms appear in serialized output.

- [x] **Step 3: Add package script**

Add:

```json
"smoke:phase3:audit-alerting": "node scripts/smoke/phase-3-audit-alerting-report.mjs"
```

- [x] **Step 4: Update docs**

Update the phase tracker and Phase 3 product doc to mark Slice 32 implemented and explain the current production adapter boundary. Update operations docs with safe alert/audit evidence behavior.

Residual risk documented: admin runtime safety mutation services still audit after repository mutation until a later transaction/outbox refactor.

- [x] **Step 5: Run smoke and docs checks**

Run:

```bash
node --test scripts/smoke/phase-3-audit-alerting-report.test.mjs
pnpm smoke:phase3:audit-alerting
```

Expected: PASS.

- [ ] **Step 6: Commit Task 6**

Run:

```bash
git add scripts/smoke/phase-3-audit-alerting-report.mjs scripts/smoke/phase-3-audit-alerting-report.test.mjs package.json docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md apps/docs/docs/operations/admin-dashboard.md
git commit -m "docs: add immutable audit alerting evidence"
```

## Task 7: Final Slice 32 Verification

Security critical: yes. This task proves the slice is ready to merge.

**Files:**

- Verify only.

- [ ] **Step 1: Run focused package verification**

Run:

```bash
pnpm --filter @pine-connect/audit test
pnpm --filter @pine-connect/audit typecheck
pnpm --filter @pine-connect/audit lint
pnpm --filter @pine-connect/config test
pnpm --filter @pine-connect/api test -- api-service-factory.test.ts
```

Expected: PASS.

- [ ] **Step 2: Run repo-level safety checks**

Run:

```bash
pnpm typecheck
pnpm lint
pnpm test
git diff --check
```

Expected: PASS.

- [ ] **Step 3: Compliance review**

Confirm:

- immutable audit receipts contain no tokens, auth codes, cookies, callback state, endpoint URLs, or provider payloads
- alert schema rejects sensitive metadata
- security-critical immutable audit failures fail closed when configured
- production config cannot disable immutable audit evidence
- docs state local vs production adapter behavior clearly

- [ ] **Step 4: Merge**

Merge only after all checks pass:

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git merge --ff-only slice-32-immutable-audit-alerting
git worktree remove .worktrees/slice-32-immutable-audit-alerting
git branch -d slice-32-immutable-audit-alerting
```

## Spec Coverage Review

- Immutable audit sink interface and local adapter: Task 1.
- Hash/integrity metadata: Task 1.
- Alert sink interface and local adapter: Task 2.
- Alert rules for suspicious patterns: Task 2.
- Security-critical audit fail-closed policy: Task 3 and Task 4.
- Masked alert and audit evidence docs: Task 6.
- Production fail-closed config: Task 4.
- API runtime wiring: Task 5.
- Final verification: Task 7.
