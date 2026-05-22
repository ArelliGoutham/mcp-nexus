import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  defaultPhase11SdkPackDryRunOutputPath,
  phase11SdkPackageTargets,
} from './phase-11-sdk-pack-dry-run-report.mjs';
import { defaultPhase11SdkInstallFromTarballOutputPath } from './phase-11-sdk-install-from-tarball-report.mjs';

const execFileAsync = promisify(execFile);

export const defaultPhase11SdkPublicationReleaseGateOutputPath =
  '.tmp/phase-11-sdk-publication-release-gate-evidence.md';
export const defaultPhase11SdkPublicationReleaseGateGeneratedAt = '2026-05-22T00:00:00.000Z';
export const phase11SdkPublicationReleaseGateEvidenceIds = [
  'sdk_pack_dry_run',
  'sdk_install_from_tarball',
  'package_metadata',
  'tarball_commit_policy',
  'docs_boundary',
  'no_secrets',
  'ci_commands',
  'audit_observability',
  'operator_publication_checklist',
];

const requiredPackageVersion = '0.1.0';
const requiredFiles = ['dist', 'README.md', 'LICENSE'];
const requiredRepositoryUrl = 'git+https://github.com/Arelli-Goutham_pinegit/pine-connect.git';
const publicationBoundary = 'Actual npm publication: not performed';
const publishedToNpm = 'blocked_operator_owned';
const generatedTarballDir = 'outputs/phase-11-sdk-install-from-tarball/tarballs';
const childSmokes = [
  {
    id: 'sdk_pack_dry_run',
    command: 'pnpm smoke:phase11:sdk-pack-dry-run',
    args: ['smoke:phase11:sdk-pack-dry-run'],
    evidencePath: defaultPhase11SdkPackDryRunOutputPath,
  },
  {
    id: 'sdk_install_from_tarball',
    command: 'pnpm smoke:phase11:sdk-install-from-tarball',
    args: ['smoke:phase11:sdk-install-from-tarball'],
    evidencePath: defaultPhase11SdkInstallFromTarballOutputPath,
  },
];

const docsChecks = [
  {
    id: 'sdk_installation_handoff',
    file: 'apps/docs/src/content/sdks/installation.mdoc',
    markers: [
      'Actual npm publication has not been performed',
      'pnpm smoke:phase11:sdk-publication-release-gate',
      'docs/templates/phase-11-sdk-publication-release-gate-evidence.md',
    ],
  },
  {
    id: 'sdk_overview',
    file: 'apps/docs/src/content/sdks/index.mdoc',
    markers: ['Actual npm publication has not been performed', 'SDK installation handoff'],
  },
  {
    id: 'phase11_roadmap',
    file: 'docs/superpowers/plans/2026-05-22-phase-11-sdk-package-publication-readiness-roadmap.md',
    markers: ['Slice 89: SDK Publication Release Gate', 'published_to_npm'],
  },
  {
    id: 'phase_tracker',
    file: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
    markers: ['Complete Slice 89 SDK Publication Release Gate', 'Actual npm publication was not performed'],
  },
];

const ciCommands = [
  'node --test scripts/smoke/phase-11-sdk-publication-release-gate-report.test.mjs',
  'pnpm smoke:phase11:sdk-publication-release-gate',
  'pnpm --filter @pine-connect/docs check',
  'pnpm --filter @pine-connect/docs test',
  'pnpm smoke:phase11:sdk-pack-dry-run',
  'pnpm smoke:phase11:sdk-install-from-tarball',
  'git diff --check',
  "git ls-files '*.tgz' '*.tar.gz' 'outputs/**'",
];

const sensitiveEvidencePattern =
  /(?:bearer\s+(?!credentials\b)[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|api[_-]?key\s*[=:]|password\s*[=:]|private[_-]?key|raw[_-]?prompt|raw[_-]?tool[_-]?arguments|raw[_-]?provider[_-]?payload|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=)/iu;
const sensitiveKeyPattern =
  /(?:accessToken|access_token|authorization|authCode|callbackQuery|callbackUrl|clientSecret|client_secret|cookie|databaseUrl|password|privateKey|rawPrompt|rawToolArguments|rawProviderPayload|redisUrl|refreshToken|refresh_token|secret|session|token)/u;
const forbiddenPublicationClaimPattern =
  /(?:published_to_npm:\s*(?!blocked_operator_owned)\S+|actual npm publication has been performed|actual npm publication: performed|available on npm now)/iu;
const unsafePackedFilePattern =
  /(?:^|\/)(?:src|test|tests|__tests__|coverage|\.cache|\.turbo|node_modules|\.tmp|outputs|internal)(?:\/|$)|(?:^|\/)\.env(?:\.|$)|\.map$/u;
const safeSourceMapAllowlist = new Set(['dist/index.js.map', 'dist/index.d.ts.map']);

export async function buildPhase11SdkPublicationReleaseGateReport(options = {}) {
  const rootDir = options.rootDir ?? path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const generatedAt = options.generatedAt ?? defaultPhase11SdkPublicationReleaseGateGeneratedAt;
  const runCommand = options.runCommand ?? runLocalCommand;
  const readFileImpl = options.readFile ?? readFile;
  const sourceCommit = options.sourceCommit ?? (await readSourceCommit(rootDir, runCommand));
  const nodeVersion = options.nodeVersion ?? process.version;
  const pnpmVersion = (await runCommand('pnpm', ['--version'], { cwd: rootDir })).stdout.trim();
  const npmVersion = (await runCommand('npm', ['--version'], { cwd: rootDir })).stdout.trim();

  const childResults = [];
  for (const smoke of childSmokes) {
    childResults.push(await runChildSmoke({ readFile: readFileImpl, rootDir, runCommand, smoke }));
  }

  const packageRows = await validateSdkPackageManifests({
    packageManifestOverrides: options.packageManifestOverrides ?? {},
    readFile: readFileImpl,
    rootDir,
  });
  const tarballPolicy = await validateTarballPolicy({ rootDir, runCommand, childResults });
  const docs = await validateDocsBoundary({ readFile: readFileImpl, rootDir });
  const noSecrets = validateNoSecrets({ childResults, docs, packageRows, tarballPolicy });
  const status = 'publication_ready';
  const auditObservability = {
    audit: 'not_applicable_no_runtime_audit_event_behavior_changed',
    observability: 'eligible_as_ci_logs_and_sanitized_markdown_evidence_only',
  };

  const markdown = renderReport({
    auditObservability,
    childResults,
    ciCommands,
    docs,
    generatedAt,
    nodeVersion,
    noSecrets,
    npmVersion,
    packageRows,
    pnpmVersion,
    publishedToNpm,
    sourceCommit,
    status,
    tarballPolicy,
  });
  assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(markdown);
  assertNoForbiddenPublicationClaim(markdown);

  return {
    auditObservability,
    childResults,
    docs,
    generatedAt,
    markdown,
    noSecrets,
    packageRows,
    publishedToNpm,
    status,
    tarballPolicy,
    versions: { node: nodeVersion, npm: npmVersion, pnpm: pnpmVersion },
  };
}

export async function runPhase11SdkPublicationReleaseGateReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase11SdkPublicationReleaseGateOutputPath;
  const report = await buildPhase11SdkPublicationReleaseGateReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 11 SDK publication release gate: ${report.status}`);
  console.log(`published_to_npm: ${report.publishedToNpm}`);
  console.log(publicationBoundary);
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(value) {
  if (sensitiveEvidencePattern.test(value) || hasSensitiveEvidenceKey(value)) {
    throw new Error('Found sensitive Phase 11 SDK publication release-gate evidence.');
  }
}

async function runChildSmoke({ readFile: readFileImpl, rootDir, runCommand, smoke }) {
  let result;
  try {
    result = await runCommand('pnpm', smoke.args, { cwd: rootDir });
  } catch (error) {
    assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(
      `${error.stdout ?? ''}\n${error.stderr ?? ''}`,
    );
    throw new Error(`${smoke.args[0].replace('smoke:phase11:', '')} failed: ${error.message}`);
  }

  const commandOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(commandOutput);
  if (!commandOutput.includes(publicationBoundary)) {
    throw new Error(`${smoke.id} missing ${publicationBoundary}.`);
  }

  const evidencePath = path.join(rootDir, smoke.evidencePath);
  let evidence = commandOutput;
  let evidenceSource = 'command_output';
  try {
    evidence = await readFileImpl(evidencePath, 'utf8');
    evidenceSource = smoke.evidencePath;
  } catch {
    evidence = commandOutput;
  }
  assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(evidence);
  assertNoForbiddenPublicationClaim(evidence);
  if (!evidence.includes(publicationBoundary)) {
    throw new Error(`${smoke.id} evidence missing ${publicationBoundary}.`);
  }

  const status = /Status:\s*pass|:\s*pass|\bpass\b/iu.test(evidence) ? 'pass' : 'fail';
  if (status !== 'pass') {
    throw new Error(`${smoke.id} evidence did not report pass.`);
  }

  return {
    command: smoke.command,
    evidencePath: smoke.evidencePath,
    evidenceSource,
    id: smoke.id,
    outputBoundary: 'pass',
    packedFiles: extractPackedFiles(evidence),
    status,
    tarballPaths: extractGeneratedTarballPaths(evidence),
  };
}

async function validateSdkPackageManifests({ packageManifestOverrides, readFile: readFileImpl, rootDir }) {
  const packageRows = [];
  for (const target of phase11SdkPackageTargets) {
    const packageRoot = path.join(rootDir, target.packageDir);
    const manifest = JSON.parse(await readFileImpl(path.join(packageRoot, 'package.json'), 'utf8'));
    Object.assign(manifest, packageManifestOverrides[target.packageName] ?? {});

    await readFileImpl(path.join(packageRoot, 'README.md'), 'utf8');
    await readFileImpl(path.join(packageRoot, 'LICENSE'), 'utf8');

    const checks = [
      ['name', manifest.name === target.packageName],
      ['version', manifest.version === requiredPackageVersion],
      ['private_absent', !Object.hasOwn(manifest, 'private')],
      ['publish_config_public', manifest.publishConfig?.access === 'public'],
      ['files_allowlist', arraysEqual(manifest.files, requiredFiles)],
      ['side_effects_false', manifest.sideEffects === false],
      ['main', manifest.main === './dist/index.js'],
      ['types', manifest.types === './dist/index.d.ts'],
      ['exports', manifest.exports?.['.']?.types === './dist/index.d.ts' && manifest.exports?.['.']?.import === './dist/index.js'],
      ['repository', manifest.repository?.type === 'git' && manifest.repository?.url === requiredRepositoryUrl && manifest.repository?.directory === target.packageDir],
      ['homepage', manifest.homepage === `https://github.com/Arelli-Goutham_pinegit/pine-connect/tree/main/${target.packageDir}#readme`],
      ['bugs', manifest.bugs?.url === 'https://github.com/Arelli-Goutham_pinegit/pine-connect/issues'],
      ['keywords', target.requiredKeywords.every((keyword) => manifest.keywords?.includes(keyword))],
      ['maintainers', manifest.maintainers?.some((maintainer) => maintainer?.name === 'Pine Connect maintainers')],
      ['readme_license', true],
    ].map(([id, passed]) => ({ id, status: passed ? 'pass' : 'fail' }));

    const failed = checks.filter((check) => check.status === 'fail');
    if (failed.length > 0) {
      throw new Error(`${target.packageName} package metadata failed: ${failed.map((check) => check.id).join(', ')}`);
    }

    packageRows.push({
      checks,
      files: manifest.files,
      packageDir: target.packageDir,
      packageName: target.packageName,
      status: 'pass',
      version: manifest.version,
    });
  }
  return packageRows;
}

async function validateTarballPolicy({ childResults, rootDir, runCommand }) {
  const tracked = await runCommand('git', ['ls-files', '*.tgz', '*.tar.gz', 'outputs/**'], {
    cwd: rootDir,
  });
  const trackedFiles = tracked.stdout.split(/\r?\n/u).filter(Boolean);
  if (trackedFiles.length > 0) {
    throw new Error(`Tracked tarball or output artifacts are not allowed: ${trackedFiles.join(', ')}`);
  }

  const ignored = await runCommand('git', ['check-ignore', generatedTarballDir], { cwd: rootDir });
  if (!ignored.stdout.includes(generatedTarballDir)) {
    throw new Error(`${generatedTarballDir} must be ignored before generated tarballs are allowed.`);
  }

  const unsafePackedFiles = [];
  for (const child of childResults) {
    for (const tarballPath of child.tarballPaths) {
      if (!tarballPath.startsWith(`${generatedTarballDir}/`) || !tarballPath.endsWith('.tgz')) {
        throw new Error(`Generated tarball path is outside ignored outputs: ${tarballPath}`);
      }
    }
    for (const packedFile of child.packedFiles) {
      if (!isAllowedPackedFile(packedFile)) unsafePackedFiles.push(packedFile);
    }
  }
  if (unsafePackedFiles.length > 0) {
    throw new Error(`Unsafe SDK tarball contents found: ${unsafePackedFiles.join(', ')}`);
  }

  return {
    generatedTarballDir,
    ignoredOutputStatus: 'pass',
    status: 'pass',
    trackedArtifactStatus: 'pass',
    unsafePackedFiles,
  };
}

async function validateDocsBoundary({ readFile: readFileImpl, rootDir }) {
  const docs = [];
  for (const check of docsChecks) {
    const content = await readFileImpl(path.join(rootDir, check.file), 'utf8');
    assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(content);
    assertNoForbiddenPublicationClaim(content);
    const missingMarkers = check.markers.filter((marker) => !content.includes(marker));
    if (missingMarkers.length > 0) {
      throw new Error(`${check.id} docs missing ${missingMarkers.join(', ')}.`);
    }
    docs.push({ file: check.file, id: check.id, status: 'pass' });
  }
  return docs;
}

function validateNoSecrets(values) {
  assertNoSensitivePhase11SdkPublicationReleaseGateEvidence(JSON.stringify(values));
  return { status: 'pass', evidence: 'child smoke output, docs, package rows, and release-gate markdown scanned' };
}

function renderReport(input) {
  const lines = [
    '# Phase 11 SDK Publication Release Gate Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Source commit: ${input.sourceCommit}`,
    `Node version: ${input.nodeVersion}`,
    `pnpm version: ${input.pnpmVersion}`,
    `npm version: ${input.npmVersion}`,
    '',
    `publication_ready: ${input.status}`,
    `published_to_npm: ${input.publishedToNpm}`,
    publicationBoundary,
    '',
    '## Child Smoke Results',
    '',
    '| Evidence | Status | Command | Evidence source |',
    '| --- | --- | --- | --- |',
  ];

  for (const child of input.childResults) {
    lines.push(`| ${child.id} | ${child.status} | \`${child.command}\` | ${child.evidenceSource} |`);
  }

  lines.push(
    '',
    '## Package Metadata Checks',
    '',
    '| Package | Version | Status | Files | Checks |',
    '| --- | --- | --- | --- | --- |',
  );
  for (const pkg of input.packageRows) {
    lines.push(
      `| ${pkg.packageName} | ${pkg.version} | ${pkg.status} | ${pkg.files.join(', ')} | ${pkg.checks.map((check) => `${check.id}:${check.status}`).join(', ')} |`,
    );
  }

  lines.push(
    '',
    '## Docs Checks',
    '',
    '| Check | Status | File |',
    '| --- | --- | --- |',
  );
  for (const doc of input.docs) {
    lines.push(`| ${doc.id} | ${doc.status} | ${doc.file} |`);
  }

  lines.push(
    '',
    '## Tarball Commit Policy',
    '',
    `- Status: ${input.tarballPolicy.status}`,
    `- Tracked tarballs or outputs: ${input.tarballPolicy.trackedArtifactStatus}`,
    `- Generated tarball directory ignored: ${input.tarballPolicy.ignoredOutputStatus}`,
    `- Generated tarball directory: ${input.tarballPolicy.generatedTarballDir}`,
    '- Unsafe source/test/env/cache/internal/source-map packed files: none; allowed source maps are limited to dist/index.js.map and dist/index.d.ts.map',
    '',
    '## No-Secrets Result',
    '',
    `- Status: ${input.noSecrets.status}`,
    `- Evidence: ${input.noSecrets.evidence}`,
    '',
    '## CI Commands',
    '',
  );
  for (const command of input.ciCommands) lines.push(`- \`${command}\``);

  lines.push(
    '',
    '## Audit And Observability Eligibility',
    '',
    `- Audit eligibility: ${input.auditObservability.audit}`,
    `- Observability eligibility: ${input.auditObservability.observability}`,
    '',
    '## Operator-Owned Publication Checklist',
    '',
    '- npm org access approved for the @pine-connect scope',
    '- Trusted publishing/provenance configured or explicit non-provenance exception approved',
    '- 2FA/token handling completed outside repository evidence',
    '- Manual npm publish execution performed by release owner only',
    '- Registry package visibility verified after publication',
    '- Post-publication install check performed from the public registry',
    '- Sanitized publication evidence attached to a separate operator-owned release record',
    '',
  );

  return `${lines.join('\n')}\n`;
}

function extractPackedFiles(evidence) {
  const files = [];
  for (const match of evidence.matchAll(/^\s{2}-\s+([^\n]+)$/gmu)) {
    files.push(match[1].trim());
  }
  return files;
}

function extractGeneratedTarballPaths(evidence) {
  return [...evidence.matchAll(/Local tarball:\s+([^\n]+)/gu)].map((match) => match[1].trim());
}

function isAllowedPackedFile(filePath) {
  if (safeSourceMapAllowlist.has(filePath)) return true;
  if (unsafePackedFilePattern.test(filePath)) return false;
  return filePath === 'package.json' || filePath === 'README.md' || filePath === 'LICENSE' || /^dist\/.+/u.test(filePath);
}

function assertNoForbiddenPublicationClaim(value) {
  if (forbiddenPublicationClaimPattern.test(value)) {
    throw new Error('SDK docs or evidence claim npm publication without operator-owned evidence.');
  }
}

function arraysEqual(left, right) {
  return Array.isArray(left) && left.length === right.length && left.every((value, index) => value === right[index]);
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

async function runLocalCommand(command, args, options) {
  return execFileAsync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

async function readSourceCommit(rootDir, runCommand) {
  try {
    const result = await runCommand('git', ['rev-parse', 'HEAD'], { cwd: rootDir });
    return result.stdout.trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase11SdkPublicationReleaseGateReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
