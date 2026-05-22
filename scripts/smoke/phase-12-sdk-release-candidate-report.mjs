import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const defaultPhase12SdkReleaseCandidateOutputPath =
  '.tmp/phase-12-sdk-release-candidate-evidence.md';
export const defaultPhase12SdkReleaseCandidateGeneratedAt = '2026-05-22T00:00:00.000Z';
export const phase12SdkReleaseCandidateGitTimeoutMs = 10 * 1000;
export const phase12SdkReleaseCandidatePhase11TimeoutMs = 2 * 60 * 1000;
export const phase12SdkReleaseCandidateEvidenceIds = [
  'source_commit',
  'phase11_release_gate',
  'package_metadata',
  'runbook_presence',
  'no_secrets',
  'operator_publication_blockers',
];

const publishedToNpm = 'blocked_operator_owned';
const phase11ReadyStatus = 'publication_ready';
const releaseCandidateReadyStatus = 'release_candidate_ready';
const rootDirFromModule = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

const sdkPackageManifests = [
  'packages/sdk-client/package.json',
  'packages/sdk-provider/package.json',
  'packages/sdk-safety/package.json',
];

const requiredPresenceChecks = [
  {
    id: 'slice90_npm_organization_access',
    path: 'docs/operations/sdk-npm-organization-access-runbook.md',
  },
  {
    id: 'slice91_trusted_publishing_provenance',
    path: 'docs/operations/sdk-trusted-publishing-provenance-runbook.md',
  },
  {
    id: 'slice92_release_candidate_template',
    path: 'docs/templates/phase-12-sdk-release-candidate-evidence.md',
  },
];

const operatorPublicationBlockers = [
  'Actual npm publication remains operator-owned and is not performed by this command.',
  'npm organization access approval must be recorded by the release owner.',
  'Trusted publishing/provenance readiness must be approved before a real release.',
  'Manual registry visibility and public install checks remain blocked until publication exists.',
  'Sanitized operator-owned publication evidence must be attached outside this local readiness file.',
];

const sensitiveEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|(?:^|\b)npm_[A-Za-z0-9]{10,}|\/\/registry\.npmjs\.org\/:_authToken\s*=\s*\S+|NPM_TOKEN\s*=\s*\S+|client[_ -]?secret\s*[:=]\s*\S+|(?:auth[_ -]?code|authorization[_ -]?code|oauth[_ -]?code)\s*[:=]\s*\S+|cookies?\s*[:=]\s*\S+|password\s*[:=]\s*\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|private[_ -]?key\s*[:=]\s*\S+|(?:postgres|postgresql|mysql|mongodb):\/\/\S+|rediss?:\/\/\S+|raw[_ -]?prompts?\s*[:=]\s*\S+|raw[_ -]?mcp[_ -]?tool[_ -]?(?:arguments?|args?)\s*[:=]\s*\S+|raw[_ -]?tool[_ -]?(?:arguments?|args?)\s*[:=]\s*\S+|raw[_ -]?provider[_ -]?payloads?\s*[:=]\s*\S+)/iu;

export async function buildPhase12SdkReleaseCandidateReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const generatedAt = options.generatedAt ?? defaultPhase12SdkReleaseCandidateGeneratedAt;
  const runCommand = options.runCommand ?? runLocalCommand;
  const readFileImpl = options.readFile ?? readFile;

  const sourceCommit = await readSourceCommit({ rootDir, runCommand });
  const phase11ReleaseGate = await runPhase11ReleaseGate({ rootDir, runCommand });
  const packages = await readSdkPackageMetadata({ readFile: readFileImpl, rootDir });
  const runbooks = await checkRunbookPresence({ readFile: readFileImpl, rootDir });
  const noSecrets = { status: 'pass', evidence: 'Phase 11 command output and generated report scanned' };

  const markdown = renderReport({
    generatedAt,
    noSecrets,
    operatorPublicationBlockers,
    packages,
    phase11ReleaseGate,
    publishedToNpm,
    runbooks,
    sourceCommit,
    status: releaseCandidateReadyStatus,
  });
  assertNoSensitivePhase12SdkReleaseCandidateEvidence(markdown);

  return {
    generatedAt,
    markdown,
    noSecrets,
    operatorPublicationBlockers,
    packages,
    phase11ReleaseGate,
    publishedToNpm,
    runbooks,
    sourceCommit,
    status: releaseCandidateReadyStatus,
  };
}

export async function runPhase12SdkReleaseCandidateReport(options = {}) {
  const rootDir = options.rootDir ?? rootDirFromModule;
  const outputPath = options.outputPath ?? defaultPhase12SdkReleaseCandidateOutputPath;
  const resolvedOutputPath = assertAllowedRuntimeEvidencePath({ outputPath, rootDir });
  const report = await buildPhase12SdkReleaseCandidateReport({ ...options, rootDir });

  await mkdir(dirname(resolvedOutputPath), { recursive: true });
  await writeFile(resolvedOutputPath, report.markdown, 'utf8');
  console.log(`Phase 12 SDK release candidate: ${report.status}`);
  console.log(`published_to_npm: ${report.publishedToNpm}`);
  console.log(`Wrote ${path.relative(rootDir, resolvedOutputPath)}`);
  return report;
}

export function assertNoSensitivePhase12SdkReleaseCandidateEvidence(value) {
  if (sensitiveEvidencePattern.test(value)) {
    throw new Error('Found sensitive Phase 12 SDK release-candidate evidence.');
  }
}

async function readSourceCommit({ rootDir, runCommand }) {
  const result = await runSafeCommand(runCommand, 'git', ['rev-parse', 'HEAD'], {
    cwd: rootDir,
    timeout: phase12SdkReleaseCandidateGitTimeoutMs,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assertNoSensitivePhase12SdkReleaseCandidateEvidence(output);
  return result.stdout.trim() || 'unknown';
}

async function runPhase11ReleaseGate({ rootDir, runCommand }) {
  let result;
  try {
    result = await runSafeCommand(runCommand, 'pnpm', ['smoke:phase11:sdk-publication-release-gate'], {
      cwd: rootDir,
      timeout: phase12SdkReleaseCandidatePhase11TimeoutMs,
    });
  } catch (error) {
    assertNoSensitivePhase12SdkReleaseCandidateEvidence(
      `${error.stdout ?? ''}\n${error.stderr ?? ''}`,
    );
    throw new Error(`Phase 11 release gate failed: ${error.message}`);
  }

  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assertNoSensitivePhase12SdkReleaseCandidateEvidence(output);
  const status = output.includes(phase11ReadyStatus) ? phase11ReadyStatus : 'blocked';
  if (status !== phase11ReadyStatus) {
    throw new Error(`Phase 11 release gate did not report ${phase11ReadyStatus}.`);
  }
  if (!output.includes(`published_to_npm: ${publishedToNpm}`)) {
    throw new Error(`Phase 11 release gate did not preserve published_to_npm: ${publishedToNpm}.`);
  }

  return {
    command: 'pnpm smoke:phase11:sdk-publication-release-gate',
    publishedToNpm,
    status,
  };
}

async function readSdkPackageMetadata({ readFile: readFileImpl, rootDir }) {
  const packages = [];
  for (const manifestPath of sdkPackageManifests) {
    const manifest = JSON.parse(await readFileImpl(path.join(rootDir, manifestPath), 'utf8'));
    packages.push({
      manifestPath,
      name: manifest.name,
      status: manifest.name?.startsWith('@pine-connect/') && manifest.version ? 'present' : 'blocked',
      version: manifest.version,
    });
  }

  const blocked = packages.filter((pkg) => pkg.status !== 'present');
  if (blocked.length > 0) {
    throw new Error(`SDK package metadata missing name or version: ${blocked.map((pkg) => pkg.manifestPath).join(', ')}`);
  }
  return packages;
}

async function checkRunbookPresence({ readFile: readFileImpl, rootDir }) {
  const runbooks = [];
  for (const check of requiredPresenceChecks) {
    try {
      await readFileImpl(path.join(rootDir, check.path), 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new Error(`Required Slice 92 runbook/template missing: ${check.path}`, {
          cause: error,
        });
      }
      throw error;
    }
    runbooks.push({ id: check.id, path: check.path, status: 'present' });
  }
  return runbooks;
}

async function runSafeCommand(runCommand, command, args, options) {
  assertAllowedCommand(command, args);
  return runCommand(command, args, options);
}

function assertAllowedCommand(command, args) {
  const commandKey = `${command} ${args.join(' ')}`;
  if (
    commandKey !== 'git rev-parse HEAD' &&
    commandKey !== 'pnpm smoke:phase11:sdk-publication-release-gate'
  ) {
    throw new Error(`Unsafe command rejected by Slice 92 release-candidate report: ${commandKey}`);
  }
}

function assertAllowedRuntimeEvidencePath({ outputPath, rootDir }) {
  const expected = path.resolve(rootDir, defaultPhase12SdkReleaseCandidateOutputPath);
  const actual = path.resolve(rootDir, outputPath);
  if (actual !== expected) {
    throw new Error(`Phase 12 release-candidate evidence must be written only to ${defaultPhase12SdkReleaseCandidateOutputPath}.`);
  }
  return actual;
}

function renderReport(input) {
  const lines = [
    '# Phase 12 SDK Release Candidate Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Source commit: ${input.sourceCommit}`,
    '',
    `Status: ${input.status}`,
    `published_to_npm: ${input.publishedToNpm}`,
    'Actual npm publication: not performed',
    `Phase 11 release gate: ${input.phase11ReleaseGate.status}`,
    `Phase 11 command: \`${input.phase11ReleaseGate.command}\``,
    '',
    '## SDK Packages',
    '',
    '| Package | Version | Status | Manifest |',
    '| --- | --- | --- | --- |',
  ];

  for (const pkg of input.packages) {
    lines.push(`| ${pkg.name} | ${pkg.version} | ${pkg.status} | ${pkg.manifestPath} |`);
  }

  lines.push(
    '',
    '## Runbook Presence',
    '',
    '| Check | Status | Path |',
    '| --- | --- | --- |',
  );
  for (const runbook of input.runbooks) {
    lines.push(`| ${runbook.id} | ${runbook.status} | ${runbook.path} |`);
  }

  lines.push(
    '',
    '## No-Secrets Result',
    '',
    `No-secrets result: ${input.noSecrets.status}`,
    `Evidence: ${input.noSecrets.evidence}`,
    '',
    '## Operator-Owned Publication Blockers',
    '',
  );
  for (const blocker of input.operatorPublicationBlockers) lines.push(`- ${blocker}`);

  lines.push(
    '',
    '## Verification Commands',
    '',
    '- `node --test scripts/smoke/phase-12-sdk-release-candidate-report.test.mjs`',
    '- `pnpm smoke:phase12:sdk-release-candidate`',
    "- `git ls-files '*.tgz' '*.tar.gz' 'outputs/**' '.tmp/**'`",
    '- `git diff --check`',
    '',
  );

  return `${lines.join('\n')}\n`;
}

async function runLocalCommand(command, args, options) {
  return execFileAsync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    timeout: options.timeout,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase12SdkReleaseCandidateReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
