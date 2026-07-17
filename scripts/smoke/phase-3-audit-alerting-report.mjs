import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sensitiveEvidenceErrorMessage =
  'Sensitive Phase 3 audit alerting evidence detected. Remove unsafe audit, alert, and runtime values before rendering JSON.';
const auditSourcePath = 'packages/audit/src/immutable-audit-sink.ts';
const alertSourcePath = 'packages/audit/src/alert-sink.ts';
const configSourcePath = 'packages/config/src/config-schema.ts';
const apiFactorySourcePath = 'apps/api/src/runtime/api-service-factory.ts';
const expectedAlertTypes = [
  'admin.kill_switch_activated',
  'provider.repeated_auth_failure',
  'provider.repeated_routing_failure',
  'provider.token_refresh_failed',
  'provider.token_revoke_failed',
  'runtime.repeated_denial',
  'mcp.high_risk_tool_call_spike',
  'mcp.repeated_tool_call_failed',
  'audit.immutable_write_failed',
];

const endpointUrlWithQueryPattern = /\bhttps?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu;
const databaseOrCacheUrlPattern = /\b(?:postgres(?:ql)?|mysql|redis|rediss):\/\/[^\s"'<>|`]*/iu;
const credentialedUrlPattern = /\bhttps?:\/\/[^\s/?#]+:[^\s/?#]+@/iu;
const sensitiveHeaderPattern =
  /(?:^|[^A-Za-z0-9_-])(?:(?:["']?authorization["']?(?:\s*(?::|=)\s*|\s+)["']?(?:basic|bearer)\s+[A-Za-z0-9._~+/=-]+)|(?:x[-_]?api[-_]?key\s*:\s*[^"'\s|,;]+))/iu;
const sensitiveKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:provider[-_ ]?token|client[-_ ]?secret|secret|cookie|api[-_ ]?key|x[-_]?api[-_]?key|password|code|state|session|user[-_ ]?id|tenant[-_ ]?id|account[-_ ]?id|client[-_ ]?id|id[-_]?token|access[-_]?token|refresh[-_]?token|auth(?:orization)?[-_]?code|callback[-_]?state|endpoint[-_]?url|auth[-_]?config[-_]?ref|raw[-_ ]?provider[-_ ]?payload)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;
const sensitiveTermPattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|raw[-_ ]?provider[-_ ]?payload|provider-auth-config|DATABASE_URL|REDIS_URL|AUTH_CONFIG_REF|PROVIDER_TOKEN|RAW_PROVIDER_PAYLOAD)\b/iu;

/**
 * Builds deterministic, sanitized Slice 32 immutable audit and alerting evidence.
 */
export async function buildPhase3AuditAlertingReport({
  now = () => new Date(),
  sourceRoot = process.cwd(),
} = {}) {
  const sources = await readSlice32Sources(sourceRoot);
  const auditRuntime = await loadAuditRuntime(sourceRoot);
  const immutableAudit = await buildImmutableAuditEvidence({ auditRuntime, sources });
  const alerting = await buildAlertingEvidence({ auditRuntime, sources });
  const sinkConfig = buildSinkConfigEvidence(sources);

  const report = {
    slice: '32',
    generatedAt: now().toISOString(),
    status:
      immutableAudit.status === 'pass' &&
      alerting.status === 'pass' &&
      sinkConfig.status === 'pass'
        ? 'pass'
        : 'fail',
    mode: auditRuntime === null ? 'source-derived' : 'package-runtime',
    immutableAudit,
    alerting,
    sinkConfig,
    sensitiveEvidenceBoundary: {
      status: 'pass',
      evidence:
        'Smoke output is synthesized from safe audit event fields and source/config checks; unsafe process env fields are ignored.',
    },
  };

  assertNoSensitivePhase3AuditAlertingEvidence(report);
  return report;
}

/**
 * Runs the smoke report and writes only sanitized JSON to the supplied logger.
 */
export async function runPhase3AuditAlertingReport({
  logger = console,
  sourceRoot = process.cwd(),
  now,
} = {}) {
  const report = await buildPhase3AuditAlertingReport({ now, sourceRoot });
  const output = JSON.stringify(report, null, 2);

  assertNoSensitiveText(output);
  logger.log?.(output);
  return report;
}

/**
 * Throws when report evidence contains sensitive runtime values.
 */
export function assertNoSensitivePhase3AuditAlertingEvidence(value) {
  visitEvidence(value);
}

async function buildImmutableAuditEvidence({ auditRuntime, sources }) {
  const events = buildSafeAuditEvents();
  const receipts =
    auditRuntime?.LocalImmutableAuditSink !== undefined
      ? await appendWithPackageImmutableSink(auditRuntime, events)
      : appendWithSourceDerivedHashChain(events);
  const sourceChecks = {
    localMemorySinkPresent: sources.audit.includes('class LocalImmutableAuditSink'),
    fileSinkPresent: sources.audit.includes('class FileImmutableAuditSink'),
    sha256HashChain:
      sources.audit.includes("algorithm: 'sha256'") &&
      sources.audit.includes("createHash('sha256')") &&
      sources.audit.includes('previousHash'),
    receiptsExposePreviousHash:
      sources.audit.includes('previousHash: string | null') &&
      sources.audit.includes('eventHash: string'),
    fileSinkAppendOnlyJsonl:
      sources.audit.includes('appendFile') &&
      sources.audit.includes("flag: 'a'") &&
      sources.audit.includes('mode: 0o600'),
  };

  return {
    status: allTrue(sourceChecks) && receipts.length === 2 ? 'pass' : 'fail',
    source: auditRuntime?.LocalImmutableAuditSink === undefined ? 'source-derived' : 'package',
    receipts,
    sourceChecks,
  };
}

async function appendWithPackageImmutableSink(auditRuntime, events) {
  const sink = new auditRuntime.LocalImmutableAuditSink({ sinkId: 'slice-32-smoke' });
  const receipts = [];

  for (const event of events) {
    receipts.push(await sink.append(event));
  }

  return receipts.map(normalizeReceipt);
}

function appendWithSourceDerivedHashChain(events) {
  let previousHash = null;

  return events.map((event, index) => {
    const sequence = index + 1;
    const receipt = normalizeReceipt({
      sinkId: 'slice-32-smoke',
      sequence,
      previousHash,
      eventHash: sha256Hex(
        canonicalJsonStringify({
          event: canonicalizeAuditEvent(event),
          previousHash,
          sequence,
          sinkId: 'slice-32-smoke',
        }),
      ),
      algorithm: 'sha256',
    });
    previousHash = receipt.eventHash;
    return receipt;
  });
}

async function buildAlertingEvidence({ auditRuntime, sources }) {
  const event = buildSafeAuditEvents()[0];
  const evidenceRows =
    auditRuntime?.SecurityAlertEvaluator !== undefined && auditRuntime?.LocalAlertSink !== undefined
      ? await publishWithPackageAlertSink(auditRuntime, event)
      : [buildSourceDerivedAlertRow(event)];
  const ruleCoverage = expectedAlertTypes.map((alertType) => ({
    alertType,
    sourcePresent: sources.alert.includes(`'${alertType}'`),
  }));
  const sourceChecks = {
    localMemorySinkPresent: sources.alert.includes('class LocalAlertSink'),
    fileSinkPresent: sources.alert.includes('class FileAlertSink'),
    directKillSwitchAlert: sources.alert.includes("'admin.kill_switch_activated': 'critical'"),
    repeatedRuntimeDenialAlert:
      sources.alert.includes("'runtime.repeated_denial'") &&
      sources.alert.includes('repeatedPermissionOrToolDenialEventTypes'),
    immutableFailureAlert: sources.composite.includes("'audit.immutable_write_failed'"),
  };

  return {
    status:
      allTrue(sourceChecks) &&
      ruleCoverage.every((rule) => rule.sourcePresent) &&
      evidenceRows.length > 0
        ? 'pass'
        : 'fail',
    source: auditRuntime?.SecurityAlertEvaluator === undefined ? 'source-derived' : 'package',
    ruleCoverage,
    evidenceRows,
    sourceChecks,
  };
}

async function publishWithPackageAlertSink(auditRuntime, event) {
  const sink = new auditRuntime.LocalAlertSink();
  const evaluator = new auditRuntime.SecurityAlertEvaluator();
  const alerts = evaluator.evaluate(event);

  for (const alert of alerts) {
    await sink.publish(alert);
  }

  return sink.alerts.map(normalizeAlertEvidenceRow);
}

function buildSourceDerivedAlertRow(event) {
  return normalizeAlertEvidenceRow({
    alertType: 'admin.kill_switch_activated',
    severity: 'critical',
    eventType: event.eventType,
    environment: event.environment,
    reason: event.reason,
    occurrences: 1,
  });
}

function buildSinkConfigEvidence(sources) {
  const sourceChecks = {
    configDefaultsMemory:
      sources.config.includes("IMMUTABLE_AUDIT_SINK: evidenceSinkSchema.default('memory')") &&
      sources.config.includes("ALERT_SINK: evidenceSinkSchema.default('memory')") &&
      sources.config.includes("IMMUTABLE_AUDIT_FAIL_CLOSED: booleanStringSchema.default('false')"),
    productionRequiresFileSinks:
      sources.config.includes('IMMUTABLE_AUDIT_SINK=file is required when MCP_NEXUS_ENV=prod') &&
      sources.config.includes('ALERT_SINK=file is required when MCP_NEXUS_ENV=prod'),
    productionRequiresFailClosed: sources.config.includes(
      'IMMUTABLE_AUDIT_FAIL_CLOSED=true is required when MCP_NEXUS_ENV=prod',
    ),
    productionRequiresAbsolutePaths:
      sources.config.includes('IMMUTABLE_AUDIT_FILE_PATH must be absolute when MCP_NEXUS_ENV=prod') &&
      sources.config.includes('ALERT_FILE_PATH must be absolute when MCP_NEXUS_ENV=prod'),
    filePathsRequiredForFileSinks:
      sources.config.includes('IMMUTABLE_AUDIT_FILE_PATH is required when IMMUTABLE_AUDIT_SINK=file') &&
      sources.config.includes('ALERT_FILE_PATH is required when ALERT_SINK=file'),
    memorySinksConfigured:
      sources.apiFactory.includes('new LocalImmutableAuditSink') &&
      sources.apiFactory.includes('new LocalAlertSink'),
    fileSinksConfigured:
      sources.apiFactory.includes('new FileImmutableAuditSink') &&
      sources.apiFactory.includes('new FileAlertSink'),
  };

  return {
    status: allTrue(sourceChecks) ? 'pass' : 'fail',
    localDefaults: {
      immutableAuditSink: 'memory',
      immutableAuditFailClosed: false,
      alertSink: 'memory',
    },
    productionRequirements: {
      immutableAuditSink: 'file',
      immutableAuditFailClosed: true,
      immutableAuditFilePath: 'absolute',
      alertSink: 'file',
      alertFilePath: 'absolute',
    },
    sourceChecks,
  };
}

async function readSlice32Sources(sourceRoot) {
  const [audit, alert, config, apiFactory, composite] = await Promise.all([
    fs.readFile(path.join(sourceRoot, auditSourcePath), 'utf8'),
    fs.readFile(path.join(sourceRoot, alertSourcePath), 'utf8'),
    fs.readFile(path.join(sourceRoot, configSourcePath), 'utf8'),
    fs.readFile(path.join(sourceRoot, apiFactorySourcePath), 'utf8'),
    fs.readFile(path.join(sourceRoot, 'packages/audit/src/composite-audit-event-writer.ts'), 'utf8'),
  ]);

  return { audit, alert, config, apiFactory, composite };
}

async function loadAuditRuntime(sourceRoot) {
  try {
    return await import(pathToFileURL(path.join(sourceRoot, 'packages/audit/dist/index.js')));
  } catch {
    return null;
  }
}

function buildSafeAuditEvents() {
  return [
    {
      eventType: 'admin.kill_switch_activated',
      actorUserId: null,
      targetType: 'emergency_disable',
      targetId: 'provider:pinecommerce',
      requestId: 'slice-32-smoke-001',
      environment: 'local',
      decision: 'allow',
      reason: 'emergency_disable_activated',
      metadata: {
        scope: 'provider',
        providerSlug: 'pinecommerce',
      },
    },
    {
      eventType: 'runtime.kill_switch_denied',
      actorUserId: null,
      targetType: 'tool',
      targetId: 'tool:orders.list',
      requestId: 'slice-32-smoke-002',
      environment: 'local',
      decision: 'deny',
      reason: 'emergency_kill_switch_active',
      metadata: {
        scope: 'tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'orders.list',
      },
    },
  ];
}

function normalizeReceipt(receipt) {
  return {
    sinkId: receipt.sinkId,
    sequence: receipt.sequence,
    previousHash: receipt.previousHash,
    eventHash: receipt.eventHash,
    algorithm: receipt.algorithm,
  };
}

function normalizeAlertEvidenceRow(alert) {
  return {
    alertType: alert.alertType,
    severity: alert.severity,
    eventType: alert.eventType,
    environment: alert.environment,
    reason: alert.reason,
    occurrences: alert.occurrences,
  };
}

const compareJsonObjectKeys = (left, right) =>
  Buffer.compare(Buffer.from(left, 'utf8'), Buffer.from(right, 'utf8'));

function canonicalizeJsonValue(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue);
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => compareJsonObjectKeys(left, right))
      .map(([key, nestedValue]) => [key, canonicalizeJsonValue(nestedValue)]),
  );
}

const canonicalizeAuditEvent = (event) =>
  canonicalizeJsonValue({
    actorUserId: event.actorUserId,
    decision: event.decision,
    environment: event.environment,
    eventType: event.eventType,
    metadata: event.metadata,
    reason: event.reason,
    requestId: event.requestId,
    targetId: event.targetId,
    targetType: event.targetType,
  });

const canonicalJsonStringify = (value) => JSON.stringify(canonicalizeJsonValue(value));

const sha256Hex = (value) => createHash('sha256').update(value).digest('hex');

function visitEvidence(value) {
  if (typeof value === 'string') {
    assertNoSensitiveText(value);
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      visitEvidence(item);
    }
    return;
  }

  if (typeof value !== 'object' || value === null) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    assertSafeEvidenceKey(key);
    visitEvidence(nestedValue);
  }
}

function assertSafeEvidenceKey(key) {
  if (
    /^(?:DATABASE_URL|REDIS_URL|AUTH_CONFIG_REF|PROVIDER_TOKEN|RAW_PROVIDER_PAYLOAD)$/u.test(key) ||
    /(?:accessToken|refreshToken|providerToken|authorizationCode|callbackState|authConfigRef|endpointUrl)$/u.test(
      key,
    )
  ) {
    throw new Error(sensitiveEvidenceErrorMessage);
  }
}

function assertNoSensitiveText(value) {
  const text = String(value);

  if (
    endpointUrlWithQueryPattern.test(text) ||
    databaseOrCacheUrlPattern.test(text) ||
    credentialedUrlPattern.test(text) ||
    sensitiveHeaderPattern.test(text) ||
    sensitiveKeyValuePattern.test(text) ||
    sensitiveTermPattern.test(text)
  ) {
    throw new Error(sensitiveEvidenceErrorMessage);
  }
}

function allTrue(value) {
  return Object.values(value).every(Boolean);
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runPhase3AuditAlertingReport().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
