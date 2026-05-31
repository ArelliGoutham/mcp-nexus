import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  assertNoSensitivePhase15LocalComposeObservabilityEvidence,
  buildPhase15LocalComposeObservabilityReport,
  defaultPhase15LocalComposeObservabilityGeneratedAt,
  defaultPhase15LocalComposeObservabilityOutputPath,
  phase15LocalComposeObservabilitySourceIds,
  runPhase15LocalComposeObservabilityReport,
} from './phase-15-local-compose-observability-report.mjs';

const requiredSourceIds = [
  'compose_runtime_services',
  'compose_observability_services',
  'observability_collector_configs',
  'grafana_provisioning',
  'local_runtime_docs',
  'phase15_product_tracking',
];

test('exports the required Phase 15 local compose observability report contract', () => {
  assert.deepEqual(phase15LocalComposeObservabilitySourceIds, requiredSourceIds);
  assert.equal(
    defaultPhase15LocalComposeObservabilityOutputPath,
    'docs/templates/phase-15-local-compose-observability-evidence.md',
  );
  assert.equal(
    defaultPhase15LocalComposeObservabilityGeneratedAt,
    '2026-05-31T00:00:00.000Z',
  );
});

test('package.json exposes the Phase 15 local compose observability smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase15:local-compose-observability'],
    'node scripts/smoke/phase-15-local-compose-observability-report.mjs',
  );
});

test('rejects sensitive Phase 15 local compose observability evidence values', () => {
  const sensitiveEvidenceCases = [
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'Cookie: session=super-secret-session-value',
    'client_secret=super-secret-value',
    'https://app.example.com/oauth/callback?code=abc123456789&state=abc123456789',
    'postgres://pine_user:pine_password@db.example.com:5432/pine_connect',
    'redis://:pine_password@redis.example.com:6379',
    'raw logs: user email and token material',
    'raw traces: span payloads with headers',
    'raw metrics: unaggregated labels with ids',
    'raw provider payload: original upstream response body',
    'raw provider response: {"headers":{"authorization":"redacted"}}',
    'raw prompt: user entered prompt text',
    'raw MCP tool arguments: {"customerId":"123"}',
    'raw tool arguments: {"customerId":"123"}',
    'raw request body: {"customerId":"123"}',
    'raw request bodies: [{"customerId":"123"}]',
    'raw response body: {"customerId":"123"}',
    'raw response bodies: [{"customerId":"123"}]',
    'traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    assert.throws(
      () => assertNoSensitivePhase15LocalComposeObservabilityEvidence(unsafeValue),
      /sensitive Phase 15 local compose observability evidence/u,
    );
  }
});

test('rejects sensitive Phase 15 local compose observability evidence keys', () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'callbackQuery',
    'clientSecret',
    'databaseUrl',
    'privateKey',
    'rawLogs',
    'rawMetrics',
    'rawProviderPayload',
    'rawProviderResponse',
    'rawPrompt',
    'rawRequestBody',
    'rawRequestBodies',
    'rawResponseBody',
    'rawResponseBodies',
    'rawSpans',
    'rawToolArguments',
    'rawTraces',
    'redisUrl',
    'session',
    'traceparent',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    assert.throws(
      () =>
        assertNoSensitivePhase15LocalComposeObservabilityEvidence({
          evidence: 'sanitized summary only',
          [unsafeKey]: 'redacted',
        }),
      /sensitive Phase 15 local compose observability evidence/u,
    );
  }
});

test('builds a deterministic Phase 15 local compose observability report', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.generatedAt, defaultPhase15LocalComposeObservabilityGeneratedAt);
  assert.equal(report.sourceChecks.length, 6);
  assert.equal(report.sourceStatus, 'pass');
  assert.match(report.markdown, /# Phase 15 Local Compose Observability Evidence/u);
  assert.match(report.markdown, /Phase 15 local compose observability source status: pass/u);
  assert.match(report.markdown, /\| id \| status \| evidence \|/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} \\| pass \\|`, 'u'));
  }
});

test('writes the deterministic Phase 15 local compose observability evidence template', async () => {
  const tempDir = await fs.mkdtemp(new URL('../tmp-phase-15-', import.meta.url));

  try {
    const report = await runPhase15LocalComposeObservabilityReport({
      now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
      rootDir: tempDir,
      sourceRootDir: new URL('../..', import.meta.url).pathname,
    });
    const evidence = await fs.readFile(
      path.join(tempDir, defaultPhase15LocalComposeObservabilityOutputPath),
      'utf8',
    );

    assert.equal(report.sourceStatus, 'pass');
    assert.equal(evidence, report.markdown);
    assert.match(evidence, /Phase 15 local compose observability source status: pass/u);
  } finally {
    await fs.rm(tempDir, { force: true, recursive: true });
  }
});
