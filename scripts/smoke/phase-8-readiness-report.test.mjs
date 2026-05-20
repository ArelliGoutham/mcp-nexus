import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8ReadinessReport,
  defaultPhase8ReadinessGeneratedAt,
  defaultPhase8ReadinessOutputPath,
  phase8ReadinessOperatorEvidenceGroupIds,
  phase8ReadinessSourceEvidenceIds,
  runPhase8ReadinessReport,
} from './phase-8-readiness-report.mjs';

const requiredSourceIds = [
  'ready_route_contract',
  'readiness_adapter_boundaries',
  'ready_api_tests',
  'deployment_readiness_docs',
];

const requiredOperatorEvidenceGroupIds = [
  'container_startup_checklist',
  'database_migration_readiness',
  'redis_runtime_readiness',
  'keycloak_discovery_readiness',
  'kms_token_encryption_readiness',
  'audit_alert_sink_readiness',
  'deployment_promotion_readiness',
];

test('exports the required Phase 8 readiness report contract', () => {
  assert.deepEqual(phase8ReadinessSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(phase8ReadinessOperatorEvidenceGroupIds, requiredOperatorEvidenceGroupIds);
  assert.equal(defaultPhase8ReadinessOutputPath, 'docs/templates/phase-8-readiness-evidence.md');
  assert.equal(defaultPhase8ReadinessGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 readiness smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:readiness'],
    'node scripts/smoke/phase-8-readiness-report.mjs',
  );
});

test('builds a source-pass readiness report with blocked operator evidence by default', async () => {
  const report = await buildPhase8ReadinessReport({
    now: () => new Date(defaultPhase8ReadinessGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.operatorEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 readiness source status: pass/u);
  assert.match(report.markdown, /Operator readiness evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredOperatorEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps operator evidence blocked or pending by default', async () => {
  const report = await buildPhase8ReadinessReport({
    now: () => new Date(defaultPhase8ReadinessGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const groupById = new Map(report.operatorEvidenceGroups.map((group) => [group.id, group]));

  assert.deepEqual(
    requiredOperatorEvidenceGroupIds.filter((id) => !groupById.has(id)),
    [],
  );

  for (const id of requiredOperatorEvidenceGroupIds) {
    const group = groupById.get(id);
    assert.ok(group);
    assert.match(group.status, /^(?:blocked|pending)$/u);
  }
});

test('rejects sensitive or unsafe readiness evidence', async () => {
  const sensitiveEvidenceCases = [
    'https://api.mcp-nexus.example.com/oauth/callback?code=abc123456789&state=abc123456789',
    'http://localhost:4000/ready',
    'https://127.0.0.1:4000/ready',
    'https://host.docker.internal:4000/ready',
    'https://10.0.0.5/ready',
    'https://api.example.test/ready',
    'https://user:pass@api.mcp-nexus.example.com/ready',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'client_secret=super-secret-value',
    'databaseUrl=postgres-redacted',
    'redis://:pine_password@redis.example.com:6379',
    'raw provider payload contains order data',
    'raw tool arguments: {"token":"abc"}',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8ReadinessReport({
          now: () => new Date(defaultPhase8ReadinessGeneratedAt),
          operatorEvidenceJson: JSON.stringify([
            {
              id: 'container_startup_checklist',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 readiness evidence/u,
    );
  }
});

test('rejects sensitive readiness evidence keys', async () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'clientSecret',
    'databaseUrl',
    'privateKey',
    'rawProviderPayload',
    'rawToolArguments',
    'redisUrl',
    'session',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    await assert.rejects(
      () =>
        buildPhase8ReadinessReport({
          now: () => new Date(defaultPhase8ReadinessGeneratedAt),
          operatorEvidenceJson: JSON.stringify([
            {
              id: 'redis_runtime_readiness',
              status: 'pass',
              evidence: 'sanitized managed Redis readiness summary only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 readiness evidence/u,
    );
  }
});

test('rejects malformed or non-array operator evidence JSON', async () => {
  for (const invalidEvidence of ['{', JSON.stringify({ id: 'container_startup_checklist' })]) {
    await assert.rejects(
      () =>
        buildPhase8ReadinessReport({
          now: () => new Date(defaultPhase8ReadinessGeneratedAt),
          operatorEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /operator readiness evidence JSON/u,
    );
  }
});

test('writes the readiness evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase8-readiness-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase8ReadinessReport({
      now: () => new Date(defaultPhase8ReadinessGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(`${tempRoot}/${defaultPhase8ReadinessOutputPath}`, 'utf8');

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 8 Readiness Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
