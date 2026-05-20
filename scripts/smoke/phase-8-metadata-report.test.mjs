import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import {
  buildPhase8MetadataReport,
  defaultPhase8MetadataGeneratedAt,
  defaultPhase8MetadataOutputPath,
  phase8MetadataRemoteEvidenceGroupIds,
  phase8MetadataSourceEvidenceIds,
  runPhase8MetadataReport,
} from './phase-8-metadata-report.mjs';

const requiredSourceIds = [
  'oauth_metadata_route_markers',
  'mcp_challenge_route_markers',
  'public_metadata_api_tests',
  'private_remote_mcp_docs',
];

const requiredRemoteEvidenceGroupIds = [
  'public_protected_resource_metadata',
  'public_authorization_server_metadata',
  'remote_mcp_client_registration',
  'remote_mcp_client_authorization',
  'remote_mcp_tools_list_probe',
];

test('exports the required Phase 8 metadata report contract', () => {
  assert.deepEqual(phase8MetadataSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(phase8MetadataRemoteEvidenceGroupIds, requiredRemoteEvidenceGroupIds);
  assert.equal(defaultPhase8MetadataOutputPath, 'docs/templates/phase-8-metadata-evidence.md');
  assert.equal(defaultPhase8MetadataGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 metadata smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:metadata'],
    'node scripts/smoke/phase-8-metadata-report.mjs',
  );
});

test('builds a source-pass metadata report with blocked remote evidence by default', async () => {
  const report = await buildPhase8MetadataReport({
    now: () => new Date(defaultPhase8MetadataGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.remoteEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 metadata source status: pass/u);
  assert.match(report.markdown, /Remote MCP client evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredRemoteEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps required remote evidence groups blocked or pending by default', async () => {
  const report = await buildPhase8MetadataReport({
    now: () => new Date(defaultPhase8MetadataGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const groupById = new Map(report.remoteEvidenceGroups.map((group) => [group.id, group]));

  assert.deepEqual(
    requiredRemoteEvidenceGroupIds.filter((id) => !groupById.has(id)),
    [],
  );

  for (const id of requiredRemoteEvidenceGroupIds) {
    const group = groupById.get(id);
    assert.ok(group);
    assert.match(group.status, /^(?:blocked|pending)$/u);
  }
});

test('rejects sensitive or unsafe remote metadata evidence', async () => {
  const sensitiveEvidenceCases = [
    'https://api.mcp-nexus.example.com/oauth/callback?code=abc123456789&state=abc123456789',
    'https://api.mcp-nexus.example.com/mcp#token=abc123456789',
    'http://api.mcp-nexus.example.com/mcp',
    'http://localhost:4000/mcp',
    'https://127.0.0.1:4000/mcp',
    'https://0.0.0.0:4000/mcp',
    'https://host.docker.internal:4000/mcp',
    'https://10.0.0.5/mcp',
    'https://172.16.0.5/mcp',
    'https://192.168.1.5/mcp',
    'https://100.64.0.5/mcp',
    'https://[fd00::1]/mcp',
    'https://api.example.test/mcp',
    'https://api.example.invalid/mcp',
    'https://api.example.local/mcp',
    'https://user:pass@api.mcp-nexus.example.com/mcp',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'client_secret=super-secret-value',
    'accessToken: super-secret-value',
    'authCode: abcdefghijklmnop',
    'refresh_token=super-secret-value',
    'databaseUrl=postgres-redacted',
    'redis://:pine_password@redis.example.com:6379',
    'raw prompt: transfer one rupee',
    'raw tool arguments: {"card":"4111111111111111"}',
    'raw provider payload contains order data',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8MetadataReport({
          now: () => new Date(defaultPhase8MetadataGeneratedAt),
          remoteEvidenceJson: JSON.stringify([
            {
              id: 'public_protected_resource_metadata',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 metadata evidence/u,
    );
  }
});

test('rejects sensitive remote evidence keys', async () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'callbackUrl',
    'clientSecret',
    'databaseUrl',
    'privateKey',
    'rawPrompt',
    'rawToolArguments',
    'redisUrl',
    'session',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    await assert.rejects(
      () =>
        buildPhase8MetadataReport({
          now: () => new Date(defaultPhase8MetadataGeneratedAt),
          remoteEvidenceJson: JSON.stringify([
            {
              id: 'remote_mcp_client_authorization',
              status: 'pass',
              evidence: 'sanitized status code and metadata field presence only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 metadata evidence/u,
    );
  }
});

test('rejects malformed or non-array remote evidence JSON', async () => {
  for (const invalidEvidence of ['{', JSON.stringify({ id: 'public_protected_resource_metadata' })]) {
    await assert.rejects(
      () =>
        buildPhase8MetadataReport({
          now: () => new Date(defaultPhase8MetadataGeneratedAt),
          remoteEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /remote MCP evidence JSON/u,
    );
  }
});

test('writes the deterministic Phase 8 metadata evidence template', async () => {
  const tempDir = await fs.mkdtemp(new URL('../tmp-phase-8-metadata-', import.meta.url));
  const outputPath = 'phase-8-metadata-evidence.md';

  try {
    const report = await runPhase8MetadataReport({
      now: () => new Date(defaultPhase8MetadataGeneratedAt),
      outputPath,
      rootDir: tempDir,
      sourceRootDir: new URL('../..', import.meta.url).pathname,
    });
    const evidence = await fs.readFile(path.join(tempDir, outputPath), 'utf8');

    assert.equal(report.sourceStatus, 'pass');
    assert.equal(report.remoteEvidenceStatus, 'blocked');
    assert.match(evidence, /Phase 8 metadata source status: pass/u);
    assert.match(evidence, /Remote MCP client evidence status: blocked/u);
    assert.match(evidence, /No remote MCP tokens or credential-like values may be committed/u);
  } finally {
    await fs.rm(tempDir, { force: true, recursive: true });
  }
});
