import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase3SecurityReleaseEvidence,
  buildPhase3SecurityReleaseReport,
  defaultPhase3SecurityCommandChecks,
  defaultPhase3SecuritySourceManifest,
  formatSafePhase3SecurityReleaseError,
  requiredPhase3SecurityEvidenceIds,
  runPhase3SecurityReleaseReport,
} from './phase-3-security-release-report.mjs';

function group(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} evidence verified from committed source, tests, docs, and smoke reports`,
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
  return requiredPhase3SecurityEvidenceIds.map((id) => group(id, overrides[id] ?? {}));
}

test('builds a pass report when all required Phase 3 evidence groups pass', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups(),
    commandChecks: defaultPhase3SecurityCommandChecks.map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized local evidence`,
    })),
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.deepEqual(report.missingRequiredGroups, []);
  assert.match(report.markdown, /# Phase 3 Security Release Evidence/u);
  assert.match(report.markdown, /Phase 3 security release status: pass/u);

  for (const id of requiredPhase3SecurityEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('blocks when any required evidence group is missing', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups().filter((entry) => entry.id !== 'kms_vault'),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingRequiredGroups, ['kms_vault']);
  assert.match(report.markdown, /Missing required evidence groups: kms_vault/u);
});

test('blocks when any required evidence group is blocked', () => {
  const report = buildPhase3SecurityReleaseReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    evidenceGroups: allGroups({
      runtime_safety: {
        status: 'blocked',
        evidence: 'runtime safety release evidence is not complete',
      },
    }),
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.match(report.markdown, /runtime_safety/u);
  assert.match(report.markdown, /blocked/u);
});

test('rejects sensitive evidence keys and values before rendering', () => {
  assert.throws(
    () =>
      buildPhase3SecurityReleaseReport({
        evidenceGroups: allGroups({
          masking: {
            evidence: 'Bearer abc.def.ghi',
          },
        }),
      }),
    /Phase 3 security release validation failed/u,
  );

  assert.throws(
    () =>
      assertNoSensitivePhase3SecurityReleaseEvidence({
        refresh_token: 'raw-token-value',
      }),
    /Phase 3 security release validation failed/u,
  );
});

test('formats sensitive errors without echoing unsafe values', () => {
  const message = formatSafePhase3SecurityReleaseError(
    new Error('failed with client_secret=unsafe-value'),
  );

  assert.equal(
    message,
    'Phase 3 security release validation failed. Check sanitized local evidence.',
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
          'smoke:phase3:guardrails': 'node scripts/smoke/phase-3-production-guardrails-report.mjs',
          'smoke:phase3:audit-alerting': 'node scripts/smoke/phase-3-audit-alerting-report.mjs',
          'smoke:phase3:runtime-safety': 'node scripts/smoke/phase-3-runtime-safety-report.mjs',
          'smoke:phase3:high-risk-confirmation':
            'node scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
          'smoke:phase3:security-release':
            'node scripts/smoke/phase-3-security-release-report.mjs',
        },
      }),
    ],
  ]);

  for (const id of requiredPhase3SecurityEvidenceIds) {
    reads.set(`synthetic/${id}.txt`, `${id} pass configured masked-id synthetic-provider`);
  }

  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const normalized = String(filePath).replace(/^.*pine-connect\//u, '');
      if (reads.has(normalized)) {
        return reads.get(normalized);
      }
      return requiredPhase3SecurityEvidenceIds.join('\n');
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase3SecurityReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    outputPath: 'docs/templates/phase-3-security-release-evidence.md',
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    sourceManifest: requiredPhase3SecurityEvidenceIds.map((id) => ({
      id,
      label: `${id} evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: [id, 'pass'],
    })),
  });

  assert.equal(report.status, 'pass');
  const artifact = [...writes.values()].join('\n');
  assert.match(artifact, /Phase 3 security release status: pass/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('package script exists in the local workspace manifest', async () => {
  const packageJson = JSON.parse(
    await import('node:fs/promises').then((fs) => fs.readFile('package.json', 'utf8')),
  );

  assert.equal(
    packageJson.scripts['smoke:phase3:security-release'],
    'node scripts/smoke/phase-3-security-release-report.mjs',
  );
});

test('Markdoc changelog route exposes the Phase 3 release gate', async () => {
  const manifestPaths = defaultPhase3SecuritySourceManifest.flatMap((entry) => entry.paths);

  assert.equal(manifestPaths.some((path) => path === 'apps/docs/sidebars.ts'), false);
  assert.equal(manifestPaths.some((path) => path.startsWith('apps/docs/docs/')), false);
  assert.equal(
    manifestPaths.includes('apps/docs/src/content/docs/changelog/phase-3-security-release-gate.mdoc'),
    true,
  );

  const fs = await import('node:fs/promises');
  const [routes, validationGuide] = await Promise.all([
    fs.readFile('apps/docs/src/lib/docs-routes.json', 'utf8'),
    fs.readFile(
      'apps/docs/src/content/docs/changelog/phase-3-security-release-gate.mdoc',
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
  assert.match(validationGuide, /sourceRoute: \/validation\/phase-3-security-release-gate/u);
  assert.match(validationGuide, /pnpm smoke:phase3:security-release/u);
  assert.match(validationGuide, /docs\/templates\/phase-3-security-release-evidence\.md/u);
  assert.match(validationGuide, /Sensitive Evidence Boundary/u);
});
