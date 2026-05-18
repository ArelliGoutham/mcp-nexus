import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  assertNoSensitivePhase6ReleaseEvidence,
  buildPhase6ReleaseGateReport,
  defaultPhase6CommandChecks,
  defaultPhase6ReleaseGeneratedAt,
  defaultPhase6ReleaseOutputPath,
  formatSafePhase6ReleaseError,
  requiredPhase6ReleaseEvidenceIds,
  runPhase6ReleaseGateReport,
  safePhase6ReleaseErrorMessage,
} from './phase-6-release-gate-report.mjs';

const requiredIds = [
  'phase6_design_system_contract',
  'product_shell_auth_profile_contract',
  'customer_surface_route_rendering',
  'admin_surface_route_rendering',
  'docs_markdoc_build',
  'scalar_openapi_reference_render',
  'docs_redirects_and_links',
  'visual_checklist_artifact',
  'accessibility_evidence',
  'dark_mobile_visual_qa',
  'no_secret_scan',
  'release_notes',
  'command_evidence',
];

function evidenceGroup(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} verified with sanitized local release evidence`,
    checks: [
      {
        id: `${id}_check`,
        label: `${id} check`,
        status: 'pass',
        evidence: `${id} safe marker present`,
      },
    ],
    ...overrides,
  };
}

const accessibilityChecks = [
  ['accessibility_keyboard_navigation', 'Keyboard navigation'],
  ['accessibility_visible_focus', 'Visible focus'],
  ['accessibility_accessible_names', 'Accessible names'],
  ['accessibility_contrast', 'Contrast'],
  ['accessibility_touch_targets', 'Touch targets'],
  ['accessibility_mobile_disclosure', 'Mobile disclosure behavior'],
];

const darkMobileVisualChecks = [
  ['visual_dark_rows', 'Dark rows'],
  ['visual_icon_alignment', 'Icon alignment'],
  ['visual_chips_and_code_panels', 'Chips and code panels'],
  ['visual_drawers', 'Drawers'],
  ['visual_no_horizontal_scroll', 'No horizontal scroll'],
  ['visual_mobile_authorization_actions', 'Mobile authorization actions'],
  ['visual_docs_api_usability', 'Docs and API usability'],
];

const structuredSecretAssignmentCases = [
  'api_key=localSecretValue',
  'apiKey=localSecretValue',
  'api-key=localSecretValue',
  'access_token=realSecretValue',
  'accessToken=realSecretValue',
  'access-token=realSecretValue',
  'refresh_token=realRefreshValue',
  'refreshToken=realRefreshValue',
  'refresh-token=realRefreshValue',
  'client_secret=anotherSecretValue',
  'clientSecret=anotherSecretValue',
  'client-secret=anotherSecretValue',
  'provider_token=providerSecretValue',
  'providerToken=providerSecretValue',
  'provider-token=providerSecretValue',
  'auth_code=authCode12345',
  'authCode=authCode12345',
  'auth-code=authCode12345',
  'authorization_code=authorizationCode12345',
  'authorizationCode=authorizationCode12345',
  'authorization-code=authorizationCode12345',
  'callback_state=callbackState12345',
  'callbackState=callbackState12345',
  'callback-state=callbackState12345',
];

function manualEvidenceGroup(id, checks, evidence, overrides = {}) {
  return evidenceGroup(id, {
    evidence,
    checks: checks.map(([checkId, label]) => ({
      id: checkId,
      label,
      status: 'pass',
      evidence: `${label} was reviewed without recording sensitive user data.`,
    })),
    ...overrides,
  });
}

function accessibilityEvidenceGroup(overrides = {}) {
  return manualEvidenceGroup(
    'accessibility_evidence',
    accessibilityChecks,
    'Keyboard navigation, visible focus, icon-only accessible names, contrast, mobile touch targets, and mobile disclosure behavior were reviewed with sanitized local evidence.',
    overrides,
  );
}

function darkMobileVisualEvidenceGroup(overrides = {}) {
  return manualEvidenceGroup(
    'dark_mobile_visual_qa',
    darkMobileVisualChecks,
    'Dark rows, icon alignment, chips, code panels, drawers, horizontal scroll, mobile authorization actions, and docs/API usability were reviewed with sanitized local evidence.',
    overrides,
  );
}

function allEvidenceGroups(overrides = {}) {
  return requiredPhase6ReleaseEvidenceIds.map((id) => evidenceGroup(id, overrides[id] ?? {}));
}

test('exports the required Phase 6 release-gate contracts', () => {
  assert.deepEqual(requiredPhase6ReleaseEvidenceIds, requiredIds);
  assert.equal(defaultPhase6ReleaseOutputPath, 'docs/templates/phase-6-release-gate-evidence.md');
  assert.equal(defaultPhase6ReleaseGeneratedAt, '2026-05-18T00:00:00.000Z');
  assert.equal(
    safePhase6ReleaseErrorMessage,
    'Phase 6 release gate validation failed. Check sanitized release evidence.',
  );
  assert.equal(
    defaultPhase6CommandChecks.some((check) => check.id === 'pnpm_lint'),
    true,
  );
});

test('package.json exposes the Phase 6 release-gate smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));
  const apiPackageJson = JSON.parse(
    await fs.readFile(new URL('../../apps/api/package.json', import.meta.url)),
  );

  assert.equal(
    packageJson.scripts['smoke:phase6:release-gate'],
    'node scripts/smoke/phase-6-release-gate-report.mjs',
  );
  assert.match(apiPackageJson.scripts['openapi:generate'], /@pine-connect\/config build/u);
  assert.match(apiPackageJson.scripts['openapi:generate'], /@pine-connect\/router build/u);
});

test('builds a pass report when every required group has sanitized pass evidence', () => {
  const report = buildPhase6ReleaseGateReport({
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    evidenceGroups: allEvidenceGroups(),
    commandChecks: defaultPhase6CommandChecks.map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized command evidence`,
    })),
  });

  assert.equal(report.phase6ReleaseStatus, 'pass');
  assert.deepEqual(report.missingRequiredEvidenceGroups, []);
  assert.deepEqual(report.unexpectedEvidenceGroups, []);
  assert.match(report.markdown, /# Phase 6 Release Gate Evidence/u);
  assert.match(report.markdown, /phase6ReleaseStatus: pass/u);
  assert.match(report.markdown, /## Evidence Group Summary/u);
  assert.match(report.markdown, /## Command Evidence/u);
  assert.match(report.markdown, /## Release Boundaries/u);
  assert.match(report.markdown, /Sensitive Evidence Prohibition/u);

  for (const id of requiredIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('blocks required command evidence when command checks are empty', () => {
  const report = buildPhase6ReleaseGateReport({
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    evidenceGroups: allEvidenceGroups({
      command_evidence: {
        status: 'blocked',
        evidence: 'No command evidence was supplied.',
        checks: [],
      },
    }),
    commandChecks: [],
  });

  assert.equal(report.phase6ReleaseStatus, 'blocked');
  assert.equal(report.commandStatus, 'blocked');
  assert.equal(report.commandChecks.length, defaultPhase6CommandChecks.length);
  assert.equal(report.commandChecks.every((check) => check.status === 'blocked'), true);
  assert.equal(
    report.commandChecks.some((check) =>
      check.evidence.includes('Required command evidence for'),
    ),
    true,
  );
  assert.match(report.markdown, /Command evidence status: blocked/u);
});

test('blocks missing, unexpected, pending Markdoc, and pending Scalar evidence', () => {
  const missing = buildPhase6ReleaseGateReport({
    evidenceGroups: allEvidenceGroups().filter((group) => group.id !== 'release_notes'),
    commandChecks: [],
  });
  assert.equal(missing.phase6ReleaseStatus, 'blocked');
  assert.deepEqual(missing.missingRequiredEvidenceGroups, ['release_notes']);

  const unexpected = buildPhase6ReleaseGateReport({
    evidenceGroups: [...allEvidenceGroups(), evidenceGroup('unsafe_extra_gate')],
    commandChecks: [],
  });
  assert.equal(unexpected.phase6ReleaseStatus, 'blocked');
  assert.deepEqual(unexpected.unexpectedEvidenceGroups, ['unsafe_extra_gate']);

  const markdocPending = buildPhase6ReleaseGateReport({
    evidenceGroups: allEvidenceGroups({
      docs_markdoc_build: {
        status: 'pending',
        evidence: 'Markdoc build evidence has not been supplied.',
      },
    }),
    commandChecks: [],
  });
  assert.equal(markdocPending.phase6ReleaseStatus, 'blocked');

  const scalarPending = buildPhase6ReleaseGateReport({
    evidenceGroups: allEvidenceGroups({
      scalar_openapi_reference_render: {
        status: 'pending',
        evidence: 'Scalar render evidence has not been supplied.',
      },
    }),
    commandChecks: [],
  });
  assert.equal(scalarPending.phase6ReleaseStatus, 'blocked');
});

test('rejects unsafe keys and values without echoing sensitive evidence', () => {
  assert.throws(
    () =>
      buildPhase6ReleaseGateReport({
        evidenceGroups: allEvidenceGroups({
          no_secret_scan: {
            evidence: 'Authorization: Bearer unsafe.token.value',
          },
        }),
      }),
    new RegExp(safePhase6ReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase6ReleaseEvidence({
        client_secret: 'unsafe-value',
      }),
    new RegExp(safePhase6ReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase6ReleaseEvidence({
        evidence: 'https://docs.example.test/path?code=unsafe',
      }),
    new RegExp(safePhase6ReleaseErrorMessage, 'u'),
  );

  const message = formatSafePhase6ReleaseError(new Error('failed with access_token=unsafe-value'));
  assert.equal(message, safePhase6ReleaseErrorMessage);
  assert.doesNotMatch(message, /unsafe-value/u);
});

test('runner writes the default artifact path and blocks absent Markdoc and Scalar source evidence', async () => {
  const writes = new Map();
  const sourceRoot = '/tmp/pine-connect';
  const packageJson = JSON.stringify({
    scripts: {
      'smoke:phase6:release-gate': 'node scripts/smoke/phase-6-release-gate-report.mjs',
    },
  });
  const files = new Map([
    ['package.json', packageJson],
    ['docs/design/phase-6-release-gate-visual-checklist.md', requiredChecklistFixture()],
    ['docs/release-notes/phase-6-ui-docs-modernization.md', requiredReleaseNotesFixture()],
  ]);
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (files.has(relativePath)) return files.get(relativePath);
      throw new Error(`missing ${relativePath}`);
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    sourceManifest: [
      {
        id: 'docs_markdoc_build',
        label: 'Markdoc docs build',
        paths: ['apps/docs/next.config.mjs'],
        markers: ['withMarkdoc'],
      },
      {
        id: 'scalar_openapi_reference_render',
        label: 'Scalar API reference render',
        paths: ['apps/docs/src/components/api-reference/scalar-api-reference.tsx'],
        markers: ['Scalar'],
      },
    ],
    manualEvidenceJson: JSON.stringify(
      allEvidenceGroups({
        docs_markdoc_build: {
          status: 'blocked',
          evidence: 'Slice 57 Markdoc source artifacts are not present in this worktree.',
        },
        scalar_openapi_reference_render: {
          status: 'blocked',
          evidence: 'Slice 58 Scalar source artifacts are not present in this worktree.',
        },
      }).filter(
        (group) =>
          group.id !== 'docs_markdoc_build' && group.id !== 'scalar_openapi_reference_render',
      ),
    ),
  });

  const outputFile = path.resolve(sourceRoot, defaultPhase6ReleaseOutputPath);
  const artifact = writes.get(outputFile);

  assert.equal(report.phase6ReleaseStatus, 'blocked');
  assert.equal(typeof artifact, 'string');
  assert.match(artifact, /Generated at: 2026-05-18T00:00:00.000Z/u);
  assert.match(artifact, /phase6ReleaseStatus: blocked/u);
  assert.match(artifact, /Slice 57 Markdoc source artifacts are not present/u);
  assert.match(artifact, /Slice 58 Scalar source artifacts are not present/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token|unsafe-value/u);
});

test('accepts sanitized optional route, accessibility, and visual evidence JSON', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'package.json') {
        return JSON.stringify({
          scripts: {
            'smoke:phase6:release-gate': 'node scripts/smoke/phase-6-release-gate-report.mjs',
          },
        });
      }
      if (relativePath === 'docs/design/phase-6-release-gate-visual-checklist.md') {
        return requiredChecklistFixture();
      }
      if (relativePath === 'docs/release-notes/phase-6-ui-docs-modernization.md') {
        return requiredReleaseNotesFixture();
      }
      return `${relativePath} phase6 safe source marker Markdoc Scalar redirect link accessibility dark mobile no horizontal scroll`;
    },
    async writeFile() {},
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    routeEvidenceJson: JSON.stringify([
      evidenceGroup('customer_surface_route_rendering', {
        evidence: 'Customer route patterns rendered with sanitized screenshot artifacts.',
      }),
      evidenceGroup('admin_surface_route_rendering', {
        evidence: 'Admin route patterns rendered with sanitized screenshot artifacts.',
      }),
    ]),
	    accessibilityEvidenceJson: JSON.stringify([
	      accessibilityEvidenceGroup(),
	    ]),
	    visualEvidenceJson: JSON.stringify([
	      darkMobileVisualEvidenceGroup(),
	    ]),
	  });

  assert.equal(report.evidenceGroupsById.customer_surface_route_rendering.status, 'pass');
  assert.equal(report.evidenceGroupsById.accessibility_evidence.status, 'pass');
  assert.equal(report.evidenceGroupsById.dark_mobile_visual_qa.status, 'pass');
});

test('accessibility and dark/mobile groups block without explicit sanitized evidence', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  assert.equal(report.evidenceGroupsById.visual_checklist_artifact.status, 'pass');
  assert.equal(report.evidenceGroupsById.accessibility_evidence.status, 'blocked');
  assert.equal(report.evidenceGroupsById.dark_mobile_visual_qa.status, 'blocked');
	  assert.equal(report.phase6ReleaseStatus, 'blocked');
	});

test('accessibility and dark/mobile evidence require explicit child checks', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    accessibilityEvidenceJson: JSON.stringify([
      evidenceGroup('accessibility_evidence', {
        evidence: 'done',
        checks: [],
      }),
    ]),
    visualEvidenceJson: JSON.stringify([
      evidenceGroup('dark_mobile_visual_qa', {
        evidence: 'done',
        checks: [],
      }),
    ]),
  });

  assert.equal(report.evidenceGroupsById.accessibility_evidence.status, 'blocked');
  assert.equal(report.evidenceGroupsById.dark_mobile_visual_qa.status, 'blocked');
  assert.equal(
    report.evidenceGroupsById.accessibility_evidence.checks.some(
      (check) => check.id === 'accessibility_keyboard_navigation' && check.status === 'blocked',
    ),
    true,
  );
  assert.equal(
    report.evidenceGroupsById.dark_mobile_visual_qa.checks.some(
      (check) => check.id === 'visual_no_horizontal_scroll' && check.status === 'blocked',
    ),
    true,
  );
  assert.equal(report.phase6ReleaseStatus, 'blocked');
});

test('default source manifest accepts the current Markdoc source layout', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  const markdocGroup = report.evidenceGroupsById.docs_markdoc_build;

  assert.equal(markdocGroup.status, 'pass');
  assert.equal(
    markdocGroup.checks.some((check) => check.label.includes('apps/docs/src/app/page.md')),
    false,
  );
  assert.equal(
    markdocGroup.checks.some((check) => check.label.includes('apps/docs/src/app/page.tsx')),
    true,
  );
  assert.equal(
    markdocGroup.checks.some((check) =>
      check.label.includes('apps/docs/src/content/docs/index.mdoc'),
    ),
    true,
  );
});

test('no-secret scan recursively scans docs source and allows OpenAPI schema field names', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  const noSecretGroup = report.evidenceGroupsById.no_secret_scan;

  assert.equal(noSecretGroup.status, 'pass');
  assert.equal(noSecretGroup.checks.every((check) => check.status === 'pass'), true);
  assert.equal(
    noSecretGroup.checks.some((check) =>
      check.evidence.includes('apps/docs/src/content recursively scanned'),
    ),
    true,
  );
  assert.equal(
    noSecretGroup.checks.some((check) =>
      check.evidence.includes('apps/docs/static/openapi/pine-connect-api.json scanned'),
    ),
    true,
  );
});

test('release gate keeps strict checklist and release-note evidence over generic source markers', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  const checklistGroup = report.evidenceGroupsById.visual_checklist_artifact;
  const releaseNotesGroup = report.evidenceGroupsById.release_notes;

  assert.equal(checklistGroup.status, 'pass');
  assert.equal(releaseNotesGroup.status, 'pass');
  assert.equal(checklistGroup.checks.length > 10, true);
  assert.equal(releaseNotesGroup.checks.length > 8, true);
  assert.equal(
    checklistGroup.checks.some((check) =>
      check.label.includes('No screenshot or browser evidence may contain secrets'),
    ),
    true,
  );
  assert.equal(
    releaseNotesGroup.checks.some((check) =>
      check.label.includes('operator-owned production rollout'),
    ),
    true,
  );
});

test('runner blocks manual command evidence that omits a required command', async () => {
  const suppliedChecks = defaultPhase6CommandChecks
    .filter((check) => check.id !== 'phase6_release_gate_tests')
    .map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized command evidence`,
    }));

  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    manualEvidenceJson: JSON.stringify([
      evidenceGroup('command_evidence', {
        evidence: 'Partial command evidence was supplied with sanitized command summaries.',
        checks: suppliedChecks,
      }),
    ]),
  });

  assert.equal(report.phase6ReleaseStatus, 'blocked');
  assert.equal(report.commandStatus, 'blocked');
  assert.equal(
    report.commandChecks.some(
      (check) =>
        check.id === 'phase6_release_gate_tests' &&
        check.status === 'blocked' &&
        check.evidence.includes('Required command evidence for'),
    ),
    true,
  );
});

test('release evidence scanner blocks structured assignment strings', () => {
  for (const value of structuredSecretAssignmentCases) {
	    assert.throws(
	      () => assertNoSensitivePhase6ReleaseEvidence({ evidence: value }),
	      new RegExp(safePhase6ReleaseErrorMessage, 'u'),
    );
  }
});

test('runner keeps source-derived Markdoc and Scalar evidence blocked over manual pass evidence', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'package.json') {
        return JSON.stringify({
          scripts: {
            'smoke:phase6:release-gate': 'node scripts/smoke/phase-6-release-gate-report.mjs',
            'smoke:phase6:design-system': 'node scripts/smoke/phase-6-design-system-contract.test.mjs',
            'smoke:phase6:shell-auth-theme':
              'node scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs',
            'build:docs': 'pnpm --filter @pine-connect/docs build',
            'docs:openapi': 'node scripts/docs/openapi.mjs',
          },
        });
      }
	      if (
	        relativePath === 'docs/design/phase-6-release-gate-visual-checklist.md' ||
	        relativePath === 'docs/release-notes/phase-6-ui-docs-modernization.md'
	      ) {
	        throw new Error(`missing ${relativePath}`);
	      }
      if (
        relativePath.startsWith('apps/docs/src') ||
        relativePath.startsWith('apps/docs/static/openapi')
      ) {
        throw new Error(`missing ${relativePath}`);
      }
      return `${relativePath} safe release-gate source`;
    },
    async writeFile() {},
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    manualEvidenceJson: JSON.stringify([
      evidenceGroup('docs_markdoc_build', {
        evidence: 'Manual Markdoc evidence cannot replace missing committed source artifacts.',
      }),
      evidenceGroup('scalar_openapi_reference_render', {
        evidence: 'Manual Scalar evidence cannot replace missing committed source artifacts.',
      }),
	      evidenceGroup('no_secret_scan', {
	        evidence: 'Manual no-secret evidence cannot replace committed source scanning.',
	      }),
	      evidenceGroup('visual_checklist_artifact', {
	        evidence: 'Manual visual checklist evidence cannot replace committed checklist source.',
	      }),
	      evidenceGroup('release_notes', {
	        evidence: 'Manual release notes evidence cannot replace committed release notes source.',
	      }),
	    ]),
	  });

	  assert.equal(report.evidenceGroupsById.docs_markdoc_build.status, 'blocked');
	  assert.equal(report.evidenceGroupsById.scalar_openapi_reference_render.status, 'blocked');
	  assert.notEqual(report.evidenceGroupsById.no_secret_scan.status, 'pass');
	  assert.equal(report.evidenceGroupsById.visual_checklist_artifact.status, 'blocked');
	  assert.equal(report.evidenceGroupsById.release_notes.status, 'blocked');
	  assert.equal(report.phase6ReleaseStatus, 'blocked');
	});

test('manual unsafe evidence can still block protected source-derived evidence', async () => {
  const report = await runPhase6ReleaseGateReport({
    fileSystem: releaseGateFixtureFileSystem(),
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    manualEvidenceJson: JSON.stringify([
      evidenceGroup('no_secret_scan', {
        status: 'unsafe',
        evidence: 'Operator found sanitized unsafe no-secret evidence.',
      }),
    ]),
  });

  assert.equal(report.evidenceGroupsById.no_secret_scan.status, 'unsafe');
  assert.equal(report.phase6ReleaseStatus, 'unsafe');
});

test('no-secret scan blocks structured JSON and YAML secret values', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const safeFileSystem = releaseGateFixtureFileSystem();
  const unsafeOpenApiFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'apps/docs/static/openapi/pine-connect-api.json') {
        return JSON.stringify({
          openapi: '3.1.0',
          leakedToken: {
            access_token: 'real-secret-value',
          },
        });
      }
      return safeFileSystem.readFile(filePath);
    },
  };
  const unsafeYamlFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'apps/docs/src/content/docs/index.mdoc') {
        return 'access_token: real-secret-value';
      }
      return safeFileSystem.readFile(filePath);
    },
  };

  const jsonReport = await runPhase6ReleaseGateReport({
    fileSystem: unsafeOpenApiFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });
  const yamlReport = await runPhase6ReleaseGateReport({
    fileSystem: unsafeYamlFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  assert.equal(jsonReport.evidenceGroupsById.no_secret_scan.status, 'blocked');
  assert.equal(yamlReport.evidenceGroupsById.no_secret_scan.status, 'blocked');
});

test('no-secret scan blocks structured secret assignment values', async () => {
	  const sourceRoot = '/tmp/pine-connect';
	  const safeFileSystem = releaseGateFixtureFileSystem();
	  for (const value of structuredSecretAssignmentCases) {
	    const unsafeAssignmentFileSystem = {
	      ...safeFileSystem,
	      async readFile(filePath) {
	        const relativePath = path.relative(sourceRoot, String(filePath));
	        if (relativePath === 'apps/docs/src/content/docs/index.mdoc') {
	          return value;
	        }
	        return safeFileSystem.readFile(filePath);
	      },
	    };
    const report = await runPhase6ReleaseGateReport({
      fileSystem: unsafeAssignmentFileSystem,
      logger: { log() {} },
      sourceRoot,
      now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    });

    assert.equal(report.evidenceGroupsById.no_secret_scan.status, 'blocked', value);
  }
});

test('docs redirect evidence requires deterministic route and link check scripts', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const safeFileSystem = releaseGateFixtureFileSystem();
  const missingCheckScriptFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (
        relativePath === 'apps/docs/scripts/check-docs-routes.mjs' ||
        relativePath === 'apps/docs/scripts/check-docs-links.mjs'
      ) {
        throw new Error(`missing ${relativePath}`);
      }
      return safeFileSystem.readFile(filePath);
    },
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem: missingCheckScriptFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  assert.equal(report.evidenceGroupsById.docs_redirects_and_links.status, 'blocked');
	  assert.equal(
	    report.evidenceGroupsById.docs_redirects_and_links.checks.some(
      (check) =>
        check.status === 'blocked' &&
        check.label.includes('apps/docs/scripts/check-docs-routes.mjs'),
    ),
    true,
	  );
	});

test('docs redirect evidence validates route and link script markers in their own files', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const safeFileSystem = releaseGateFixtureFileSystem();
  const genericMarkerOnlyFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'apps/docs/scripts/check-docs-routes.mjs') {
        return 'route checker without deterministic redirect failure text';
      }
      if (relativePath === 'apps/docs/scripts/check-docs-links.mjs') {
        return 'link checker without deterministic internal page failure text';
      }
      return safeFileSystem.readFile(filePath);
    },
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem: genericMarkerOnlyFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  assert.equal(report.evidenceGroupsById.docs_redirects_and_links.status, 'blocked');
  assert.equal(
    report.evidenceGroupsById.docs_redirects_and_links.checks.some(
      (check) =>
        check.status === 'blocked' &&
        check.label.includes('apps/docs/scripts/check-docs-routes.mjs marker Missing redirect'),
    ),
    true,
  );
  assert.equal(
    report.evidenceGroupsById.docs_redirects_and_links.checks.some(
      (check) =>
        check.status === 'blocked' &&
        check.label.includes('apps/docs/scripts/check-docs-links.mjs marker missing internal page'),
    ),
    true,
  );
});


test('no-secret scan blocks camelCase structured secret values', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const safeFileSystem = releaseGateFixtureFileSystem();
  const unsafeOpenApiFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'apps/docs/static/openapi/pine-connect-api.json') {
        return JSON.stringify({
          openapi: '3.1.0',
          leakedToken: {
            accessToken: 'real-secret-value',
            clientSecret: 'another-secret-value',
          },
        });
      }
      return safeFileSystem.readFile(filePath);
    },
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem: unsafeOpenApiFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
  });

  assert.equal(report.evidenceGroupsById.no_secret_scan.status, 'blocked');
});

test('no-secret scan blocks OAuth code and callback state file values', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const safeFileSystem = releaseGateFixtureFileSystem();
  const unsafeContentFileSystem = {
    ...safeFileSystem,
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'apps/docs/src/content/docs/index.mdoc') {
        return ['code: authcode1234567890', 'state: callbackstate1234567890'].join('\n');
      }
      return safeFileSystem.readFile(filePath);
    },
  };

  const report = await runPhase6ReleaseGateReport({
    fileSystem: unsafeContentFileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
    manualEvidenceJson: JSON.stringify([
      evidenceGroup('no_secret_scan', {
        evidence: 'Manual no-secret evidence cannot replace committed source scanning.',
      }),
    ]),
  });

  assert.equal(report.evidenceGroupsById.no_secret_scan.status, 'blocked');
  assert.equal(report.phase6ReleaseStatus, 'blocked');
});

test('runner lets sanitized manual command evidence override default pending command evidence', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const requiredSafeSource =
    'MCP Nexus tokens primitives profile account Keycloak admin audit operations withMarkdoc @markdoc/next.js build Scalar openapi tryIt redirects /docs /api-reference check:routes check:links Missing redirect missing internal page connected permissions';
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      if (relativePath === 'package.json') {
        return JSON.stringify({
          scripts: {
            'smoke:phase6:release-gate': 'node scripts/smoke/phase-6-release-gate-report.mjs',
            'smoke:phase6:design-system': 'node scripts/smoke/phase-6-design-system-contract.test.mjs',
            'smoke:phase6:shell-auth-theme':
              'node scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs',
            'build:docs': 'pnpm --filter @pine-connect/docs build',
            'docs:openapi': 'node scripts/docs/openapi.mjs',
          },
        });
      }
      if (relativePath === 'docs/design/phase-6-release-gate-visual-checklist.md') {
        return requiredChecklistFixture();
      }
      if (relativePath === 'docs/release-notes/phase-6-ui-docs-modernization.md') {
        return requiredReleaseNotesFixture();
      }
      return `${relativePath} ${requiredSafeSource}`;
    },
    async stat() {
      return { isDirectory: () => false };
    },
    async writeFile() {},
  };
  const commandChecks = defaultPhase6CommandChecks.map((check) => ({
    ...check,
    status: 'pass',
    evidence: `${check.id} completed with sanitized command evidence`,
  }));

  const report = await runPhase6ReleaseGateReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date(defaultPhase6ReleaseGeneratedAt),
	    accessibilityEvidenceJson: JSON.stringify([
	      accessibilityEvidenceGroup(),
	    ]),
	    visualEvidenceJson: JSON.stringify([
	      darkMobileVisualEvidenceGroup(),
	    ]),
    manualEvidenceJson: JSON.stringify([
      evidenceGroup('command_evidence', {
        evidence: 'All release-gate commands completed with sanitized command summaries.',
        checks: commandChecks,
      }),
    ]),
  });

  assert.equal(report.commandStatus, 'pass');
  assert.equal(report.evidenceGroupsById.command_evidence.status, 'pass');
  assert.equal(report.phase6ReleaseStatus, 'pass');
  assert.equal(report.commandChecks.every((check) => check.status === 'pass'), true);
  assert.match(report.markdown, /Command evidence status: pass/u);
  assert.doesNotMatch(report.markdown, /Operator has not supplied sanitized command evidence/u);
});

test('checklist and release notes contain required safe release-gate language', async () => {
  const [checklist, releaseNotes] = await Promise.all([
    fs.readFile(
      new URL('../../docs/design/phase-6-release-gate-visual-checklist.md', import.meta.url),
      'utf8',
    ),
    fs.readFile(
      new URL('../../docs/release-notes/phase-6-ui-docs-modernization.md', import.meta.url),
      'utf8',
    ),
  ]);

  for (const marker of ['320px', '375px', '430px', '600px', '900px', '1200px']) {
    assert.match(checklist, new RegExp(marker, 'u'));
  }

  for (const marker of [
    'Light theme',
    'Dark theme',
    '/connectors/<provider>/<mcp>/permissions',
    'Admin routes',
    'Profile and account',
    'Auth context and Keycloak handoff',
    'Docs home',
    'SDK guide',
    'Scalar API reference',
    'mobile agent-entry connector approval',
    'No screenshot or browser evidence may contain secrets',
  ]) {
    assert.match(checklist, new RegExp(marker, 'u'));
  }

  assert.match(checklist, /\| \[ \] /u);

  for (const marker of [
    'MCP Nexus UI refresh',
    'Markdoc-authored docs replace Docusaurus',
    'new docs URL structure',
    'Scalar-backed API reference',
    'backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, and Keycloak credential ownership remain unchanged',
    'operator-owned production rollout',
    'docs/templates/phase-6-release-gate-evidence.md',
  ]) {
    assert.match(releaseNotes, new RegExp(marker, 'u'));
  }
});

function requiredChecklistFixture() {
  return [
    '320px 375px 430px 600px 900px 1200px',
    'Light theme Dark theme',
    '/connectors /connected /permissions /connectors/<provider>/<mcp> /connectors/<provider>/<mcp>/connect /connectors/<provider>/<mcp>/permissions',
    'Admin routes Profile and account Auth context and Keycloak handoff Docs home SDK guide Scalar API reference mobile agent-entry connector approval',
    '| [ ] route | viewport | theme | sanitized artifact |',
    'keyboard navigation visible focus accessible names contrast mobile touch targets no hover-only mobile disclosure',
    'dark-mode hover rows icon alignment chip/dot centering code/API panels dropdowns drawers no horizontal scroll',
    'No screenshot or browser evidence may contain secrets, cookies, auth codes, provider payloads, endpoint auth references, DB/Redis URLs, or real user/customer/org identifiers.',
  ].join('\n');
}

function requiredReleaseNotesFixture() {
  return [
    '# Phase 6 UI And Docs Modernization Release Notes',
    '## Summary',
    'MCP Nexus UI refresh',
    '## What Changed',
    '## Docs Migration',
    'Markdoc-authored docs replace Docusaurus with a new docs URL structure and redirects.',
    '## API Reference',
    'Scalar-backed API reference',
    '## Redirects',
    '## Security Boundaries Unchanged',
    'backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, and Keycloak credential ownership remain unchanged',
    '## Operator Rollout',
    'operator-owned production rollout',
    '## Validation Evidence',
    'docs/templates/phase-6-release-gate-evidence.md',
  ].join('\n');
}

function releaseGateFixtureFileSystem() {
  const sourceRoot = '/tmp/pine-connect';
  const packageJson = JSON.stringify({
    scripts: {
      'smoke:phase6:release-gate': 'node scripts/smoke/phase-6-release-gate-report.mjs',
      'smoke:phase6:design-system': 'node scripts/smoke/phase-6-design-system-contract.test.mjs',
      'smoke:phase6:shell-auth-theme':
        'node scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs',
      'build:docs': 'pnpm --filter @pine-connect/docs build',
      'docs:openapi': 'node scripts/docs/openapi.mjs',
    },
  });
  const safeSource =
    'MCP Nexus tokens primitives profile account Keycloak admin audit operations connected permissions withMarkdoc @markdoc/next.js build Scalar openapi tryIt redirects /docs /api-reference check:routes check:links Missing redirect missing internal page SDK guide accessibility dark mobile no horizontal scroll Markdoc-authored docs replace Docusaurus Scalar-backed API reference operator-owned production rollout';
  const files = new Map([
    ['package.json', packageJson],
    ['docs/templates/phase-6-release-gate-evidence.md', 'sanitized phase 6 evidence artifact'],
    ['docs/design/phase-6-release-gate-visual-checklist.md', requiredChecklistFixture()],
    ['docs/release-notes/phase-6-ui-docs-modernization.md', requiredReleaseNotesFixture()],
    [
      'apps/docs/static/openapi/pine-connect-api.json',
      JSON.stringify({
        openapi: '3.1.0',
        components: {
          schemas: {
            OAuthTokenResponse: {
              type: 'object',
              properties: {
                access_token: { type: 'string', description: 'Schema field name only.' },
                code: { type: 'string', description: 'Schema field name only.' },
              },
            },
          },
        },
      }),
    ],
    ['apps/docs/src/content/docs/index.mdoc', `${safeSource} docs content index`],
    ['apps/docs/src/content/sdks/index.mdoc', `${safeSource} sdk content index`],
    ['apps/docs/src/app/page.tsx', `${safeSource} app page`],
    [
      'apps/docs/src/components/api-reference/scalar-theme.css',
      '.scalar-reference { --scalar-font-code: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }',
    ],
    ['apps/docs/src/lib/docs-content.ts', `${safeSource} docs lib`],
  ]);
  const directories = new Map([
    ['apps/docs/src', ['content', 'app', 'components', 'lib']],
    ['apps/docs/src/content', ['docs', 'sdks']],
    ['apps/docs/src/content/docs', ['index.mdoc']],
    ['apps/docs/src/content/sdks', ['index.mdoc']],
    ['apps/docs/src/app', ['page.tsx']],
    ['apps/docs/src/components', ['api-reference']],
    ['apps/docs/src/components/api-reference', ['scalar-theme.css']],
    ['apps/docs/src/lib', ['docs-content.ts']],
  ]);

  function relative(filePath) {
    return path.relative(sourceRoot, String(filePath));
  }

  return {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = relative(filePath);
      if (files.has(relativePath)) return files.get(relativePath);
      if (relativePath.endsWith('page.md')) throw new Error(`missing ${relativePath}`);
      return `${relativePath} ${safeSource}`;
    },
    async readdir(filePath, options) {
      const relativePath = relative(filePath);
      const entries = directories.get(relativePath);
      if (!entries) throw new Error(`missing directory ${relativePath}`);
      if (options?.withFileTypes === true) {
        return entries.map((entry) => ({
          name: entry,
          isDirectory: () => directories.has(path.posix.join(relativePath, entry)),
        }));
      }
      return entries;
    },
    async stat(filePath) {
      const relativePath = relative(filePath);
      if (directories.has(relativePath)) return { isDirectory: () => true };
      if (files.has(relativePath) || !relativePath.endsWith('page.md')) {
        return { isDirectory: () => false };
      }
      throw new Error(`missing ${relativePath}`);
    },
    async writeFile() {},
  };
}
