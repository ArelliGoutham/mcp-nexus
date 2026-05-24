import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const phase14RemoteMcpConformanceProfileIds = ['generic_remote_mcp'];

export const phase14RemoteMcpConformanceMetadataFieldIds = [
  'protected_resource_metadata',
  'authorization_server_metadata',
  'mcp_bearer_challenge',
  'pkce_authorization',
  'dynamic_client_registration',
  'mcp_initialize',
  'tools_list_discovery',
  'safe_tools_call',
  'permission_denied',
  'provider_reconnect_required',
  'rate_limited',
  'kill_switch_blocked',
  'high_risk_confirmation_required',
  'data_handling',
  'audit_observability',
  'security_review',
];

export const phase14RemoteMcpConformanceManualEvidenceGroupIds = [
  'protected_resource_metadata',
  'authorization_server_metadata',
  'mcp_bearer_challenge',
  'pkce_authorization',
  'dynamic_client_registration',
  'mcp_initialize',
  'tools_list_discovery',
  'safe_tools_call',
  'permission_denied',
  'provider_reconnect_required',
  'rate_limited',
  'kill_switch_blocked',
  'high_risk_confirmation_required',
];

export const defaultPhase14RemoteMcpConformanceOutputPath =
  'docs/templates/phase-14-remote-mcp-conformance-evidence.md';
export const defaultPhase14RemoteMcpConformanceGeneratedAt = '2026-05-24T00:00:00.000Z';
export const safePhase14RemoteMcpConformanceEvidenceErrorMessage =
  'Found sensitive Phase 14 remote MCP conformance evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawEvidencePattern =
  /\b(?:raw[-_ ]+(?:provider[-_ ]+payload|provider[-_ ]+response|prompts?|mcp[-_ ]+tool[-_ ]+arguments?|tool[-_ ]+arguments?|request[-_ ]+bod(?:y|ies)|response[-_ ]+bod(?:y|ies)|logs?|metrics?|traces?|spans?)\b|(?:mcp[-_ ]+tool[-_ ]+arguments?|provider[-_ ]+credentials?|callback[-_ ]+query[-_ ]+(?:params?|parameters))\s*:)/iu;
const sensitiveAssignmentKeyPattern = String.raw`["']?(?:access[-_ ]?token|refresh[-_ ]?token|auth[-_ ]?code|authorization[-_ ]?code|bearer|code|cookie|set[-_ ]?cookie|id[-_ ]?token|jwt|oauth[-_ ]?code|state|token|password|session|client[-_ ]?secret|api[-_ ]?key|provider[-_ ]?token|provider[-_ ]?credentials|callback[-_ ]?state|private[-_ ]?key)["']?`;
const sensitiveUrlPattern = String.raw`(?:(?:database|db|mongodb|redis)[-_ ]?(?:url|uri)?|[a-z0-9_]*(?:database|mongodb|redis)[a-z0-9_]*(?:url|uri))\s*[:=]\s*["']?[a-z][a-z0-9+.-]*:\/\/|\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|mssql|sqlserver|sqlite|cockroachdb|redis|rediss):\/\/`;
const sensitiveValuePattern = new RegExp(
  String.raw`(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|\bsk[-_][A-Za-z0-9_-]{16,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|(?:cookie|set-cookie)\s*:\s*\S{6,}|\b(?:authorization|auth|oauth)\s+code\s+[A-Za-z0-9._~+/=-]{6,}|\bcallback\s+state\s+[A-Za-z0-9._~+/=-]{6,}|${sensitiveAssignmentKeyPattern}\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{6,}|https?:\/\/[^\s"'<>|\x60]*\?[^\s"'<>|\x60]*|https?:\/\/[^/?#\s"'<>|\x60]+:[^/?#\s"'<>|\x60]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|${sensitiveUrlPattern})`,
  'iu',
);
const sensitiveKeys = new Set([
  'accesstoken',
  'apikey',
  'authcode',
  'authorization',
  'authorizationcode',
  'bearer',
  'bearertoken',
  'callbackqueryparameters',
  'callbackqueryparams',
  'callbackstate',
  'callbackurl',
  'clientsecret',
  'cookie',
  'databaseuri',
  'databaseurl',
  'dburi',
  'dburl',
  'code',
  'idtoken',
  'jwt',
  'jwttoken',
  'oauthcode',
  'oauthcallbackquery',
  'oauthcallbackqueryparameters',
  'oauthcallbackqueryparams',
  'password',
  'providercredentials',
  'privatekey',
  'providertoken',
  'mongodburi',
  'mongodburl',
  'rawlogs',
  'rawmcptoolarguments',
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
  'redisuri',
  'refreshtoken',
  'secret',
  'session',
  'setcookie',
  'state',
  'token',
]);

const profileDefaults = [
  {
    id: 'generic_remote_mcp',
    label: 'Generic remote MCP',
    status: 'operator_blocked',
    evidence:
      'Portable remote MCP conformance is source-ready and blocked until sanitized operator evidence exists.',
  },
];

const metadataChecklist = [
  ['protected_resource_metadata', 'Protected-resource metadata expectations are documented.'],
  ['authorization_server_metadata', 'Authorization-server metadata expectations are documented.'],
  ['mcp_bearer_challenge', 'The /mcp bearer challenge expectation is documented.'],
  ['pkce_authorization', 'PKCE authorization expectations are documented for public clients.'],
  ['dynamic_client_registration', 'Dynamic client registration expectations are documented.'],
  ['mcp_initialize', 'MCP initialize behavior is documented.'],
  ['tools_list_discovery', 'MCP tools/list discovery behavior is documented.'],
  ['safe_tools_call', 'Safe MCP tools/call validation behavior is documented.'],
  ['permission_denied', 'Missing-permission denied-path behavior is documented.'],
  ['provider_reconnect_required', 'Provider reconnect-required denied-path behavior is documented.'],
  ['rate_limited', 'Rate-limit denied-path behavior is documented.'],
  ['kill_switch_blocked', 'Kill-switch denied-path behavior is documented.'],
  ['high_risk_confirmation_required', 'High-risk confirmation denied-path behavior is documented.'],
  ['data_handling', 'Data handling and retention summary is documented.'],
  ['audit_observability', 'Audit and observability events relevant to conformance are documented.'],
  ['security_review', 'Security review summary and no-secrets boundary are documented.'],
].map(([id, evidence]) => ({ id, status: 'documented', evidence }));

const sourceManifest = [
  {
    id: 'remote_mcp_conformance_doc',
    label: 'Generic remote MCP conformance guide exists',
    paths: [
      {
        path: 'apps/docs/src/content/docs/ai-client-distribution/remote-mcp-conformance.mdoc',
        markers: [
          'Remote MCP conformance',
          'generic_remote_mcp',
          'Protected-resource metadata',
          'Authorization-server metadata',
          '/mcp bearer challenge',
          'initialize',
          'tools/list',
          'tools/call',
          'permission_denied',
          'provider_reconnect_required',
          'rate_limited',
          'kill_switch_blocked',
          'high_risk_confirmation_required',
          'manual validation remains operator-owned',
          'No live remote MCP validation is claimed',
          'pnpm smoke:phase14:remote-mcp-conformance',
        ],
      },
    ],
  },
  {
    id: 'remote_mcp_conformance_evidence_template',
    label: 'Blocked-by-default generic remote MCP evidence template exists',
    paths: [
      {
        path: 'docs/templates/phase-14-remote-mcp-conformance-evidence.md',
        markers: [
          'Phase 14 Remote MCP Conformance Evidence',
          'Manual validation evidence status: blocked',
          'generic_remote_mcp',
          'protected_resource_metadata',
          'authorization_server_metadata',
          'mcp_bearer_challenge',
          'No-Secrets Boundary',
          'No live remote MCP validation is claimed',
        ],
      },
    ],
  },
  {
    id: 'remote_mcp_conformance_smoke_script',
    label: 'Phase 14 remote MCP conformance smoke report is wired',
    paths: [
      {
        path: 'scripts/smoke/phase-14-remote-mcp-conformance-report.mjs',
        markers: [
          'phase14RemoteMcpConformanceProfileIds',
          'phase14RemoteMcpConformanceMetadataFieldIds',
          'buildPhase14RemoteMcpConformanceReport',
          'runPhase14RemoteMcpConformanceReport',
          'assertNoSensitivePhase14RemoteMcpConformanceEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-14-remote-mcp-conformance-report.test.mjs',
        markers: [
          'phase 14 remote MCP conformance profile and metadata IDs are stable',
          'rejects sensitive generated evidence',
          'writes the evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase14:remote-mcp-conformance'],
      },
    ],
  },
];

export async function buildPhase14RemoteMcpConformanceReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const profiles = [...profileDefaults];
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase14RemoteMcpConformanceMarkdown({
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    metadataChecklist,
    profiles,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase14RemoteMcpConformanceEvidence(markdown);

  return {
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    metadataChecklist,
    profiles,
    sourceChecks,
    sourceStatus,
  };
}

export async function runPhase14RemoteMcpConformanceReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE14_REMOTE_MCP_CONFORMANCE_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase14RemoteMcpConformanceOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase14RemoteMcpConformanceReport({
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

export function assertNoSensitivePhase14RemoteMcpConformanceEvidence(value) {
  try {
    scanEvidence(value);
  } catch {
    throw new Error(safePhase14RemoteMcpConformanceEvidenceErrorMessage);
  }
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of sourceManifest) {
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

      const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
      checks.push({
        id: group.id,
        label: `${group.label}: ${entry.path}`,
        status: missingMarkers.length === 0 ? 'pass' : 'blocked',
        evidence:
          missingMarkers.length === 0
            ? `${entry.path} contains required Phase 14 remote MCP conformance markers.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizeManualEvidenceGroups(manualEvidenceJson) {
  const parsedEntries = parseManualEvidenceJson(manualEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Manual remote MCP conformance evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase14RemoteMcpConformanceEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase14RemoteMcpConformanceManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual remote MCP conformance evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual remote MCP conformance evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual remote MCP conformance evidence status for ${id}.`);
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

  const groups = phase14RemoteMcpConformanceManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence:
        'Blocked until sanitized operator-owned Phase 14 remote MCP conformance evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_remote_mcp_conformance_evidence_input',
      label: 'Manual remote MCP conformance evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase14RemoteMcpConformanceEvidence(groups);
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
    throw new Error('Manual remote MCP conformance evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual remote MCP conformance evidence must be an array.');
  }

  return parsed;
}

function renderPhase14RemoteMcpConformanceMarkdown({
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  metadataChecklist,
  profiles,
  sourceChecks,
  sourceStatus,
}) {
  return `# Phase 14 Remote MCP Conformance Evidence

Generated: ${generatedAt}

Phase 14 remote MCP conformance source status: ${sourceStatus}
Manual validation evidence status: ${manualValidationStatus}

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceChecks.map((check) => `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## Remote MCP Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
${profiles.map((profile) => `| ${profile.id} | ${profile.status} | ${escapeMarkdownTableCell(profile.evidence)} |`).join('\n')}

## Conformance Field IDs

| Field ID | Status | Evidence |
| --- | --- | --- |
${metadataChecklist.map((item) => `| ${item.id} | ${item.status} | ${escapeMarkdownTableCell(item.evidence)} |`).join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualEvidenceGroups.map((group) => `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`).join('\n')}

## Manual Validation Boundary

This readiness report is source-level only. Live remote MCP validation, public URL reachability,
protected-resource metadata fetches, authorization-server metadata fetches, bearer challenge proof,
PKCE authorization, dynamic client registration, initialize, tools/list, safe tools/call, and
denied-path proof remain blocked until sanitized operator-owned evidence exists. The boundary is:
manual validation remains operator-owned. No live remote MCP validation is claimed.

## No-Secrets Boundary

Do not commit tokens, OAuth callback query parameters, authorization codes, callback state, cookies,
provider credentials, provider payloads, unsanitized prompt text, unsanitized MCP tool argument
bodies, database URLs, Redis URLs, private keys, passwords, API keys, or screenshots that contain
sensitive values.
`;
}

function scanEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanEvidenceString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) scanEvidenceString(decoded);
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase14RemoteMcpConformanceEvidenceErrorMessage);
    }
    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveKey(key) || isSensitiveKey(decodeEvidenceText(key))) {
        throw new Error(safePhase14RemoteMcpConformanceEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanEvidenceString(value) {
  if (unsafeRawEvidencePattern.test(value) || sensitiveValuePattern.test(value)) {
    throw new Error(safePhase14RemoteMcpConformanceEvidenceErrorMessage);
  }
}

function isSensitiveKey(key) {
  return sensitiveKeys.has(String(key).replace(/[^a-z0-9]/giu, '').toLowerCase());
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
  let decoded = String(value);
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
  const report = await runPhase14RemoteMcpConformanceReport({
    generatedAt: defaultPhase14RemoteMcpConformanceGeneratedAt,
  });

  console.log(`Phase 14 remote MCP conformance source: ${report.sourceStatus}`);
  console.log(
    `Phase 14 remote MCP conformance manual validation evidence: ${report.manualValidationStatus}`,
  );
  console.log(`Wrote ${defaultPhase14RemoteMcpConformanceOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
