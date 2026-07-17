import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

test('builds deterministic immutable audit and alerting evidence', async () => {
  const { buildPhase3AuditAlertingReport } = await import(
    `./phase-3-audit-alerting-report.mjs?report=${Date.now()}`
  );

  const report = await buildPhase3AuditAlertingReport({
    now: () => new Date('2026-05-13T12:00:00.000Z'),
  });

  assert.equal(report.slice, '32');
  assert.equal(report.status, 'pass');
  assert.deepEqual(report.immutableAudit.receipts.map((receipt) => receipt.sequence), [1, 2]);
  assert.equal(report.immutableAudit.receipts[0].previousHash, null);
  assert.equal(
    report.immutableAudit.receipts[1].previousHash,
    report.immutableAudit.receipts[0].eventHash,
  );
  assert.match(report.immutableAudit.receipts[0].eventHash, /^[a-f0-9]{64}$/u);
  assert.equal(report.immutableAudit.receipts[0].algorithm, 'sha256');
  assert.equal(report.immutableAudit.receipts[1].algorithm, 'sha256');
  assert.equal(report.immutableAudit.sourceChecks.sha256HashChain, true);
  assert.equal(report.immutableAudit.sourceChecks.receiptsExposePreviousHash, true);
});

test('reports file and memory sink config expectations including production fail-closed requirements', async () => {
  const { buildPhase3AuditAlertingReport } = await import(
    `./phase-3-audit-alerting-report.mjs?config=${Date.now()}`
  );

  const report = await buildPhase3AuditAlertingReport();

  assert.deepEqual(report.sinkConfig.localDefaults, {
    immutableAuditSink: 'memory',
    immutableAuditFailClosed: false,
    alertSink: 'memory',
  });
  assert.deepEqual(report.sinkConfig.productionRequirements, {
    immutableAuditSink: 'file',
    immutableAuditFailClosed: true,
    immutableAuditFilePath: 'absolute',
    alertSink: 'file',
    alertFilePath: 'absolute',
  });
  assert.equal(report.sinkConfig.sourceChecks.fileSinksConfigured, true);
  assert.equal(report.sinkConfig.sourceChecks.memorySinksConfigured, true);
  assert.equal(report.sinkConfig.sourceChecks.filePathsRequiredForFileSinks, true);
});

test('reports alert rule coverage and emits a sanitized alert evidence row', async () => {
  const { buildPhase3AuditAlertingReport } = await import(
    `./phase-3-audit-alerting-report.mjs?alerts=${Date.now()}`
  );

  const report = await buildPhase3AuditAlertingReport();
  const alertTypes = report.alerting.ruleCoverage.map((rule) => rule.alertType);

  assert.deepEqual(alertTypes, [
    'admin.kill_switch_activated',
    'provider.repeated_auth_failure',
    'provider.repeated_routing_failure',
    'provider.token_refresh_failed',
    'provider.token_revoke_failed',
    'runtime.repeated_denial',
    'mcp.high_risk_tool_call_spike',
    'mcp.repeated_tool_call_failed',
    'audit.immutable_write_failed',
  ]);
  assert.equal(report.alerting.evidenceRows.length >= 1, true);
  assert.deepEqual(report.alerting.evidenceRows[0], {
    alertType: 'admin.kill_switch_activated',
    severity: 'critical',
    eventType: 'admin.kill_switch_activated',
    environment: 'local',
    reason: 'emergency_disable_activated',
    occurrences: 1,
  });
});

test('report output excludes sensitive values and rejects unsafe evidence before logging', async () => {
  const {
    assertNoSensitivePhase3AuditAlertingEvidence,
    buildPhase3AuditAlertingReport,
    runPhase3AuditAlertingReport,
  } = await import(`./phase-3-audit-alerting-report.mjs?sensitive=${Date.now()}`);
  const logs = [];

  const report = await runPhase3AuditAlertingReport({
    env: {
      MCP_NEXUS_ENV: 'local',
      DATABASE_URL: 'postgres://user:pass@db.example/mcp_nexus?sslmode=require',
      REDIS_URL: 'redis://:pass@cache.example:6379/0',
      PROVIDER_TOKEN: 'raw-provider-token',
      PROVIDER_ENDPOINT_URL: 'https://mcp.example.test/tool?token=unsafe',
      AUTH_CONFIG_REF: 'provider-auth-config:unsafe',
      RAW_PROVIDER_PAYLOAD: '{"token":"unsafe"}',
    },
    logger: { log: (message) => logs.push(message) },
  });
  const output = logs.join('\n');

  assert.equal(report.status, 'pass');
  assert.doesNotThrow(() => assertNoSensitivePhase3AuditAlertingEvidence(report));
  assert.doesNotMatch(output, /raw-provider-token|RAW_PROVIDER_PAYLOAD|provider-auth-config/iu);
  assert.doesNotMatch(output, /postgres(?:ql)?:\/\/|redis(?:s)?:\/\//iu);
  assert.doesNotMatch(output, /https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu);

  assert.throws(
    () =>
      assertNoSensitivePhase3AuditAlertingEvidence({
        status: 'pass',
        evidence: 'Authorization: Bearer unsafe-token',
      }),
    /sensitive phase 3 audit alerting evidence/i,
  );

  await assert.doesNotReject(() => buildPhase3AuditAlertingReport({ env: process.env }));
});

test('package.json exposes the phase 3 audit alerting smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase3:audit-alerting'],
    'node scripts/smoke/phase-3-audit-alerting-report.mjs',
  );
});
