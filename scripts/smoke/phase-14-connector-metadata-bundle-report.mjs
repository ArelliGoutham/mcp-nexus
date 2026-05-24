import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const phase14ConnectorMetadataBundleProfileIds = [
  'chatgpt_private_connector',
  'chatgpt_workspace_connector',
  'chatgpt_public_review',
  'claude_remote_mcp',
  'claude_desktop_mcp_remote',
  'generic_remote_mcp',
];

export const phase14ConnectorMetadataBundleFieldIds = [
  'app_name',
  'app_display_label',
  'short_description',
  'long_description',
  'support_contact',
  'privacy_policy_url',
  'terms_of_service_url',
  'mcp_resource_url',
  'oauth_authorization_url',
  'oauth_token_url',
  'dynamic_client_registration',
  'requested_scopes',
  'tool_discovery',
  'permission_and_high_risk_confirmation',
  'data_handling',
  'audit_observability',
  'security_review',
  'manual_validation_evidence_requirements',
];

export const phase14ConnectorMetadataBundleManualEvidenceGroupIds = [
  'public_url',
  'dns_tls',
  'oauth_callback',
  'support_privacy_terms',
  'private_validation',
  'workspace_validation',
  'public_review_readiness',
  'evidence_attachment',
];

export const defaultPhase14ConnectorMetadataBundleOutputPath =
  'docs/templates/phase-14-connector-metadata-bundle-evidence.md';
export const defaultPhase14ConnectorMetadataBundleGeneratedAt = '2026-05-24T00:00:00.000Z';
export const safePhase14ConnectorMetadataBundleEvidenceErrorMessage =
  'Found sensitive Phase 14 connector metadata bundle evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawEvidencePattern =
  /\b(?:raw[-_ ]+(?:provider[-_ ]+payload|provider[-_ ]+response|prompts?|mcp[-_ ]+tool[-_ ]+arguments?|tool[-_ ]+arguments?|request[-_ ]+bod(?:y|ies)|response[-_ ]+bod(?:y|ies)|logs?|metrics?|traces?|spans?)\b|(?:mcp[-_ ]+tool[-_ ]+arguments?|provider[-_ ]+credentials?|callback[-_ ]+query[-_ ]+(?:params?|parameters))\s*:)/iu;
const sensitiveAssignmentKeyPattern = String.raw`["']?(?:access[-_ ]?token|refresh[-_ ]?token|auth[-_ ]?code|authorization[-_ ]?code|bearer|code|cookie|set[-_ ]?cookie|id[-_ ]?token|jwt|oauth[-_ ]?code|state|token|password|session|client[-_ ]?secret|api[-_ ]?key|provider[-_ ]?token|provider[-_ ]?credentials|callback[-_ ]?state|private[-_ ]?key)["']?`;
const sensitiveUrlPattern = String.raw`(?:(?:database|db|mongodb|redis)[-_ ]?(?:url|uri)?|[a-z0-9_]*(?:database|mongodb|redis)[a-z0-9_]*(?:url|uri))\s*[:=]\s*["']?[a-z][a-z0-9+.-]*:\/\/|\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|mssql|sqlserver|sqlite|cockroachdb|redis|rediss):\/\/`;
const sensitiveValuePattern = new RegExp(
  String.raw`(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|\bsk[-_][A-Za-z0-9_-]{16,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|(?:cookie|set-cookie)\s*:\s*\S{6,}|\b(?:authorization|auth|oauth)\s+code\s+[A-Za-z0-9._~+/=-]{6,}|\bcallback\s+state\s+[A-Za-z0-9._~+/=-]{6,}|${sensitiveAssignmentKeyPattern}\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]+|https?:\/\/[^\s"'<>|\x60]*\?[^\s"'<>|\x60]*|https?:\/\/[^/?#\s"'<>|\x60]+:[^/?#\s"'<>|\x60]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|${sensitiveUrlPattern})`,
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

const fieldDefaults = [
  ['app_name', 'MCP Nexus'],
  ['app_display_label', 'MCP Nexus connector'],
  ['short_description', 'Connect approved AI clients to MCP Nexus through a governed remote MCP gateway.'],
  [
    'long_description',
    'MCP Nexus routes ChatGPT, Claude, and portable remote MCP clients through existing OAuth, permissions, audit, and runtime safety controls.',
  ],
  ['support_contact', 'Operator-owned support channel placeholder.'],
  ['privacy_policy_url', 'Operator-owned HTTPS privacy policy URL placeholder.'],
  ['terms_of_service_url', 'Operator-owned HTTPS terms of service URL placeholder.'],
  ['mcp_resource_url', 'Operator-owned HTTPS MCP resource URL placeholder.'],
  ['oauth_authorization_url', 'Operator-owned HTTPS OAuth authorization endpoint placeholder.'],
  ['oauth_token_url', 'Operator-owned HTTPS OAuth token endpoint placeholder.'],
  ['dynamic_client_registration', 'Documented as supported when the target AI client requires public PKCE client registration.'],
  ['requested_scopes', 'Limited to MCP Nexus read and tool-call scopes required by the selected profile.'],
  ['tool_discovery', 'AI clients discover tools through MCP Nexus tools/list after authorization.'],
  [
    'permission_and_high_risk_confirmation',
    'Permission review and high-risk confirmation remain enforced by MCP Nexus runtime policy.',
  ],
  ['data_handling', 'Data handling and retention summary is source-documented for operator review.'],
  ['audit_observability', 'OAuth, MCP, allow/deny, reconnect, rate-limit, and kill-switch events are summarized.'],
  ['security_review', 'No-secrets, OAuth, provider credential, and public submission boundaries are documented.'],
  [
    'manual_validation_evidence_requirements',
    'Public URL, DNS/TLS, OAuth callback, private/workspace validation, public-review readiness, and evidence attachment remain operator-owned.',
  ],
].map(([id, evidence]) => ({ id, status: 'documented', evidence }));

const profileDefaults = [
  {
    id: 'chatgpt_private_connector',
    label: 'ChatGPT private connector',
    aiClient: 'ChatGPT',
    distributionLevel: 'private',
    status: 'operator_blocked',
    blockedByDefaultReason: 'Private ChatGPT validation requires operator-owned client setup evidence.',
  },
  {
    id: 'chatgpt_workspace_connector',
    label: 'ChatGPT workspace connector',
    aiClient: 'ChatGPT',
    distributionLevel: 'workspace',
    status: 'operator_blocked',
    blockedByDefaultReason: 'Workspace ChatGPT validation requires operator-owned workspace evidence.',
  },
  {
    id: 'chatgpt_public_review',
    label: 'ChatGPT public review',
    aiClient: 'ChatGPT',
    distributionLevel: 'public_review',
    status: 'public_submission_blocked',
    blockedByDefaultReason: 'Public review is blocked until private and workspace evidence exists.',
  },
  {
    id: 'claude_remote_mcp',
    label: 'Claude remote MCP',
    aiClient: 'Claude',
    distributionLevel: 'private',
    status: 'operator_blocked',
    blockedByDefaultReason: 'Claude remote MCP validation requires operator-owned client evidence.',
  },
  {
    id: 'claude_desktop_mcp_remote',
    label: 'Claude Desktop or mcp-remote',
    aiClient: 'Claude Desktop or mcp-remote',
    distributionLevel: 'private',
    status: 'operator_blocked',
    blockedByDefaultReason: 'Desktop remote MCP validation requires operator-owned local client evidence.',
  },
  {
    id: 'generic_remote_mcp',
    label: 'Generic remote MCP',
    aiClient: 'Portable remote MCP clients',
    distributionLevel: 'portable',
    status: 'operator_blocked',
    blockedByDefaultReason: 'Portable validation requires operator-owned client evidence.',
  },
].map((profile) => ({
  ...profile,
  requiredFieldIds: [...phase14ConnectorMetadataBundleFieldIds],
}));

const sourceManifest = [
  {
    id: 'connector_metadata_bundle_template',
    label: 'Blocked-by-default connector metadata bundle evidence template exists',
    paths: [
      {
        path: 'docs/templates/phase-14-connector-metadata-bundle-evidence.md',
        markers: [
          'Phase 14 Connector Metadata Bundle Evidence',
          'Manual validation evidence status: blocked',
          'Profile Completeness',
          'chatgpt_private_connector',
          'chatgpt_workspace_connector',
          'chatgpt_public_review',
          'claude_remote_mcp',
          'claude_desktop_mcp_remote',
          'generic_remote_mcp',
          'No-Secrets Boundary',
          'No public distribution is claimed',
        ],
      },
    ],
  },
  {
    id: 'connector_metadata_operator_handoff',
    label: 'Operator handoff runbook exists',
    paths: [
      {
        path: 'docs/operations/ai-client-connector-distribution-operator-handoff.md',
        markers: [
          'AI Client Connector Distribution Operator Handoff',
          'Public URL',
          'DNS/TLS',
          'OAuth Callback',
          'Support, Privacy, And Terms',
          'Private Validation',
          'Workspace Validation',
          'Public-Review Readiness',
          'Evidence Attachment',
          'manual validation remains operator-owned',
          'No public distribution is claimed',
        ],
      },
    ],
  },
  {
    id: 'connector_metadata_bundle_smoke_script',
    label: 'Phase 14 connector metadata bundle smoke report is wired',
    paths: [
      {
        path: 'scripts/smoke/phase-14-connector-metadata-bundle-report.mjs',
        markers: [
          'phase14ConnectorMetadataBundleProfileIds',
          'phase14ConnectorMetadataBundleFieldIds',
          'buildPhase14ConnectorMetadataBundleReport',
          'runPhase14ConnectorMetadataBundleReport',
          'assertNoSensitivePhase14ConnectorMetadataBundleEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-14-connector-metadata-bundle-report.test.mjs',
        markers: [
          'phase 14 connector metadata bundle profile and metadata IDs are stable',
          'rejects sensitive generated evidence',
          'writes the evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase14:connector-metadata'],
      },
    ],
  },
];

export async function buildPhase14ConnectorMetadataBundleReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const profiles = buildProfiles();
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const publicSubmissionStatus =
    sourceStatus === 'pass' &&
    manualValidationStatus === 'pass' &&
    profiles.every((profile) => profile.status === 'public_submission_ready')
      ? 'public_submission_ready'
      : 'public_submission_blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase14ConnectorMetadataBundleMarkdown({
    fields: fieldDefaults,
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    profiles,
    publicSubmissionStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase14ConnectorMetadataBundleEvidence(markdown);

  return {
    fields: fieldDefaults,
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    profiles,
    publicSubmissionStatus,
    sourceChecks,
    sourceStatus,
  };
}

export async function runPhase14ConnectorMetadataBundleReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE14_CONNECTOR_METADATA_BUNDLE_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase14ConnectorMetadataBundleOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase14ConnectorMetadataBundleReport({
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

export function assertNoSensitivePhase14ConnectorMetadataBundleEvidence(value) {
  try {
    scanEvidence(value);
  } catch {
    throw new Error(safePhase14ConnectorMetadataBundleEvidenceErrorMessage);
  }
}

function buildProfiles() {
  return profileDefaults.map((profile) => {
    const missingFieldIds = phase14ConnectorMetadataBundleFieldIds.filter(
      (fieldId) => !profile.requiredFieldIds.includes(fieldId),
    );

    return {
      ...profile,
      completenessStatus: missingFieldIds.length === 0 ? 'complete' : 'blocked',
      missingFieldIds,
    };
  });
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
            ? `${entry.path} contains required Phase 14 connector metadata bundle markers.`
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
      problems.push('Manual connector metadata bundle evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase14ConnectorMetadataBundleEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase14ConnectorMetadataBundleManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual connector metadata bundle evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual connector metadata bundle evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual connector metadata bundle evidence status for ${id}.`);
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

  const groups = phase14ConnectorMetadataBundleManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence:
        'Blocked until sanitized operator-owned Phase 14 connector metadata bundle evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_connector_metadata_bundle_evidence_input',
      label: 'Manual connector metadata bundle evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase14ConnectorMetadataBundleEvidence(groups);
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
    throw new Error('Manual connector metadata bundle evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual connector metadata bundle evidence must be an array.');
  }

  return parsed;
}

function renderPhase14ConnectorMetadataBundleMarkdown({
  fields,
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  profiles,
  publicSubmissionStatus,
  sourceChecks,
  sourceStatus,
}) {
  return `# Phase 14 Connector Metadata Bundle Evidence

Generated: ${generatedAt}

Phase 14 connector metadata bundle source status: ${sourceStatus}
Manual validation evidence status: ${manualValidationStatus}
Public submission status: ${publicSubmissionStatus}

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceChecks.map((check) => `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## Profile Completeness

| Profile | AI client | Distribution level | Status | Completeness | Evidence |
| --- | --- | --- | --- | --- | --- |
${profiles.map((profile) => `| ${profile.id} | ${escapeMarkdownTableCell(profile.aiClient)} | ${profile.distributionLevel} | ${profile.status} | ${profile.completenessStatus} | ${escapeMarkdownTableCell(profile.blockedByDefaultReason)} |`).join('\n')}

## Metadata Bundle Fields

| Field ID | Status | Evidence |
| --- | --- | --- |
${fields.map((field) => `| ${field.id} | ${field.status} | ${escapeMarkdownTableCell(field.evidence)} |`).join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualEvidenceGroups.map((group) => `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`).join('\n')}

## Manual Validation Boundary

This metadata bundle is source-level only. Public URL provisioning, DNS/TLS setup, OAuth callback
registration, private AI-client validation, workspace AI-client validation, public-review readiness,
and final evidence attachment remain blocked until sanitized operator-owned evidence exists. The
boundary is: manual validation remains operator-owned. No public distribution is claimed.

## No-Secrets Boundary

Do not commit tokens, cookies, OAuth callback query URLs or query parameters, authorization codes,
callback verifier values, provider credential material, unsanitized provider response bodies,
unsanitized prompt text, unsanitized MCP tool argument bodies, JWTs, API keys, database URLs, Redis
URLs, private keys, passwords, client secrets, set-cookie values, or screenshots that contain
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
      throw new Error(safePhase14ConnectorMetadataBundleEvidenceErrorMessage);
    }
    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveKey(key) || isSensitiveKey(decodeEvidenceText(key))) {
        throw new Error(safePhase14ConnectorMetadataBundleEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanEvidenceString(value) {
  if (unsafeRawEvidencePattern.test(value) || sensitiveValuePattern.test(value)) {
    throw new Error(safePhase14ConnectorMetadataBundleEvidenceErrorMessage);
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
  const report = await runPhase14ConnectorMetadataBundleReport({
    generatedAt: defaultPhase14ConnectorMetadataBundleGeneratedAt,
  });

  console.log(`Phase 14 connector metadata bundle source: ${report.sourceStatus}`);
  console.log(
    `Phase 14 connector metadata bundle manual validation evidence: ${report.manualValidationStatus}`,
  );
  console.log(`Phase 14 connector metadata bundle public submission: ${report.publicSubmissionStatus}`);
  console.log(`Wrote ${defaultPhase14ConnectorMetadataBundleOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
