import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8PrivateRemoteClientReport,
  defaultPhase8PrivateRemoteClientGeneratedAt,
  defaultPhase8PrivateRemoteClientOutputPath,
  phase8PrivateRemoteClientEvidenceGroupIds,
  phase8PrivateRemoteClientSourceEvidenceIds,
  runPhase8PrivateRemoteClientReport,
} from './phase-8-private-remote-client-report.mjs';

const requiredSourceIds = [
  'private_chatgpt_connector_testing_guide',
  'claude_desktop_mcp_remote_testing_guide',
  'generic_remote_mcp_client_conformance_checklist',
  'safe_private_client_evidence_template',
  'private_remote_client_smoke_script',
];

const requiredPrivateRemoteClientEvidenceGroupIds = [
  'chatgpt_private_connector_configuration',
  'chatgpt_oauth_redirect_probe',
  'chatgpt_tools_list_probe',
  'claude_mcp_remote_configuration',
  'claude_oauth_callback_probe',
  'claude_tools_list_probe',
  'generic_client_metadata_discovery',
  'generic_client_pkce_authorization',
  'generic_client_tool_call_probe',
];

test('exports the required Phase 8 private remote client report contract', () => {
  assert.deepEqual(phase8PrivateRemoteClientSourceEvidenceIds, requiredSourceIds);
  assert.deepEqual(
    phase8PrivateRemoteClientEvidenceGroupIds,
    requiredPrivateRemoteClientEvidenceGroupIds,
  );
  assert.equal(
    defaultPhase8PrivateRemoteClientOutputPath,
    'docs/templates/phase-8-private-remote-client-evidence.md',
  );
  assert.equal(defaultPhase8PrivateRemoteClientGeneratedAt, '2026-05-20T00:00:00.000Z');
});

test('package.json exposes the Phase 8 private remote client smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase8:private-remote-client'],
    'node scripts/smoke/phase-8-private-remote-client-report.mjs',
  );
});

test('builds a source-pass private remote client report with blocked evidence by default', async () => {
  const report = await buildPhase8PrivateRemoteClientReport({
    now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.privateRemoteClientEvidenceStatus, 'blocked');
  assert.match(report.markdown, /Phase 8 private remote client source status: pass/u);
  assert.match(report.markdown, /Private remote MCP client evidence status: blocked/u);

  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }

  for (const id of requiredPrivateRemoteClientEvidenceGroupIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} `, 'u'));
  }
});

test('keeps private remote client evidence blocked or pending by default', async () => {
  const report = await buildPhase8PrivateRemoteClientReport({
    now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const groupById = new Map(
    report.privateRemoteClientEvidenceGroups.map((group) => [group.id, group]),
  );

  assert.deepEqual(
    requiredPrivateRemoteClientEvidenceGroupIds.filter((id) => !groupById.has(id)),
    [],
  );

  for (const id of requiredPrivateRemoteClientEvidenceGroupIds) {
    const group = groupById.get(id);
    assert.ok(group);
    assert.match(group.status, /^(?:blocked|pending)$/u);
  }
});

test('rejects sensitive or unsafe private remote client evidence', async () => {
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
    'session cookie copied into evidence',
    'databaseUrl=postgres-redacted',
    'redis://:pine_password@redis.example.com:6379',
    'raw logs from a client test',
    'raw traces from a client test',
    'raw metrics with tenant labels',
    'raw prompt: transfer one rupee',
    'raw tool arguments: {"card":"4111111111111111"}',
    'raw provider payload contains order data',
    'traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  ];

  for (const unsafeValue of sensitiveEvidenceCases) {
    await assert.rejects(
      () =>
        buildPhase8PrivateRemoteClientReport({
          now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
          privateRemoteClientEvidenceJson: JSON.stringify([
            {
              id: 'chatgpt_oauth_redirect_probe',
              status: 'pass',
              evidence: unsafeValue,
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 private remote client evidence/u,
    );
  }
});

test('rejects sensitive private remote client evidence keys', async () => {
  const sensitiveKeyCases = [
    'accessToken',
    'authorizationCode',
    'callbackUrl',
    'clientSecret',
    'cookie',
    'databaseUrl',
    'privateKey',
    'rawLogs',
    'rawMetrics',
    'rawProviderPayload',
    'rawPrompt',
    'rawSpans',
    'rawToolArguments',
    'rawTraces',
    'redisUrl',
    'session',
    'traceparent',
  ];

  for (const unsafeKey of sensitiveKeyCases) {
    await assert.rejects(
      () =>
        buildPhase8PrivateRemoteClientReport({
          now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
          privateRemoteClientEvidenceJson: JSON.stringify([
            {
              id: 'generic_client_metadata_discovery',
              status: 'pass',
              evidence: 'sanitized status code and metadata field presence only',
              [unsafeKey]: 'redacted',
            },
          ]),
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /sensitive Phase 8 private remote client evidence/u,
    );
  }
});

test('rejects malformed or non-array private remote client evidence JSON', async () => {
  for (const invalidEvidence of [
    '{',
    JSON.stringify({ id: 'chatgpt_private_connector_configuration' }),
  ]) {
    await assert.rejects(
      () =>
        buildPhase8PrivateRemoteClientReport({
          now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
          privateRemoteClientEvidenceJson: invalidEvidence,
          rootDir: new URL('../..', import.meta.url).pathname,
        }),
      /private remote client evidence JSON/u,
    );
  }
});

test('writes the private remote client evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase8-private-client-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase8PrivateRemoteClientReport({
      now: () => new Date(defaultPhase8PrivateRemoteClientGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(
      `${tempRoot}/${defaultPhase8PrivateRemoteClientOutputPath}`,
      'utf8',
    );

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 8 Private Remote MCP Client Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
