import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase9DistributionProfileIds = [
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
];

export const phase9DistributionStatusIds = [
  'not_started',
  'automated_ready',
  'manual_validation_blocked',
  'manual_validation_passed',
  'public_submission_blocked',
];

export const phase9DistributionManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'live_claude_remote_connection',
  'production_dns_tls',
  'production_oauth_callback',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
  'customer_beta_acceptance',
];

export const defaultPhase9DistributionContractOutputPath =
  'docs/templates/phase-9-distribution-contract-evidence.md';
export const defaultPhase9DistributionContractGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase9DistributionEvidenceErrorMessage =
  'Found sensitive Phase 9 distribution evidence. Provide sanitized summaries only.';

const phase9ProfileDefaults = [
  {
    id: 'generic_remote_mcp',
    label: 'Generic remote MCP',
    status: 'automated_ready',
    evidence: 'Portable remote MCP distribution contract is source-checkable locally.',
  },
  {
    id: 'chatgpt_private',
    label: 'ChatGPT private',
    status: 'manual_validation_blocked',
    evidence: 'Private ChatGPT validation remains blocked until operator evidence is supplied.',
  },
  {
    id: 'chatgpt_workspace',
    label: 'ChatGPT workspace',
    status: 'manual_validation_blocked',
    evidence: 'Workspace publication remains blocked until operator evidence is supplied.',
  },
  {
    id: 'chatgpt_public_review',
    label: 'ChatGPT public review',
    status: 'public_submission_blocked',
    evidence: 'Public review submission is out of scope for Phase 9 local completion.',
  },
  {
    id: 'claude_style_remote',
    label: 'Claude-style remote MCP',
    status: 'manual_validation_blocked',
    evidence: 'Live Claude-style remote MCP validation remains operator-owned.',
  },
];

const phase9DistributionSourceManifest = [
  {
    id: 'phase9_product_doc',
    label: 'Phase 9 product doc defines distribution contract',
    paths: [
      {
        path: 'docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md',
        markers: [
          'Phase 9 AI Client App Distribution And SDK Foundation',
          'Distribution Profile Vocabulary',
          'generic_remote_mcp',
          'chatgpt_private',
          'chatgpt_workspace',
          'chatgpt_public_review',
          'claude_style_remote',
          'not_started',
          'automated_ready',
          'manual_validation_blocked',
          'manual_validation_passed',
          'public_submission_blocked',
        ],
      },
    ],
  },
  {
    id: 'phase9_roadmap',
    label: 'Phase 9 roadmap defines Slice 73 contract',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md',
        markers: [
          'Slice 73: Phase 9 Product And Distribution Contract Foundation',
          'generic_remote_mcp',
          'chatgpt_private',
          'chatgpt_workspace',
          'chatgpt_public_review',
          'claude_style_remote',
          'smoke:phase9:distribution-contract',
        ],
      },
    ],
  },
  {
    id: 'phase9_tracker',
    label: 'Phase tracker records Phase 9 and Slice 73',
    paths: [
      {
        path: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
        markers: [
          'Plan Phase 9 AI Client App Distribution And SDK Foundation',
          'Complete Slice 73 Phase 9 Product And Distribution Contract Foundation',
          'manual/live validation remains blocked',
        ],
      },
    ],
  },
  {
    id: 'phase9_product_doc:portable-vs-chatgpt',
    label: 'Product doc distinguishes portable MCP from ChatGPT Apps SDK',
    paths: [
      {
        path: 'docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md',
        markers: [
          'portable MCP behavior',
          'ChatGPT/OpenAI-specific Apps SDK behavior',
          'Public submission remains blocked',
        ],
      },
    ],
  },
  {
    id: 'phase9_roadmap:portable-vs-chatgpt',
    label: 'Roadmap distinguishes portable MCP from ChatGPT-specific behavior',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md',
        markers: [
          'Portable MCP versus ChatGPT-specific capability matrix',
          'ChatGPT/OpenAI Apps SDK',
          'MCP Nexus gateway behavior',
        ],
      },
    ],
  },
  {
    id: 'phase9_smoke_script',
    label: 'Phase 9 distribution contract smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-9-distribution-contract-report.mjs',
        markers: [
          'phase9DistributionProfileIds',
          'phase9DistributionStatusIds',
          'phase9DistributionManualEvidenceGroupIds',
          'buildPhase9DistributionContractReport',
          'runPhase9DistributionContractReport',
          'assertNoSensitivePhase9DistributionEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-9-distribution-contract-report.test.mjs',
        markers: [
          'rejects sensitive or unsafe Phase 9 distribution evidence',
          'writes the Phase 9 distribution contract evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase9:distribution-contract'],
      },
    ],
  },
];

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const unsafeRawDistributionEvidencePattern =
  /\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies)|logs?|metrics?|traces?|spans?)\b/iu;
const sensitiveDistributionValuePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|(?:access_token|refresh_token|auth_code|authorization_code|authCode|authorizationCode|code|token|password|session|client_secret|api_key)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|https?:\/\/[^/?#\s"'<>|`]+:[^/?#\s"'<>|`]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/)/iu;
const authCodePhrasePattern = /\bauth(?:orization)?\s+code\s+[A-Za-z0-9._~+/=-]{6,}\b/iu;
const sensitiveDistributionKeys = new Set([
  'accesstoken',
  'apikey',
  'authcode',
  'authorization',
  'authorizationcode',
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

/**
 * Builds deterministic Phase 9 app-distribution contract evidence.
 */
export async function buildPhase9DistributionContractReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const profiles = [...phase9ProfileDefaults];
  const statuses = phase9DistributionStatusIds.map((id) => ({ id, label: humanizeId(id) }));
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase9DistributionContractMarkdown({
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    profiles,
    sourceChecks,
    sourceStatus,
    statuses,
  });

  assertNoSensitivePhase9DistributionEvidence(markdown);

  return {
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    profiles,
    sourceChecks,
    sourceStatus,
    statuses,
  };
}

/**
 * Writes the Phase 9 distribution contract evidence template and returns the report.
 */
export async function runPhase9DistributionContractReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE9_DISTRIBUTION_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase9DistributionContractOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase9DistributionContractReport({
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

export function assertNoSensitivePhase9DistributionEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoUnsafeDistributionEvidence(value);
  } catch {
    throw new Error(safePhase9DistributionEvidenceErrorMessage);
  }
}

function assertNoUnsafeDistributionEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanDistributionString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) scanDistributionString(decoded);
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase9DistributionEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveDistributionKey(key) || isSensitiveDistributionKey(decodeEvidenceText(key))) {
        throw new Error(safePhase9DistributionEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanDistributionString(value) {
  if (
    unsafeRawDistributionEvidencePattern.test(value) ||
    authCodePhrasePattern.test(value) ||
    sensitiveDistributionValuePattern.test(value)
  ) {
    throw new Error(safePhase9DistributionEvidenceErrorMessage);
  }
}

function isSensitiveDistributionKey(key) {
  return sensitiveDistributionKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase9DistributionSourceManifest) {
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
            ? `${entry.path} contains required Phase 9 distribution markers.`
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
      problems.push('Manual validation evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase9DistributionEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase9DistributionManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual validation evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual validation evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual validation evidence status for ${id}.`);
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

  const groups = phase9DistributionManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence: 'Blocked until sanitized operator-owned Phase 9 manual validation evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_validation_evidence_input',
      label: 'Manual validation evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase9DistributionEvidence(groups);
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
    throw new Error('Manual validation evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual validation evidence must be an array.');
  }

  return parsed;
}

function renderPhase9DistributionContractMarkdown({
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  profiles,
  sourceChecks,
  sourceStatus,
  statuses,
}) {
  const sourceRows = sourceChecks.map(
    (check) =>
      `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );
  const profileRows = profiles.map(
    (profile) =>
      `| ${profile.id} | ${profile.status} | ${escapeMarkdownTableCell(profile.evidence)} |`,
  );
  const statusRows = statuses.map((status) => `| ${status.id} | ${status.label} |`);
  const manualRows = manualEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 9 Distribution Contract Evidence

Generated: ${generatedAt}

Phase 9 distribution contract source status: ${sourceStatus}
Manual and live validation evidence status: ${manualValidationStatus}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
${profileRows.join('\n')}

## Distribution Profile Statuses

| Status | Label |
| --- | --- |
${statusRows.join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualRows.join('\n')}

## Manual Validation Boundary

Phase 9 local completion does not mean ChatGPT, Claude, production, public app submission, payments,
provider-owned embedded UI apps, or customer beta acceptance has passed. These groups remain blocked
until the operator supplies sanitized pass evidence.

## No-Secrets Boundary

Do not commit live AI-client logs, OAuth callback query details, access credential material,
provider credential material, unsanitized provider payload summaries, unsanitized prompt text,
unsanitized tool argument bodies, request bodies, response bodies, screenshots containing secrets,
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
  const report = await runPhase9DistributionContractReport({
    generatedAt: defaultPhase9DistributionContractGeneratedAt,
  });

  console.log(`Phase 9 distribution contract source: ${report.sourceStatus}`);
  console.log(`Phase 9 manual validation evidence: ${report.manualValidationStatus}`);
  console.log(`Wrote ${defaultPhase9DistributionContractOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
