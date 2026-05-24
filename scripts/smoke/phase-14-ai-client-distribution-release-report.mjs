import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPhase14ChatgptReadinessReport } from './phase-14-chatgpt-readiness-report.mjs';
import { buildPhase14ClaudeReadinessReport } from './phase-14-claude-readiness-report.mjs';
import {
  assertNoSensitivePhase14ConnectorMetadataBundleEvidence,
  buildPhase14ConnectorMetadataBundleReport,
} from './phase-14-connector-metadata-bundle-report.mjs';
import { buildPhase14RemoteMcpConformanceReport } from './phase-14-remote-mcp-conformance-report.mjs';

export const phase14AiClientDistributionReleaseProfileIds = [
  'chatgpt_private_connector',
  'chatgpt_workspace_connector',
  'chatgpt_public_review',
  'claude_remote_mcp',
  'claude_desktop_mcp_remote',
  'generic_remote_mcp',
];

export const phase14AiClientDistributionReleasePackageIds = [
  'chatgpt_readiness',
  'claude_readiness',
  'remote_mcp_conformance',
  'connector_metadata_bundle',
  'operator_handoff',
  'docs_validation_page',
];

export const phase14AiClientDistributionReleaseEvidenceGroupIds = [
  'live_chatgpt_validation',
  'live_claude_validation',
  'public_url',
  'dns_tls',
  'app_review',
  'public_submission',
];

export const defaultPhase14AiClientDistributionReleaseOutputPath =
  'docs/templates/phase-14-ai-client-distribution-release-evidence.md';
export const defaultPhase14AiClientDistributionReleaseGeneratedAt = '2026-05-24T00:00:00.000Z';
export const safePhase14AiClientDistributionReleaseEvidenceErrorMessage =
  'Found sensitive Phase 14 AI client distribution release evidence. Provide sanitized summaries only.';

const manualEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;

const releaseSourceManifest = [
  {
    id: 'release_evidence_template',
    label: 'Blocked-by-default Phase 14 release evidence template exists',
    path: 'docs/templates/phase-14-ai-client-distribution-release-evidence.md',
    markers: [
      'Phase 14 AI Client Distribution Release Evidence',
      'Manual validation evidence status: blocked',
      'live_chatgpt_validation',
      'live_claude_validation',
      'public_url',
      'dns_tls',
      'app_review',
      'public_submission',
      'No live ChatGPT validation is claimed',
      'No live Claude validation is claimed',
      'No public submission is claimed',
      'No-Secrets Boundary',
    ],
  },
  {
    id: 'docs_validation_page',
    label: 'Phase 14 release-gate validation docs page exists',
    path: 'apps/docs/src/content/docs/changelog/phase-14-ai-client-distribution-release-gate.mdoc',
    markers: [
      'Phase 14 AI Client Distribution Release Gate',
      'pnpm smoke:phase14:ai-client-distribution-release',
      'ChatGPT readiness package',
      'Claude readiness package',
      'Remote MCP conformance package',
      'Connector metadata bundle',
      'operator handoff',
      'manual validation remains operator-owned',
      'No live ChatGPT validation is claimed',
      'No live Claude validation is claimed',
      'No public submission is claimed',
    ],
  },
  {
    id: 'phase14_product_docs',
    label: 'Phase 14 product, design, and roadmap docs cover the release gate',
    path: 'docs/product/2026-05-24-mcp-nexus-phase-14-ai-client-connector-distribution-readiness.md',
    markers: [
      'MCP Nexus Phase 14 AI Client Connector Distribution Readiness',
      'ChatGPT/OpenAI Apps SDK readiness package',
      'Claude remote MCP connector readiness package',
      'Portable remote MCP conformance docs and checks exist',
      'Keep Manual Validation Honest',
      'Live ChatGPT, Claude, production DNS/TLS, app-review, and public submission evidence remain',
    ],
  },
  {
    id: 'phase14_design_docs',
    label: 'Phase 14 design spec covers source-level release evidence and blocked validation',
    path: 'docs/superpowers/specs/2026-05-24-phase-14-ai-client-connector-distribution-readiness-design.md',
    markers: [
      'Phase 14 AI Client Connector Distribution Readiness Design',
      'blocked manual validation evidence template',
      'validate profile IDs and statuses',
      'reject secret-looking evidence',
      'Do not implement',
      'live ChatGPT UI validation',
      'live Claude UI validation',
    ],
  },
  {
    id: 'phase14_roadmap_docs',
    label: 'Phase 14 roadmap tracks Slice 109 release gate requirements',
    path: 'docs/superpowers/plans/2026-05-24-phase-14-ai-client-connector-distribution-readiness-roadmap.md',
    markers: [
      'Slice 109: Phase 14 Release Gate',
      'Add release-gate smoke that runs or reads Slice 105-108 evidence',
      'Validate ChatGPT, Claude, generic remote MCP, metadata, operator handoff, and docs coverage',
      'Keep live ChatGPT, Claude, public URL, DNS/TLS, app-review, and public submission evidence',
      'Update phase tracker with local completion notes when complete',
    ],
  },
  {
    id: 'package_script',
    label: 'Phase 14 release-gate smoke script is wired in package.json',
    path: 'package.json',
    markers: [
      'smoke:phase14:chatgpt-readiness',
      'smoke:phase14:claude-readiness',
      'smoke:phase14:remote-mcp-conformance',
      'smoke:phase14:connector-metadata',
      'smoke:phase14:ai-client-distribution-release',
    ],
  },
];

export async function buildPhase14AiClientDistributionReleaseReport({
  generatedAt,
  manualEvidenceJson,
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const reportGeneratedAt = generatedAt ?? now().toISOString();
  const [chatgpt, claude, remoteMcp, connectorMetadata, releaseSourceChecks] = await Promise.all([
    buildPhase14ChatgptReadinessReport({
      generatedAt: reportGeneratedAt,
      rootDir: normalizedRootDir,
    }),
    buildPhase14ClaudeReadinessReport({
      generatedAt: reportGeneratedAt,
      rootDir: normalizedRootDir,
    }),
    buildPhase14RemoteMcpConformanceReport({
      generatedAt: reportGeneratedAt,
      rootDir: normalizedRootDir,
    }),
    buildPhase14ConnectorMetadataBundleReport({
      generatedAt: reportGeneratedAt,
      rootDir: normalizedRootDir,
    }),
    collectReleaseSourceChecks(normalizedRootDir),
  ]);

  const packageChecks = buildPackageChecks({
    chatgpt,
    claude,
    connectorMetadata,
    releaseSourceChecks,
    remoteMcp,
  });
  const profileChecks = buildProfileChecks({ chatgpt, claude, connectorMetadata, remoteMcp });
  const manualEvidenceGroups = normalizeManualEvidenceGroups(manualEvidenceJson);
  const packageStatus = packageChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const releaseSourceStatus = releaseSourceChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : 'blocked';
  const profileStatus = profileChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const localReadinessStatus =
    packageStatus === 'pass' && releaseSourceStatus === 'pass' && profileStatus === 'pass'
      ? 'pass'
      : 'blocked';
  const manualValidationStatus = manualEvidenceGroups.every((group) => group.status === 'pass')
    ? 'pass'
    : 'blocked';
  const publicSubmissionStatus =
    localReadinessStatus === 'pass' && manualValidationStatus === 'pass'
      ? 'public_submission_ready'
      : 'public_submission_blocked';
  const markdown = renderPhase14AiClientDistributionReleaseMarkdown({
    generatedAt: reportGeneratedAt,
    localReadinessStatus,
    manualEvidenceGroups,
    manualValidationStatus,
    packageChecks,
    packageStatus,
    profileChecks,
    profileStatus,
    publicSubmissionStatus,
    releaseSourceChecks,
    releaseSourceStatus,
  });

  assertNoSensitivePhase14AiClientDistributionReleaseEvidence(markdown);

  return {
    generatedAt: reportGeneratedAt,
    localReadinessStatus,
    manualEvidenceGroups,
    manualValidationStatus,
    packageChecks,
    packageStatus,
    profileChecks,
    profileStatus,
    publicSubmissionStatus,
    releaseSourceChecks,
    releaseSourceStatus,
    markdown,
  };
}

export async function runPhase14AiClientDistributionReleaseReport({
  generatedAt,
  manualEvidenceJson = process.env.PHASE14_AI_CLIENT_DISTRIBUTION_RELEASE_MANUAL_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase14AiClientDistributionReleaseOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase14AiClientDistributionReleaseReport({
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

export function assertNoSensitivePhase14AiClientDistributionReleaseEvidence(value) {
  try {
    assertNoSensitivePhase14ConnectorMetadataBundleEvidence(value);
  } catch {
    throw new Error(safePhase14AiClientDistributionReleaseEvidenceErrorMessage);
  }
}

function buildPackageChecks({ chatgpt, claude, connectorMetadata, releaseSourceChecks, remoteMcp }) {
  const releaseSourceStatus = releaseSourceChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : 'blocked';
  const operatorHandoffCheck = connectorMetadata.sourceChecks.find(
    (check) => check.id === 'connector_metadata_operator_handoff',
  );
  const docsValidationCheck = releaseSourceChecks.find((check) => check.id === 'docs_validation_page');

  return [
    {
      id: 'chatgpt_readiness',
      label: 'ChatGPT readiness package',
      status:
        chatgpt.sourceStatus === 'pass' &&
        chatgpt.manualValidationStatus === 'blocked' &&
        chatgpt.publicReviewStatus === 'public_submission_blocked'
          ? 'pass'
          : 'blocked',
      evidence: `ChatGPT readiness package: ${chatgpt.sourceStatus}; manual evidence: ${chatgpt.manualValidationStatus}; public review: ${chatgpt.publicReviewStatus}.`,
    },
    {
      id: 'claude_readiness',
      label: 'Claude readiness package',
      status:
        claude.sourceStatus === 'pass' && claude.manualValidationStatus === 'blocked'
          ? 'pass'
          : 'blocked',
      evidence: `Claude readiness package: ${claude.sourceStatus}; manual evidence: ${claude.manualValidationStatus}.`,
    },
    {
      id: 'remote_mcp_conformance',
      label: 'Remote MCP conformance package',
      status:
        remoteMcp.sourceStatus === 'pass' && remoteMcp.manualValidationStatus === 'blocked'
          ? 'pass'
          : 'blocked',
      evidence: `Remote MCP conformance package: ${remoteMcp.sourceStatus}; manual evidence: ${remoteMcp.manualValidationStatus}.`,
    },
    {
      id: 'connector_metadata_bundle',
      label: 'Connector metadata bundle',
      status:
        connectorMetadata.sourceStatus === 'pass' &&
        connectorMetadata.manualValidationStatus === 'blocked' &&
        connectorMetadata.publicSubmissionStatus === 'public_submission_blocked'
          ? 'pass'
          : 'blocked',
      evidence: `Connector metadata bundle: ${connectorMetadata.sourceStatus}; manual evidence: ${connectorMetadata.manualValidationStatus}; public submission: ${connectorMetadata.publicSubmissionStatus}.`,
    },
    {
      id: 'operator_handoff',
      label: 'Operator handoff',
      status: operatorHandoffCheck?.status === 'pass' ? 'pass' : 'blocked',
      evidence:
        operatorHandoffCheck?.evidence ??
        'Operator handoff docs are missing from the connector metadata source checks.',
    },
    {
      id: 'docs_validation_page',
      label: 'Docs validation page',
      status: releaseSourceStatus === 'pass' && docsValidationCheck?.status === 'pass' ? 'pass' : 'blocked',
      evidence:
        docsValidationCheck?.evidence ??
        'Phase 14 release-gate docs validation page is missing from release source checks.',
    },
  ];
}

function buildProfileChecks({ chatgpt, claude, connectorMetadata, remoteMcp }) {
  const statusByProfile = new Map();

  for (const profile of [...chatgpt.profiles, ...claude.profiles, ...remoteMcp.profiles]) {
    statusByProfile.set(profile.id, {
      id: profile.id,
      status: profile.status,
      evidence: profile.evidence,
    });
  }

  for (const profile of connectorMetadata.profiles) {
    const existing = statusByProfile.get(profile.id);
    statusByProfile.set(profile.id, {
      id: profile.id,
      status: profile.status,
      evidence: existing?.evidence ?? profile.blockedByDefaultReason,
      metadataCompleteness: profile.completenessStatus,
    });
  }

  return phase14AiClientDistributionReleaseProfileIds.map((id) => {
    const profile = statusByProfile.get(id);
    const expectedBlockedStatus =
      id === 'chatgpt_public_review' ? 'public_submission_blocked' : 'operator_blocked';
    const status =
      profile?.status === expectedBlockedStatus &&
      (!profile.metadataCompleteness || profile.metadataCompleteness === 'complete')
        ? 'pass'
        : 'blocked';

    return {
      id,
      label: humanizeId(id),
      status,
      evidence:
        status === 'pass'
          ? `${id} remains ${expectedBlockedStatus} with complete local metadata coverage.`
          : `${id} is missing or has an unexpected readiness status.`,
    };
  });
}

async function collectReleaseSourceChecks(rootDir) {
  const checks = [];

  for (const entry of releaseSourceManifest) {
    const filePath = path.join(rootDir, entry.path);
    const content = await readOptionalFile(filePath);

    if (content === null) {
      checks.push({
        id: entry.id,
        label: `${entry.label}: ${entry.path}`,
        status: 'blocked',
        evidence: `Missing required file ${entry.path}.`,
      });
      continue;
    }

    const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
    checks.push({
      id: entry.id,
      label: `${entry.label}: ${entry.path}`,
      status: missingMarkers.length === 0 ? 'pass' : 'blocked',
      evidence:
        missingMarkers.length === 0
          ? `${entry.path} contains required Phase 14 release-gate markers.`
          : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
    });
  }

  return checks;
}

function normalizeManualEvidenceGroups(manualEvidenceJson) {
  const parsedEntries = parseManualEvidenceJson(manualEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Manual AI client distribution release evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase14AiClientDistributionReleaseEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && manualEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase14AiClientDistributionReleaseEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown manual AI client distribution release evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate manual AI client distribution release evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown manual AI client distribution release evidence status for ${id}.`);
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

  const groups = phase14AiClientDistributionReleaseEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeId(id),
      status: 'blocked',
      evidence:
        'Blocked until sanitized operator-owned Phase 14 AI client distribution release evidence exists.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'manual_ai_client_distribution_release_evidence_input',
      label: 'Manual AI client distribution release evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase14AiClientDistributionReleaseEvidence(groups);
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
    throw new Error('Manual AI client distribution release evidence must be valid JSON.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Manual AI client distribution release evidence must be an array.');
  }

  return parsed;
}

function renderPhase14AiClientDistributionReleaseMarkdown({
  generatedAt,
  localReadinessStatus,
  manualEvidenceGroups,
  manualValidationStatus,
  packageChecks,
  packageStatus,
  profileChecks,
  profileStatus,
  publicSubmissionStatus,
  releaseSourceChecks,
  releaseSourceStatus,
}) {
  return `# Phase 14 AI Client Distribution Release Evidence

Generated: ${generatedAt}

Local readiness status: ${localReadinessStatus}
Package status: ${packageStatus}
Profile status: ${profileStatus}
Release source status: ${releaseSourceStatus}
Manual validation evidence status: ${manualValidationStatus}
Public submission status: ${publicSubmissionStatus}

ChatGPT readiness package: ${packageChecks.find((check) => check.id === 'chatgpt_readiness')?.status ?? 'blocked'}
Claude readiness package: ${packageChecks.find((check) => check.id === 'claude_readiness')?.status ?? 'blocked'}
Remote MCP conformance package: ${packageChecks.find((check) => check.id === 'remote_mcp_conformance')?.status ?? 'blocked'}
Connector metadata bundle: ${packageChecks.find((check) => check.id === 'connector_metadata_bundle')?.status ?? 'blocked'}

## Package Checks

| Package | Status | Evidence |
| --- | --- | --- |
${packageChecks.map((check) => `| ${check.id} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## Profile Checks

| Profile | Status | Evidence |
| --- | --- | --- |
${profileChecks.map((check) => `| ${check.id} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## Release Source Checks

| Check | Status | Evidence |
| --- | --- | --- |
${releaseSourceChecks.map((check) => `| ${check.label} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`).join('\n')}

## Manual Validation Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${manualEvidenceGroups.map((group) => `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`).join('\n')}

## Manual Validation Boundary

This release gate is local readiness evidence only. Live ChatGPT validation, live Claude validation,
public URL provisioning, DNS/TLS setup, app-review evidence, and public submission evidence remain
blocked until sanitized operator-owned evidence exists.
The boundary is: manual validation remains operator-owned. No live ChatGPT validation is claimed.
No live Claude validation is claimed. No public submission is claimed.

## No-Secrets Boundary

Do not commit tokens, cookies, OAuth callback query URLs or query parameters, authorization codes,
callback verifier values, provider credential material, unsanitized provider response bodies,
unsanitized prompt text, unsanitized MCP tool argument bodies, JWTs, API keys, database URLs, Redis
URLs, private keys, passwords, client secrets, set-cookie values, or screenshots that contain
sensitive values.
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
  const report = await runPhase14AiClientDistributionReleaseReport({
    generatedAt: defaultPhase14AiClientDistributionReleaseGeneratedAt,
  });

  console.log(`Phase 14 AI client distribution local readiness: ${report.localReadinessStatus}`);
  console.log(`Phase 14 AI client distribution package status: ${report.packageStatus}`);
  console.log(
    `Phase 14 AI client distribution manual validation evidence: ${report.manualValidationStatus}`,
  );
  console.log(`Phase 14 AI client distribution public submission: ${report.publicSubmissionStatus}`);
  console.log(`Wrote ${defaultPhase14AiClientDistributionReleaseOutputPath}`);

  if (report.localReadinessStatus !== 'pass') {
    process.exitCode = 1;
  }
}
