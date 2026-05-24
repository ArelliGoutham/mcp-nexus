import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertNoSensitivePhase14ChatgptReadinessEvidence,
  buildPhase14ChatgptReadinessReport,
  defaultPhase14ChatgptReadinessOutputPath,
  phase14ChatgptManualEvidenceGroupIds,
  phase14ChatgptMetadataFieldIds,
  phase14ChatgptProfileIds,
  runPhase14ChatgptReadinessReport,
} from './phase-14-chatgpt-readiness-report.mjs';

test('phase 14 ChatGPT readiness profile and metadata IDs are stable', () => {
  assert.deepEqual(phase14ChatgptProfileIds, [
    'chatgpt_private_connector',
    'chatgpt_workspace_connector',
    'chatgpt_public_review',
  ]);

  assert.deepEqual(phase14ChatgptMetadataFieldIds, [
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

  assert.deepEqual(phase14ChatgptManualEvidenceGroupIds, [
    'private_connector_setup',
    'workspace_connector_distribution',
    'oauth_callback_completion',
    'mcp_resource_discovery',
    'tools_list_discovery',
    'approved_tools_call',
    'safe_denied_path',
    'public_review_handoff',
  ]);
});

test('phase 14 ChatGPT readiness report passes source checks and blocks manual validation by default', async () => {
  const report = await buildPhase14ChatgptReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
  assert.equal(report.publicReviewStatus, 'public_submission_blocked');
  assert.equal(report.manualEvidenceGroups.length, phase14ChatgptManualEvidenceGroupIds.length);
  assert.equal(report.manualEvidenceGroups.every((group) => group.status === 'blocked'), true);
  assert.match(report.markdown, /Phase 14 ChatGPT Connector Readiness Evidence/u);
  assert.match(report.markdown, /manual validation remains operator-owned/u);
});

test('phase 14 ChatGPT readiness rejects sensitive generated evidence', async () => {
  assert.throws(
    () =>
      assertNoSensitivePhase14ChatgptReadinessEvidence([
        {
          id: 'private_connector_setup',
          status: 'pass',
          evidence: 'Authorization: Bearer not-a-real-token-but-secret-shaped',
        },
      ]),
    /Found sensitive Phase 14 ChatGPT readiness evidence/u,
  );

  for (const evidence of [
    'Cookie: abcdefghijklmnop',
    'provider credentials: abcdefghijklmnop',
    'raw MCP tool arguments: { product: 1 }',
    'OAuth callback returned state=opaque123',
    'OAuth callback returned authorization code abc123',
    `Standalone API key ${'sk'}-${'proj'}-abcdefghijklmnop`,
    `Standalone generic API key ${'sk'}-abcdefghijklmnop1234567890`,
    `Standalone JWT ${['eyJabcdefghijk', 'headerpayloadxx', 'signaturevaluexx'].join('.')}`,
    'api key: abcdefghijklmnop',
    'Bearer: abcdefghijklmnop',
    'bearer=abcdefghijklmnop',
    'callback_query_params: code=abc',
    'JWT: abcdefghijklmnop',
    'jwt=abcdefghijklmnop',
    'private key: abcdefghijklmnop',
    'PRIVATE_KEY=abcdefghijklmnop',
    'raw_mcp_tool_arguments: {...}',
    'raw_provider_payload: {...}',
    'raw_prompt: user text',
  ]) {
    assert.throws(
      () =>
        assertNoSensitivePhase14ChatgptReadinessEvidence([
          {
            id: 'private_connector_setup',
            status: 'pass',
            evidence,
          },
        ]),
      /Found sensitive Phase 14 ChatGPT readiness evidence/u,
    );
  }

  for (const extraField of [
    { bearer: 'opaque' },
    { bearer_token: 'opaque' },
    { callback_query_params: { code: 'redacted' } },
    { code: 'abc123' },
    { id_token: 'opaque' },
    { jwt: 'opaque' },
    { jwt_token: 'opaque' },
    { oauth_code: 'opaque' },
    { oauth_callback_query_parameters: { state: 'redacted' } },
    { 'provider credentials': 'abcdefghijklmnop' },
    { 'raw MCP tool arguments': { product: 1 } },
    { raw_mcp_tool_arguments: { product: 1 } },
    { state: 'opaque123' },
  ]) {
    await assert.rejects(
      () =>
        buildPhase14ChatgptReadinessReport({
          manualEvidenceJson: JSON.stringify([
            {
              id: 'private_connector_setup',
              status: 'pass',
              evidence: 'Sanitized summary.',
              ...extraField,
            },
          ]),
        }),
      /Found sensitive Phase 14 ChatGPT readiness evidence/u,
    );
  }

  await assert.rejects(
    () =>
      buildPhase14ChatgptReadinessReport({
        manualEvidenceJson: JSON.stringify([
          {
            id: 'private_connector_setup',
            status: 'pass',
            evidence: 'Callback finished at https://mcp.example.test/callback?code=secret-code',
          },
        ]),
      }),
    /Found sensitive Phase 14 ChatGPT readiness evidence/u,
  );
});

test('phase 14 ChatGPT readiness accepts sanitized manual evidence but still blocks incomplete groups', async () => {
  const report = await buildPhase14ChatgptReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    manualEvidenceJson: JSON.stringify([
      {
        id: 'private_connector_setup',
        status: 'pass',
        evidence: 'Operator confirmed private connector setup with request id req-redacted.',
      },
    ]),
  });

  const provided = report.manualEvidenceGroups.find((group) => group.id === 'private_connector_setup');
  assert.equal(provided.status, 'pass');
  assert.equal(report.manualValidationStatus, 'blocked');
});

test('phase 14 ChatGPT readiness writes the evidence template', async () => {
  const report = await runPhase14ChatgptReadinessReport({
    generatedAt: '2026-05-24T00:00:00.000Z',
    outputPath: '.tmp/phase-14-chatgpt-readiness-evidence.md',
  });

  assert.equal(report.sourceStatus, 'pass');
  assert.equal(defaultPhase14ChatgptReadinessOutputPath, 'docs/templates/phase-14-chatgpt-readiness-evidence.md');
});
