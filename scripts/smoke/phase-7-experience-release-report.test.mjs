import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase7ExperienceReleaseReport,
  defaultPhase7ExperienceReleaseGeneratedAt,
  defaultPhase7ExperienceReleaseOutputPath,
  phase7ExperienceReleaseEvidenceIds,
  runPhase7ExperienceReleaseReport,
} from './phase-7-experience-release-report.mjs';

const requiredEvidenceIds = [
  'customer_portal_navigation',
  'admin_portal_navigation',
  'developer_portal_navigation',
  'auth_account_access_states',
  'docs_shell_parity',
  'visual_evidence_template',
  'phase7_roadmap_status',
  'no_secrets_boundary',
];

test('exports the required Phase 7 release evidence contract', () => {
  assert.deepEqual(phase7ExperienceReleaseEvidenceIds, requiredEvidenceIds);
  assert.equal(
    defaultPhase7ExperienceReleaseOutputPath,
    'docs/templates/phase-7-experience-release-evidence.md',
  );
  assert.equal(defaultPhase7ExperienceReleaseGeneratedAt, '2026-05-18T00:00:00.000Z');
});

test('package.json exposes the Phase 7 experience release smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase7:experience-release'],
    'node scripts/smoke/phase-7-experience-release-report.mjs',
  );
});

test('builds a passing source-level Phase 7 release report', async () => {
  const report = await buildPhase7ExperienceReleaseReport({
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
  });

  assert.equal(report.status, 'pass');
  assert.deepEqual(report.failedCheckIds, []);
  assert.match(report.markdown, /# Phase 7 Experience Release Evidence/u);
  assert.match(report.markdown, /Automated source gate status: pass/u);
  assert.match(report.markdown, /Manual Visual QA Matrix/u);
  assert.match(report.markdown, /No screenshot or browser evidence may contain secrets/u);

  for (const id of requiredEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('writes the deterministic Phase 7 evidence template', async () => {
  const tempDir = await fs.mkdtemp(new URL('../tmp-phase-7-', import.meta.url));
  const outputPath = 'phase-7-evidence.md';

  try {
    const report = await runPhase7ExperienceReleaseReport({
      now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
      outputPath,
      rootDir: tempDir,
      sourceRootDir: new URL('../..', import.meta.url).pathname,
    });
    const evidence = await fs.readFile(path.join(tempDir, outputPath), 'utf8');

    assert.equal(report.status, 'pass');
    assert.match(evidence, /\/auth\/pine-connect/u);
    assert.match(evidence, /\/admin/u);
    assert.match(evidence, /\/developer/u);
    assert.match(evidence, /\/docs/u);
    assert.match(evidence, /Desktop/u);
    assert.match(evidence, /Mobile/u);
    assert.match(evidence, /tokens, cookies, auth codes, API keys, provider secrets/u);
  } finally {
    await fs.rm(tempDir, { force: true, recursive: true });
  }
});
