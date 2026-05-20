import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8ReleaseReadinessSourceEvidenceIds = [
  'phase8_deployment_config_complete',
  'phase8_metadata_complete',
  'phase8_readiness_complete',
  'phase8_observability_complete',
  'phase8_promotion_gates_complete',
  'phase8_private_remote_client_complete',
  'phase8_tracker_closure',
  'release_readiness_smoke_script',
];

export const phase8ReleaseReadinessProductionEvidenceGroupIds = [
  'production_dns_tls',
  'production_secret_manager',
  'production_keycloak_realm',
  'production_managed_postgres',
  'production_managed_redis',
  'production_kms',
  'production_audit_and_alert_sinks',
  'production_observability_routing',
  'production_ci_promotion',
  'production_metadata_probe',
  'production_remote_client_probe',
  'production_phase7_visual_qa',
  'production_rollback_rehearsal',
  'production_release_approval',
];

export const defaultPhase8ReleaseReadinessOutputPath =
  'docs/templates/phase-8-production-readiness-evidence.md';
export const defaultPhase8ReleaseReadinessGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8ReleaseReadinessEvidenceErrorMessage =
  'Found sensitive Phase 8 release readiness evidence. Provide sanitized summaries only.';

const productionEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawReleaseEvidencePattern =
  /\braw\s+(?:logs?|metrics?|traces?|spans?|provider\s+payload|provider\s+response|prompts?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))\b/iu;
const traceparentPattern =
  /\btraceparent\s*[:=]\s*00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}\b/iu;
const kmsKeyIdPattern =
  /\b(?:kms\s+key\s+id|kmsKeyId|keyId)\b\s*[:=]?\s*(?:arn:aws:kms:[a-z0-9-]+:\d{12}:key\/[a-f0-9-]{36}|[a-f0-9]{8}-[a-f0-9-]{27})/iu;
const sensitiveReleaseKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'clientsecret',
  'databaseurl',
  'kmskeyid',
  'privatekey',
  'rawlogs',
  'rawmetrics',
  'rawprompt',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawrequestbody',
  'rawresponsebody',
  'rawspans',
  'rawtoolarguments',
  'rawtraces',
  'redisurl',
  'releasesecret',
  'session',
  'traceparent',
]);

const phase8ReleaseReadinessSourceManifest = [
  {
    id: 'phase8_deployment_config_complete',
    label: 'Phase 8 deployment config evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 66: Production Deployment Configuration', 'Status: Implemented locally'],
      },
      {
        path: 'scripts/smoke/phase-8-deployment-config-report.mjs',
        markers: ['buildPhase8DeploymentConfigReport', 'runPhase8DeploymentConfigReport'],
      },
      {
        path: 'docs/templates/phase-8-deployment-config-evidence.md',
        markers: ['Phase 8 deployment config source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_metadata_complete',
    label: 'Phase 8 metadata evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 67: Public OAuth And MCP Metadata Conformance', 'Status: Complete'],
      },
      {
        path: 'scripts/smoke/phase-8-metadata-report.mjs',
        markers: ['buildPhase8MetadataReport', 'runPhase8MetadataReport'],
      },
      {
        path: 'docs/templates/phase-8-metadata-evidence.md',
        markers: ['Phase 8 metadata source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_readiness_complete',
    label: 'Phase 8 runtime readiness evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 68: Runtime Health, Readiness, And Deployment Artifacts', 'Status: Complete'],
      },
      {
        path: 'scripts/smoke/phase-8-readiness-report.mjs',
        markers: ['buildPhase8ReadinessReport', 'runPhase8ReadinessReport'],
      },
      {
        path: 'docs/templates/phase-8-readiness-evidence.md',
        markers: ['Phase 8 readiness source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_observability_complete',
    label: 'Phase 8 observability evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 69: Managed Observability And Incident Runbooks', 'Status: Complete'],
      },
      {
        path: 'scripts/smoke/phase-8-observability-report.mjs',
        markers: ['buildPhase8ObservabilityReport', 'runPhase8ObservabilityReport'],
      },
      {
        path: 'docs/templates/phase-8-observability-evidence.md',
        markers: ['Phase 8 observability source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_promotion_gates_complete',
    label: 'Phase 8 promotion gates evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 70: CI/CD Promotion Gates And Release Evidence', 'Status: Complete'],
      },
      {
        path: 'scripts/smoke/phase-8-promotion-gates-report.mjs',
        markers: ['buildPhase8PromotionGatesReport', 'runPhase8PromotionGatesReport'],
      },
      {
        path: 'docs/templates/phase-8-promotion-gates-evidence.md',
        markers: ['Phase 8 promotion gates source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_private_remote_client_complete',
    label: 'Phase 8 private remote client evidence is complete',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 71: Private Remote MCP Client Readiness', 'Status: Complete'],
      },
      {
        path: 'scripts/smoke/phase-8-private-remote-client-report.mjs',
        markers: ['buildPhase8PrivateRemoteClientReport', 'runPhase8PrivateRemoteClientReport'],
      },
      {
        path: 'docs/templates/phase-8-private-remote-client-evidence.md',
        markers: ['Phase 8 private remote client source status: pass'],
      },
    ],
  },
  {
    id: 'phase8_tracker_closure',
    label: 'Phase 8 tracker closure is documented',
    paths: [
      {
        path: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
        markers: [
          'Complete Slice 72 Phase 8 Production Readiness Closure',
          'Phase 8 is locally complete',
          'Operator-owned production actions remain',
        ],
      },
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['**Status:** Locally complete', 'Slice 72: Phase 8 Production Readiness Closure'],
      },
    ],
  },
  {
    id: 'release_readiness_smoke_script',
    label: 'Phase 8 release readiness smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-8-release-readiness-report.mjs',
        markers: [
          'phase8ReleaseReadinessSourceEvidenceIds',
          'phase8ReleaseReadinessProductionEvidenceGroupIds',
          'buildPhase8ReleaseReadinessReport',
          'runPhase8ReleaseReadinessReport',
          'assertNoSensitivePhase8ReleaseReadinessEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-8-release-readiness-report.test.mjs',
        markers: [
          'rejects sensitive or unsafe production readiness evidence',
          'writes the release readiness evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase8:release-readiness'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 production readiness closure evidence.
 */
export async function buildPhase8ReleaseReadinessReport({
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
  const markdown = renderPhase8ReleaseReadinessMarkdown({
    generatedAt,
    productionEvidenceGroups,
    productionEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8ReleaseReadinessEvidence(markdown);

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
 * Writes the Phase 8 production readiness evidence template and returns the report.
 */
export async function runPhase8ReleaseReadinessReport({
  now = () => new Date(),
  outputPath = defaultPhase8ReleaseReadinessOutputPath,
  productionEvidenceJson = process.env.PHASE8_RELEASE_READINESS_PRODUCTION_EVIDENCE_JSON,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8ReleaseReadinessReport({
    now,
    productionEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8ReleaseReadinessEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafeReleaseEvidence(value);
  } catch {
    throw new Error(safePhase8ReleaseReadinessEvidenceErrorMessage);
  }
}

function assertNoUnsafeReleaseEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanReleaseString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) scanReleaseString(decoded);
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8ReleaseReadinessEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveReleaseKey(key) || isSensitiveReleaseKey(decodeEvidenceText(key))) {
        throw new Error(safePhase8ReleaseReadinessEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanReleaseString(value) {
  if (
    unsafeRawReleaseEvidencePattern.test(value) ||
    traceparentPattern.test(value) ||
    kmsKeyIdPattern.test(value)
  ) {
    throw new Error(safePhase8ReleaseReadinessEvidenceErrorMessage);
  }
}

function isSensitiveReleaseKey(key) {
  return sensitiveReleaseKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8ReleaseReadinessSourceManifest) {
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
            ? `${entry.path} contains required release readiness markers.`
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
      problems.push('Production readiness evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8ReleaseReadinessEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && productionEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8ReleaseReadinessProductionEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown production readiness evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate production readiness evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown production readiness evidence status for ${id}.`);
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

  const groups = phase8ReleaseReadinessProductionEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized operator-owned Phase 8 production readiness evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'production_readiness_evidence_input',
      label: 'Production readiness evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8ReleaseReadinessEvidence(groups);
  return groups;
}

function parseProductionEvidenceJson(productionEvidenceJson) {
  if (typeof productionEvidenceJson !== 'string' || productionEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(productionEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 production readiness evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 production readiness evidence JSON must be valid JSON.');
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
      if (nextDecoded === decoded) return decoded;
      decoded = nextDecoded;
    } catch {
      return decoded;
    }
  }

  return decoded;
}

function renderPhase8ReleaseReadinessMarkdown({
  generatedAt,
  productionEvidenceGroups,
  productionEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8ReleaseReadinessSourceEvidenceIds.map((id) => {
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

  return `# Phase 8 Production Readiness Evidence

Generated: ${generatedAt}

Phase 8 release readiness source status: ${sourceStatus}
Production readiness evidence status: ${productionEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Production Readiness Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${productionRows.join('\n')}

## Approval Boundary

Phase 8 local completion does not deploy production. Production approval remains blocked until all
operator-owned evidence groups are supplied as sanitized pass summaries.

## No-Secrets Boundary

Do not commit credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, KMS key
IDs, private keys, passwords, API keys, stack traces with secrets, cookies, auth codes, or session
identifiers.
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
  const report = await runPhase8ReleaseReadinessReport({
    now: () => new Date(defaultPhase8ReleaseReadinessGeneratedAt),
  });

  console.log(`Phase 8 release readiness source: ${report.sourceStatus}`);
  console.log(`Phase 8 production readiness evidence: ${report.productionEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8ReleaseReadinessOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
