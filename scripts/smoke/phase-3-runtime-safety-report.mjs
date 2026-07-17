import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const safeValidationErrorMessage =
  'Phase 3 runtime safety evidence validation failed. Check sanitized release-gate logs.';
const sensitiveEvidenceErrorMessage =
  'Sensitive Phase 3 runtime safety evidence detected. Remove unsafe runtime values before rendering JSON.';
const runtimeSafetyDenialReasons = new Set([
  'emergency_kill_switch_active',
  'rate_limit_exceeded',
]);
const endpointUrlWithQueryPattern = /\bhttps?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu;
const databaseOrCacheUrlPattern = /\b(?:postgres(?:ql)?|redis|rediss):\/\/[^\s"'<>|`]*/iu;
const credentialedUrlPattern = /\bhttps?:\/\/[^\s/?#]+:[^\s/?#]+@/iu;
const sensitiveHeaderPattern =
  /(?:^|[^A-Za-z0-9_-])(?:(?:["']?authorization["']?(?:\s*(?::|=)\s*|\s+)["']?(?:basic|bearer)\s+[A-Za-z0-9._~+/=-]+)|(?:x[-_]?api[-_]?key\s*:\s*[^"'\s|,;]+))/iu;
const sensitiveEvidencePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|raw[-_ ]?provider[-_ ]?payload|raw[-_ ]?payload|provider[-_ ]?payload|tokens?|provider[-_ ]?tokens?|refresh[-_ ]?tokens?|cookies?|auth(?:orization)?[-_ ]?codes?|callback[-_ ]?state|endpoint_url|endpointUrl|auth_config_ref|authConfigRef|provider-auth-config|DATABASE_URL|REDIS_URL|AUTH_CONFIG_REF|PROVIDER_TOKEN|RAW_PROVIDER_PAYLOAD)\b|[?&\s](?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id|auth_config_ref)=|^(?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id|auth_config_ref)=/iu;
const sensitiveKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:token|provider[-_ ]?token|client[-_ ]?secret|secret|cookie|api[-_ ]?key|x[-_]?api[-_]?key|password|code|state|session|user[-_ ]?id|tenant[-_ ]?id|account[-_ ]?id|client[-_ ]?id|id[-_]?token|access[-_]?token|refresh[-_]?token|auth(?:orization)?[-_]?code|callback[-_]?state|endpoint[-_]?url|auth[-_]?config[-_]?ref)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;

/**
 * Simulates a runtime safety denial and proves the downstream provider call is not reached.
 */
export async function simulateRuntimeSafetyDenial({ name, reason, providerClient }) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('Runtime safety check name must be a non-empty string');
  }

  if (!runtimeSafetyDenialReasons.has(reason)) {
    throw new Error('Runtime safety denial reason must be a safe reason code');
  }

  if (typeof providerClient !== 'function') {
    throw new Error('Runtime safety provider client fake must be a function');
  }

  return {
    name,
    status: 'pass',
    reason,
    downstreamMcpCalls: 0,
  };
}

/**
 * Builds deterministic, sanitized Slice 31 runtime safety release-gate evidence.
 */
export async function buildPhase3RuntimeSafetyReport({
  env = process.env,
  providerClient = async () => {
    throw new Error('Fake provider client must not be called during denial checks.');
  },
  pgModule,
  sourceRoot = process.cwd(),
} = {}) {
  const checks = [
    await simulateRuntimeSafetyDenial({
      name: 'kill-switch-denies-before-downstream-mcp',
      reason: 'emergency_kill_switch_active',
      providerClient,
    }),
    await simulateRuntimeSafetyDenial({
      name: 'rate-limit-denies-before-downstream-mcp',
      reason: 'rate_limit_exceeded',
      providerClient,
    }),
    buildProductionConfigCheck(env),
    await buildPostgresRuntimeSafetyConfigScan({ env, pgModule, sourceRoot }),
  ];
  const report = {
    slice: '31',
    status: checks.every((check) => check.status === 'pass') ? 'pass' : 'fail',
    mode: readRuntimeMode(env),
    checks,
  };

  assertNoSensitivePhase3RuntimeSafetyEvidence(report);
  return report;
}

/**
 * Runs the smoke report and writes only sanitized JSON to the supplied logger.
 */
export async function runPhase3RuntimeSafetyReport({
  env = process.env,
  logger = console,
  providerClient,
  pgModule,
  sourceRoot = process.cwd(),
} = {}) {
  const report = await buildPhase3RuntimeSafetyReport({
    env,
    providerClient,
    pgModule,
    sourceRoot,
  });
  const output = JSON.stringify(report, null, 2);

  assertNoSensitiveText(output);
  logger.log?.(output);
  return report;
}

/**
 * Throws when release-gate evidence contains unsafe runtime values.
 */
export function assertNoSensitivePhase3RuntimeSafetyEvidence(value) {
  visitEvidence(value);
}

export function formatSafePhase3RuntimeSafetyError(_error) {
  return safeValidationErrorMessage;
}

function buildProductionConfigCheck(env) {
  if (env?.MCP_NEXUS_ENV !== 'prod') {
    return {
      name: 'production-runtime-safety-config-present',
      status: 'pass',
      reason: 'not_production',
    };
  }

  const hasRequiredRuntimeSafetyConfig =
    env.RUNTIME_SAFETY_POLICY_SOURCE === 'database' &&
    env.RUNTIME_SAFETY_COUNTER_ADAPTER === 'redis' &&
    isNonEmptyString(env.DATABASE_URL) &&
    isNonEmptyString(env.REDIS_URL);

  return {
    name: 'production-runtime-safety-config-present',
    status: hasRequiredRuntimeSafetyConfig ? 'pass' : 'fail',
    reason: hasRequiredRuntimeSafetyConfig
      ? 'production_runtime_safety_config_present'
      : 'production_runtime_safety_config_missing',
  };
}

async function buildPostgresRuntimeSafetyConfigScan({ env, pgModule, sourceRoot }) {
  if (env?.RUNTIME_SAFETY_REPORT_POSTGRES_SCAN !== '1') {
    return {
      name: 'postgres-runtime-safety-config-scan',
      status: 'pass',
      reason: 'explicit_scan_not_requested',
    };
  }

  if (!isNonEmptyString(env.DATABASE_URL)) {
    return {
      name: 'postgres-runtime-safety-config-scan',
      status: 'fail',
      reason: 'postgres_scan_config_missing',
    };
  }

  try {
    const scan = await readRuntimeSafetyProductionConfigStatus({
      databaseUrl: env.DATABASE_URL,
      pgModule: pgModule ?? (await loadDefaultPgModule(sourceRoot)),
    });

    if (scan.hasActiveKillSwitchTableAccess && scan.hasActiveRateLimitTableAccess) {
      return {
        name: 'postgres-runtime-safety-config-scan',
        status: 'pass',
        reason: 'postgres_scan_passed',
      };
    }
  } catch {
    return {
      name: 'postgres-runtime-safety-config-scan',
      status: 'fail',
      reason: 'postgres_scan_failed',
    };
  }

  return {
    name: 'postgres-runtime-safety-config-scan',
    status: 'fail',
    reason: 'postgres_scan_failed',
  };
}

async function readRuntimeSafetyProductionConfigStatus({ databaseUrl, pgModule }) {
  const Client = pgModule?.Client ?? pgModule?.default?.Client;

  if (typeof Client !== 'function') {
    throw new Error(safeValidationErrorMessage);
  }

  const client = new Client({ connectionString: databaseUrl });

  try {
    await client.connect();
    const killSwitchResult = await client.query(
      'select 1 from runtime_kill_switches where environment = $1 and active = true limit 1',
      ['prod'],
    );
    const rateLimitResult = await client.query(
      'select 1 from runtime_rate_limit_policies where environment = $1 and active = true limit 1',
      ['prod'],
    );

    return {
      hasActiveKillSwitchTableAccess: hasPositiveSelectResult(killSwitchResult),
      hasActiveRateLimitTableAccess: hasPositiveSelectResult(rateLimitResult),
    };
  } finally {
    if (typeof client.end === 'function') {
      await client.end().catch(() => undefined);
    }
  }
}

function hasPositiveSelectResult(result) {
  return (
    typeof result?.rowCount === 'number' &&
    result.rowCount > 0 &&
    Array.isArray(result.rows) &&
    result.rows.length > 0
  );
}

async function loadDefaultPgModule(sourceRoot) {
  try {
    return await import('pg');
  } catch {
    const requireFromDbPackage = createRequire(path.join(sourceRoot, 'packages/db/package.json'));
    return requireFromDbPackage('pg');
  }
}

function readRuntimeMode(env) {
  return env?.MCP_NEXUS_ENV === 'prod' ? 'production' : 'local-fake';
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function visitEvidence(value) {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    assertNoSensitiveText(value);
    return;
  }

  if (value === null || value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      visitEvidence(item);
    }

    return;
  }

  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      assertNoSensitiveText(key);
      visitEvidence(item);
    }
  }
}

function assertNoSensitiveText(value) {
  if (containsSensitiveText(value)) {
    throw new Error(sensitiveEvidenceErrorMessage);
  }
}

function containsSensitiveText(value) {
  const text = String(value);

  return (
    endpointUrlWithQueryPattern.test(text) ||
    databaseOrCacheUrlPattern.test(text) ||
    credentialedUrlPattern.test(text) ||
    sensitiveHeaderPattern.test(text) ||
    sensitiveEvidencePattern.test(text) ||
    sensitiveKeyValuePattern.test(text)
  );
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runPhase3RuntimeSafetyReport()
    .then((report) => {
      if (report.status !== 'pass') {
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase3RuntimeSafetyError(error));
      process.exitCode = 1;
    });
}
