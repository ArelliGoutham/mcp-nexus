import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase4DeveloperReleaseEvidence,
  buildPhase4DeveloperReleaseReport,
  defaultPhase4DeveloperCommandChecks,
  defaultPhase4DeveloperReleaseGeneratedAt,
  defaultPhase4DeveloperSourceManifest,
  formatSafePhase4DeveloperReleaseError,
  requiredPhase4DeveloperReleaseEvidenceIds,
  runPhase4DeveloperReleaseReport,
} from './phase-4-developer-release-report.mjs';

function group(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} evidence verified from committed Phase 4 source, tests, docs, and smoke reports`,
    checks: [
      {
        id: `${id}_source`,
        label: `${id} source marker`,
        status: 'pass',
        evidence: `${id} source marker present`,
      },
    ],
    ...overrides,
  };
}

function allGroups(overrides = {}) {
  return requiredPhase4DeveloperReleaseEvidenceIds.map((id) => group(id, overrides[id] ?? {}));
}

test('builds a pass report when all required Phase 4 developer evidence groups pass', () => {
  const report = buildPhase4DeveloperReleaseReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: allGroups(),
    commandChecks: defaultPhase4DeveloperCommandChecks.map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized local evidence`,
    })),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.deepEqual(report.missingRequiredGroups, []);
  assert.deepEqual(report.unexpectedGroups, []);
  assert.match(report.markdown, /# Phase 4 Developer Release Evidence/u);
  assert.match(report.markdown, /Phase 4 developer release status: pass/u);

  for (const id of requiredPhase4DeveloperReleaseEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('blocks when any required evidence group is missing', () => {
  const report = buildPhase4DeveloperReleaseReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: allGroups().filter((entry) => entry.id !== 'developer_identity_membership'),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingRequiredGroups, ['developer_identity_membership']);
  assert.match(report.markdown, /Missing required evidence groups: developer_identity_membership/u);
});

test('blocks when any required evidence group is blocked', () => {
  const report = buildPhase4DeveloperReleaseReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: allGroups({
      endpoint_validation: {
        status: 'blocked',
        evidence: 'endpoint validation release evidence is not complete',
      },
    }),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.match(report.markdown, /endpoint_validation/u);
  assert.match(report.markdown, /blocked/u);
});

test('blocks when unexpected evidence groups are supplied', () => {
  const report = buildPhase4DeveloperReleaseReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: [...allGroups(), group('unexpected_marketplace_self_approval')],
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.unexpectedGroups, ['unexpected_marketplace_self_approval']);
  assert.match(report.markdown, /Unexpected evidence groups: unexpected_marketplace_self_approval/u);
});

test('rejects sensitive evidence keys and values before rendering', () => {
  assert.throws(
    () =>
      buildPhase4DeveloperReleaseReport({
        evidenceGroups: allGroups({
          audit_masking: {
            evidence: 'Bearer abc.def.ghi',
          },
        }),
      }),
    /Phase 4 developer release validation failed/u,
  );

  assert.throws(
    () =>
      assertNoSensitivePhase4DeveloperReleaseEvidence({
        client_secret: 'raw-secret-value',
      }),
    /Phase 4 developer release validation failed/u,
  );
});

test('formats sensitive errors without echoing unsafe values', () => {
  const message = formatSafePhase4DeveloperReleaseError(
    new Error('failed with refresh_token=unsafe-value'),
  );

  assert.equal(
    message,
    'Phase 4 developer release validation failed. Check sanitized local evidence.',
  );
  assert.doesNotMatch(message, /unsafe-value/u);
});

test('writes the sanitized Markdown artifact through the CLI runner', async () => {
  const writes = new Map();
  const reads = new Map([
    [
      'package.json',
      JSON.stringify({
        scripts: {
          'smoke:phase4:developer-release':
            'node scripts/smoke/phase-4-developer-release-report.mjs',
        },
      }),
    ],
  ]);

  for (const id of requiredPhase4DeveloperReleaseEvidenceIds) {
    reads.set(`synthetic/${id}.txt`, `${id} pass provider developer review validation audit masked`);
  }

  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const normalized = String(filePath).replace(/^.*pine-connect\//u, '');
      if (reads.has(normalized)) {
        return reads.get(normalized);
      }
      return requiredPhase4DeveloperReleaseEvidenceIds.join('\n');
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase4DeveloperReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    outputPath: 'docs/templates/phase-4-developer-release-evidence.md',
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    sourceManifest: requiredPhase4DeveloperReleaseEvidenceIds.map((id) => ({
      id,
      label: `${id} evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: [id, 'pass'],
    })),
  });

  assert.equal(report.status, 'pass');
  const artifact = [...writes.values()].join('\n');
  assert.match(artifact, /Phase 4 developer release status: pass/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('uses a deterministic default generated timestamp for tracked release evidence', async () => {
  const writes = [];
  const fileSystem = {
    async mkdir() {},
    async readFile() {
      return requiredPhase4DeveloperReleaseEvidenceIds.join('\n');
    },
    async writeFile(_filePath, content) {
      writes.push(String(content));
    },
  };

  await runPhase4DeveloperReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    sourceManifest: requiredPhase4DeveloperReleaseEvidenceIds.map((id) => ({
      id,
      label: `${id} evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: [id],
    })),
  });

  assert.match(
    writes[0],
    new RegExp(`Generated at: ${defaultPhase4DeveloperReleaseGeneratedAt}`, 'u'),
  );
});

test('package script exists in the local workspace manifest', async () => {
  const packageJson = JSON.parse(
    await import('node:fs/promises').then((fs) => fs.readFile('package.json', 'utf8')),
  );

  assert.equal(
    packageJson.scripts['smoke:phase4:developer-release'],
    'node scripts/smoke/phase-4-developer-release-report.mjs',
  );
});

test('Markdoc changelog route exposes the Phase 4 developer release gate', async () => {
  const manifestPaths = defaultPhase4DeveloperSourceManifest.flatMap((entry) => entry.paths);

  assert.equal(manifestPaths.some((path) => path === 'apps/docs/sidebars.ts'), false);
  assert.equal(manifestPaths.some((path) => path.startsWith('apps/docs/docs/')), false);
  assert.equal(
    manifestPaths.includes('apps/docs/src/content/docs/connectors/provider-onboarding.mdoc'),
    true,
  );
  assert.equal(
    manifestPaths.includes(
      'apps/docs/src/content/docs/changelog/phase-4-developer-release-gate.mdoc',
    ),
    true,
  );

  const fs = await import('node:fs/promises');
  const [routes, validationGuide] = await Promise.all([
    fs.readFile('apps/docs/src/lib/docs-routes.json', 'utf8'),
    fs.readFile(
      'apps/docs/src/content/docs/changelog/phase-4-developer-release-gate.mdoc',
      'utf8',
    ),
  ]);

  assert.deepEqual(
    JSON.parse(routes).find((route) => route.source === '/validation/:slug'),
    {
      source: '/validation/:slug',
      destination: '/docs/changelog/:slug',
      permanent: true,
    },
  );
  assert.match(validationGuide, /sourceRoute: \/validation\/phase-4-developer-release-gate/u);
  assert.match(validationGuide, /pnpm smoke:phase4:developer-release/u);
  assert.match(validationGuide, /docs\/templates\/phase-4-developer-release-evidence\.md/u);
  assert.match(validationGuide, /Phase 4 Production Readiness/u);
  assert.match(validationGuide, /Sensitive Evidence Boundary/u);
});
