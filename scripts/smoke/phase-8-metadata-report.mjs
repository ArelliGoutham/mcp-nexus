import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8MetadataSourceEvidenceIds = [
  'oauth_metadata_route_markers',
  'mcp_challenge_route_markers',
  'public_metadata_api_tests',
  'private_remote_mcp_docs',
];

export const phase8MetadataRemoteEvidenceGroupIds = [
  'public_protected_resource_metadata',
  'public_authorization_server_metadata',
  'remote_mcp_client_registration',
  'remote_mcp_client_authorization',
  'remote_mcp_tools_list_probe',
];

export const defaultPhase8MetadataOutputPath = 'docs/templates/phase-8-metadata-evidence.md';
export const defaultPhase8MetadataGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8MetadataEvidenceErrorMessage =
  'Found sensitive Phase 8 metadata evidence. Provide sanitized summaries only.';

const remoteEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawEvidencePattern =
  /\braw\s+(?:prompt|tool\s+arguments?|provider\s+payload|provider\s+response|request\s+body|response\s+body)\b/iu;
const sensitiveMetadataKeys = new Set([
  'accesstoken',
  'authorization',
  'authorizationcode',
  'authcode',
  'callbackurl',
  'clientsecret',
  'databaseurl',
  'password',
  'privatekey',
  'rawprompt',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawtoolarguments',
  'redisurl',
  'refreshtoken',
  'secret',
  'session',
  'token',
]);

const phase8MetadataSourceManifest = [
  {
    id: 'oauth_metadata_route_markers',
    label: 'OAuth metadata routes expose protected-resource and authorization-server discovery',
    paths: [
      {
        path: 'apps/api/src/oauth/mcp-oauth-route.ts',
        markers: [
          'protectedResourceMetadataPaths',
          'authorizationServerMetadataPaths',
          'buildProtectedResourceMetadata',
          'buildAuthorizationServerMetadata',
          'authorization_servers',
          'registration_endpoint',
        ],
      },
    ],
  },
  {
    id: 'mcp_challenge_route_markers',
    label: 'MCP route returns standards-aligned bearer challenges',
    paths: [
      {
        path: 'apps/api/src/routes/mcp-route.ts',
        markers: [
          "header('WWW-Authenticate', createMcpAuthenticateChallenge(config))",
          "error: 'insufficient_scope'",
          'requiredMcpScopeForRequest',
        ],
      },
      {
        path: 'apps/api/src/oauth/mcp-authenticate-challenge.ts',
        markers: [
          'resource_metadata=',
          '/.well-known/oauth-protected-resource',
          'mcp:tools.read mcp:tools.call',
        ],
      },
    ],
  },
  {
    id: 'public_metadata_api_tests',
    label: 'API tests prove public metadata and challenge conformance',
    paths: [
      {
        path: 'apps/api/src/__tests__/mcp-oauth-route.test.ts',
        markers: [
          'serves public HTTPS OAuth metadata without local URL leakage',
          'keeps protected resource, authorization server issuer, and MCP resource consistent',
          'https://api.mcp-nexus.example.com/mcp',
        ],
      },
      {
        path: 'apps/api/src/__tests__/mcp-route.test.ts',
        markers: [
          'uses configured public protected-resource metadata URL in MCP bearer challenges',
          'returns a bearer challenge for unauthenticated MCP GET probes',
          'returns a bearer challenge for unauthenticated MCP DELETE probes',
        ],
      },
    ],
  },
  {
    id: 'private_remote_mcp_docs',
    label: 'Private remote MCP client setup docs exist',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc',
        markers: [
          'Private remote MCP client setup',
          'ChatGPT',
          'Claude',
          'mcp:tools.read',
          'mcp:tools.call',
          'Never share',
        ],
      },
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: ['Private remote MCP setup', '/docs/auth/private-remote-mcp-client-setup'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 public OAuth/MCP metadata evidence.
 */
export async function buildPhase8MetadataReport({
  rootDir = process.cwd(),
  remoteEvidenceJson,
  now = () => new Date(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const remoteEvidenceGroups = normalizeRemoteEvidenceGroups(remoteEvidenceJson);
  const remoteEvidenceStatus =
    remoteEvidenceGroups.every((group) => group.status === 'pass') ? 'pass' : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase8MetadataMarkdown({
    generatedAt,
    remoteEvidenceGroups,
    remoteEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8MetadataEvidence(markdown);

  return {
    generatedAt,
    markdown,
    remoteEvidenceGroups,
    remoteEvidenceStatus,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 8 metadata evidence template and returns the report.
 */
export async function runPhase8MetadataReport({
  now = () => new Date(),
  outputPath = defaultPhase8MetadataOutputPath,
  remoteEvidenceJson = process.env.PHASE8_REMOTE_MCP_METADATA_EVIDENCE_JSON,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8MetadataReport({
    now,
    remoteEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8MetadataEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
  } catch {
    throw new Error(safePhase8MetadataEvidenceErrorMessage);
  }

  const seen = new Set();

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
      throw new Error(safePhase8MetadataEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveMetadataKey(key) || isSensitiveMetadataKey(decodeEvidenceText(key))) {
        throw new Error(safePhase8MetadataEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8MetadataSourceManifest) {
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
            ? `${entry.path} contains required metadata markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizeRemoteEvidenceGroups(remoteEvidenceJson) {
  const parsedEntries = parseRemoteEvidenceJson(remoteEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Remote MCP evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8MetadataEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && remoteEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8MetadataRemoteEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown remote MCP evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate remote MCP evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown remote MCP evidence status for ${id}.`);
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

  const groups = phase8MetadataRemoteEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized remote MCP client metadata evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'remote_metadata_evidence_input',
      label: 'Remote metadata evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8MetadataEvidence(groups);
  return groups;
}

function parseRemoteEvidenceJson(remoteEvidenceJson) {
  if (typeof remoteEvidenceJson !== 'string' || remoteEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(remoteEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 remote MCP evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 remote MCP evidence JSON must be valid JSON.');
  }
}

function scanString(value) {
  if (unsafeRawEvidencePattern.test(value)) {
    throw new Error(safePhase8MetadataEvidenceErrorMessage);
  }
}

function isSensitiveMetadataKey(key) {
  return sensitiveMetadataKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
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

function humanizeEvidenceGroupId(id) {
  return id
    .split('_')
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(' ');
}

function renderPhase8MetadataMarkdown({
  generatedAt,
  remoteEvidenceGroups,
  remoteEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8MetadataSourceEvidenceIds.map((id) => {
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
  const remoteRows = remoteEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 8 Metadata Evidence

Generated: ${generatedAt}

Phase 8 metadata source status: ${sourceStatus}
Remote MCP client evidence status: ${remoteEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Remote MCP Client Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${remoteRows.join('\n')}

## No-Secrets Boundary

No remote MCP tokens or credential-like values may be committed. Do not include authorization
headers, access tokens, auth codes, callback query strings, cookies, client secrets, database/Redis
URLs, prompts, tool arguments, provider payloads, passwords, private keys, or session identifiers
in this template.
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
  const report = await runPhase8MetadataReport({
    now: () => new Date(defaultPhase8MetadataGeneratedAt),
  });

  console.log(`Phase 8 metadata source: ${report.sourceStatus}`);
  console.log(`Phase 8 remote MCP evidence: ${report.remoteEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8MetadataOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
