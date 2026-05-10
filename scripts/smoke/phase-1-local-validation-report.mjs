import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sensitiveEvidencePattern =
  /authorization\s+code|authorization\s*:\s*basic\b|x-api-key\s*:|bearer|cookie|token|secret|session|ciphertext|provider\s+response(?:\s+bod(?:y|ies))?|refresh|access[_ -]?token|auth[_ -]?code|callback state|[?&\s](?:code|state|session|api_key|password|tenant_id|user_id|account_id|client_id)=|^(?:code|state|session|api_key|password|tenant_id|user_id|account_id|client_id)=|session=|\b(?:postgres|redis):\/\/|\bhttps?:\/\/[^\s/?#]+:[^\s/?#]+@|\bcallback\s+(?:url|uri)\b/iu;
const sensitiveKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:x-api-key|api[-_ ]?key|password|code|state|session|tenant[-_ ]?id|user[-_ ]?id|account[-_ ]?id|client[-_ ]?id|access[-_]?token|refresh[-_]?token|auth(?:orization)?[-_]?code|callback[-_]?state)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;
const urlLookingErrorPattern =
  /\bhttps?:\/\/|\b[a-z][a-z0-9+.-]*:\/\/|\b(?:url|uri)\b.*[?&=]|[?&][^=\s]+=/iu;
const safeValidationErrorMessage =
  'Phase 1 local validation failed. Check local service URLs and runtime status.';
const defaultLocalCommandChecks = [
  {
    id: 'local_smoke',
    label: 'pnpm smoke:local',
    status: 'pending',
    evidence: 'Caller-supplied local command evidence pending',
  },
  {
    id: 'config_schema_focused_test',
    label: 'pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts',
    status: 'pending',
    evidence: 'Caller-supplied local command evidence pending',
  },
  {
    id: 'router_runtime_policy_focused_test',
    label:
      'pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts',
    status: 'pending',
    evidence: 'Caller-supplied local command evidence pending',
  },
  {
    id: 'docs_typecheck_build',
    label: 'pnpm --filter @pine-connect/docs typecheck && pnpm --filter @pine-connect/docs build',
    status: 'pending',
    evidence: 'Caller-supplied local command evidence pending',
  },
];

/**
 * Builds sanitized Phase 1 local-validation evidence from safe check results.
 */
export function buildPhase1LocalValidationReport({
  now = () => new Date(),
  checks,
  commandChecks = defaultLocalCommandChecks,
}) {
  const normalizedChecks = normalizeChecks(checks);
  const normalizedCommandChecks = normalizeChecks(commandChecks);
  assertNoSensitiveEvidence({
    checks: normalizedChecks,
    commandChecks: normalizedCommandChecks,
  });
  const generatedAt = now().toISOString();
  const status = normalizedChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const commandStatus = normalizedCommandChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : 'pending';
  const markdown = [
    '# Phase 1 Local Validation Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Local HTTP evidence status: ${status}`,
    `Local command evidence status: ${commandStatus}`,
    '',
    '## Codex-owned local validation evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    ...normalizedChecks.map(
      (check) =>
        `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
          check.status,
        )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    ),
    '',
    '## Codex-owned local command evidence',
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
    '## User/operator-owned live Swiggy validation evidence',
    '',
    'Live Swiggy status: pending user/operator-owned approved credentials, OTP flow, callback allow-list, and sanitized runtime evidence.',
    '',
    'Do not include tokens, cookies, auth codes, callback state, provider response bodies, ciphertext, database URLs, Redis URLs, or sensitive screenshots exposing callback URLs, auth codes, state, cookies, provider data, tenant/user identifiers, account identifiers, tokens, secrets, or other sensitive runtime details.',
    '',
  ].join('\n');

  return {
    generatedAt,
    status,
    commandStatus,
    checks: normalizedChecks,
    commandChecks: normalizedCommandChecks,
    markdown,
  };
}

/**
 * Throws when local-validation evidence contains sensitive runtime material.
 */
export function assertNoSensitiveEvidence(report) {
  const checks = Array.isArray(report?.checks) ? report.checks : [];
  const commandChecks = Array.isArray(report?.commandChecks) ? report.commandChecks : [];

  for (const check of [...checks, ...commandChecks]) {
    assertNoSensitiveText(check?.id);
    assertNoSensitiveText(check?.label);
    assertNoSensitiveText(check?.status);
    assertNoSensitiveText(check?.evidence);
  }
}

/**
 * Formats CLI errors without echoing sensitive env-derived text to stderr.
 */
export function formatSafePhase1ValidationError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (containsUnsafeErrorText(message)) {
    return safeValidationErrorMessage;
  }

  return message;
}

/**
 * Runs safe local checks and writes a sanitized Phase 1 validation evidence file.
 */
export async function runPhase1LocalValidationReport({
  env = process.env,
  fetchImpl = globalThis.fetch,
  fileSystem = fs,
  logger = console,
  outputPath = 'docs/templates/phase-1-local-validation-evidence.md',
  commandChecks = parseCommandChecksFromEnv(env),
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch implementation is required for Phase 1 local validation');
  }

  const apiBaseUrl = env.API_PUBLIC_URL ?? 'http://localhost:4000';
  const appBaseUrl = env.APP_BASE_URL ?? 'http://localhost:3000';
  const checks = [
    await checkHttpOk(fetchImpl, `${apiBaseUrl}/health`, 'API health'),
    await checkHttpOk(fetchImpl, `${appBaseUrl}/connectors`, 'Customer portal connectors'),
    await checkHttpOk(
      fetchImpl,
      `${apiBaseUrl}/.well-known/oauth-authorization-server`,
      'MCP OAuth authorization metadata',
    ),
    await checkHttpOk(
      fetchImpl,
      `${apiBaseUrl}/.well-known/oauth-protected-resource/mcp`,
      'MCP protected resource metadata',
    ),
  ];

  const report = buildPhase1LocalValidationReport({ checks, commandChecks });
  assertNoSensitiveEvidence(report);
  await fileSystem.mkdir(path.dirname(outputPath), { recursive: true });
  await fileSystem.writeFile(outputPath, report.markdown);
  logger.log(`Phase 1 local validation evidence written to ${outputPath}`);
  return report;
}

function parseCommandChecksFromEnv(env) {
  const rawCommandChecks = env.PHASE1_LOCAL_COMMAND_CHECKS_JSON;

  if (rawCommandChecks === undefined || rawCommandChecks === '') {
    return defaultLocalCommandChecks;
  }

  try {
    const parsedCommandChecks = JSON.parse(rawCommandChecks);

    if (!Array.isArray(parsedCommandChecks)) {
      throw new Error('not-array');
    }

    return parsedCommandChecks;
  } catch {
    throw new Error('PHASE1_LOCAL_COMMAND_CHECKS_JSON must be a JSON array of sanitized command checks');
  }
}

async function checkHttpOk(fetchImpl, url, label) {
  const response = await fetchImpl(url, { method: 'GET' });
  return {
    id: label.toLowerCase().replace(/[^a-z0-9]+/gu, '_').replace(/^_|_$/gu, ''),
    label,
    status: response.ok ? 'pass' : 'blocked',
    evidence: `HTTP ${response.status}`,
  };
}

function normalizeChecks(checks) {
  if (!Array.isArray(checks)) {
    throw new Error('Phase 1 local validation checks must be an array');
  }

  return checks.map((check) => {
    if (typeof check?.id !== 'string') {
      throw new Error('Phase 1 local validation check id must be a string');
    }

    if (typeof check.label !== 'string') {
      throw new Error('Phase 1 local validation check label must be a string');
    }

    if (typeof check.status !== 'string') {
      throw new Error('Phase 1 local validation check status must be a string');
    }

    if (typeof check.evidence !== 'string') {
      throw new Error('Phase 1 local validation check evidence must be a string');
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
    throw new Error(
      'Sensitive evidence text detected. Remove tokens, cookies, auth codes, secrets, sessions, and ciphertext values.',
    );
  }
}

function containsSensitiveText(value) {
  const text = String(value);
  return (
    sensitiveEvidencePattern.test(text) ||
    sensitiveKeyValuePattern.test(text) ||
    urlLookingErrorPattern.test(text)
  );
}

function containsUnsafeErrorText(value) {
  const message = String(value);
  return containsSensitiveText(message) || urlLookingErrorPattern.test(message);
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
  runPhase1LocalValidationReport().catch((error) => {
    console.error(formatSafePhase1ValidationError(error));
    process.exitCode = 1;
  });
}
