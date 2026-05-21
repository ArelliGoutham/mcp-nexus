import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const phase9SdkSafetyChecklistIds = [
  'shared_redaction_helper',
  'shared_error_shape',
  'request_id_policy',
  'sdk_security_guide',
  'package_wiring',
];

export const defaultPhase9SdkSafetyOutputPath =
  'docs/templates/phase-9-sdk-safety-evidence.md';

const defaultGeneratedAt = '2026-05-21T00:00:00.000Z';

const sourceChecks = [
  {
    id: 'shared_redaction_helper',
    file: 'packages/sdk-safety/src/index.ts',
    markers: ['redactSdkSensitiveString', 'redactSdkJsonValue', 'assertNoSdkSensitiveEvidence'],
  },
  {
    id: 'shared_error_shape',
    file: 'packages/sdk-safety/src/index.ts',
    markers: ['SdkSafeError', 'serializeSdkSafeError', 'SerializedSdkSafeError'],
  },
  {
    id: 'request_id_policy',
    file: 'packages/sdk-safety/src/index.ts',
    markers: ['normalizeSdkRequestId', 'requestIdPattern'],
  },
  {
    id: 'sdk_security_guide',
    file: 'apps/docs/src/content/sdks/security.mdoc',
    markers: ['# SDK security and observability', 'Access token handling', 'Request IDs'],
  },
  {
    id: 'package_wiring',
    file: 'package.json',
    markers: ['smoke:phase9:sdk-safety'],
  },
];

export async function buildPhase9SdkSafetyReport(options = {}) {
  const generatedAt = options.generatedAt ?? defaultGeneratedAt;
  const checks = [];

  for (const check of sourceChecks) {
    const content = await readFile(check.file, 'utf8');
    const missingMarkers = check.markers.filter((marker) => !content.includes(marker));
    checks.push({
      id: check.id,
      status: missingMarkers.length === 0 ? 'pass' : 'fail',
      evidence:
        missingMarkers.length === 0
          ? `${check.file} contains required markers.`
          : `${check.file} is missing ${missingMarkers.join(', ')}.`,
    });
  }

  const status = checks.every((check) => check.status === 'pass') ? 'pass' : 'fail';
  const markdown = renderReport({ generatedAt, checks, status });
  assertNoSensitiveSdkSafetyEvidence(markdown);
  return { generatedAt, checks, markdown, status };
}

export async function runPhase9SdkSafetyReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase9SdkSafetyOutputPath;
  const report = await buildPhase9SdkSafetyReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 9 SDK safety source: ${report.status}`);
  console.log('Manual package publication: blocked');
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitiveSdkSafetyEvidence(value) {
  const unsafePattern =
    /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|KEYCLOAK_SESSION|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=)/iu;
  if (unsafePattern.test(value)) {
    throw new Error('Generated content contains sensitive SDK safety evidence.');
  }
}

function renderReport(input) {
  const lines = [
    '# Phase 9 SDK Safety Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Status: ${input.status}`,
    '',
    '## Source checks',
    '',
  ];

  for (const check of input.checks) {
    lines.push(`- ${check.status === 'pass' ? '[x]' : '[ ]'} ${check.id}: ${check.evidence}`);
  }

  lines.push(
    '',
    '## Manual evidence',
    '',
    '- Manual package publication: blocked',
    '- Live AI-client validation: blocked',
    '- Production token validation: blocked',
    '',
  );

  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase9SdkSafetyReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
