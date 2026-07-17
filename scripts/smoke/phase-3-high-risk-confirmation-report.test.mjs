import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {
  assertNoSensitivePhase3HighRiskConfirmationEvidence,
  buildPhase3HighRiskConfirmationReport,
  runPhase3HighRiskConfirmationReport,
} from './phase-3-high-risk-confirmation-report.mjs';

const expectedChecks = [
  {
    id: 'high_risk_confirmation_required',
    label: 'High-risk tool call requires confirmation before provider routing',
    status: 'pass',
    evidence:
      'Router denies high-risk tool calls with confirmation_required before provider routing.',
  },
  {
    id: 'restricted_confirmation_required',
    label: 'Restricted tool call requires confirmation before provider routing',
    status: 'pass',
    evidence:
      'Router denies restricted tool calls with confirmation_required before provider routing.',
  },
  {
    id: 'one_time_confirmation_consumption',
    label: 'Approved retry credential is consumed exactly once',
    status: 'pass',
    evidence:
      'First retry proceeds, second retry receives confirmation_required before provider routing.',
  },
  {
    id: 'expiry_protection',
    label: 'Expired approval is rejected',
    status: 'pass',
    evidence: 'Expired approval attempts receive confirmation_required before provider routing.',
  },
  {
    id: 'mismatch_protection',
    label: 'Mismatched approval scope is rejected',
    status: 'pass',
    evidence: 'Changed request scope receives confirmation_required before provider routing.',
  },
  {
    id: 'safe_output_boundary',
    label: 'Smoke evidence contains only sanitized confirmation metadata',
    status: 'pass',
    evidence: 'Report rendering rejects unsafe fields and secret-like values before output.',
  },
];

const passingSourceEvidence = {
  routerImplementation:
    'createSession confirmation_required requiredRiskLevels resolveProviderToken consumeConfirmation',
  routerTest:
    'requires confirmation before resolving provider tokens for high-risk tools ' +
    'requires confirmation before resolving provider tokens for restricted tools ' +
    'allows provider calls when a valid confirmation token matches the request intent ' +
    'denies reused confirmation token with confirmation_required ' +
    'denies expired confirmation token with confirmation_required ' +
    'denies mismatched confirmation token with confirmation_required',
  serviceImplementation:
    'consumeConfirmation already_consumed expired mismatch tokenHash ' +
    'stripConfirmationTokenFields must not contain raw arguments or raw confirmation tokens',
  serviceTest:
    'consumes a matching token once rejects token reuse rejects expired sessions ' +
    'rejects user target risk or digest mismatch',
  apiImplementation: 'toPublicSession writeConfirmationAuditEvent',
  apiTest:
    'approve returns token once and does not expose raw args secrets deny marks session denied',
  webImplementation: 'confirmationTokenState',
  webTest:
    'does not synchronously render a previous session token rawArguments providerToken tokenHash',
};

test('builds deterministic sanitized Slice 33 high-risk confirmation evidence', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
  });

  assert.deepEqual(report, {
    generatedAt: '2026-05-13T00:00:00.000Z',
    slice: '33',
    status: 'pass',
    evidenceStatus: 'pass',
    checks: expectedChecks,
    missingRequiredChecks: [],
    markdown: [
      '# Phase 3 High-Risk Confirmation Evidence',
      '',
      'Generated at: 2026-05-13T00:00:00.000Z',
      'Slice 33 high-risk confirmation status: pass',
      'Required evidence status: pass',
      '',
      '## Required Evidence',
      '',
      '| Check | Status | Evidence |',
      '| --- | --- | --- |',
      '| High-risk tool call requires confirmation before provider routing | pass | Router denies high-risk tool calls with confirmation_required before provider routing. |',
      '| Restricted tool call requires confirmation before provider routing | pass | Router denies restricted tool calls with confirmation_required before provider routing. |',
      '| Approved retry credential is consumed exactly once | pass | First retry proceeds, second retry receives confirmation_required before provider routing. |',
      '| Expired approval is rejected | pass | Expired approval attempts receive confirmation_required before provider routing. |',
      '| Mismatched approval scope is rejected | pass | Changed request scope receives confirmation_required before provider routing. |',
      '| Smoke evidence contains only sanitized confirmation metadata | pass | Report rendering rejects unsafe fields and secret-like values before output. |',
      '',
      '## Sensitive Evidence Boundary',
      '',
      'This smoke report intentionally contains only safe synthetic result codes and sanitized metadata.',
      '',
    ].join('\n'),
  });
  assert.doesNotThrow(() => assertNoSensitivePhase3HighRiskConfirmationEvidence(report));
  assert.doesNotMatch(JSON.stringify(report), unsafeSmokeOutputPattern);
});

test('derives default evidence from implementation and verification sources', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    sources: passingSourceEvidence,
  });

  assert.equal(report.status, 'pass');
  assert.deepEqual(report.missingRequiredChecks, []);
  assert.equal(
    report.checks.every((check) => check.status === 'pass'),
    true,
  );
});

test('source-derived evidence fails when required implementation signals are missing', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    sources: {
      ...passingSourceEvidence,
      routerImplementation: '',
      serviceImplementation: '',
      apiImplementation: '',
      webImplementation: '',
    },
  });

  assert.equal(report.status, 'fail');
  assert.deepEqual(report.missingRequiredChecks, [
    'high_risk_confirmation_required',
    'restricted_confirmation_required',
    'one_time_confirmation_consumption',
    'expiry_protection',
    'mismatch_protection',
    'safe_output_boundary',
  ]);
});

test('source-derived evidence fails when required verification signals are missing', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    sources: {
      ...passingSourceEvidence,
      routerTest: 'high-risk confirmation_required restricted confirmation_required',
      serviceTest: 'consumes a matching token once',
      apiTest: 'approve returns token once',
      webTest: 'rawArguments providerToken',
    },
  });

  assert.equal(report.status, 'fail');
  assert.deepEqual(report.missingRequiredChecks, [
    'one_time_confirmation_consumption',
    'expiry_protection',
    'mismatch_protection',
    'safe_output_boundary',
  ]);
});

test('report fails when required high-risk confirmation evidence is missing', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    checks: expectedChecks.filter((check) => check.id !== 'mismatch_protection'),
  });

  assert.equal(report.status, 'fail');
  assert.equal(report.evidenceStatus, 'fail');
  assert.deepEqual(report.missingRequiredChecks, ['mismatch_protection']);
});

test('report fails when any required high-risk confirmation check does not pass', () => {
  const report = buildPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    checks: expectedChecks.map((check) =>
      check.id === 'expiry_protection'
        ? {
            ...check,
            status: 'fail',
            evidence: 'Expired approval attempts were not rejected by the smoke fixture.',
          }
        : check,
    ),
  });

  assert.equal(report.status, 'fail');
  assert.equal(report.evidenceStatus, 'fail');
  assert.deepEqual(report.missingRequiredChecks, ['expiry_protection']);
});

test('rejects secret-like fields and raw tool input before returning evidence', () => {
  for (const unsafeCheck of [
    { id: 'unsafe_provider_token', status: 'pass', evidence: 'providerToken: unsafe' },
    { id: 'unsafe_provider_token_words', status: 'pass', evidence: 'provider token: unsafe' },
    { id: 'unsafe_refresh_token', status: 'pass', evidence: 'refresh_token=unsafe' },
    { id: 'unsafe_refresh_token_words', status: 'pass', evidence: 'refresh token: unsafe' },
    { id: 'unsafe_auth_code', status: 'pass', evidence: 'authCode: unsafe' },
    { id: 'unsafe_auth_code_words', status: 'pass', evidence: 'auth code: unsafe' },
    { id: 'unsafe_cookie', status: 'pass', evidence: 'cookie: unsafe' },
    { id: 'unsafe_callback_state', status: 'pass', evidence: 'callbackState: unsafe' },
    { id: 'unsafe_callback_state_words', status: 'pass', evidence: 'callback state: unsafe' },
    { id: 'unsafe_endpoint', status: 'pass', evidence: 'endpointUrl: https://mcp.example.test' },
    { id: 'unsafe_raw_arguments', status: 'pass', rawArguments: { amount: 1000 } },
    { id: 'unsafe_raw_tool_arguments', status: 'pass', evidence: 'raw tool arguments: unsafe' },
    { id: 'unsafe_confirmation_token', status: 'pass', evidence: 'confirmationToken: unsafe' },
    { id: 'unsafe_token_hash', status: 'pass', evidence: 'tokenHash: unsafe' },
    {
      id: 'unsafe_database_url',
      status: 'pass',
      evidence: 'DATABASE_URL=postgres://user:pass@db/mcp_nexus',
    },
    { id: 'unsafe_redis_url', status: 'pass', evidence: 'REDIS_URL=redis://:pass@cache/0' },
    {
      id: 'unsafe_auth_config_ref',
      status: 'pass',
      evidence: 'authConfigRef: provider-auth-config:1',
    },
    { id: 'unsafe_user_identifier', status: 'pass', evidence: 'userId: user_123' },
    {
      id: 'unsafe_raw_user_identifier',
      status: 'pass',
      evidence: 'raw user identifier: user_123',
    },
    {
      id: 'unsafe_provider_payload',
      status: 'pass',
      evidence: 'providerPayload: {"secret":"value"}',
    },
  ]) {
    assert.throws(
      () =>
        buildPhase3HighRiskConfirmationReport({
          checks: [unsafeCheck],
        }),
      /sensitive phase 3 high-risk confirmation evidence/i,
    );
  }
});

test('run writes only sanitized JSON and refuses unsafe output', () => {
  const logs = [];

  const report = runPhase3HighRiskConfirmationReport({
    now: () => new Date('2026-05-13T00:00:00.000Z'),
    logger: { log: (message) => logs.push(message) },
  });

  assert.equal(report.status, 'pass');
  assert.equal(logs.length, 1);
  assert.deepEqual(JSON.parse(logs[0]), report);
  assert.doesNotMatch(logs.join('\n'), unsafeSmokeOutputPattern);

  const unsafeLogs = [];
  assert.throws(
    () =>
      runPhase3HighRiskConfirmationReport({
        checks: [{ id: 'unsafe', status: 'pass', evidence: 'providerPayload: unsafe' }],
        logger: { log: (message) => unsafeLogs.push(message) },
      }),
    /sensitive phase 3 high-risk confirmation evidence/i,
  );
  assert.deepEqual(unsafeLogs, []);
});

test('package.json exposes the phase 3 high-risk confirmation smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase3:high-risk-confirmation'],
    'node scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
  );
});

const unsafeSmokeOutputPattern =
  /providerToken|refresh_token|authCode|cookie|callbackState|endpointUrl|rawArguments|confirmationToken|tokenHash|DATABASE_URL|REDIS_URL|authConfigRef|userId|providerPayload|postgres:\/\/|redis:\/\//u;
