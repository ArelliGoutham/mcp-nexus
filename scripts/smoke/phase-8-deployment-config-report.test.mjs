import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase8DeploymentConfigReport,
  defaultPhase8DeploymentConfigGeneratedAt,
  defaultPhase8DeploymentConfigOutputPath,
  phase8DeploymentConfigProductionEvidenceGroupIds,
  phase8DeploymentConfigSourceEvidenceIds,
  runPhase8DeploymentConfigReport,
} from './phase-8-deployment-config-report.mjs';

const requiredSourceIds = [
  'production_url_validation_markers',
  'production_rejection_tests',
  'env_example_production_placeholder_checklist',
  'phase8_product_readiness_doc',
  'phase8_roadmap_doc',
];

const requiredProductionEvidenceGroupIds = [
  'production_public_urls',
  'production_identity_provider',
  'production_secrets_manager',
  'production_database_redis',
  'production_kms_audit_alerts',
  'production_observability',
  'production_rollout_rollback',
];

test('exports the required Phase 8 deployment config report contract', () => {
  assert.deepEqual(phase8DeploymentConfigSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(
    phase8DeploymentConfigProductionEvidenceGroupIds,
    requiredProductionEvidenceGroupIds,
  );
  assert.equal(
    defaultPhase8DeploymentConfigOutputPath,
    'docs/templates/phase-8-deployment-config-evidence.md',
  );
  assert.equal(defaultPhase8DeploymentConfigGeneratedAt, '2026-05-19T00:00:00.000Z');
});

test('package.json exposes the Phase 8 deployment config smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:deployment-config'],
    'node scripts/smoke/phase-8-deployment-config-report.mjs',
  );
});

test('builds a source-pass deployment config report with blocked production evidence by default', async () => {
  const report = await buildPhase8DeploymentConfigReport({
    now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.productionEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 deployment config source status: pass/u);
  assert.match(report.markdown, /Production rollout evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredProductionEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps required production evidence groups blocked or pending by default', async () => {
  const report = await buildPhase8DeploymentConfigReport({
    now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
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

test('rejects sensitive production evidence', async () => {
  const sensitiveEvidenceCases = [
    'https://app.example.com/oauth/callback?code=abc123456789&state=abc123456789',
    'https://api.example.com/callback%3Fcode%3Dabcdefghijklmnop',
    'https%3A%2F%2Flocalhost%3A4000%2Fmcp',
    'http://api.example.com/mcp',
    'https://api.example.com/mcp#callback',
    'https://api.example.com/callback#code=abc123456789',
    'http://localhost:11206/oauth/callback',
    'https://127.0.0.1:4000/mcp',
    'https://host.docker.internal:4000/mcp',
    'https://user:pass@localhost:3000/mcp',
    'https://user:pass@127.0.0.1:3000/mcp',
    'https://user:pass@api.example.com/mcp',
    'https://localhost.localdomain/mcp',
    'https://10.0.0.5/mcp',
    'https://172.16.0.5/mcp',
    'https://192.168.1.5/mcp',
    'https://100.64.0.5/mcp',
    'https://[fd00::1]/mcp',
    'https://[::ffff:127.0.0.1]/mcp',
    'https://[::ffff:10.0.0.5]/mcp',
    'https://[::ffff:0:10.0.0.5]/mcp',
    'https://[::c0a8:101]/mcp',
    'https://[::2]/mcp',
    'https://[64:ff9b::10.0.0.5]/mcp',
    'https://api.example.test/mcp',
    'https://api..example.com/mcp',
    'https://.api.example.com/mcp',
    'https://api.example.test../mcp',
    'https://api.example.local../mcp',
    'https://api.example.invalid/mcp',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'Authorization: Basic dXNlcm5hbWU6cGFzc3dvcmQ=',
    'client_secret=super-secret-value',
    'access%5Ftoken%3Drawtokensecret',
    'access%5Ftoken',
    'auth%5Fcode',
    'client%5Fsecret',
    'clientSecret: super-secret-value',
    'authCode: abcdefghijklmnop',
    'authorization_code=abcdefghijklmnop',
    'code: abcdefghijklmnop',
    'api_key: super-secret-value',
    'apiKey=super-secret-value',
    'accessToken: super-secret-value',
    'refreshToken=super-secret-value',
    'databaseUrl=postgres-redacted',
    'redisUrl: redis-redacted',
    'secret: super-secret-value',
    'secretKey=super-secret-value',
    'privateKey: super-secret-value',
    'session=super-secret-session-value',
    'password=super-secret-password-value',
    '-----BEGIN PRIVATE KEY-----',
    'postgres://pine_user:pine_password@db.example.com:5432/pine_connect',
    'redis://:pine_password@redis.example.com:6379',
    '4111 1111 1111 1111',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8DeploymentConfigReport({
          now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'production_public_urls',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 deployment evidence/u,
    );
  }
});

test('rejects sensitive camelCase production evidence keys', async () => {
  const sensitiveKeyCases = [
    'clientSecret',
    'access%5Ftoken',
    'auth%5Fcode',
    'client%5Fsecret',
    'authCode',
    'authorizationCode',
    'apiKey',
    'accessToken',
    'refreshToken',
    'databaseUrl',
    'redisUrl',
    'secret',
    'secretKey',
    'privateKey',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    await assert.rejects(
      () =>
        buildPhase8DeploymentConfigReport({
          now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
          productionEvidenceJson: JSON.stringify([
            {
              id: 'production_public_urls',
              status: 'pass',
              evidence: 'sanitized summary only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 deployment evidence/u,
    );
  }
});

test('rejects malformed or non-array production evidence JSON', async () => {
  const invalidEvidenceCases = [
    '{',
    JSON.stringify({
      evidence: 'client_secret=super-secret-value',
      id: 'production_public_urls',
      status: 'pass',
    }),
  ];

  for (const invalidEvidence of invalidEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8DeploymentConfigReport({
          now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
          productionEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /production evidence JSON/u,
    );
  }
});

test('writes the deterministic Phase 8 deployment config evidence template', async () => {
  const tempDir = await fs.mkdtemp(new URL('../tmp-phase-8-', import.meta.url));
  const outputPath = 'phase-8-evidence.md';

  try {
    const report = await runPhase8DeploymentConfigReport({
      now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
      outputPath,
      rootDir: tempDir,
      sourceRootDir: new URL('../..', import.meta.url).pathname,
    });
    const evidence = await fs.readFile(path.join(tempDir, outputPath), 'utf8');

    assert.equal(report.sourceStatus, 'pass');
    assert.equal(report.productionEvidenceStatus, 'blocked');
    assert.match(evidence, /Phase 8 deployment config source status: pass/u);
    assert.match(evidence, /Production rollout evidence status: blocked/u);
    assert.match(evidence, /No production secrets or credential-like values may be committed/u);
  } finally {
    await fs.rm(tempDir, { force: true, recursive: true });
  }
});
