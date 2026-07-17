import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {
  assertNoSensitivePhase3GuardrailEvidence,
  buildPhase3ProductionGuardrailsReport,
  formatSafePhase3GuardrailError,
  readInsecureProductionEndpoints,
  runPhase3ProductionGuardrailsReport,
} from './phase-3-production-guardrails-report.mjs';

test('blocks release evidence when production no-auth endpoints exist', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [
      {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'prod',
        authType: 'none',
        status: 'active',
      },
    ],
    commandChecks: [
      {
        id: 'runtime_policy_prod_no_auth',
        label: 'Runtime production no-auth block',
        status: 'pass',
        evidence: 'Runtime policy tests passed',
      },
    ],
  });

  assert.equal(report.status, 'blocked');
  assert.match(report.markdown, /Phase 3 production guardrail status: blocked/u);
  assert.match(report.markdown, /pinecommerce/u);
  assert.match(report.markdown, /swiggy-mock/u);
  assert.doesNotMatch(report.markdown, /endpoint_url|endpointUrl|auth_config_ref|authConfigRef/u);
  assert.deepEqual(Object.keys(report.insecureProductionEndpoints[0]).sort(), [
    'authType',
    'environment',
    'mcpServerSlug',
    'providerSlug',
    'status',
  ]);
  assert.doesNotThrow(() => assertNoSensitivePhase3GuardrailEvidence(report));
});

for (const unsafeEndpointField of ['endpoint_url', 'auth_config_ref']) {
  test(`rejects endpoint rows containing unsafe ${unsafeEndpointField} before markdown is returned`, () => {
    let report;

    assert.throws(() => {
      report = buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'prod',
            authType: 'none',
            status: 'active',
            [unsafeEndpointField]: 'unsafe-field-value',
          },
        ],
        commandChecks: [
          {
            id: 'runtime_policy_prod_no_auth',
            label: 'Runtime production no-auth block',
            status: 'pass',
            evidence: 'Runtime policy tests passed',
          },
        ],
      });
    }, /sensitive phase 3 production guardrail evidence/i);
    assert.equal(report, undefined);
  });
}

test('passes release evidence when no insecure production endpoints exist and command checks pass', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [],
    commandChecks: [
      {
        id: 'runtime_policy_prod_no_auth',
        label: 'Runtime production no-auth block',
        status: 'pass',
        evidence: 'Runtime policy tests passed',
      },
      {
        id: 'admin_write_prod_no_auth',
        label: 'Admin production no-auth write block',
        status: 'pass',
        evidence: 'Admin mutation tests passed',
      },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.registryScanStatus, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(report.markdown, /No production no-auth endpoints detected/u);
});

test('blocks release evidence when no command checks are provided', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [],
    commandChecks: [],
  });

  assert.equal(report.status, 'blocked');
  assert.equal(report.registryScanStatus, 'pass');
  assert.equal(report.commandStatus, 'blocked');
  assert.equal(report.commandChecks.length, 1);
  assert.equal(report.commandChecks[0].status, 'blocked');
  assert.match(
    report.commandChecks[0].evidence,
    /No Phase 3 production guardrail command evidence/u,
  );
  assert.match(report.markdown, /Phase 3 production guardrail command evidence status: blocked/u);
});

test('blocks release evidence when any command check has not passed', () => {
  const report = buildPhase3ProductionGuardrailsReport({
    now: () => new Date('2026-05-11T12:00:00.000Z'),
    insecureProductionEndpoints: [],
    commandChecks: [
      {
        id: 'runtime_policy_prod_no_auth',
        label: 'Runtime production no-auth block',
        status: 'blocked',
        evidence: 'Runtime policy tests failed',
      },
    ],
  });

  assert.equal(report.status, 'blocked');
  assert.equal(report.commandStatus, 'blocked');
  assert.match(
    report.markdown,
    /\| Runtime production no-auth block \| blocked \| Runtime policy tests failed \|/u,
  );
});

test('rejects sensitive command evidence before markdown is returned', () => {
  assert.throws(
    () =>
      buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [],
        commandChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: 'postgres://user:pass@example/db token=raw-token',
          },
        ],
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );
});

test('rejects plain endpoint URL command evidence before markdown is returned', () => {
  let report;

  assert.throws(() => {
    report = buildPhase3ProductionGuardrailsReport({
      insecureProductionEndpoints: [],
      commandChecks: [
        {
          id: 'unsafe',
          label: 'Unsafe evidence',
          status: 'pass',
          evidence: 'Provider endpoint https://mcp.swiggy.example/mcp was checked',
        },
      ],
    });
  }, /sensitive phase 3 production guardrail evidence/i);
  assert.equal(report, undefined);
});

for (const sensitiveEvidence of [
  'https://FAKE_STRIPE_TEST_KEY_123@example.com/path',
  'http://user@example.com/path',
]) {
  test(`rejects command evidence containing userinfo URL ${sensitiveEvidence} before markdown is returned`, () => {
    let report;

    assert.throws(() => {
      report = buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [],
        commandChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: sensitiveEvidence,
          },
        ],
      });
    }, /sensitive phase 3 production guardrail evidence/i);
    assert.equal(report, undefined);
  });
}

for (const sensitiveEvidence of [
  'postgres://:pass@db.example/mcp_nexus',
  'mysql://user:pass@db.example/mcp_nexus',
  'redis://:pass@cache.example/0',
  'rediss://:pass@cache.example/0',
]) {
  test(`rejects DB or credentialed command evidence containing ${sensitiveEvidence} before markdown is returned`, () => {
    let report;

    assert.throws(() => {
      report = buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [],
        commandChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: sensitiveEvidence,
          },
        ],
      });
    }, /sensitive phase 3 production guardrail evidence/i);
    assert.equal(report, undefined);
  });
}

for (const sensitiveEvidence of [
  'Authorization: Basic dXNlcjpwYXNz',
  'Authorization Basic dXNlcjpwYXNz',
  'Authorization Bearer abc.def.ghi',
  '{"Authorization":"Basic dXNlcjpwYXNz"}',
  '{"authorization":"basic dXNlcjpwYXNz"}',
  'Authorization=Basic dXNlcjpwYXNz',
  'x-api-key: abc123',
  'secret=abc123',
  'id_token=abc.def.ghi',
]) {
  test(`rejects sensitive command evidence containing ${sensitiveEvidence}`, () => {
    let report;

    assert.throws(() => {
      report = buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [],
        commandChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: sensitiveEvidence,
          },
        ],
      });
    }, /sensitive phase 3 production guardrail evidence/i);
    assert.equal(report, undefined);
  });
}

test('runner rejects PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON command evidence containing newly blocked credential forms before writing', async () => {
  const sensitiveEvidenceValues = [
    'Authorization: Basic dXNlcjpwYXNz',
    'Authorization Basic dXNlcjpwYXNz',
    'Authorization Bearer abc.def.ghi',
    'x-api-key: abc123',
    'secret=abc123',
    'id_token=abc.def.ghi',
  ];
  const writes = [];
  const logs = [];

  await assert.rejects(
    () =>
      runPhase3ProductionGuardrailsReport({
        env: {
          PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify(
            sensitiveEvidenceValues.map((evidence, index) => ({
              id: `unsafe_${index}`,
              label: `Unsafe evidence ${index}`,
              status: 'pass',
              evidence,
            })),
          ),
        },
        pgModule: {
          Client: class {
            constructor() {
              throw new Error('pg client must not be created without DATABASE_URL');
            }
          },
        },
        sourceRoot: '/repo',
        fileSystem: {
          mkdir: async () => undefined,
          writeFile: async (_outputPath, contents) => {
            writes.push(contents);
          },
        },
        logger: { log: (message) => logs.push(message) },
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );

  assert.deepEqual(writes, []);
  assert.equal(logs.length, 0);
});

test('runner rejects env command evidence containing a userinfo URL before writing', async () => {
  const writes = [];
  const logs = [];

  await assert.rejects(
    () =>
      runPhase3ProductionGuardrailsReport({
        env: {
          PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
            {
              id: 'unsafe_userinfo_url',
              label: 'Unsafe userinfo URL evidence',
              status: 'pass',
              evidence: 'https://FAKE_STRIPE_TEST_KEY_123@example.com/path',
            },
          ]),
        },
        pgModule: {
          Client: class {
            constructor() {
              throw new Error('pg client must not be created without DATABASE_URL');
            }
          },
        },
        sourceRoot: '/repo',
        fileSystem: {
          mkdir: async () => undefined,
          writeFile: async (_outputPath, contents) => {
            writes.push(contents);
          },
        },
        logger: { log: (message) => logs.push(message) },
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );

  assert.deepEqual(writes, []);
  assert.equal(logs.length, 0);
});

test('runner rejects env command evidence containing credentialed DB URLs before writing', async () => {
  const writes = [];
  const logs = [];

  await assert.rejects(
    () =>
      runPhase3ProductionGuardrailsReport({
        env: {
          PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
            {
              id: 'unsafe_db_url',
              label: 'Unsafe DB URL evidence',
              status: 'pass',
              evidence: 'mysql://user:pass@db.example/mcp_nexus',
            },
          ]),
        },
        pgModule: {
          Client: class {
            constructor() {
              throw new Error('pg client must not be created without DATABASE_URL');
            }
          },
        },
        sourceRoot: '/repo',
        fileSystem: {
          mkdir: async () => undefined,
          writeFile: async (_outputPath, contents) => {
            writes.push(contents);
          },
        },
        logger: { log: (message) => logs.push(message) },
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );

  assert.deepEqual(writes, []);
  assert.equal(logs.length, 0);
});

test('rejects sensitive safe-field endpoint values before markdown is returned', () => {
  assert.throws(
    () =>
      buildPhase3ProductionGuardrailsReport({
        insecureProductionEndpoints: [
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'prod',
            authType: 'none',
            status: 'token=unsafe',
          },
        ],
        commandChecks: [],
      }),
    /sensitive phase 3 production guardrail evidence/i,
  );
});

test('formats all errors without leaking unsafe content', () => {
  assert.equal(
    formatSafePhase3GuardrailError(
      new Error('database failed at postgres://user:pass@example/db token=raw-token'),
    ),
    'Phase 3 production guardrail validation failed. Check sanitized release-gate logs.',
  );
  assert.equal(
    formatSafePhase3GuardrailError(new Error('safe-but-internal implementation detail')),
    'Phase 3 production guardrail validation failed. Check sanitized release-gate logs.',
  );
});

test('reads insecure production endpoints without selecting sensitive endpoint columns', async () => {
  const calls = [];
  let connected = false;
  let ended = false;
  class FakeClient {
    constructor(options) {
      assert.deepEqual(options, { connectionString: 'postgres://user:pass@db.example/mcp_nexus' });
    }

    async connect() {
      connected = true;
    }

    async query(text, values) {
      calls.push({ text, values });
      return {
        rows: [
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'prod',
            authType: 'none',
            status: 'active',
          },
        ],
      };
    }

    async end() {
      ended = true;
    }
  }

  const rows = await readInsecureProductionEndpoints({
    databaseUrl: 'postgres://user:pass@db.example/mcp_nexus',
    pgModule: { Client: FakeClient },
  });

  assert.equal(connected, true);
  assert.equal(ended, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /\bfrom\s+mcp_endpoints\b/iu);
  assert.match(calls[0].text, /\bjoin\s+mcp_servers\b/iu);
  assert.match(calls[0].text, /\bjoin\s+providers\b/iu);
  assert.doesNotMatch(calls[0].text, /endpoint_url|auth_config_ref/iu);
  assert.deepEqual(calls[0].values, ['prod', 'none']);
  assert.deepEqual(rows, [
    {
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'prod',
      authType: 'none',
      status: 'active',
    },
  ]);
});

for (const unsafeEndpointField of ['endpoint_url', 'auth_config_ref']) {
  test(`runner rejects DB rows containing unsafe ${unsafeEndpointField} before writing evidence`, async () => {
    let writeCount = 0;
    class FakeClient {
      async connect() {}

      async query() {
        return {
          rows: [
            {
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'swiggy-mock',
              environment: 'prod',
              authType: 'none',
              status: 'active',
              [unsafeEndpointField]: 'unsafe-field-value',
            },
          ],
        };
      }

      async end() {}
    }

    await assert.rejects(
      () =>
        runPhase3ProductionGuardrailsReport({
          env: {
            DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus',
            PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
              {
                id: 'runtime_policy_prod_no_auth',
                label: 'Runtime production no-auth block',
                status: 'pass',
                evidence: 'Runtime policy tests passed',
              },
            ]),
          },
          pgModule: { Client: FakeClient },
          sourceRoot: '/repo',
          fileSystem: {
            mkdir: async () => undefined,
            writeFile: async () => {
              writeCount += 1;
            },
          },
          logger: { log: () => undefined },
        }),
      /sensitive phase 3 production guardrail evidence/i,
    );

    assert.equal(writeCount, 0);
  });
}

test('runner returns blocked evidence without reading the database when DATABASE_URL is absent', async () => {
  let writtenMarkdown = '';
  const logs = [];
  const report = await runPhase3ProductionGuardrailsReport({
    env: {
      PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
        {
          id: 'runtime_policy_prod_no_auth',
          label: 'Runtime production no-auth block',
          status: 'pass',
          evidence: 'Runtime policy tests passed',
        },
      ]),
    },
    pgModule: {
      Client: class {
        constructor() {
          throw new Error('pg client must not be created without DATABASE_URL');
        }
      },
    },
    sourceRoot: '/repo',
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
    },
    logger: { log: (message) => logs.push(message) },
  });

  assert.equal(report.status, 'blocked');
  assert.equal(
    report.registryScan.evidence,
    'DATABASE_URL was not provided to scan production registry state.',
  );
  assert.match(
    writtenMarkdown,
    /DATABASE_URL was not provided to scan production registry state\./u,
  );
  assert.doesNotThrow(() => assertNoSensitivePhase3GuardrailEvidence(report));
  assert.equal(
    logs.some((message) => /postgres:\/\//iu.test(message)),
    false,
  );
});

test('runner scans the database and writes blocked sanitized evidence when unsafe rows exist', async () => {
  let writtenMarkdown = '';
  class FakeClient {
    async connect() {}

    async query() {
      return {
        rows: [
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'prod',
            authType: 'none',
            status: 'active',
          },
        ],
      };
    }

    async end() {}
  }

  const report = await runPhase3ProductionGuardrailsReport({
    env: {
      DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus',
      PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
        {
          id: 'runtime_policy_prod_no_auth',
          label: 'Runtime production no-auth block',
          status: 'pass',
          evidence: 'Runtime policy tests passed',
        },
      ]),
    },
    pgModule: { Client: FakeClient },
    sourceRoot: '/repo',
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.status, 'blocked');
  assert.match(writtenMarkdown, /pinecommerce/u);
  assert.match(writtenMarkdown, /swiggy-mock/u);
  assert.doesNotMatch(
    writtenMarkdown,
    /postgres:\/\/|endpoint_url|auth_config_ref|code=unsafe|provider-auth-config:unsafe/u,
  );
});

test('runner blocks evidence when database scan passes but env command checks are empty', async () => {
  let writtenMarkdown = '';
  class FakeClient {
    async connect() {}

    async query() {
      return { rows: [] };
    }

    async end() {}
  }

  const report = await runPhase3ProductionGuardrailsReport({
    env: {
      DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus',
      PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([]),
    },
    pgModule: { Client: FakeClient },
    sourceRoot: '/repo',
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
    },
    logger: { log: () => undefined },
  });

  assert.notEqual(report.status, 'pass');
  assert.equal(report.status, 'blocked');
  assert.equal(report.registryScanStatus, 'pass');
  assert.equal(report.commandStatus, 'blocked');
  assert.match(writtenMarkdown, /Phase 3 production guardrail status: blocked/u);
  assert.match(writtenMarkdown, /Phase 3 production guardrail command evidence status: blocked/u);
  assert.match(
    writtenMarkdown,
    /\| Phase 3 production guardrail command evidence \| blocked \| No Phase 3 production guardrail command evidence was provided\. \|/u,
  );
});

test('runner rejects sensitive DB safe-field values before writing evidence', async () => {
  let writeCount = 0;
  class FakeClient {
    async connect() {}

    async query() {
      return {
        rows: [
          {
            providerSlug: 'secret=abc123',
            mcpServerSlug: 'swiggy-mock',
            environment: 'prod',
            authType: 'none',
            status: 'Authorization: Basic dXNlcjpwYXNz',
          },
        ],
      };
    }

    async end() {}
  }

  await assert.rejects(
    () =>
      runPhase3ProductionGuardrailsReport({
        env: {
          DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus',
          PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON: JSON.stringify([
            {
              id: 'runtime_policy_prod_no_auth',
              label: 'Runtime production no-auth block',
              status: 'pass',
              evidence: 'Runtime policy tests passed',
            },
          ]),
        },
        pgModule: { Client: FakeClient },
        sourceRoot: '/repo',
        fileSystem: {
          mkdir: async () => undefined,
          writeFile: async () => {
            writeCount += 1;
          },
        },
        logger: { log: () => undefined },
      }),
    (error) => {
      assert.equal(
        formatSafePhase3GuardrailError(error),
        'Phase 3 production guardrail validation failed. Check sanitized release-gate logs.',
      );
      return true;
    },
  );
  assert.equal(writeCount, 0);
});

test('package.json exposes the phase 3 production guardrail smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase3:guardrails'],
    'node scripts/smoke/phase-3-production-guardrails-report.mjs',
  );
});
