import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase14AiClientDistributionReleaseEvidence,
  buildPhase14AiClientDistributionReleaseReport,
  defaultPhase14AiClientDistributionReleaseOutputPath,
  phase14AiClientDistributionReleaseEvidenceGroupIds,
  phase14AiClientDistributionReleasePackageIds,
  phase14AiClientDistributionReleaseProfileIds,
  runPhase14AiClientDistributionReleaseReport,
} from './phase-14-ai-client-distribution-release-report.mjs';

test('phase 14 AI client distribution release gate IDs are stable', () => {
  assert.deepEqual(phase14AiClientDistributionReleaseProfileIds, [
    'chatgpt_private_connector',
    'chatgpt_workspace_connector',
    'chatgpt_public_review',
    'claude_remote_mcp',
    'claude_desktop_mcp_remote',
    'generic_remote_mcp',
  ]);

  assert.deepEqual(phase14AiClientDistributionReleasePackageIds, [
    'chatgpt_readiness',
    'claude_readiness',
    'remote_mcp_conformance',
    'connector_metadata_bundle',
    'operator_handoff',
    'docs_validation_page',
  ]);

  assert.deepEqual(phase14AiClientDistributionReleaseEvidenceGroupIds, [
    'live_chatgpt_validation',
    'live_claude_validation',
    'public_url',
    'dns_tls',
    'app_review',
    'public_submission',
  ]);
});

test('phase 14 AI client distribution release gate passes local packages and blocks manual evidence by default', async () => {
  const report = await buildPhase14AiClientDistributionReleaseReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
  });

  assert.equal(report.localReadinessStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
  assert.equal(report.packageChecks.every((check) => check.status === 'pass'), true);
  assert.equal(report.profileChecks.length, phase14AiClientDistributionReleaseProfileIds.length);
  assert.equal(
    report.manualEvidenceGroups.every((group) => group.status === 'blocked'),
    true,
  );
  assert.match(report.markdown, /Phase 14 AI Client Distribution Release Evidence/u);
  assert.match(report.markdown, /ChatGPT readiness package: pass/u);
  assert.match(report.markdown, /Claude readiness package: pass/u);
  assert.match(report.markdown, /Remote MCP conformance package: pass/u);
  assert.match(report.markdown, /Connector metadata bundle: pass/u);
  assert.match(report.markdown, /manual validation remains operator-owned/u);
  assert.match(report.markdown, /No live ChatGPT validation is claimed/u);
  assert.match(report.markdown, /No live Claude validation is claimed/u);
  assert.match(report.markdown, /No public submission is claimed/u);
});

test('phase 14 AI client distribution release gate rejects sensitive generated evidence', async () => {
  assert.throws(
    () =>
      assertNoSensitivePhase14AiClientDistributionReleaseEvidence([
        {
          id: 'live_chatgpt_validation',
          status: 'pass',
          evidence: 'Authorization: Bearer not-a-real-token-but-secret-shaped',
        },
      ]),
    /Found sensitive Phase 14 AI client distribution release evidence/u,
  );

  for (const evidence of [
    'Cookie: abcdefghijklmnop',
    'Set-Cookie: session=abcdefghijklmnop',
    'provider credentials: abcdefghijklmnop',
    'raw MCP tool arguments: { product: 1 }',
    'raw provider payload: { provider: true }',
    'raw prompt: list my orders',
    '{"access_token":"abcdefghijklmnop"}',
    '{"client_secret":"abc"}',
    '{"client_secret":"abcdefghijklmnop"}',
    '{"api_key":"abcdefghijklmnop"}',
    '{"auth_code":"abcdefghijklmnop"}',
    '{"code":"abcdefghijklmnop"}',
    '{"cookie":"abcdefghijklmnop"}',
    '{"set_cookie":"abcdefghijklmnop"}',
    '{"state":"abcdefghijklmnop"}',
    '{"password":"abcdefghijklmnop"}',
    '{"redis_url":"redis://localhost:6379"}',
    '{"database_url":"postgresql://user:pass@example.test/db"}',
    '{"token":"abc"}',
    'OAuth callback returned state=opaque123',
    'OAuth callback returned authorization code abc123',
    'OAuth callback params code=abc&state=xyz',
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
        assertNoSensitivePhase14AiClientDistributionReleaseEvidence([
          {
            id: 'live_chatgpt_validation',
            status: 'pass',
            evidence,
          },
        ]),
      /Found sensitive Phase 14 AI client distribution release evidence/u,
    );
  }

  for (const extraField of [
    { access_token: 'opaque' },
    { api_key: 'opaque' },
    { authorization_code: 'opaque' },
    { auth_code: 'opaque' },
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
        buildPhase14AiClientDistributionReleaseReport({
          manualEvidenceJson: JSON.stringify([
            {
              id: 'live_chatgpt_validation',
              status: 'pass',
              evidence: 'Sanitized summary.',
              ...extraField,
            },
          ]),
        }),
      /Found sensitive Phase 14 AI client distribution release evidence/u,
    );
  }
});

test('phase 14 AI client distribution release gate accepts sanitized manual evidence but keeps public submission blocked until all evidence exists', async () => {
  const report = await buildPhase14AiClientDistributionReleaseReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson: JSON.stringify([
      {
        id: 'public_url',
        status: 'pass',
        evidence: 'Operator confirmed public route reachability with request id req-redacted.',
      },
    ]),
  });

  const provided = report.manualEvidenceGroups.find((group) => group.id === 'public_url');
  assert.equal(provided.status, 'pass');
  assert.equal(report.localReadinessStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
});

test('phase 14 AI client distribution release gate blocks local readiness when required source is missing', async () => {
  const report = await buildPhase14AiClientDistributionReleaseReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    rootDir: '/tmp/pine-connect-missing-phase-14-source',
  });

  assert.equal(report.localReadinessStatus, 'blocked');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
  assert.equal(report.packageChecks.some((check) => check.status === 'blocked'), true);
});

test('phase 14 AI client distribution release gate writes the evidence template', async () => {
  const report = await runPhase14AiClientDistributionReleaseReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    outputPath: '.tmp/phase-14-ai-client-distribution-release-evidence.md',
  });

  assert.equal(report.localReadinessStatus, 'pass');
  assert.equal(
    defaultPhase14AiClientDistributionReleaseOutputPath,
    'docs/templates/phase-14-ai-client-distribution-release-evidence.md',
  );
});
