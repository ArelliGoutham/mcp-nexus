import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase11SdkInstallFromTarballReport,
  defaultPhase11SdkInstallFromTarballGeneratedAt,
  defaultPhase11SdkInstallFromTarballOutputPath,
  phase11SdkInstallFromTarballTarballDir,
  runPhase11SdkInstallFromTarballReport,
} from './phase-11-sdk-install-from-tarball-report.mjs';

const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);
const expectedPackages = [
  '@pine-connect/client',
  '@pine-connect/provider',
  '@pine-connect/sdk-safety',
];

test('exports the Slice 87 install-from-tarball evidence contract', () => {
  assert.equal(
    defaultPhase11SdkInstallFromTarballOutputPath,
    '.tmp/phase-11-sdk-install-from-tarball-evidence.md',
  );
  assert.equal(defaultPhase11SdkInstallFromTarballGeneratedAt, '2026-05-22T00:00:00.000Z');
  assert.equal(
    phase11SdkInstallFromTarballTarballDir,
    'outputs/phase-11-sdk-install-from-tarball/tarballs',
  );
});

test('package.json exposes the Phase 11 install-from-tarball smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase11:sdk-install-from-tarball'],
    'node scripts/smoke/phase-11-sdk-install-from-tarball-report.mjs',
  );
});

test('runs build, pack, install, typecheck, and runtime checks in consumer order without publishing', async () => {
  const commands = [];
  const report = await buildPhase11SdkInstallFromTarballReport({
    rootDir,
    sourceCommit: 'abc123',
    makeTempDir: async () => path.join(rootDir, '.tmp', 'mock-consumer'),
    runCommand: async (command, args, options) => {
      commands.push({
        command,
        args,
        cwd: path.relative(rootDir, options.cwd),
      });
      if (command === 'npm' && args[0] === 'pack') {
        return {
          stdout: JSON.stringify([
            {
              name: expectedPackages[
                commands.filter((entry) => entry.command === 'npm' && entry.args[0] === 'pack')
                  .length - 1
              ],
              version: '0.1.0',
              filename: args.at(-1).endsWith('sdk-client')
                ? 'pine-connect-client-0.1.0.tgz'
                : args.at(-1).endsWith('sdk-provider')
                  ? 'pine-connect-provider-0.1.0.tgz'
                  : 'pine-connect-sdk-safety-0.1.0.tgz',
              integrity: 'sha512-sanitized',
            },
          ]),
          stderr: '',
        };
      }
      return { stdout: '', stderr: '' };
    },
    writeFile: async () => {},
    mkdir: async () => {},
    rm: async () => {},
    readFile: async (filePath) => {
      if (filePath.endsWith('package.json')) {
        return JSON.stringify({
          dependencies: Object.fromEntries(
            expectedPackages.map((pkg) => [pkg, 'file:tarball.tgz']),
          ),
          devDependencies: { typescript: '^5.9.3' },
        });
      }
      return '';
    },
    lstat: async () => ({ isSymbolicLink: () => false }),
  });

  assert.equal(report.status, 'pass');
  assert.deepEqual(
    report.packages.map((pkg) => pkg.packageName),
    expectedPackages,
  );
  assert.equal(
    commands.some((entry) => entry.command === 'npm' && entry.args.includes('publish')),
    false,
  );
  assert.deepEqual(
    commands.map((entry) => entry.command),
    ['pnpm', 'npm', 'pnpm', 'npm', 'pnpm', 'npm', 'npm', 'npx', 'node'],
  );
  assert.deepEqual(
    commands.filter((entry) => entry.command === 'pnpm').map((entry) => entry.args),
    [
      ['--filter', '@pine-connect/client', 'build'],
      ['--filter', '@pine-connect/provider', 'build'],
      ['--filter', '@pine-connect/sdk-safety', 'build'],
    ],
  );
  assert.equal(
    commands
      .filter((entry) => entry.command === 'npm' && entry.args[0] === 'pack')
      .every((entry) => entry.args[1] === '--json' && entry.args[2] === '--pack-destination'),
    true,
  );
  assert.deepEqual(
    commands
      .find((entry) => entry.command === 'npm' && entry.args[0] === 'install')
      .args.slice(0, 4),
    ['install', '--ignore-scripts', '--no-audit', '--package-lock=false'],
  );
  assert.deepEqual(commands.find((entry) => entry.command === 'npx').args, [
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
  ]);
  assert.deepEqual(commands.find((entry) => entry.command === 'node').args, [
    'runtime-import-check.mjs',
  ]);
  assert.equal(
    commands.find((entry) => entry.command === 'npm' && entry.args[0] === 'install').cwd,
    path.join('.tmp', 'mock-consumer'),
  );
  assert.match(report.markdown, /Actual npm publication: not performed/u);
});

test('requires tarballs to be packed only under ignored outputs', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkInstallFromTarballReport({
        rootDir,
        sourceCommit: 'abc123',
        tarballDir: '.tmp/tarballs',
        runCommand: async () => ({ stdout: '', stderr: '' }),
      }),
    /Tarball output directory must be under outputs\/phase-11-sdk-install-from-tarball\/tarballs/u,
  );
});

test('rejects workspace, link, and local monorepo consumer dependencies', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkInstallFromTarballReport({
        rootDir,
        sourceCommit: 'abc123',
        makeTempDir: async () => path.join(rootDir, '.tmp', 'mock-consumer'),
        runCommand: async (command, args, options) =>
          command === 'npm' && args[0] === 'pack'
            ? mockPackResult(options.cwd)
            : { stdout: '', stderr: '' },
        writeFile: async () => {},
        mkdir: async () => {},
        rm: async () => {},
        readFile: async (filePath) => {
          if (filePath.endsWith('package.json')) {
            return JSON.stringify({
              dependencies: {
                '@pine-connect/client': 'file:../../../packages/sdk-client',
                '@pine-connect/provider': 'workspace:*',
                '@pine-connect/sdk-safety': 'link:../../packages/sdk-safety',
              },
              devDependencies: { typescript: '^5.9.3' },
            });
          }
          return '';
        },
        lstat: async () => ({ isSymbolicLink: () => false }),
      }),
    /local monorepo dependency/u,
  );
});

test('rejects workspace symlink installs after npm install', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkInstallFromTarballReport({
        rootDir,
        sourceCommit: 'abc123',
        makeTempDir: async () => path.join(rootDir, '.tmp', 'mock-consumer'),
        runCommand: async (command, args, options) =>
          command === 'npm' && args[0] === 'pack'
            ? mockPackResult(options.cwd)
            : { stdout: '', stderr: '' },
        writeFile: async () => {},
        mkdir: async () => {},
        rm: async () => {},
        readFile: async (filePath) =>
          filePath.endsWith('package.json')
            ? JSON.stringify({
                dependencies: Object.fromEntries(
                  expectedPackages.map((pkg) => [pkg, 'file:tarball.tgz']),
                ),
                devDependencies: { typescript: '^5.9.3' },
              })
            : '',
        lstat: async (filePath) => ({
          isSymbolicLink: () => filePath.includes('@pine-connect/client'),
        }),
      }),
    /workspace symlink/u,
  );
});

test('rejects sensitive install-from-tarball evidence output', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkInstallFromTarballReport({
        rootDir,
        sourceCommit: 'abc123',
        runCommand: async (command, args) =>
          command === 'npm' && args[0] === 'pack'
            ? {
                stdout: JSON.stringify([
                  {
                    name: '@pine-connect/client',
                    version: '0.1.0',
                    filename: 'pine-connect-client-0.1.0.tgz',
                    integrity: 'sha512-sanitized',
                    accessToken: 'redacted',
                  },
                ]),
                stderr: '',
              }
            : { stdout: '', stderr: '' },
      }),
    /sensitive Phase 11 SDK install-from-tarball evidence/u,
  );
});

test('writes deterministic sanitized evidence output', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'phase-11-sdk-install-'));
  const outputPath = path.join(tempDir, 'phase-11-sdk-install-from-tarball-evidence.md');

  try {
    await runPhase11SdkInstallFromTarballReport({
      rootDir,
      outputPath,
      sourceCommit: 'abc123',
      makeTempDir: async () => path.join(tempDir, 'mock-consumer'),
      runCommand: async (command, args, options) => {
        if (command === 'npm' && args[0] === 'pack') {
          const packageName = options.cwd.endsWith('sdk-client')
            ? '@pine-connect/client'
            : options.cwd.endsWith('sdk-provider')
              ? '@pine-connect/provider'
              : '@pine-connect/sdk-safety';
          return {
            stdout: JSON.stringify([
              {
                name: packageName,
                version: '0.1.0',
                filename: `${packageName.replace('@pine-connect/', 'pine-connect-')}-0.1.0.tgz`,
                integrity: 'sha512-sanitized',
              },
            ]),
            stderr: '',
          };
        }
        return { stdout: '', stderr: '' };
      },
      readFile: async (filePath) =>
        filePath.endsWith('package.json')
          ? JSON.stringify({
              dependencies: Object.fromEntries(
                expectedPackages.map((pkg) => [pkg, 'file:tarball.tgz']),
              ),
              devDependencies: { typescript: '^5.9.3' },
            })
          : '',
      lstat: async () => ({ isSymbolicLink: () => false }),
    });

    const written = await fs.readFile(outputPath, 'utf8');
    assert.match(written, /Phase 11 SDK Install-From-Tarball Evidence/u);
    assert.match(written, /Generated: 2026-05-22T00:00:00.000Z/u);
    assert.match(written, /Actual npm publication: not performed/u);
    assert.doesNotMatch(written, /Bearer|client_secret|accessToken/u);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

function mockPackResult(cwd) {
  const packageName = cwd.endsWith('sdk-client')
    ? '@pine-connect/client'
    : cwd.endsWith('sdk-provider')
      ? '@pine-connect/provider'
      : '@pine-connect/sdk-safety';
  return {
    stdout: JSON.stringify([
      {
        name: packageName,
        version: '0.1.0',
        filename: `${packageName.replace('@pine-connect/', 'pine-connect-')}-0.1.0.tgz`,
        integrity: 'sha512-sanitized',
      },
    ]),
    stderr: '',
  };
}
