import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);

test('package.json exposes the Phase 12 SDK release-candidate script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase12:sdk-release-candidate'],
    'node scripts/smoke/phase-12-sdk-release-candidate-report.mjs',
  );
});

test('builds the Slice 92 release-candidate evidence contract without publishing', async () => {
  const {
    buildPhase12SdkReleaseCandidateReport,
    defaultPhase12SdkReleaseCandidateOutputPath,
    phase12SdkReleaseCandidateEvidenceIds,
  } = await import('./phase-12-sdk-release-candidate-report.mjs');
  const commands = [];

  const report = await buildPhase12SdkReleaseCandidateReport({
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
    runCommand: async (command, args, options) => {
      commands.push({ args, command, cwd: path.relative(rootDir, options.cwd) });
      if (command === 'git' && args.join(' ') === 'rev-parse HEAD') {
        return { stdout: 'abc123def456\n', stderr: '' };
      }
      if (command === 'pnpm' && args.join(' ') === 'smoke:phase11:sdk-publication-release-gate') {
        return {
          stdout:
            'Phase 11 SDK publication release gate: publication_ready\npublished_to_npm: blocked_operator_owned\nActual npm publication: not performed\n',
          stderr: '',
        };
      }
      throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
    },
  });

  assert.equal(defaultPhase12SdkReleaseCandidateOutputPath, '.tmp/phase-12-sdk-release-candidate-evidence.md');
  assert.deepEqual(phase12SdkReleaseCandidateEvidenceIds, [
    'source_commit',
    'phase11_release_gate',
    'package_metadata',
    'runbook_presence',
    'no_secrets',
    'operator_publication_blockers',
  ]);
  assert.equal(report.status, 'release_candidate_ready');
  assert.equal(report.publishedToNpm, 'blocked_operator_owned');
  assert.equal(report.sourceCommit, 'abc123def456');
  assert.equal(report.phase11ReleaseGate.status, 'publication_ready');
  assert.equal(report.noSecrets.status, 'pass');
  assert.deepEqual(
    report.packages.map((pkg) => [pkg.name, pkg.version]),
    [
      ['@pine-connect/client', '0.1.0'],
      ['@pine-connect/provider', '0.1.0'],
      ['@pine-connect/sdk-safety', '0.1.0'],
    ],
  );
  assert.deepEqual(
    report.runbooks.map((runbook) => [runbook.id, runbook.status]),
    [
      ['slice90_npm_organization_access', 'present'],
      ['slice91_trusted_publishing_provenance', 'present'],
      ['slice92_release_candidate_template', 'present'],
    ],
  );
  assert.ok(report.operatorPublicationBlockers.length >= 4);
  assert.match(report.markdown, /# Phase 12 SDK Release Candidate Evidence/u);
  assert.match(report.markdown, /release_candidate_ready/u);
  assert.match(report.markdown, /published_to_npm: blocked_operator_owned/u);
  assert.match(report.markdown, /Source commit: abc123def456/u);
  assert.match(report.markdown, /Phase 11 release gate: publication_ready/u);
  assert.match(report.markdown, /@pine-connect\/client \| 0\.1\.0/u);
  assert.match(report.markdown, /slice90_npm_organization_access \| present/u);
  assert.match(report.markdown, /No-secrets result: pass/u);

  assert.deepEqual(commands, [
    { command: 'git', args: ['rev-parse', 'HEAD'], cwd: '' },
    { command: 'pnpm', args: ['smoke:phase11:sdk-publication-release-gate'], cwd: '' },
  ]);
});

test('writes deterministic runtime evidence only to the ignored .tmp path', async () => {
  const { runPhase12SdkReleaseCandidateReport } = await import(
    './phase-12-sdk-release-candidate-report.mjs'
  );
  const outputPath = path.join('.tmp', 'phase-12-sdk-release-candidate-evidence.md');
  await fs.rm(outputPath, { force: true });

  await runPhase12SdkReleaseCandidateReport({
    generatedAt: '2026-05-22T00:00:00.000Z',
    outputPath,
    rootDir,
    runCommand: async (command, args) => {
      if (command === 'git' && args.join(' ') === 'rev-parse HEAD') {
        return { stdout: 'abc123def456\n', stderr: '' };
      }
      if (command === 'pnpm' && args.join(' ') === 'smoke:phase11:sdk-publication-release-gate') {
        return {
          stdout:
            'Phase 11 SDK publication release gate: publication_ready\npublished_to_npm: blocked_operator_owned\nActual npm publication: not performed\n',
          stderr: '',
        };
      }
      throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
    },
  });

  const written = await fs.readFile(outputPath, 'utf8');
  assert.match(written, /# Phase 12 SDK Release Candidate Evidence/u);
  assert.match(written, /release_candidate_ready/u);
  assert.doesNotMatch(written, /Bearer\s+\S+|client_secret\s*=|npm_[A-Za-z0-9]{20,}|NPM_TOKEN|password\s*=|PRIVATE KEY/u);
});

test('rejects secret-bearing command output before writing evidence', async () => {
  const { buildPhase12SdkReleaseCandidateReport } = await import(
    './phase-12-sdk-release-candidate-report.mjs'
  );

  await assert.rejects(
    () =>
      buildPhase12SdkReleaseCandidateReport({
        rootDir,
        runCommand: async (command, args) => {
          if (command === 'git' && args.join(' ') === 'rev-parse HEAD') {
            return { stdout: 'abc123def456\n', stderr: '' };
          }
          if (command === 'pnpm' && args.join(' ') === 'smoke:phase11:sdk-publication-release-gate') {
            return {
              stdout:
                'Phase 11 SDK publication release gate: publication_ready\nAuthorization: Bearer abcdefghijklmnopqrstuvwxyz\n',
              stderr: '',
            };
          }
          throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
        },
      }),
    /Found sensitive Phase 12 SDK release-candidate evidence/u,
  );
});
