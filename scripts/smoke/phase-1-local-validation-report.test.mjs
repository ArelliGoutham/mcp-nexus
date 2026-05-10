import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoSensitiveEvidence,
  buildPhase1LocalValidationReport,
  formatSafePhase1ValidationError,
  runPhase1LocalValidationReport,
} from './phase-1-local-validation-report.mjs';

test('builds a sanitized phase 1 local validation report', () => {
  const report = buildPhase1LocalValidationReport({
    now: () => new Date('2026-05-10T10:00:00.000Z'),
    checks: [
      { id: 'api_health', label: 'API health', status: 'pass', evidence: 'HTTP 200' },
      { id: 'web_connectors', label: 'Web connectors', status: 'pass', evidence: 'HTTP 200' },
      {
        id: 'local_smoke',
        label: 'Local MCP smoke',
        status: 'pass',
        evidence: 'Pine Connect local E2E smoke passed',
      },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.generatedAt, '2026-05-10T10:00:00.000Z');
  assert.equal(report.checks.length, 3);
  assert.match(report.markdown, /# Phase 1 Local Validation Evidence/u);
  assert.match(report.markdown, /Local HTTP evidence status: pass/u);
  assert.doesNotMatch(report.markdown, /Overall status:/u);
  assert.match(report.markdown, /## Codex-owned local validation evidence/u);
  assert.match(report.markdown, /## User\/operator-owned live Swiggy validation evidence/u);
  assert.match(
    report.markdown,
    /Do not include tokens, cookies, auth codes, callback state, provider response bodies, ciphertext, database URLs, Redis URLs, or sensitive screenshots exposing callback URLs, auth codes, state, cookies, provider data, tenant\/user identifiers, account identifiers, tokens, secrets, or other sensitive runtime details\./u,
  );
  assert.match(report.markdown, /Local MCP smoke/u);
  assert.doesNotThrow(() => assertNoSensitiveEvidence(report));
});

test('builds sanitized local command evidence rows for the release gate', () => {
  const report = buildPhase1LocalValidationReport({
    now: () => new Date('2026-05-10T10:00:00.000Z'),
    checks: [
      { id: 'api_health', label: 'API health', status: 'pass', evidence: 'HTTP 200' },
      { id: 'web_connectors', label: 'Web connectors', status: 'pass', evidence: 'HTTP 200' },
      {
        id: 'mcp_oauth_authorization_metadata',
        label: 'MCP OAuth authorization metadata',
        status: 'pass',
        evidence: 'HTTP 200',
      },
      {
        id: 'mcp_protected_resource_metadata',
        label: 'MCP protected resource metadata',
        status: 'pass',
        evidence: 'HTTP 200',
      },
    ],
  });

  assert.match(report.markdown, /Local HTTP evidence status: pass/u);
  assert.match(report.markdown, /Local command evidence status: pending/u);
  assert.match(report.markdown, /## Codex-owned local command evidence/u);
  assert.match(report.markdown, /\| pnpm smoke:local \| pending \| Caller-supplied local command evidence pending \|/u);
  assert.match(
    report.markdown,
    /\| pnpm --filter @pine-connect\/config test -- src\/__tests__\/config-schema\.test\.ts \| pending \| Caller-supplied local command evidence pending \|/u,
  );
  assert.match(
    report.markdown,
    /\| pnpm --filter @pine-connect\/router test -- src\/__tests__\/runtime-policy-service\.test\.ts \| pending \| Caller-supplied local command evidence pending \|/u,
  );
  assert.match(
    report.markdown,
    /\| pnpm --filter @pine-connect\/docs typecheck && pnpm --filter @pine-connect\/docs build \| pending \| Caller-supplied local command evidence pending \|/u,
  );
  assert.match(
    report.markdown,
    /Live Swiggy status: pending user\/operator-owned approved credentials, OTP flow, callback allow-list, and sanitized runtime evidence\./u,
  );
});

test('builder accepts caller-supplied sanitized local command evidence', () => {
  const report = buildPhase1LocalValidationReport({
    now: () => new Date('2026-05-10T10:00:00.000Z'),
    checks: [{ id: 'api_health', label: 'API health', status: 'pass', evidence: 'HTTP 200' }],
    commandChecks: [
      {
        id: 'local_smoke',
        label: 'pnpm smoke:local',
        status: 'pass',
        evidence: 'Completed locally with fixture provider',
      },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(report.markdown, /Local command evidence status: pass/u);
  assert.match(
    report.markdown,
    /\| pnpm smoke:local \| pass \| Completed locally with fixture provider \|/u,
  );
});

test('runner writes caller-supplied sanitized local command evidence from env JSON', async () => {
  let writtenMarkdown = '';
  const commandChecks = [
    {
      id: 'local_smoke',
      label: 'pnpm smoke:local',
      status: 'pass',
      evidence: 'Pine Connect local E2E smoke passed',
    },
    {
      id: 'docs_build',
      label: 'pnpm --filter @pine-connect/docs build',
      status: 'pass',
      evidence: 'Docs build exited 0',
    },
  ];
  const report = await runPhase1LocalValidationReport({
    env: {
      API_PUBLIC_URL: 'http://api.test',
      APP_BASE_URL: 'http://app.test',
      PHASE1_LOCAL_COMMAND_CHECKS_JSON: JSON.stringify(commandChecks),
    },
    fetchImpl: async () => ({ ok: true, status: 200 }),
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.commandStatus, 'pass');
  assert.match(writtenMarkdown, /Local command evidence status: pass/u);
  assert.match(
    writtenMarkdown,
    /\| pnpm smoke:local \| pass \| Pine Connect local E2E smoke passed \|/u,
  );
  assert.match(
    writtenMarkdown,
    /\| pnpm --filter @pine-connect\/docs build \| pass \| Docs build exited 0 \|/u,
  );
});

test('runner rejects invalid local command evidence env JSON without echoing the value', async () => {
  await assert.rejects(
    () =>
      runPhase1LocalValidationReport({
        env: {
          API_PUBLIC_URL: 'http://api.test',
          APP_BASE_URL: 'http://app.test',
          PHASE1_LOCAL_COMMAND_CHECKS_JSON: '{bad',
        },
        fetchImpl: async () => ({ ok: true, status: 200 }),
        fileSystem: {
          mkdir: async () => undefined,
          writeFile: async () => undefined,
        },
        logger: { log: () => undefined },
      }),
    /PHASE1_LOCAL_COMMAND_CHECKS_JSON must be a JSON array/u,
  );
});

test('builder rejects provider response text in local command evidence before returning markdown', () => {
  let report;

  assert.throws(
    () => {
      report = buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [{ id: 'api_health', label: 'API health', status: 'pass', evidence: 'HTTP 200' }],
        commandChecks: [
          {
            id: 'local_smoke',
            label: 'pnpm smoke:local',
            status: 'pass',
            evidence: 'provider response body included in command output',
          },
        ],
      });
    },
    /sensitive evidence/i,
  );
  assert.equal(report, undefined);
});

test('builder rejects provider response text in every rendered field before returning markdown', () => {
  for (const sensitiveText of [
    'provider response body included',
    'provider response returned raw JSON',
  ]) {
    for (const field of ['id', 'label', 'status', 'evidence']) {
      let report;

      assert.throws(
        () => {
          report = buildPhase1LocalValidationReport({
            now: () => new Date('2026-05-10T10:00:00.000Z'),
            checks: [
              {
                id: field === 'id' ? sensitiveText : 'provider_probe',
                label: field === 'label' ? sensitiveText : 'Provider probe',
                status: field === 'status' ? sensitiveText : 'pass',
                evidence: field === 'evidence' ? sensitiveText : 'HTTP 200',
              },
            ],
          });
        },
        /sensitive evidence/i,
      );
      assert.equal(report, undefined);
    }
  }
});

test('builder rejects database URL evidence before returning markdown', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'database_probe',
            label: 'Database probe',
            status: 'pass',
            evidence: 'postgres://user:pass@example/db',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder rejects sensitive rendered labels before returning markdown', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'oauth_callback',
            label: 'OAuth callback state=opaque',
            status: 'pass',
            evidence: 'HTTP 200',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder allows safe local validation labels', () => {
  for (const [id, label] of [
    ['mcp_oauth_authorization_metadata', 'MCP OAuth authorization metadata'],
    ['mcp_protected_resource_metadata', 'MCP protected resource metadata'],
    ['customer_portal_connectors', 'Customer portal connectors'],
  ]) {
    assert.doesNotThrow(() =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id,
            label,
            status: 'pass',
            evidence: 'HTTP 200',
          },
        ],
      }),
    );
  }
});

test('rejects sensitive evidence text', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'bad',
            label: 'Bad evidence',
            status: 'pass',
            evidence: 'authorization code raw-code-value',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder rejects Basic authorization header evidence before returning markdown', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'auth_header_probe',
            label: 'Auth header probe',
            status: 'pass',
            evidence: 'Authorization: Basic abc',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder rejects x-api-key header evidence before returning markdown', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'api_key_header_probe',
            label: 'API key header probe',
            status: 'pass',
            evidence: 'x-api-key: abc',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder rejects tenant identifiers in rendered check id or label', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'tenant_id=tenant-1',
            label: 'Tenant probe',
            status: 'pass',
            evidence: 'HTTP 200',
          },
        ],
      }),
    /sensitive evidence/i,
  );
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'tenant_probe',
            label: 'Tenant probe tenant_id=tenant-1',
            status: 'pass',
            evidence: 'HTTP 200',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('builder rejects tenant identifiers in every rendered check field', () => {
  for (const field of ['id', 'label', 'status', 'evidence']) {
    assert.throws(
      () =>
        buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: field === 'id' ? 'tenant_id=tenant-1' : 'tenant_probe',
              label: field === 'label' ? 'tenant_id=tenant-1' : 'Tenant probe',
              status: field === 'status' ? 'tenant_id=tenant-1' : 'pass',
              evidence: field === 'evidence' ? 'tenant_id=tenant-1' : 'HTTP 200',
            },
          ],
        }),
      /sensitive evidence/i,
    );
  }
});

test('builder rejects user account and client identifiers in evidence', () => {
  for (const evidence of ['user_id=user-1', 'account_id=acct-1', 'client_id=client-1']) {
    assert.throws(
      () =>
        buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'identifier_probe',
              label: 'Identifier probe',
              status: 'pass',
              evidence,
            },
          ],
        }),
      /sensitive evidence/i,
    );
  }
});

test('builder rejects JSON-like identifier keys before returning markdown', () => {
  for (const evidence of [
    '{"tenant_id":"tenant-1"}',
    '{"user_id":"user-1"}',
    '{"account_id":"acct-1"}',
    '{"client_id":"client-1"}',
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'identifier_probe',
              label: 'Identifier probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects colon-delimited identifier keys before returning markdown', () => {
  for (const evidence of [
    'tenant_id: tenant-1',
    'user_id: user-1',
    'account_id: acct-1',
    'client_id: client-1',
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'identifier_probe',
              label: 'Identifier probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects x-api-key variants before returning markdown', () => {
  for (const evidence of ['{"x-api-key":"abc"}', 'x-api-key = abc']) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'api_key_probe',
              label: 'API key probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects sensitive assignment keys before returning markdown', () => {
  for (const evidence of [
    '{"api_key":"abc"}',
    'api_key: abc',
    '{"password":"abc"}',
    'password: abc',
    '{"code":"abc"}',
    'code: abc',
    '{"state":"abc"}',
    'state: abc',
    '{"session":"abc"}',
    'session: abc',
    '{"access_token":"abc"}',
    'access_token: abc',
    '{"refresh_token":"abc"}',
    'refresh_token: abc',
    '{"auth_code":"abc"}',
    'auth_code: abc',
    '{"callback_state":"abc"}',
    'callback_state: abc',
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'assignment_probe',
              label: 'Assignment probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects common JSON and camelCase sensitive assignment variants', () => {
  for (const evidence of [
    '{"authorization_code":"abc"}',
    'authorization_code: abc',
    '{"callbackState":"abc"}',
    'callbackState: abc',
    '{"apiKey":"abc"}',
    'apiKey: abc',
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'assignment_variant_probe',
              label: 'Assignment variant probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects free-text sensitive key values before returning markdown', () => {
  for (const evidence of ['apiKey abc', 'authorizationCode abc', 'callbackState abc', 'password abc']) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'free_text_value_probe',
              label: 'Free-text value probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('builder rejects space-separated sensitive key values before returning markdown', () => {
  for (const evidence of [
    'api key abc',
    'tenant id tenant-1',
    'user id user-1',
    'account id acct-1',
    'client id client-1',
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase1LocalValidationReport({
          now: () => new Date('2026-05-10T10:00:00.000Z'),
          checks: [
            {
              id: 'space_separated_sensitive_key_probe',
              label: 'Space-separated sensitive key probe',
              status: 'pass',
              evidence,
            },
          ],
        });
      },
      /sensitive evidence/i,
    );
    assert.equal(report, undefined);
  }
});

test('rejects OAuth callback query evidence values', () => {
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'oauth_callback',
            label: 'OAuth callback',
            status: 'pass',
            evidence: 'OAuth callback returned code=abc123',
          },
        ],
      }),
    /sensitive evidence/i,
  );
  assert.throws(
    () =>
      buildPhase1LocalValidationReport({
        now: () => new Date('2026-05-10T10:00:00.000Z'),
        checks: [
          {
            id: 'oauth_callback',
            label: 'OAuth callback',
            status: 'pass',
            evidence: 'OAuth callback returned state=opaque123',
          },
        ],
      }),
    /sensitive evidence/i,
  );
});

test('formats sensitive validation errors without raw evidence text', () => {
  const message = formatSafePhase1ValidationError(
    new Error('Failed to parse URL from http://[bad?token=abc/health'),
  );

  assert.equal(message, 'Phase 1 local validation failed. Check local service URLs and runtime status.');
  assert.equal(message.includes('token=abc'), false);
  assert.equal(message.includes('http://[bad'), false);
});

test('formats URL-shaped validation errors without raw query secrets', () => {
  const message = formatSafePhase1ValidationError(
    new Error('Failed to parse URL from http://[bad?api_key=abc/health'),
  );

  assert.equal(message, 'Phase 1 local validation failed. Check local service URLs and runtime status.');
  assert.equal(message.includes('api_key'), false);
  assert.equal(message.includes('abc'), false);
});

test('formats URL-shaped validation errors without raw password or userinfo text', () => {
  const passwordMessage = formatSafePhase1ValidationError(
    new Error('Failed to parse URL from http://[bad?password=abc/health'),
  );
  const userinfoMessage = formatSafePhase1ValidationError(
    new Error('Failed to parse URL from https://user:abc@example.test/health'),
  );

  assert.equal(
    passwordMessage,
    'Phase 1 local validation failed. Check local service URLs and runtime status.',
  );
  assert.equal(passwordMessage.includes('password'), false);
  assert.equal(passwordMessage.includes('abc'), false);
  assert.equal(
    userinfoMessage,
    'Phase 1 local validation failed. Check local service URLs and runtime status.',
  );
  assert.equal(userinfoMessage.includes('user:abc'), false);
  assert.equal(userinfoMessage.includes('example.test'), false);
});
