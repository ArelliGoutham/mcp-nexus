import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase9SdkDocsEvidence,
  buildPhase9SdkDocsReport,
  defaultPhase9SdkDocsGeneratedAt,
  defaultPhase9SdkDocsOutputPath,
  phase9SdkDocsChecklistIds,
  phase9SdkDocsExampleIds,
  phase9SdkDocsManualEvidenceGroupIds,
  runPhase9SdkDocsReport,
} from './phase-9-sdk-docs-report.mjs';

const expectedChecklistIds = [
  'installation_boundary',
  'initialization',
  'connector_listing',
  'permission_checks',
  'tool_calls',
  'reconnect_handling',
  'high_risk_confirmation',
  'rate_limit_handling',
  'api_reference_handoff',
  'safe_evidence',
];

const expectedExampleIds = [
  'mock_connector_listing',
  'mock_permission_check',
  'mock_tool_call',
  'mock_error_handling',
];

const expectedManualEvidenceGroupIds = [
  'npm_package_publication',
  'production_sdk_consumer_validation',
];

test('exports the required Phase 9 SDK docs vocabulary', () => {
  assert.deepEqual(phase9SdkDocsChecklistIds, expectedChecklistIds);
  assert.deepEqual(phase9SdkDocsExampleIds, expectedExampleIds);
  assert.deepEqual(phase9SdkDocsManualEvidenceGroupIds, expectedManualEvidenceGroupIds);
  assert.equal(defaultPhase9SdkDocsOutputPath, 'docs/templates/phase-9-sdk-docs-evidence.md');
  assert.equal(defaultPhase9SdkDocsGeneratedAt, '2026-05-21T00:00:00.000Z');
});

test('package.json exposes the Phase 9 SDK docs smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile('package.json', 'utf8'));

  assert.equal(
    packageJson.scripts['smoke:phase9:sdk-docs'],
    'node scripts/smoke/phase-9-sdk-docs-report.mjs',
  );
});

test('builds a source-pass report with publishing blocked by default', async () => {
  const report = await buildPhase9SdkDocsReport({
    generatedAt: defaultPhase9SdkDocsGeneratedAt,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.checklist.length, expectedChecklistIds.length);
  assert.equal(report.examples.length, expectedExampleIds.length);
  assert.equal(report.manualEvidenceGroups.length, expectedManualEvidenceGroupIds.length);
  assert.match(report.markdown, /Phase 9 SDK docs source status: pass/u);
  assert.match(report.markdown, /SDK publication and production-consumer evidence status: blocked/u);
});

test('keeps SDK publication blocked by default', async () => {
  const report = await buildPhase9SdkDocsReport({
    generatedAt: defaultPhase9SdkDocsGeneratedAt,
  });

  assert.ok(report.manualEvidenceGroups.every((group) => group.status === 'blocked'));
  assert.match(report.markdown, /npm_package_publication/u);
  assert.match(report.markdown, /production_sdk_consumer_validation/u);
});

test('source checks include docs, examples, SDK source, and API route alignment', async () => {
  const report = await buildPhase9SdkDocsReport({
    generatedAt: defaultPhase9SdkDocsGeneratedAt,
  });

  const sourceCheckIds = report.sourceChecks.map((check) => check.id);
  assert.ok(sourceCheckIds.includes('phase9_sdk_docs_page'));
  assert.ok(sourceCheckIds.includes('phase9_sdk_docs_navigation'));
  assert.ok(sourceCheckIds.includes('phase9_sdk_examples'));
  assert.ok(sourceCheckIds.includes('phase9_sdk_client_source'));
  assert.ok(sourceCheckIds.includes('phase9_sdk_api_route_alignment'));
  assert.ok(report.sourceChecks.every((check) => check.status === 'pass'));
});

test('rejects sensitive SDK docs evidence', () => {
  const unsafeValues = [
    'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    'https://app.example.com/oauth/callback?code=secret-code&state=abc',
    'client_secret=secret',
    'raw provider payload',
    'raw prompt',
    'raw tool arguments',
    'postgres://user:pass@localhost:5432/mcp_nexus',
    'redis://:pass@localhost:6379/0',
    '-----BEGIN PRIVATE KEY-----',
  ];

  for (const unsafeValue of unsafeValues) {
    assert.throws(
      () => assertNoSensitivePhase9SdkDocsEvidence({ evidence: unsafeValue }),
      /Found sensitive Phase 9 SDK docs evidence/u,
    );
  }
});

test('rejects sensitive SDK docs evidence keys', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase9SdkDocsEvidence({
        rawToolArguments: 'checkout tool arguments',
      }),
    /Found sensitive Phase 9 SDK docs evidence/u,
  );
  assert.throws(
    () =>
      assertNoSensitivePhase9SdkDocsEvidence({
        oauthCallbackQuery: 'code=abc&state=123',
      }),
    /Found sensitive Phase 9 SDK docs evidence/u,
  );
});

test('rejects malformed or non-array manual SDK evidence JSON', async () => {
  await assert.rejects(
    () => buildPhase9SdkDocsReport({ manualEvidenceJson: '{not-json' }),
    /Manual SDK docs evidence must be valid JSON/u,
  );
  await assert.rejects(
    () => buildPhase9SdkDocsReport({ manualEvidenceJson: '{"status":"pass"}' }),
    /Manual SDK docs evidence must be an array/u,
  );
});

test('writes the Phase 9 SDK docs evidence template', async () => {
  const outputPath = '/tmp/phase-9-sdk-docs-evidence-test.md';
  await fs.rm(outputPath, { force: true });

  const report = await runPhase9SdkDocsReport({
    generatedAt: defaultPhase9SdkDocsGeneratedAt,
    outputPath,
  });

  const written = await fs.readFile(outputPath, 'utf8');
  assert.equal(report.outputPath, outputPath);
  assert.match(written, /# Phase 9 SDK Docs Evidence/u);
  assert.match(written, /mock_connector_listing/u);
  assert.match(written, /high_risk_confirmation/u);
  assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
});

