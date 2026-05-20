import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase8PrivateRemoteClientSourceEvidenceIds = [
  'private_chatgpt_connector_testing_guide',
  'claude_desktop_mcp_remote_testing_guide',
  'generic_remote_mcp_client_conformance_checklist',
  'safe_private_client_evidence_template',
  'private_remote_client_smoke_script',
];

export const phase8PrivateRemoteClientEvidenceGroupIds = [
  'chatgpt_private_connector_configuration',
  'chatgpt_oauth_redirect_probe',
  'chatgpt_tools_list_probe',
  'claude_mcp_remote_configuration',
  'claude_oauth_callback_probe',
  'claude_tools_list_probe',
  'generic_client_metadata_discovery',
  'generic_client_pkce_authorization',
  'generic_client_tool_call_probe',
];

export const defaultPhase8PrivateRemoteClientOutputPath =
  'docs/templates/phase-8-private-remote-client-evidence.md';
export const defaultPhase8PrivateRemoteClientGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase8PrivateRemoteClientEvidenceErrorMessage =
  'Found sensitive Phase 8 private remote client evidence. Provide sanitized summaries only.';

const privateRemoteClientEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawPrivateRemoteClientEvidencePattern =
  /\braw\s+(?:logs?|metrics?|traces?|spans?|provider\s+payload|provider\s+response|prompts?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))\b/iu;
const traceparentPattern =
  /\btraceparent\s*[:=]\s*00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}\b/iu;
const unsafeCookieEvidencePattern = /\b(?:session\s+cookie|cookie\s+(?:copied|value|header))\b/iu;
const sensitivePrivateRemoteClientKeys = new Set([
  'accesstoken',
  'authorization',
  'authorizationcode',
  'authcode',
  'callbackurl',
  'clientsecret',
  'cookie',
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
  'refreshtoken',
  'secret',
  'session',
  'token',
  'traceparent',
]);

const phase8PrivateRemoteClientSourceManifest = [
  {
    id: 'private_chatgpt_connector_testing_guide',
    label: 'Private ChatGPT connector testing guide is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc',
        markers: [
          'Private ChatGPT connector testing',
          'private connector',
          'OAuth discovery',
          'PKCE',
          'tools/list',
          'tools/call',
          'public directory submission',
        ],
      },
    ],
  },
  {
    id: 'claude_desktop_mcp_remote_testing_guide',
    label: 'Claude Desktop and mcp-remote testing guide is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc',
        markers: [
          'Claude Desktop and mcp-remote testing',
          'npx -y mcp-remote https://api.example.com/mcp --transport http-first',
          'callback listener',
          'initialize',
          'Claude',
        ],
      },
    ],
  },
  {
    id: 'generic_remote_mcp_client_conformance_checklist',
    label: 'Generic remote MCP client conformance checklist is documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc',
        markers: [
          'Generic remote MCP client conformance checklist',
          'Protected-resource discovery',
          'Authorization-server metadata',
          'Dynamic client registration',
          'code_challenge_method=S256',
          'mcp:tools.read mcp:tools.call',
          'Deny behavior',
        ],
      },
    ],
  },
  {
    id: 'safe_private_client_evidence_template',
    label: 'Safe private client evidence boundaries are documented',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc',
        markers: [
          'Safe private client evidence',
          'Allowed evidence',
          'Forbidden evidence',
          'pnpm smoke:phase8:private-remote-client',
          'docs/templates/phase-8-private-remote-client-evidence.md',
          'Never share',
        ],
      },
    ],
  },
  {
    id: 'private_remote_client_smoke_script',
    label: 'Private remote client smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-8-private-remote-client-report.mjs',
        markers: [
          'phase8PrivateRemoteClientSourceEvidenceIds',
          'phase8PrivateRemoteClientEvidenceGroupIds',
          'buildPhase8PrivateRemoteClientReport',
          'runPhase8PrivateRemoteClientReport',
          'assertNoSensitivePhase8PrivateRemoteClientEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-8-private-remote-client-report.test.mjs',
        markers: [
          'rejects sensitive or unsafe private remote client evidence',
          'writes the private remote client evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase8:private-remote-client'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 8 private remote MCP client readiness evidence.
 */
export async function buildPhase8PrivateRemoteClientReport({
  now = () => new Date(),
  privateRemoteClientEvidenceJson,
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const privateRemoteClientEvidenceGroups = normalizePrivateRemoteClientEvidenceGroups(
    privateRemoteClientEvidenceJson,
  );
  const privateRemoteClientEvidenceStatus = privateRemoteClientEvidenceGroups.every(
    (group) => group.status === 'pass',
  )
    ? 'pass'
    : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase8PrivateRemoteClientMarkdown({
    generatedAt,
    privateRemoteClientEvidenceGroups,
    privateRemoteClientEvidenceStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase8PrivateRemoteClientEvidence(markdown);

  return {
    generatedAt,
    markdown,
    privateRemoteClientEvidenceGroups,
    privateRemoteClientEvidenceStatus,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 8 private remote MCP client readiness evidence template.
 */
export async function runPhase8PrivateRemoteClientReport({
  now = () => new Date(),
  outputPath = defaultPhase8PrivateRemoteClientOutputPath,
  privateRemoteClientEvidenceJson = process.env.PHASE8_PRIVATE_REMOTE_CLIENT_EVIDENCE_JSON,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8PrivateRemoteClientReport({
    now,
    privateRemoteClientEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase8PrivateRemoteClientEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafePrivateRemoteClientEvidence(value);
  } catch {
    throw new Error(safePhase8PrivateRemoteClientEvidenceErrorMessage);
  }
}

function assertNoUnsafePrivateRemoteClientEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanPrivateRemoteClientString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanPrivateRemoteClientString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8PrivateRemoteClientEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (
        isSensitivePrivateRemoteClientKey(key) ||
        isSensitivePrivateRemoteClientKey(decodeEvidenceText(key))
      ) {
        throw new Error(safePhase8PrivateRemoteClientEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanPrivateRemoteClientString(value) {
  if (
    unsafeRawPrivateRemoteClientEvidencePattern.test(value) ||
    traceparentPattern.test(value) ||
    unsafeCookieEvidencePattern.test(value)
  ) {
    throw new Error(safePhase8PrivateRemoteClientEvidenceErrorMessage);
  }
}

function isSensitivePrivateRemoteClientKey(key) {
  return sensitivePrivateRemoteClientKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8PrivateRemoteClientSourceManifest) {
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
            ? `${entry.path} contains required private remote client markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizePrivateRemoteClientEvidenceGroups(privateRemoteClientEvidenceJson) {
  const parsedEntries = parsePrivateRemoteClientEvidenceJson(privateRemoteClientEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Private remote client evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8PrivateRemoteClientEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' &&
      privateRemoteClientEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8PrivateRemoteClientEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown private remote client evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate private remote client evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown private remote client evidence status for ${id}.`);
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

  const groups = phase8PrivateRemoteClientEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending sanitized private remote MCP client testing evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'private_remote_client_evidence_input',
      label: 'Private remote client evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8PrivateRemoteClientEvidence(groups);
  return groups;
}

function parsePrivateRemoteClientEvidenceJson(privateRemoteClientEvidenceJson) {
  if (
    typeof privateRemoteClientEvidenceJson !== 'string' ||
    privateRemoteClientEvidenceJson.trim().length === 0
  ) {
    return [];
  }

  try {
    const parsed = JSON.parse(privateRemoteClientEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 private remote client evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 private remote client evidence JSON must be valid JSON.');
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

function renderPhase8PrivateRemoteClientMarkdown({
  generatedAt,
  privateRemoteClientEvidenceGroups,
  privateRemoteClientEvidenceStatus,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = phase8PrivateRemoteClientSourceEvidenceIds.map((id) => {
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
  const privateRemoteClientRows = privateRemoteClientEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 8 Private Remote MCP Client Evidence

Generated: ${generatedAt}

Phase 8 private remote client source status: ${sourceStatus}
Private remote MCP client evidence status: ${privateRemoteClientEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Private Remote MCP Client Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${privateRemoteClientRows.join('\n')}

## No-Secrets Boundary

Do not commit remote MCP credential material, callback query details, provider credential material,
unsanitized provider payloads, unsanitized diagnostic streams, prompts, tool argument bodies,
request bodies, response bodies, screenshots containing secrets, database URLs, Redis URLs, private
keys, passwords, API keys, stack traces with secrets, cookies, auth codes, or session identifiers.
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
  const report = await runPhase8PrivateRemoteClientReport({
    now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
  });

  console.log(`Phase 8 private remote client source: ${report.sourceStatus}`);
  console.log(
    `Phase 8 private remote client evidence: ${report.privateRemoteClientEvidenceStatus}`,
  );
  console.log(`Wrote ${defaultPhase8PrivateRemoteClientOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
