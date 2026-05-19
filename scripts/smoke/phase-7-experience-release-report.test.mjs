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

const completeVisualEvidence = [
  {
    desktop: 'pass',
    evidence: 'Sanitized desktop and mobile review passed.',
    mobile: 'pass',
    route: '/connectors',
    surface: 'Customer connectors',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized account review passed.',
    mobile: 'pass',
    route: '/account',
    surface: 'Customer account',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized permissions review passed.',
    mobile: 'pass',
    route: '/permissions',
    surface: 'Customer permissions',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized auth context review passed.',
    mobile: 'pass',
    route: '/auth/pine-connect',
    surface: 'Authorization context',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized admin overview review passed.',
    mobile: 'pass',
    route: '/admin',
    surface: 'Admin overview',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized admin registry review passed.',
    mobile: 'pass',
    route: '/admin/providers',
    surface: 'Admin registry',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized admin audit review passed.',
    mobile: 'pass',
    route: '/admin/audit',
    surface: 'Admin audit',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized admin safety review passed.',
    mobile: 'pass',
    route: '/admin/security',
    surface: 'Admin safety',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized developer overview review passed.',
    mobile: 'pass',
    route: '/developer',
    surface: 'Developer overview',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized developer submissions review passed.',
    mobile: 'pass',
    route: '/developer/submissions',
    surface: 'Developer submissions',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized developer account review passed.',
    mobile: 'pass',
    route: '/developer/account',
    surface: 'Developer account',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized docs overview review passed.',
    mobile: 'pass',
    route: '/docs',
    surface: 'Docs overview',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized API reference review passed.',
    mobile: 'pass',
    route: '/api-reference',
    surface: 'API reference',
  },
  {
    desktop: 'pass',
    evidence: 'Sanitized SDK docs review passed.',
    mobile: 'pass',
    route: '/sdks',
    surface: 'SDK docs',
  },
];

const completeAccessibilityEvidence = [
  {
    evidence: 'Keyboard focus is visible.',
    id: 'keyboard_focus',
    status: 'pass',
  },
  {
    evidence: 'Landmarks and labels are clear.',
    id: 'landmarks_labels',
    status: 'pass',
  },
  {
    evidence: 'Mobile navigation exposes primary tasks.',
    id: 'mobile_navigation',
    status: 'pass',
  },
  {
    evidence: 'Text and controls are readable in light and dark themes.',
    id: 'contrast',
    status: 'pass',
  },
  {
    evidence: 'Denied, empty, loading, and error states have next actions.',
    id: 'actionable_states',
    status: 'pass',
  },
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
  assert.equal(report.manualVisualQaStatus, 'pending');
  assert.equal(report.accessibilityQaStatus, 'pending');
  assert.equal(report.strictReleaseGateStatus, 'not_required');
  assert.deepEqual(report.failedCheckIds, []);
  assert.match(report.markdown, /# Phase 7 Experience Release Evidence/u);
  assert.match(report.markdown, /Automated source gate status: pass/u);
  assert.match(report.markdown, /Manual visual QA status: pending/u);
  assert.match(report.markdown, /Accessibility QA status: pending/u);
  assert.match(report.markdown, /Strict release gate status: not_required/u);
  assert.match(report.markdown, /Manual Visual QA Matrix/u);
  assert.match(report.markdown, /No screenshot or browser evidence may contain secrets/u);

  for (const id of requiredEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('builds passing strict release evidence from sanitized manual QA input', async () => {
  const report = await buildPhase7ExperienceReleaseReport({
    accessibilityEvidenceJson: JSON.stringify(completeAccessibilityEvidence),
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
    requireManualEvidence: true,
    visualEvidenceJson: JSON.stringify(completeVisualEvidence),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.manualVisualQaStatus, 'pass');
  assert.equal(report.accessibilityQaStatus, 'pass');
  assert.equal(report.strictReleaseGateStatus, 'pass');
  assert.deepEqual(report.failedStrictCheckIds, []);
  assert.match(report.markdown, /Manual visual QA status: pass/u);
  assert.match(report.markdown, /Accessibility QA status: pass/u);
  assert.match(report.markdown, /Strict release gate status: pass/u);
  assert.match(
    report.markdown,
    /\| Customer connectors \| \/connectors \| pass \| pass \| Sanitized desktop and mobile review passed\. \|/u,
  );
  assert.match(
    report.markdown,
    /- \[x\] Keyboard focus is visible on navigation, buttons, menus, forms, and cards\. Evidence: Keyboard focus is visible\./u,
  );
});

test('blocks strict release mode when manual evidence is absent', async () => {
  const report = await buildPhase7ExperienceReleaseReport({
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
    requireManualEvidence: true,
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.manualVisualQaStatus, 'pending');
  assert.equal(report.accessibilityQaStatus, 'pending');
  assert.equal(report.strictReleaseGateStatus, 'blocked');
  assert.deepEqual(report.failedStrictCheckIds, ['manual_visual_qa', 'accessibility_qa']);
  assert.match(report.markdown, /Strict release gate status: blocked/u);
});

test('blocks manual evidence that contains callback URLs or token-like values', async () => {
  const unsafeVisualEvidence = [
    {
      ...completeVisualEvidence[0],
      evidence:
        'Browser showed callback https://localhost:11206/oauth/callback?code=abc123456789&state=abc123456789',
    },
  ];

  const report = await buildPhase7ExperienceReleaseReport({
    accessibilityEvidenceJson: JSON.stringify(completeAccessibilityEvidence),
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
    requireManualEvidence: true,
    visualEvidenceJson: JSON.stringify(unsafeVisualEvidence),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.manualVisualQaStatus, 'blocked');
  assert.equal(report.accessibilityQaStatus, 'pass');
  assert.equal(report.strictReleaseGateStatus, 'blocked');
  assert.deepEqual(report.failedStrictCheckIds, ['manual_visual_qa']);
  assert.match(report.markdown, /contains a sensitive-looking value/u);
});

test('keeps automated source checks independent from manual QA evidence', async () => {
  const report = await buildPhase7ExperienceReleaseReport({
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
    visualEvidenceJson: JSON.stringify([
      {
        desktop: 'pass',
        evidence: 'Sanitized unknown route review.',
        mobile: 'pass',
        route: '/unknown',
        surface: 'Unknown route',
      },
    ]),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.manualVisualQaStatus, 'blocked');
  assert.deepEqual(report.failedCheckIds, []);
  assert.match(report.markdown, /Unknown manual visual QA route/u);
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
