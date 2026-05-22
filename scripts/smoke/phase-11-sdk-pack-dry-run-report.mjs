import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const defaultPhase11SdkPackDryRunOutputPath =
  'docs/templates/phase-11-sdk-pack-dry-run-evidence.md';
export const defaultPhase11SdkPackDryRunGeneratedAt = '2026-05-22T00:00:00.000Z';

export const phase11SdkPackageTargets = [
  {
    packageName: '@pine-connect/client',
    packageDir: 'packages/sdk-client',
    requiredKeywords: ['pine-connect', 'mcp-nexus', 'sdk', 'typescript', 'client', 'consumer'],
  },
  {
    packageName: '@pine-connect/provider',
    packageDir: 'packages/sdk-provider',
    requiredKeywords: ['pine-connect', 'mcp-nexus', 'sdk', 'typescript', 'provider', 'metadata'],
  },
  {
    packageName: '@pine-connect/sdk-safety',
    packageDir: 'packages/sdk-safety',
    requiredKeywords: ['pine-connect', 'mcp-nexus', 'sdk', 'typescript', 'safety', 'redaction'],
  },
];

const requiredFilesAllowlist = ['dist', 'README.md', 'LICENSE'];
const requiredPackageVersion = '0.1.0';
const requiredRepositoryUrl = 'git+https://github.com/Arelli-Goutham_pinegit/pine-connect.git';
const allowedPackedFilePatterns = [
  /^package\.json$/u,
  /^README\.md$/u,
  /^LICENSE$/u,
  /^dist\/.+/u,
];
const sensitiveEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|api[_-]?key|password|private[_-]?key|raw[_-]?prompt|raw[_-]?tool[_-]?arguments|raw[_-]?provider[_-]?payload|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=)/iu;
const sensitiveKeyPattern =
  /(?:accessToken|access_token|authorization|authCode|callbackQuery|callbackUrl|clientSecret|client_secret|cookie|databaseUrl|password|privateKey|rawPrompt|rawToolArguments|rawProviderPayload|redisUrl|refreshToken|refresh_token|secret|session|token)/u;

export async function buildPhase11SdkPackDryRunReport(options = {}) {
  const rootDir = options.rootDir ?? path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const generatedAt = options.generatedAt ?? defaultPhase11SdkPackDryRunGeneratedAt;
  const runCommand = options.runCommand ?? runLocalCommand;
  const sourceCommit = options.sourceCommit ?? (await readSourceCommit(rootDir, runCommand));
  const packages = [];

  for (const target of phase11SdkPackageTargets) {
    const packageRoot = path.join(rootDir, target.packageDir);
    const packageJsonPath = path.join(packageRoot, 'package.json');
    const manifest = JSON.parse(await readFile(packageJsonPath, 'utf8'));
    const metadataChecks = validateManifest(target, manifest);

    await assertRequiredPackageFiles(packageRoot);
    await runCommand('pnpm', ['--filter', target.packageName, 'build'], { cwd: rootDir });
    const packResult = await runCommand('npm', ['pack', '--dry-run', '--json'], {
      cwd: packageRoot,
    });
    const parsedPack = parsePackJson(target, packResult.stdout);
    const packedFiles = parsedPack.files.map((file) => normalizePackPath(file.path));
    const unexpectedPackedFiles = packedFiles.filter(
      (file) => !allowedPackedFilePatterns.some((pattern) => pattern.test(file)),
    );

    if (unexpectedPackedFiles.length > 0) {
      throw new Error(
        `${target.packageName} has unexpected packed files: ${unexpectedPackedFiles.join(', ')}`,
      );
    }

    packages.push({
      packageName: target.packageName,
      packageDir: target.packageDir,
      version: manifest.version,
      status: metadataChecks.every((check) => check.status === 'pass') ? 'pass' : 'fail',
      metadataChecks,
      buildCommand: `pnpm --filter ${target.packageName} build`,
      packCommand: 'npm pack --dry-run --json',
      sourceCommit,
      tarballPath: parsedPack.filename ?? 'dry-run-only-no-tarball-written',
      integrity: parsedPack.integrity ?? 'not reported by npm pack dry-run',
      files: packedFiles,
    });
  }

  const status = packages.every((pkg) => pkg.status === 'pass') ? 'pass' : 'fail';
  const markdown = renderReport({ generatedAt, packages, sourceCommit, status });
  assertNoSensitivePhase11SdkPackDryRunEvidence(markdown);
  assertNoSensitivePhase11SdkPackDryRunEvidence(JSON.stringify(packages));

  return { generatedAt, markdown, packages, status };
}

export async function runPhase11SdkPackDryRunReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase11SdkPackDryRunOutputPath;
  const report = await buildPhase11SdkPackDryRunReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 11 SDK pack dry-run: ${report.status}`);
  console.log('Actual npm publication: not performed');
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase11SdkPackDryRunEvidence(value) {
  if (sensitiveEvidencePattern.test(value) || hasSensitiveEvidenceKey(value)) {
    throw new Error('Found sensitive Phase 11 SDK pack dry-run evidence.');
  }
}

function validateManifest(target, manifest) {
  const expectedRepository = {
    type: 'git',
    url: requiredRepositoryUrl,
    directory: target.packageDir,
  };
  const checks = [
    {
      id: 'name',
      status: manifest.name === target.packageName ? 'pass' : 'fail',
      evidence: `Expected ${target.packageName}.`,
    },
    {
      id: 'version',
      status: manifest.version === requiredPackageVersion ? 'pass' : 'fail',
      evidence: `Expected ${requiredPackageVersion}.`,
    },
    {
      id: 'private_removed',
      status: Object.hasOwn(manifest, 'private') ? 'fail' : 'pass',
      evidence: '`private` must be absent for local dry-run readiness.',
    },
    {
      id: 'publish_config',
      status: manifest.publishConfig?.access === 'public' ? 'pass' : 'fail',
      evidence: 'Expected publishConfig.access public.',
    },
    {
      id: 'files_allowlist',
      status: arraysEqual(manifest.files, requiredFilesAllowlist) ? 'pass' : 'fail',
      evidence: `Expected files ${requiredFilesAllowlist.join(', ')}.`,
    },
    {
      id: 'license',
      status: manifest.license === 'UNLICENSED' ? 'pass' : 'fail',
      evidence: 'Expected UNLICENSED until an open-source license is explicitly approved.',
    },
    {
      id: 'maintainers',
      status:
        Array.isArray(manifest.maintainers) &&
        manifest.maintainers.some((maintainer) => maintainer?.name === 'Pine Connect maintainers')
          ? 'pass'
          : 'fail',
      evidence: 'Expected Pine Connect maintainers ownership metadata.',
    },
    {
      id: 'repository',
      status: JSON.stringify(manifest.repository) === JSON.stringify(expectedRepository) ? 'pass' : 'fail',
      evidence: `Expected repository directory ${target.packageDir}.`,
    },
    {
      id: 'homepage',
      status:
        manifest.homepage ===
        `https://github.com/Arelli-Goutham_pinegit/pine-connect/tree/main/${target.packageDir}#readme`
          ? 'pass'
          : 'fail',
      evidence: 'Expected package README homepage.',
    },
    {
      id: 'bugs',
      status:
        manifest.bugs?.url ===
        'https://github.com/Arelli-Goutham_pinegit/pine-connect/issues'
          ? 'pass'
          : 'fail',
      evidence: 'Expected GitHub issues URL.',
    },
    {
      id: 'description',
      status: typeof manifest.description === 'string' && manifest.description.length >= 20 ? 'pass' : 'fail',
      evidence: 'Expected non-empty public package description.',
    },
    {
      id: 'side_effects',
      status: manifest.sideEffects === false ? 'pass' : 'fail',
      evidence: 'Expected sideEffects false.',
    },
    {
      id: 'keywords',
      status: target.requiredKeywords.every((keyword) => manifest.keywords?.includes(keyword))
        ? 'pass'
        : 'fail',
      evidence: `Expected keywords ${target.requiredKeywords.join(', ')}.`,
    },
  ];

  const failedChecks = checks.filter((check) => check.status === 'fail');
  if (failedChecks.length > 0) {
    throw new Error(
      `${target.packageName} metadata failed: ${failedChecks.map((check) => check.id).join(', ')}`,
    );
  }

  return checks;
}

async function assertRequiredPackageFiles(packageRoot) {
  await Promise.all([
    readFile(path.join(packageRoot, 'README.md'), 'utf8'),
    readFile(path.join(packageRoot, 'LICENSE'), 'utf8'),
  ]);
}

function parsePackJson(target, stdout) {
  assertNoSensitivePhase11SdkPackDryRunEvidence(stdout);
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch (error) {
    throw new Error(`${target.packageName} npm pack --dry-run did not return JSON: ${error.message}`);
  }
  if (!Array.isArray(parsed) || parsed.length !== 1) {
    throw new Error(`${target.packageName} npm pack --dry-run returned unexpected JSON.`);
  }
  const [pack] = parsed;
  if (pack.name !== target.packageName || pack.version !== requiredPackageVersion) {
    throw new Error(`${target.packageName} npm pack --dry-run returned wrong package identity.`);
  }
  if (!Array.isArray(pack.files)) {
    throw new Error(`${target.packageName} npm pack --dry-run did not report files.`);
  }
  assertNoSensitiveObjectKeys(pack);
  return pack;
}

function renderReport(input) {
  const lines = [
    '# Phase 11 SDK Pack Dry-Run Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Status: ${input.status}`,
    '',
    '## Package dry-runs',
    '',
  ];

  for (const pkg of input.packages) {
    lines.push(
      `### ${pkg.packageName}`,
      '',
      `- Status: ${pkg.status}`,
      `- Version: ${pkg.version}`,
      `- Package directory: ${pkg.packageDir}`,
      `- Build command: \`${pkg.buildCommand}\``,
      `- Pack command: \`${pkg.packCommand}\``,
      `- Generated-local source commit: ${pkg.sourceCommit}`,
      '- Provenance note: source commit is captured at report runtime; later commits can supersede committed evidence.',
      `- Dry-run tarball path: ${pkg.tarballPath}`,
      `- Integrity: ${pkg.integrity}`,
      '- Files:',
    );
    for (const file of pkg.files) {
      lines.push(`  - ${file}`);
    }
    lines.push('');
  }

  lines.push(
    '## Publication boundary',
    '',
    '- Actual npm publication: not performed',
    '- npm token handling: not used',
    '- Tarball commit policy: no generated tarballs are committed',
    '',
  );

  return `${lines.join('\n')}\n`;
}

function normalizePackPath(filePath) {
  return filePath.replace(/^package\//u, '').replace(/\\/gu, '/');
}

function arraysEqual(left, right) {
  return (
    Array.isArray(left) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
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
    for (const item of value) {
      assertNoSensitiveObjectKeys(item);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, childValue] of Object.entries(value)) {
      if (sensitiveKeyPattern.test(key)) {
        throw new Error('sensitive_key');
      }
      assertNoSensitiveObjectKeys(childValue);
    }
  }
}

async function runLocalCommand(command, args, options) {
  return execFileAsync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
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
  runPhase11SdkPackDryRunReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
