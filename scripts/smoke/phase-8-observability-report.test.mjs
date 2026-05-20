import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8ObservabilityReport,
  defaultPhase8ObservabilityGeneratedAt,
  defaultPhase8ObservabilityOutputPath,
  phase8ObservabilityOperatorEvidenceGroupIds,
  phase8ObservabilitySourceEvidenceIds,
  runPhase8ObservabilityReport,
} from './phase-8-observability-report.mjs';

const requiredSourceIds = [
  'observability_matrix_docs',
  'correlation_id_guidance_docs',
  'incident_runbook_docs',
  'observability_smoke_script',
];

const requiredOperatorEvidenceGroupIds = [
  'logs_pipeline_routing',
  'metrics_pipeline_routing',
  'traces_pipeline_routing',
  'alert_delivery_routing',
  'dashboard_links',
  'oauth_discovery_incident_drill',
  'mcp_challenge_incident_drill',
  'token_exchange_incident_drill',
  'provider_routing_incident_drill',
  'emergency_disable_incident_drill',
  'rollback_incident_drill',
];

test('exports the required Phase 8 observability report contract', () => {
  assert.deepEqual(phase8ObservabilitySourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(phase8ObservabilityOperatorEvidenceGroupIds, requiredOperatorEvidenceGroupIds);
  assert.equal(
    defaultPhase8ObservabilityOutputPath,
    'docs/templates/phase-8-observability-evidence.md',
  );
  assert.equal(defaultPhase8ObservabilityGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 observability smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:observability'],
    'node scripts/smoke/phase-8-observability-report.mjs',
  );
});

test('builds a source-pass observability report with blocked operator evidence by default', async () => {
  const report = await buildPhase8ObservabilityReport({
    now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.operatorEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 observability source status: pass/u);
  assert.match(report.markdown, /Operator observability evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredOperatorEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps operator observability evidence blocked or pending by default', async () => {
  const report = await buildPhase8ObservabilityReport({
    now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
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

test('rejects sensitive or unsafe observability evidence', async () => {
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
    'raw logs from the auth server',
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
        buildPhase8ObservabilityReport({
          now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
          operatorEvidenceJson: JSON.stringify([
            {
              id: 'logs_pipeline_routing',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 observability evidence/u,
    );
  }
});

test('rejects sensitive observability evidence keys', async () => {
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
        buildPhase8ObservabilityReport({
          now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
          operatorEvidenceJson: JSON.stringify([
            {
              id: 'metrics_pipeline_routing',
              status: 'pass',
              evidence: 'sanitized metric routing summary only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 observability evidence/u,
    );
  }
});

test('rejects malformed or non-array operator observability evidence JSON', async () => {
  for (const invalidEvidence of ['{', JSON.stringify({ id: 'logs_pipeline_routing' })]) {
    await assert.rejects(
      () =>
        buildPhase8ObservabilityReport({
          now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
          operatorEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /operator observability evidence JSON/u,
    );
  }
});

test('writes the observability evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase8-observability-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase8ObservabilityReport({
      now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(
      `${tempRoot}/${defaultPhase8ObservabilityOutputPath}`,
      'utf8',
    );

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 8 Observability Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
