import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const phase9ReleaseGateSourceEvidenceIds = [
  'distribution_contract',
  'apps_readiness',
  'consumer_sdk_docs',
  'sdk_safety',
  'client_sdk_conformance',
  'phase_tracker_closure',
  'release_notes',
];

export const phase9ReleaseGateDeferredEvidenceGroupIds = [
  'live_chatgpt_connection',
  'live_claude_connection',
  'production_rollout',
  'public_app_submission',
  'payments_and_checkout',
  'provider_owned_ui_apps',
  'sdk_package_publication',
  'customer_beta_acceptance',
];

export const defaultPhase9ReleaseGateOutputPath =
  'docs/templates/phase-9-release-gate-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const sourceChecks = [
  {
    id: 'distribution_contract',
    label: 'Distribution contract evidence',
    file: 'docs/templates/phase-9-distribution-contract-evidence.md',
    markers: [
      'Phase 9 distribution contract source status: pass',
      'Manual and live validation evidence status: blocked',
    ],
  },
  {
    id: 'apps_readiness',
    label: 'Apps readiness evidence',
    file: 'docs/templates/phase-9-apps-readiness-evidence.md',
    markers: [
      'Phase 9 apps readiness source status: pass',
      'Manual and live app validation evidence status: blocked',
    ],
  },
  {
    id: 'consumer_sdk_docs',
    label: 'Consumer SDK docs evidence',
    file: 'docs/templates/phase-9-sdk-docs-evidence.md',
    markers: [
      'Phase 9 SDK docs source status: pass',
      'SDK publication and production-consumer evidence status: blocked',
    ],
  },
  {
    id: 'sdk_safety',
    label: 'SDK safety evidence',
    file: 'docs/templates/phase-9-sdk-safety-evidence.md',
    markers: ['Status: pass', 'Live AI-client validation: blocked'],
  },
  {
    id: 'client_sdk_conformance',
    label: 'Client and SDK conformance evidence',
    file: 'docs/templates/phase-9-client-sdk-conformance-evidence.md',
    markers: ['Status: pass', 'Manual validation: blocked', 'No-secrets checks'],
  },
  {
    id: 'phase_tracker_closure',
    label: 'Phase tracker closure',
    file: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
    markers: [
      'Complete Slice 80 Phase 9 Release Gate And Future Phase Decision',
      'Phase 9 is locally complete',
      'operator-owned evidence',
    ],
  },
  {
    id: 'release_notes',
    label: 'Phase 9 release notes',
    file: 'docs/release-notes/phase-9-ai-client-app-distribution-sdk-foundation.md',
    markers: [
      'Phase 9 AI Client App Distribution And SDK Foundation',
      'Automated readiness',
      'Deferred validation',
      'Future phase recommendation',
    ],
  },
];

const unsafeEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|KEYCLOAK_SESSION|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=|\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?)\b)/iu;

export async function buildPhase9ReleaseGateReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const sourceChecksResult = [];

  for (const check of sourceChecks) {
    sourceChecksResult.push(await collectMarkerCheck(check));
  }

  const status = sourceChecksResult.every((check) => check.status === 'pass') ? 'pass' : 'fail';
  const deferredEvidenceGroups = phase9ReleaseGateDeferredEvidenceGroupIds.map((id) => ({
    id,
    status: 'blocked',
    evidence: 'Deferred until sanitized operator-owned evidence exists.',
  }));
  const deferredEvidenceStatus = 'blocked';
  const markdown = renderReport({
    deferredEvidenceGroups,
    deferredEvidenceStatus,
    generatedAt,
    sourceChecks: sourceChecksResult,
    status,
  });
  assertNoSensitivePhase9ReleaseGateEvidence(markdown);

  return {
    deferredEvidenceGroups,
    deferredEvidenceStatus,
    generatedAt,
    markdown,
    sourceChecks: sourceChecksResult,
    status,
  };
}

export async function runPhase9ReleaseGateReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase9ReleaseGateOutputPath;
  const report = await buildPhase9ReleaseGateReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 9 release-gate source: ${report.status}`);
  console.log(`Deferred evidence: ${report.deferredEvidenceStatus}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase9ReleaseGateEvidence(value) {
  if (unsafeEvidencePattern.test(value)) {
    throw new Error('Generated content contains sensitive Phase 9 release-gate evidence.');
  }
}

async function collectMarkerCheck(check) {
  const content = await readFile(check.file, 'utf8');
  const missingMarkers = check.markers.filter((marker) => !content.includes(marker));
  return {
    id: check.id,
    label: check.label,
    status: missingMarkers.length === 0 ? 'pass' : 'fail',
    evidence:
      missingMarkers.length === 0
        ? `${check.file} contains required markers.`
        : `${check.file} is missing ${missingMarkers.join(', ')}.`,
  };
}

function renderReport(input) {
  const lines = [
    '# Phase 9 Release Gate Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    '',
    `Phase 9 release-gate source status: ${input.status}`,
    `Deferred evidence status: ${input.deferredEvidenceStatus}`,
    '',
    '## Source checks',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
  ];

  for (const check of input.sourceChecks) {
    lines.push(`| ${check.id} | ${check.status} | ${check.evidence} |`);
  }

  lines.push('', '## Deferred evidence', '', '| Evidence group | Status | Evidence |', '| --- | --- | --- |');
  for (const group of input.deferredEvidenceGroups) {
    lines.push(`| ${group.id} | ${group.status} | ${group.evidence} |`);
  }

  lines.push(
    '',
    '## Release decision',
    '',
    'Phase 9 is locally complete when this release gate passes. Local completion means automated readiness for AI-client app distribution and SDK foundations. Live ChatGPT, Claude, production rollout, public app submission, payments, provider-owned UI apps, SDK package publication, and customer beta acceptance remain blocked until sanitized operator-owned evidence is supplied.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase9ReleaseGateReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
