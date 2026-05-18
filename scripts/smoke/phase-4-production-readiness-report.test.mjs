import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase4ProductionReadinessEvidence,
  buildPhase4ProductionReadinessReport,
  defaultPhase4ProductionReadinessGeneratedAt,
  defaultPhase4ProductionReadinessOutputPath,
  formatSafePhase4ProductionReadinessError,
  requiredPhase4ProductionReadinessEvidenceIds,
  runPhase4ProductionReadinessReport,
} from './phase-4-production-readiness-report.mjs';

function group(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} completed with sanitized operator-owned production evidence`,
    checks: [
      {
        id: `${id}_operator_check`,
        label: `${id} operator check`,
        status: 'pass',
        evidence: `${id} operator evidence reference recorded without secrets`,
      },
    ],
    ...overrides,
  };
}

function allGroups(overrides = {}) {
  return requiredPhase4ProductionReadinessEvidenceIds.map((id) =>
    group(id, overrides[id] ?? {}),
  );
}

test('default Phase 4 production readiness report is blocked with all groups pending', () => {
  const report = buildPhase4ProductionReadinessReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingRequiredGroups, []);
  assert.deepEqual(report.unexpectedGroups, []);
  assert.equal(
    report.evidenceGroups.every((entry) => entry.status === 'pending'),
    true,
  );
  assert.match(report.markdown, /# Phase 4 Production Readiness Evidence/u);
  assert.match(report.markdown, /Phase 4 production readiness status: blocked/u);
  assert.match(report.markdown, /operator-owned production evidence/u);
});

test('passes only when every required production readiness group is supplied and passing', () => {
  const report = buildPhase4ProductionReadinessReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: allGroups(),
  });

  assert.equal(report.status, 'pass');
  assert.deepEqual(report.missingRequiredGroups, []);
  assert.deepEqual(report.unexpectedGroups, []);
  for (const id of requiredPhase4ProductionReadinessEvidenceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('blocks when any production readiness group is missing', () => {
  const report = buildPhase4ProductionReadinessReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: allGroups().filter((entry) => entry.id !== 'production_allow_listing'),
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingRequiredGroups, ['production_allow_listing']);
  assert.match(report.markdown, /Missing required evidence groups: production_allow_listing/u);
});

test('blocks when unexpected production readiness groups are supplied', () => {
  const report = buildPhase4ProductionReadinessReport({
    now: () => new Date('2026-05-15T00:00:00.000Z'),
    evidenceGroups: [...allGroups(), group('marketplace_public_launch')],
  });

  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.unexpectedGroups, ['marketplace_public_launch']);
  assert.match(report.markdown, /Unexpected evidence groups: marketplace_public_launch/u);
});

test('rejects sensitive production readiness evidence without echoing unsafe values', () => {
  assert.throws(
    () =>
      buildPhase4ProductionReadinessReport({
        evidenceGroups: allGroups({
          credential_provisioning: {
            evidence: 'Authorization: Bearer unsafe.token.value',
          },
        }),
      }),
    /Phase 4 production readiness validation failed/u,
  );

  assert.throws(
    () =>
      assertNoSensitivePhase4ProductionReadinessEvidence({
        client_secret: 'unsafe-secret-value',
      }),
    /Phase 4 production readiness validation failed/u,
  );

  const message = formatSafePhase4ProductionReadinessError(
    new Error('failed with access_token=unsafe-value'),
  );
  assert.equal(
    message,
    'Phase 4 production readiness validation failed. Check sanitized operator evidence.',
  );
  assert.doesNotMatch(message, /unsafe-value/u);
});

test('runner writes a blocked default artifact with deterministic timestamp', async () => {
  const writes = new Map();
  const fileSystem = {
    async mkdir() {},
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase4ProductionReadinessReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
  });

  assert.equal(report.status, 'blocked');
  const artifact = [...writes.values()].join('\n');
  assert.match(
    artifact,
    new RegExp(`Generated at: ${defaultPhase4ProductionReadinessGeneratedAt}`, 'u'),
  );
  assert.match(artifact, /Phase 4 production readiness status: blocked/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('runner accepts safe operator JSON evidence and writes a pass artifact', async () => {
  const writes = new Map();
  const fileSystem = {
    async mkdir() {},
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase4ProductionReadinessReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot: '/tmp/pine-connect',
    evidenceJson: JSON.stringify(allGroups()),
    now: () => new Date('2026-05-15T00:00:00.000Z'),
  });

  assert.equal(report.status, 'pass');
  const artifact = [...writes.values()].join('\n');
  assert.match(artifact, /Phase 4 production readiness status: pass/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('package script and Markdoc changelog route expose the production readiness gate', async () => {
  const fs = await import('node:fs/promises');
  const [packageJsonSource, routes, validationGuide] = await Promise.all([
    fs.readFile('package.json', 'utf8'),
    fs.readFile('apps/docs/src/lib/docs-routes.json', 'utf8'),
    fs.readFile(
      'apps/docs/src/content/docs/changelog/phase-4-production-readiness.mdoc',
      'utf8',
    ),
  ]);
  const packageJson = JSON.parse(packageJsonSource);

  assert.equal(
    packageJson.scripts['smoke:phase4:production-readiness'],
    'node scripts/smoke/phase-4-production-readiness-report.mjs',
  );
  assert.deepEqual(
    JSON.parse(routes).find((route) => route.source === '/validation/:slug'),
    {
      source: '/validation/:slug',
      destination: '/docs/changelog/:slug',
      permanent: true,
    },
  );
  assert.match(validationGuide, /sourceRoute: \/validation\/phase-4-production-readiness/u);
  assert.match(validationGuide, /pnpm smoke:phase4:production-readiness/u);
  assert.match(validationGuide, /docs\/templates\/phase-4-production-readiness-evidence\.md/u);
  assert.match(validationGuide, /operator-owned production readiness gate/u);
  assert.match(validationGuide, /operator evidence/u);
  assert.match(validationGuide, /Sensitive Evidence Boundary/u);
});

test('uses the expected tracked artifact path', () => {
  assert.equal(
    defaultPhase4ProductionReadinessOutputPath,
    'docs/templates/phase-4-production-readiness-evidence.md',
  );
});
