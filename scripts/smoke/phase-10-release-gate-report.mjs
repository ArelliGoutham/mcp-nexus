import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { assertNoSensitivePhase10Evidence } from './phase-10-evidence-safety.mjs';

export const phase10ReleaseGateEvidenceIds = [
  'validation_contract',
  'oauth_protocol_validation',
  'remote_mcp_client_simulation',
  'validation_docs',
  'release_notes',
  'phase_tracker_closure',
];

export const defaultPhase10ReleaseGateOutputPath = 'docs/templates/phase-10-release-gate-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const evidenceManifest = [
  {
    id: 'validation_contract',
    file: 'docs/templates/phase-10-validation-contract-evidence.md',
    markers: [
      'Phase 10 validation contract status: automated_pass',
      'Hosted AI-client UI status: hosted_ui_not_validated',
    ],
  },
  {
    id: 'oauth_protocol_validation',
    file: 'docs/templates/phase-10-oauth-protocol-validation-evidence.md',
    markers: ['Phase 10 OAuth protocol validation status:', 'Evidence boundary'],
  },
  {
    id: 'remote_mcp_client_simulation',
    file: 'docs/templates/phase-10-remote-mcp-client-evidence.md',
    markers: [
      'Phase 10 remote MCP client simulation status:',
      'Hosted AI-client UI status: hosted_ui_not_validated',
    ],
  },
  {
    id: 'validation_docs',
    file: 'apps/docs/docs/validation/phase-10-live-ai-client-validation.md',
    markers: ['Phase 10 live AI client validation', 'hosted_ui_not_validated', 'blocked_missing_config'],
  },
  {
    id: 'release_notes',
    file: 'docs/release-notes/phase-10-automated-live-ai-client-validation.md',
    markers: ['Phase 10 Automated Live AI Client Validation', 'Automated evidence', 'Hosted UI boundary'],
  },
  {
    id: 'phase_tracker_closure',
    file: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
    markers: [
      'Complete Slice 84 Phase 10 Automated Validation Release Gate',
      'completion accepts blocked_missing_config for unconfigured live targets',
    ],
  },
];

export async function buildPhase10ReleaseGateReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const manifest = options.evidenceManifest ?? evidenceManifest;
  const evidenceChecks = [];

  for (const entry of manifest) {
    evidenceChecks.push(await collectEvidenceCheck(entry));
  }

  const status = deriveReleaseGateStatus(evidenceChecks);
  const hostedUiStatus = 'hosted_ui_not_validated';
  const markdown = renderReport({ evidenceChecks, generatedAt, hostedUiStatus, status });
  assertNoSensitivePhase10ReleaseGateEvidence(markdown);

  return { evidenceChecks, generatedAt, hostedUiStatus, markdown, status };
}

export async function runPhase10ReleaseGateReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase10ReleaseGateOutputPath;
  const report = await buildPhase10ReleaseGateReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 10 release gate: ${report.status}`);
  console.log(`Hosted AI-client UI: ${report.hostedUiStatus}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase10ReleaseGateEvidence(value) {
  assertNoSensitivePhase10Evidence(value, 'release-gate');
}

async function collectEvidenceCheck(entry) {
  const evidenceLabel = entry.file ?? entry.id;
  const content = entry.content ?? (await readFile(entry.file, 'utf8'));
  assertNoSensitivePhase10ReleaseGateEvidence(content);
  const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
  const childStatuses = extractChildStatuses(content);
  const childStatus = childStatuses.find(isFailingChildStatus) ?? childStatuses.find(isBlockedChildStatus) ?? childStatuses[0] ?? '';
  const childFailure = childStatuses.some(isFailingChildStatus);
  const childBlocked = childStatuses.some(isBlockedChildStatus);

  return {
    id: entry.id,
    childStatus,
    status:
      missingMarkers.length === 0 && !childFailure
        ? childBlocked
          ? 'blocked_missing_config'
          : derivePassingChildStatus(childStatuses)
        : 'automated_fail',
    evidence:
      missingMarkers.length === 0 && !childFailure
        ? `${evidenceLabel} contains required Phase 10 markers.`
        : childFailure
          ? `${evidenceLabel} contains failing child status ${childStatus}.`
          : `${evidenceLabel} is missing ${missingMarkers.join(', ')}.`,
  };
}

function deriveReleaseGateStatus(evidenceChecks) {
  if (evidenceChecks.some((check) => check.status === 'automated_fail')) return 'automated_fail';
  return 'local_completion_pass_with_blocked_live_targets';
}

function extractChildStatuses(content) {
  const statuses = [];
  for (const match of content.matchAll(/Phase 10 [^\n]* status: ([a-z_]+)/giu)) {
    statuses.push(match[1]);
  }
  for (const match of content.matchAll(
    /\|[^|\n]+\|\s*(automated_pass|automated_fail|blocked_missing_config|protocol_boundary_pass|hosted_ui_not_validated|pass|fail)\s*\|/giu,
  )) {
    statuses.push(match[1]);
  }
  return statuses;
}

function isFailingChildStatus(status) {
  return status === 'automated_fail' || status === 'fail';
}

function isBlockedChildStatus(status) {
  return status === 'blocked_missing_config';
}

function derivePassingChildStatus(statuses) {
  if (statuses.includes('protocol_boundary_pass')) return 'protocol_boundary_pass';
  return 'automated_pass';
}

function renderReport(input) {
  const lines = [
    '# Phase 10 Release Gate Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    '',
    `Phase 10 release-gate status: ${input.status}`,
    `Hosted AI-client UI status: ${input.hostedUiStatus}`,
    '',
    '| Evidence | Status | Details |',
    '| --- | --- | --- |',
  ];

  for (const check of input.evidenceChecks) {
    lines.push(`| ${check.id} | ${check.status} | ${check.evidence} |`);
  }

  lines.push(
    '',
    '## Local completion rule',
    '',
    'Phase 10 local completion accepts blocked_missing_config for unconfigured live targets because the user cannot perform manual hosted AI-client validation in this phase. The release gate requires deterministic scripts, source-derived evidence, and explicit hosted UI not validated status.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase10ReleaseGateReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
