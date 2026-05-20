import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8PromotionGatesSourceEvidenceIds = [
  'ci_command_matrix_docs',
  'promotion_evidence_template',
  'release_artifact_integrity_checks',
  'rollback_decision_checklist',
  'promotion_gate_smoke_script',
];

export const phase8PromotionGatesProductionEvidenceGroupIds = [
  'ci_typecheck_lint_tests',
  'ci_openapi_docs_build',
  'ci_phase8_smoke_suite',
  'ci_no_secrets_scan',
  'release_artifact_checksums',
  'migration_plan_review',
  'pre_promotion_readiness',
  'post_promotion_metadata_probe',
  'post_promotion_remote_client_probe',
  'rollback_rehearsal',
];

export const defaultPhase8PromotionGatesOutputPath =
  'docs/templates/phase-8-promotion-gates-evidence.md';
export const defaultPhase8PromotionGatesGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8PromotionGatesEvidenceErrorMessage =
  'Found sensitive Phase 8 promotion gates evidence. Provide sanitized summaries only.';

const productionEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawPromotionEvidencePattern =
  /\braw\s+(?:logs?|metrics?|traces?|spans?|provider\s+payload|provider\s+response|prompts?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))\b/iu;
const traceparentPattern =
  /\btraceparent\s*[:=]\s*00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}\b/iu;
const sensitivePromotionKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'clientsecret',
  'databaseurl',
  'privatekey',
  'rawlogs',
  'rawmetrics',
  'rawprompt',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawspans',
  'rawtoolarguments',
  'rawtraces',
  'redisurl',
  'session',
  'traceparent',
]);

const phase8PromotionGatesSourceManifest = [
  {
    id: 'ci_command_matrix_docs',
    label: 'CI command matrix is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/release-promotion.mdoc',
        markers: [
          'Release promotion',
          'CI command matrix',
          'pnpm typecheck',
          'pnpm lint',
          'pnpm test',
          'pnpm docs:openapi',
          'pnpm smoke:phase8:promotion-gates',
        ],
      },
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: ['Release promotion', '/docs/admin/release-promotion'],
      },
    ],
  },
  {
    id: 'promotion_evidence_template',
    label: 'Promotion evidence groups are documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/release-promotion.mdoc',
        markers: [
          'Promotion evidence groups',
          'ci_typecheck_lint_tests',
          'ci_openapi_docs_build',
          'ci_phase8_smoke_suite',
          'ci_no_secrets_scan',
          'release_artifact_checksums',
          'rollback_rehearsal',
        ],
      },
    ],
  },
  {
    id: 'release_artifact_integrity_checks',
    label: 'Release artifact integrity checks are documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/release-promotion.mdoc',
        markers: [
          'Release artifact integrity checks',
          'Build once and promote the same artifact across environments',
          'Record artifact name, build identifier, commit SHA, and checksum status',
          'Verify generated OpenAPI and docs artifacts match the release commit',
        ],
      },
    ],
  },
  {
    id: 'rollback_decision_checklist',
    label: 'Rollback decision checklist is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/release-promotion.mdoc',
        markers: [
          'Rollback decision checklist',
          'Production config validation fails',
          'MCP bearer challenge is missing protected-resource metadata',
          'A release artifact checksum does not match the reviewed artifact',
          'Evidence rules',
        ],
      },
    ],
  },
  {
    id: 'promotion_gate_smoke_script',
    label: 'Promotion gates smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-8-promotion-gates-report.mjs',
        markers: [
          'phase8PromotionGatesSourceEvidenceIds',
          'phase8PromotionGatesProductionEvidenceGroupIds',
          'buildPhase8PromotionGatesReport',
          'runPhase8PromotionGatesReport',
          'assertNoSensitivePhase8PromotionGatesEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-8-promotion-gates-report.test.mjs',
        markers: [
          'rejects sensitive or unsafe production promotion evidence',
          'writes the promotion gates evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase8:promotion-gates'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 CI/CD promotion gates evidence.
 */
export async function buildPhase8PromotionGatesReport({
  now = () => new Date(),
  productionEvidenceJson,
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const productionEvidenceGroups = normalizeProductionEvidenceGroups(productionEvidenceJson);
  const productionEvidenceStatus = productionEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase8PromotionGatesMarkdown({
    generatedAt,
    productionEvidenceGroups,
    productionEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8PromotionGatesEvidence(markdown);

  return {
    generatedAt,
    markdown,
    productionEvidenceGroups,
    productionEvidenceStatus,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 8 promotion gates evidence template and returns the report.
 */
export async function runPhase8PromotionGatesReport({
  now = () => new Date(),
  outputPath = defaultPhase8PromotionGatesOutputPath,
  productionEvidenceJson = process.env.PHASE8_PROMOTION_GATES_PRODUCTION_EVIDENCE_JSON,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8PromotionGatesReport({
    now,
    productionEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8PromotionGatesEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafePromotionEvidence(value);
  } catch {
    throw new Error(safePhase8PromotionGatesEvidenceErrorMessage);
  }
}

function assertNoUnsafePromotionEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanPromotionString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanPromotionString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8PromotionGatesEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitivePromotionKey(key) || isSensitivePromotionKey(decodeEvidenceText(key))) {
        throw new Error(safePhase8PromotionGatesEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanPromotionString(value) {
  if (unsafeRawPromotionEvidencePattern.test(value) || traceparentPattern.test(value)) {
    throw new Error(safePhase8PromotionGatesEvidenceErrorMessage);
  }
}

function isSensitivePromotionKey(key) {
  return sensitivePromotionKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8PromotionGatesSourceManifest) {
    for (const entry of group.paths) {
      const filePath = path.join(rootDir, entry.path);
      const content = await readOptionalFile(filePath);

      if (content === null) {
        checks.push({
          id: `${group.id}:${entry.path}`,
          label: `${group.label}: ${entry.path}`,
          status: 'blocked',
          evidence: `Missing required file ${entry.path}.`,
        });
        continue;
      }

      const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
      checks.push({
        id: `${group.id}:${entry.path}`,
        label: `${group.label}: ${entry.path}`,
        status: missingMarkers.length === 0 ? 'pass' : 'blocked',
        evidence:
          missingMarkers.length === 0
            ? `${entry.path} contains required promotion gate markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizeProductionEvidenceGroups(productionEvidenceJson) {
  const parsedEntries = parseProductionEvidenceJson(productionEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Production promotion evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8PromotionGatesEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && productionEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8PromotionGatesProductionEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown production promotion evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate production promotion evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown production promotion evidence status for ${id}.`);
      continue;
    }

    if (evidence.length === 0) {
      problems.push(`Missing sanitized evidence summary for ${id}.`);
      continue;
    }

    providedById.set(id, {
      id,
      label: humanizeEvidenceGroupId(id),
      status,
      evidence,
    });
  }

  const groups = phase8PromotionGatesProductionEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized operator-owned production promotion evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'production_promotion_evidence_input',
      label: 'Production promotion evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8PromotionGatesEvidence(groups);
  return groups;
}

function parseProductionEvidenceJson(productionEvidenceJson) {
  if (typeof productionEvidenceJson !== 'string' || productionEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(productionEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 production promotion evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 production promotion evidence JSON must be valid JSON.');
  }
}

function humanizeEvidenceGroupId(id) {
  return id
    .split('_')
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(' ');
}

function decodeEvidenceText(value) {
  let decoded = value;
  for (let decodeCount = 0; decodeCount < 2; decodeCount += 1) {
    try {
      const nextDecoded = decodeURIComponent(decoded);
      if (nextDecoded === decoded) {
        return decoded;
      }
      decoded = nextDecoded;
    } catch {
      return decoded;
    }
  }

  return decoded;
}

function renderPhase8PromotionGatesMarkdown({
  generatedAt,
  productionEvidenceGroups,
  productionEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8PromotionGatesSourceEvidenceIds.map((id) => {
    const groupChecks = sourceChecks.filter((check) => check.id.startsWith(`${id}:`));
    const status = groupChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
    const evidence =
      groupChecks.length === 0
        ? 'No source checks were registered.'
        : `${groupChecks.filter((check) => check.status === 'pass').length}/${groupChecks.length} source checks passed.`;

    return `| ${id} | ${status} | ${evidence} |`;
  });
  const sourceCheckRows = sourceChecks.map(
    (check) =>
      `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );
  const productionRows = productionEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 8 Promotion Gates Evidence

Generated: ${generatedAt}

Phase 8 promotion gates source status: ${sourceStatus}
Production promotion evidence status: ${productionEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Production Promotion Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${productionRows.join('\n')}

## No-Secrets Boundary

Do not commit credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, KMS key
IDs, private keys, passwords, API keys, stack traces with secrets, or session identifiers.
`;
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
}

function normalizeRootDir(rootDir) {
  return path.resolve(typeof rootDir === 'string' ? rootDir : fileURLToPath(rootDir));
}

async function readOptionalFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const report = await runPhase8PromotionGatesReport({
    now: () => new Date(defaultPhase8PromotionGatesGeneratedAt),
  });

  console.log(`Phase 8 promotion gates source: ${report.sourceStatus}`);
  console.log(`Phase 8 production promotion evidence: ${report.productionEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8PromotionGatesOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
