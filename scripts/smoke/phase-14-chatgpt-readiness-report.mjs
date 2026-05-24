import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const phase14ChatgptProfileIds = [
  'chatgpt_private_connector',
  'chatgpt_workspace_connector',
  'chatgpt_public_review',
];

export const phase14ChatgptMetadataFieldIds = [
  'app_name',
  'app_display_label',
  'short_description',
  'long_description',
  'support_contact',
  'privacy_policy_url',
  'terms_of_service_url',
  'oauth_authorization_url',
  'oauth_token_url',
  'dynamic_client_registration',
  'mcp_resource_url',
  'requested_scopes',
  'tool_discovery',
  'permission_and_high_risk_confirmation',
  'data_handling',
  'audit_observability',
  'security_review',
];

export const phase14ChatgptManualEvidenceGroupIds = [
  'private_connector_setup',
  'workspace_connector_distribution',
  'oauth_callback_completion',
  'mcp_resource_discovery',
  'tools_list_discovery',
  'approved_tools_call',
  'safe_denied_path',
  'public_review_handoff',
];

export const defaultPhase14ChatgptReadinessOutputPath =
  'docs/templates/phase-14-chatgpt-readiness-evidence.md';
export const defaultPhase14ChatgptReadinessGeneratedAt = '2026-05-24T00:00:00.000Z';
export const safePhase14ChatgptReadinessEvidenceErrorMessage =
  'Found sensitive Phase 14 ChatGPT readiness evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawEvidencePattern =
  /\b(?:raw[-_ ]+(?:provider[-_ ]+payload|provider[-_ ]+response|prompts?|mcp[-_ ]+tool[-_ ]+arguments?|tool[-_ ]+arguments?|request[-_ ]+bod(?:y|ies)|response[-_ ]+bod(?:y|ies)|logs?|metrics?|traces?|spans?)\b|(?:mcp[-_ ]+tool[-_ ]+arguments?|provider[-_ ]+credentials?|callback[-_ ]+query[-_ ]+(?:params?|parameters))\s*:)/iu;
const sensitiveValuePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|\bsk[-_][A-Za-z0-9_-]{16,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|(?:cookie|set-cookie)\s*:\s*\S{6,}|\b(?:authorization|auth|oauth)\s+code\s+[A-Za-z0-9._~+/=-]{6,}|\bcallback\s+state\s+[A-Za-z0-9._~+/=-]{6,}|(?:access[-_ ]?token|refresh[-_ ]?token|auth[-_ ]?code|authorization[-_ ]?code|bearer|code|id[-_ ]?token|jwt|oauth[-_ ]?code|state|token|password|session|client[-_ ]?secret|api[-_ ]?key|provider[-_ ]?token|provider[-_ ]?credentials|callback[-_ ]?state|private[-_ ]?key)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{6,}|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|https?:\/\/[^/?#\s"'<>|`]+:[^/?#\s"'<>|`]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/)/iu;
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
  'databaseurl',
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
  'refreshtoken',
  'secret',
  'session',
  'state',
  'token',
]);

const profileDefaults = [
  {
    id: 'chatgpt_private_connector',
    label: 'ChatGPT private connector',
    status: 'operator_blocked',
    evidence: 'Private ChatGPT setup is source-ready and blocked until sanitized operator evidence exists.',
  },
  {
    id: 'chatgpt_workspace_connector',
    label: 'ChatGPT workspace connector',
    status: 'operator_blocked',
    evidence: 'Workspace distribution is source-ready and blocked until sanitized operator evidence exists.',
  },
  {
    id: 'chatgpt_public_review',
    label: 'ChatGPT public review',
    status: 'public_submission_blocked',
    evidence: 'Public review remains blocked until private and workspace validation evidence exists.',
  },
];

const metadataChecklist = [
  ['app_name', 'Operator-approved app name is documented without environment secrets.'],
  ['app_display_label', 'Display label is documented separately from the stable app name.'],
  ['short_description', 'Short description explains MCP Nexus as a controlled MCP gateway.'],
  ['long_description', 'Long description covers setup boundary, permissions, and safety.'],
  ['support_contact', 'Support contact uses an operator-owned channel placeholder.'],
  ['privacy_policy_url', 'Privacy policy URL is a placeholder until operator evidence supplies it.'],
  ['terms_of_service_url', 'Terms URL is a placeholder until operator evidence supplies it.'],
  ['oauth_authorization_url', 'OAuth authorization endpoint is documented as an HTTPS placeholder.'],
  ['oauth_token_url', 'OAuth token endpoint is documented as an HTTPS placeholder.'],
  ['dynamic_client_registration', 'DCR expectation is documented for public PKCE clients.'],
  ['mcp_resource_url', 'Public MCP resource URL placeholder is documented.'],
  ['requested_scopes', 'Requested scopes are limited to read and call tool access.'],
  ['tool_discovery', 'MCP tools/list discovery through MCP Nexus is documented.'],
  [
    'permission_and_high_risk_confirmation',
    'Permission review and high-risk confirmation behavior stay with MCP Nexus.',
  ],
  ['data_handling', 'Data handling and retention summary is documented.'],
  ['audit_observability', 'Audit and observability events relevant to validation are documented.'],
  ['security_review', 'Security review summary and no-secrets boundary are documented.'],
].map(([id, evidence]) => ({ id, status: 'documented', evidence }));

const sourceManifest = [
  {
    id: 'chatgpt_connector_readiness_doc',
    label: 'Private and workspace ChatGPT connector readiness guide exists',
    paths: [
      {
        path: 'apps/docs/src/content/docs/ai-client-distribution/chatgpt-connector-readiness.mdoc',
        markers: [
          'ChatGPT connector readiness',
          'chatgpt_private_connector',
          'chatgpt_workspace_connector',
          'Metadata field IDs',
          'app_name',
          'privacy_policy_url',
          'oauth_authorization_url',
          'mcp_resource_url',
          'requested_scopes',
          'data_handling',
          'audit_observability',
          'security_review',
          'manual validation remains operator-owned',
          'pnpm smoke:phase14:chatgpt-readiness',
        ],
      },
    ],
  },
  {
    id: 'chatgpt_public_review_handoff_doc',
    label: 'ChatGPT public-review handoff checklist exists',
    paths: [
      {
        path: 'apps/docs/src/content/docs/ai-client-distribution/chatgpt-public-review-handoff.mdoc',
        markers: [
          'ChatGPT public-review handoff',
          'chatgpt_public_review',
          'public_submission_blocked',
          'Private validation evidence',
          'Workspace validation evidence',
          'No-secrets evidence review',
          'Do not submit',
        ],
      },
    ],
  },
  {
    id: 'chatgpt_evidence_template',
    label: 'Blocked-by-default ChatGPT evidence template exists',
    paths: [
      {
        path: 'docs/templates/phase-14-chatgpt-readiness-evidence.md',
        markers: [
          'Phase 14 ChatGPT Connector Readiness Evidence',
          'Manual validation evidence status: blocked',
          'public_submission_blocked',
          'private_connector_setup',
          'workspace_connector_distribution',
          'No-Secrets Boundary',
        ],
      },
    ],
  },
  {
    id: 'chatgpt_smoke_script',
    label: 'Phase 14 ChatGPT smoke report is wired',
    paths: [
      {
        path: 'scripts/smoke/phase-14-chatgpt-readiness-report.mjs',
        markers: [
          'phase14ChatgptProfileIds',
          'phase14ChatgptMetadataFieldIds',
          'buildPhase14ChatgptReadinessReport',
          'runPhase14ChatgptReadinessReport',
          'assertNoSensitivePhase14ChatgptReadinessEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-14-chatgpt-readiness-report.test.mjs',
        markers: [
          'phase 14 ChatGPT readiness profile and metadata IDs are stable',
          'rejects sensitive generated evidence',
          'writes the evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase14:chatgpt-readiness'],
      },
    ],
  },
];

export async function buildPhase14ChatgptReadinessReport({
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
  const publicReviewStatus =
    manualValidationStatus === 'pass' ? 'public_submission_ready' : 'public_submission_blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase14ChatgptReadinessMarkdown({
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    metadataChecklist,
    profiles,
    publicReviewStatus,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase14ChatgptReadinessEvidence(markdown);

  return {
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    metadataChecklist,
    profiles,
    publicReviewStatus,
    sourceChecks,
    sourceStatus,
  };
}

export async function runPhase14ChatgptReadinessReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE14_CHATGPT_READINESS_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase14ChatgptReadinessOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase14ChatgptReadinessReport({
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

export function assertNoSensitivePhase14ChatgptReadinessEvidence(value) {
  try {
    scanEvidence(value);
  } catch {
    throw new Error(safePhase14ChatgptReadinessEvidenceErrorMessage);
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
            ? `${entry.path} contains required Phase 14 ChatGPT readiness markers.`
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
      problems.push('Manual ChatGPT readiness evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase14ChatgptReadinessEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase14ChatgptManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual ChatGPT readiness evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual ChatGPT readiness evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual ChatGPT readiness evidence status for ${id}.`);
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

  const groups = phase14ChatgptManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence:
        'Blocked until sanitized operator-owned Phase 14 ChatGPT readiness evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_chatgpt_readiness_evidence_input',
      label: 'Manual ChatGPT readiness evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase14ChatgptReadinessEvidence(groups);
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
    throw new Error('Manual ChatGPT readiness evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual ChatGPT readiness evidence must be an array.');
  }

  return parsed;
}

function renderPhase14ChatgptReadinessMarkdown({
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  metadataChecklist,
  profiles,
  publicReviewStatus,
  sourceChecks,
  sourceStatus,
}) {
  return `# Phase 14 ChatGPT Connector Readiness Evidence

Generated: ${generatedAt}

Phase 14 ChatGPT source status: ${sourceStatus}
Manual validation evidence status: ${manualValidationStatus}
Public review status: ${publicReviewStatus}

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceChecks.map((check) => `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## ChatGPT Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
${profiles.map((profile) => `| ${profile.id} | ${profile.status} | ${escapeMarkdownTableCell(profile.evidence)} |`).join('\n')}

## Metadata Field IDs

| Field ID | Status | Evidence |
| --- | --- | --- |
${metadataChecklist.map((item) => `| ${item.id} | ${item.status} | ${escapeMarkdownTableCell(item.evidence)} |`).join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualEvidenceGroups.map((group) => `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`).join('\n')}

## Manual Validation Boundary

This readiness report is source-level only. Live ChatGPT private connector validation, workspace
distribution validation, OAuth callback completion, MCP resource discovery, tool discovery, tool
call proof, denied-path proof, and public-review readiness remain blocked until sanitized
operator-owned evidence exists. Public submission is not automated by this report. The boundary is:
manual validation remains operator-owned.

## No-Secrets Boundary

Do not commit tokens, OAuth callback query parameters, cookies, provider payloads, unsanitized
prompt text, unsanitized MCP tool argument bodies, database URLs, Redis URLs, private keys,
passwords, credentials, or screenshots that contain sensitive values.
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
    if (typeof current !== 'object') throw new Error(safePhase14ChatgptReadinessEvidenceErrorMessage);
    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveKey(key) || isSensitiveKey(decodeEvidenceText(key))) {
        throw new Error(safePhase14ChatgptReadinessEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanEvidenceString(value) {
  if (unsafeRawEvidencePattern.test(value) || sensitiveValuePattern.test(value)) {
    throw new Error(safePhase14ChatgptReadinessEvidenceErrorMessage);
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
  const report = await runPhase14ChatgptReadinessReport({
    generatedAt: defaultPhase14ChatgptReadinessGeneratedAt,
  });

  console.log(`Phase 14 ChatGPT readiness source: ${report.sourceStatus}`);
  console.log(`Phase 14 ChatGPT manual validation evidence: ${report.manualValidationStatus}`);
  console.log(`Phase 14 ChatGPT public review: ${report.publicReviewStatus}`);
  console.log(`Wrote ${defaultPhase14ChatgptReadinessOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
