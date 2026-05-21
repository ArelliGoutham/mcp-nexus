import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase9ClientSdkConformanceEvidence,
  buildPhase9ClientSdkConformanceReport,
  defaultPhase9ClientSdkConformanceOutputPath,
  phase9ClientSdkConformanceManualEvidenceGroupIds,
  runPhase9ClientSdkConformanceReport,
} from './phase-9-client-sdk-conformance-report.mjs';

test('exports stable manual evidence groups', () => {
  assert.deepEqual(phase9ClientSdkConformanceManualEvidenceGroupIds, [
    'live_chatgpt_private_connection',
    'live_chatgpt_workspace_publication',
    'live_claude_remote_connection',
    'production_public_url_validation',
    'npm_package_publication',
    'customer_beta_acceptance',
  ]);
});

test('builds a passing source-derived conformance report with manual validation blocked', async () => {
  const report = await buildPhase9ClientSdkConformanceReport();

  assert.equal(report.status, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.ok(report.checks.length >= 8);
  assert.match(report.markdown, /Distribution profiles/u);
  assert.match(report.markdown, /SDK package exports/u);
  assert.match(report.markdown, /Manual evidence/u);
});

test('writes deterministic conformance evidence under docs templates', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-9-conformance-'));
  const outputPath = path.join(outputDir, 'phase-9-client-sdk-conformance-evidence.md');

  try {
    const report = await runPhase9ClientSdkConformanceReport({ outputPath });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(report.status, 'pass');
    assert.match(written, /# Phase 9 Client And SDK Conformance Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(
    defaultPhase9ClientSdkConformanceOutputPath,
    'docs/templates/phase-9-client-sdk-conformance-evidence.md',
  );
});

test('rejects sensitive conformance evidence', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase9ClientSdkConformanceEvidence(
        'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
      ),
    /sensitive Phase 9 client SDK conformance evidence/u,
  );
});
