import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const safeValidationErrorMessage =
  'Phase 3 production guardrail validation failed. Check sanitized release-gate logs.';
const sensitiveEvidenceErrorMessage =
  'Sensitive Phase 3 production guardrail evidence detected. Remove secrets and unsafe registry columns before rendering markdown.';
const missingDatabaseUrlEvidence =
  'DATABASE_URL was not provided to scan production registry state.';
const registryScanFailureEvidence =
  'Production registry scan failed. Check sanitized release-gate logs.';
const noInsecureEndpointsEvidence = 'No production no-auth endpoints detected.';
const defaultPendingEvidence = 'Caller-supplied Phase 3 production guardrail evidence pending';
const missingCommandEvidence = 'No Phase 3 production guardrail command evidence was provided.';
const endpointUrlWithQueryPattern = /\bhttps?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu;
const sensitiveCredentialHeaderPattern =
  /(?:^|[^A-Za-z0-9_-])(?:(?:["']?authorization["']?(?:\s*(?::|=)\s*|\s+)["']?(?:basic|bearer)\s+[A-Za-z0-9._~+/=-]+)|(?:x[-_]?api[-_]?key\s*:\s*[^"'\s|,;]+))/iu;
const credentialedUrlPattern = /\b(?:https?|postgres(?:ql)?|mysql|rediss?):\/\/[^\s"'<>|`/@?#]+@/iu;
const databaseOrCacheUrlSchemePattern = /\b(?:postgres(?:ql)?|mysql|rediss?):\/\//iu;
const sensitiveEvidencePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|raw\s+bearer(?:\s+values?)?|(?:provider|refresh)\s+tokens?|tokens?|cookies?|auth(?:orization)?\s+codes?|callback\s+state|provider\s+response(?:\s+bod(?:y|ies))?|raw\s+provider\s+bodies?|endpoint_url|endpointUrl|auth_config_ref|authConfigRef|DATABASE_URL\s*=|REDIS_URL\s*=)\b|[?&\s](?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id)=|^(?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id)=/iu;
const sensitiveKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:token|provider[-_ ]?token|client[-_ ]?secret|secret|cookie|api[-_ ]?key|x[-_]?api[-_]?key|password|code|state|session|user[-_ ]?id|tenant[-_ ]?id|account[-_ ]?id|client[-_ ]?id|id[-_]?token|access[-_]?token|refresh[-_]?token|auth(?:orization)?[-_]?code|callback[-_]?state|endpoint[-_]?url|auth[-_]?config[-_]?ref)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;
const safeEndpointFields = new Set([
  'providerSlug',
  'mcpServerSlug',
  'environment',
  'authType',
  'status',
]);
const safeEndpointInputFields = new Set([
  'providerSlug',
  'provider_slug',
  'providerslug',
  'mcpServerSlug',
  'mcp_server_slug',
  'mcpserverslug',
  'environment',
  'authType',
  'auth_type',
  'authtype',
  'status',
]);

const defaultPhase3GuardrailCommandChecks = [
  {
    id: 'registry_production_endpoint_policy_tests',
    label: 'pnpm --filter @pine-connect/registry test -- production-endpoint-policy.test.ts',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'admin_production_no_auth_write_tests',
    label:
      'pnpm --filter @pine-connect/api test -- admin-registry-mutation-service.test.ts admin-status-service.test.ts admin-route.test.ts',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'runtime_policy_production_no_auth_tests',
    label: 'pnpm --filter @pine-connect/router test -- runtime-policy-service.test.ts',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'database_production_no_auth_constraint_tests',
    label:
      'pnpm --filter @pine-connect/db test -- registry-repository.test.ts migration-smoke.test.ts registry-migration-provider.test.ts',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
];

/**
 * Builds sanitized Phase 3 production guardrail evidence from safe registry rows.
 */
export function buildPhase3ProductionGuardrailsReport({
  now = () => new Date(),
  insecureProductionEndpoints,
  commandChecks = defaultPhase3GuardrailCommandChecks,
  registryScan = undefined,
}) {
  const normalizedEndpoints = normalizeInsecureProductionEndpoints(insecureProductionEndpoints);
  const normalizedCommandChecks = normalizeChecks(
    commandChecks,
    'Phase 3 production guardrail command checks',
  );
  const normalizedRegistryScan = normalizeRegistryScan(
    registryScan ?? buildDefaultRegistryScan(normalizedEndpoints),
  );

  assertNoSensitivePhase3GuardrailEvidence({
    registryScan: normalizedRegistryScan,
    insecureProductionEndpoints: normalizedEndpoints,
    commandChecks: normalizedCommandChecks,
  });

  const generatedAt = now().toISOString();
  const commandStatus = normalizedCommandChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : normalizedCommandChecks.some((check) => ['blocked', 'fail'].includes(check.status))
      ? 'blocked'
      : 'pending';
  const registryScanStatus = normalizedRegistryScan.status;
  const status =
    registryScanStatus === 'pass' && normalizedEndpoints.length === 0 && commandStatus === 'pass'
      ? 'pass'
      : 'blocked';
  const endpointRows =
    normalizedEndpoints.length === 0
      ? [noInsecureEndpointsEvidence]
      : [
          '| Provider | MCP server | Environment | Auth type | Status |',
          '| --- | --- | --- | --- | --- |',
          ...normalizedEndpoints.map(
            (endpoint) =>
              `| ${escapeMarkdownTableCell(endpoint.providerSlug)} | ${escapeMarkdownTableCell(
                endpoint.mcpServerSlug,
              )} | ${escapeMarkdownTableCell(endpoint.environment)} | ${escapeMarkdownTableCell(
                endpoint.authType,
              )} | ${escapeMarkdownTableCell(endpoint.status)} |`,
          ),
        ];
  const markdown = [
    '# Phase 3 Production Guardrails Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Phase 3 production guardrail status: ${status}`,
    `Production registry scan status: ${registryScanStatus}`,
    `Phase 3 production guardrail command evidence status: ${commandStatus}`,
    '',
    '## Production Registry Scan',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    `| ${escapeMarkdownTableCell(normalizedRegistryScan.label)} | ${escapeMarkdownTableCell(
      normalizedRegistryScan.status,
    )} | ${escapeMarkdownTableCell(normalizedRegistryScan.evidence)} |`,
    '',
    '## Insecure Production Endpoint Rows',
    '',
    ...endpointRows,
    '',
    '## Command Evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    ...normalizedCommandChecks.map(
      (check) =>
        `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
          check.status,
        )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    ),
    '',
    '## Sensitive Evidence Boundary',
    '',
    'Sensitive runtime values and unsafe registry columns are prohibited from this evidence file.',
    '',
  ].join('\n');
  const report = {
    generatedAt,
    status,
    registryScanStatus,
    commandStatus,
    registryScan: normalizedRegistryScan,
    insecureProductionEndpoints: normalizedEndpoints,
    commandChecks: normalizedCommandChecks,
    markdown,
  };

  assertNoSensitivePhase3GuardrailEvidence(report);
  return report;
}

/**
 * Throws when Phase 3 production guardrail evidence contains sensitive material.
 */
export function assertNoSensitivePhase3GuardrailEvidence(report) {
  const commandChecks = Array.isArray(report?.commandChecks) ? report.commandChecks : [];
  const endpoints = Array.isArray(report?.insecureProductionEndpoints)
    ? report.insecureProductionEndpoints
    : [];
  const registryScan =
    typeof report?.registryScan === 'object' && report.registryScan !== null
      ? report.registryScan
      : null;

  if (registryScan !== null) {
    assertNoSensitiveText(registryScan.id);
    assertNoSensitiveText(registryScan.label);
    assertNoSensitiveText(registryScan.status);
    assertNoSensitiveText(registryScan.evidence);
  }

  for (const endpoint of endpoints) {
    for (const key of Object.keys(endpoint ?? {})) {
      if (!safeEndpointFields.has(key)) {
        throwSensitiveEvidenceError();
      }
    }

    assertNoSensitiveText(endpoint?.providerSlug);
    assertNoSensitiveText(endpoint?.mcpServerSlug);
    assertNoSensitiveText(endpoint?.environment);
    assertNoSensitiveText(endpoint?.authType);
    assertNoSensitiveText(endpoint?.status);
  }

  for (const check of commandChecks) {
    assertNoSensitiveText(check?.id);
    assertNoSensitiveText(check?.label);
    assertNoSensitiveText(check?.status);
    assertNoSensitiveText(check?.evidence);
  }

  if (typeof report?.markdown === 'string') {
    assertNoSensitiveText(report.markdown);
  }
}

/**
 * Formats every Phase 3 guardrail CLI error as safe generic text.
 */
export function formatSafePhase3GuardrailError(_error) {
  return safeValidationErrorMessage;
}

/**
 * Reads production no-auth endpoint rows from the registry without selecting unsafe columns.
 */
export async function readInsecureProductionEndpoints({ databaseUrl, pgModule }) {
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') {
    throw new Error(safeValidationErrorMessage);
  }

  const Client = pgModule?.Client ?? pgModule?.default?.Client;

  if (typeof Client !== 'function') {
    throw new Error(safeValidationErrorMessage);
  }

  const client = new Client({ connectionString: databaseUrl });
  let rows;

  try {
    await client.connect();
    const result = await client.query(
      `
        select
          providers.slug as "providerSlug",
          mcp_servers.slug as "mcpServerSlug",
          mcp_endpoints.environment as "environment",
          mcp_endpoints.auth_type as "authType",
          mcp_endpoints.status as "status"
        from mcp_endpoints
        inner join mcp_servers on mcp_servers.id = mcp_endpoints.mcp_server_id
        inner join providers on providers.id = mcp_servers.provider_id
        where mcp_endpoints.environment = $1
          and mcp_endpoints.auth_type = $2
        order by providers.slug asc, mcp_servers.slug asc, mcp_endpoints.status asc
      `,
      ['prod', 'none'],
    );

    rows = result.rows;
  } catch {
    throw new Error(safeValidationErrorMessage);
  } finally {
    if (typeof client.end === 'function') {
      await client.end().catch(() => undefined);
    }
  }

  return normalizeInsecureProductionEndpoints(rows);
}

/**
 * Runs the Phase 3 production guardrail release gate and writes sanitized evidence.
 */
export async function runPhase3ProductionGuardrailsReport({
  env = process.env,
  logger = console,
  pgModule,
  outputPath = 'docs/templates/phase-3-production-guardrails-evidence.md',
  fileSystem = fs,
  sourceRoot = process.cwd(),
  commandChecks = parseCommandChecksFromEnv(env),
} = {}) {
  const databaseUrl = typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL : '';
  let insecureProductionEndpoints = [];
  let registryScan;

  if (databaseUrl.trim() === '') {
    registryScan = {
      id: 'production_registry_scan',
      label: 'Production registry DB scan',
      status: 'blocked',
      evidence: missingDatabaseUrlEvidence,
    };
  } else {
    try {
      const resolvedPgModule = pgModule ?? (await loadDefaultPgModule(sourceRoot));
      insecureProductionEndpoints = await readInsecureProductionEndpoints({
        databaseUrl,
        pgModule: resolvedPgModule,
      });
    } catch (error) {
      if (isSensitiveEvidenceError(error)) {
        throw error;
      }

      registryScan = {
        id: 'production_registry_scan',
        label: 'Production registry DB scan',
        status: 'blocked',
        evidence: registryScanFailureEvidence,
      };
    }
  }

  const report = buildPhase3ProductionGuardrailsReport({
    insecureProductionEndpoints,
    commandChecks,
    registryScan,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log?.('Phase 3 production guardrail evidence written.');
  return report;
}

function parseCommandChecksFromEnv(env) {
  const rawCommandChecks = env.PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON;

  if (rawCommandChecks === undefined || rawCommandChecks === '') {
    return defaultPhase3GuardrailCommandChecks;
  }

  try {
    const parsedCommandChecks = JSON.parse(rawCommandChecks);

    if (!Array.isArray(parsedCommandChecks)) {
      throw new Error('not-array');
    }

    return parsedCommandChecks;
  } catch {
    throw new Error(
      'PHASE3_GUARDRAIL_COMMAND_CHECKS_JSON must be a JSON array of sanitized checks',
    );
  }
}

async function loadDefaultPgModule(sourceRoot) {
  try {
    return await import('pg');
  } catch {
    const requireFromDbPackage = createRequire(path.join(sourceRoot, 'packages/db/package.json'));
    return requireFromDbPackage('pg');
  }
}

function buildDefaultRegistryScan(endpoints) {
  if (endpoints.length === 0) {
    return {
      id: 'production_registry_scan',
      label: 'Production registry DB scan',
      status: 'pass',
      evidence: noInsecureEndpointsEvidence,
    };
  }

  return {
    id: 'production_registry_scan',
    label: 'Production registry DB scan',
    status: 'blocked',
    evidence: `${endpoints.length} production no-auth endpoint row(s) detected.`,
  };
}

function normalizeRegistryScan(scan) {
  if (typeof scan?.id !== 'string') {
    throw new Error('Phase 3 production registry scan id must be a string');
  }

  if (typeof scan.label !== 'string') {
    throw new Error('Phase 3 production registry scan label must be a string');
  }

  if (typeof scan.status !== 'string') {
    throw new Error('Phase 3 production registry scan status must be a string');
  }

  if (!['pass', 'pending', 'blocked', 'fail'].includes(scan.status)) {
    throw new Error(
      'Phase 3 production registry scan status must be pass, pending, blocked, or fail',
    );
  }

  if (typeof scan.evidence !== 'string') {
    throw new Error('Phase 3 production registry scan evidence must be a string');
  }

  return {
    id: scan.id,
    label: scan.label,
    status: scan.status === 'fail' ? 'blocked' : scan.status,
    evidence: scan.evidence,
  };
}

function normalizeInsecureProductionEndpoints(endpoints) {
  if (!Array.isArray(endpoints)) {
    throw new Error('Phase 3 production guardrail endpoint rows must be an array');
  }

  return endpoints.map((endpoint) => {
    assertOnlySafeEndpointInputFields(endpoint);

    return {
      providerSlug: readRequiredString(
        endpoint?.providerSlug ?? endpoint?.provider_slug ?? endpoint?.providerslug,
        'providerSlug',
      ),
      mcpServerSlug: readRequiredString(
        endpoint?.mcpServerSlug ?? endpoint?.mcp_server_slug ?? endpoint?.mcpserverslug,
        'mcpServerSlug',
      ),
      environment: readRequiredString(endpoint?.environment, 'environment'),
      authType: readRequiredString(
        endpoint?.authType ?? endpoint?.auth_type ?? endpoint?.authtype,
        'authType',
      ),
      status: readRequiredString(endpoint?.status, 'status'),
    };
  });
}

function assertOnlySafeEndpointInputFields(endpoint) {
  if (typeof endpoint !== 'object' || endpoint === null) {
    return;
  }

  for (const key of Object.keys(endpoint)) {
    if (!safeEndpointInputFields.has(key)) {
      throwSensitiveEvidenceError();
    }
  }
}

function readRequiredString(value, field) {
  if (typeof value !== 'string') {
    throw new Error(`Phase 3 production guardrail endpoint ${field} must be a string`);
  }

  return value;
}

function normalizeChecks(checks, context) {
  if (!Array.isArray(checks)) {
    throw new Error(`${context} must be an array`);
  }

  if (checks.length === 0) {
    return [
      {
        id: 'phase3_guardrail_command_evidence_missing',
        label: 'Phase 3 production guardrail command evidence',
        status: 'blocked',
        evidence: missingCommandEvidence,
      },
    ];
  }

  return checks.map((check) => {
    if (typeof check?.id !== 'string') {
      throw new Error(`${context} id must be a string`);
    }

    if (typeof check.label !== 'string') {
      throw new Error(`${context} label must be a string`);
    }

    if (typeof check.status !== 'string') {
      throw new Error(`${context} status must be a string`);
    }

    if (!['pass', 'pending', 'blocked', 'fail'].includes(check.status)) {
      throw new Error(`${context} status must be pass, pending, blocked, or fail`);
    }

    if (typeof check.evidence !== 'string') {
      throw new Error(`${context} evidence must be a string`);
    }

    return {
      id: check.id,
      label: check.label,
      status: check.status,
      evidence: check.evidence,
    };
  });
}

function assertNoSensitiveText(value) {
  if (containsSensitiveText(value)) {
    throwSensitiveEvidenceError();
  }
}

function throwSensitiveEvidenceError() {
  throw new Error(sensitiveEvidenceErrorMessage);
}

function isSensitiveEvidenceError(error) {
  return error instanceof Error && error.message === sensitiveEvidenceErrorMessage;
}

function containsSensitiveText(value) {
  const text = String(value);
  return (
    endpointUrlWithQueryPattern.test(text) ||
    sensitiveCredentialHeaderPattern.test(text) ||
    credentialedUrlPattern.test(text) ||
    databaseOrCacheUrlSchemePattern.test(text) ||
    sensitiveEvidencePattern.test(text) ||
    sensitiveKeyValuePattern.test(text)
  );
}

function escapeMarkdownTableCell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runPhase3ProductionGuardrailsReport()
    .then((report) => {
      if (report.status !== 'pass') {
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase3GuardrailError(error));
      process.exitCode = 1;
    });
}
