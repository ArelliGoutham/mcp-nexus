import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase10ReleaseGateEvidence,
  buildPhase10ReleaseGateReport,
  defaultPhase10ReleaseGateOutputPath,
  phase10ReleaseGateEvidenceIds,
  runPhase10ReleaseGateReport,
} from './phase-10-release-gate-report.mjs';

test('exports stable Phase 10 release-gate evidence IDs', () => {
  assert.deepEqual(phase10ReleaseGateEvidenceIds, [
    'validation_contract',
    'oauth_protocol_validation',
    'remote_mcp_client_simulation',
    'validation_docs',
    'release_notes',
    'phase_tracker_closure',
  ]);
});

test('builds a local-completion release gate with hosted UI explicitly not validated', async () => {
  const report = await buildPhase10ReleaseGateReport();

  assert.equal(report.status, 'local_completion_pass_with_blocked_live_targets');
  assert.equal(report.hostedUiStatus, 'hosted_ui_not_validated');
  assert.equal(report.evidenceChecks.length, phase10ReleaseGateEvidenceIds.length);
  assert.match(
    report.markdown,
    /Phase 10 release-gate status: local_completion_pass_with_blocked_live_targets/u,
  );
  assert.match(report.markdown, /Hosted AI-client UI status: hosted_ui_not_validated/u);
  assert.match(report.markdown, /local completion accepts blocked_missing_config for unconfigured live targets/u);
  assert.doesNotMatch(report.markdown, /\bnot_validated\b/u);
  assert.doesNotMatch(report.markdown, /\|\s*(?:pass|fail)\s*\|/u);
  assert.equal(
    report.evidenceChecks.every((check) =>
      [
        'automated_pass',
        'automated_fail',
        'blocked_missing_config',
        'protocol_boundary_pass',
        'hosted_ui_not_validated',
      ].includes(check.status),
    ),
    true,
  );
});

test('fails release gate when child protocol evidence has automated failures', async () => {
  const report = await buildPhase10ReleaseGateReport({
    evidenceManifest: [
      {
        id: 'oauth_protocol_validation',
        content:
          '# OAuth\n\nPhase 10 OAuth protocol validation status: automated_fail\n\nHosted AI-client UI status: hosted_ui_not_validated\n',
        markers: ['Phase 10 OAuth protocol validation status:'],
      },
    ],
  });

  assert.equal(report.status, 'automated_fail');
  assert.equal(report.evidenceChecks[0]?.status, 'automated_fail');
  assert.match(report.evidenceChecks[0]?.evidence ?? '', /automated_fail/u);
});

test('uses local completion aggregate instead of aggregate pass when every artifact is automated', async () => {
  const report = await buildPhase10ReleaseGateReport({
    evidenceManifest: [
      {
        id: 'validation_contract',
        content:
          '# Validation\n\nPhase 10 validation contract status: automated_pass\n\nHosted AI-client UI status: hosted_ui_not_validated\n',
        markers: ['Phase 10 validation contract status: automated_pass'],
      },
    ],
  });

  assert.equal(report.status, 'local_completion_pass_with_blocked_live_targets');
  assert.equal(report.evidenceChecks[0]?.status, 'automated_pass');
  assert.doesNotMatch(report.markdown, /Phase 10 release-gate status: pass/u);
});

test('fails release gate when nested Phase 10 evidence rows contain automated failures', async () => {
  const report = await buildPhase10ReleaseGateReport({
    evidenceManifest: [
      {
        id: 'validation_contract',
        content: [
          '# Validation',
          '',
          'Phase 10 validation contract status: automated_pass',
          '',
          '| Check | Status | Evidence |',
          '| --- | --- | --- |',
          '| sanitized_evidence | automated_fail | Unsafe failed Phase 10 row. |',
          '',
        ].join('\n'),
        markers: ['Phase 10 validation contract status: automated_pass'],
      },
    ],
  });

  assert.equal(report.status, 'automated_fail');
  assert.equal(report.evidenceChecks[0]?.status, 'automated_fail');
  assert.match(report.evidenceChecks[0]?.evidence ?? '', /automated_fail/u);
});

test('rejects sensitive child evidence even when child reports automated pass', async () => {
  await assert.rejects(
    () =>
      buildPhase10ReleaseGateReport({
        evidenceManifest: [
          {
            id: 'validation_contract',
            content: [
              '# Validation',
              '',
              'Phase 10 validation contract status: automated_pass',
              '',
              '{"clientSecret":"not-for-evidence","accessToken":"secret-access-token","session":"plain-session-value"}',
              '',
            ].join('\n'),
            markers: ['Phase 10 validation contract status: automated_pass'],
          },
        ],
      }),
    /sensitive Phase 10 release-gate evidence/u,
  );
});

test('writes deterministic release-gate evidence', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-10-release-gate-'));
  const outputPath = path.join(outputDir, 'phase-10-release-gate-evidence.md');

  try {
    const report = await runPhase10ReleaseGateReport({ outputPath });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(written, report.markdown);
    assert.match(written, /# Phase 10 Release Gate Evidence/u);
    assert.doesNotMatch(written, /Bearer|client_secret|access_token|refresh_token|KEYCLOAK_SESSION/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(defaultPhase10ReleaseGateOutputPath, 'docs/templates/phase-10-release-gate-evidence.md');
});

test('rejects sensitive release-gate evidence', () => {
  for (const sample of sensitiveEvidenceSamples) {
    assert.throws(
      () => assertNoSensitivePhase10ReleaseGateEvidence(sample),
      /sensitive Phase 10 release-gate evidence/u,
    );
  }
});

const sensitiveEvidenceSamples = [
  'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
  'Cookie: KEYCLOAK_SESSION=secret-session',
  'client_secret=not-for-evidence',
  '{"clientSecret":"not-for-evidence"}',
  'api_key=secret-api-key',
  '{"apiKey":"secret-api-key"}',
  'accessToken=secret-access-token',
  '{"refreshToken":"secret-refresh-token"}',
  'password=hunter2',
  'provider_token=secret-provider-token',
  '{"providerToken":"secret-provider-token"}',
  'session=plain-session-value',
  'state=plain-state-value',
  'code=plain-code-value',
  'https://user:password@example.test/oauth/callback',
  'https://localhost/oauth/callback?code=abc&state=secret',
];
