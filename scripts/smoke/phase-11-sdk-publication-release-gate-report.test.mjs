import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase11SdkPublicationReleaseGateReport,
  defaultPhase11SdkPublicationReleaseGateGeneratedAt,
  defaultPhase11SdkPublicationReleaseGateOutputPath,
  phase11SdkPublicationReleaseGateEvidenceIds,
  runPhase11SdkPublicationReleaseGateReport,
} from './phase-11-sdk-publication-release-gate-report.mjs';

const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);

test('exports the Slice 89 release-gate evidence contract', () => {
  assert.equal(
    defaultPhase11SdkPublicationReleaseGateOutputPath,
    '.tmp/phase-11-sdk-publication-release-gate-evidence.md',
  );
  assert.equal(defaultPhase11SdkPublicationReleaseGateGeneratedAt, '2026-05-22T00:00:00.000Z');
  assert.deepEqual(phase11SdkPublicationReleaseGateEvidenceIds, [
    'sdk_pack_dry_run',
    'sdk_install_from_tarball',
    'package_metadata',
    'tarball_commit_policy',
    'docs_boundary',
    'no_secrets',
    'ci_commands',
    'audit_observability',
    'operator_publication_checklist',
  ]);
});

test('package.json exposes the Phase 11 SDK publication release gate script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase11:sdk-publication-release-gate'],
    'node scripts/smoke/phase-11-sdk-publication-release-gate-report.mjs',
  );
});

test('builds publication-ready evidence while keeping npm publication operator-owned', async () => {
  const commands = [];
  const report = await buildPhase11SdkPublicationReleaseGateReport({
    rootDir,
    sourceCommit: 'abc123',
    nodeVersion: 'v24.0.0',
    runCommand: async (command, args, options) => {
      commands.push({ command, args, cwd: path.relative(rootDir, options.cwd) });
      if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-pack-dry-run') {
        return {
          stdout: 'Phase 11 SDK pack dry-run: pass\nActual npm publication: not performed\n',
          stderr: '',
        };
      }
      if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-install-from-tarball') {
        return {
          stdout:
            'Phase 11 SDK install-from-tarball: pass\nActual npm publication: not performed\n',
          stderr: '',
        };
      }
      if (command === 'pnpm' && args[0] === '--version') return { stdout: '10.11.0\n', stderr: '' };
      if (command === 'npm' && args[0] === '--version') return { stdout: '11.4.0\n', stderr: '' };
      if (command === 'git' && args[0] === 'ls-files') return { stdout: '', stderr: '' };
      if (command === 'git' && args[0] === 'check-ignore')
        return { stdout: 'outputs/phase-11-sdk-install-from-tarball/tarballs\n', stderr: '' };
      return { stdout: '', stderr: '' };
    },
  });

  assert.equal(report.status, 'publication_ready');
  assert.equal(report.publishedToNpm, 'blocked_operator_owned');
  assert.match(report.markdown, /publication_ready/u);
  assert.match(report.markdown, /published_to_npm: blocked_operator_owned/u);
  assert.match(report.markdown, /Actual npm publication: not performed/u);
  assert.match(report.markdown, /pnpm smoke:phase11:sdk-publication-release-gate/u);
  assert.match(report.markdown, /Source commit: abc123/u);
  assert.equal(
    commands.filter((entry) => entry.command === 'pnpm' && entry.args[0]?.startsWith('smoke:'))
      .length,
    2,
  );
  assert.equal(
    commands.some((entry) =>
      ['publish', 'login', 'token'].some((blocked) => entry.args.includes(blocked)),
    ),
    false,
  );
});

test('fails when a child smoke fails', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPublicationReleaseGateReport({
        rootDir,
        sourceCommit: 'abc123',
        runCommand: async (command, args) => {
          if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-pack-dry-run') {
            throw Object.assign(new Error('pack failed'), { stdout: 'failed', stderr: 'boom' });
          }
          if (command === 'pnpm' && args[0] === '--version')
            return { stdout: '10.11.0\n', stderr: '' };
          if (command === 'npm' && args[0] === '--version')
            return { stdout: '11.4.0\n', stderr: '' };
          return { stdout: '', stderr: '' };
        },
      }),
    /sdk-pack-dry-run failed/u,
  );
});

test('fails when child evidence omits the npm publication boundary', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPublicationReleaseGateReport({
        rootDir,
        sourceCommit: 'abc123',
        runCommand: async (command, args) => {
          if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-pack-dry-run') {
            return { stdout: 'Phase 11 SDK pack dry-run: pass\n', stderr: '' };
          }
          if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-install-from-tarball') {
            return {
              stdout:
                'Phase 11 SDK install-from-tarball: pass\nActual npm publication: not performed\n',
              stderr: '',
            };
          }
          if (command === 'pnpm' && args[0] === '--version')
            return { stdout: '10.11.0\n', stderr: '' };
          if (command === 'npm' && args[0] === '--version')
            return { stdout: '11.4.0\n', stderr: '' };
          if (command === 'git' && args[0] === 'ls-files') return { stdout: '', stderr: '' };
          if (command === 'git' && args[0] === 'check-ignore')
            return { stdout: 'outputs/phase-11-sdk-install-from-tarball/tarballs\n', stderr: '' };
          return { stdout: '', stderr: '' };
        },
      }),
    /missing Actual npm publication: not performed/u,
  );
});

test('rejects sensitive evidence from child smokes or docs', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPublicationReleaseGateReport({
        rootDir,
        sourceCommit: 'abc123',
        runCommand: async (command, args) => {
          if (command === 'pnpm' && args[0] === 'smoke:phase11:sdk-pack-dry-run') {
            return {
              stdout:
                'Phase 11 SDK pack dry-run: pass\nActual npm publication: not performed\nAuthorization: Bearer abcdefghijklmnopqrstuvwxyz\n',
              stderr: '',
            };
          }
          if (command === 'pnpm' && args[0] === '--version')
            return { stdout: '10.11.0\n', stderr: '' };
          if (command === 'npm' && args[0] === '--version')
            return { stdout: '11.4.0\n', stderr: '' };
          return { stdout: '', stderr: '' };
        },
      }),
    /sensitive Phase 11 SDK publication release-gate evidence/u,
  );
});

test('rejects package manifest metadata regressions', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPublicationReleaseGateReport({
        rootDir,
        sourceCommit: 'abc123',
        packageManifestOverrides: {
          '@pine-connect/client': { private: true, version: '0.0.0' },
        },
        runCommand: async (command, args) => {
          if (command === 'pnpm' && args[0]?.startsWith('smoke:phase11:')) {
            return { stdout: 'pass\nActual npm publication: not performed\n', stderr: '' };
          }
          if (command === 'pnpm' && args[0] === '--version')
            return { stdout: '10.11.0\n', stderr: '' };
          if (command === 'npm' && args[0] === '--version')
            return { stdout: '11.4.0\n', stderr: '' };
          if (command === 'git' && args[0] === 'ls-files') return { stdout: '', stderr: '' };
          if (command === 'git' && args[0] === 'check-ignore')
            return { stdout: 'outputs/phase-11-sdk-install-from-tarball/tarballs\n', stderr: '' };
          return { stdout: '', stderr: '' };
        },
      }),
    /package metadata failed/u,
  );
});

test('rejects tracked tarballs and release outputs', async () => {
  await assert.rejects(
    () =>
      buildPhase11SdkPublicationReleaseGateReport({
        rootDir,
        sourceCommit: 'abc123',
        runCommand: async (command, args) => {
          if (command === 'pnpm' && args[0]?.startsWith('smoke:phase11:')) {
            return { stdout: 'pass\nActual npm publication: not performed\n', stderr: '' };
          }
          if (command === 'pnpm' && args[0] === '--version')
            return { stdout: '10.11.0\n', stderr: '' };
          if (command === 'npm' && args[0] === '--version')
            return { stdout: '11.4.0\n', stderr: '' };
          if (command === 'git' && args[0] === 'ls-files')
            return {
              stdout:
                'outputs/phase-11-sdk-install-from-tarball/tarballs/pine-connect-client-0.1.0.tgz\n',
              stderr: '',
            };
          if (command === 'git' && args[0] === 'check-ignore')
            return { stdout: 'outputs/phase-11-sdk-install-from-tarball/tarballs\n', stderr: '' };
          return { stdout: '', stderr: '' };
        },
      }),
    /Tracked tarball or output artifacts are not allowed/u,
  );
});

test('writes deterministic sanitized evidence output', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'phase-11-sdk-publication-'));
  const outputPath = path.join(tempDir, 'phase-11-sdk-publication-release-gate-evidence.md');

  try {
    await runPhase11SdkPublicationReleaseGateReport({
      rootDir,
      outputPath,
      sourceCommit: 'abc123',
      nodeVersion: 'v24.0.0',
      runCommand: async (command, args) => {
        if (command === 'pnpm' && args[0]?.startsWith('smoke:phase11:')) {
          return { stdout: 'pass\nActual npm publication: not performed\n', stderr: '' };
        }
        if (command === 'pnpm' && args[0] === '--version')
          return { stdout: '10.11.0\n', stderr: '' };
        if (command === 'npm' && args[0] === '--version') return { stdout: '11.4.0\n', stderr: '' };
        if (command === 'git' && args[0] === 'ls-files') return { stdout: '', stderr: '' };
        if (command === 'git' && args[0] === 'check-ignore')
          return { stdout: 'outputs/phase-11-sdk-install-from-tarball/tarballs\n', stderr: '' };
        return { stdout: '', stderr: '' };
      },
    });

    const written = await fs.readFile(outputPath, 'utf8');
    assert.match(written, /# Phase 11 SDK Publication Release Gate Evidence/u);
    assert.match(written, /publication_ready/u);
    assert.doesNotMatch(written, /Bearer|client_secret|accessToken|refresh_token/u);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
