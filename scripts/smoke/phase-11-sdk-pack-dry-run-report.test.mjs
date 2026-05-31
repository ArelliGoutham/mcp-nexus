import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase11SdkPackDryRunReport,
  defaultPhase11SdkPackDryRunGeneratedAt,
  defaultPhase11SdkPackDryRunOutputPath,
  phase11SdkPackageTargets,
  runPhase11SdkPackDryRunReport,
} from './phase-11-sdk-pack-dry-run-report.mjs';

const expectedPackageNames = [
  '@pine-connect/client',
  '@pine-connect/provider',
  '@pine-connect/sdk-safety',
];

test('exports the Slice 86 package target contract', () => {
  assert.deepEqual(
    phase11SdkPackageTargets.map((target) => target.packageName),
    expectedPackageNames,
  );
  assert.equal(defaultPhase11SdkPackDryRunOutputPath, '.tmp/phase-11-sdk-pack-dry-run-evidence.md');
  assert.equal(defaultPhase11SdkPackDryRunGeneratedAt, '2026-05-22T00:00:00.000Z');
});

test('package.json exposes the Phase 11 SDK pack dry-run smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase11:sdk-pack-dry-run'],
    'node scripts/smoke/phase-11-sdk-pack-dry-run-report.mjs',
  );
});

test('builds a passing SDK pack dry-run report from real package metadata', async () => {
  const commands = [];
  const report = await buildPhase11SdkPackDryRunReport({
    runCommand: async (command, args, options) => {
      commands.push({ command, args, cwd: path.relative(process.cwd(), options.cwd) });
      if (command === 'npm') {
        const packageDir = options.cwd.replace(/\\/gu, '/');
        const packageName = packageDir.endsWith('sdk-client')
          ? '@pine-connect/client'
          : packageDir.endsWith('sdk-provider')
            ? '@pine-connect/provider'
            : '@pine-connect/sdk-safety';
        return {
          stdout: JSON.stringify([
            {
              name: packageName,
              version: '0.1.0',
              filename: `${packageName.replace('@pine-connect/', 'pine-connect-')}-0.1.0.tgz`,
              integrity: 'sha512-sanitized',
              files: [
                { path: 'package.json' },
                { path: 'README.md' },
                { path: 'LICENSE' },
                { path: 'dist/index.js' },
                { path: 'dist/index.d.ts' },
              ],
            },
          ]),
          stderr: '',
        };
      }
      return { stdout: '', stderr: '' };
    },
  });

  assert.equal(report.status, 'pass');
  assert.equal(
    report.packages.every((pkg) => pkg.status === 'pass'),
    true,
  );
  assert.match(report.markdown, /Phase 11 SDK Pack Dry-Run Evidence/u);
  assert.match(report.markdown, /Actual npm publication: not performed/u);
  assert.equal(commands.filter((command) => command.command === 'pnpm').length, 3);
  assert.deepEqual(
    commands.filter((command) => command.command === 'npm').map((command) => command.args),
    [
      ['pack', '--dry-run', '--json'],
      ['pack', '--dry-run', '--json'],
      ['pack', '--dry-run', '--json'],
    ],
  );
  assert.equal(
    commands.some((command) => command.command === 'npm' && command.args[0] === 'publish'),
    false,
  );
});

test('rejects unexpected packed files outside the SDK allowlist', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPackDryRunReport({
        runCommand: async (command) =>
          command === 'npm'
            ? {
                stdout: JSON.stringify([
                  {
                    name: '@pine-connect/client',
                    version: '0.1.0',
                    filename: 'pine-connect-client-0.1.0.tgz',
                    integrity: 'sha512-sanitized',
                    files: [{ path: 'package.json' }, { path: 'src/index.ts' }],
                  },
                ]),
                stderr: '',
              }
            : { stdout: '', stderr: '' },
      }),
    /unexpected packed files/u,
  );
});

test('rejects sensitive dry-run output', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPackDryRunReport({
        runCommand: async (command) =>
          command === 'npm'
            ? {
                stdout: JSON.stringify([
                  {
                    name: '@pine-connect/client',
                    version: '0.1.0',
                    filename: 'pine-connect-client-0.1.0.tgz',
                    integrity: 'sha512-sanitized',
                    files: [{ path: 'dist/index.js' }],
                    accessToken: 'redacted',
                  },
                ]),
                stderr: '',
              }
            : { stdout: '', stderr: '' },
      }),
    /sensitive Phase 11 SDK pack dry-run evidence/u,
  );
});

test('writes deterministic evidence output', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'phase-11-sdk-pack-'));
  const outputPath = path.join(tempDir, 'phase-11-sdk-pack-dry-run-evidence.md');

  try {
    await runPhase11SdkPackDryRunReport({
      outputPath,
      runCommand: async (command, _args, options) =>
        command === 'npm'
          ? {
              stdout: JSON.stringify([
                {
                  name: options.cwd.endsWith('sdk-client')
                    ? '@pine-connect/client'
                    : options.cwd.endsWith('sdk-provider')
                      ? '@pine-connect/provider'
                      : '@pine-connect/sdk-safety',
                  version: '0.1.0',
                  filename: 'pine-connect-sdk-0.1.0.tgz',
                  integrity: 'sha512-sanitized',
                  files: [
                    { path: 'package.json' },
                    { path: 'README.md' },
                    { path: 'LICENSE' },
                    { path: 'dist/index.js' },
                    { path: 'dist/index.d.ts' },
                  ],
                },
              ]),
              stderr: '',
            }
          : { stdout: '', stderr: '' },
    });

    const written = await fs.readFile(outputPath, 'utf8');
    assert.match(written, /Phase 11 SDK Pack Dry-Run Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|accessToken/u);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
