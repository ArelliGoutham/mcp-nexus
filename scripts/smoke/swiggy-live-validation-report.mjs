import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const swiggyPreflightSuccessMessage = 'MCP Nexus Swiggy live validation preflight passed';

/**
 * Builds a sanitized Swiggy live-validation preflight result from runtime configuration.
 */
export function buildSwiggyLivePreflight(env = process.env) {
  const safeMetadata = {
    environment: readSafeValue(env.MCP_NEXUS_ENV),
    apiPublicUrl: readSafePublicUrl(env.API_PUBLIC_URL),
    appBaseUrl: readSafePublicUrl(env.APP_BASE_URL),
    providerSlug: readSafeValue(env.SWIGGY_PROVIDER_SLUG),
    mcpServerSlug: readSafeValue(env.SWIGGY_MCP_SERVER_SLUG),
    approvedToolWireName: readSafeValue(env.SWIGGY_APPROVED_TOOL_WIRE_NAME),
    approvedRequiredScope: readSafeValue(env.SWIGGY_APPROVED_REQUIRED_SCOPE),
    blockedToolWireName: readSafeValue(env.SWIGGY_BLOCKED_TOOL_WIRE_NAME),
    authConfigRef: readSafeValue(env.SWIGGY_AUTH_CONFIG_REF) || 'provider-auth-config:swiggy',
    operator: readSafeValue(env.SWIGGY_VALIDATION_OPERATOR),
  };
  const providerOAuthConfig = readProviderOAuthConfig(
    env.PROVIDER_OAUTH_CONFIGS_JSON,
    safeMetadata.authConfigRef,
  );

  const checks = [
    requiredValue('mcp_nexus_environment', 'MCP Nexus environment is selected', safeMetadata.environment),
    requiredValue(
      'api_public_url',
      'MCP Nexus API public URL is configured',
      safeMetadata.apiPublicUrl,
    ),
    requiredValue(
      'app_base_url',
      'MCP Nexus web public URL is configured',
      safeMetadata.appBaseUrl,
    ),
    exactValue('auth_mode', 'MCP Nexus auth mode is Keycloak', env.AUTH_MODE, 'keycloak'),
    exactValue('audit_enabled', 'Audit is enabled', env.AUDIT_ENABLED, 'true'),
    exactValue('logging_enabled', 'Operational logging is enabled', env.LOGGING_ENABLED, 'true'),
    noAuthMcpDisabledGuard(env),
    encryptionGuard(env),
    requiredValue(
      'swiggy_provider_slug',
      'Swiggy provider slug is configured',
      safeMetadata.providerSlug,
    ),
    requiredValue(
      'swiggy_mcp_server_slug',
      'Swiggy MCP server slug is configured',
      safeMetadata.mcpServerSlug,
    ),
    requiredValue(
      'swiggy_approved_tool',
      'Approved Swiggy tool wire name is selected',
      safeMetadata.approvedToolWireName,
    ),
    requiredValue(
      'swiggy_blocked_tool',
      'Blocked Swiggy tool wire name is selected',
      safeMetadata.blockedToolWireName,
    ),
    requiredValue('swiggy_operator', 'Validation operator is recorded', safeMetadata.operator),
    requiredValue(
      'swiggy_auth_config_ref',
      'Swiggy OAuth auth config reference is selected',
      safeMetadata.authConfigRef,
    ),
    providerOAuthConfigPresent(providerOAuthConfig),
    presenceOnly(
      'provider_oauth_client_id_present',
      'Provider OAuth client ID is present in runtime config',
      providerOAuthConfig?.clientId,
    ),
    presenceOnly(
      'provider_oauth_client_secret_present',
      'Provider OAuth confidential credential is present in runtime config',
      providerOAuthConfig?.clientSecret,
    ),
    providerOAuthUrlCheck(
      'provider_oauth_authorization_url',
      'Provider OAuth challenge URL is configured',
      providerOAuthConfig?.authorizationUrl,
    ),
    providerOAuthUrlCheck(
      'provider_oauth_token_url',
      'Provider OAuth token URL is configured',
      providerOAuthConfig?.tokenUrl,
    ),
    providerOAuthRequiredScopeCheck(providerOAuthConfig, safeMetadata.approvedRequiredScope),
    exactValue(
      'swiggy_callback_allowlist',
      'Swiggy callback allow-list is confirmed',
      env.SWIGGY_CALLBACK_ALLOWLIST_CONFIRMED,
      'true',
    ),
    exactValue(
      'swiggy_endpoint_active',
      'Swiggy MCP endpoint is confirmed active',
      env.SWIGGY_MCP_ENDPOINT_ACTIVE_CONFIRMED,
      'true',
    ),
    exactValue(
      'swiggy_low_risk_tool',
      'Selected approved Swiggy tool is confirmed low-risk',
      env.SWIGGY_LOW_RISK_TOOL_CONFIRMED,
      'true',
    ),
  ];

  return {
    status: checks.every((check) => check.status === 'pass') ? 'ready' : 'blocked',
    checks,
    safeMetadata,
    sensitiveValues: [
      env.SWIGGY_OAUTH_CLIENT_ID,
      env.SWIGGY_OAUTH_CLIENT_SECRET,
      providerOAuthConfig?.clientId,
      providerOAuthConfig?.clientSecret,
    ],
  };
}

/**
 * Formats a Swiggy live-validation preflight result for sanitized operator evidence.
 */
export function formatSwiggyLivePreflightReport(preflight) {
  const checks = normalizeChecks(preflight?.checks);
  const safeMetadata = normalizeSafeMetadata(preflight?.safeMetadata);
  const status = checks.every((check) => check.status === 'pass') ? 'ready' : 'blocked';

  const lines = [
    'MCP Nexus Swiggy Live Validation Preflight',
    '',
    `Status: ${status.toUpperCase()}`,
    '',
    'Safe Metadata:',
    `- Environment: ${safeMetadata.environment || 'missing'}`,
    `- API public URL: ${safeMetadata.apiPublicUrl || 'missing'}`,
    `- App public URL: ${safeMetadata.appBaseUrl || 'missing'}`,
    `- Provider/MCP: ${formatProviderMcp(safeMetadata)}`,
    `- Approved tool: ${safeMetadata.approvedToolWireName || 'missing'}`,
    `- Blocked tool: ${safeMetadata.blockedToolWireName || 'missing'}`,
    `- Auth config ref: ${safeMetadata.authConfigRef || 'missing'}`,
    `- Operator: ${safeMetadata.operator || 'missing'}`,
    '',
    'Checks:',
    ...checks.map((check) => `- ${check.status.toUpperCase()} ${check.label}`),
  ];

  if (status === 'ready') {
    lines.push('', swiggyPreflightSuccessMessage);
  }

  const report = lines.join('\n');
  assertNoSensitiveSwiggyOutput(report, preflight?.sensitiveValues);
  return report;
}

/**
 * Throws when a Swiggy validation report contains forbidden sensitive text.
 */
export function assertNoSensitiveSwiggyOutput(value, sensitiveValues = []) {
  const serialized = String(value).toLowerCase();

  for (const forbidden of [
    'access_token',
    'refresh_token',
    'authorization',
    'bearer ',
    'cookie',
    'client_secret',
    'client secret',
    'database_url',
    'redis_url',
    'postgres://',
    'postgresql://',
    'redis://',
    'rediss://',
    'password=',
    'token=',
    'api_key=',
    'apikey=',
    'secret=',
    'callback state',
    'state=',
    'code=',
    'ciphertext',
    ...normalizeSensitiveValues(sensitiveValues),
  ]) {
    if (forbidden !== '' && serialized.includes(forbidden)) {
      throw new Error('Swiggy validation report contains sensitive text');
    }
  }
}

function requiredValue(id, label, value) {
  return {
    id,
    label,
    status: readSafeValue(value) === '' ? 'fail' : 'pass',
  };
}

function presenceOnly(id, label, value) {
  return {
    id,
    label,
    status: readSafeValue(value) === '' ? 'fail' : 'pass',
  };
}

function exactValue(id, label, actual, expected) {
  return {
    id,
    label,
    status: readSafeValue(actual) === expected ? 'pass' : 'fail',
  };
}

function providerOAuthConfigPresent(config) {
  return {
    id: 'provider_oauth_config_present',
    label: 'Provider OAuth runtime config is present',
    status: config === null ? 'fail' : 'pass',
  };
}

function providerOAuthUrlCheck(id, label, value) {
  return {
    id,
    label,
    status: readSafePublicUrl(value) === '' ? 'fail' : 'pass',
  };
}

function providerOAuthRequiredScopeCheck(config, requiredScope) {
  if (readSafeValue(requiredScope) === '') {
    return {
      id: 'provider_oauth_required_scope',
      label: 'Provider OAuth scopes are configured for the approved tool',
      status: 'pass',
    };
  }

  return {
    id: 'provider_oauth_required_scope',
    label: 'Provider OAuth scopes include the approved tool required scope',
    status: config?.scopes?.includes(requiredScope) ? 'pass' : 'fail',
  };
}

function noAuthMcpDisabledGuard(env) {
  return {
    id: 'no_auth_mcp_disabled',
    label: 'No-auth MCP mode is disabled for live validation',
    status: readSafeValue(env.ALLOW_NO_AUTH_MCP) === 'false' ? 'pass' : 'fail',
  };
}

function encryptionGuard(env) {
  const environment = readSafeValue(env.MCP_NEXUS_ENV).toLowerCase();
  const encryptionMode = readSafeValue(env.TOKEN_ENCRYPTION_MODE);

  return {
    id: 'token_encryption_guard',
    label: 'Provider token encryption is enabled for live environments',
    status:
      ['uat', 'prod', 'production'].includes(environment) && encryptionMode !== 'kms'
        ? 'fail'
        : 'pass',
  };
}

function readSafeValue(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function readSafePublicUrl(value) {
  const rawValue = readSafeValue(value);

  try {
    const parsedUrl = new URL(rawValue);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return '';
    }

    if (
      parsedUrl.username !== '' ||
      parsedUrl.password !== '' ||
      parsedUrl.search !== '' ||
      parsedUrl.hash !== ''
    ) {
      return '';
    }

    return parsedUrl.toString();
  } catch {
    return '';
  }
}

function readProviderOAuthConfig(rawJson, authConfigRef) {
  const rawValue = readSafeValue(rawJson);
  if (rawValue === '') {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }

    const config = parsed[authConfigRef];
    if (typeof config !== 'object' || config === null || Array.isArray(config)) {
      return null;
    }

    return {
      clientId: readSafeValue(config.clientId),
      clientSecret: readSafeValue(config.clientSecret),
      authorizationUrl: readSafeValue(config.authorizationUrl),
      tokenUrl: readSafeValue(config.tokenUrl),
      scopes: Array.isArray(config.scopes)
        ? config.scopes.map(readSafeValue).filter((scope) => scope !== '')
        : [],
    };
  } catch {
    return null;
  }
}

function normalizeSensitiveValues(sensitiveValues) {
  if (!Array.isArray(sensitiveValues)) {
    return [];
  }

  return sensitiveValues
    .filter((sensitiveValue) => typeof sensitiveValue === 'string')
    .map((sensitiveValue) => sensitiveValue.trim().toLowerCase())
    .filter((sensitiveValue) => sensitiveValue.length >= 8);
}

function normalizeChecks(checks) {
  if (!Array.isArray(checks)) {
    throw new Error('Swiggy validation preflight checks must be an array');
  }

  return checks.map((check) => {
    if (typeof check?.label !== 'string') {
      throw new Error('Swiggy validation preflight check label must be a string');
    }

    if (!['pass', 'fail'].includes(check.status)) {
      throw new Error('Swiggy validation preflight check status must be pass or fail');
    }

    return {
      label: check.label,
      status: check.status,
    };
  });
}

function normalizeSafeMetadata(safeMetadata) {
  return {
    environment: readSafeValue(safeMetadata?.environment),
    apiPublicUrl: readSafePublicUrl(safeMetadata?.apiPublicUrl),
    appBaseUrl: readSafePublicUrl(safeMetadata?.appBaseUrl),
    providerSlug: readSafeValue(safeMetadata?.providerSlug),
    mcpServerSlug: readSafeValue(safeMetadata?.mcpServerSlug),
    approvedToolWireName: readSafeValue(safeMetadata?.approvedToolWireName),
    approvedRequiredScope: readSafeValue(safeMetadata?.approvedRequiredScope),
    blockedToolWireName: readSafeValue(safeMetadata?.blockedToolWireName),
    authConfigRef: readSafeValue(safeMetadata?.authConfigRef),
    operator: readSafeValue(safeMetadata?.operator),
  };
}

function formatProviderMcp(safeMetadata) {
  if (safeMetadata.providerSlug === '' && safeMetadata.mcpServerSlug === '') {
    return 'missing';
  }

  return `${safeMetadata.providerSlug || 'missing'}/${safeMetadata.mcpServerSlug || 'missing'}`;
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  try {
    const preflight = buildSwiggyLivePreflight(process.env);
    console.log(formatSwiggyLivePreflightReport(preflight));
    process.exitCode = preflight.status === 'ready' ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Swiggy validation preflight failed');
    process.exitCode = 1;
  }
}
