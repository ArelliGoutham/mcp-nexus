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
  'local_observability_retention',
  'phase15_product_tracking',
];

test('exports the required Phase 15 local compose observability report contract', () => {
  assert.deepEqual(phase15LocalComposeObservabilitySourceIds, requiredSourceIds);
  assert.equal(
    defaultPhase15LocalComposeObservabilityOutputPath,
    'docs/templates/phase-15-local-compose-observability-evidence.md',
  );
  assert.equal(defaultPhase15LocalComposeObservabilityGeneratedAt, '2026-05-31T00:00:00.000Z');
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
    'raw payload: original event body',
    'raw provider payload: original upstream response body',
    'raw provider response: {"headers":{"authorization":"redacted"}}',
    'raw prompt: user entered prompt text',
    'raw tool args: {"customerId":"123"}',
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
    'providerPayload',
    'providerResponse',
    'rawArgs',
    'rawLogs',
    'rawMetrics',
    'rawMcpResponse',
    'rawMcpToolArgs',
    'rawMcpToolArguments',
    'rawPayload',
    'rawPayloads',
    'rawProviderPayload',
    'rawProviderResponse',
    'rawPrompt',
    'rawPrompts',
    'rawRequest',
    'rawRequestBody',
    'rawRequestBodies',
    'rawRequests',
    'rawResponse',
    'rawResponseBody',
    'rawResponseBodies',
    'rawResponses',
    'rawSpans',
    'rawToolArgs',
    'rawToolArguments',
    'rawTraces',
    'redisUrl',
    'session',
    'toolArgs',
    'toolArguments',
    'traceparent',
    'upstreamPayload',
    'upstreamResponse',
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
  assert.equal(report.sourceChecks.length, 7);
  assert.equal(report.sourceStatus, 'pass');
  assert.match(report.markdown, /# Phase 15 Local Compose Observability Evidence/u);
  assert.match(report.markdown, /Phase 15 local compose observability source status: pass/u);
  assert.match(report.markdown, /\| id\s+\| status \| evidence\s+\|/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id}\\s+\\| pass\\s+\\|`, 'u'));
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

test('source report verifies containerized API and web runtime contracts', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const composeCheck = report.sourceChecks.find((check) => check.id === 'compose_runtime_services');

  assert.ok(composeCheck);
  assert.equal(composeCheck.status, 'pass');
});

test('package.json exposes local Docker inspection and reset commands', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(packageJson.scripts['docker:up'], 'docker compose up -d');
  assert.equal(
    packageJson.scripts['docker:infra:up'],
    'docker compose up -d postgres redis keycloak',
  );
  assert.equal(packageJson.scripts['docker:down'], 'docker compose down');
  assert.equal(packageJson.scripts['docker:logs'], 'docker compose logs -f --tail=200');
  assert.equal(packageJson.scripts['docker:ps'], 'docker compose ps');
  assert.equal(
    packageJson.scripts['docker:reset'],
    'docker compose down -v --remove-orphans && rm -rf .local/observability',
  );
});

test('source report verifies local observability services and collector configs', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const servicesCheck = report.sourceChecks.find(
    (check) => check.id === 'compose_observability_services',
  );
  const configCheck = report.sourceChecks.find(
    (check) => check.id === 'observability_collector_configs',
  );

  assert.ok(servicesCheck);
  assert.ok(configCheck);
  assert.equal(servicesCheck.status, 'pass');
  assert.equal(configCheck.status, 'pass');
});

test('source report verifies grafana datasources and dashboards', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const grafanaCheck = report.sourceChecks.find((check) => check.id === 'grafana_provisioning');

  assert.ok(grafanaCheck);
  assert.equal(grafanaCheck.status, 'pass');
});

test('source report verifies local runtime docs and Phase 15 product tracking', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const docsCheck = report.sourceChecks.find((check) => check.id === 'local_runtime_docs');
  const trackerCheck = report.sourceChecks.find((check) => check.id === 'phase15_product_tracking');

  assert.ok(docsCheck);
  assert.ok(trackerCheck);
  assert.equal(docsCheck.status, 'pass');
  assert.equal(trackerCheck.status, 'pass');
});

test('source report verifies local observability retention contracts', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const retentionCheck = report.sourceChecks.find(
    (check) => check.id === 'local_observability_retention',
  );

  assert.ok(retentionCheck);
  assert.equal(retentionCheck.status, 'pass');
});
