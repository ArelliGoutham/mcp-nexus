import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const rootDir = path.resolve(new URL('../..', import.meta.url).pathname);
const expectedPackages = [
  '@pine-connect/client',
  '@pine-connect/provider',
  '@pine-connect/sdk-safety',
];

test('package.json exposes the Phase 12 SDK post-publish activation script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase12:sdk-post-publish-activation'],
    'node scripts/smoke/phase-12-sdk-post-publish-activation-report.mjs',
  );
});

test('builds blocked-by-default activation report without public registry availability claims', async () => {
  const {
    buildPhase12SdkPostPublishActivationReport,
    defaultPhase12SdkPostPublishActivationOutputPath,
    phase12SdkPostPublishActivationEvidenceEnvVar,
    phase12SdkPostPublishActivationEvidenceIds,
  } = await import('./phase-12-sdk-post-publish-activation-report.mjs');

  const report = await buildPhase12SdkPostPublishActivationReport({
    env: {},
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
  });

  assert.equal(
    defaultPhase12SdkPostPublishActivationOutputPath,
    '.tmp/phase-12-sdk-post-publish-activation-evidence.md',
  );
  assert.equal(
    phase12SdkPostPublishActivationEvidenceEnvVar,
    'PINE_CONNECT_SDK_POST_PUBLISH_EVIDENCE',
  );
  assert.deepEqual(phase12SdkPostPublishActivationEvidenceIds, [
    'operator_evidence_source',
    'package_publication_evidence',
    'source_commit_match',
    'provenance_status',
    'public_install_status',
    'docs_activation_boundary',
    'no_secrets',
  ]);
  assert.equal(report.status, 'blocked_operator_evidence_required');
  assert.equal(report.publishedToNpm, 'blocked_operator_owned');
  assert.equal(report.operatorEvidence.status, 'missing');
  assert.deepEqual(
    report.packages.map((pkg) => [pkg.name, pkg.status]),
    [
      ['@pine-connect/client', 'blocked_operator_evidence_required'],
      ['@pine-connect/provider', 'blocked_operator_evidence_required'],
      ['@pine-connect/sdk-safety', 'blocked_operator_evidence_required'],
    ],
  );
  assert.match(report.markdown, /Status: blocked_operator_evidence_required/u);
  assert.match(report.markdown, /published_to_npm: blocked_operator_owned/u);
  assert.match(report.markdown, /Public registry availability: not claimed/u);
  assert.doesNotMatch(
    report.markdown,
    /packages are available from the public npm registry|published_to_npm:\s*pass|post_publish_docs_ready/u,
  );
});

test('accepts sanitized operator evidence only when all three packages pass', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');
  const evidence = makePassingEvidence();
  const evidencePath = await writeEvidence(evidence);

  const report = await buildPhase12SdkPostPublishActivationReport({
    evidencePath,
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
  });

  assert.equal(report.status, 'post_publish_docs_ready');
  assert.equal(report.publishedToNpm, 'operator_evidence_pass');
  assert.equal(report.operatorEvidence.status, 'present');
  assert.deepEqual(
    report.packages.map((pkg) => [pkg.name, pkg.version, pkg.status]),
    [
      ['@pine-connect/client', '0.1.0', 'pass'],
      ['@pine-connect/provider', '0.1.0', 'pass'],
      ['@pine-connect/sdk-safety', '0.1.0', 'pass'],
    ],
  );
  assert.match(report.markdown, /Status: post_publish_docs_ready/u);
  assert.match(report.markdown, /published_to_npm: operator_evidence_pass/u);
  assert.match(report.markdown, /Public registry availability: operator evidence validated/u);
  assert.match(report.markdown, /Source commit: abc123def456/u);
  assert.match(report.markdown, /provenance: pass/u);
  assert.match(report.markdown, /public_install: pass/u);
});

test('keeps activation blocked unless all package evidence rows pass', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');
  const evidence = makePassingEvidence();
  evidence.packages[2].public_install.status = 'blocked';
  const evidencePath = await writeEvidence(evidence);

  const report = await buildPhase12SdkPostPublishActivationReport({
    evidencePath,
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
  });

  assert.equal(report.status, 'blocked_operator_evidence_required');
  assert.equal(report.publishedToNpm, 'blocked_operator_owned');
  assert.deepEqual(
    report.packages.map((pkg) => [pkg.name, pkg.status]),
    [
      ['@pine-connect/client', 'pass'],
      ['@pine-connect/provider', 'pass'],
      ['@pine-connect/sdk-safety', 'blocked_operator_evidence_required'],
    ],
  );
  assert.doesNotMatch(report.markdown, /post_publish_docs_ready/u);
});

test('keeps activation blocked when package source commits do not match', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');
  const evidence = makePassingEvidence();
  evidence.packages[1].source_commit = 'def456abc123';
  const evidencePath = await writeEvidence(evidence);

  const report = await buildPhase12SdkPostPublishActivationReport({
    evidencePath,
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
  });

  assert.equal(report.status, 'blocked_operator_evidence_required');
  assert.equal(report.publishedToNpm, 'blocked_operator_owned');
  assert.deepEqual(
    report.packages.map((pkg) => [pkg.name, pkg.status, pkg.reason]),
    [
      ['@pine-connect/client', 'blocked_operator_evidence_required', 'source_commit_mismatch'],
      ['@pine-connect/provider', 'blocked_operator_evidence_required', 'source_commit_mismatch'],
      ['@pine-connect/sdk-safety', 'blocked_operator_evidence_required', 'source_commit_mismatch'],
    ],
  );
  assert.doesNotMatch(report.markdown, /post_publish_docs_ready/u);
});

test('reads sanitized evidence from the explicit environment variable', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');
  const evidencePath = await writeEvidence(makePassingEvidence());

  const report = await buildPhase12SdkPostPublishActivationReport({
    env: { PINE_CONNECT_SDK_POST_PUBLISH_EVIDENCE: evidencePath },
    generatedAt: '2026-05-22T00:00:00.000Z',
    rootDir,
  });

  assert.equal(report.status, 'post_publish_docs_ready');
  assert.equal(report.operatorEvidence.source, evidencePath);
});

test('rejects secrets and auth material in operator evidence', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');

  for (const unsafeValue of [
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'Cookie: npm_session=secret-session',
    'token=plain-secret-token',
    'otp=123456',
    '//registry.npmjs.org/:_authToken=npm_secret_token_value',
    'NPM_TOKEN=npm_secret_token_value',
    'client_secret=not-for-evidence',
    '-----BEGIN PRIVATE KEY-----',
    'postgres://user:pass@localhost/db',
    'redis://localhost:6379/0',
    'raw_provider_payload={"token":"unsafe"}',
    'raw prompt: publish these packages',
    'raw_mcp_tool_arguments={"token":"unsafe"}',
  ]) {
    const evidence = makePassingEvidence();
    evidence.packages[0].notes = unsafeValue;
    const evidencePath = await writeEvidence(evidence);

    await assert.rejects(
      () => buildPhase12SdkPostPublishActivationReport({ evidencePath, rootDir }),
      /Found sensitive Phase 12 SDK post-publish activation evidence/u,
      unsafeValue,
    );
  }
});

test('rejects secret-bearing operator evidence keys', async () => {
  const { buildPhase12SdkPostPublishActivationReport } =
    await import('./phase-12-sdk-post-publish-activation-report.mjs');

  for (const unsafeKey of [
    'DATABASE_URL',
    'REDIS_URL',
    'NPM_TOKEN',
    'AUTHORIZATION',
    'COOKIE',
    'RAW_MCP_TOOL_ARGS',
    'tokens',
    'token',
    'cookie',
    'otp',
    'authorization',
    'privateKey',
    'databaseUrl',
    'redisUrl',
    'providerPayload',
    'rawPrompt',
    'rawMcpToolArguments',
  ]) {
    const evidence = makePassingEvidence();
    evidence.packages[0][unsafeKey] = 'redacted';
    const evidencePath = await writeEvidence(evidence);

    await assert.rejects(
      () => buildPhase12SdkPostPublishActivationReport({ evidencePath, rootDir }),
      /Found sensitive Phase 12 SDK post-publish activation evidence/u,
      unsafeKey,
    );
  }
});

function makePassingEvidence() {
  return {
    source_commit: 'abc123def456',
    packages: expectedPackages.map((packageName) => ({
      name: packageName,
      version: '0.1.0',
      source_commit: 'abc123def456',
      provenance: {
        status: 'pass',
        evidence: 'trusted publishing provenance visible for the package version',
      },
      public_install: {
        status: 'pass',
        evidence: 'clean temporary project installed this package version from the public registry',
      },
    })),
  };
}

async function writeEvidence(value) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'phase-12-post-publish-activation-'));
  const evidencePath = path.join(tempDir, 'evidence.json');
  await fs.mkdir(path.dirname(evidencePath), { recursive: true });
  await fs.writeFile(evidencePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return evidencePath;
}
