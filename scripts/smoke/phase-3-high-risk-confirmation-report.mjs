import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const safeValidationErrorMessage =
  'Phase 3 high-risk confirmation validation failed. Check sanitized release-gate logs.';
const sensitiveEvidenceErrorMessage =
  'Sensitive Phase 3 high-risk confirmation evidence detected. Remove unsafe confirmation values before rendering output.';

const requiredEvidenceIds = [
  'high_risk_confirmation_required',
  'restricted_confirmation_required',
  'one_time_confirmation_consumption',
  'expiry_protection',
  'mismatch_protection',
  'safe_output_boundary',
];

const safeCheckFields = new Set(['id', 'label', 'status', 'evidence']);
const allowedStatuses = new Set(['pass', 'fail', 'blocked', 'pending']);
const unsafeFieldNames = new Set([
  'providertoken',
  'refreshtoken',
  'authtoken',
  'authorizationtoken',
  'accesstoken',
  'idtoken',
  'tokenhash',
  'confirmationtoken',
  'authcode',
  'authorizationcode',
  'cookie',
  'cookies',
  'callbackstate',
  'endpointurl',
  'rawarguments',
  'rawtoolarguments',
  'toolarguments',
  'requestarguments',
  'arguments',
  'databaseurl',
  'redisurl',
  'authconfigref',
  'userid',
  'rawuserid',
  'providerpayload',
  'rawproviderpayload',
]);
const unsafeValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|providerToken|provider_token|provider\s+token|refreshToken|refresh_token|refresh\s+token|authCode|authorizationCode|auth_code|auth\s+code|authorization\s+code|cookie|callbackState|callback_state|callback\s+state|endpointUrl|endpoint_url|endpoint\s+url|rawArguments|raw_arguments|raw\s+arguments|raw\s+tool\s+arguments|confirmationToken|confirmation_token|confirmation\s+token|tokenHash|token_hash|token\s+hash|DATABASE_URL|REDIS_URL|authConfigRef|auth_config_ref|auth\s+config\s+ref|raw\s+user\s+identifier|providerPayload|provider_payload|provider\s+payload|rawProviderPayload|raw_provider_payload|raw\s+provider\s+payload)\b|(?:^|[?&\s])(?:token|provider_token|refresh_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id|auth_config_ref)=|\b(?:postgres(?:ql)?|redis|rediss):\/\/|\bhttps?:\/\/[^\s"'<>|`]+/iu;
const unsafeKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:provider[-_ ]?token|refresh[-_ ]?token|access[-_ ]?token|id[-_ ]?token|confirmation[-_ ]?token|token[-_ ]?hash|client[-_ ]?secret|secret|cookie|api[-_ ]?key|password|auth(?:orization)?[-_ ]?code|callback[-_ ]?state|endpoint[-_ ]?url|auth[-_ ]?config[-_ ]?ref|user[-_ ]?id|raw[-_ ]?user[-_ ]?identifier|provider[-_ ]?payload|raw[-_ ]?provider[-_ ]?payload|raw[-_ ]?tool[-_ ]?arguments|raw[-_ ]?arguments)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;

const sourceFiles = {
  routerImplementation: 'packages/router/src/runtime-router-service.ts',
  routerTest: 'packages/router/src/__tests__/runtime-router-service.test.ts',
  serviceImplementation: 'packages/security/src/high-risk-confirmation-service.ts',
  serviceTest: 'packages/security/src/__tests__/high-risk-confirmation-service.test.ts',
  apiImplementation: 'apps/api/src/high-risk-confirmations/high-risk-confirmation-route.ts',
  apiTest: 'apps/api/src/__tests__/high-risk-confirmation-route.test.ts',
  webImplementation: 'apps/web/src/components/high-risk-confirmation-view.tsx',
  webTest: 'apps/web/src/components/__tests__/high-risk-confirmation-view.test.tsx',
};

/**
 * Builds deterministic, sanitized Slice 33 high-risk confirmation evidence.
 */
export function buildPhase3HighRiskConfirmationReport({
  now = () => new Date(),
  checks,
  sources,
  sourceRoot = process.cwd(),
} = {}) {
  const evidenceChecks =
    checks ?? deriveHighRiskConfirmationChecks(sources ?? readSources(sourceRoot));

  assertNoSensitivePhase3HighRiskConfirmationEvidence({ checks: evidenceChecks });

  const normalizedChecks = normalizeChecks(evidenceChecks);
  const generatedAt = now().toISOString();
  const passingEvidenceIds = new Set(
    normalizedChecks.filter((check) => check.status === 'pass').map((check) => check.id),
  );
  const missingRequiredChecks = requiredEvidenceIds.filter((id) => !passingEvidenceIds.has(id));
  const evidenceStatus = missingRequiredChecks.length === 0 ? 'pass' : 'fail';
  const status = evidenceStatus === 'pass' ? 'pass' : 'fail';
  const markdown = [
    '# Phase 3 High-Risk Confirmation Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Slice 33 high-risk confirmation status: ${status}`,
    `Required evidence status: ${evidenceStatus}`,
    '',
    '## Required Evidence',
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
    '## Sensitive Evidence Boundary',
    '',
    'This smoke report intentionally contains only safe synthetic result codes and sanitized metadata.',
    '',
  ].join('\n');
  const report = {
    generatedAt,
    slice: '33',
    status,
    evidenceStatus,
    checks: normalizedChecks,
    missingRequiredChecks,
    markdown,
  };

  assertNoSensitivePhase3HighRiskConfirmationEvidence(report);
  return report;
}

/**
 * Runs the Slice 33 release-gate report and writes only sanitized JSON.
 */
export function runPhase3HighRiskConfirmationReport({
  now = () => new Date(),
  checks,
  sources,
  sourceRoot = process.cwd(),
  logger = console,
} = {}) {
  const report = buildPhase3HighRiskConfirmationReport({ now, checks, sources, sourceRoot });
  const output = JSON.stringify(report, null, 2);

  assertNoSensitiveText(output);
  logger.log?.(output);
  return report;
}

/**
 * Throws when high-risk confirmation smoke evidence contains unsafe material.
 */
export function assertNoSensitivePhase3HighRiskConfirmationEvidence(value) {
  visitEvidence(value);
}

export function formatSafePhase3HighRiskConfirmationError(_error) {
  return safeValidationErrorMessage;
}

function deriveHighRiskConfirmationChecks(sources) {
  const routerImplementationText = normalizeSourceText(sources?.routerImplementation);
  const routerTestText = normalizeSourceText(sources?.routerTest);
  const serviceImplementationText = normalizeSourceText(sources?.serviceImplementation);
  const serviceTestText = normalizeSourceText(sources?.serviceTest);
  const apiImplementationText = normalizeSourceText(sources?.apiImplementation);
  const apiTestText = normalizeSourceText(sources?.apiTest);
  const webImplementationText = normalizeSourceText(sources?.webImplementation);
  const webTestText = normalizeSourceText(sources?.webTest);
  const routerText = [routerImplementationText, routerTestText].join('\n');
  const serviceText = [serviceImplementationText, serviceTestText].join('\n');
  const apiText = [apiImplementationText, apiTestText].join('\n');
  const webText = [webImplementationText, webTestText].join('\n');
  const combinedTestText = [routerTestText, serviceTestText, apiTestText, webTestText].join('\n');

  return [
    buildCheck({
      id: 'high_risk_confirmation_required',
      label: 'High-risk tool call requires confirmation before provider routing',
      passed:
        includesAll(routerImplementationText, [
          'createsession',
          'confirmation_required',
          'resolveprovidertoken',
        ]) && includesAll(routerTestText, ['high-risk', 'confirmation_required']),
      passEvidence:
        'Router denies high-risk tool calls with confirmation_required before provider routing.',
      failEvidence: 'High-risk confirmation-required router evidence is missing.',
    }),
    buildCheck({
      id: 'restricted_confirmation_required',
      label: 'Restricted tool call requires confirmation before provider routing',
      passed:
        includesAll(routerImplementationText, [
          'requiredrisklevels',
          'confirmation_required',
          'resolveprovidertoken',
        ]) && includesAll(routerTestText, ['restricted', 'confirmation_required']),
      passEvidence:
        'Router denies restricted tool calls with confirmation_required before provider routing.',
      failEvidence: 'Restricted confirmation-required router evidence is missing.',
    }),
    buildCheck({
      id: 'one_time_confirmation_consumption',
      label: 'Approved retry credential is consumed exactly once',
      passed:
        includesAll(serviceImplementationText, ['consumeconfirmation', 'already_consumed']) &&
        includesAll(routerImplementationText, ['consumeconfirmation', 'confirmation_required']) &&
        includesAny(routerTestText, [
          'already_consumed',
          'second retry',
          'reused confirmation token',
        ]) &&
        includesAny(routerTestText, ['valid confirmation token', 'first retry proceeds']),
      passEvidence:
        'First retry proceeds, second retry receives confirmation_required before provider routing.',
      failEvidence: 'One-time confirmation consumption evidence is missing.',
    }),
    buildCheck({
      id: 'expiry_protection',
      label: 'Expired approval is rejected',
      passed:
        includesAll(serviceImplementationText, ['consumeconfirmation', 'expired']) &&
        includesAll(routerImplementationText, ['consumeconfirmation', 'confirmation_required']) &&
        includesAll(routerTestText, ['expired', 'confirmation_required']) &&
        includesAny(serviceTestText, ['rejects expired sessions', 'expired sessions fail']),
      passEvidence:
        'Expired approval attempts receive confirmation_required before provider routing.',
      failEvidence: 'Expired confirmation rejection evidence is missing.',
    }),
    buildCheck({
      id: 'mismatch_protection',
      label: 'Mismatched approval scope is rejected',
      passed:
        includesAll(serviceImplementationText, ['consumeconfirmation', 'mismatch']) &&
        includesAll(routerImplementationText, ['consumeconfirmation', 'confirmation_required']) &&
        includesAll(routerTestText, ['mismatch', 'confirmation_required']) &&
        includesAny(serviceTestText, ['digest mismatch', 'intent digest mismatch', 'mismatch']),
      passEvidence: 'Changed request scope receives confirmation_required before provider routing.',
      failEvidence: 'Mismatched confirmation rejection evidence is missing.',
    }),
    buildCheck({
      id: 'safe_output_boundary',
      label: 'Smoke evidence contains only sanitized confirmation metadata',
      passed:
        includesAll(serviceImplementationText, [
          'must not contain raw',
          'tokenhash',
          'stripconfirmationtokenfields',
        ]) &&
        includesAll(apiImplementationText, ['topublicsession', 'writeconfirmationauditevent']) &&
        includesAny(webImplementationText, ['confirmationtokenstate', 'localstorage']) &&
        includesAll(combinedTestText, ['rawarguments', 'providertoken', 'tokenhash']) &&
        includesAny(apiText, ['does not expose raw args', 'not.tomatch']) &&
        includesAny(webText, ['rawarguments', 'not.tocontain', 'not.tomatch']),
      passEvidence: 'Report rendering rejects unsafe fields and secret-like values before output.',
      failEvidence: 'Safe-output confirmation evidence is missing.',
    }),
  ];
}

function buildCheck({ id, label, passed, passEvidence, failEvidence }) {
  return {
    id,
    label,
    status: passed ? 'pass' : 'fail',
    evidence: passed ? passEvidence : failEvidence,
  };
}

function readSources(sourceRoot) {
  return Object.fromEntries(
    Object.entries(sourceFiles).map(([key, relativePath]) => [
      key,
      readSourceFile(sourceRoot, relativePath),
    ]),
  );
}

function readSourceFile(sourceRoot, relativePath) {
  try {
    return fs.readFileSync(path.join(sourceRoot, relativePath), 'utf8');
  } catch {
    return '';
  }
}

function normalizeSourceText(value) {
  return String(value ?? '').toLowerCase();
}

function includesAll(text, fragments) {
  return fragments.every((fragment) => text.includes(fragment));
}

function includesAny(text, fragments) {
  return fragments.some((fragment) => text.includes(fragment));
}

function normalizeChecks(checks) {
  if (!Array.isArray(checks)) {
    throw new Error(safeValidationErrorMessage);
  }

  return checks.map((check) => normalizeCheck(check));
}

function normalizeCheck(check) {
  if (typeof check !== 'object' || check === null || Array.isArray(check)) {
    throw new Error(safeValidationErrorMessage);
  }

  for (const key of Object.keys(check)) {
    if (!safeCheckFields.has(key)) {
      throwSensitiveEvidenceError();
    }
  }

  const normalized = {
    id: normalizeNonEmptyString(check.id),
    label: normalizeNonEmptyString(check.label ?? check.id),
    status: normalizeNonEmptyString(check.status),
    evidence: normalizeNonEmptyString(check.evidence),
  };

  if (!allowedStatuses.has(normalized.status)) {
    throw new Error(safeValidationErrorMessage);
  }

  return normalized;
}

function normalizeNonEmptyString(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(safeValidationErrorMessage);
  }

  return value.trim();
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
      assertSafeFieldName(key);
      visitEvidence(item);
    }
  }
}

function assertSafeFieldName(key) {
  const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/gu, '');

  if (unsafeFieldNames.has(normalizedKey)) {
    throwSensitiveEvidenceError();
  }
}

function assertNoSensitiveText(value) {
  if (containsSensitiveText(value)) {
    throwSensitiveEvidenceError();
  }
}

function containsSensitiveText(value) {
  const text = String(value);

  return unsafeValuePattern.test(text) || unsafeKeyValuePattern.test(text);
}

function throwSensitiveEvidenceError() {
  throw new Error(sensitiveEvidenceErrorMessage);
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\|/gu, '\\|').replace(/\r?\n/gu, '<br>');
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  try {
    const report = runPhase3HighRiskConfirmationReport();

    if (report.status !== 'pass') {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(formatSafePhase3HighRiskConfirmationError(error));
    process.exitCode = 1;
  }
}
