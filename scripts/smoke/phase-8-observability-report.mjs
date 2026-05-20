import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8ObservabilitySourceEvidenceIds = [
  'observability_matrix_docs',
  'correlation_id_guidance_docs',
  'incident_runbook_docs',
  'observability_smoke_script',
];

export const phase8ObservabilityOperatorEvidenceGroupIds = [
  'logs_pipeline_routing',
  'metrics_pipeline_routing',
  'traces_pipeline_routing',
  'alert_delivery_routing',
  'dashboard_links',
  'oauth_discovery_incident_drill',
  'mcp_challenge_incident_drill',
  'token_exchange_incident_drill',
  'provider_routing_incident_drill',
  'emergency_disable_incident_drill',
  'rollback_incident_drill',
];

export const defaultPhase8ObservabilityOutputPath =
  'docs/templates/phase-8-observability-evidence.md';
export const defaultPhase8ObservabilityGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8ObservabilityEvidenceErrorMessage =
  'Found sensitive Phase 8 observability evidence. Provide sanitized summaries only.';

const operatorEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawObservabilityEvidencePattern =
  /\braw\s+(?:logs?|metrics?|traces?|spans?|provider\s+payload|provider\s+response|prompts?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))\b/iu;
const traceparentPattern =
  /\btraceparent\s*[:=]\s*00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}\b/iu;
const sensitiveObservabilityKeys = new Set([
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

const phase8ObservabilitySourceManifest = [
  {
    id: 'observability_matrix_docs',
    label: 'Observability signal routing matrix is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/observability-and-incidents.mdoc',
        markers: [
          'Observability and incidents',
          'Logs, metrics, traces, and alerts matrix',
          'Managed log sink',
          'Managed metrics backend',
          'Managed trace backend',
          'Managed alert sink',
          'Forbidden evidence',
        ],
      },
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: [
          'Observability and incidents',
          '/docs/admin/observability-and-incidents',
        ],
      },
    ],
  },
  {
    id: 'correlation_id_guidance_docs',
    label: 'Correlation ID guidance is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/observability-and-incidents.mdoc',
        markers: [
          'Correlation ID rules',
          'Accept or generate one request correlation ID at the API boundary',
          'Propagate the correlation ID through MCP request handling',
          'Do not use bearer tokens, session IDs, auth codes, provider account IDs, or user identifiers as',
        ],
      },
    ],
  },
  {
    id: 'incident_runbook_docs',
    label: 'Incident runbooks are documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/admin/observability-and-incidents.mdoc',
        markers: [
          'OAuth discovery incident runbook',
          'MCP authorization challenge incident runbook',
          'Token exchange incident runbook',
          'Provider routing incident runbook',
          'Emergency disable incident runbook',
          'Rollback incident runbook',
          'Evidence rules',
        ],
      },
    ],
  },
  {
    id: 'observability_smoke_script',
    label: 'Observability smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-8-observability-report.mjs',
        markers: [
          'phase8ObservabilitySourceEvidenceIds',
          'phase8ObservabilityOperatorEvidenceGroupIds',
          'buildPhase8ObservabilityReport',
          'runPhase8ObservabilityReport',
          'assertNoSensitivePhase8ObservabilityEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-8-observability-report.test.mjs',
        markers: [
          'rejects sensitive or unsafe observability evidence',
          'writes the observability evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase8:observability'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 managed observability evidence.
 */
export async function buildPhase8ObservabilityReport({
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
  const markdown = renderPhase8ObservabilityMarkdown({
    generatedAt,
    operatorEvidenceGroups,
    operatorEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8ObservabilityEvidence(markdown);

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
 * Writes the Phase 8 observability evidence template and returns the report.
 */
export async function runPhase8ObservabilityReport({
  now = () => new Date(),
  operatorEvidenceJson = process.env.PHASE8_OBSERVABILITY_OPERATOR_EVIDENCE_JSON,
  outputPath = defaultPhase8ObservabilityOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8ObservabilityReport({
    now,
    operatorEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8ObservabilityEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafeObservabilityEvidence(value);
  } catch {
    throw new Error(safePhase8ObservabilityEvidenceErrorMessage);
  }
}

function assertNoUnsafeObservabilityEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanObservabilityString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanObservabilityString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8ObservabilityEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (
        isSensitiveObservabilityKey(key) ||
        isSensitiveObservabilityKey(decodeEvidenceText(key))
      ) {
        throw new Error(safePhase8ObservabilityEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanObservabilityString(value) {
  if (unsafeRawObservabilityEvidencePattern.test(value) || traceparentPattern.test(value)) {
    throw new Error(safePhase8ObservabilityEvidenceErrorMessage);
  }
}

function isSensitiveObservabilityKey(key) {
  return sensitiveObservabilityKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8ObservabilitySourceManifest) {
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
            ? `${entry.path} contains required observability markers.`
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
      problems.push('Operator observability evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8ObservabilityEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && operatorEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8ObservabilityOperatorEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown operator observability evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate operator observability evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown operator observability evidence status for ${id}.`);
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

  const groups = phase8ObservabilityOperatorEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized operator-owned observability evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'operator_observability_evidence_input',
      label: 'Operator observability evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8ObservabilityEvidence(groups);
  return groups;
}

function parseOperatorEvidenceJson(operatorEvidenceJson) {
  if (typeof operatorEvidenceJson !== 'string' || operatorEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(operatorEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 operator observability evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 operator observability evidence JSON must be valid JSON.');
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

function renderPhase8ObservabilityMarkdown({
  generatedAt,
  operatorEvidenceGroups,
  operatorEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8ObservabilitySourceEvidenceIds.map((id) => {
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

  return `# Phase 8 Observability Evidence

Generated: ${generatedAt}

Phase 8 observability source status: ${sourceStatus}
Operator observability evidence status: ${operatorEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Operator Observability Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${operatorRows.join('\n')}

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
  const report = await runPhase8ObservabilityReport({
    now: () => new Date(defaultPhase8ObservabilityGeneratedAt),
  });

  console.log(`Phase 8 observability source: ${report.sourceStatus}`);
  console.log(`Phase 8 operator observability evidence: ${report.operatorEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8ObservabilityOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
