import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  assertNoSensitiveSdkSafetyEvidence,
  buildPhase9SdkSafetyReport,
  defaultPhase9SdkSafetyOutputPath,
  phase9SdkSafetyChecklistIds,
  runPhase9SdkSafetyReport,
} from './phase-9-sdk-safety-report.mjs';

test('exports stable SDK safety checklist IDs', () => {
  assert.deepEqual(phase9SdkSafetyChecklistIds, [
    'shared_redaction_helper',
    'shared_error_shape',
    'request_id_policy',
    'sdk_security_guide',
    'package_wiring',
  ]);
});

test('builds passing source-level SDK safety report', async () => {
  const report = await buildPhase9SdkSafetyReport();

  assert.equal(report.status, 'pass');
  assert.equal(
    report.checks.every((check) => check.status === 'pass'),
    true,
  );
  assert.match(report.markdown, /Phase 9 SDK Safety Evidence/u);
  assert.match(report.markdown, /Manual package publication: blocked/u);
});

test('writes deterministic evidence output', async () => {
  const tempDir = await mkdtemp(join(tmpdir(), 'phase-9-sdk-safety-'));
  const outputPath = join(tempDir, 'phase-9-sdk-safety-evidence.md');

  try {
    await runPhase9SdkSafetyReport({ outputPath });
    const written = await readFile(outputPath, 'utf8');

    assert.match(written, /Phase 9 SDK Safety Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|KEYCLOAK_SESSION/u);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(defaultPhase9SdkSafetyOutputPath, 'docs/templates/phase-9-sdk-safety-evidence.md');
});

test('rejects sensitive manual evidence', () => {
  assert.throws(
    () => assertNoSensitiveSdkSafetyEvidence('Authorization: Bearer abcdefghijklmnopqrstuvwxyz'),
    /sensitive SDK safety evidence/u,
  );
});
