import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase9DistributionEvidence,
  buildPhase9DistributionContractReport,
  defaultPhase9DistributionContractGeneratedAt,
  defaultPhase9DistributionContractOutputPath,
  phase9DistributionManualEvidenceGroupIds,
  phase9DistributionProfileIds,
  phase9DistributionStatusIds,
  runPhase9DistributionContractReport,
} from './phase-9-distribution-contract-report.mjs';

const expectedProfileIds = [
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
];

const expectedStatusIds = [
  'not_started',
  'automated_ready',
  'manual_validation_blocked',
  'manual_validation_passed',
  'public_submission_blocked',
];

const expectedManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'live_claude_remote_connection',
  'production_dns_tls',
  'production_oauth_callback',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
  'customer_beta_acceptance',
];

test('exports the required Phase 9 distribution contract vocabulary', () => {
  assert.deepEqual(phase9DistributionProfileIds, expectedProfileIds);
  assert.deepEqual(phase9DistributionStatusIds, expectedStatusIds);
  assert.deepEqual(phase9DistributionManualEvidenceGroupIds, expectedManualEvidenceGroupIds);
  assert.equal(
    defaultPhase9DistributionContractOutputPath,
    'docs/templates/phase-9-distribution-contract-evidence.md',
  );
  assert.equal(defaultPhase9DistributionContractGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 9 distribution contract smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile('package.json', 'utf8'));

  assert.equal(
    packageJson.scripts['smoke:phase9:distribution-contract'],
    'node scripts/smoke/phase-9-distribution-contract-report.mjs',
  );
});

test('builds a source-pass report with blocked manual evidence by default', async () => {
  const report = await buildPhase9DistributionContractReport({
    generatedAt: defaultPhase9DistributionContractGeneratedAt,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.profiles.length, expectedProfileIds.length);
  assert.equal(report.statuses.length, expectedStatusIds.length);
  assert.equal(report.manualEvidenceGroups.length, expectedManualEvidenceGroupIds.length);
  assert.match(report.markdown, /Phase 9 distribution contract source status: pass/u);
  assert.match(report.markdown, /Manual and live validation evidence status: blocked/u);
});

test('keeps portable profiles automated-ready and manual validation blocked by default', async () => {
  const report = await buildPhase9DistributionContractReport({
    generatedAt: defaultPhase9DistributionContractGeneratedAt,
  });

  assert.deepEqual(
    report.profiles.map((profile) => profile.id),
    expectedProfileIds,
  );
  assert.deepEqual(
    report.profiles.map((profile) => profile.status),
    [
      'automated_ready',
      'manual_validation_blocked',
      'manual_validation_blocked',
      'public_submission_blocked',
      'manual_validation_blocked',
    ],
  );
  assert.ok(report.manualEvidenceGroups.every((group) => group.status === 'blocked'));
});

test('docs distinguish portable MCP behavior from ChatGPT Apps SDK behavior', async () => {
  const report = await buildPhase9DistributionContractReport({
    generatedAt: defaultPhase9DistributionContractGeneratedAt,
  });

  const sourceChecks = report.sourceChecks.map((check) => check.id);
  assert.ok(sourceChecks.includes('phase9_product_doc:portable-vs-chatgpt'));
  assert.ok(sourceChecks.includes('phase9_roadmap:portable-vs-chatgpt'));
  assert.ok(report.sourceChecks.every((check) => check.status === 'pass'));
});

test('rejects sensitive or unsafe Phase 9 distribution evidence', () => {
  const unsafeValues = [
    'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    'https://localhost:3000/oauth/callback?code=secret-code&state=abc',
    'https://mcp-nexus.example/oauth/callback?session_state=secret',
    'Cookie: KEYCLOAK_SESSION=secret',
    'auth code abc123',
    'client_secret=secret',
    'raw provider payload',
    'raw prompt',
    'raw tool arguments',
    'postgres://user:pass@localhost:5432/mcp_nexus',
    'redis://:pass@localhost:6379/0',
    '-----BEGIN PRIVATE KEY-----',
    'https://user:pass@api.example.com',
  ];

  for (const unsafeValue of unsafeValues) {
    assert.throws(
      () => assertNoSensitivePhase9DistributionEvidence({ evidence: unsafeValue }),
      /Found sensitive Phase 9 distribution evidence/u,
    );
  }
});

test('rejects sensitive Phase 9 distribution evidence keys', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase9DistributionEvidence({
        rawPrompt: 'summarize customer data',
      }),
    /Found sensitive Phase 9 distribution evidence/u,
  );
  assert.throws(
    () =>
      assertNoSensitivePhase9DistributionEvidence({
        oauthCallbackQuery: 'code=abc&state=123',
      }),
    /Found sensitive Phase 9 distribution evidence/u,
  );
});

test('rejects malformed or non-array manual evidence JSON', async () => {
  await assert.rejects(
    () => buildPhase9DistributionContractReport({ manualEvidenceJson: '{not-json' }),
    /Manual validation evidence must be valid JSON/u,
  );
  await assert.rejects(
    () => buildPhase9DistributionContractReport({ manualEvidenceJson: '{"status":"pass"}' }),
    /Manual validation evidence must be an array/u,
  );
});

test('writes the Phase 9 distribution contract evidence template', async () => {
  const outputPath = '/tmp/phase-9-distribution-contract-evidence-test.md';
  await fs.rm(outputPath, { force: true });

  const report = await runPhase9DistributionContractReport({
    generatedAt: defaultPhase9DistributionContractGeneratedAt,
    outputPath,
  });

  const written = await fs.readFile(outputPath, 'utf8');
  assert.equal(report.outputPath, outputPath);
  assert.match(written, /# Phase 9 Distribution Contract Evidence/u);
  assert.match(written, /generic_remote_mcp/u);
  assert.match(written, /public_directory_submission/u);
  assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
});
