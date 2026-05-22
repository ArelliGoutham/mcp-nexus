import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase10ValidationContractEvidence,
  buildPhase10ValidationContractReport,
  defaultPhase10ValidationContractOutputPath,
  phase10AutomatedValidationIds,
  phase10HostedUiBoundaryIds,
  runPhase10ValidationContractReport,
} from './phase-10-validation-contract-report.mjs';

test('exports stable Phase 10 automated validation and hosted UI boundary IDs', () => {
  assert.deepEqual(phase10AutomatedValidationIds, [
    'oauth_protected_resource_metadata',
    'authorization_server_metadata',
    'www_authenticate_challenge',
    'dynamic_client_registration',
    'token_endpoint_safety',
    'remote_mcp_initialize',
    'remote_mcp_tools_list',
    'remote_mcp_safe_tool_call',
    'negative_auth_and_scope_cases',
    'sanitized_evidence',
  ]);

  assert.deepEqual(phase10HostedUiBoundaryIds, [
    'chatgpt_hosted_connector_ui',
    'claude_hosted_connector_ui',
    'public_directory_acceptance',
  ]);
});

test('builds a passing validation contract that keeps hosted UI unvalidated', async () => {
  const report = await buildPhase10ValidationContractReport();

  assert.equal(report.status, 'automated_pass');
  assert.equal(report.hostedUiStatus, 'hosted_ui_not_validated');
  assert.equal(report.automatedChecks.length, phase10AutomatedValidationIds.length);
  assert.match(report.markdown, /Phase 10 validation contract status: automated_pass/u);
  assert.match(report.markdown, /Hosted AI-client UI status: hosted_ui_not_validated/u);
  assert.match(report.markdown, /protocol boundary validation/u);
  assert.deepEqual(
    new Set(report.automatedChecks.map((check) => check.status)),
    new Set(['automated_pass', 'blocked_missing_config', 'protocol_boundary_pass']),
  );
  assert.equal(
    report.hostedUiBoundaries.every((boundary) => boundary.status === 'hosted_ui_not_validated'),
    true,
  );
  assert.doesNotMatch(report.markdown, /\bnot_validated\b|\bplanned\b/u);
});

test('writes deterministic Phase 10 validation contract evidence', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-10-validation-contract-'));
  const outputPath = path.join(outputDir, 'phase-10-validation-contract-evidence.md');

  try {
    const report = await runPhase10ValidationContractReport({ outputPath });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(written, report.markdown);
    assert.match(written, /# Phase 10 Automated Live AI Client Validation Contract Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|access_token|refresh_token|KEYCLOAK_SESSION/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(
    defaultPhase10ValidationContractOutputPath,
    'docs/templates/phase-10-validation-contract-evidence.md',
  );
});

test('rejects sensitive validation contract evidence', () => {
  for (const sample of sensitiveEvidenceSamples) {
    assert.throws(
      () => assertNoSensitivePhase10ValidationContractEvidence(sample),
      /sensitive Phase 10 validation contract evidence/u,
    );
  }
});

const sensitiveEvidenceSamples = [
  'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
  'Cookie: KEYCLOAK_SESSION=secret-session',
  'api_key=secret-api-key',
  '{"apiKey":"secret-api-key"}',
  'password=hunter2',
  'provider_token=secret-provider-token',
  '{"providerToken":"secret-provider-token"}',
  'https://user:password@example.test/oauth/callback',
  'https://localhost/callback?code=abc&state=secret',
];
