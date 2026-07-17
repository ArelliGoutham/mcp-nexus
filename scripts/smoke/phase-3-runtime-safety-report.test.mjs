import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {
  assertNoSensitivePhase3RuntimeSafetyEvidence,
  buildPhase3RuntimeSafetyReport,
  runPhase3RuntimeSafetyReport,
  simulateRuntimeSafetyDenial,
} from './phase-3-runtime-safety-report.mjs';

test('simulated kill-switch denial happens before fake provider client call', async () => {
  const downstreamCalls = [];

  const check = await simulateRuntimeSafetyDenial({
    name: 'kill-switch-denies-before-downstream-mcp',
    reason: 'emergency_kill_switch_active',
    providerClient: async () => {
      downstreamCalls.push('called');
      return { unsafe: 'raw provider payload token=unsafe' };
    },
  });

  assert.equal(check.status, 'pass');
  assert.equal(check.reason, 'emergency_kill_switch_active');
  assert.equal(check.downstreamMcpCalls, 0);
  assert.deepEqual(downstreamCalls, []);
});

test('simulated rate-limit denial happens before fake provider client call', async () => {
  const downstreamCalls = [];

  const check = await simulateRuntimeSafetyDenial({
    name: 'rate-limit-denies-before-downstream-mcp',
    reason: 'rate_limit_exceeded',
    providerClient: async () => {
      downstreamCalls.push('called');
      return { unsafe: 'raw provider payload token=unsafe' };
    },
  });

  assert.equal(check.status, 'pass');
  assert.equal(check.reason, 'rate_limit_exceeded');
  assert.equal(check.downstreamMcpCalls, 0);
  assert.deepEqual(downstreamCalls, []);
});

test('builds deterministic local runtime safety release-gate JSON evidence', async () => {
  const report = await buildPhase3RuntimeSafetyReport({
    env: { MCP_NEXUS_ENV: 'local' },
  });

  assert.deepEqual(report, {
    slice: '31',
    status: 'pass',
    mode: 'local-fake',
    checks: [
      {
        name: 'kill-switch-denies-before-downstream-mcp',
        status: 'pass',
        reason: 'emergency_kill_switch_active',
        downstreamMcpCalls: 0,
      },
      {
        name: 'rate-limit-denies-before-downstream-mcp',
        status: 'pass',
        reason: 'rate_limit_exceeded',
        downstreamMcpCalls: 0,
      },
      {
        name: 'production-runtime-safety-config-present',
        status: 'pass',
        reason: 'not_production',
      },
      {
        name: 'postgres-runtime-safety-config-scan',
        status: 'pass',
        reason: 'explicit_scan_not_requested',
      },
    ],
  });
});

test('report fails if production runtime safety config is missing', async () => {
  const report = await buildPhase3RuntimeSafetyReport({
    env: { MCP_NEXUS_ENV: 'prod' },
  });

  assert.equal(report.status, 'fail');
  assert.deepEqual(report.checks.at(2), {
    name: 'production-runtime-safety-config-present',
    status: 'fail',
    reason: 'production_runtime_safety_config_missing',
  });
  assert.doesNotMatch(JSON.stringify(report), /DATABASE_URL|REDIS_URL|postgres:\/\/|redis:\/\//u);
});

test('explicit PostgreSQL scan fails when required production runtime safety rows are missing', async () => {
  for (const queryResults of [
    [{ rowCount: 0, rows: [] }, { rowCount: 1, rows: [{ '?column?': 1 }] }],
    [{ rowCount: 1, rows: [{ '?column?': 1 }] }, { rowCount: 0, rows: [] }],
  ]) {
    const report = await buildPhase3RuntimeSafetyReport({
      env: buildProductionPostgresScanEnv(),
      pgModule: buildFakePgModule(queryResults),
    });

    assert.equal(report.status, 'fail');
    assert.deepEqual(report.checks.at(3), {
      name: 'postgres-runtime-safety-config-scan',
      status: 'fail',
      reason: 'postgres_scan_failed',
    });
    assert.doesNotMatch(JSON.stringify(report), /postgres:\/\/user:pass@db\.example\/mcp_nexus/u);
  }
});

test('explicit PostgreSQL scan passes when required production runtime safety rows are present', async () => {
  const report = await buildPhase3RuntimeSafetyReport({
    env: buildProductionPostgresScanEnv(),
    pgModule: buildFakePgModule([
      { rowCount: 1, rows: [{ '?column?': 1 }] },
      { rowCount: 1, rows: [{ '?column?': 1 }] },
    ]),
  });

  assert.equal(report.status, 'pass');
  assert.deepEqual(report.checks.at(3), {
    name: 'postgres-runtime-safety-config-scan',
    status: 'pass',
    reason: 'postgres_scan_passed',
  });
  assert.doesNotMatch(JSON.stringify(report), /postgres:\/\/user:pass@db\.example\/mcp_nexus/u);
});

test('explicit PostgreSQL scan connection and query errors fail with sanitized evidence', async () => {
  for (const pgModule of [
    buildFakePgModule([], { connectError: new Error('postgres://user:pass@db.example/mcp_nexus') }),
    buildFakePgModule([], { queryError: new Error('DATABASE_URL=postgres://user:pass@db.example/mcp_nexus') }),
  ]) {
    const report = await buildPhase3RuntimeSafetyReport({
      env: buildProductionPostgresScanEnv(),
      pgModule,
    });

    assert.equal(report.status, 'fail');
    assert.deepEqual(report.checks.at(3), {
      name: 'postgres-runtime-safety-config-scan',
      status: 'fail',
      reason: 'postgres_scan_failed',
    });
    assert.doesNotMatch(JSON.stringify(report), /DATABASE_URL|postgres:\/\/user:pass@db\.example\/mcp_nexus/u);
  }
});

test('report output excludes sensitive runtime values and unsafe references', async () => {
  const logs = [];

  const report = await runPhase3RuntimeSafetyReport({
    env: {
      MCP_NEXUS_ENV: 'local',
      DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus?sslmode=require',
      REDIS_URL: 'redis://:pass@cache.example:6379/0',
      AUTH_CONFIG_REF: 'provider-auth-config:unsafe',
      PROVIDER_ENDPOINT_URL: 'https://mcp.example.test/tool?token=unsafe',
      PROVIDER_TOKEN: 'raw-token',
      RAW_PROVIDER_PAYLOAD: '{"token":"unsafe","nested":{"secret":"value"}}',
    },
    logger: { log: (message) => logs.push(message) },
  });
  const output = logs.join('\n');

  assert.equal(report.status, 'pass');
  assert.doesNotThrow(() => assertNoSensitivePhase3RuntimeSafetyEvidence(report));
  assert.doesNotMatch(output, /raw-token|raw provider payload|RAW_PROVIDER_PAYLOAD/iu);
  assert.doesNotMatch(output, /https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu);
  assert.doesNotMatch(output, /postgres(?:ql)?:\/\/|redis(?:s)?:\/\//iu);
  assert.doesNotMatch(output, /AUTH_CONFIG_REF|auth_config_ref|authConfigRef|provider-auth-config/iu);
});

test('rejects sensitive evidence before JSON output is returned', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase3RuntimeSafetyEvidence({
        slice: '31',
        checks: [
          {
            name: 'unsafe',
            status: 'pass',
            reason: 'https://mcp.example.test/tool?token=unsafe',
          },
        ],
      }),
    /sensitive phase 3 runtime safety evidence/i,
  );
});

test('package.json exposes the phase 3 runtime safety smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase3:runtime-safety'],
    'node scripts/smoke/phase-3-runtime-safety-report.mjs',
  );
});

function buildProductionPostgresScanEnv() {
  return {
    MCP_NEXUS_ENV: 'prod',
    RUNTIME_SAFETY_POLICY_SOURCE: 'database',
    RUNTIME_SAFETY_COUNTER_ADAPTER: 'redis',
    RUNTIME_SAFETY_REPORT_POSTGRES_SCAN: '1',
    DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus',
    REDIS_URL: 'redis://cache.example:6379/0',
  };
}

function buildFakePgModule(queryResults, { connectError, queryError } = {}) {
  return {
    Client: class FakePgClient {
      async connect() {
        if (connectError) {
          throw connectError;
        }
      }

      async query() {
        if (queryError) {
          throw queryError;
        }

        return queryResults.shift() ?? { rowCount: 0, rows: [] };
      }

      async end() {}
    },
  };
}
