import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  assertNoSensitivePhase5MarketplaceReleaseEvidence,
  buildPhase5MarketplaceReleaseReport,
  defaultPhase5MarketplaceCommandChecks,
  defaultPhase5MarketplaceReleaseGeneratedAt,
  defaultPhase5MarketplaceReleaseOutputPath,
  defaultPhase5MarketplaceSourceManifest,
  formatSafePhase5MarketplaceReleaseError,
  requiredPhase5MarketplaceProductionEvidenceIds,
  requiredPhase5MarketplaceReleaseEvidenceIds,
  runPhase5MarketplaceReleaseReport,
  safePhase5MarketplaceReleaseErrorMessage,
} from './phase-5-marketplace-release-report.mjs';

const requiredLocalIds = [
  'marketplace_listing_review',
  'user_marketplace_discovery',
  'provider_analytics',
  'verification_badges',
  'organization_policy_enforcement',
  'commercial_usage_reporting',
  'audit_observability_masking',
  'docs_openapi',
];

const requiredProductionIds = [
  'production_marketplace_approval',
  'production_policy_validation',
  'production_provider_commercial_approval',
  'production_observability_routing',
  'production_rollout_rollback',
];

function localGroup(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} verified from committed Phase 5 source, tests, docs, and OpenAPI output`,
    checks: [
      {
        id: `${id}_source`,
        label: `${id} source marker`,
        status: 'pass',
        evidence: `${id} marker present in committed source`,
      },
    ],
    ...overrides,
  };
}

function productionGroup(id, overrides = {}) {
  return {
    id,
    label: `${id} evidence`,
    status: 'pass',
    evidence: `${id} supplied as sanitized operator-owned production evidence`,
    checks: [
      {
        id: `${id}_operator_check`,
        label: `${id} operator check`,
        status: 'pass',
        evidence: `${id} approval reference recorded without sensitive values`,
      },
    ],
    ...overrides,
  };
}

function allLocalGroups(overrides = {}) {
  return requiredPhase5MarketplaceReleaseEvidenceIds.map((id) =>
    localGroup(id, overrides[id] ?? {}),
  );
}

function allProductionGroups(overrides = {}) {
  return requiredPhase5MarketplaceProductionEvidenceIds.map((id) =>
    productionGroup(id, overrides[id] ?? {}),
  );
}

test('exports the required Phase 5 marketplace release evidence contracts', () => {
  assert.deepEqual(requiredPhase5MarketplaceReleaseEvidenceIds, requiredLocalIds);
  assert.deepEqual(requiredPhase5MarketplaceProductionEvidenceIds, requiredProductionIds);
  assert.equal(
    defaultPhase5MarketplaceReleaseOutputPath,
    'docs/templates/phase-5-marketplace-release-evidence.md',
  );
});

test('package.json exposes the Phase 5 marketplace release smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase5:marketplace-release'],
    'node scripts/smoke/phase-5-marketplace-release-report.mjs',
  );
});

test('Markdoc docs expose the Phase 5 marketplace release validation guide', async () => {
  const manifestPaths = defaultPhase5MarketplaceSourceManifest.flatMap((entry) => entry.paths);

  assert.equal(manifestPaths.some((path) => path === 'apps/docs/sidebars.ts'), false);
  assert.equal(manifestPaths.some((path) => path.startsWith('apps/docs/docs/')), false);
  assert.equal(
    manifestPaths.includes('apps/docs/src/content/docs/admin/marketplace-review.mdoc'),
    true,
  );
  assert.equal(
    manifestPaths.includes(
      'apps/docs/src/content/docs/changelog/phase-5-marketplace-release-gate.mdoc',
    ),
    true,
  );

  const [routes, overview, validationGuide] = await Promise.all([
    fs.readFile(new URL('../../apps/docs/src/lib/docs-routes.json', import.meta.url), 'utf8'),
    fs.readFile(
      new URL('../../apps/docs/src/content/docs/changelog/overview.mdoc', import.meta.url),
      'utf8',
    ),
    fs.readFile(
      new URL(
        '../../apps/docs/src/content/docs/changelog/phase-5-marketplace-release-gate.mdoc',
        import.meta.url,
      ),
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
  assert.match(overview, /\/docs\/changelog\/phase-5-marketplace-release-gate/u);
  assert.match(validationGuide, /sourceRoute: \/validation\/phase-5-marketplace-release-gate/u);
  assert.match(validationGuide, /pnpm smoke:phase5:marketplace-release/u);
  assert.match(
    validationGuide,
    /docs\/templates\/phase-5-marketplace-release-evidence\.md/u,
  );
  assert.match(validationGuide, /production rollout remains blocked by default/u);
  assert.match(validationGuide, /sensitive evidence boundary/u);
});

test('builds a local pass report with production rollout blocked by default', () => {
  const report = buildPhase5MarketplaceReleaseReport({
    now: () => new Date('2026-05-17T00:00:00.000Z'),
    localEvidenceGroups: allLocalGroups(),
    commandChecks: defaultPhase5MarketplaceCommandChecks.map((check) => ({
      ...check,
      status: 'pass',
      evidence: `${check.id} completed with sanitized local evidence`,
    })),
  });

  assert.equal(report.localReleaseStatus, 'pass');
  assert.equal(report.productionRolloutStatus, 'blocked');
  assert.equal(report.productionEvidenceGroups.length, requiredProductionIds.length);
  assert.equal(
    report.productionEvidenceGroups.every((entry) => entry.status === 'pending'),
    true,
  );
  assert.deepEqual(report.missingRequiredLocalEvidenceGroups, []);
  assert.deepEqual(report.missingRequiredProductionEvidenceGroups, []);
  assert.deepEqual(report.unexpectedProductionEvidenceGroups, []);
  assert.match(report.markdown, /# Phase 5 Marketplace Release Evidence/u);
  assert.match(report.markdown, /Local release status: pass/u);
  assert.match(report.markdown, /Production rollout status: blocked/u);

  for (const id of requiredLocalIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredProductionIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('passes production rollout when sanitized operator evidence supplies every required group', () => {
  const report = buildPhase5MarketplaceReleaseReport({
    now: () => new Date('2026-05-17T00:00:00.000Z'),
    localEvidenceGroups: allLocalGroups(),
    productionEvidenceGroups: allProductionGroups(),
    commandChecks: [],
  });

  assert.equal(report.localReleaseStatus, 'pass');
  assert.equal(report.productionRolloutStatus, 'pass');
  assert.deepEqual(report.missingRequiredProductionEvidenceGroups, []);
  assert.deepEqual(report.unexpectedProductionEvidenceGroups, []);
  assert.match(report.markdown, /Production rollout status: pass/u);
});

test('blocks production rollout when evidence is missing or unexpected', () => {
  const missing = buildPhase5MarketplaceReleaseReport({
    localEvidenceGroups: allLocalGroups(),
    productionEvidenceGroups: allProductionGroups().filter(
      (entry) => entry.id !== 'production_policy_validation',
    ),
    commandChecks: [],
  });

  assert.equal(missing.localReleaseStatus, 'pass');
  assert.equal(missing.productionRolloutStatus, 'blocked');
  assert.deepEqual(missing.missingRequiredProductionEvidenceGroups, [
    'production_policy_validation',
  ]);
  assert.match(
    missing.markdown,
    /Missing required production evidence groups: production_policy_validation/u,
  );

  const unexpected = buildPhase5MarketplaceReleaseReport({
    localEvidenceGroups: allLocalGroups(),
    productionEvidenceGroups: [
      ...allProductionGroups(),
      productionGroup('public_marketplace_self_approval'),
    ],
    commandChecks: [],
  });

  assert.equal(unexpected.productionRolloutStatus, 'blocked');
  assert.deepEqual(unexpected.unexpectedProductionEvidenceGroups, [
    'public_marketplace_self_approval',
  ]);
  assert.match(
    unexpected.markdown,
    /Unexpected production evidence groups: public_marketplace_self_approval/u,
  );
});

test('rejects sensitive keys and values without echoing unsafe evidence', () => {
  assert.throws(
    () =>
      buildPhase5MarketplaceReleaseReport({
        localEvidenceGroups: allLocalGroups({
          audit_observability_masking: {
            evidence: 'Authorization: Bearer unsafe.token.value',
          },
        }),
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        payment_credential: 'unsafe-payment-reference',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        authorizationHeader: 'Bearer unsafe.token.value',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        evidence: 'client_secret: unsafe-value',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        evidence: 'api_key: unsafe-value',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        evidence: 'password: unsafe-value',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  assert.throws(
    () =>
      assertNoSensitivePhase5MarketplaceReleaseEvidence({
        evidence: 'refresh_token: unsafe-value',
      }),
    new RegExp(safePhase5MarketplaceReleaseErrorMessage, 'u'),
  );

  const message = formatSafePhase5MarketplaceReleaseError(
    new Error('failed with access_token=unsafe-value'),
  );

  assert.equal(message, safePhase5MarketplaceReleaseErrorMessage);
  assert.doesNotMatch(message, /unsafe-value/u);
});

test('runner writes the default artifact path through a fake filesystem', async () => {
  const writes = new Map();
  const sourceRoot = '/tmp/pine-connect';
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      const relativePath = path.relative(sourceRoot, String(filePath));
      return `${relativePath} local pass marketplace policy analytics commercial badge audit openapi`;
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase5MarketplaceReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    now: () => new Date('2026-05-17T00:00:00.000Z'),
    sourceManifest: requiredPhase5MarketplaceReleaseEvidenceIds.map((id) => ({
      id,
      label: `${id} source evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: [id, 'marketplace'],
    })),
  });

  const outputFile = path.resolve(sourceRoot, defaultPhase5MarketplaceReleaseOutputPath);
  const artifact = writes.get(outputFile);

  assert.equal(report.localReleaseStatus, 'pass');
  assert.equal(report.productionRolloutStatus, 'blocked');
  assert.equal(typeof artifact, 'string');
  assert.match(
    artifact,
    new RegExp(`Generated at: ${defaultPhase5MarketplaceReleaseGeneratedAt}`, 'u'),
  );
  assert.match(artifact, /Local release status: pass/u);
  assert.match(artifact, /Production rollout status: blocked/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token|payment credential/u);
});

test('runner accepts safe production evidence JSON and keeps local pass independent', async () => {
  const writes = new Map();
  const sourceRoot = '/tmp/pine-connect';
  const fileSystem = {
    async mkdir() {},
    async readFile(filePath) {
      return String(filePath);
    },
    async writeFile(filePath, content) {
      writes.set(String(filePath), String(content));
    },
  };

  const report = await runPhase5MarketplaceReleaseReport({
    fileSystem,
    logger: { log() {} },
    sourceRoot,
    evidenceJson: JSON.stringify(allProductionGroups()),
    now: () => new Date('2026-05-17T00:00:00.000Z'),
    sourceManifest: requiredPhase5MarketplaceReleaseEvidenceIds.map((id) => ({
      id,
      label: `${id} source evidence`,
      paths: [`synthetic/${id}.txt`],
      markers: ['tmp', 'pine-connect'],
    })),
  });

  const artifact = [...writes.values()].join('\n');
  assert.equal(report.localReleaseStatus, 'pass');
  assert.equal(report.productionRolloutStatus, 'pass');
  assert.match(artifact, /Production rollout status: pass/u);
  assert.doesNotMatch(artifact, /Bearer|client_secret|refresh_token/u);
});

test('escapes operator production evidence details before rendering Markdown', () => {
  const report = buildPhase5MarketplaceReleaseReport({
    localEvidenceGroups: allLocalGroups(),
    productionEvidenceGroups: allProductionGroups({
      production_marketplace_approval: {
        label: 'Production approval\n# injected heading',
        evidence: 'Approval reference\r- injected carriage bullet',
        checks: [
          {
            id: 'production_marketplace_review_approval',
            label: 'Approval label\r## injected carriage child heading',
            status: 'pass',
            evidence: 'Approval evidence\n- injected child bullet',
          },
        ],
      },
    }),
    commandChecks: [],
  });

  assert.doesNotMatch(report.markdown, /^# injected heading$/mu);
  assert.doesNotMatch(report.markdown, /^## injected child heading$/mu);
  assert.doesNotMatch(report.markdown, /^- injected bullet$/mu);
  assert.doesNotMatch(report.markdown, /^- injected child bullet$/mu);
  assert.doesNotMatch(report.markdown, /^## injected carriage child heading$/mu);
  assert.doesNotMatch(report.markdown, /^- injected carriage bullet$/mu);
  assert.match(report.markdown, /Production approval<br># injected heading/u);
  assert.match(report.markdown, /Approval reference<br>- injected carriage bullet/u);
  assert.match(report.markdown, /Approval label<br>## injected carriage child heading/u);
});
