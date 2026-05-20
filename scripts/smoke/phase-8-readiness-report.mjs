import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8ReadinessSourceEvidenceIds = [
  'ready_route_contract',
  'readiness_adapter_boundaries',
  'ready_api_tests',
  'deployment_readiness_docs',
];

export const phase8ReadinessOperatorEvidenceGroupIds = [
  'container_startup_checklist',
  'database_migration_readiness',
  'redis_runtime_readiness',
  'keycloak_discovery_readiness',
  'kms_token_encryption_readiness',
  'audit_alert_sink_readiness',
  'deployment_promotion_readiness',
];

export const defaultPhase8ReadinessOutputPath = 'docs/templates/phase-8-readiness-evidence.md';
export const defaultPhase8ReadinessGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8ReadinessEvidenceErrorMessage =
  'Found sensitive Phase 8 readiness evidence. Provide sanitized summaries only.';

const operatorEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawReadinessEvidencePattern =
  /\braw\s+(?:logs?|provider\s+payload|provider\s+response|prompt|tool\s+arguments?|request\s+body|response\s+body)\b/iu;
const sensitiveReadinessKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'clientsecret',
  'databaseurl',
  'privatekey',
  'rawlogs',
  'rawprompt',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawtoolarguments',
  'redisurl',
  'session',
]);

const phase8ReadinessSourceManifest = [
  {
    id: 'ready_route_contract',
    label: 'API exposes safe readiness route contract',
    paths: [
      {
        path: 'apps/api/src/routes/health-route.ts',
        markers: [
          "'/ready'",
          'readinessResponseSchema',
          'buildReadinessResponse',
          "reply.code(503)",
        ],
      },
      {
        path: 'apps/api/src/openapi/http-schemas.ts',
        markers: [
          'readinessResponseSchema',
          'readinessCheckResponseSchema',
          "'ready'",
          "'degraded'",
          "'blocked'",
        ],
      },
    ],
  },
  {
    id: 'readiness_adapter_boundaries',
    label: 'Readiness checks use adapter/probe boundaries',
    paths: [
      {
        path: 'apps/api/src/readiness/readiness-service.ts',
        markers: [
          'ReadinessProbe',
          'defaultReadinessProbes',
          'createDatabaseProbe',
          'createRedisProbe',
          'createKeycloakDiscoveryProbe',
          'createKmsProbe',
          'createAuditSinkProbe',
          'createAlertSinkProbe',
        ],
      },
    ],
  },
  {
    id: 'ready_api_tests',
    label: 'API tests cover readiness and no-secrets behavior',
    paths: [
      {
        path: 'apps/api/src/__tests__/health-route.test.ts',
        markers: [
          'returns safe local readiness summaries without leaking infrastructure secrets',
          'returns ready for production-grade readiness configuration',
          'returns 503 when an injected readiness probe is blocked',
          'not.toContain(config.database.url)',
        ],
      },
      {
        path: 'apps/api/src/__tests__/openapi-generation.test.ts',
        markers: ["'/ready'", "['Health']"],
      },
    ],
  },
  {
    id: 'deployment_readiness_docs',
    label: 'Deployment readiness runbook is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/deployment-readiness.mdoc',
        markers: [
          'Deployment readiness',
          '`GET /ready`',
          'Container startup checklist',
          'Production promotion checklist',
          'Forbidden evidence',
        ],
      },
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: ['Deployment readiness', '/docs/admin/deployment-readiness'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 runtime readiness evidence.
 */
export async function buildPhase8ReadinessReport({
  now = () => new Date(),
  operatorEvidenceJson,
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const operatorEvidenceGroups = normalizeOperatorEvidenceGroups(operatorEvidenceJson);
  const operatorEvidenceStatus = operatorEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase8ReadinessMarkdown({
    generatedAt,
    operatorEvidenceGroups,
    operatorEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8ReadinessEvidence(markdown);

  return {
    generatedAt,
    markdown,
    operatorEvidenceGroups,
    operatorEvidenceStatus,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 8 readiness evidence template and returns the report.
 */
export async function runPhase8ReadinessReport({
  now = () => new Date(),
  operatorEvidenceJson = process.env.PHASE8_READINESS_OPERATOR_EVIDENCE_JSON,
  outputPath = defaultPhase8ReadinessOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8ReadinessReport({
    now,
    operatorEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8ReadinessEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafeRawReadinessEvidence(value);
  } catch {
    throw new Error(safePhase8ReadinessEvidenceErrorMessage);
  }
}

function assertNoUnsafeRawReadinessEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanReadinessString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanReadinessString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8ReadinessEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveReadinessKey(key) || isSensitiveReadinessKey(decodeEvidenceText(key))) {
        throw new Error(safePhase8ReadinessEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanReadinessString(value) {
  if (unsafeRawReadinessEvidencePattern.test(value)) {
    throw new Error(safePhase8ReadinessEvidenceErrorMessage);
  }
}

function isSensitiveReadinessKey(key) {
  return sensitiveReadinessKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8ReadinessSourceManifest) {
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
            ? `${entry.path} contains required readiness markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizeOperatorEvidenceGroups(operatorEvidenceJson) {
  const parsedEntries = parseOperatorEvidenceJson(operatorEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Operator readiness evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8ReadinessEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && operatorEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8ReadinessOperatorEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown operator readiness evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate operator readiness evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown operator readiness evidence status for ${id}.`);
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

  const groups = phase8ReadinessOperatorEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized operator-owned runtime readiness evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'operator_readiness_evidence_input',
      label: 'Operator readiness evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8ReadinessEvidence(groups);
  return groups;
}

function parseOperatorEvidenceJson(operatorEvidenceJson) {
  if (typeof operatorEvidenceJson !== 'string' || operatorEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(operatorEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 operator readiness evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 operator readiness evidence JSON must be valid JSON.');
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

function renderPhase8ReadinessMarkdown({
  generatedAt,
  operatorEvidenceGroups,
  operatorEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8ReadinessSourceEvidenceIds.map((id) => {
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
  const operatorRows = operatorEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 8 Readiness Evidence

Generated: ${generatedAt}

Phase 8 readiness source status: ${sourceStatus}
Operator readiness evidence status: ${operatorEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Operator Readiness Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${operatorRows.join('\n')}

## No-Secrets Boundary

Do not commit tokens, cookies, auth codes, callback query strings, passwords, API keys, provider
secrets, database URLs, Redis URLs, KMS key IDs, private keys, provider payload contents,
request logs, prompts, tool argument bodies, screenshots containing secrets, or session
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
  const report = await runPhase8ReadinessReport({
    now: () => new Date(defaultPhase8ReadinessGeneratedAt),
  });

  console.log(`Phase 8 readiness source: ${report.sourceStatus}`);
  console.log(`Phase 8 operator readiness evidence: ${report.operatorEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8ReadinessOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
