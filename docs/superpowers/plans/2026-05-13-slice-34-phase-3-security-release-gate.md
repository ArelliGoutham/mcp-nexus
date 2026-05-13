# Slice 34 Phase 3 Security Release Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` for inline execution. Steps use checkbox (`- [ ]`) syntax for tracking. Current user constraint: implement inline only; do not dispatch subagents unless the user explicitly re-enables them.

**Goal:** Add a repeatable, sanitized Phase 3 security release gate that proves production-security controls are implemented, documented, and ready for operator review.

**Architecture:** Add one deterministic smoke-report module under `scripts/smoke/` that aggregates source-derived Phase 3 evidence, validates required evidence groups, rejects sensitive values before rendering, writes a Markdown artifact, and exposes a single `pnpm smoke:phase3:security-release` command. The slice does not add runtime product behavior; it adds release evidence and documentation that sit on top of Slices 28-33.

**Tech Stack:** Node.js ESM scripts, `node:test`, workspace `package.json` scripts, Docusaurus docs, existing Pine Connect docs and smoke-report patterns.

---

## Source Documents

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/superpowers/specs/2026-05-13-slice-34-phase-3-security-release-gate-design.md`
- `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`

## Scope

This slice is a release-gate and evidence slice. It must not:

- add new runtime gateway behavior
- require Docker, Postgres, Redis, Keycloak, browser automation, or live Swiggy credentials
- print secrets, IDs, bearer tokens, provider payloads, callback parameters, or URLs with query strings
- mark managed production infrastructure adapters as complete when they remain deployment-specific

This slice must:

- add one local command: `pnpm smoke:phase3:security-release`
- write `docs/templates/phase-3-security-release-evidence.md`
- add a Docusaurus validation page
- update Phase 3 product/tracker docs
- fail closed when required evidence is missing, blocked, unsafe, or incomplete

## File Map

- Create: `scripts/smoke/phase-3-security-release-report.mjs`  
  Release-gate report builder, sanitizer, source-artifact reader, CLI runner, Markdown renderer.
- Create: `scripts/smoke/phase-3-security-release-report.test.mjs`  
  Focused `node:test` coverage for pass, blocked, unsafe, CLI artifact write, package script, docs nav.
- Modify: `package.json`  
  Add `smoke:phase3:security-release`.
- Create: `docs/templates/phase-3-security-release-evidence.md`  
  Generated sanitized evidence artifact from the smoke command.
- Create: `apps/docs/docs/validation/phase-3-security-release-gate.md`  
  Operator-facing validation guide.
- Modify: `apps/docs/sidebars.ts`  
  Add the Phase 3 release-gate page after the Phase 2 admin release-gate page.
- Modify: `apps/docs/docs/validation/overview.md`  
  Link Phase 1, Phase 2, and Phase 3 release gates in order.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`  
  Mark Slice 34 complete after verification and record residual operator-owned live-provider evidence.
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`  
  Add the release-gate command and completion boundary.
- Modify: `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`  
  Record Slice 34 completion and the command artifact.
- Modify: `docs/superpowers/plans/2026-05-13-slice-34-phase-3-security-release-gate.md`  
  Add implementation evidence while executing.

## Evidence Groups

The report must contain exactly these required group IDs:

| Group ID | Purpose |
| --- | --- |
| `kms_vault` | KMS-shaped token encryption and fail-closed production config evidence. |
| `token_lifecycle` | Rotation, revoke, disconnect, tombstone/delete, and reconnect-required evidence. |
| `production_guardrails` | Production no-auth blocks and unsafe registry evidence detection. |
| `runtime_safety` | Rate limits and emergency kill switches happen before downstream provider calls. |
| `immutable_audit` | Hash-chain receipts and production audit sink fail-closed evidence. |
| `alerting` | Security alert rule and sink evidence for Phase 3 events. |
| `high_risk_confirmation` | High/restricted tool confirmation, one-time approval, expiry, and mismatch protection evidence. |
| `masking` | Sensitive data rejection in reports, docs, audit views, alerts, and errors. |
| `docs_openapi` | Docusaurus validation page, generated OpenAPI artifact, and Phase 3 API boundaries. |

Statuses:

- `pass`: all required checks for that group pass.
- `blocked`: at least one required check is missing or failed.
- `unsafe`: sanitizer detected sensitive content and refused to render.

The overall report status is:

- `pass` only if every required group is `pass`
- `blocked` if one or more groups are missing or blocked
- `unsafe` if the sanitizer rejects any in-memory or rendered evidence

## Security And Observability Review

Audit eligibility: applicable. This slice creates audit-readiness evidence for security controls, but it must not emit runtime audit events.

Observability eligibility: applicable. The command is operator-facing and must provide deterministic exit codes, short safe failure messages, and group-level evidence without leaking raw runtime data.

Sensitive evidence policy:

- Reject key names or values containing tokens, refresh tokens, auth codes, callback state, ID tokens, bearer tokens, cookies, sessions, API keys, client secrets, passwords, KMS plaintext, KMS key material, ciphertext payloads, database URLs, Redis URLs, URLs with query strings, real user IDs, tenant IDs, client IDs, provider credential refs, vault record IDs, confirmation hashes, provider payloads, prompts, or raw tool arguments.
- Allow synthetic safe labels such as `synthetic-user`, `synthetic-provider`, `synthetic-mcp`, `synthetic-tool`, `masked-id`, `configured`, `pass`, and `blocked`.
- Do not print unsafe values in CLI errors.

## Task 1: Add Failing Release-Gate Tests

**Files:**

- Create: `scripts/smoke/phase-3-security-release-report.test.mjs`

- [ ] **Step 1: Create the test file with expected public API**

Create `scripts/smoke/phase-3-security-release-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase3SecurityReleaseEvidence,
  buildPhase3SecurityReleaseReport,
  defaultPhase3SecurityCommandChecks,
  formatSafePhase3SecurityReleaseError,
  requiredPhase3SecurityEvidenceIds,
  runPhase3SecurityReleaseReport,
} from './phase-3-security-release-report.mjs';

function group(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} evidence verified from committed source, tests, docs, and smoke reports`,
    checks: [
      {
        id: `${id}_source`,
        label: `${id} source marker`,
        status: 'pass',
        evidence: `${id} source marker present`,
      },
    ],
    ...overrides,
  };
}

function allGroups(overrides = {}) {
  return requiredPhase3SecurityEvidenceIds.map((id) => group(id, overrides[id] ?? {}));
}

test('builds a pass report when all required Phase 3 evidence groups pass', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups(),
    commandChecks: defaultPhase3SecurityCommandChecks.map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized local evidence`,
    })),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.deepEqual(report.missingRequiredGroups, []);
  assert.match(report.markdown, /# Phase 3 Security Release Evidence/u);
  assert.match(report.markdown, /Phase 3 security release status: pass/u);

  for (const id of requiredPhase3SecurityEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\\\| ${id} `, 'u'));
  }
});

test('blocks when any required evidence group is missing', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups().filter((entry) => entry.id !== 'kms_vault'),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingRequiredGroups, ['kms_vault']);
  assert.match(report.markdown, /Missing required evidence groups: kms_vault/u);
});

test('blocks when any required evidence group is blocked', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups({
      runtime_safety: {
        status: 'blocked',
        evidence: 'runtime safety release evidence is not complete',
      },
    }),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.match(report.markdown, /runtime_safety/u);
  assert.match(report.markdown, /blocked/u);
});

test('rejects sensitive evidence keys and values before rendering', () => {
  assert.throws(
    () =>
      buildPhase3SecurityReleaseReport({
        evidenceGroups: allGroups({
          masking: {
            evidence: 'Bearer abc.def.ghi',
          },
        }),
      }),
    /Phase 3 security release validation failed/u,
  );

  assert.throws(
    () =>
      assertNoSensitivePhase3SecurityReleaseEvidence({
        refresh_token: 'raw-token-value',
      }),
    /Phase 3 security release validation failed/u,
  );
});

test('formats sensitive errors without echoing unsafe values', () => {
  const message = formatSafePhase3SecurityReleaseError(
    new Error('failed with client_secret=unsafe-value'),
  );

  assert.equal(
    message,
    'Phase 3 security release validation failed. Check sanitized local evidence.',
  );
  assert.doesNotMatch(message, /unsafe-value/u);
});

test('writes the sanitized Markdown artifact through the CLI runner', async () => {
  const writes = new Map();
  const reads = new Map([
    [
      'package.json',
      JSON.stringify({
        scripts: {
          'smoke:phase3:guardrails': 'node scripts/smoke/phase-3-production-guardrails-report.mjs',
          'smoke:phase3:audit-alerting': 'node scripts/smoke/phase-3-audit-alerting-report.mjs',
          'smoke:phase3:runtime-safety': 'node scripts/smoke/phase-3-runtime-safety-report.mjs',
          'smoke:phase3:high-risk-confirmation':
            'node scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
          'smoke:phase3:security-release':
            'node scripts/smoke/phase-3-security-release-report.mjs',
        },
      }),
    ],
  ]);

  for (const id of requiredPhase3SecurityEvidenceIds) {
    reads.set(`synthetic/${id}.txt`, `${id} pass configured masked-id synthetic-provider`);
  }

  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const normalized = String(filePath).replace(/^.*pine-connect\//u, '');
      if (reads.has(normalized)) {
        return reads.get(normalized);
      }
      return requiredPhase3SecurityEvidenceIds.join('\n');
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase3SecurityReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    outputPath: 'docs/templates/phase-3-security-release-evidence.md',
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    sourceManifest: requiredPhase3SecurityEvidenceIds.map((id) => ({
      id,
      label: `${id} evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: [id, 'pass'],
    })),
  });

  assert.equal(report.status, 'pass');
  const artifact = [...writes.values()].join('\n');
  assert.match(artifact, /Phase 3 security release status: pass/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('package script exists in the local workspace manifest', async () => {
  const packageJson = JSON.parse(
    await import('node:fs/promises').then((fs) => fs.readFile('package.json', 'utf8')),
  );

  assert.equal(
    packageJson.scripts['smoke:phase3:security-release'],
    'node scripts/smoke/phase-3-security-release-report.mjs',
  );
});

test('Docusaurus validation sidebar includes the Phase 3 release gate', async () => {
  const sidebarSource = await import('node:fs/promises').then((fs) =>
    fs.readFile('apps/docs/sidebars.ts', 'utf8'),
  );

  assert.match(sidebarSource, /validation\/phase-3-security-release-gate/u);
});
```

- [ ] **Step 2: Run the focused test to prove it fails before implementation**

Run:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
```

Expected:

```text
ERR_MODULE_NOT_FOUND
Cannot find module '.../scripts/smoke/phase-3-security-release-report.mjs'
```

Do not continue until the failure proves the missing implementation.

- [ ] **Step 3: Commit the red test**

Run:

```bash
git add scripts/smoke/phase-3-security-release-report.test.mjs
git commit -m "test: add phase 3 security release gate coverage"
```

## Task 2: Implement The Release-Gate Report Builder

**Files:**

- Create: `scripts/smoke/phase-3-security-release-report.mjs`

- [ ] **Step 1: Add the report module with exports used by tests**

Create `scripts/smoke/phase-3-security-release-report.mjs` with these public exports:

```js
export const requiredPhase3SecurityEvidenceIds = [
  'kms_vault',
  'token_lifecycle',
  'production_guardrails',
  'runtime_safety',
  'immutable_audit',
  'alerting',
  'high_risk_confirmation',
  'masking',
  'docs_openapi',
];

export const defaultPhase3SecurityCommandChecks = [
  {
    id: 'phase3_guardrails',
    label: 'pnpm smoke:phase3:guardrails',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_runtime_safety',
    label: 'pnpm smoke:phase3:runtime-safety',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_audit_alerting',
    label: 'pnpm smoke:phase3:audit-alerting',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_high_risk_confirmation',
    label: 'pnpm smoke:phase3:high-risk-confirmation',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'docs_build',
    label: 'pnpm --filter @pine-connect/docs build',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
];

export const defaultPhase3SecurityReleaseOutputPath =
  'docs/templates/phase-3-security-release-evidence.md';

export const safePhase3SecurityReleaseErrorMessage =
  'Phase 3 security release validation failed. Check sanitized local evidence.';
```

Also import Node built-ins:

```js
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
```

- [ ] **Step 2: Add the sanitizer**

Implement a recursive sanitizer in the same file:

```js
const sensitiveKeyPattern =
  /(?:^|_)(?:token|accessToken|refreshToken|providerToken|clientSecret|secret|cookie|password|authorizationCode|authCode|callbackState|session|apiKey|databaseUrl|redisUrl|kmsPlaintext|kmsKeyMaterial|ciphertext|credentialRef|confirmationHash|vaultRecordId|tenantId|accountId|userId|clientId)(?:$|_)/iu;

const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|postgres(?:ql)?:\/\/|redis:\/\/|client_secret=|refresh_token=|access_token=|provider_token=|api_key=|password=|session=|state=|code=|[?&](?:token|code|state|session|client_secret|api_key)=|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*)/iu;

export function assertNoSensitivePhase3SecurityReleaseEvidence(value) {
  const seen = new Set();

  function visit(current, pathParts) {
    if (current === null || current === undefined) {
      return;
    }

    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current)) {
        throw new Error(safePhase3SecurityReleaseErrorMessage);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') {
      return;
    }

    if (typeof current !== 'object') {
      throw new Error(safePhase3SecurityReleaseErrorMessage);
    }

    if (seen.has(current)) {
      return;
    }
    seen.add(current);

    if (Array.isArray(current)) {
      current.forEach((entry, index) => visit(entry, [...pathParts, String(index)]));
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (sensitiveKeyPattern.test(key)) {
        throw new Error(safePhase3SecurityReleaseErrorMessage);
      }
      visit(entry, [...pathParts, key]);
    }
  }

  visit(value, []);
}

export function formatSafePhase3SecurityReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return sensitiveValuePattern.test(message) || sensitiveKeyPattern.test(message)
    ? safePhase3SecurityReleaseErrorMessage
    : message;
}
```

The sanitizer intentionally rejects suspicious evidence instead of masking it at render time. This prevents raw values from being accidentally written to the artifact.

- [ ] **Step 3: Add normalization and report rendering**

Implement:

```js
export function buildPhase3SecurityReleaseReport({
  now = () => new Date(),
  evidenceGroups,
  commandChecks = defaultPhase3SecurityCommandChecks,
} = {}) {
  const normalizedGroups = normalizeEvidenceGroups(evidenceGroups ?? []);
  const normalizedCommandChecks = normalizeChecks(commandChecks ?? []);
  const requiredSet = new Set(requiredPhase3SecurityEvidenceIds);
  const groupIds = new Set(normalizedGroups.map((group) => group.id));
  const missingRequiredGroups = requiredPhase3SecurityEvidenceIds.filter((id) => !groupIds.has(id));
  const unexpectedGroups = normalizedGroups
    .map((group) => group.id)
    .filter((id) => !requiredSet.has(id));

  assertNoSensitivePhase3SecurityReleaseEvidence({
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const generatedAt = now().toISOString();
  const groupsComplete =
    missingRequiredGroups.length === 0 &&
    unexpectedGroups.length === 0 &&
    normalizedGroups.every((group) => group.status === 'pass');
  const commandStatus = normalizedCommandChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : normalizedCommandChecks.some((check) => check.status === 'blocked')
      ? 'blocked'
      : 'pending';
  const status = groupsComplete ? 'pass' : 'blocked';
  const markdown = renderMarkdown({
    generatedAt,
    status,
    commandStatus,
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const report = {
    generatedAt,
    status,
    commandStatus,
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
    markdown,
  };

  assertNoSensitivePhase3SecurityReleaseEvidence(report);
  return report;
}
```

Normalization rules:

- `id`, `label`, `status`, and `evidence` are required strings for every group and check.
- Status must be `pass`, `blocked`, or `unsafe`.
- Group `checks` defaults to an empty array.
- Each child check follows the same shape as command checks.
- Reject duplicate group IDs.
- Reject duplicate child check IDs within a group.

Markdown rendering must include:

- title `# Phase 3 Security Release Evidence`
- generated timestamp
- overall status
- command evidence status
- missing required groups when any are missing
- a table of required evidence groups
- child check bullets under each group
- command evidence table
- local/operator evidence boundary
- sensitive evidence prohibition statement

Use a local `escapeMarkdownTableCell(value)` helper that converts pipes and newlines into safe table text.

- [ ] **Step 4: Add source-derived default evidence**

Add a `defaultPhase3SecuritySourceManifest` array in the same file. Each entry must map one required group to committed source paths and exact marker strings. Use focused markers that prove the control exists without embedding runtime data:

```js
export const defaultPhase3SecuritySourceManifest = [
  {
    id: 'kms_vault',
    label: 'KMS vault encryption evidence',
    paths: [
      'packages/vault/src/fake-kms-token-cipher.ts',
      'packages/vault/src/vault-token-service.ts',
      'packages/config/src/config-schema.ts',
      'packages/config/src/__tests__/config-schema.test.ts',
      'docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md',
    ],
    markers: ['kms', 'key', 'vault', 'production'],
  },
  {
    id: 'token_lifecycle',
    label: 'Provider token lifecycle evidence',
    paths: [
      'apps/api/src/provider-oauth/provider-token-refresh-service.ts',
      'apps/api/src/provider-oauth/provider-token-revoke-service.ts',
      'packages/vault/src/vault-token-service.ts',
      'apps/api/src/__tests__/provider-token-refresh-service.test.ts',
      'apps/api/src/__tests__/provider-token-revoke-service.test.ts',
      'packages/vault/src/__tests__/vault-token-service.test.ts',
    ],
    markers: ['refresh', 'revoke', 'disconnect', 'reconnect'],
  },
  {
    id: 'production_guardrails',
    label: 'Production no-auth guardrail evidence',
    paths: [
      'scripts/smoke/phase-3-production-guardrails-report.mjs',
      'scripts/smoke/phase-3-production-guardrails-report.test.mjs',
      'docs/templates/phase-3-production-guardrails-evidence.md',
    ],
    markers: ['production', 'no-auth', 'guardrail'],
  },
  {
    id: 'runtime_safety',
    label: 'Rate limit and kill switch evidence',
    paths: [
      'scripts/smoke/phase-3-runtime-safety-report.mjs',
      'scripts/smoke/phase-3-runtime-safety-report.test.mjs',
      'packages/security/src/runtime-safety-service.ts',
      'packages/router/src/runtime-router-service.ts',
    ],
    markers: ['rate', 'kill', 'deny'],
  },
  {
    id: 'immutable_audit',
    label: 'Immutable audit evidence',
    paths: [
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.test.mjs',
      'packages/audit/src/immutable-audit-sink.ts',
      'packages/audit/src/__tests__/immutable-audit-sink.test.ts',
    ],
    markers: ['hash', 'chain', 'immutable'],
  },
  {
    id: 'alerting',
    label: 'Security alerting evidence',
    paths: [
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.test.mjs',
      'packages/audit/src/alert-sink.ts',
      'packages/audit/src/__tests__/alert-sink.test.ts',
    ],
    markers: ['alert', 'security', 'sink'],
  },
  {
    id: 'high_risk_confirmation',
    label: 'High-risk tool confirmation evidence',
    paths: [
      'scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
      'scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs',
      'packages/security/src/high-risk-confirmation-service.ts',
      'apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/confirm/page.tsx',
    ],
    markers: ['confirmation', 'high', 'risk'],
  },
  {
    id: 'masking',
    label: 'Masking and sensitive evidence rejection',
    paths: [
      'scripts/smoke/phase-2-admin-release-report.mjs',
      'scripts/smoke/phase-3-production-guardrails-report.mjs',
      'scripts/smoke/phase-3-runtime-safety-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
    ],
    markers: ['sensitive', 'masked', 'token'],
  },
  {
    id: 'docs_openapi',
    label: 'Docs and OpenAPI evidence',
    paths: [
      'apps/docs/static/openapi/pine-connect-api.json',
      'apps/docs/sidebars.ts',
      'apps/docs/docs/validation/overview.md',
      'docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md',
    ],
    markers: ['openapi', 'validation', 'phase'],
  },
];
```

If one of these exact paths does not exist during implementation, replace it with the actual committed path that contains the same control. Do not add a marker that merely names the feature without verifying implementation evidence.

- [ ] **Step 5: Add artifact reading and CLI runner**

Implement:

```js
export async function runPhase3SecurityReleaseReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase3SecurityReleaseOutputPath,
  commandChecks = defaultPhase3SecurityCommandChecks,
  sourceManifest = defaultPhase3SecuritySourceManifest,
  now = () => new Date(),
} = {}) {
  const evidenceGroups = await buildEvidenceGroupsFromSourceManifest({
    fileSystem,
    sourceRoot,
    sourceManifest,
  });
  const report = buildPhase3SecurityReleaseReport({
    now,
    evidenceGroups,
    commandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 3 security release evidence written to ${outputPath}`);
  return report;
}
```

`buildEvidenceGroupsFromSourceManifest` must:

- read each configured path relative to `sourceRoot`
- combine contents per group
- mark a group `pass` only when every marker appears in the combined content, case-insensitive
- mark a group `blocked` when a file is missing or a marker is absent
- include sanitized evidence such as `5 source artifact(s) checked; markers present: kms, key, vault, production`
- never include file contents

Add CLI execution:

```js
const isCli =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  runPhase3SecurityReleaseReport()
    .then((report) => {
      if (report.status !== 'pass') {
        console.error('Phase 3 security release status is blocked. Check sanitized evidence artifact.');
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase3SecurityReleaseError(error));
      process.exitCode = 1;
    });
}
```

- [ ] **Step 6: Run focused tests**

Run:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
```

Expected:

```text
# pass
```

If a source-marker test blocks because an exact file path changed, update only the manifest path or marker to the current committed implementation source. Do not weaken the group by removing it.

- [ ] **Step 7: Commit the report builder**

Run:

```bash
git add scripts/smoke/phase-3-security-release-report.mjs scripts/smoke/phase-3-security-release-report.test.mjs
git commit -m "feat: add phase 3 security release gate report"
```

## Task 3: Add Package Script And Generate Evidence Artifact

**Files:**

- Modify: `package.json`
- Create: `docs/templates/phase-3-security-release-evidence.md`

- [ ] **Step 1: Add the package script**

In `package.json`, add:

```json
"smoke:phase3:security-release": "node scripts/smoke/phase-3-security-release-report.mjs"
```

Place it next to the existing Phase 3 smoke scripts:

```json
"smoke:phase3:guardrails": "node scripts/smoke/phase-3-production-guardrails-report.mjs",
"smoke:phase3:audit-alerting": "node scripts/smoke/phase-3-audit-alerting-report.mjs",
"smoke:phase3:runtime-safety": "node scripts/smoke/phase-3-runtime-safety-report.mjs",
"smoke:phase3:high-risk-confirmation": "node scripts/smoke/phase-3-high-risk-confirmation-report.mjs",
"smoke:phase3:security-release": "node scripts/smoke/phase-3-security-release-report.mjs"
```

- [ ] **Step 2: Re-run focused tests**

Run:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
```

Expected:

```text
# pass
```

- [ ] **Step 3: Generate the evidence artifact**

Run:

```bash
pnpm smoke:phase3:security-release
```

Expected:

```text
Phase 3 security release evidence written to docs/templates/phase-3-security-release-evidence.md
```

If the command exits blocked, inspect only the sanitized artifact and missing group names. Fix the missing evidence by pointing the manifest to existing committed evidence or by documenting a real residual gap. Do not add fake pass text.

- [ ] **Step 4: Inspect the artifact for unsafe content**

Run:

```bash
rg -n "Bearer|refresh_token|access_token|client_secret|provider_token|api_key|password=|postgres://|postgresql://|redis://|\\?(token|code|state|session|client_secret)=" docs/templates/phase-3-security-release-evidence.md
```

Expected:

```text
no matches
```

- [ ] **Step 5: Commit script and artifact**

Run:

```bash
git add package.json docs/templates/phase-3-security-release-evidence.md
git commit -m "chore: add phase 3 security release smoke command"
```

## Task 4: Add Docusaurus Validation Page

**Files:**

- Create: `apps/docs/docs/validation/phase-3-security-release-gate.md`
- Modify: `apps/docs/sidebars.ts`
- Modify: `apps/docs/docs/validation/overview.md`

- [ ] **Step 1: Add the validation page**

Create `apps/docs/docs/validation/phase-3-security-release-gate.md`:

````md
---
title: Phase 3 Security Release Gate
description: Run the local Phase 3 security release gate and review sanitized production-security evidence.
---

# Phase 3 Security Release Gate

`pnpm smoke:phase3:security-release` is the local release gate for Phase 3 production security and compliance controls.

The command verifies source-derived evidence for KMS-shaped token encryption, token lifecycle hardening, production no-auth guardrails, runtime rate limits and kill switches, immutable audit receipts, alerting, high-risk tool confirmation, masking, docs, and OpenAPI coverage.

## Run The Gate

```bash
pnpm smoke:phase3:security-release
```

The command writes:

```text
docs/templates/phase-3-security-release-evidence.md
```

## Result States

| State | Meaning |
| --- | --- |
| `pass` | All required local Phase 3 evidence groups passed and the artifact was written. |
| `blocked` | One or more required evidence groups are missing or failing. Review the sanitized group names in the artifact. |
| `unsafe` | The sanitizer found sensitive content and refused to render or write unsafe evidence. |

## Automated Local Evidence

The release gate is local and deterministic. It does not require Docker, Postgres, Redis, Keycloak, a browser, live Swiggy credentials, or a running API server.

It checks committed source, tests, docs, generated OpenAPI output, and existing Phase 3 smoke-report boundaries.

## Operator-Owned Evidence

Live Swiggy/provider validation, managed cloud KMS configuration, object-lock storage, SIEM/PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.

The local release gate proves Pine Connect's code and docs are ready for those deployment-specific controls.

## Sensitive Evidence Boundary

Never paste provider access tokens, refresh tokens, auth codes, callback state, ID tokens, bearer tokens, cookies, sessions, API keys, client secrets, passwords, KMS plaintext, KMS key material, ciphertext payloads, database URLs, Redis URLs, provider payloads, raw prompts, or raw tool-call arguments into the release-gate artifact.

The release-gate command fails closed when it detects sensitive-looking keys or values.
````

- [ ] **Step 2: Add the sidebar entry**

In `apps/docs/sidebars.ts`, place `validation/phase-3-security-release-gate` immediately after `validation/phase-2-admin-release-gate` in the Validation section.

- [ ] **Step 3: Update the validation overview**

In `apps/docs/docs/validation/overview.md`, add a Phase 3 row or section with:

```md
## Phase Release Gates

- [Phase 1 release gate](./phase-1-release-gate.md)
- [Phase 2 admin release gate](./phase-2-admin-release-gate.md)
- [Phase 3 security release gate](./phase-3-security-release-gate.md)
```

If the file already has a release-gate section, update that section instead of duplicating it.

- [ ] **Step 4: Run docs build**

Run:

```bash
pnpm --filter @pine-connect/docs build
```

Expected:

```text
success
```

- [ ] **Step 5: Re-run the focused release-gate test**

Run:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
```

Expected:

```text
# pass
```

- [ ] **Step 6: Commit docs**

Run:

```bash
git add apps/docs/docs/validation/phase-3-security-release-gate.md apps/docs/sidebars.ts apps/docs/docs/validation/overview.md
git commit -m "docs: add phase 3 security release gate"
```

## Task 5: Reconcile Product Docs And Tracker

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- Modify: `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`
- Modify: `docs/superpowers/plans/2026-05-13-slice-34-phase-3-security-release-gate.md`

- [ ] **Step 1: Update the phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, add a Slice 34 completion line after the Slice 33 entry:

```md
- [x] Complete Slice 34 Phase 3 Security Release Gate. Slice 34 added `pnpm smoke:phase3:security-release`, sanitized local release evidence at `docs/templates/phase-3-security-release-evidence.md`, Docusaurus validation guidance, docs/OpenAPI evidence checks, and explicit local-versus-operator-owned evidence boundaries. Residual risk: live Swiggy/provider evidence and managed production infrastructure evidence remain deployment/operator-owned.
```

- [ ] **Step 2: Update the Phase 3 product doc**

In `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`, under Slice 34, add:

````md
Implemented local release gate:

```bash
pnpm smoke:phase3:security-release
```

The command writes sanitized evidence to `docs/templates/phase-3-security-release-evidence.md` and fails closed when required evidence is missing, blocked, or unsafe.

Local release evidence is Codex-owned. Live provider validation, managed cloud KMS configuration, object-lock storage, SIEM/PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.
````

Escape the inner fenced command correctly when editing the Markdown file.

- [ ] **Step 3: Update the Phase 3 roadmap**

In `docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md`, under Slice 34, record:

```md
Implementation evidence:

- `pnpm smoke:phase3:security-release`
- `docs/templates/phase-3-security-release-evidence.md`
- `apps/docs/docs/validation/phase-3-security-release-gate.md`

Completion boundary: local source/docs/OpenAPI evidence is automated; live provider and managed infrastructure evidence remains operator-owned.
```

- [ ] **Step 4: Add implementation evidence to this plan**

Append an `## Implementation Evidence` section to this plan:

```md
## Implementation Evidence

- Red test:
- Focused tests:
- Smoke command:
- Docs build:
- Full verification:
- Sensitive evidence scan:
- Residual risks:
```

During execution, replace each bullet with the actual command and result. Do not claim a command passed unless it was run and passed.

- [ ] **Step 5: Run docs and smoke checks**

Run:

```bash
pnpm smoke:phase3:security-release
pnpm --filter @pine-connect/docs build
```

Expected:

```text
both commands pass
```

- [ ] **Step 6: Commit docs reconciliation**

Run:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md docs/superpowers/plans/2026-05-13-slice-34-phase-3-security-release-gate.md
git commit -m "docs: reconcile phase 3 release gate status"
```

## Task 6: Full Verification And Quality Review

**Files:**

- Verify all files touched by Tasks 1-5.

- [ ] **Step 1: Run focused verification**

Run:

```bash
node --test scripts/smoke/phase-3-security-release-report.test.mjs
pnpm smoke:phase3:security-release
pnpm --filter @pine-connect/docs build
```

Expected:

```text
all commands pass
```

- [ ] **Step 2: Run workspace verification**

Run:

```bash
pnpm test
pnpm typecheck
pnpm lint
git diff --check
```

Expected:

```text
all commands pass
```

If a workspace command fails for a pre-existing unrelated issue, capture the exact failing command, file, and reason in this plan's `Implementation Evidence` section before asking how to proceed.

- [ ] **Step 3: Run sensitive-evidence scan**

Run:

```bash
rg -n "Bearer|refresh_token|access_token|client_secret|provider_token|api_key|password=|postgres://|postgresql://|redis://|\\?(token|code|state|session|client_secret)=" docs/templates/phase-3-security-release-evidence.md apps/docs/docs/validation/phase-3-security-release-gate.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md
```

Expected:

```text
no matches
```

- [ ] **Step 4: Review architecture boundaries**

Verify:

- Release-gate code lives only under `scripts/smoke/`.
- Runtime gateway, vault, router, audit, and UI behavior are unchanged unless a failing test proves a documentation-only update is insufficient.
- No release-gate code imports app runtime modules that require live services.
- The report uses source-derived markers and existing smoke reports instead of duplicating runtime business logic.

- [ ] **Step 5: Review audit and observability eligibility**

Verify:

- The command has deterministic pass/blocked/unsafe states.
- Unsafe output never includes raw values.
- The artifact describes local evidence versus operator-owned evidence.
- The report proves audit/masking/immutability evidence exists without embedding raw audit payloads.

- [ ] **Step 6: Final commit if needed**

If verification required small fixes after earlier commits, run:

```bash
git add scripts/smoke/phase-3-security-release-report.mjs scripts/smoke/phase-3-security-release-report.test.mjs package.json docs/templates/phase-3-security-release-evidence.md apps/docs/docs/validation/phase-3-security-release-gate.md apps/docs/sidebars.ts apps/docs/docs/validation/overview.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md docs/superpowers/plans/2026-05-11-phase-3-implementation-roadmap.md docs/superpowers/plans/2026-05-13-slice-34-phase-3-security-release-gate.md
git commit -m "chore: finalize phase 3 security release gate"
```

## Self-Review

Spec coverage:

- KMS vault evidence: Task 2 source manifest, Task 3 artifact, Task 5 docs.
- Token lifecycle evidence: Task 2 source manifest, Task 3 artifact, Task 5 docs.
- Production guardrails evidence: Task 2 source manifest, existing smoke command aggregation, Task 3 artifact.
- Runtime safety evidence: Task 2 source manifest, existing smoke command aggregation, Task 3 artifact.
- Immutable audit evidence: Task 2 source manifest, existing smoke command aggregation, Task 3 artifact.
- Alerting evidence: Task 2 source manifest, existing smoke command aggregation, Task 3 artifact.
- High-risk confirmation evidence: Task 2 source manifest, existing smoke command aggregation, Task 3 artifact.
- Masking evidence: Task 1 sanitizer tests, Task 2 sanitizer, Task 6 sensitive scan.
- Docs/OpenAPI evidence: Task 2 source manifest, Task 4 Docusaurus page/sidebar, Task 6 docs build.

Plan quality scan:

- No unresolved filler phrases or unspecified validation steps are intentionally left in this plan.
- Every command has an expected result.
- Every changed file has a task owner and verification step.

Type and interface consistency:

- Test imports match report exports from Task 2.
- Required evidence group IDs match the Slice 34 design doc.
- Package script name matches the command required by the spec.

## Implementation Evidence

- Red test: `node --test scripts/smoke/phase-3-security-release-report.test.mjs` failed before implementation with `ERR_MODULE_NOT_FOUND` for `scripts/smoke/phase-3-security-release-report.mjs`.
- Focused tests: `node --test scripts/smoke/phase-3-security-release-report.test.mjs` passed with 8/8 tests.
- Smoke command: `pnpm smoke:phase3:security-release` passed and wrote `docs/templates/phase-3-security-release-evidence.md`.
- Docs build: `pnpm --filter @pine-connect/docs build` passed and regenerated high-risk confirmation OpenAPI docs.
- Sensitive evidence scan: `rg -n "Bearer|refresh_token|access_token|client_secret|provider_token|api_key|password=|postgres://|postgresql://|redis://|\\?(token|code|state|session|client_secret)=" docs/templates/phase-3-security-release-evidence.md` returned no matches.
- Full verification: pending final Task 6 workspace verification.
- Residual risks: live Swiggy/provider evidence, managed cloud KMS configuration, object-lock storage, SIEM/PagerDuty routing, and production credential provisioning remain deployment/operator-owned.

## Execution Options

Plan complete and saved to `docs/superpowers/plans/2026-05-13-slice-34-phase-3-security-release-gate.md`.

1. **Inline Execution (current user preference)** - Execute these tasks in this session using `superpowers:executing-plans`, with checkpoints after focused tests and docs verification.
2. **Pause For Review** - Review the spec and plan first, then proceed after explicit approval.
