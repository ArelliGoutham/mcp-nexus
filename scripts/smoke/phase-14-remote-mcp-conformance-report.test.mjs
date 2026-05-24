import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase14RemoteMcpConformanceEvidence,
  buildPhase14RemoteMcpConformanceReport,
  defaultPhase14RemoteMcpConformanceOutputPath,
  phase14RemoteMcpConformanceManualEvidenceGroupIds,
  phase14RemoteMcpConformanceMetadataFieldIds,
  phase14RemoteMcpConformanceProfileIds,
  runPhase14RemoteMcpConformanceReport,
} from './phase-14-remote-mcp-conformance-report.mjs';

test('phase 14 remote MCP conformance profile and metadata IDs are stable', () => {
  assert.deepEqual(phase14RemoteMcpConformanceProfileIds, ['generic_remote_mcp']);

  assert.deepEqual(phase14RemoteMcpConformanceMetadataFieldIds, [
    'protected_resource_metadata',
    'authorization_server_metadata',
    'mcp_bearer_challenge',
    'pkce_authorization',
    'dynamic_client_registration',
    'mcp_initialize',
    'tools_list_discovery',
    'safe_tools_call',
    'permission_denied',
    'provider_reconnect_required',
    'rate_limited',
    'kill_switch_blocked',
    'high_risk_confirmation_required',
    'data_handling',
    'audit_observability',
    'security_review',
  ]);

  assert.deepEqual(phase14RemoteMcpConformanceManualEvidenceGroupIds, [
    'protected_resource_metadata',
    'authorization_server_metadata',
    'mcp_bearer_challenge',
    'pkce_authorization',
    'dynamic_client_registration',
    'mcp_initialize',
    'tools_list_discovery',
    'safe_tools_call',
    'permission_denied',
    'provider_reconnect_required',
    'rate_limited',
    'kill_switch_blocked',
    'high_risk_confirmation_required',
  ]);
});

test('phase 14 remote MCP conformance report passes source checks and blocks manual validation by default', async () => {
  const report = await buildPhase14RemoteMcpConformanceReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(
    report.manualEvidenceGroups.length,
    phase14RemoteMcpConformanceManualEvidenceGroupIds.length,
  );
  assert.equal(report.manualEvidenceGroups.every((group) => group.status === 'blocked'), true);
  assert.match(report.markdown, /Phase 14 Remote MCP Conformance Evidence/u);
  assert.match(report.markdown, /generic_remote_mcp/u);
  assert.match(report.markdown, /manual validation remains operator-owned/u);
  assert.match(report.markdown, /No live remote MCP validation is claimed/u);
});

test('phase 14 remote MCP conformance rejects sensitive generated evidence', async () => {
  assert.throws(
    () =>
      assertNoSensitivePhase14RemoteMcpConformanceEvidence([
        {
          id: 'mcp_bearer_challenge',
          status: 'pass',
          evidence: 'Authorization: Bearer not-a-real-token-but-secret-shaped',
        },
      ]),
    /Found sensitive Phase 14 remote MCP conformance evidence/u,
  );

  for (const evidence of [
    'Cookie: abcdefghijklmnop',
    'provider credentials: abcdefghijklmnop',
    'raw MCP tool arguments: { product: 1 }',
    'raw provider payload: { provider: true }',
    'raw prompt: list my orders',
    '{"access_token":"abcdefghijklmnop"}',
    '{"client_secret":"abcdefghijklmnop"}',
    '{"api_key":"abcdefghijklmnop"}',
    '{"code":"abcdefghijklmnop"}',
    '{"cookie":"abcdefghijklmnop"}',
    '{"state":"abcdefghijklmnop"}',
    '{"password":"abcdefghijklmnop"}',
    '{"redis_url":"redis://localhost:6379"}',
    '{"database_url":"postgresql://user:pass@example.test/db"}',
    '{"set_cookie":"abcdefghijklmnop"}',
    'OAuth callback returned state=opaque123',
    'OAuth callback returned authorization code abc123',
    'OAuth callback URL: https://mcp.example.test/callback?code=secret-code&state=secret-state',
    `Standalone API key ${'sk'}-${'proj'}-abcdefghijklmnop`,
    `Standalone generic API key ${'sk'}-abcdefghijklmnop1234567890`,
    `Standalone JWT ${['eyJabcdefghijk', 'headerpayloadxx', 'signaturevaluexx'].join('.')}`,
    'api key: abcdefghijklmnop',
    'Bearer: abcdefghijklmnop',
    'bearer=abcdefghijklmnop',
    'callback_query_params: code=abc',
    'client_secret=abcdefghijklmnop',
    'DATABASE_URL=postgres://user:pass@example.test/db',
    'DATABASE_URL=postgresql://user:pass@example.test/db',
    'DATABASE_URL=mysql://user:pass@example.test/db',
    'DATABASE_URL=mariadb://user:pass@example.test/db',
    'DATABASE_URL=mongodb://user:pass@example.test/db',
    'DATABASE_URL=mongodb+srv://user:pass@example.test/db',
    'DATABASE_URL=mssql://user:pass@example.test/db',
    'DATABASE_URL=sqlserver://user:pass@example.test/db',
    'DATABASE_URL=sqlite://local.db',
    'DATABASE_URL=cockroachdb://user:pass@example.test/db',
    'JWT: abcdefghijklmnop',
    'jwt=abcdefghijklmnop',
    'private key: abcdefghijklmnop',
    'PRIVATE_KEY=abcdefghijklmnop',
    'raw_mcp_tool_arguments: {...}',
    'raw_provider_payload: {...}',
    'raw_prompt: user text',
    'REDIS_URL=redis://localhost:6379',
    'REDIS_URL=rediss://localhost:6380',
    '-----BEGIN PRIVATE KEY-----',
  ]) {
    assert.throws(
      () =>
        assertNoSensitivePhase14RemoteMcpConformanceEvidence([
          {
            id: 'mcp_bearer_challenge',
            status: 'pass',
            evidence,
          },
        ]),
      /Found sensitive Phase 14 remote MCP conformance evidence/u,
    );
  }

  for (const extraField of [
    { access_token: 'opaque' },
    { api_key: 'opaque' },
    { authorization_code: 'opaque' },
    { bearer: 'opaque' },
    { bearer_token: 'opaque' },
    { callback_query_params: { code: 'redacted' } },
    { callback_state: 'opaque' },
    { callback_url: 'https://mcp.example.test/callback?code=redacted' },
    { client_secret: 'opaque' },
    { code: 'abc123' },
    { cookie: 'opaque' },
    { database_uri: 'redacted' },
    { database_url: 'postgresql://user:pass@example.test/db' },
    { db_url: 'redacted' },
    { id_token: 'opaque' },
    { jwt: 'opaque' },
    { jwt_token: 'opaque' },
    { mongodb_url: 'redacted' },
    { oauth_code: 'opaque' },
    { oauth_callback_query_parameters: { state: 'redacted' } },
    { password: 'opaque' },
    { 'provider credentials': 'abcdefghijklmnop' },
    { provider_credentials: 'abcdefghijklmnop' },
    { provider_token: 'opaque' },
    { 'raw MCP tool arguments': { product: 1 } },
    { raw_mcp_tool_arguments: { product: 1 } },
    { raw_prompt: 'list my orders' },
    { raw_provider_payload: { provider: true } },
    { redis_uri: 'redacted' },
    { redis_url: 'rediss://localhost:6380' },
    { refresh_token: 'opaque' },
    { secret: 'opaque' },
    { session: 'opaque' },
    { set_cookie: 'redacted' },
    { 'set-cookie': 'redacted' },
    { setCookie: 'redacted' },
    { state: 'opaque123' },
    { token: 'opaque' },
  ]) {
    await assert.rejects(
      () =>
        buildPhase14RemoteMcpConformanceReport({
          manualEvidenceJson: JSON.stringify([
            {
              id: 'mcp_bearer_challenge',
              status: 'pass',
              evidence: 'Sanitized summary.',
              ...extraField,
            },
          ]),
        }),
      /Found sensitive Phase 14 remote MCP conformance evidence/u,
    );
  }

  await assert.rejects(
    () =>
      buildPhase14RemoteMcpConformanceReport({
        manualEvidenceJson: JSON.stringify([
          {
            id: 'mcp_bearer_challenge',
            status: 'pass',
            evidence: 'Callback finished at https://mcp.example.test/callback?code=secret-code',
          },
        ]),
      }),
    /Found sensitive Phase 14 remote MCP conformance evidence/u,
  );
});

test('phase 14 remote MCP conformance accepts sanitized manual evidence but still blocks incomplete groups', async () => {
  const report = await buildPhase14RemoteMcpConformanceReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson: JSON.stringify([
      {
        id: 'mcp_bearer_challenge',
        status: 'pass',
        evidence: 'Operator confirmed the bearer challenge shape with request id req-redacted.',
      },
    ]),
  });

  const provided = report.manualEvidenceGroups.find((group) => group.id === 'mcp_bearer_challenge');
  assert.equal(provided.status, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
});

test('phase 14 remote MCP conformance writes the evidence template', async () => {
  const report = await runPhase14RemoteMcpConformanceReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    outputPath: '.tmp/phase-14-remote-mcp-conformance-evidence.md',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(
    defaultPhase14RemoteMcpConformanceOutputPath,
    'docs/templates/phase-14-remote-mcp-conformance-evidence.md',
  );
});
