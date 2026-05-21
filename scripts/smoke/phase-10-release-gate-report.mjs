import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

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
    markers: ['Phase 10 validation contract status: pass', 'Hosted AI-client UI status: not_validated'],
  },
  {
    id: 'oauth_protocol_validation',
    file: 'docs/templates/phase-10-oauth-protocol-validation-evidence.md',
    markers: ['Phase 10 OAuth protocol validation status:', 'Evidence boundary'],
  },
  {
    id: 'remote_mcp_client_simulation',
    file: 'docs/templates/phase-10-remote-mcp-client-evidence.md',
    markers: ['Phase 10 remote MCP client simulation status:', 'Hosted AI-client UI status: not_validated'],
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

const unsafeEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|KEYCLOAK_SESSION|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=|\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?)\b)/iu;

export async function buildPhase10ReleaseGateReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const manifest = options.evidenceManifest ?? evidenceManifest;
  const evidenceChecks = [];

  for (const entry of manifest) {
    evidenceChecks.push(await collectEvidenceCheck(entry));
  }

  const status = deriveReleaseGateStatus(evidenceChecks);
  const hostedUiStatus = 'not_validated';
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
  if (unsafeEvidencePattern.test(value)) {
    throw new Error('Generated content contains sensitive Phase 10 release-gate evidence.');
  }
}

async function collectEvidenceCheck(entry) {
  const evidenceLabel = entry.file ?? entry.id;
  const content = entry.content ?? (await readFile(entry.file, 'utf8'));
  const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
  const childStatus = extractChildStatus(content);
  const childFailure = childStatus !== '' && isFailingChildStatus(childStatus);
  const childBlocked = childStatus !== '' && isBlockedChildStatus(childStatus);

  return {
    id: entry.id,
    childStatus,
    status: missingMarkers.length === 0 && !childFailure ? (childBlocked ? 'blocked_missing_config' : 'pass') : 'fail',
    evidence:
      missingMarkers.length === 0 && !childFailure
        ? `${evidenceLabel} contains required Phase 10 markers.`
        : childFailure
          ? `${evidenceLabel} contains failing child status ${childStatus}.`
          : `${evidenceLabel} is missing ${missingMarkers.join(', ')}.`,
  };
}

function deriveReleaseGateStatus(evidenceChecks) {
  if (evidenceChecks.some((check) => check.status === 'fail')) return 'fail';
  if (evidenceChecks.some((check) => check.status === 'blocked_missing_config')) {
    return 'local_completion_pass_with_blocked_live_targets';
  }
  return 'pass';
}

function extractChildStatus(content) {
  const match = content.match(/Phase 10 [^\n]* status: ([a-z_]+)/iu);
  return match?.[1] ?? '';
}

function isFailingChildStatus(status) {
  return status === 'automated_fail' || status === 'fail';
}

function isBlockedChildStatus(status) {
  return status === 'blocked_missing_config';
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
