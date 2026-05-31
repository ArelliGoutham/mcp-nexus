import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase15LocalComposeObservabilitySourceIds = [
  'compose_runtime_services',
  'compose_observability_services',
  'observability_collector_configs',
  'grafana_provisioning',
  'local_runtime_docs',
  'phase15_product_tracking',
];

export const defaultPhase15LocalComposeObservabilityOutputPath =
  'docs/templates/phase-15-local-compose-observability-evidence.md';
export const defaultPhase15LocalComposeObservabilityGeneratedAt = '2026-05-31T00:00:00.000Z';
export const safePhase15LocalComposeObservabilityEvidenceErrorMessage =
  'Found sensitive Phase 15 local compose observability evidence. Provide sanitized summaries only.';

const phase15SourceManifest = phase15LocalComposeObservabilitySourceIds.map((id) => ({
  id,
  markers: [],
}));

const phase15SensitiveValuePattern =
  /(?:raw\s+(?:logs?|traces?|spans?|metrics?|provider\s+(?:payload|response)|prompts?|(?:mcp\s+)?tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))|traceparent\s*[:=]\s*00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2})/iu;

const phase15SensitiveNormalizedKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'callbackquery',
  'clientsecret',
  'databaseurl',
  'privatekey',
  'rawlogs',
  'rawmetrics',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawprompt',
  'rawrequestbodies',
  'rawrequestbody',
  'rawresponsebodies',
  'rawresponsebody',
  'rawspans',
  'rawtoolarguments',
  'rawtraces',
  'redisurl',
  'session',
  'traceparent',
]);

export async function buildPhase15LocalComposeObservabilityReport({
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  normalizeRootDir(rootDir);

  const generatedAt = now().toISOString();
  const sourceChecks = collectSourceChecks();
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const markdown = renderPhase15LocalComposeObservabilityMarkdown({
    generatedAt,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase15LocalComposeObservabilityEvidence(markdown);

  return {
    generatedAt,
    markdown,
    sourceChecks,
    sourceStatus,
  };
}

export async function runPhase15LocalComposeObservabilityReport({
  now = () => new Date(),
  outputPath = defaultPhase15LocalComposeObservabilityOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase15LocalComposeObservabilityEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoPhase15SpecificSensitiveEvidence(value);
  } catch {
    throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
  }
}

function collectSourceChecks() {
  return phase15SourceManifest.map((source) => ({
    id: source.id,
    status: source.markers.length === 0 ? 'pass' : 'blocked',
    evidence:
      source.markers.length === 0
        ? 'Initial source check placeholder; no required markers registered yet.'
        : `Pending source markers: ${source.markers.join(', ')}.`,
  }));
}

function assertNoPhase15SpecificSensitiveEvidence(value) {
  const seen = new Set();

  function scanString(valueToScan) {
    if (
      isPhase15SensitiveEvidenceKey(valueToScan) ||
      phase15SensitiveValuePattern.test(valueToScan)
    ) {
      throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
    }
  }

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (
        isPhase15SensitiveEvidenceKey(key) ||
        isPhase15SensitiveEvidenceKey(decodeEvidenceText(key))
      ) {
        throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function isPhase15SensitiveEvidenceKey(key) {
  return phase15SensitiveNormalizedKeys.has(String(key).replace(/[_-]/gu, '').toLowerCase());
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

function renderPhase15LocalComposeObservabilityMarkdown({
  generatedAt,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = sourceChecks.map(
    (check) =>
      `| ${check.id} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );

  return `# Phase 15 Local Compose Observability Evidence

Generated: ${generatedAt}

Phase 15 local compose observability source status: ${sourceStatus}

## Source Checks

| id | status | evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## No-Secrets Boundary

Only sanitized summaries may be committed. Do not include authorization headers, session cookies,
OAuth callback query strings, database or Redis credentials, telemetry bodies, provider bodies,
prompt text, tool argument bodies, or distributed tracing header values.
`;
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
}

function normalizeRootDir(rootDir) {
  return path.resolve(typeof rootDir === 'string' ? rootDir : fileURLToPath(rootDir));
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const report = await runPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
  });

  console.log(`Phase 15 local compose observability source: ${report.sourceStatus}`);
  console.log(`Wrote ${defaultPhase15LocalComposeObservabilityOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
