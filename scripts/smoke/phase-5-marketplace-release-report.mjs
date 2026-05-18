import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const requiredPhase5MarketplaceReleaseEvidenceIds = [
  'marketplace_listing_review',
  'user_marketplace_discovery',
  'provider_analytics',
  'verification_badges',
  'organization_policy_enforcement',
  'commercial_usage_reporting',
  'audit_observability_masking',
  'docs_openapi',
];

export const requiredPhase5MarketplaceProductionEvidenceIds = [
  'production_marketplace_approval',
  'production_policy_validation',
  'production_provider_commercial_approval',
  'production_observability_routing',
  'production_rollout_rollback',
];

export const defaultPhase5MarketplaceCommandChecks = [
  {
    id: 'phase5_marketplace_release_tests',
    label: 'node --test scripts/smoke/phase-5-marketplace-release-report.test.mjs',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase5_marketplace_release',
    label: 'pnpm smoke:phase5:marketplace-release',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'docs_build',
    label: 'pnpm --filter @pine-connect/docs build',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
];

export const defaultPhase5MarketplaceReleaseOutputPath =
  'docs/templates/phase-5-marketplace-release-evidence.md';

export const defaultPhase5MarketplaceReleaseGeneratedAt = '2026-05-17T00:00:00.000Z';

export const safePhase5MarketplaceReleaseErrorMessage =
  'Phase 5 marketplace release validation failed. Check sanitized release evidence.';

export const defaultPhase5MarketplaceSourceManifest = [
  {
    id: 'marketplace_listing_review',
    label: 'Marketplace listing review and publication evidence',
    paths: [
      'apps/api/src/admin/admin-marketplace-listing-service.ts',
      'apps/api/src/developer/marketplace-listing-service.ts',
      'apps/api/src/__tests__/admin-marketplace-listing-route.test.ts',
      'apps/api/src/__tests__/developer-marketplace-listing-route.test.ts',
      'apps/docs/src/content/docs/admin/marketplace-review.mdoc',
    ],
    markers: ['marketplace listing', 'review', 'publish', 'audit'],
  },
  {
    id: 'user_marketplace_discovery',
    label: 'User marketplace discovery evidence',
    paths: [
      'apps/api/src/marketplace/user-marketplace-service.ts',
      'apps/api/src/routes/marketplace-route.ts',
      'apps/api/src/__tests__/user-marketplace-route.test.ts',
      'apps/web/src/components/marketplace-listing-grid-view.tsx',
      'apps/docs/src/content/docs/connectors/marketplace.mdoc',
    ],
    markers: ['marketplace', 'published', 'organization_policy_blocked', 'safe'],
  },
  {
    id: 'provider_analytics',
    label: 'Provider aggregate analytics evidence',
    paths: [
      'apps/api/src/developer/provider-analytics-service.ts',
      'apps/api/src/__tests__/developer-provider-analytics-route.test.ts',
      'packages/db/src/developer/kysely-provider-analytics-repository.ts',
      'apps/web/src/components/developer/developer-portal-view.tsx',
      'apps/docs/src/content/docs/connectors/provider-analytics.mdoc',
    ],
    markers: ['provider analytics', 'aggregate', 'privacy', 'report'],
  },
  {
    id: 'verification_badges',
    label: 'Marketplace verification badge evidence',
    paths: [
      'packages/registry/src/marketplace-verification-badges.ts',
      'apps/api/src/admin/admin-marketplace-badge-service.ts',
      'apps/api/src/__tests__/admin-marketplace-badge-route.test.ts',
      'packages/db/src/__tests__/marketplace-verification-badge-repository.test.ts',
      'apps/docs/src/content/docs/connectors/verification-badges.mdoc',
    ],
    markers: ['verification badge', 'evidence', 'security_sensitive', 'production_ready'],
  },
  {
    id: 'organization_policy_enforcement',
    label: 'Organization marketplace policy enforcement evidence',
    paths: [
      'packages/registry/src/organization-marketplace-policy.ts',
      'apps/api/src/organizations/organization-marketplace-policy-service.ts',
      'apps/api/src/__tests__/organization-marketplace-policy-route.test.ts',
      'packages/router/src/runtime-policy-service.ts',
      'packages/router/src/__tests__/runtime-policy-service.test.ts',
      'apps/docs/src/content/docs/admin/organization-policy.mdoc',
    ],
    markers: ['organization marketplace policy', 'runtime', 'template', 'fails closed'],
  },
  {
    id: 'commercial_usage_reporting',
    label: 'Commercial usage reporting evidence',
    paths: [
      'packages/registry/src/commercial-readiness.ts',
      'apps/api/src/admin/admin-commercial-service.ts',
      'apps/api/src/__tests__/admin-commercial-route.test.ts',
      'packages/db/src/__tests__/commercial-readiness-repository.test.ts',
      'apps/docs/src/content/docs/admin/commercial-readiness.mdoc',
    ],
    markers: ['commercial', 'usage report', 'aggregate', 'commercial_usage_report_generated'],
  },
  {
    id: 'audit_observability_masking',
    label: 'Audit, observability, and masking evidence',
    paths: [
      'packages/audit/src/audit-schemas.ts',
      'packages/audit/src/sensitive-metadata.ts',
      'packages/router/src/masking.ts',
      'packages/router/src/__tests__/masking.test.ts',
      'docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md',
    ],
    markers: ['audit', 'masked', 'sensitive', 'observability'],
  },
  {
    id: 'docs_openapi',
    label: 'Docs and OpenAPI evidence',
    paths: [
      'apps/docs/static/openapi/pine-connect-api.json',
      'apps/docs/src/content/api-reference.mdoc',
      'apps/docs/src/content/docs/changelog/phase-5-marketplace-release-gate.mdoc',
      'apps/docs/src/content/docs/admin/marketplace-review.mdoc',
      'apps/docs/src/content/docs/connectors/marketplace.mdoc',
      'apps/docs/src/content/docs/connectors/provider-analytics.mdoc',
      'apps/docs/src/content/docs/admin/commercial-readiness.mdoc',
      'apps/docs/src/content/docs/admin/organization-policy.mdoc',
    ],
    markers: ['openapi', 'marketplace', 'analytics', 'commercial', 'organization'],
  },
];

const evidenceStatuses = new Set(['pass', 'blocked', 'unsafe', 'pending']);
const releaseStatuses = new Set(['pass', 'blocked', 'unsafe']);
const sensitiveKeyPattern =
  /^(?:token|access[-_]?token|refresh[-_]?token|provider[-_]?token|client[-_]?secret|secret|cookie|password|authorization(?:[-_]?header)?|authorization[-_]?code|auth[-_]?code|callback[-_]?state|session|session[-_]?id|api[-_]?key|database[-_]?url|redis[-_]?url|private[-_]?key|credential|credential[-_]?ref|endpoint[-_]?url|raw[-_]?provider[-_]?response|provider[-_]?response[-_]?body|raw[-_]?prompt|raw[-_]?tool(?:[-_]?call)?[-_]?arguments?|user[-_]?id|customer[-_]?id|tenant[-_]?id|account[-_]?id|payment[-_]?credential|card[-_]?number)$/iu;
const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|basic\s+[A-Za-z0-9+/=]+|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|(?:client_secret|refresh_token|access_token|provider_token|api_key|password|session|state|code)\s*[:=]|authorization:\s*(?:bearer|basic)|provider response body\s*[:=]|raw provider response\s*[:=]|raw prompt\s*[:=]|raw tool(?:-call)? arguments?\s*[:=]|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|(?:sk|pk)_(?:live|test)_[a-z0-9_]{8,}|(?:\d[ -]?){13,19})/iu;

/**
 * Builds a deterministic, sanitized Phase 5 marketplace release-gate report.
 */
export function buildPhase5MarketplaceReleaseReport({
  now = () => new Date(),
  localEvidenceGroups,
  productionEvidenceGroups,
  commandChecks = defaultPhase5MarketplaceCommandChecks,
} = {}) {
  const normalizedLocalGroups = normalizeEvidenceGroups(localEvidenceGroups ?? [], {
    groupType: 'Phase 5 local evidence group',
    allowed: evidenceStatuses,
  });
  const normalizedProductionGroups = normalizeEvidenceGroups(
    productionEvidenceGroups ?? defaultPendingProductionEvidenceGroups(),
    {
      groupType: 'Phase 5 production evidence group',
      allowed: evidenceStatuses,
    },
  );
  const normalizedCommandChecks = normalizeChecks(commandChecks ?? [], {
    checkType: 'Phase 5 command check',
    allowed: evidenceStatuses,
  });

  const localRequiredSet = new Set(requiredPhase5MarketplaceReleaseEvidenceIds);
  const productionRequiredSet = new Set(requiredPhase5MarketplaceProductionEvidenceIds);
  const localGroupIds = new Set(normalizedLocalGroups.map((group) => group.id));
  const productionGroupIds = new Set(normalizedProductionGroups.map((group) => group.id));
  const missingRequiredLocalEvidenceGroups = requiredPhase5MarketplaceReleaseEvidenceIds.filter(
    (id) => !localGroupIds.has(id),
  );
  const missingRequiredProductionEvidenceGroups =
    requiredPhase5MarketplaceProductionEvidenceIds.filter((id) => !productionGroupIds.has(id));
  const unexpectedLocalEvidenceGroups = normalizedLocalGroups
    .map((group) => group.id)
    .filter((id) => !localRequiredSet.has(id));
  const unexpectedProductionEvidenceGroups = normalizedProductionGroups
    .map((group) => group.id)
    .filter((id) => !productionRequiredSet.has(id));

  assertNoSensitivePhase5MarketplaceReleaseEvidence({
    localEvidenceGroups: normalizedLocalGroups,
    productionEvidenceGroups: normalizedProductionGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredLocalEvidenceGroups,
    missingRequiredProductionEvidenceGroups,
    unexpectedLocalEvidenceGroups,
    unexpectedProductionEvidenceGroups,
  });

  const generatedAt = now().toISOString();
  const localReleaseStatus = resolveGroupStatus({
    evidenceGroups: normalizedLocalGroups,
    missingRequiredGroups: missingRequiredLocalEvidenceGroups,
    unexpectedGroups: unexpectedLocalEvidenceGroups,
  });
  const productionRolloutStatus = resolveGroupStatus({
    evidenceGroups: normalizedProductionGroups,
    missingRequiredGroups: missingRequiredProductionEvidenceGroups,
    unexpectedGroups: unexpectedProductionEvidenceGroups,
  });
  const commandStatus = resolveCheckStatus(normalizedCommandChecks);
  const markdown = renderMarkdown({
    generatedAt,
    localReleaseStatus,
    productionRolloutStatus,
    commandStatus,
    localEvidenceGroups: normalizedLocalGroups,
    productionEvidenceGroups: normalizedProductionGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredLocalEvidenceGroups,
    missingRequiredProductionEvidenceGroups,
    unexpectedLocalEvidenceGroups,
    unexpectedProductionEvidenceGroups,
  });

  const report = {
    generatedAt,
    localReleaseStatus,
    productionRolloutStatus,
    commandStatus,
    localEvidenceGroups: normalizedLocalGroups,
    productionEvidenceGroups: normalizedProductionGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredLocalEvidenceGroups,
    missingRequiredProductionEvidenceGroups,
    unexpectedLocalEvidenceGroups,
    unexpectedProductionEvidenceGroups,
    markdown,
  };

  assertNoSensitivePhase5MarketplaceReleaseEvidence(report);
  return report;
}

/**
 * Throws when Phase 5 marketplace release evidence contains sensitive material.
 */
export function assertNoSensitivePhase5MarketplaceReleaseEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) {
      return;
    }

    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current)) {
        throw new Error(safePhase5MarketplaceReleaseErrorMessage);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') {
      return;
    }

    if (typeof current !== 'object') {
      throw new Error(safePhase5MarketplaceReleaseErrorMessage);
    }

    if (seen.has(current)) {
      return;
    }
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) {
        visit(entry);
      }
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (sensitiveKeyPattern.test(key)) {
        throw new Error(safePhase5MarketplaceReleaseErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

/**
 * Formats CLI errors without echoing unsafe values from operator evidence.
 */
export function formatSafePhase5MarketplaceReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (sensitiveValuePattern.test(message) || sensitiveKeyPattern.test(message)) {
    return safePhase5MarketplaceReleaseErrorMessage;
  }

  return message;
}

/**
 * Runs the local Phase 5 marketplace release-gate report and writes sanitized Markdown.
 */
export async function runPhase5MarketplaceReleaseReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase5MarketplaceReleaseOutputPath,
  commandChecks = defaultPhase5MarketplaceCommandChecks,
  sourceManifest = defaultPhase5MarketplaceSourceManifest,
  evidenceJson = process.env.PHASE5_MARKETPLACE_RELEASE_PRODUCTION_EVIDENCE_JSON,
  now = () =>
    new Date(
      process.env.PHASE5_MARKETPLACE_RELEASE_GENERATED_AT ??
        defaultPhase5MarketplaceReleaseGeneratedAt,
    ),
} = {}) {
  const productionEvidenceGroups =
    evidenceJson === undefined || evidenceJson.trim() === ''
      ? undefined
      : parseEvidenceJson(evidenceJson);
  const localEvidenceGroups = await buildEvidenceGroupsFromSourceManifest({
    fileSystem,
    sourceRoot,
    sourceManifest,
  });
  const report = buildPhase5MarketplaceReleaseReport({
    now,
    localEvidenceGroups,
    productionEvidenceGroups,
    commandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 5 marketplace release evidence written to ${outputPath}`);
  return report;
}

function parseEvidenceJson(evidenceJson) {
  assertNoSensitivePhase5MarketplaceReleaseEvidence(evidenceJson);

  try {
    const parsed = JSON.parse(evidenceJson);
    assertNoSensitivePhase5MarketplaceReleaseEvidence(parsed);
    return parsed;
  } catch (error) {
    throw new Error(formatSafePhase5MarketplaceReleaseError(error));
  }
}

function defaultPendingProductionEvidenceGroups() {
  return [
    {
      id: 'production_marketplace_approval',
      label: 'Production marketplace launch approval',
      evidence:
        'Operator has not supplied sanitized production marketplace approval evidence for this release gate run.',
      checks: [
        {
          id: 'production_marketplace_review_approval',
          label: 'Marketplace launch review approval',
          evidence:
            'Pending sanitized approval reference for public marketplace launch readiness.',
        },
        {
          id: 'production_listing_publication_boundary',
          label: 'Listing publication boundary',
          evidence:
            'Pending sanitized confirmation that providers cannot self-approve production publication.',
        },
      ],
    },
    {
      id: 'production_policy_validation',
      label: 'Production marketplace policy validation',
      evidence:
        'Operator has not supplied sanitized production organization policy validation evidence.',
      checks: [
        {
          id: 'production_policy_visibility_validation',
          label: 'Organization policy visibility validation',
          evidence:
            'Pending sanitized evidence that marketplace visibility policy was validated for the target environment.',
        },
        {
          id: 'production_runtime_policy_validation',
          label: 'Runtime policy validation',
          evidence:
            'Pending sanitized evidence that runtime tool exposure respects organization policy.',
        },
      ],
    },
    {
      id: 'production_provider_commercial_approval',
      label: 'Production provider commercial approval',
      evidence:
        'Operator has not supplied sanitized production provider commercial readiness evidence.',
      checks: [
        {
          id: 'production_provider_commercial_review',
          label: 'Provider commercial readiness review',
          evidence:
            'Pending sanitized approval reference for provider commercial profile and usage reporting readiness.',
        },
        {
          id: 'production_commercial_non_payment_boundary',
          label: 'Commercial non-payment boundary',
          evidence:
            'Pending sanitized confirmation that production commercial launch does not add payment execution.',
        },
      ],
    },
    {
      id: 'production_observability_routing',
      label: 'Production observability routing',
      evidence:
        'Operator has not supplied sanitized production observability routing evidence.',
      checks: [
        {
          id: 'production_logs_metrics_audit_sinks',
          label: 'Logs, metrics, and audit sinks',
          evidence:
            'Pending sanitized evidence that production marketplace logs, metrics, and audit sinks are configured.',
        },
        {
          id: 'production_alert_routing',
          label: 'Alert routing',
          evidence:
            'Pending sanitized evidence that marketplace and commercial alerts route to owned escalation paths.',
        },
      ],
    },
    {
      id: 'production_rollout_rollback',
      label: 'Production rollout and rollback evidence',
      evidence:
        'Operator has not supplied sanitized production rollout and rollback evidence.',
      checks: [
        {
          id: 'production_staged_rollout',
          label: 'Staged rollout',
          evidence:
            'Pending sanitized evidence for staged marketplace enablement and launch communications.',
        },
        {
          id: 'production_rollback_plan',
          label: 'Rollback plan',
          evidence:
            'Pending sanitized rollback criteria and ownership evidence for production marketplace launch.',
        },
      ],
    },
  ].map((group) => ({
    ...group,
    status: 'pending',
    checks: group.checks.map((check) => ({
      ...check,
      status: 'pending',
    })),
  }));
}

async function buildEvidenceGroupsFromSourceManifest({
  fileSystem,
  sourceRoot,
  sourceManifest,
}) {
  const seenIds = new Set();
  const groups = [];

  for (const entry of sourceManifest) {
    const id = normalizeRequiredString(entry?.id, 'source manifest id');
    const label = normalizeRequiredString(entry?.label, `${id} label`);
    const paths = normalizeStringArray(entry?.paths, `${id} paths`);
    const markers = normalizeStringArray(entry?.markers, `${id} markers`);

    if (seenIds.has(id)) {
      throw new Error(`Duplicate source manifest group: ${id}`);
    }
    seenIds.add(id);

    const fileChecks = [];
    const markerChecks = [];
    const combinedSource = [];

    for (const relativePath of paths) {
      const resolvedPath = path.resolve(sourceRoot, relativePath);
      try {
        const content = await fileSystem.readFile(resolvedPath, 'utf8');
        combinedSource.push(String(content).toLocaleLowerCase());
        fileChecks.push({
          id: `${id}_${slugForId(relativePath)}_file`,
          label: `${relativePath} exists`,
          status: 'pass',
          evidence: `${relativePath} source artifact present`,
        });
      } catch {
        fileChecks.push({
          id: `${id}_${slugForId(relativePath)}_file`,
          label: `${relativePath} exists`,
          status: 'blocked',
          evidence: `${relativePath} source artifact missing`,
        });
      }
    }

    const combinedText = combinedSource.join('\n');

    for (const marker of markers) {
      const markerFound = combinedText.includes(marker.toLocaleLowerCase());
      markerChecks.push({
        id: `${id}_${slugForId(marker)}_marker`,
        label: `${id} marker ${marker}`,
        status: markerFound ? 'pass' : 'blocked',
        evidence: markerFound
          ? `${id} marker present: ${marker}`
          : `${id} marker missing: ${marker}`,
      });
    }

    const checks = [...fileChecks, ...markerChecks];
    groups.push({
      id,
      label,
      status: checks.every((check) => check.status === 'pass') ? 'pass' : 'blocked',
      evidence: `${paths.length} source artifact(s) checked; markers required: ${markers.join(
        ', ',
      )}`,
      checks,
    });
  }

  return groups;
}

function normalizeEvidenceGroups(evidenceGroups, { groupType, allowed }) {
  if (!Array.isArray(evidenceGroups)) {
    throw new Error(`${groupType} entries must be an array.`);
  }

  const seen = new Set();
  return evidenceGroups.map((group) => {
    const id = normalizeRequiredString(group?.id, `${groupType} id`);

    if (seen.has(id)) {
      throw new Error(`Duplicate ${groupType} id: ${id}`);
    }
    seen.add(id);

    const status = normalizeStatus(group?.status, allowed, `${groupType} ${id}`);
    const checks = normalizeChecks(group?.checks ?? [], {
      checkType: `${groupType} ${id} check`,
      allowed,
    });

    return {
      id,
      label: normalizeRequiredString(group?.label, `${groupType} ${id} label`),
      status,
      evidence: normalizeRequiredString(group?.evidence, `${groupType} ${id} evidence`),
      checks,
    };
  });
}

function normalizeChecks(checks, { checkType, allowed }) {
  if (!Array.isArray(checks)) {
    throw new Error(`${checkType} entries must be an array.`);
  }

  const seen = new Set();
  return checks.map((check) => {
    const id = normalizeRequiredString(check?.id, `${checkType} id`);

    if (seen.has(id)) {
      throw new Error(`Duplicate ${checkType} id: ${id}`);
    }
    seen.add(id);

    return {
      id,
      label: normalizeRequiredString(check?.label, `${checkType} ${id} label`),
      status: normalizeStatus(check?.status, allowed, `${checkType} ${id}`),
      evidence: normalizeRequiredString(check?.evidence, `${checkType} ${id} evidence`),
    };
  });
}

function normalizeRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  return value.trim();
}

function normalizeStringArray(value, fieldName) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty string array.`);
  }

  return value.map((entry, index) =>
    normalizeRequiredString(entry, `${fieldName} entry ${index + 1}`),
  );
}

function normalizeStatus(value, allowed, fieldName) {
  const status = normalizeRequiredString(value, `${fieldName} status`);

  if (!allowed.has(status)) {
    throw new Error(`${fieldName} status must be one of ${[...allowed].join(', ')}.`);
  }

  return status;
}

function resolveGroupStatus({ evidenceGroups, missingRequiredGroups, unexpectedGroups }) {
  if (evidenceGroups.some((group) => group.status === 'unsafe')) {
    return 'unsafe';
  }

  if (
    missingRequiredGroups.length > 0 ||
    unexpectedGroups.length > 0 ||
    evidenceGroups.some((group) => group.status !== 'pass')
  ) {
    return 'blocked';
  }

  return 'pass';
}

function resolveCheckStatus(commandChecks) {
  if (commandChecks.length === 0 || commandChecks.every((check) => check.status === 'pass')) {
    return 'pass';
  }

  if (commandChecks.some((check) => check.status === 'unsafe')) {
    return 'unsafe';
  }

  if (commandChecks.some((check) => check.status === 'blocked')) {
    return 'blocked';
  }

  return 'pending';
}

function renderMarkdown({
  generatedAt,
  localReleaseStatus,
  productionRolloutStatus,
  commandStatus,
  localEvidenceGroups,
  productionEvidenceGroups,
  commandChecks,
  missingRequiredLocalEvidenceGroups,
  missingRequiredProductionEvidenceGroups,
  unexpectedLocalEvidenceGroups,
  unexpectedProductionEvidenceGroups,
}) {
  const lines = [
    '# Phase 5 Marketplace Release Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Local release status: ${localReleaseStatus}`,
    `Production rollout status: ${productionRolloutStatus}`,
    `Command evidence status: ${commandStatus}`,
    '',
  ];

  if (missingRequiredLocalEvidenceGroups.length > 0) {
    lines.push(
      `Missing required local evidence groups: ${missingRequiredLocalEvidenceGroups.join(', ')}`,
      '',
    );
  }

  if (unexpectedLocalEvidenceGroups.length > 0) {
    lines.push(`Unexpected local evidence groups: ${unexpectedLocalEvidenceGroups.join(', ')}`, '');
  }

  if (missingRequiredProductionEvidenceGroups.length > 0) {
    lines.push(
      `Missing required production evidence groups: ${missingRequiredProductionEvidenceGroups.join(
        ', ',
      )}`,
      '',
    );
  }

  if (unexpectedProductionEvidenceGroups.length > 0) {
    lines.push(
      `Unexpected production evidence groups: ${unexpectedProductionEvidenceGroups.join(', ')}`,
      '',
    );
  }

  lines.push(
    '## Local Release Evidence',
    '',
    '| Group | Status | Evidence |',
    '| --- | --- | --- |',
  );

  for (const group of localEvidenceGroups) {
    lines.push(
      `| ${escapeMarkdownTableCell(group.id)} | ${escapeMarkdownTableCell(
        group.status,
      )} | ${escapeMarkdownTableCell(group.evidence)} |`,
    );
  }

  lines.push(
    '',
    '## Production Rollout Evidence',
    '',
    '| Group | Status | Evidence |',
    '| --- | --- | --- |',
  );

  for (const group of productionEvidenceGroups) {
    lines.push(
      `| ${escapeMarkdownTableCell(group.id)} | ${escapeMarkdownTableCell(
        group.status,
      )} | ${escapeMarkdownTableCell(group.evidence)} |`,
    );
  }

  lines.push(
    '',
    '## Command Evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
  );

  for (const check of commandChecks) {
    lines.push(
      `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
        check.status,
      )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    );
  }

  lines.push('', '## Local Evidence Details', '');
  appendGroupDetails(lines, localEvidenceGroups);

  lines.push('## Production Evidence Details', '');
  appendGroupDetails(lines, productionEvidenceGroups);

  lines.push(
    '## Release Boundaries',
    '',
    'This report is generated from committed Phase 5 marketplace, commercial, audit, docs, and OpenAPI artifacts plus optional sanitized operator-owned production evidence.',
    '',
    'A passing local release status proves source-derived marketplace listing review, user discovery, provider analytics, verification badge, organization policy, commercial reporting, audit, masking, observability, and docs evidence is present.',
    '',
    'Production rollout remains blocked until operators supply sanitized evidence for marketplace approval, policy validation, commercial approval, observability routing, and rollout or rollback ownership.',
    '',
    'This gate does not perform public launch, provider self-approval, payment execution, settlement, revenue share, live provider calls, or production infrastructure changes.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    'Do not include provider access credentials, refresh credentials, auth codes, callback state, identity credential values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, account identifiers, card numbers, or payment data in this evidence file.',
    '',
  );

  return lines.join('\n');
}

function appendGroupDetails(lines, evidenceGroups) {
  for (const group of evidenceGroups) {
    lines.push(`### ${escapeMarkdownText(group.label)}`, '');

    if (group.checks.length === 0) {
      lines.push('- No child checks were supplied.', '');
      continue;
    }

    for (const check of group.checks) {
      lines.push(
        `- ${check.status}: ${escapeMarkdownText(check.label)} - ${escapeMarkdownText(
          check.evidence,
        )}`,
      );
    }

    lines.push('');
  }
}

function escapeMarkdownTableCell(value) {
  return normalizeMarkdownLineBreaks(String(value)).replace(/\|/gu, '\\|');
}

function escapeMarkdownText(value) {
  return normalizeMarkdownLineBreaks(String(value));
}

function normalizeMarkdownLineBreaks(value) {
  return value.replace(/\r\n|\r|\n/gu, '<br>');
}

function slugForId(value) {
  return String(value)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .slice(0, 80);
}

const isCli =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  runPhase5MarketplaceReleaseReport()
    .then((report) => {
      if (!releaseStatuses.has(report.localReleaseStatus) || report.localReleaseStatus !== 'pass') {
        console.error(
          'Phase 5 marketplace local release status is blocked. Check sanitized evidence artifact.',
        );
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase5MarketplaceReleaseError(error));
      process.exitCode = 1;
    });
}
