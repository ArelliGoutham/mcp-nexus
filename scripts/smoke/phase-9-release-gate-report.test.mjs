import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase9ReleaseGateEvidence,
  buildPhase9ReleaseGateReport,
  defaultPhase9ReleaseGateOutputPath,
  phase9ReleaseGateDeferredEvidenceGroupIds,
  phase9ReleaseGateSourceEvidenceIds,
  runPhase9ReleaseGateReport,
} from './phase-9-release-gate-report.mjs';

test('exports stable Phase 9 release-gate source and deferred evidence IDs', () => {
  assert.deepEqual(phase9ReleaseGateSourceEvidenceIds, [
    'distribution_contract',
    'apps_readiness',
    'consumer_sdk_docs',
    'sdk_safety',
    'client_sdk_conformance',
    'phase_tracker_closure',
    'release_notes',
  ]);
  assert.deepEqual(phase9ReleaseGateDeferredEvidenceGroupIds, [
    'live_chatgpt_connection',
    'live_claude_connection',
    'production_rollout',
    'public_app_submission',
    'payments_and_checkout',
    'provider_owned_ui_apps',
    'sdk_package_publication',
    'customer_beta_acceptance',
  ]);
});

test('builds a passing local release gate with deferred live evidence blocked', async () => {
  const report = await buildPhase9ReleaseGateReport();

  assert.equal(report.status, 'pass');
  assert.equal(report.deferredEvidenceStatus, 'blocked');
  assert.equal(report.sourceChecks.length, phase9ReleaseGateSourceEvidenceIds.length);
  assert.match(report.markdown, /Phase 9 release-gate source status: pass/u);
  assert.match(report.markdown, /Deferred evidence status: blocked/u);
});

test('writes deterministic release-gate evidence', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-9-release-gate-'));
  const outputPath = path.join(outputDir, 'phase-9-release-gate-evidence.md');

  try {
    const report = await runPhase9ReleaseGateReport({ outputPath });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(written, report.markdown);
    assert.match(written, /# Phase 9 Release Gate Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(
    defaultPhase9ReleaseGateOutputPath,
    'docs/templates/phase-9-release-gate-evidence.md',
  );
});

test('rejects sensitive release-gate evidence', () => {
  assert.throws(
    () => assertNoSensitivePhase9ReleaseGateEvidence('client_secret=not-for-evidence'),
    /sensitive Phase 9 release-gate evidence/u,
  );
});
