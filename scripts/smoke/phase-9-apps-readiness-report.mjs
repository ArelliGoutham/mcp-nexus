import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase9DistributionEvidence } from './phase-9-distribution-contract-report.mjs';

export const phase9AppsReadinessProfileIds = [
  'generic_remote_mcp',
  'chatgpt_private',
  'chatgpt_workspace',
  'chatgpt_public_review',
  'claude_style_remote',
];

export const phase9AppsReadinessMetadataChecklistIds = [
  'app_name',
  'app_description',
  'privacy_policy',
  'terms_of_service',
  'support_contact',
  'mcp_resource_url',
  'oauth_authorization_url',
  'oauth_token_url',
  'dynamic_client_registration',
  'scopes',
  'tool_discovery',
  'safe_evidence',
];

export const phase9AppsReadinessCapabilityIds = [
  'mcp_gateway_runtime',
  'openai_apps_sdk_components',
  'provider_owned_embedded_ui',
  'payments_and_x402',
  'public_directory_submission',
];

export const phase9AppsReadinessManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_chatgpt_public_review',
  'openai_apps_sdk_component_probe',
  'mcp_apps_compatibility_probe',
  'production_public_url_validation',
  'public_directory_submission',
  'provider_owned_embedded_ui_apps',
  'payments_and_x402',
];

export const defaultPhase9AppsReadinessOutputPath =
  'docs/templates/phase-9-apps-readiness-evidence.md';
export const defaultPhase9AppsReadinessGeneratedAt = '2026-05-20T00:00:00.000Z';
export const safePhase9AppsReadinessEvidenceErrorMessage =
  'Found sensitive Phase 9 apps readiness evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const sensitiveAppsReadinessKeys = new Set([
  'accesstoken',
  'apikey',
  'authcode',
  'authorization',
  'authorizationcode',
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

const appsReadinessProfiles = [
  {
    id: 'generic_remote_mcp',
    label: 'Generic remote MCP',
    status: 'automated_ready',
    evidence: 'Portable remote MCP profile is source-checkable through MCP Nexus docs and metadata.',
  },
  {
    id: 'chatgpt_private',
    label: 'ChatGPT private',
    status: 'manual_validation_blocked',
    evidence: 'Private ChatGPT validation remains blocked until sanitized operator evidence exists.',
  },
  {
    id: 'chatgpt_workspace',
    label: 'ChatGPT workspace',
    status: 'manual_validation_blocked',
    evidence: 'Workspace publication remains blocked until sanitized operator evidence exists.',
  },
  {
    id: 'chatgpt_public_review',
    label: 'ChatGPT public review',
    status: 'public_submission_blocked',
    evidence: 'Public review is deferred and cannot be completed by local source checks.',
  },
  {
    id: 'claude_style_remote',
    label: 'Claude-style remote MCP',
    status: 'manual_validation_blocked',
    evidence: 'Live Claude-style remote testing remains operator-owned.',
  },
];

const appsReadinessMetadataChecklist = [
  {
    id: 'app_name',
    status: 'documented',
    evidence: 'Docs require an environment-approved app name.',
  },
  {
    id: 'app_description',
    status: 'documented',
    evidence: 'Docs require a safe app description that explains MCP Nexus as the approved-tool gateway.',
  },
  {
    id: 'privacy_policy',
    status: 'documented',
    evidence: 'Docs require an environment-approved privacy policy link.',
  },
  {
    id: 'terms_of_service',
    status: 'documented',
    evidence: 'Docs require an environment-approved terms link.',
  },
  {
    id: 'support_contact',
    status: 'documented',
    evidence: 'Docs require an operator-owned support channel.',
  },
  {
    id: 'mcp_resource_url',
    status: 'documented',
    evidence: 'Docs require the public HTTPS MCP resource URL.',
  },
  {
    id: 'oauth_authorization_url',
    status: 'documented',
    evidence: 'Docs require the public MCP Nexus OAuth authorization endpoint.',
  },
  {
    id: 'oauth_token_url',
    status: 'documented',
    evidence: 'Docs require the public MCP Nexus OAuth token endpoint.',
  },
  {
    id: 'dynamic_client_registration',
    status: 'documented',
    evidence: 'Docs require public PKCE clients with no client secret.',
  },
  {
    id: 'scopes',
    status: 'documented',
    evidence: 'Docs restrict Phase 9 app readiness to mcp:tools.read and mcp:tools.call.',
  },
  {
    id: 'tool_discovery',
    status: 'documented',
    evidence: 'Docs require MCP tools/list discovery through MCP Nexus.',
  },
  {
    id: 'safe_evidence',
    status: 'documented',
    evidence: 'Docs define sanitized evidence and forbidden secret material.',
  },
];

const appsReadinessCapabilityMatrix = [
  {
    id: 'mcp_gateway_runtime',
    status: 'automated_ready',
    evidence: 'MCP Nexus remains the runtime gateway for OAuth, permissions, masking, audit, and runtime safety.',
  },
  {
    id: 'openai_apps_sdk_components',
    status: 'manual_validation_blocked',
    evidence: 'OpenAI Apps SDK component behavior is profile-specific and requires operator validation.',
  },
  {
    id: 'provider_owned_embedded_ui',
    status: 'blocked',
    evidence: 'Provider-owned embedded UI app hosting is a future product decision.',
  },
  {
    id: 'payments_and_x402',
    status: 'blocked',
    evidence: 'Payments and x402-style checkout routing are future product decisions.',
  },
  {
    id: 'public_directory_submission',
    status: 'blocked',
    evidence: 'Public app directory submission is deferred until a future release gate.',
  },
];

const phase9AppsReadinessSourceManifest = [
  {
    id: 'phase9_chatgpt_apps_readiness_doc',
    label: 'ChatGPT/OpenAI Apps readiness guide exists',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc',
        markers: [
          'ChatGPT Apps readiness',
          'OpenAI Apps SDK',
          'Metadata checklist',
          'mcp:tools.read',
          'mcp:tools.call',
          'Public review boundary',
          'manual validation blocked',
          'pnpm smoke:phase9:apps-readiness',
        ],
      },
    ],
  },
  {
    id: 'phase9_mcp_apps_compatibility_doc',
    label: 'MCP Apps compatibility guide exists',
    paths: [
      {
        path: 'apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc',
        markers: [
          'MCP Apps compatibility',
          'Compatibility matrix',
          'mcp_gateway_runtime',
          'openai_apps_sdk_components',
          'provider_owned_embedded_ui',
          'payments_and_x402',
          'public_directory_submission',
          'Portable remote MCP baseline',
        ],
      },
    ],
  },
  {
    id: 'phase9_docs_navigation',
    label: 'Docs navigation exposes app-readiness guides',
    paths: [
      {
        path: 'apps/docs/src/lib/docs-navigation.ts',
        markers: [
          'ChatGPT Apps readiness',
          '/docs/auth/chatgpt-apps-readiness',
          'MCP Apps compatibility',
          '/docs/auth/mcp-apps-compatibility',
        ],
      },
    ],
  },
  {
    id: 'phase9_product_doc:apps-readiness',
    label: 'Product doc distinguishes portable MCP from Apps SDK profile behavior',
    paths: [
      {
        path: 'docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md',
        markers: [
          'ChatGPT/OpenAI Apps SDK readiness',
          'Portable MCP versus ChatGPT/OpenAI Apps SDK',
          'App metadata checklist',
          'provider-owned embedded UI apps remain out of scope',
          'payment execution remains out of scope',
        ],
      },
    ],
  },
  {
    id: 'phase9_roadmap:apps-readiness',
    label: 'Roadmap defines Slice 74 app-readiness evidence',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md',
        markers: [
          'Slice 74: ChatGPT And MCP Apps Distribution Readiness',
          'Status: Complete.',
          'smoke:phase9:apps-readiness',
          'OpenAI Apps SDK',
          'MCP Apps compatibility guide',
        ],
      },
    ],
  },
  {
    id: 'phase9_tracker:apps-readiness',
    label: 'Phase tracker records Slice 74 app-readiness completion',
    paths: [
      {
        path: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
        markers: [
          'Complete Slice 74 ChatGPT And MCP Apps Distribution Readiness',
          'public submission remains blocked',
          'manual/live app validation remains blocked',
        ],
      },
    ],
  },
  {
    id: 'phase9_smoke_script:apps-readiness',
    label: 'Phase 9 apps readiness smoke report is implemented',
    paths: [
      {
        path: 'scripts/smoke/phase-9-apps-readiness-report.mjs',
        markers: [
          'phase9AppsReadinessProfileIds',
          'phase9AppsReadinessMetadataChecklistIds',
          'phase9AppsReadinessCapabilityIds',
          'buildPhase9AppsReadinessReport',
          'runPhase9AppsReadinessReport',
          'assertNoSensitivePhase9AppsReadinessEvidence',
        ],
      },
      {
        path: 'scripts/smoke/phase-9-apps-readiness-report.test.mjs',
        markers: [
          'docs describe ChatGPT Apps readiness and MCP Apps compatibility boundaries',
          'writes the Phase 9 apps readiness evidence template',
        ],
      },
      {
        path: 'package.json',
        markers: ['smoke:phase9:apps-readiness'],
      },
    ],
  },
];

/**
 * Builds deterministic Phase 9 ChatGPT/OpenAI Apps and MCP Apps readiness evidence.
 */
export async function buildPhase9AppsReadinessReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const profiles = [...appsReadinessProfiles];
  const metadataChecklist = [...appsReadinessMetadataChecklist];
  const capabilityMatrix = [...appsReadinessCapabilityMatrix];
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const markdown = renderPhase9AppsReadinessMarkdown({
    capabilityMatrix,
    generatedAt: reportGeneratedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    metadataChecklist,
    profiles,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase9AppsReadinessEvidence(markdown);

  return {
    capabilityMatrix,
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

/**
 * Writes the Phase 9 apps readiness evidence template and returns the report.
 */
export async function runPhase9AppsReadinessReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE9_APPS_READINESS_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase9AppsReadinessOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase9AppsReadinessReport({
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

export function assertNoSensitivePhase9AppsReadinessEvidence(value) {
  try {
    assertNoSensitivePhase9DistributionEvidence(value);
    assertNoUnsafeAppsReadinessEvidence(value);
  } catch {
    throw new Error(safePhase9AppsReadinessEvidenceErrorMessage);
  }
}

function assertNoUnsafeAppsReadinessEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanAppsReadinessString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) scanAppsReadinessString(decoded);
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase9AppsReadinessEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveAppsReadinessKey(key) || isSensitiveAppsReadinessKey(decodeEvidenceText(key))) {
        throw new Error(safePhase9AppsReadinessEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function scanAppsReadinessString(value) {
  const normalized = value.toLowerCase();
  if (
    normalized.includes('raw openai apps sdk payload') ||
    normalized.includes('raw app component payload') ||
    normalized.includes('raw iframe payload')
  ) {
    throw new Error(safePhase9AppsReadinessEvidenceErrorMessage);
  }
}

function isSensitiveAppsReadinessKey(key) {
  return sensitiveAppsReadinessKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase9AppsReadinessSourceManifest) {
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
            ? `${entry.path} contains required Phase 9 apps-readiness markers.`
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
      problems.push('Manual app-readiness evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase9AppsReadinessEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase9AppsReadinessManualEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual app-readiness evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual app-readiness evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual app-readiness evidence status for ${id}.`);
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

  const groups = phase9AppsReadinessManualEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence: 'Blocked until sanitized operator-owned Phase 9 app-readiness evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_app_readiness_evidence_input',
      label: 'Manual app-readiness evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase9AppsReadinessEvidence(groups);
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
    throw new Error('Manual app-readiness evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual app-readiness evidence must be an array.');
  }

  return parsed;
}

function renderPhase9AppsReadinessMarkdown({
  capabilityMatrix,
  generatedAt,
  manualEvidenceGroups,
  manualValidationStatus,
  metadataChecklist,
  profiles,
  sourceChecks,
  sourceStatus,
}) {
  const sourceRows = sourceChecks.map(
    (check) =>
      `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );
  const profileRows = profiles.map(
    (profile) =>
      `| ${profile.id} | ${profile.status} | ${escapeMarkdownTableCell(profile.evidence)} |`,
  );
  const metadataRows = metadataChecklist.map(
    (item) => `| ${item.id} | ${item.status} | ${escapeMarkdownTableCell(item.evidence)} |`,
  );
  const capabilityRows = capabilityMatrix.map(
    (capability) =>
      `| ${capability.id} | ${capability.status} | ${escapeMarkdownTableCell(capability.evidence)} |`,
  );
  const manualRows = manualEvidenceGroups.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 9 Apps Readiness Evidence

Generated: ${generatedAt}

Phase 9 apps readiness source status: ${sourceStatus}
Manual and live app validation evidence status: ${manualValidationStatus}

## Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Distribution Profiles

| Profile | Status | Evidence |
| --- | --- | --- |
${profileRows.join('\n')}

## App Metadata Checklist

| Checklist item | Status | Evidence |
| --- | --- | --- |
${metadataRows.join('\n')}

## Capability Matrix

| Capability | Status | Evidence |
| --- | --- | --- |
${capabilityRows.join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualRows.join('\n')}

## Manual Validation Boundary

Phase 9 apps readiness does not mean ChatGPT private validation, ChatGPT workspace publication,
ChatGPT public review, Claude-style remote validation, production public URL validation,
provider-owned embedded UI apps, or payment execution has passed. These groups remain blocked until
operators provide sanitized pass evidence.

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
  const report = await runPhase9AppsReadinessReport({
    generatedAt: defaultPhase9AppsReadinessGeneratedAt,
  });

  console.log(`Phase 9 apps readiness source: ${report.sourceStatus}`);
  console.log(`Phase 9 manual app validation evidence: ${report.manualValidationStatus}`);
  console.log(`Wrote ${defaultPhase9AppsReadinessOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
