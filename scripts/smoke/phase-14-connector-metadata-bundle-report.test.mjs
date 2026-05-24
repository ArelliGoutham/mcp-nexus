import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase14ConnectorMetadataBundleEvidence,
  buildPhase14ConnectorMetadataBundleReport,
  defaultPhase14ConnectorMetadataBundleOutputPath,
  phase14ConnectorMetadataBundleFieldIds,
  phase14ConnectorMetadataBundleManualEvidenceGroupIds,
  phase14ConnectorMetadataBundleProfileIds,
  runPhase14ConnectorMetadataBundleReport,
} from './phase-14-connector-metadata-bundle-report.mjs';

test('phase 14 connector metadata bundle profile and metadata IDs are stable', () => {
  assert.deepEqual(phase14ConnectorMetadataBundleProfileIds, [
    'chatgpt_private_connector',
    'chatgpt_workspace_connector',
    'chatgpt_public_review',
    'claude_remote_mcp',
    'claude_desktop_mcp_remote',
    'generic_remote_mcp',
  ]);

  assert.deepEqual(phase14ConnectorMetadataBundleFieldIds, [
    'app_name',
    'app_display_label',
    'short_description',
    'long_description',
    'support_contact',
    'privacy_policy_url',
    'terms_of_service_url',
    'mcp_resource_url',
    'oauth_authorization_url',
    'oauth_token_url',
    'dynamic_client_registration',
    'requested_scopes',
    'tool_discovery',
    'permission_and_high_risk_confirmation',
    'data_handling',
    'audit_observability',
    'security_review',
    'manual_validation_evidence_requirements',
  ]);

  assert.deepEqual(phase14ConnectorMetadataBundleManualEvidenceGroupIds, [
    'public_url',
    'dns_tls',
    'oauth_callback',
    'support_privacy_terms',
    'private_validation',
    'workspace_validation',
    'public_review_readiness',
    'evidence_attachment',
  ]);
});

test('phase 14 connector metadata bundle report passes source checks and blocks manual validation by default', async () => {
  const report = await buildPhase14ConnectorMetadataBundleReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
  assert.equal(
    report.manualEvidenceGroups.length,
    phase14ConnectorMetadataBundleManualEvidenceGroupIds.length,
  );
  assert.equal(report.manualEvidenceGroups.every((group) => group.status === 'blocked'), true);
  assert.equal(report.profiles.length, phase14ConnectorMetadataBundleProfileIds.length);
  assert.equal(
    report.profiles.every((profile) => profile.completenessStatus === 'complete'),
    true,
  );
  assert.match(report.markdown, /Phase 14 Connector Metadata Bundle Evidence/u);
  assert.match(report.markdown, /Profile Completeness/u);
  assert.match(report.markdown, /manual validation remains operator-owned/u);
  assert.match(report.markdown, /No public distribution is claimed/u);
});

test('phase 14 connector metadata bundle rejects sensitive generated evidence', async () => {
  assert.throws(
    () =>
      assertNoSensitivePhase14ConnectorMetadataBundleEvidence([
        {
          id: 'public_url',
          status: 'pass',
          evidence: 'Authorization: Bearer not-a-real-token-but-secret-shaped',
        },
      ]),
    /Found sensitive Phase 14 connector metadata bundle evidence/u,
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
        assertNoSensitivePhase14ConnectorMetadataBundleEvidence([
          {
            id: 'public_url',
            status: 'pass',
            evidence,
          },
        ]),
      /Found sensitive Phase 14 connector metadata bundle evidence/u,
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
        buildPhase14ConnectorMetadataBundleReport({
          manualEvidenceJson: JSON.stringify([
            {
              id: 'public_url',
              status: 'pass',
              evidence: 'Sanitized summary.',
              ...extraField,
            },
          ]),
        }),
      /Found sensitive Phase 14 connector metadata bundle evidence/u,
    );
  }

  await assert.rejects(
    () =>
      buildPhase14ConnectorMetadataBundleReport({
        manualEvidenceJson: JSON.stringify([
          {
            id: 'oauth_callback',
            status: 'pass',
            evidence: 'Callback finished at https://mcp.example.test/callback?code=secret-code',
          },
        ]),
      }),
    /Found sensitive Phase 14 connector metadata bundle evidence/u,
  );
});

test('phase 14 connector metadata bundle accepts sanitized manual evidence but still blocks incomplete groups', async () => {
  const report = await buildPhase14ConnectorMetadataBundleReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson: JSON.stringify([
      {
        id: 'public_url',
        status: 'pass',
        evidence: 'Operator confirmed the public URL route with request id req-redacted.',
      },
    ]),
  });

  const provided = report.manualEvidenceGroups.find((group) => group.id === 'public_url');
  assert.equal(provided.status, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
});

test('phase 14 connector metadata bundle blocks public submission when source checks fail even if manual evidence passes', async () => {
  const manualEvidenceJson = JSON.stringify(
    phase14ConnectorMetadataBundleManualEvidenceGroupIds.map((id) => ({
      id,
      status: 'pass',
      evidence: `Sanitized ${id} evidence summary with request id req-redacted.`,
    })),
  );
  const report = await buildPhase14ConnectorMetadataBundleReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson,
    rootDir: '/tmp/pine-connect-missing-phase-14-source',
  });

  assert.equal(report.sourceStatus, 'blocked');
  assert.equal(report.manualValidationStatus, 'pass');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
});

test('phase 14 connector metadata bundle keeps profile statuses consistent with conservative public submission block', async () => {
  const manualEvidenceJson = JSON.stringify(
    phase14ConnectorMetadataBundleManualEvidenceGroupIds.map((id) => ({
      id,
      status: 'pass',
      evidence: `Sanitized ${id} evidence summary with request id req-redacted.`,
    })),
  );
  const report = await buildPhase14ConnectorMetadataBundleReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson,
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'pass');
  assert.equal(report.publicSubmissionStatus, 'public_submission_blocked');
  assert.equal(
    report.profiles.every((profile) =>
      ['operator_blocked', 'public_submission_blocked'].includes(profile.status),
    ),
    true,
  );
  assert.doesNotMatch(report.markdown, /public_submission_ready/u);
});

test('phase 14 connector metadata bundle writes the evidence template', async () => {
  const report = await runPhase14ConnectorMetadataBundleReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    outputPath: '.tmp/phase-14-connector-metadata-bundle-evidence.md',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(
    defaultPhase14ConnectorMetadataBundleOutputPath,
    'docs/templates/phase-14-connector-metadata-bundle-evidence.md',
  );
});
