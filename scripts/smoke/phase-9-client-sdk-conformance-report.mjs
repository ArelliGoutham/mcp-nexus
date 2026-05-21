import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const phase9ClientSdkConformanceManualEvidenceGroupIds = [
  'live_chatgpt_private_connection',
  'live_chatgpt_workspace_publication',
  'live_claude_remote_connection',
  'production_public_url_validation',
  'npm_package_publication',
  'customer_beta_acceptance',
];

export const defaultPhase9ClientSdkConformanceOutputPath =
  'docs/templates/phase-9-client-sdk-conformance-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const sourceChecks = [
  {
    id: 'distribution_profiles',
    label: 'Distribution profiles',
    file: 'scripts/smoke/phase-9-distribution-contract-report.mjs',
    markers: [
      'generic_remote_mcp',
      'chatgpt_private',
      'chatgpt_workspace',
      'chatgpt_public_review',
      'claude_style_remote',
      'manual_validation_blocked',
      'public_submission_blocked',
    ],
  },
  {
    id: 'public_oauth_mcp_metadata',
    label: 'Public OAuth and MCP metadata references',
    file: 'apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc',
    markers: [
      'mcp_resource_url',
      'oauth_authorization_url',
      'oauth_token_url',
      'dynamic_client_registration',
      'mcp:tools.read',
      'mcp:tools.call',
    ],
  },
  {
    id: 'mcp_apps_compatibility',
    label: 'MCP Apps compatibility',
    file: 'apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc',
    markers: [
      'MCP Apps compatibility',
      'mcp_gateway_runtime',
      'openai_apps_sdk_components',
      'Portable remote MCP baseline',
    ],
  },
  {
    id: 'consumer_sdk_exports',
    label: 'Consumer SDK package exports',
    file: 'packages/sdk-client/src/index.ts',
    markers: [
      'export class McpNexusClient',
      'listConnectors',
      'getPermissions',
      'callTool',
      'serializeMcpNexusError',
    ],
  },
  {
    id: 'provider_sdk_exports',
    label: 'Provider SDK package exports',
    file: 'packages/sdk-provider/src/index.ts',
    markers: [
      'createProviderMetadata',
      'createMcpServerMetadata',
      'createEndpointMetadata',
      'createToolMetadata',
      'createProviderSubmissionArtifact',
      'assertValidProviderSubmissionArtifact',
    ],
  },
  {
    id: 'sdk_safety_exports',
    label: 'SDK safety package exports',
    file: 'packages/sdk-safety/src/index.ts',
    markers: [
      'redactSdkSensitiveString',
      'SdkSafeError',
      'serializeSdkSafeError',
      'normalizeSdkRequestId',
      'assertNoSdkSensitiveEvidence',
    ],
  },
  {
    id: 'sdk_docs',
    label: 'SDK docs',
    file: 'apps/docs/src/content/sdks/consumer-typescript-sdk.mdoc',
    markers: ['Consumer TypeScript SDK', 'Initialize the client', 'Call tools', 'Handle reconnect'],
  },
  {
    id: 'sdk_security_docs',
    label: 'SDK security docs',
    file: 'apps/docs/src/content/sdks/security.mdoc',
    markers: ['SDK security and observability', 'Access token handling', 'Request IDs'],
  },
  {
    id: 'sdk_examples',
    label: 'SDK examples',
    file: 'examples/sdk-client/package.json',
    markers: ['connector-listing', 'permission-check', 'tool-call', 'error-handling'],
  },
  {
    id: 'manual_groups_blocked',
    label: 'Manual validation groups blocked',
    file: 'docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md',
    markers: [
      'Slice 79: AI Client And SDK Automated Conformance Harness',
      'manual/live validation groups blocked by default',
    ],
  },
];

const noSecretsFiles = [
  'apps/docs/src/content/docs/auth/chatgpt-apps-readiness.mdoc',
  'apps/docs/src/content/docs/auth/mcp-apps-compatibility.mdoc',
  'apps/docs/src/content/sdks/consumer-typescript-sdk.mdoc',
  'apps/docs/src/content/sdks/security.mdoc',
  'examples/sdk-client/mock-connector-listing.ts',
  'examples/sdk-client/mock-error-handling.ts',
  'examples/sdk-client/mock-permission-check.ts',
  'examples/sdk-client/mock-support.ts',
  'examples/sdk-client/mock-tool-call.ts',
  'docs/templates/phase-9-distribution-contract-evidence.md',
  'docs/templates/phase-9-apps-readiness-evidence.md',
  'docs/templates/phase-9-sdk-docs-evidence.md',
  'docs/templates/phase-9-sdk-safety-evidence.md',
];

const unsafeEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|KEYCLOAK_SESSION|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=|\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?)\b)/iu;

export async function buildPhase9ClientSdkConformanceReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const checks = [];

  for (const check of sourceChecks) {
    checks.push(await collectMarkerCheck(check));
  }

  checks.push(await collectNoSecretsCheck());

  const status = checks.every((check) => check.status === 'pass') ? 'pass' : 'fail';
  const manualEvidenceGroups = phase9ClientSdkConformanceManualEvidenceGroupIds.map((id) => ({
    id,
    status: 'blocked',
    evidence: 'Manual or live validation remains operator-owned for Phase 9 local completion.',
  }));
  const manualValidationStatus = 'blocked';
  const markdown = renderReport({ generatedAt, checks, manualEvidenceGroups, manualValidationStatus, status });
  assertNoSensitivePhase9ClientSdkConformanceEvidence(markdown);

  return {
    checks,
    generatedAt,
    manualEvidenceGroups,
    manualValidationStatus,
    markdown,
    status,
  };
}

export async function runPhase9ClientSdkConformanceReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase9ClientSdkConformanceOutputPath;
  const report = await buildPhase9ClientSdkConformanceReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 9 client and SDK conformance source: ${report.status}`);
  console.log(`Manual/live validation: ${report.manualValidationStatus}`);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase9ClientSdkConformanceEvidence(value) {
  if (unsafeEvidencePattern.test(value)) {
    throw new Error('Generated content contains sensitive Phase 9 client SDK conformance evidence.');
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

async function collectNoSecretsCheck() {
  const findings = [];
  for (const file of noSecretsFiles) {
    const content = await readFile(file, 'utf8');
    if (unsafeEvidencePattern.test(content)) {
      findings.push(file);
    }
  }

  return {
    id: 'no_secrets_checks',
    label: 'No-secrets checks',
    status: findings.length === 0 ? 'pass' : 'fail',
    evidence:
      findings.length === 0
        ? 'Docs, examples, and generated evidence contain sanitized placeholders only.'
        : `Unsafe evidence found in ${findings.join(', ')}.`,
  };
}

function renderReport(input) {
  const lines = [
    '# Phase 9 Client And SDK Conformance Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Status: ${input.status}`,
    `Manual validation: ${input.manualValidationStatus}`,
    '',
    '## Source checks',
    '',
  ];

  for (const check of input.checks) {
    lines.push(
      `- ${check.status === 'pass' ? '[x]' : '[ ]'} ${check.label} (${check.id}): ${check.evidence}`,
    );
  }

  lines.push('', '## Manual evidence', '');
  for (const group of input.manualEvidenceGroups) {
    lines.push(`- ${group.id}: ${group.status} - ${group.evidence}`);
  }

  lines.push(
    '',
    '## Completion boundary',
    '',
    'Phase 9 conformance is local automated readiness only. Live AI-client connection, package publication, production rollout, and customer beta acceptance remain blocked until operator-owned evidence is supplied.',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase9ClientSdkConformanceReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
