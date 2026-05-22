import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, lstat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { phase11SdkPackageTargets } from './phase-11-sdk-pack-dry-run-report.mjs';

const execFileAsync = promisify(execFile);

export const defaultPhase11SdkInstallFromTarballOutputPath =
  '.tmp/phase-11-sdk-install-from-tarball-evidence.md';
export const defaultPhase11SdkInstallFromTarballGeneratedAt = '2026-05-22T00:00:00.000Z';
export const phase11SdkInstallFromTarballTarballDir =
  'outputs/phase-11-sdk-install-from-tarball/tarballs';

const installEvidenceDir = 'outputs/phase-11-sdk-install-from-tarball';
const requiredPackageVersion = '0.1.0';
const sensitiveEvidencePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|authorization:\s*(?:bearer|basic)|client_secret|access_token|refresh_token|api[_-]?key|password|private[_-]?key|raw[_-]?prompt|raw[_-]?tool[_-]?arguments|raw[_-]?provider[_-]?payload|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session)=)/iu;
const sensitiveKeyPattern =
  /(?:accessToken|access_token|authorization|authCode|callbackQuery|callbackUrl|clientSecret|client_secret|cookie|databaseUrl|password|privateKey|rawPrompt|rawToolArguments|rawProviderPayload|redisUrl|refreshToken|refresh_token|secret|session|token)/u;

export async function buildPhase11SdkInstallFromTarballReport(options = {}) {
  const rootDir = options.rootDir ?? path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const generatedAt = options.generatedAt ?? defaultPhase11SdkInstallFromTarballGeneratedAt;
  const runCommand = options.runCommand ?? runLocalCommand;
  const mkdirImpl = options.mkdir ?? mkdir;
  const rmImpl = options.rm ?? rm;
  const writeFileImpl = options.writeFile ?? writeFile;
  const readFileImpl = options.readFile ?? readFile;
  const lstatImpl = options.lstat ?? lstat;
  const makeTempDir = options.makeTempDir ?? ((prefix) => mkdtemp(prefix));
  const sourceCommit = options.sourceCommit ?? (await readSourceCommit(rootDir, runCommand));
  const tarballDir = normalizeRelativePath(
    options.tarballDir ?? phase11SdkInstallFromTarballTarballDir,
  );

  assertTarballDirPolicy(tarballDir);
  const absoluteTarballDir = path.join(rootDir, tarballDir);
  await rmImpl(path.join(rootDir, installEvidenceDir), { recursive: true, force: true });
  await mkdirImpl(absoluteTarballDir, { recursive: true });

  const packages = [];
  for (const target of phase11SdkPackageTargets) {
    const packageRoot = path.join(rootDir, target.packageDir);
    await runCommand('pnpm', ['--filter', target.packageName, 'build'], { cwd: rootDir });
    const packResult = await runCommand(
      'npm',
      ['pack', '--json', '--pack-destination', absoluteTarballDir, packageRoot],
      { cwd: packageRoot },
    );
    const pack = parsePackJson(target, packResult.stdout);
    const tarballPath = normalizeRelativePath(path.join(tarballDir, pack.filename));
    assertTarballPathPolicy(tarballPath);
    packages.push({
      packageName: target.packageName,
      packageDir: target.packageDir,
      version: pack.version,
      tarballPath,
      integrity: pack.integrity ?? 'not reported by npm pack',
      buildCommand: `pnpm --filter ${target.packageName} build`,
      packCommand: `npm pack --json --pack-destination ${tarballDir} ${target.packageDir}`,
    });
  }

  const consumerDir = await makeTempDir(path.join(os.tmpdir(), 'pine-connect-sdk-consumer-'));
  await mkdirImpl(consumerDir, { recursive: true });
  await writeConsumerFiles({
    consumerDir,
    packages,
    rootDir,
    writeFile: writeFileImpl,
  });

  await runCommand(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--package-lock=false',
      ...packages.map((pkg) => path.join(rootDir, pkg.tarballPath)),
    ],
    { cwd: consumerDir },
  );

  const manifest = JSON.parse(await readFileImpl(path.join(consumerDir, 'package.json'), 'utf8'));
  assertConsumerHasNoLocalMonorepoDeps(manifest);
  await assertInstalledPackagesAreNotSymlinks(consumerDir, lstatImpl);
  await runCommand(
    'npx',
    [
      'tsc',
      '--noEmit',
      '--strict',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--lib',
      'ES2022,DOM',
      'typecheck.ts',
    ],
    { cwd: consumerDir },
  );
  await runCommand('node', ['runtime-import-check.mjs'], { cwd: consumerDir });

  const status = 'pass';
  const markdown = renderReport({
    consumerDir: sanitizePathForEvidence(consumerDir),
    generatedAt,
    packages,
    sourceCommit,
    status,
    tarballDir,
  });
  assertNoSensitivePhase11SdkInstallFromTarballEvidence(markdown);
  assertNoSensitivePhase11SdkInstallFromTarballEvidence(JSON.stringify({ packages, status }));

  return {
    consumerDir,
    generatedAt,
    markdown,
    packages,
    status,
    tarballDir,
  };
}

export async function runPhase11SdkInstallFromTarballReport(options = {}) {
  const outputPath = options.outputPath ?? defaultPhase11SdkInstallFromTarballOutputPath;
  const report = await buildPhase11SdkInstallFromTarballReport(options);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, report.markdown, 'utf8');
  console.log(`Phase 11 SDK install-from-tarball: ${report.status}`);
  console.log('Actual npm publication: not performed');
  console.log(`Wrote ${outputPath}`);
  return report;
}

export function assertNoSensitivePhase11SdkInstallFromTarballEvidence(value) {
  if (sensitiveEvidencePattern.test(value) || hasSensitiveEvidenceKey(value)) {
    throw new Error('Found sensitive Phase 11 SDK install-from-tarball evidence.');
  }
}

function writeConsumerFiles({ consumerDir, packages, rootDir, writeFile: writeFileImpl }) {
  const manifest = {
    name: 'pine-connect-sdk-install-from-tarball-consumer',
    private: true,
    type: 'module',
    dependencies: Object.fromEntries(
      packages.map((pkg) => [pkg.packageName, `file:${path.join(rootDir, pkg.tarballPath)}`]),
    ),
    devDependencies: {
      typescript: '^5.9.3',
    },
  };

  return Promise.all([
    writeFileImpl(path.join(consumerDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`),
    writeFileImpl(path.join(consumerDir, 'typecheck.ts'), renderConsumerTypecheck()),
    writeFileImpl(path.join(consumerDir, 'runtime-import-check.mjs'), renderRuntimeCheck()),
  ]);
}

function renderConsumerTypecheck() {
  return `import { McpNexusClient, McpNexusError, serializeMcpNexusError } from '@pine-connect/client';
import {
  createEndpointMetadata,
  createMcpServerMetadata,
  createProviderMetadata,
  createProviderSubmissionArtifact,
  createToolMetadata,
  validateProviderSubmissionArtifact,
} from '@pine-connect/provider';
import {
  SdkSafeError,
  normalizeSdkRequestId,
  redactSdkJsonValue,
  serializeSdkSafeError,
} from '@pine-connect/sdk-safety';

const client = new McpNexusClient({
  baseUrl: 'https://pine-connect.local.test',
  accessToken: 'local-test-token',
  requestId: 'slice-87-typecheck',
  fetch: async () =>
    new Response(JSON.stringify({ categories: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
});
void client.listConnectors();
const serializedClientError = serializeMcpNexusError(
  new McpNexusError({ code: 'forbidden', message: 'Denied.', status: 403, requestId: 'req-123' }),
);

const provider = createProviderMetadata({
  slug: 'slice-87-provider',
  displayName: 'Slice 87 Provider',
  supportEmail: 'support@example.test',
});
const endpoint = createEndpointMetadata({
  environment: 'dev',
  endpointUrl: 'https://mcp.example.test/mcp',
  transport: 'streamable_http',
  authType: 'none',
});
const tool = createToolMetadata({
  name: 'lookup',
  displayName: 'Lookup',
  description: 'Looks up sanitized local data.',
  inputSchema: { type: 'object' },
  riskLevel: 'low',
  defaultPermission: 'ask_user',
  permissionGroup: 'Lookup',
  requiresConfirmation: false,
});
const server = createMcpServerMetadata({
  slug: 'slice-87-server',
  displayName: 'Slice 87 Server',
  authBoundary: 'mcp_server',
  endpoints: [endpoint],
  tools: [tool],
});
const artifact = createProviderSubmissionArtifact({ provider, mcpServers: [server] });
const validation = validateProviderSubmissionArtifact(artifact);

const safeError = serializeSdkSafeError(
  new SdkSafeError({
    code: 'provider_validation_failed',
    message: 'authorization: bearer abcdefghijklmnop',
    requestId: 'req-456',
    details: { accessToken: 'hidden', safe: 'visible' },
  }),
);
const requestId = normalizeSdkRequestId(' req-789 ');
const redacted = redactSdkJsonValue({ client_secret: 'hidden', safe: 'visible' });

if (!validation.ok || serializedClientError.code !== 'forbidden') throw new Error('typecheck failed');
if (safeError.requestId !== 'req-456' || requestId !== 'req-789') throw new Error('safety failed');
if (JSON.stringify(redacted).includes('hidden')) throw new Error('redaction failed');
`;
}

function renderRuntimeCheck() {
  return `import assert from 'node:assert/strict';
import { McpNexusClient, McpNexusError, serializeMcpNexusError } from '@pine-connect/client';
import {
  createEndpointMetadata,
  createMcpServerMetadata,
  createProviderMetadata,
  createProviderSubmissionArtifact,
  createToolMetadata,
  validateProviderSubmissionArtifact,
} from '@pine-connect/provider';
import {
  SdkSafeError,
  normalizeSdkRequestId,
  redactSdkJsonValue,
  serializeSdkSafeError,
} from '@pine-connect/sdk-safety';

const client = new McpNexusClient({
  baseUrl: 'https://pine-connect.local.test',
  accessToken: 'local-test-token',
  requestId: 'slice-87-runtime',
  fetch: async () =>
    new Response(JSON.stringify({ categories: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
});
assert.deepEqual(await client.listConnectors(), { categories: [] });
assert.deepEqual(
  serializeMcpNexusError(new McpNexusError({ code: 'forbidden', message: 'Denied.', status: 403 })),
  { name: 'McpNexusError', code: 'forbidden', message: 'Denied.', status: 403 },
);

const provider = createProviderMetadata({
  slug: 'slice-87-provider',
  displayName: 'Slice 87 Provider',
  supportEmail: 'support@example.test',
});
const endpoint = createEndpointMetadata({
  environment: 'dev',
  endpointUrl: 'https://mcp.example.test/mcp',
  transport: 'streamable_http',
  authType: 'none',
});
const tool = createToolMetadata({
  name: 'lookup',
  displayName: 'Lookup',
  description: 'Looks up sanitized local data.',
  inputSchema: { type: 'object' },
  riskLevel: 'low',
  defaultPermission: 'ask_user',
  permissionGroup: 'Lookup',
  requiresConfirmation: false,
});
const artifact = createProviderSubmissionArtifact({
  provider,
  mcpServers: [
    createMcpServerMetadata({
      slug: 'slice-87-server',
      displayName: 'Slice 87 Server',
      authBoundary: 'mcp_server',
      endpoints: [endpoint],
      tools: [tool],
    }),
  ],
});
assert.equal(validateProviderSubmissionArtifact(artifact).ok, true);
assert.equal(artifact.schemaVersion, 'mcp-nexus.provider-submission.v1');

const serialized = serializeSdkSafeError(
  new SdkSafeError({
    code: 'provider_validation_failed',
    message: 'authorization: bearer abcdefghijklmnop',
    requestId: 'req-456',
    details: { accessToken: 'hidden', safe: 'visible' },
  }),
);
assert.equal(serialized.message, '[REDACTED_BEARER]');
assert.equal(serialized.requestId, 'req-456');
assert.equal(normalizeSdkRequestId(' request-789 '), 'request-789');
assert.deepEqual(redactSdkJsonValue({ client_secret: 'hidden', safe: 'visible' }), {
  client_secret: '[REDACTED]',
  safe: 'visible',
});
`;
}

function parsePackJson(target, stdout) {
  assertNoSensitivePhase11SdkInstallFromTarballEvidence(stdout);
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch (error) {
    throw new Error(`${target.packageName} npm pack did not return JSON: ${error.message}`);
  }
  if (!Array.isArray(parsed) || parsed.length !== 1) {
    throw new Error(`${target.packageName} npm pack returned unexpected JSON.`);
  }
  const [pack] = parsed;
  assertNoSensitiveObjectKeys(pack);
  if (pack.name !== target.packageName || pack.version !== requiredPackageVersion) {
    throw new Error(`${target.packageName} npm pack returned wrong package identity.`);
  }
  if (typeof pack.filename !== 'string' || !pack.filename.endsWith('.tgz')) {
    throw new Error(`${target.packageName} npm pack did not report a tarball filename.`);
  }
  return pack;
}

function assertTarballDirPolicy(tarballDir) {
  if (tarballDir !== phase11SdkInstallFromTarballTarballDir) {
    throw new Error(
      `Tarball output directory must be under ${phase11SdkInstallFromTarballTarballDir}.`,
    );
  }
}

function assertTarballPathPolicy(tarballPath) {
  if (
    !tarballPath.startsWith(`${phase11SdkInstallFromTarballTarballDir}/`) ||
    !tarballPath.endsWith('.tgz')
  ) {
    throw new Error('Tarballs must be written only under ignored Phase 11 outputs.');
  }
}

function assertConsumerHasNoLocalMonorepoDeps(manifest) {
  for (const group of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    const deps = manifest[group] ?? {};
    for (const [name, spec] of Object.entries(deps)) {
      const value = String(spec);
      if (
        value.startsWith('workspace:') ||
        value.startsWith('link:') ||
        /(?:^|[\\/])packages[\\/]sdk-/u.test(value)
      ) {
        throw new Error(
          `Consumer package.json contains local monorepo dependency ${name}: ${value}`,
        );
      }
    }
  }
}

async function assertInstalledPackagesAreNotSymlinks(consumerDir, lstatImpl) {
  for (const target of phase11SdkPackageTargets) {
    const installPath = path.join(
      consumerDir,
      'node_modules',
      '@pine-connect',
      target.packageName.split('/')[1],
    );
    const stats = await lstatImpl(installPath);
    if (stats.isSymbolicLink()) {
      throw new Error(`${target.packageName} installed as a workspace symlink.`);
    }
  }
}

function renderReport(input) {
  const lines = [
    '# Phase 11 SDK Install-From-Tarball Evidence',
    '',
    `Generated: ${input.generatedAt}`,
    `Status: ${input.status}`,
    `Generated-local source commit: ${input.sourceCommit}`,
    `Tarball output directory: ${input.tarballDir}`,
    `Consumer directory: ${input.consumerDir}`,
    '',
    '## Package tarballs',
    '',
  ];

  for (const pkg of input.packages) {
    lines.push(
      `### ${pkg.packageName}`,
      '',
      `- Status: pass`,
      `- Version: ${pkg.version}`,
      `- Package directory: ${pkg.packageDir}`,
      `- Build command: \`${pkg.buildCommand}\``,
      `- Pack command: \`${pkg.packCommand}\``,
      `- Local tarball: ${pkg.tarballPath}`,
      `- Integrity: ${pkg.integrity}`,
      `- Workspace symlink check: pass`,
      '',
    );
  }

  lines.push(
    '## Consumer checks',
    '',
    '- Install command: `npm install --ignore-scripts --no-audit --package-lock=false <local tarballs>`',
    '- Dependency boundary: no workspace, link, or local monorepo package dependencies',
    '- Typecheck command: `npx tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --lib ES2022,DOM typecheck.ts`',
    '- Runtime command: `node runtime-import-check.mjs`',
    '- Client coverage: McpNexusClient, McpNexusError, serializeMcpNexusError',
    '- Provider coverage: metadata builders and minimal provider submission artifact validation',
    '- SDK safety coverage: redaction, safe error serialization, and request ID normalization',
    '',
    '## Publication boundary',
    '',
    '- Actual npm publication: not performed',
    '- npm token handling: not used',
    '- Registry dependency: no published @pine-connect SDK packages required',
    '- Tarball commit policy: no generated tarballs are committed',
    '',
  );

  return `${lines.join('\n')}\n`;
}

function normalizeRelativePath(filePath) {
  return filePath.replace(/\\/gu, '/').replace(/^\/+/u, '');
}

function sanitizePathForEvidence(filePath) {
  return filePath.replace(/\\/gu, '/').replace(os.tmpdir().replace(/\\/gu, '/'), '<tmp>');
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
  runPhase11SdkInstallFromTarballReport().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
