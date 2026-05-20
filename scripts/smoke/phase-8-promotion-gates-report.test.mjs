import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8PromotionGatesReport,
  defaultPhase8PromotionGatesGeneratedAt,
  defaultPhase8PromotionGatesOutputPath,
  phase8PromotionGatesProductionEvidenceGroupIds,
  phase8PromotionGatesSourceEvidenceIds,
  runPhase8PromotionGatesReport,
} from './phase-8-promotion-gates-report.mjs';

const requiredSourceIds = [
  'ci_command_matrix_docs',
  'promotion_evidence_template',
  'release_artifact_integrity_checks',
  'rollback_decision_checklist',
  'promotion_gate_smoke_script',
];

const requiredProductionEvidenceGroupIds = [
  'ci_typecheck_lint_tests',
  'ci_openapi_docs_build',
  'ci_phase8_smoke_suite',
  'ci_no_secrets_scan',
  'release_artifact_checksums',
  'migration_plan_review',
  'pre_promotion_readiness',
  'post_promotion_metadata_probe',
  'post_promotion_remote_client_probe',
  'rollback_rehearsal',
];

test('exports the required Phase 8 promotion gates report contract', () => {
  assert.deepEqual(phase8PromotionGatesSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(
    phase8PromotionGatesProductionEvidenceGroupIds,
    requiredProductionEvidenceGroupIds,
  );
  assert.equal(
    defaultPhase8PromotionGatesOutputPath,
    'docs/templates/phase-8-promotion-gates-evidence.md',
  );
  assert.equal(defaultPhase8PromotionGatesGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 promotion gates smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:promotion-gates'],
    'node scripts/smoke/phase-8-promotion-gates-report.mjs',
  );
});

test('builds a source-pass promotion gates report with blocked production evidence by default', async () => {
  const report = await buildPhase8PromotionGatesReport({
    now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.productionEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 promotion gates source status: pass/u);
  assert.match(report.markdown, /Production promotion evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredProductionEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps production promotion evidence blocked or pending by default', async () => {
  const report = await buildPhase8PromotionGatesReport({
    now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const groupById = new Map(report.productionEvidenceGroups.map((group) => [group.id, group]));

  assert.deepEqual(
    requiredProductionEvidenceGroupIds.filter((id) => !groupById.has(id)),
    [],
  );

  for (const id of requiredProductionEvidenceGroupIds) {
    const group = groupById.get(id);
    assert.ok(group);
    assert.match(group.status, /^(?:blocked|pending)$/u);
  }
});

test('rejects sensitive or unsafe production promotion evidence', async () => {
  const sensitiveEvidenceCases = [
    'https://api.mcp-nexus.example.com/oauth/callback?code=abc123456789&state=abc123456789',
    'http://localhost:4000/mcp',
    'https://127.0.0.1:4000/mcp',
    'https://host.docker.internal:4000/mcp',
    'https://10.0.0.5/mcp',
    'https://api.example.test/mcp',
    'https://user:pass@api.mcp-nexus.example.com/mcp',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'client_secret=super-secret-value',
    'databaseUrl=postgres-redacted',
    'redis://:pine_password@redis.example.com:6379',
    'raw logs from the promotion job',
    'raw traces from the MCP request',
    'raw metrics with tenant labels',
    'raw provider payload contains order data',
    'raw prompt with user details',
    'raw tool arguments: {"token":"abc"}',
    'traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8PromotionGatesReport({
          now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'ci_typecheck_lint_tests',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 promotion gates evidence/u,
    );
  }
});

test('rejects sensitive production promotion evidence keys', async () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'clientSecret',
    'databaseUrl',
    'privateKey',
    'rawLogs',
    'rawMetrics',
    'rawProviderPayload',
    'rawPrompt',
    'rawSpans',
    'rawToolArguments',
    'rawTraces',
    'redisUrl',
    'session',
    'traceparent',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    await assert.rejects(
      () =>
        buildPhase8PromotionGatesReport({
          now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'ci_no_secrets_scan',
              status: 'pass',
              evidence: 'sanitized no-secrets scan summary only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 promotion gates evidence/u,
    );
  }
});

test('rejects malformed or non-array production promotion evidence JSON', async () => {
  for (const invalidEvidence of ['{', JSON.stringify({ id: 'ci_typecheck_lint_tests' })]) {
    await assert.rejects(
      () =>
        buildPhase8PromotionGatesReport({
          now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
          productionEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /production promotion evidence JSON/u,
    );
  }
});

test('writes the promotion gates evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase8-promotion-gates-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase8PromotionGatesReport({
      now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(
      `${tempRoot}/${defaultPhase8PromotionGatesOutputPath}`,
      'utf8',
    );

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 8 Promotion Gates Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
