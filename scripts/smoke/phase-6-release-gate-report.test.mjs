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

  assert.equal(
    packageJson.scripts['smoke:phase6:release-gate'],
    'node scripts/smoke/phase-6-release-gate-report.mjs',
  );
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
  assert.deepEqual(report.commandChecks, []);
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
      evidenceGroup('accessibility_evidence', {
        evidence:
          'Keyboard navigation, visible focus, accessible names, contrast, touch targets, and mobile disclosure checked.',
      }),
    ]),
    visualEvidenceJson: JSON.stringify([
      evidenceGroup('dark_mobile_visual_qa', {
        evidence:
          'Dark hover rows, centered icons and chips, code panels, drawers, and no horizontal scroll checked.',
      }),
    ]),
  });

  assert.equal(report.evidenceGroupsById.customer_surface_route_rendering.status, 'pass');
  assert.equal(report.evidenceGroupsById.accessibility_evidence.status, 'pass');
  assert.equal(report.evidenceGroupsById.dark_mobile_visual_qa.status, 'pass');
});

test('runner lets sanitized manual command evidence override default pending command evidence', async () => {
  const sourceRoot = '/tmp/pine-connect';
  const requiredSafeSource =
    'MCP Nexus tokens primitives profile account Keycloak admin audit operations withMarkdoc @markdoc/next.js build Scalar openapi tryIt redirects /docs /api-reference connected permissions';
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
    '## What changed',
    '## Docs migration',
    'Markdoc-authored docs replace Docusaurus with a new docs URL structure and redirects.',
    '## API reference',
    'Scalar-backed API reference',
    '## Redirects',
    '## Security boundaries unchanged',
    'backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, and Keycloak credential ownership remain unchanged',
    '## Operator rollout',
    'operator-owned production rollout',
    '## Validation evidence',
    'docs/templates/phase-6-release-gate-evidence.md',
  ].join('\n');
}
