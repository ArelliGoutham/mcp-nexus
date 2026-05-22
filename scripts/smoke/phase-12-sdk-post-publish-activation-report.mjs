import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const defaultPhase12SdkPostPublishActivationOutputPath =
  '.tmp/phase-12-sdk-post-publish-activation-evidence.md';
export const defaultPhase12SdkPostPublishActivationGeneratedAt = '2026-05-22T00:00:00.000Z';
export const phase12SdkPostPublishActivationEvidenceEnvVar =
  'PINE_CONNECT_SDK_POST_PUBLISH_EVIDENCE';
export const phase12SdkPostPublishActivationEvidenceIds = [
  'operator_evidence_source',
  'package_publication_evidence',
  'source_commit_match',
  'provenance_status',
  'public_install_status',
  'docs_activation_boundary',
  'no_secrets',
];

const rootDirFromModule = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const blockedStatus = 'blocked_operator_evidence_required';
const readyStatus = 'post_publish_docs_ready';
const blockedPublishedToNpm = 'blocked_operator_owned';
const readyPublishedToNpm = 'operator_evidence_pass';
const requiredPackageManifests = [
  'packages/sdk-client/package.json',
  'packages/sdk-provider/package.json',
  'packages/sdk-safety/package.json',
];
const docsActivationChecks = [
  {
    file: 'apps/docs/src/content/sdks/installation.mdoc',
    markers: [
      'post-publication activation gate is blocked by default',
      'pnpm smoke:phase12:sdk-post-publish-activation',
      'Public registry availability is not claimed by default',
      'docs/templates/phase-12-sdk-post-publish-activation-evidence.md',
    ],
  },
];

const sensitiveEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|cookie:\s*\S+|cookies?\s*[:=]\s*\S+|(?:^|\b)tokens?\s*[:=]\s*\S+|otp\s*[:=]\s*\S+|\/\/registry\.npmjs\.org\/:_authToken\s*=\s*\S+|NPM_TOKEN\s*=\s*\S+|(?:^|\b)npm_[A-Za-z0-9_=-]{10,}|client[_ -]?secret\s*[:=]\s*\S+|(?:auth[_ -]?code|authorization[_ -]?code|oauth[_ -]?code)\s*[:=]\s*\S+|access[_ -]?token\s*[:=]\s*\S+|refresh[_ -]?token\s*[:=]\s*\S+|password\s*[:=]\s*\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|private[_ -]?key\s*[:=]\s*\S+|(?:postgres|postgresql|mysql|mongodb):\/\/\S+|rediss?:\/\/\S+|raw[_ -]?prompts?\s*[:=]\s*\S+|raw\s+prompts?\s*:\s*\S+|raw[_ -]?mcp[_ -]?tool[_ -]?(?:arguments?|args?)\s*[:=]\s*\S+|raw[_ -]?tool[_ -]?(?:arguments?|args?)\s*[:=]\s*\S+|raw[_ -]?provider[_ -]?payloads?\s*[:=]\s*\S+|provider[_ -]?payloads?\s*[:=]\s*\S+)/iu;
const sensitiveKeyPattern =
  /^(?:accessToken|access_token|authorization|authCode|auth_code|authToken|auth_token|callbackQuery|callbackUrl|clientSecret|client_secret|cookie|cookies|databaseUrl|database_url|npmAuth|npm_auth|npmToken|npm_token|otp|password|privateKey|private_key|providerPayload|provider_payload|rawPrompt|raw_prompt|rawMcpToolArguments|raw_mcp_tool_arguments|rawMcpToolArgs|raw_mcp_tool_args|rawProviderPayload|raw_provider_payload|redisUrl|redis_url|refreshToken|refresh_token|secret|session|token|tokens)$/iu;
const forbiddenDefaultDocsClaimPattern =
  /(?:packages are available from the public npm registry|published_to_npm:\s*pass|public registry availability:\s*(?:available|pass)|actual npm publication:\s*performed|actual npm publication has been performed)/iu;

export async function buildPhase12SdkPostPublishActivationReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const generatedAt = options.generatedAt ?? defaultPhase12SdkPostPublishActivationGeneratedAt;
  const readFileImpl = options.readFile ?? readFile;
  const env = options.env ?? process.env;
  const evidencePath = options.evidencePath ?? env[phase12SdkPostPublishActivationEvidenceEnvVar];

  const packageMetadata = await readSdkPackageMetadata({ readFile: readFileImpl, rootDir });
  const docs = await validateDocsActivationBoundary({ readFile: readFileImpl, rootDir });
  const operatorEvidence = await readOperatorEvidence({ evidencePath, readFile: readFileImpl, rootDir });
  const packages = operatorEvidence.status === 'present'
    ? validateOperatorPackageEvidence({ evidence: operatorEvidence.value, packageMetadata })
    : packageMetadata.map((pkg) => ({
        ...pkg,
        provenanceStatus: 'blocked',
        publicInstallStatus: 'blocked',
        sourceCommit: 'blocked_operator_evidence_required',
        status: blockedStatus,
      }));

  const ready = packages.every((pkg) => pkg.status === 'pass');
  const status = ready ? readyStatus : blockedStatus;
  const publishedToNpm = ready ? readyPublishedToNpm : blockedPublishedToNpm;
  const sourceCommit = ready
    ? packages[0].sourceCommit
    : operatorEvidence.value?.source_commit ?? 'blocked_operator_evidence_required';
  const noSecrets = { status: 'pass', evidence: 'operator JSON evidence, docs boundary, and generated markdown scanned' };

  const markdown = renderReport({
    docs,
    generatedAt,
    noSecrets,
    operatorEvidence,
    packages,
    publishedToNpm,
    sourceCommit,
    status,
  });
  assertNoSensitivePhase12SdkPostPublishActivationEvidence(markdown);
  if (status !== readyStatus) assertNoForbiddenDefaultDocsClaim(markdown);

  return {
    docs,
    generatedAt,
    markdown,
    noSecrets,
    operatorEvidence: {
      source: operatorEvidence.source,
      status: operatorEvidence.status,
    },
    packages,
    publishedToNpm,
    sourceCommit,
    status,
  };
}

export async function runPhase12SdkPostPublishActivationReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const outputPath = path.resolve(rootDir, options.outputPath ?? defaultPhase12SdkPostPublishActivationOutputPath);
  const report = await buildPhase12SdkPostPublishActivationReport({ ...options, rootDir });

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 12 SDK post-publish activation: ${report.status}`);
  console.log(`published_to_npm: ${report.publishedToNpm}`);
  console.log(`Wrote ${path.relative(rootDir, outputPath)}`);
  return report;
}

export function assertNoSensitivePhase12SdkPostPublishActivationEvidence(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (sensitiveEvidencePattern.test(text) || hasSensitiveEvidenceKey(text)) {
    throw new Error('Found sensitive Phase 12 SDK post-publish activation evidence.');
  }
}

async function readSdkPackageMetadata({ readFile: readFileImpl, rootDir }) {
  const packages = [];
  for (const manifestPath of requiredPackageManifests) {
    const manifest = JSON.parse(await readFileImpl(path.join(rootDir, manifestPath), 'utf8'));
    if (!manifest.name?.startsWith('@pine-connect/') || !manifest.version) {
      throw new Error(`SDK package manifest missing public name or version: ${manifestPath}`);
    }
    packages.push({
      manifestPath,
      name: manifest.name,
      version: manifest.version,
    });
  }
  return packages;
}

async function validateDocsActivationBoundary({ readFile: readFileImpl, rootDir }) {
  const docs = [];
  for (const check of docsActivationChecks) {
    const content = await readFileImpl(path.join(rootDir, check.file), 'utf8');
    assertNoForbiddenDefaultDocsClaim(content);
    const missingMarkers = check.markers.filter((marker) => !content.includes(marker));
    if (missingMarkers.length > 0) {
      throw new Error(`${check.file} missing post-publish activation markers: ${missingMarkers.join(', ')}`);
    }
    docs.push({ file: check.file, status: 'pass' });
  }
  return docs;
}

async function readOperatorEvidence({ evidencePath, readFile: readFileImpl, rootDir }) {
  if (!evidencePath) {
    return { source: 'none', status: 'missing', value: undefined };
  }

  const resolvedPath = path.resolve(rootDir, evidencePath);
  const raw = await readFileImpl(resolvedPath, 'utf8');
  assertNoSensitivePhase12SdkPostPublishActivationEvidence(raw);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error('Phase 12 SDK post-publish activation evidence must be JSON.', { cause: error });
  }
  assertNoSensitiveObjectKeys(parsed);
  assertNoSensitivePhase12SdkPostPublishActivationEvidence(JSON.stringify(parsed));
  return { source: evidencePath, status: 'present', value: parsed };
}

function validateOperatorPackageEvidence({ evidence, packageMetadata }) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) {
    throw new Error('Phase 12 SDK post-publish activation evidence must be a JSON object.');
  }
  if (!Array.isArray(evidence.packages)) {
    throw new Error('Phase 12 SDK post-publish activation evidence must include packages array.');
  }

  const rows = [];
  for (const expected of packageMetadata) {
    const actual = evidence.packages.find((pkg) => pkg?.name === expected.name);
    if (!actual) {
      rows.push(blockedPackageRow(expected, 'missing_package_evidence'));
      continue;
    }

    const versionMatches = actual.version === expected.version;
    const sourceCommit = actual.source_commit ?? evidence.source_commit;
    const sourceCommitPresent = typeof sourceCommit === 'string' && sourceCommit.trim().length > 0;
    const provenanceStatus = actual.provenance?.status === 'pass' ? 'pass' : 'blocked';
    const publicInstallStatus = actual.public_install?.status === 'pass' ? 'pass' : 'blocked';
    const packageStatus =
      versionMatches && sourceCommitPresent && provenanceStatus === 'pass' && publicInstallStatus === 'pass'
        ? 'pass'
        : blockedStatus;

    rows.push({
      manifestPath: expected.manifestPath,
      name: expected.name,
      provenanceStatus,
      publicInstallStatus,
      sourceCommit: sourceCommitPresent ? sourceCommit.trim() : 'blocked_operator_evidence_required',
      status: packageStatus,
      version: actual.version,
      versionStatus: versionMatches ? 'pass' : 'blocked',
    });
  }

  const passingRows = rows.filter((row) => row.status === 'pass');
  const sourceCommits = new Set(passingRows.map((row) => row.sourceCommit));
  if (passingRows.length === packageMetadata.length && sourceCommits.size !== 1) {
    return rows.map((row) => ({
      ...row,
      reason: 'source_commit_mismatch',
      status: blockedStatus,
    }));
  }

  return rows;
}

function blockedPackageRow(expected, reason) {
  return {
    manifestPath: expected.manifestPath,
    name: expected.name,
    provenanceStatus: 'blocked',
    publicInstallStatus: 'blocked',
    reason,
    sourceCommit: 'blocked_operator_evidence_required',
    status: blockedStatus,
    version: expected.version,
    versionStatus: 'blocked',
  };
}

function renderReport(input) {
  const lines = [
    '# Phase 12 SDK Post-Publish Activation Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Source commit: ${input.sourceCommit}`,
    '',
    `Status: ${input.status}`,
    `published_to_npm: ${input.publishedToNpm}`,
    `Operator evidence source: ${input.operatorEvidence.source}`,
    `Operator evidence status: ${input.operatorEvidence.status}`,
    `Public registry availability: ${
      input.status === readyStatus ? 'operator evidence validated' : 'not claimed'
    }`,
    '',
    '## Package Evidence',
    '',
    '| Package | Version | Status | Source commit | Provenance | Public install |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const pkg of input.packages) {
    lines.push(
      `| ${pkg.name} | ${pkg.version} | ${pkg.status} | ${pkg.sourceCommit} | provenance: ${pkg.provenanceStatus} | public_install: ${pkg.publicInstallStatus} |`,
    );
  }

  lines.push(
    '',
    '## Docs Activation Boundary',
    '',
    input.status === readyStatus
      ? 'Public docs may switch to registry-available wording because this report reached `post_publish_docs_ready` from sanitized operator evidence for all three SDK packages.'
      : 'Public docs remain in readiness wording until sanitized operator evidence passes for all three SDK packages.',
    '',
    '| File | Status |',
    '| --- | --- |',
  );
  for (const doc of input.docs) lines.push(`| ${doc.file} | ${doc.status} |`);

  lines.push(
    '',
    '## No-Secrets Result',
    '',
    `- Status: ${input.noSecrets.status}`,
    `- Evidence: ${input.noSecrets.evidence}`,
    '',
    '## Verification Commands',
    '',
    '- `node --test scripts/smoke/phase-12-sdk-post-publish-activation-report.test.mjs`',
    '- `pnpm smoke:phase12:sdk-post-publish-activation`',
    '- `pnpm --filter @pine-connect/docs check`',
    '- `pnpm --filter @pine-connect/docs test`',
    "- `git ls-files '*.tgz' '*.tar.gz' 'outputs/**' '.tmp/**'`",
    '- `git diff --check`',
    '',
  );

  return `${lines.join('\n')}\n`;
}

function assertNoForbiddenDefaultDocsClaim(value) {
  if (forbiddenDefaultDocsClaimPattern.test(value)) {
    throw new Error('SDK docs or activation evidence claim public registry availability without sanitized operator evidence.');
  }
}

function hasSensitiveEvidenceKey(value) {
  try {
    assertNoSensitiveObjectKeys(JSON.parse(value));
    return false;
  } catch (error) {
    return error.message === 'sensitive_key';
  }
}

function assertNoSensitiveObjectKeys(value) {
  if (Array.isArray(value)) {
    for (const item of value) assertNoSensitiveObjectKeys(item);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, childValue] of Object.entries(value)) {
      if (sensitiveKeyPattern.test(key)) throw new Error('sensitive_key');
      assertNoSensitiveObjectKeys(childValue);
    }
  }
}

function parseEvidencePathArg(argv) {
  const [, , first, second] = argv;
  if (!first) return undefined;
  if (first === '--evidence') return second;
  if (first.startsWith('--evidence=')) return first.slice('--evidence='.length);
  return first;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase12SdkPostPublishActivationReport({ evidencePath: parseEvidencePathArg(process.argv) }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
