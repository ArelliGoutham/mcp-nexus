import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase14ClaudeReadinessEvidence,
  buildPhase14ClaudeReadinessReport,
  defaultPhase14ClaudeReadinessOutputPath,
  phase14ClaudeManualEvidenceGroupIds,
  phase14ClaudeMetadataFieldIds,
  phase14ClaudeProfileIds,
  runPhase14ClaudeReadinessReport,
} from './phase-14-claude-readiness-report.mjs';

test('phase 14 Claude readiness profile and metadata IDs are stable', () => {
  assert.deepEqual(phase14ClaudeProfileIds, [
    'claude_remote_mcp',
    'claude_desktop_mcp_remote',
  ]);

  assert.deepEqual(phase14ClaudeMetadataFieldIds, [
    'app_name',
    'app_display_label',
    'short_description',
    'long_description',
    'support_contact',
    'privacy_policy_url',
    'terms_of_service_url',
    'oauth_authorization_url',
    'oauth_token_url',
    'dynamic_client_registration',
    'mcp_resource_url',
    'requested_scopes',
    'tool_discovery',
    'permission_and_high_risk_confirmation',
    'data_handling',
    'audit_observability',
    'security_review',
  ]);

  assert.deepEqual(phase14ClaudeManualEvidenceGroupIds, [
    'claude_remote_mcp_setup',
    'claude_desktop_mcp_remote_setup',
    'oauth_callback_completion',
    'dynamic_client_registration',
    'scopes_confirmation',
    'mcp_initialize',
    'tools_list_discovery',
    'approved_tools_call',
    'safe_denied_path',
  ]);
});

test('phase 14 Claude readiness report passes source checks and blocks manual validation by default', async () => {
  const report = await buildPhase14ClaudeReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.manualEvidenceGroups.length, phase14ClaudeManualEvidenceGroupIds.length);
  assert.equal(report.manualEvidenceGroups.every((group) => group.status === 'blocked'), true);
  assert.match(report.markdown, /Phase 14 Claude Remote MCP Readiness Evidence/u);
  assert.match(report.markdown, /manual validation remains operator-owned/u);
  assert.match(report.markdown, /No live Claude validation is claimed/u);
});

test('phase 14 Claude readiness rejects sensitive generated evidence', async () => {
  assert.throws(
    () =>
      assertNoSensitivePhase14ClaudeReadinessEvidence([
        {
          id: 'claude_remote_mcp_setup',
          status: 'pass',
          evidence: 'Authorization: Bearer not-a-real-token-but-secret-shaped',
        },
      ]),
    /Found sensitive Phase 14 Claude readiness evidence/u,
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
    '{"state":"abcdefghijklmnop"}',
    '{"password":"abcdefghijklmnop"}',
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
    'DATABASE_URL=mysql://user:pass@example.test/db',
    'JWT: abcdefghijklmnop',
    'jwt=abcdefghijklmnop',
    'MONGODB_URL=mongodb://user:pass@example.test/db',
    'private key: abcdefghijklmnop',
    'PRIVATE_KEY=abcdefghijklmnop',
    'raw_mcp_tool_arguments: {...}',
    'raw_provider_payload: {...}',
    'raw_prompt: user text',
    'REDIS_URL=redis://localhost:6379',
    '-----BEGIN PRIVATE KEY-----',
  ]) {
    assert.throws(
      () =>
        assertNoSensitivePhase14ClaudeReadinessEvidence([
          {
            id: 'claude_remote_mcp_setup',
            status: 'pass',
            evidence,
          },
        ]),
      /Found sensitive Phase 14 Claude readiness evidence/u,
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
    { database_url: 'postgres://user:pass@example.test/db' },
    { id_token: 'opaque' },
    { jwt: 'opaque' },
    { jwt_token: 'opaque' },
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
    { redis_url: 'redis://localhost:6379' },
    { refresh_token: 'opaque' },
    { secret: 'opaque' },
    { session: 'opaque' },
    { state: 'opaque123' },
    { token: 'opaque' },
  ]) {
    await assert.rejects(
      () =>
        buildPhase14ClaudeReadinessReport({
          manualEvidenceJson: JSON.stringify([
            {
              id: 'claude_remote_mcp_setup',
              status: 'pass',
              evidence: 'Sanitized summary.',
              ...extraField,
            },
          ]),
        }),
      /Found sensitive Phase 14 Claude readiness evidence/u,
    );
  }

  await assert.rejects(
    () =>
      buildPhase14ClaudeReadinessReport({
        manualEvidenceJson: JSON.stringify([
          {
            id: 'claude_remote_mcp_setup',
            status: 'pass',
            evidence: 'Callback finished at https://mcp.example.test/callback?code=secret-code',
          },
        ]),
      }),
    /Found sensitive Phase 14 Claude readiness evidence/u,
  );
});

test('phase 14 Claude readiness accepts sanitized manual evidence but still blocks incomplete groups', async () => {
  const report = await buildPhase14ClaudeReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson: JSON.stringify([
      {
        id: 'claude_remote_mcp_setup',
        status: 'pass',
        evidence: 'Operator confirmed Claude remote MCP setup with request id req-redacted.',
      },
    ]),
  });

  const provided = report.manualEvidenceGroups.find((group) => group.id === 'claude_remote_mcp_setup');
  assert.equal(provided.status, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
});

test('phase 14 Claude readiness writes the evidence template', async () => {
  const report = await runPhase14ClaudeReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    outputPath: '.tmp/phase-14-claude-readiness-evidence.md',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(defaultPhase14ClaudeReadinessOutputPath, 'docs/templates/phase-14-claude-readiness-evidence.md');
});
