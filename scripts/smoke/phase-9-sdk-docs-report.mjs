import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase9DistributionEvidence } from './phase-9-distribution-contract-report.mjs';

export const phase9SdkDocsChecklistIds = [
  'installation_boundary',
  'initialization',
  'connector_listing',
  'permission_checks',
  'tool_calls',
  'reconnect_handling',
  'high_risk_confirmation',
  'rate_limit_handling',
  'api_reference_handoff',
  'safe_evidence',
];

export const phase9SdkDocsExampleIds = [
  'mock_connector_listing',
  'mock_permission_check',
  'mock_tool_call',
  'mock_error_handling',
];

export const phase9SdkDocsManualEvidenceGroupIds = [
  'npm_package_publication',
  'production_sdk_consumer_validation',
];

export const defaultPhase9SdkDocsOutputPath = 'docs/templates/phase-9-sdk-docs-evidence.md';
export const defaultPhase9SdkDocsGeneratedAt = '2026-05-21T00:00:00.000Z';
export const safePhase9SdkDocsEvidenceErrorMessage =
  'Found sensitive Phase 9 SDK docs evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const sdkSensitiveKeys = new Set([
  'accesstoken',
  'apikey',
  'authcode',
  'authorization',
  'authorizationcode',
  'callbackquery',
  'callbackurl',
  'clientsecret',
  'cookie',
  'databaseurl',
  'oauthcallbackquery',
  'password',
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
  'refreshtoken',
  'secret',
  'session',
  'token',
]);

const sdkDocsChecklist = phase9SdkDocsChecklistIds.map((id) => ({
  id,
  status: 'documented',
  evidence: `${humanizeId(id)} is covered by the SDK docs source contract.`,
}));

const sdkDocsExamples = [
  {
    id: 'mock_connector_listing',
    status: 'source_checked',
    evidence: 'Connector listing example uses a mock fetch adapter and placeholder credentials.',
  },
  {
    id: 'mock_permission_check',
    status: 'source_checked',
    evidence: 'Permission example checks effective permissions before tool calls.',
  },
  {
    id: 'mock_tool_call',
    status: 'source_checked',
    evidence: 'Tool call example routes through MCP Nexus /mcp with mock transport.',
  },
  {
    id: 'mock_error_handling',
    status: 'source_checked',
    evidence: 'Error example covers reconnect, high-risk confirmation, and rate-limit outcomes.',
  },
];

const phase9SdkDocsSourceManifest = [
  {
    id: 'phase9_sdk_docs_page',
    label: 'Consumer TypeScript SDK docs page exists',
    paths: [
      {
        path: 'apps/docs/src/content/sdks/consumer-typescript-sdk.mdoc',
        markers: [
          'Consumer TypeScript SDK',
          'Installation boundary',
          'Initialize the client',
          'List connectors',
          'Check connection and permissions',
          'Call tools',
          'Handle reconnect',
          'Handle high-risk confirmation',
          'Handle rate limits',
          '/api-reference',
          'pnpm smoke:phase9:sdk-docs',
        ],
      },
    ],
  },
  {
    id: 'phase9_sdk_docs_navigation',
    label: 'SDK docs navigation exposes the consumer SDK guide',
    paths: [
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: ['Consumer TypeScript SDK', '/sdks/consumer-typescript-sdk'],
      },
    ],
  },
  {
    id: 'phase9_sdk_examples',
    label: 'Consumer SDK examples exist and cover required flows',
    paths: [
      {
        path: 'examples/sdk-client/mock-connector-listing.ts',
        markers: ['McpNexusClient', 'createMockFetch', 'listConnectors'],
      },
      {
        path: 'examples/sdk-client/mock-permission-check.ts',
        markers: ['McpNexusClient', 'getPermissions', 'effectivePermission'],
      },
      {
        path: 'examples/sdk-client/mock-tool-call.ts',
        markers: ['McpNexusClient', 'callTool', '/mcp'],
      },
      {
        path: 'examples/sdk-client/mock-error-handling.ts',
        markers: [
          'McpNexusError',
          'provider_reconnect_required',
          'high_risk_confirmation_required',
          'rate_limited',
        ],
      },
      {
        path: 'examples/sdk-client/mock-support.ts',
        markers: ['FetchLike', 'placeholder-mcp-nexus-access-token', 'createMockFetch'],
      },
      {
        path: 'examples/sdk-client/package.json',
        markers: [
          '@pine-connect/sdk-client-examples',
          '@pine-connect/client',
          'connector-listing',
          'permission-check',
          'tool-call',
          'error-handling',
        ],
      },
    ],
  },
  {
    id: 'phase9_sdk_client_source',
    label: 'Consumer SDK source exposes required typed methods and safe errors',
    paths: [
      {
        path: 'packages/sdk-client/src/index.ts',
        markers: [
          'export class McpNexusClient',
          'listConnectors',
          'listConnectedConnectors',
          'getConnectionStatus',
          'getPermissions',
          'getCurrentSession',
          'callTool',
          'provider_reconnect_required',
          'high_risk_confirmation_required',
          'rate_limited',
          'serializeMcpNexusError',
        ],
      },
    ],
  },
  {
    id: 'phase9_sdk_api_route_alignment',
    label: 'SDK paths align with current API routes',
    paths: [
      {
        path: 'apps/api/src/routes/connector-route.ts',
        markers: ['/connectors/catalog'],
      },
      {
        path: 'apps/api/src/connections/connector-connection-route.ts',
        markers: ['/connectors/:providerSlug/:mcpServerSlug/connection'],
      },
      {
        path: 'apps/api/src/connections/connector-permission-route.ts',
        markers: ['/connectors/:providerSlug/:mcpServerSlug/permissions'],
      },
      {
        path: 'apps/api/src/routes/mcp-route.ts',
        markers: ['/mcp', 'tools/call'],
      },
      {
        path: 'apps/api/src/routes/auth-route.ts',
        markers: ['/auth/session'],
      },
    ],
  },
  {
    id: 'phase9_roadmap:sdk-docs',
    label: 'Roadmap defines Slice 76 SDK docs evidence',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md',
        markers: [
          'Slice 76: Consumer SDK Docs, Examples, And Contract Tests',
          'smoke:phase9:sdk-docs',
        ],
      },
    ],
  },
  {
    id: 'phase9_tracker:sdk-docs',
    label: 'Phase tracker records Slice 76 SDK docs completion',
    paths: [
      {
        path: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
        markers: [
          'Complete Slice 76 Consumer SDK Docs, Examples, And Contract Tests',
          'manual npm publishing remains blocked',
        ],
      },
    ],
  },
  {
    id: 'phase9_smoke_script:sdk-docs',
    label: 'Phase 9 SDK docs smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-9-sdk-docs-report.mjs',
        markers: [
          'phase9SdkDocsChecklistIds',
          'phase9SdkDocsExampleIds',
          'buildPhase9SdkDocsReport',
          'runPhase9SdkDocsReport',
          'assertNoSensitivePhase9SdkDocsEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-9-sdk-docs-report.test.mjs',
        markers: [
          'source checks include docs, examples, SDK source, and API route alignment',
          'writes the Phase 9 SDK docs evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase9:sdk-docs'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 9 consumer SDK documentation evidence.
 */
export async function buildPhase9SdkDocsReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const checklist = [...sdkDocsChecklist];
  const examples = [...sdkDocsExamples];
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase9SdkDocsMarkdown({
    checklist,
    examples,
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase9SdkDocsEvidence(markdown);

  return {
    checklist,
    examples,
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 9 SDK docs evidence template and returns the report.
 */
export async function runPhase9SdkDocsReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE9_SDK_DOCS_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase9SdkDocsOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase9SdkDocsReport({
    generatedAt,
    manualEvidenceJson,
    now,
    rootDir: sourceRootDir,
  });
  const outputFile = path.isAbsolute(outputPath)
    ? outputPath
    : path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return {
    ...report,
    outputPath,
  };
}

export function assertNoSensitivePhase9SdkDocsEvidence(value) {
  try {
    assertNoSensitivePhase9DistributionEvidence(value);
    assertNoUnsafeSdkDocsEvidence(value);
  } catch {
    throw new Error(safePhase9SdkDocsEvidenceErrorMessage);
  }
}

function assertNoUnsafeSdkDocsEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanSdkDocsString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) scanSdkDocsString(decoded);
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase9SdkDocsEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveSdkKey(key) || isSensitiveSdkKey(decodeEvidenceText(key))) {
        throw new Error(safePhase9SdkDocsEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanSdkDocsString(value) {
  const normalized = value.toLowerCase();
  if (
    normalized.includes('raw provider payload') ||
    normalized.includes('raw provider response') ||
    normalized.includes('raw prompt') ||
    normalized.includes('raw tool arguments') ||
    normalized.includes('raw request body') ||
    normalized.includes('raw response body')
  ) {
    throw new Error(safePhase9SdkDocsEvidenceErrorMessage);
  }
}

function isSensitiveSdkKey(key) {
  return sdkSensitiveKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase9SdkDocsSourceManifest) {
    for (const entry of group.paths) {
      const filePath = path.join(rootDir, entry.path);
      const content = await readOptionalFile(filePath);

      if (content === null) {
        checks.push({
          id: group.id,
          label: `${group.label}: ${entry.path}`,
          status: 'blocked',
          evidence: `Missing required file ${entry.path}.`,
        });
        continue;
      }

      if (shouldScanFileContent(entry.path)) {
        assertNoUnsafeSdkDocsSourceContent(content);
      }
      const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
      checks.push({
        id: group.id,
        label: `${group.label}: ${entry.path}`,
        status: missingMarkers.length === 0 ? 'pass' : 'blocked',
        evidence:
          missingMarkers.length === 0
            ? `${entry.path} contains required Phase 9 SDK docs markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function shouldScanFileContent(sourcePath) {
  return (
    sourcePath.startsWith('apps/docs/src/content/sdks/') ||
    sourcePath.startsWith('examples/sdk-client/')
  );
}

function assertNoUnsafeSdkDocsSourceContent(content) {
  const unsafeSourcePattern =
    /(?:authorization:\s*(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}|client_secret\s*=|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*(?:code|token|session)=|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|raw provider payload|raw provider response|raw prompt|raw tool arguments|raw request body|raw response body)/iu;

  if (unsafeSourcePattern.test(content)) {
    throw new Error(safePhase9SdkDocsEvidenceErrorMessage);
  }
}

function normalizeManualEvidenceGroups(manualEvidenceJson) {
  const parsedEntries = parseManualEvidenceJson(manualEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Manual SDK docs evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase9SdkDocsEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase9SdkDocsManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual SDK docs evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual SDK docs evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual SDK docs evidence status for ${id}.`);
      continue;
    }

    if (evidence.length === 0) {
      problems.push(`Missing sanitized evidence summary for ${id}.`);
      continue;
    }

    providedById.set(id, {
      id,
      label: humanizeId(id),
      status,
      evidence,
    });
  }

  const groups = phase9SdkDocsManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence: 'Blocked until sanitized operator-owned Phase 9 SDK evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_sdk_docs_evidence_input',
      label: 'Manual SDK docs evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase9SdkDocsEvidence(groups);
  return groups;
}

function parseManualEvidenceJson(manualEvidenceJson) {
  if (typeof manualEvidenceJson !== 'string' || manualEvidenceJson.trim().length === 0) {
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(manualEvidenceJson);
  } catch {
    throw new Error('Manual SDK docs evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual SDK docs evidence must be an array.');
  }

  return parsed;
}

function renderPhase9SdkDocsMarkdown({
  checklist,
  examples,
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = sourceChecks.map(
    (check) =>
      `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );
  const checklistRows = checklist.map(
    (entry) =>
      `| ${entry.id} | ${entry.status} | ${escapeMarkdownTableCell(entry.evidence)} |`,
  );
  const exampleRows = examples.map(
    (entry) =>
      `| ${entry.id} | ${entry.status} | ${escapeMarkdownTableCell(entry.evidence)} |`,
  );
  const manualRows = manualEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 9 SDK Docs Evidence

Generated: ${generatedAt}

Phase 9 SDK docs source status: ${sourceStatus}
SDK publication and production-consumer evidence status: ${manualValidationStatus}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## SDK Documentation Checklist

| Checklist item | Status | Evidence |
| --- | --- | --- |
${checklistRows.join('\n')}

## SDK Examples

| Example | Status | Evidence |
| --- | --- | --- |
${exampleRows.join('\n')}

## Manual Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualRows.join('\n')}

## Manual Publication Boundary

Manual npm package publication and production SDK consumer validation remain blocked until the
operator supplies sanitized pass evidence. Local source checks only prove that docs, examples, SDK
source markers, and API route markers are aligned.

## No-Secrets Boundary

Do not commit live AI-client logs, OAuth callback query details, access credential material,
provider credential material, unsanitized provider summaries, unsanitized prompt text,
unsanitized tool inputs, request bodies, response bodies, screenshots containing secrets,
database locations, Redis locations, private key material, passwords, API keys, or session
identifiers.
`;
}

function humanizeId(id) {
  return id
    .split('_')
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(' ');
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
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
  const report = await runPhase9SdkDocsReport({
    generatedAt: defaultPhase9SdkDocsGeneratedAt,
  });

  console.log(`Phase 9 SDK docs source: ${report.sourceStatus}`);
  console.log(`Phase 9 SDK publication evidence: ${report.manualValidationStatus}`);
  console.log(`Wrote ${defaultPhase9SdkDocsOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
