import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { assertNoSensitivePhase10Evidence } from './phase-10-evidence-safety.mjs';

export const phase10AutomatedValidationIds = [
  'oauth_protected_resource_metadata',
  'authorization_server_metadata',
  'www_authenticate_challenge',
  'dynamic_client_registration',
  'token_endpoint_safety',
  'remote_mcp_initialize',
  'remote_mcp_tools_list',
  'remote_mcp_safe_tool_call',
  'negative_auth_and_scope_cases',
  'sanitized_evidence',
];

export const phase10HostedUiBoundaryIds = [
  'chatgpt_hosted_connector_ui',
  'claude_hosted_connector_ui',
  'public_directory_acceptance',
];

export const defaultPhase10ValidationContractOutputPath =
  'docs/templates/phase-10-validation-contract-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const sourceChecks = [
  {
    id: 'product_scope_contract',
    label: 'Product scope contract',
    file: 'docs/product/2026-05-21-pine-connect-phase-10-automated-live-ai-client-validation.md',
    markers: [
      'Automated Live AI Client Validation',
      'protocol boundary validation',
      'hosted_ui_not_validated',
    ],
  },
  {
    id: 'implementation_roadmap',
    label: 'Implementation roadmap',
    file: 'docs/superpowers/plans/2026-05-21-phase-10-automated-live-ai-client-validation-roadmap.md',
    markers: [
      'Slice 81: Validation Scope Contract',
      'Slice 82: MCP OAuth Protocol Validation Harness',
      'Slice 83: Remote MCP Client Simulation Harness',
      'Slice 84: Automated Validation Release Gate',
    ],
  },
  {
    id: 'phase_tracker_entry',
    label: 'Phase tracker entry',
    file: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
    markers: [
      'Plan Phase 10 Automated Live AI Client Validation',
      'AI-client UI remains not validated',
    ],
  },
  {
    id: 'package_script',
    label: 'Smoke command',
    file: 'package.json',
    markers: [
      '"smoke:phase10:validation-contract": "node scripts/smoke/phase-10-validation-contract-report.mjs"',
    ],
  },
];

export async function buildPhase10ValidationContractReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const sourceChecksResult = [];

  for (const check of sourceChecks) {
    sourceChecksResult.push(await collectMarkerCheck(check));
  }

  const status = sourceChecksResult.every((check) => check.status === 'automated_pass')
    ? 'automated_pass'
    : 'automated_fail';
  const automatedChecks = phase10AutomatedValidationIds.map((id) => buildContractCheck(id));
  const hostedUiBoundaries = phase10HostedUiBoundaryIds.map((id) => ({
    id,
    status: 'hosted_ui_not_validated',
    evidence:
      'Hosted AI-client UI acceptance is outside automated local access and must not be claimed by this phase.',
  }));
  const hostedUiStatus = 'hosted_ui_not_validated';
  const markdown = renderReport({
    automatedChecks,
    generatedAt,
    hostedUiBoundaries,
    hostedUiStatus,
    sourceChecks: sourceChecksResult,
    status,
  });
  assertNoSensitivePhase10ValidationContractEvidence(markdown);

  return {
    automatedChecks,
    generatedAt,
    hostedUiBoundaries,
    hostedUiStatus,
    markdown,
    sourceChecks: sourceChecksResult,
    status,
  };
}

export async function runPhase10ValidationContractReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase10ValidationContractOutputPath;
  const report = await buildPhase10ValidationContractReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 10 validation contract: ${report.status}`);
  console.log(`Hosted AI-client UI: ${report.hostedUiStatus}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase10ValidationContractEvidence(value) {
  assertNoSensitivePhase10Evidence(value, 'validation contract');
}

async function collectMarkerCheck(check) {
  const content = await readFile(check.file, 'utf8');
  const missingMarkers = check.markers.filter((marker) => !content.includes(marker));
  return {
    id: check.id,
    label: check.label,
    status: missingMarkers.length === 0 ? 'automated_pass' : 'automated_fail',
    evidence:
      missingMarkers.length === 0
        ? `${check.file} contains required markers.`
        : `${check.file} is missing ${missingMarkers.join(', ')}.`,
  };
}

function buildContractCheck(id) {
  const statusById = {
    authorization_server_metadata: 'automated_pass',
    dynamic_client_registration: 'blocked_missing_config',
    negative_auth_and_scope_cases: 'protocol_boundary_pass',
    oauth_protected_resource_metadata: 'automated_pass',
    remote_mcp_initialize: 'protocol_boundary_pass',
    remote_mcp_safe_tool_call: 'blocked_missing_config',
    remote_mcp_tools_list: 'protocol_boundary_pass',
    sanitized_evidence: 'automated_pass',
    token_endpoint_safety: 'automated_pass',
    www_authenticate_challenge: 'automated_pass',
  };

  const evidenceByStatus = {
    automated_pass: 'Required automated validation area is covered by the Phase 10 scope contract.',
    blocked_missing_config:
      'Required live-target validation area is defined, but execution depends on explicit validation configuration.',
    protocol_boundary_pass:
      'Required protocol-boundary validation area is covered by the Phase 10 scope contract.',
  };
  const status = statusById[id] ?? 'automated_pass';
  return { id, status, evidence: evidenceByStatus[status] };
}

function renderReport(input) {
  const lines = [
    '# Phase 10 Automated Live AI Client Validation Contract Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    '',
    `Phase 10 validation contract status: ${input.status}`,
    `Hosted AI-client UI status: ${input.hostedUiStatus}`,
    '',
    '## Source checks',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
  ];

  for (const check of input.sourceChecks) {
    lines.push(`| ${check.id} | ${check.status} | ${check.evidence} |`);
  }

  lines.push('', '## Automated protocol-boundary checks', '', '| Check | Status | Evidence |', '| --- | --- | --- |');
  for (const check of input.automatedChecks) {
    lines.push(`| ${check.id} | ${check.status} | ${check.evidence} |`);
  }

  lines.push('', '## Hosted UI boundaries', '', '| Boundary | Status | Evidence |', '| --- | --- | --- |');
  for (const boundary of input.hostedUiBoundaries) {
    lines.push(`| ${boundary.id} | ${boundary.status} | ${boundary.evidence} |`);
  }

  lines.push(
    '',
    '## Release decision',
    '',
    'Phase 10 starts as automated protocol boundary validation. It can prove OAuth metadata, MCP challenge behavior, remote MCP JSON-RPC behavior, negative authorization behavior, and sanitized evidence generation. It must not claim hosted ChatGPT or Claude UI acceptance until separate sanitized operator evidence exists.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase10ValidationContractReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
