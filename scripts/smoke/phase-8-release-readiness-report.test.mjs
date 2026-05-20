import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8ReleaseReadinessReport,
  defaultPhase8ReleaseReadinessGeneratedAt,
  defaultPhase8ReleaseReadinessOutputPath,
  phase8ReleaseReadinessProductionEvidenceGroupIds,
  phase8ReleaseReadinessSourceEvidenceIds,
  runPhase8ReleaseReadinessReport,
} from './phase-8-release-readiness-report.mjs';

const requiredSourceIds = [
  'phase8_deployment_config_complete',
  'phase8_metadata_complete',
  'phase8_readiness_complete',
  'phase8_observability_complete',
  'phase8_promotion_gates_complete',
  'phase8_private_remote_client_complete',
  'phase8_tracker_closure',
  'release_readiness_smoke_script',
];

const requiredProductionEvidenceGroupIds = [
  'production_dns_tls',
  'production_secret_manager',
  'production_keycloak_realm',
  'production_managed_postgres',
  'production_managed_redis',
  'production_kms',
  'production_audit_and_alert_sinks',
  'production_observability_routing',
  'production_ci_promotion',
  'production_metadata_probe',
  'production_remote_client_probe',
  'production_phase7_visual_qa',
  'production_rollback_rehearsal',
  'production_release_approval',
];

test('exports the required Phase 8 release readiness report contract', () => {
  assert.deepEqual(phase8ReleaseReadinessSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(
    phase8ReleaseReadinessProductionEvidenceGroupIds,
    requiredProductionEvidenceGroupIds,
  );
  assert.equal(
    defaultPhase8ReleaseReadinessOutputPath,
    'docs/templates/phase-8-production-readiness-evidence.md',
  );
  assert.equal(defaultPhase8ReleaseReadinessGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 release readiness smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:release-readiness'],
    'node scripts/smoke/phase-8-release-readiness-report.mjs',
  );
});

test('builds a source-pass release readiness report with blocked production evidence by default', async () => {
  const report = await buildPhase8ReleaseReadinessReport({
    now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.productionEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 release readiness source status: pass/u);
  assert.match(report.markdown, /Production readiness evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredProductionEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps production readiness evidence blocked or pending by default', async () => {
  const report = await buildPhase8ReleaseReadinessReport({
    now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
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

test('rejects sensitive or unsafe production readiness evidence', async () => {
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
    'kms key id arn:aws:kms:ap-south-1:111122223333:key/12345678-1234-1234-1234-123456789abc',
    'raw logs from the production smoke job',
    'raw traces from the MCP request',
    'raw metrics with tenant labels',
    'raw provider payload contains order data',
    'raw prompt with user details',
    'raw tool arguments: {"token":"abc"}',
    'raw request body with private customer context',
    'raw response body from provider',
    'traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8ReleaseReadinessReport({
          now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'production_release_approval',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 release readiness evidence/u,
    );
  }
});

test('rejects sensitive production readiness evidence keys', async () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'clientSecret',
    'databaseUrl',
    'kmsKeyId',
    'privateKey',
    'rawLogs',
    'rawMetrics',
    'rawProviderPayload',
    'rawPrompt',
    'rawRequestBody',
    'rawResponseBody',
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
        buildPhase8ReleaseReadinessReport({
          now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'production_release_approval',
              status: 'pass',
              evidence: 'sanitized final approval summary only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 release readiness evidence/u,
    );
  }
});

test('rejects malformed or non-array production readiness evidence JSON', async () => {
  for (const invalidEvidence of ['{', JSON.stringify({ id: 'production_release_approval' })]) {
    await assert.rejects(
      () =>
        buildPhase8ReleaseReadinessReport({
          now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
          productionEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /production readiness evidence JSON/u,
    );
  }
});

test('writes the release readiness evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase8-release-readiness-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase8ReleaseReadinessReport({
      now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(
      `${tempRoot}/${defaultPhase8ReleaseReadinessOutputPath}`,
      'utf8',
    );

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 8 Production Readiness Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
