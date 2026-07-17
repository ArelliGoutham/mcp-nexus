import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase9AppsReadinessEvidence,
  buildPhase9AppsReadinessReport,
  defaultPhase9AppsReadinessGeneratedAt,
  defaultPhase9AppsReadinessOutputPath,
  phase9AppsReadinessCapabilityIds,
  phase9AppsReadinessManualEvidenceGroupIds,
  phase9AppsReadinessMetadataChecklistIds,
  phase9AppsReadinessProfileIds,
  runPhase9AppsReadinessReport,
} from './phase-9-apps-readiness-report.mjs';

const expectedProfileIds = [
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
];

const expectedMetadataChecklistIds = [
  'app_name',
  'app_description',
  'privacy_policy',
  'terms_of_service',
  'support_contact',
  'mcp_resource_url',
  'oauth_authorization_url',
  'oauth_token_url',
  'dynamic_client_registration',
  'scopes',
  'tool_discovery',
  'safe_evidence',
];

const expectedCapabilityIds = [
  'mcp_gateway_runtime',
  'openai_apps_sdk_components',
  'provider_owned_embedded_ui',
  'payments_and_x402',
  'public_directory_submission',
];

const expectedManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'openai_apps_sdk_component_probe',
  'mcp_apps_compatibility_probe',
  'production_public_url_validation',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
];

test('exports the required Phase 9 app-readiness vocabulary', () => {
  assert.deepEqual(phase9AppsReadinessProfileIds, expectedProfileIds);
  assert.deepEqual(phase9AppsReadinessMetadataChecklistIds, expectedMetadataChecklistIds);
  assert.deepEqual(phase9AppsReadinessCapabilityIds, expectedCapabilityIds);
  assert.deepEqual(phase9AppsReadinessManualEvidenceGroupIds, expectedManualEvidenceGroupIds);
  assert.equal(
    defaultPhase9AppsReadinessOutputPath,
    'docs/templates/phase-9-apps-readiness-evidence.md',
  );
  assert.equal(defaultPhase9AppsReadinessGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 9 apps readiness smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile('package.json', 'utf8'));

  assert.equal(
    packageJson.scripts['smoke:phase9:apps-readiness'],
    'node scripts/smoke/phase-9-apps-readiness-report.mjs',
  );
});

test('builds a source-pass report with live app validation blocked by default', async () => {
  const report = await buildPhase9AppsReadinessReport({
    generatedAt: defaultPhase9AppsReadinessGeneratedAt,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.profiles.length, expectedProfileIds.length);
  assert.equal(report.metadataChecklist.length, expectedMetadataChecklistIds.length);
  assert.equal(report.capabilityMatrix.length, expectedCapabilityIds.length);
  assert.equal(report.manualEvidenceGroups.length, expectedManualEvidenceGroupIds.length);
  assert.match(report.markdown, /Phase 9 apps readiness source status: pass/u);
  assert.match(report.markdown, /Manual and live app validation evidence status: blocked/u);
});

test('keeps public submission, provider UI, and payments blocked by default', async () => {
  const report = await buildPhase9AppsReadinessReport({
    generatedAt: defaultPhase9AppsReadinessGeneratedAt,
  });

  const capabilitiesById = new Map(
    report.capabilityMatrix.map((capability) => [capability.id, capability]),
  );

  assert.equal(capabilitiesById.get('mcp_gateway_runtime').status, 'automated_ready');
  assert.equal(capabilitiesById.get('openai_apps_sdk_components').status, 'manual_validation_blocked');
  assert.equal(capabilitiesById.get('provider_owned_embedded_ui').status, 'blocked');
  assert.equal(capabilitiesById.get('payments_and_x402').status, 'blocked');
  assert.equal(capabilitiesById.get('public_directory_submission').status, 'blocked');
  assert.ok(report.manualEvidenceGroups.every((group) => group.status === 'blocked'));
});

test('docs describe ChatGPT Apps readiness and MCP Apps compatibility boundaries', async () => {
  const report = await buildPhase9AppsReadinessReport({
    generatedAt: defaultPhase9AppsReadinessGeneratedAt,
  });

  const sourceChecks = report.sourceChecks.map((check) => check.id);
  assert.ok(sourceChecks.includes('phase9_chatgpt_apps_readiness_doc'));
  assert.ok(sourceChecks.includes('phase9_mcp_apps_compatibility_doc'));
  assert.ok(sourceChecks.includes('phase9_docs_navigation'));
  assert.ok(report.sourceChecks.every((check) => check.status === 'pass'));
});

test('rejects sensitive app-readiness evidence', () => {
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
      () => assertNoSensitivePhase9AppsReadinessEvidence({ evidence: unsafeValue }),
      /Found sensitive Phase 9 apps readiness evidence/u,
    );
  }
});

test('rejects sensitive app-readiness evidence keys', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase9AppsReadinessEvidence({
        rawToolArguments: 'checkout tool arguments',
      }),
    /Found sensitive Phase 9 apps readiness evidence/u,
  );
  assert.throws(
    () =>
      assertNoSensitivePhase9AppsReadinessEvidence({
        oauthCallbackQuery: 'code=abc&state=123',
      }),
    /Found sensitive Phase 9 apps readiness evidence/u,
  );
});

test('rejects malformed or non-array manual app evidence JSON', async () => {
  await assert.rejects(
    () => buildPhase9AppsReadinessReport({ manualEvidenceJson: '{not-json' }),
    /Manual app-readiness evidence must be valid JSON/u,
  );
  await assert.rejects(
    () => buildPhase9AppsReadinessReport({ manualEvidenceJson: '{"status":"pass"}' }),
    /Manual app-readiness evidence must be an array/u,
  );
});

test('writes the Phase 9 apps readiness evidence template', async () => {
  const outputPath = '/tmp/phase-9-apps-readiness-evidence-test.md';
  await fs.rm(outputPath, { force: true });

  const report = await runPhase9AppsReadinessReport({
    generatedAt: defaultPhase9AppsReadinessGeneratedAt,
    outputPath,
  });

  const written = await fs.readFile(outputPath, 'utf8');
  assert.equal(report.outputPath, outputPath);
  assert.match(written, /# Phase 9 Apps Readiness Evidence/u);
  assert.match(written, /chatgpt_workspace/u);
  assert.match(written, /openai_apps_sdk_components/u);
  assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
});
