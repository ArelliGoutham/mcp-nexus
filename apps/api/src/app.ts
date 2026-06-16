import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import helmet from '@fastify/helmet';
import type { PineConfig } from '@pine-connect/config';
import Fastify from 'fastify';
import type { FastifyInstance, FastifyRequest, FastifyServerOptions } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { Writable } from 'node:stream';

import {
  type ApiAuthService,
  type ApiAuthServiceFactory,
  type ApiAuthServiceFactoryResult,
  type ApiLegacyAuthService,
} from './auth/auth-service-factory.js';
import {
  createKeycloakAuthAdapter,
  type KeycloakAuthAdapter,
} from './auth/keycloak-auth-adapter.js';
import { isSafeAuthScopeValue, isSensitiveAuthQueryKey } from './auth/auth-url-policy.js';
import { registerConnectorConnectionRoute } from './connections/connector-connection-route.js';
import { registerConnectorPermissionRoute } from './connections/connector-permission-route.js';
import { registerDeveloperRoute } from './developer/developer-route.js';
import { registerHighRiskConfirmationRoute } from './high-risk-confirmations/high-risk-confirmation-route.js';
import { registerProviderOAuthRoute } from './provider-oauth/provider-oauth-route.js';
import { registerAdminRoute } from './routes/admin-route.js';
import { registerAuthRoute } from './routes/auth-route.js';
import { registerConnectorDeepLinkRoute } from './routes/connector-deep-link-route.js';
import { registerConnectorRoute } from './routes/connector-route.js';
import { registerHealthRoute } from './routes/health-route.js';
import { registerMarketplaceRoute } from './routes/marketplace-route.js';
import { registerMcpRoute } from './routes/mcp-route.js';
import { registerUserSarRoute } from './routes/user-sar-route.js';
import { registerMcpOAuthRoute } from './oauth/mcp-oauth-route.js';
import {
  createApiServiceFactory,
  type ApiLegacyServiceBundle,
  type ApiServiceBundle,
  type ApiServiceFactory,
} from './runtime/api-service-factory.js';
import { registerOpenApi } from './openapi/openapi-plugin.js';

type ApiResolvedServiceBundle = ApiServiceBundle &
  Required<Pick<ApiServiceBundle, 'auditEventReader'>>;

const REDACTED_LOG_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'Authorization',
  'database.url',
  'redis.url',
  'keycloak.clientSecret',
  'config.database.url',
  'config.redis.url',
  'config.keycloak.clientSecret',
  '*.authorization',
  '*.Authorization',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.clientSecret',
  '*.password',
  '*.apiKey',
  '*.*.token',
  '*.*.accessToken',
  '*.*.refreshToken',
  '*.*.secret',
  '*.*.clientSecret',
  '*.*.password',
  '*.*.apiKey',
];
const REDACTED_URL_VALUE = '[REDACTED]';
const MAX_LOG_URL_SANITIZE_DEPTH = 3;
const MAX_LOG_URL_VALUE_DECODE_PASSES = 2;
const ENCODED_LOG_URL_SYNTAX_PATTERN = /%(?:25|3a|2f|5c|3f|26|23)/iu;
const MALFORMED_LOG_PERCENT_ESCAPE_PATTERN = /%(?![0-9a-f]{2})/iu;
const LOG_URL_DELIMITER_PATTERN = /:\/\/|[?#]/u;
const LOG_URI_SCHEME_PREFIX_PATTERN = /^[a-z][a-z0-9+.-]*:/iu;

type LoggerOptions = Exclude<FastifyServerOptions['logger'], undefined>;

const MAX_REQUEST_ID_LENGTH = 128;
const PRINTABLE_ASCII_PATTERN = /^[\x20-\x7E]+$/;
const REQUIRED_AUTH_SERVICE_METHODS = [
  'continueAsLocalUser',
  'continueWithIdentity',
  'resolveSession',
  'logout',
] as const satisfies readonly (keyof ApiAuthService)[];
const LEGACY_AUTH_SERVICE_METHODS = [
  'continueAsLocalUser',
  'resolveSession',
  'logout',
] as const satisfies readonly (keyof ApiLegacyAuthService)[];
const FULL_ONLY_SERVICE_BUNDLE_KEYS = [
  'connectionService',
  'permissionService',
  'vaultTokenService',
  'runtimeRouterService',
  'highRiskConfirmationService',
  'keycloakAuthStateStore',
  'providerOAuthService',
  'providerTokenRevokeService',
  'providerMcpClient',
  'runtimeSafetyRepository',
  'developerMembershipRepository',
  'mcpServerSubmissionRepository',
  'mcpEndpointValidationRepository',
  'mcpToolPreviewRepository',
  'submissionReviewRepository',
  'mcpEndpointValidationQueue',
  'providerAnalyticsRepository',
  'commercialReadinessRepository',
  'organizationPolicyRepository',
] as const satisfies readonly (keyof ApiServiceBundle)[];
const HEALTH_RATE_LIMIT_EXEMPT_PATH = '/health';
const REQUIRED_REGISTRY_REPOSITORY_METHODS = [
  'upsertCategory',
  'upsertProvider',
  'upsertMcpServer',
  'upsertMcpEndpoint',
  'upsertMcpTool',
  'createAdminProvider',
  'updateAdminProvider',
  'updateAdminProviderStatus',
  'createAdminMcpServer',
  'updateAdminMcpServer',
  'updateAdminMcpServerStatus',
  'listProviderServers',
  'getMcpServerWithTools',
  'listMcpServerCatalog',
  'getAdminRegistrySummary',
  'listAdminProviders',
  'getAdminProvider',
  'listAdminMcpServers',
  'listAdminMcpEndpoints',
  'getAdminMcpEndpoint',
  'recordDiscoveredMcpTools',
  'listAdminMcpTools',
  'updateAdminMcpTool',
  'updateAdminMcpToolStatus',
  'createAdminMcpEndpoint',
  'updateAdminMcpEndpoint',
  'updateAdminMcpEndpointStatus',
] as const satisfies readonly (keyof ApiServiceBundle['registryRepository'])[];
const REQUIRED_DEEP_LINK_SERVICE_METHODS = [
  'create',
  'consume',
] as const satisfies readonly (keyof ApiServiceBundle['deepLinkService'])[];
const REQUIRED_KEYCLOAK_AUTH_STATE_STORE_METHODS = [
  'save',
  'consume',
] as const satisfies readonly (keyof ApiServiceBundle['keycloakAuthStateStore'])[];
const REQUIRED_AUDIT_WRITER_METHODS = [
  'write',
] as const satisfies readonly (keyof ApiServiceBundle['auditWriter'])[];
const REQUIRED_AUDIT_EVENT_READER_METHODS = [
  'listAuditEvents',
  'getOperationsSummary',
] as const satisfies readonly (keyof NonNullable<ApiServiceBundle['auditEventReader']>)[];
const REQUIRED_MCP_OAUTH_SERVICE_METHODS = [
  'registerClient',
  'createAuthorizationCode',
  'exchangeAuthorizationCode',
  'verifyAccessToken',
] as const satisfies readonly (keyof ApiServiceBundle['mcpOAuthService'])[];
const REQUIRED_CONNECTION_SERVICE_METHODS = [
  'getConnectionStatus',
  'completeLocalConnection',
  'completeOAuthConnection',
  'disconnect',
] as const satisfies readonly (keyof ApiServiceBundle['connectionService'])[];
const REQUIRED_PERMISSION_SERVICE_METHODS = [
  'listToolPermissions',
  'setToolPermission',
  'revokeToolPermission',
] as const satisfies readonly (keyof ApiServiceBundle['permissionService'])[];
const REQUIRED_VAULT_TOKEN_SERVICE_METHODS = [
  'storeToken',
  'readAccessToken',
  'revokeTokensForConnection',
] as const satisfies readonly (keyof ApiServiceBundle['vaultTokenService'])[];
const REQUIRED_RUNTIME_ROUTER_SERVICE_METHODS = [
  'listExternalTools',
  'callExternalTool',
] as const satisfies readonly (keyof ApiServiceBundle['runtimeRouterService'])[];
const REQUIRED_HIGH_RISK_CONFIRMATION_SERVICE_METHODS = [
  'createSession',
  'readSession',
  'approveSession',
  'denySession',
  'consumeConfirmation',
] as const satisfies readonly (keyof ApiServiceBundle['highRiskConfirmationService'])[];
const REQUIRED_RUNTIME_SAFETY_REPOSITORY_METHODS = [
  'listRuntimeSafetyControls',
  'activateKillSwitch',
  'deactivateKillSwitch',
  'upsertRateLimitPolicy',
] as const satisfies readonly (keyof ApiServiceBundle['runtimeSafetyRepository'])[];
const REQUIRED_PROVIDER_OAUTH_SERVICE_METHODS = [
  'start',
  'completeCallback',
] as const satisfies readonly (keyof ApiServiceBundle['providerOAuthService'])[];
const REQUIRED_PROVIDER_TOKEN_REVOKE_SERVICE_METHODS = [
  'revokeForDisconnect',
] as const satisfies readonly (keyof ApiServiceBundle['providerTokenRevokeService'])[];
const REQUIRED_PROVIDER_MCP_CLIENT_METHODS = [
  'callTool',
] as const satisfies readonly (keyof ApiServiceBundle['providerMcpClient'])[];
const REQUIRED_DEVELOPER_MEMBERSHIP_REPOSITORY_METHODS = [
  'createMembership',
  'updateMembership',
  'listActiveMembershipsForUser',
  'listAdminMemberships',
  'findMembershipById',
] as const satisfies readonly (keyof ApiServiceBundle['developerMembershipRepository'])[];
const REQUIRED_PROVIDER_SUBMISSION_REPOSITORY_METHODS = [
  'createDraft',
  'listForDeveloper',
  'updateDeveloperDraft',
  'submitDeveloperDraft',
  'listForAdminReview',
  'findById',
  'reviewSubmission',
] as const satisfies readonly (keyof ApiServiceBundle['providerSubmissionRepository'])[];
const REQUIRED_MCP_SERVER_SUBMISSION_REPOSITORY_METHODS = [
  'createDraft',
  'listForDeveloper',
  'updateDeveloperDraft',
  'submitDeveloperDraft',
  'listForAdminReview',
  'findById',
  'findPromotionDetailsById',
  'reviewSubmission',
] as const satisfies readonly (keyof ApiServiceBundle['mcpServerSubmissionRepository'])[];
const REQUIRED_MCP_ENDPOINT_VALIDATION_REPOSITORY_METHODS = [
  'createQueuedRun',
  'listForDeveloperSubmission',
  'listForAdminSubmission',
  'claimQueuedRun',
  'writeCheckResult',
  'completeRun',
  'findBackendTargetByRunId',
  'findLatestByEndpointSubmissionId',
] as const satisfies readonly (keyof ApiServiceBundle['mcpEndpointValidationRepository'])[];
const REQUIRED_MCP_TOOL_PREVIEW_REPOSITORY_METHODS = [
  'createRun',
  'completeRunWithItems',
  'listForDeveloperSubmission',
  'listForAdminSubmission',
  'upsertSuggestionForDeveloper',
  'markImported',
  'findBackendTargetByEndpointSubmissionId',
  'findImportTargetForAdminRun',
] as const satisfies readonly (keyof ApiServiceBundle['mcpToolPreviewRepository'])[];
const REQUIRED_SUBMISSION_REVIEW_REPOSITORY_METHODS = [
  'listQueueSummaries',
  'getAdminDetail',
  'createEvent',
  'upsertChecklist',
  'listDeveloperFeedbackForUser',
  'getDeveloperDetail',
] as const satisfies readonly (keyof ApiServiceBundle['submissionReviewRepository'])[];
const REQUIRED_MARKETPLACE_LISTING_REPOSITORY_METHODS = [
  'createDraft',
  'listForDeveloper',
  'findForDeveloper',
  'updateDeveloperDraft',
  'submitDeveloperDraft',
  'listForAdmin',
  'findForAdmin',
  'reviewListing',
  'publishListing',
  'unpublishListing',
  'getPublishEligibility',
  'listForUserMarketplace',
  'findForUserMarketplace',
  'listBadgesForAdmin',
  'listBadgesForDeveloper',
  'listActiveBadgesForListings',
  'getBadgeGrantEligibility',
  'grantBadge',
  'revokeBadge',
] as const satisfies readonly (keyof ApiServiceBundle['marketplaceListingRepository'])[];
const REQUIRED_PROVIDER_ANALYTICS_REPOSITORY_METHODS = [
  'getProviderAnalyticsSummary',
] as const satisfies readonly (keyof ApiServiceBundle['providerAnalyticsRepository'])[];
const REQUIRED_COMMERCIAL_READINESS_REPOSITORY_METHODS = [
  'listProfiles',
  'getProfile',
  'upsertProfile',
  'createUsageReport',
  'getUsageReport',
  'listUsageReports',
] as const satisfies readonly (keyof ApiServiceBundle['commercialReadinessRepository'])[];
const REQUIRED_ORGANIZATION_POLICY_REPOSITORY_METHODS = [
  'listPolicyTemplates',
  'getPolicyForOrganization',
  'upsertPolicy',
  'applyTemplate',
  'findActiveMembershipForUser',
  'findPolicyForUser',
  'findPolicyForOrganization',
  'ensureLocalDefaultOrganization',
] as const satisfies readonly (keyof ApiServiceBundle['organizationPolicyRepository'])[];
const REQUIRED_MCP_ENDPOINT_VALIDATION_QUEUE_METHODS = [
  'enqueue',
] as const satisfies readonly (keyof ApiServiceBundle['mcpEndpointValidationQueue'])[];

/**
 * Optional service overrides used by tests to avoid live PostgreSQL or Keycloak dependencies.
 */
export interface ApiAppOverrides {
  /** Factory for test or production API service dependencies. */
  readonly serviceFactory?: ApiServiceFactory;
  /** Optional logger destination used by tests that assert structured log output. */
  readonly loggerStream?: Writable;
  /** Deprecated compatibility override for auth-only tests. */
  readonly authServiceFactory?:
    | ApiAuthServiceFactory
    | (() =>
        | Promise<ApiAuthService | ApiLegacyAuthService>
        | ApiAuthService
        | ApiLegacyAuthService);
  /** Keycloak adapter used by auth routes. */
  readonly keycloakAuthAdapter?: KeycloakAuthAdapter;
}

function buildLoggerOptions(config: PineConfig, loggerStream?: Writable): LoggerOptions {
  if (!config.logging.enabled) {
    return false;
  }

  return {
    level: config.logging.level,
    redact: REDACTED_LOG_PATHS,
    serializers: {
      req: serializeRequestForLogs,
    },
    ...(loggerStream ? { stream: loggerStream } : {}),
  };
}

function serializeRequestForLogs(request: FastifyRequest): {
  readonly method: string;
  readonly url?: string;
  readonly host?: string;
  readonly remoteAddress?: string;
  readonly remotePort?: number;
} {
  const serialized: {
    method: string;
    url?: string;
    host?: string;
    remoteAddress?: string;
    remotePort?: number;
  } = {
    method: request.method,
    url: sanitizeRequestUrlForLogs(request.url),
    host: request.host ?? request.hostname,
    remoteAddress: request.ip,
  };

  if (request.socket.remotePort !== undefined) {
    serialized.remotePort = request.socket.remotePort;
  }

  return serialized;
}

function sanitizeRequestUrlForLogs(rawUrl: string): string {
  return sanitizeUrlLikeValueForLogs(rawUrl, 0);
}

function sanitizeUrlLikeValueForLogs(rawValue: string, depth: number): string {
  try {
    const parsed = new URL(rawValue, 'http://pine-connect.local');
    sanitizeUrlSearchParamsForLogs(parsed.searchParams, depth, parsed.pathname);
    parsed.hash = '';

    return `${parsed.pathname}${parsed.search}`.replaceAll(
      encodeURIComponent(REDACTED_URL_VALUE),
      REDACTED_URL_VALUE,
    );
  } catch {
    return rawValue.split('?')[0] ?? '';
  }
}

function sanitizeUrlSearchParamsForLogs(
  searchParams: URLSearchParams,
  depth: number,
  pathname: string,
): void {
  for (const key of Array.from(searchParams.keys())) {
    const values = searchParams.getAll(key);
    searchParams.delete(key);

    for (const value of values) {
      searchParams.append(key, sanitizeUrlQueryValueForLogs(key, value, depth, pathname));
    }
  }
}

function sanitizeUrlQueryValueForLogs(
  key: string,
  value: string,
  depth: number,
  pathname: string,
): string {
  if (isRawMarketplaceSearchQueryKey(pathname, key)) {
    return REDACTED_URL_VALUE;
  }

  if (isAuthScopeQueryKey(key)) {
    return isSafeAuthScopeValue(value) ? value : REDACTED_URL_VALUE;
  }

  if (isSensitiveUrlQueryKey(key)) {
    return REDACTED_URL_VALUE;
  }

  if (hasRemainingEncodedUrlSyntaxForLogs(value)) {
    return REDACTED_URL_VALUE;
  }

  if (depth >= MAX_LOG_URL_SANITIZE_DEPTH) {
    return isUrlLikeValueAtSanitizeLimit(value) ? REDACTED_URL_VALUE : value;
  }

  const urlLikeValues = findUrlLikeLogValueVariants(value);
  if (urlLikeValues.length === 0) {
    return value;
  }

  const mostDecodedUrlLikeValue = urlLikeValues[urlLikeValues.length - 1];
  if (!mostDecodedUrlLikeValue || hasUnparseableUrlLikeLogValueVariant(value)) {
    return REDACTED_URL_VALUE;
  }

  return sanitizeUrlLikeValueForLogs(mostDecodedUrlLikeValue, depth + 1);
}

function isRawMarketplaceSearchQueryKey(pathname: string, key: string): boolean {
  return (
    pathname === '/marketplace/listings' &&
    key.toLowerCase().replace(/[^a-z0-9]/gu, '') === 'query'
  );
}

function isSensitiveUrlQueryKey(key: string): boolean {
  return isSensitiveAuthQueryKey(key);
}

function isAuthScopeQueryKey(key: string): boolean {
  return key.toLowerCase().replace(/[^a-z0-9]/gu, '') === 'scope';
}

function isUrlLikeLogValue(value: string): boolean {
  return findUrlLikeLogValueVariants(value).length > 0;
}

function findUrlLikeLogValueVariants(value: string): readonly string[] {
  return decodeLogUrlValueVariants(value).filter((variant) => isUrlLikeLogValueVariant(variant));
}

function hasUnparseableUrlLikeLogValueVariant(value: string): boolean {
  for (const variant of findUrlLikeLogValueVariants(value)) {
    try {
      new URL(variant, 'http://pine-connect.local');
    } catch {
      return true;
    }
  }

  return false;
}

function isUrlLikeLogValueVariant(value: string): boolean {
  return (
    value.startsWith('/') ||
    value.startsWith('./') ||
    value.startsWith('../') ||
    LOG_URI_SCHEME_PREFIX_PATTERN.test(value) ||
    value.includes('?') ||
    value.includes('#')
  );
}

function isUrlLikeValueAtSanitizeLimit(value: string): boolean {
  return isUrlLikeLogValue(value) || ENCODED_LOG_URL_SYNTAX_PATTERN.test(value);
}

function decodeLogUrlValueVariants(value: string): readonly string[] {
  const variants = [value];
  let current = value;

  for (let pass = 0; pass < MAX_LOG_URL_VALUE_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      break;
    }

    if (decoded === current) {
      break;
    }

    variants.push(decoded);
    current = decoded;
  }

  return variants;
}

function hasRemainingEncodedUrlSyntaxForLogs(value: string): boolean {
  let current = value;

  for (let pass = 0; pass < MAX_LOG_URL_VALUE_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      if (hasMalformedPercentEscapeWithUrlDelimiterForLogs(current)) {
        return true;
      }
      return ENCODED_LOG_URL_SYNTAX_PATTERN.test(current);
    }

    if (decoded === current) {
      return false;
    }

    current = decoded;
  }

  return ENCODED_LOG_URL_SYNTAX_PATTERN.test(current);
}

function hasMalformedPercentEscapeWithUrlDelimiterForLogs(value: string): boolean {
  return MALFORMED_LOG_PERCENT_ESCAPE_PATTERN.test(value) && LOG_URL_DELIMITER_PATTERN.test(value);
}

function resolveRequestId(requestId: string | string[] | undefined): string {
  if (
    typeof requestId === 'string' &&
    requestId.trim().length > 0 &&
    requestId.length <= MAX_REQUEST_ID_LENGTH &&
    PRINTABLE_ASCII_PATTERN.test(requestId)
  ) {
    return requestId;
  }

  return randomUUID();
}

/**
 * Builds the Fastify API app with security plugins, request IDs, logging, and routes registered.
 */
export async function buildApiApp(
  config: PineConfig,
  overrides: ApiAppOverrides = {},
): Promise<FastifyInstance> {
  const app = Fastify<Server>({
    logger: buildLoggerOptions(config, overrides.loggerStream),
    bodyLimit: config.http.bodyLimitBytes,
    genReqId: (request) => {
      return resolveRequestId(request.headers['x-request-id']);
    },
  });
  const serviceBundle = overrides.serviceFactory
    ? await normalizeServiceFactory(overrides.serviceFactory)
    : await normalizeAuthServiceFactory(
        overrides.authServiceFactory ?? createApiServiceFactory(config),
      );

  await app.register(helmet);
  await app.register(cors, {
    credentials: true,
    origin: config.urls.appBaseUrl,
  });
  await app.register(cookie, {
    secret: config.session.secret,
  });
  await app.register(formbody);
  registerHttpRateLimit(app, config);
  await registerOpenApi(app, config);
  await registerHealthRoute(app, config);
  await registerAuthRoute(app, config, {
    authService: serviceBundle.authService,
    keycloakAuthAdapter: overrides.keycloakAuthAdapter ?? createKeycloakAuthAdapter(config),
    keycloakAuthStateStore: serviceBundle.keycloakAuthStateStore,
    auditWriter: serviceBundle.auditWriter,
  });
  await registerAdminRoute(app, config, {
    authService: serviceBundle.authService,
    registryRepository: serviceBundle.registryRepository,
    auditWriter: serviceBundle.auditWriter,
    auditEventReader: serviceBundle.auditEventReader,
    providerMcpClient: serviceBundle.providerMcpClient,
    runtimeSafetyRepository: serviceBundle.runtimeSafetyRepository,
    developerMembershipRepository: serviceBundle.developerMembershipRepository,
    providerSubmissionRepository: serviceBundle.providerSubmissionRepository,
    mcpServerSubmissionRepository: serviceBundle.mcpServerSubmissionRepository,
    mcpEndpointValidationRepository: serviceBundle.mcpEndpointValidationRepository,
    mcpToolPreviewRepository: serviceBundle.mcpToolPreviewRepository,
    submissionReviewRepository: serviceBundle.submissionReviewRepository,
    marketplaceListingRepository: serviceBundle.marketplaceListingRepository,
    commercialReadinessRepository: serviceBundle.commercialReadinessRepository,
    providerAnalyticsRepository: serviceBundle.providerAnalyticsRepository,
    organizationPolicyRepository: serviceBundle.organizationPolicyRepository,
  });
  await registerConnectorRoute(app, config, {
    authService: serviceBundle.authService,
    registryRepository: serviceBundle.registryRepository,
    auditWriter: serviceBundle.auditWriter,
  });
  registerUserSarRoute(app, config, {
    authService: serviceBundle.authService,
    auditWriter: serviceBundle.auditWriter,
    auditEventReader: serviceBundle.auditEventReader,
    userRepository: serviceBundle.userRepository,
    connectionRepository: serviceBundle.connectionRepository,
    permissionRepository: serviceBundle.permissionRepository,
  });
  await registerMarketplaceRoute(app, config, {
    authService: serviceBundle.authService,
    marketplaceListingRepository: serviceBundle.marketplaceListingRepository,
    organizationPolicyRepository: serviceBundle.organizationPolicyRepository,
    auditWriter: serviceBundle.auditWriter,
  });
  registerDeveloperRoute(app, config, {
    authService: serviceBundle.authService,
    auditWriter: serviceBundle.auditWriter,
    developerMembershipRepository: serviceBundle.developerMembershipRepository,
    providerSubmissionRepository: serviceBundle.providerSubmissionRepository,
    mcpServerSubmissionRepository: serviceBundle.mcpServerSubmissionRepository,
    mcpEndpointValidationRepository: serviceBundle.mcpEndpointValidationRepository,
    mcpEndpointValidationQueue: serviceBundle.mcpEndpointValidationQueue,
    mcpToolPreviewRepository: serviceBundle.mcpToolPreviewRepository,
    submissionReviewRepository: serviceBundle.submissionReviewRepository,
    providerMcpClient: serviceBundle.providerMcpClient,
    marketplaceListingRepository: serviceBundle.marketplaceListingRepository,
    providerAnalyticsRepository: serviceBundle.providerAnalyticsRepository,
  });
  await registerConnectorDeepLinkRoute(app, config, {
    authService: serviceBundle.authService,
    deepLinkService: serviceBundle.deepLinkService,
    auditWriter: serviceBundle.auditWriter,
  });
  await registerConnectorConnectionRoute(app, config, {
    authService: serviceBundle.authService,
    registryRepository: serviceBundle.registryRepository,
    connectionService: serviceBundle.connectionService,
    vaultTokenService: serviceBundle.vaultTokenService,
    providerTokenRevokeService: serviceBundle.providerTokenRevokeService,
  });
  await registerProviderOAuthRoute(app, config, {
    authService: serviceBundle.authService,
    providerOAuthService: serviceBundle.providerOAuthService,
  });
  await registerConnectorPermissionRoute(app, config, {
    authService: serviceBundle.authService,
    registryRepository: serviceBundle.registryRepository,
    permissionService: serviceBundle.permissionService,
  });
  await registerHighRiskConfirmationRoute(app, config, {
    authService: serviceBundle.authService,
    highRiskConfirmationService: serviceBundle.highRiskConfirmationService,
    auditWriter: serviceBundle.auditWriter,
  });
  await registerMcpOAuthRoute(app, config, {
    authService: serviceBundle.authService,
    mcpOAuthService: serviceBundle.mcpOAuthService,
    auditWriter: serviceBundle.auditWriter,
  });
  await registerMcpRoute(app, config, {
    auditWriter: serviceBundle.auditWriter,
    authService: serviceBundle.authService,
    deepLinkService: serviceBundle.deepLinkService,
    mcpOAuthService: serviceBundle.mcpOAuthService,
    registryRepository: serviceBundle.registryRepository,
    runtimeRouterService: serviceBundle.runtimeRouterService,
  });

  if (serviceBundle.close) {
    app.addHook('onClose', async () => {
      await serviceBundle.close?.();
    });
  }

  return app;
}

/**
 * Extracts the `sub` claim from a JWT without validating the signature.
 * Used ONLY for rate-limit bucketing — NOT for authentication or authorization.
 * The worst case of a spoofed sub is that the attacker creates their own bucket.
 */
function extractJwtSubjectUnsafe(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1]!, 'base64url').toString('utf8'),
    ) as unknown;
    if (payload === null || typeof payload !== 'object') return null;
    const sub = (payload as Record<string, unknown>)['sub'];
    return typeof sub === 'string' && sub.length > 0 ? sub : null;
  } catch {
    return null;
  }
}

function registerHttpRateLimit(app: FastifyInstance, config: PineConfig): void {
  if (!config.http.rateLimitEnabled) {
    return;
  }

  const ipBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const userBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const windowMs = config.http.rateLimitWindowSeconds * 1000;

  const checkBucket = (
    buckets: Map<string, { count: number; resetAtMs: number }>,
    key: string,
    nowMs: number,
  ): { readonly allowed: boolean; readonly retryAfterSeconds: number } => {
    const existing = buckets.get(key);
    const bucket =
      existing === undefined || existing.resetAtMs <= nowMs
        ? { count: 0, resetAtMs: nowMs + windowMs }
        : existing;

    bucket.count += 1;
    buckets.set(key, bucket);

    if (bucket.count <= config.http.rateLimitMaxRequests) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000)),
    };
  };

  app.addHook('onRequest', (request, reply, done) => {
    const requestPath = request.url.split('?', 1)[0] ?? request.url;
    if (requestPath === HEALTH_RATE_LIMIT_EXEMPT_PATH) {
      done();
      return;
    }

    const nowMs = Date.now();

    // IP-based rate limit
    const ipKey = request.ip || request.socket.remoteAddress || 'unknown';
    const ipResult = checkBucket(ipBuckets, ipKey, nowMs);
    if (!ipResult.allowed) {
      reply.header('retry-after', String(ipResult.retryAfterSeconds));
      reply.code(429).send({
        error: 'rate_limit_exceeded',
        message: 'Too many requests.',
      });
      return;
    }

    // Per-user rate limit (authenticated requests only)
    // Read the raw Cookie header — @fastify/cookie may not be parsed at this hook stage
    const cookieHeader = request.headers.cookie ?? '';
    const cookieName = config.session.cookieName;
    const cookieMatch = cookieHeader
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${cookieName}=`));
    if (cookieMatch !== undefined) {
      const sessionToken = cookieMatch.slice(cookieName.length + 1);
      const userId = extractJwtSubjectUnsafe(sessionToken);
      if (userId !== null) {
        const userResult = checkBucket(userBuckets, userId, nowMs);
        if (!userResult.allowed) {
          reply.header('retry-after', String(userResult.retryAfterSeconds));
          reply.code(429).send({
            error: 'rate_limit_exceeded',
            message: 'Too many requests.',
          });
          return;
        }
      }
    }

    done();
  });
}

async function normalizeServiceFactory(factory: ApiServiceFactory): Promise<ApiResolvedServiceBundle> {
  const result = await factory();
  if (!isApiServiceBundle(result)) {
    if (!hasFullServiceBundleSurface(result) && isLegacyApiServiceBundle(result)) {
      const authService = normalizeApiAuthService(
        (result as { readonly authService?: unknown }).authService,
      );

      if (!authService) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'auditEventReader' in result &&
        !isAuditEventReader((result as { readonly auditEventReader?: unknown }).auditEventReader)
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'keycloakAuthStateStore' in result &&
        !isKeycloakAuthStateStore(
          (result as { readonly keycloakAuthStateStore?: unknown }).keycloakAuthStateStore,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'vaultTokenService' in result &&
        !isVaultTokenService((result as { readonly vaultTokenService?: unknown }).vaultTokenService)
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'runtimeRouterService' in result &&
        !isRuntimeRouterService(
          (result as { readonly runtimeRouterService?: unknown }).runtimeRouterService,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'highRiskConfirmationService' in result &&
        !isHighRiskConfirmationService(
          (result as { readonly highRiskConfirmationService?: unknown })
            .highRiskConfirmationService,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'providerOAuthService' in result &&
        !isProviderOAuthService(
          (result as { readonly providerOAuthService?: unknown }).providerOAuthService,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'providerTokenRevokeService' in result &&
        !isProviderTokenRevokeService(
          (result as { readonly providerTokenRevokeService?: unknown }).providerTokenRevokeService,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        ('connectionService' in result || 'vaultTokenService' in result) &&
        !isProviderTokenRevokeService(
          (result as { readonly providerTokenRevokeService?: unknown }).providerTokenRevokeService,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'providerMcpClient' in result &&
        !isProviderMcpClient(
          (result as { readonly providerMcpClient?: unknown }).providerMcpClient,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'developerMembershipRepository' in result &&
        !isDeveloperMembershipRepository(
          (result as { readonly developerMembershipRepository?: unknown })
            .developerMembershipRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'providerSubmissionRepository' in result &&
        !isProviderSubmissionRepository(
          (result as { readonly providerSubmissionRepository?: unknown })
            .providerSubmissionRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'mcpServerSubmissionRepository' in result &&
        !isMcpServerSubmissionRepository(
          (result as { readonly mcpServerSubmissionRepository?: unknown })
            .mcpServerSubmissionRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'mcpEndpointValidationRepository' in result &&
        !isMcpEndpointValidationRepository(
          (result as { readonly mcpEndpointValidationRepository?: unknown })
            .mcpEndpointValidationRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'mcpToolPreviewRepository' in result &&
        !isMcpToolPreviewRepository(
          (result as { readonly mcpToolPreviewRepository?: unknown })
            .mcpToolPreviewRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'submissionReviewRepository' in result &&
        !isSubmissionReviewRepository(
          (result as { readonly submissionReviewRepository?: unknown })
            .submissionReviewRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'marketplaceListingRepository' in result &&
        !isMarketplaceListingRepository(
          (result as { readonly marketplaceListingRepository?: unknown })
            .marketplaceListingRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'providerAnalyticsRepository' in result &&
        !isProviderAnalyticsRepository(
          (result as { readonly providerAnalyticsRepository?: unknown })
            .providerAnalyticsRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'commercialReadinessRepository' in result &&
        !isCommercialReadinessRepository(
          (result as { readonly commercialReadinessRepository?: unknown })
            .commercialReadinessRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'organizationPolicyRepository' in result &&
        !isOrganizationPolicyRepository(
          (result as { readonly organizationPolicyRepository?: unknown })
            .organizationPolicyRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'mcpEndpointValidationQueue' in result &&
        !isMcpEndpointValidationQueue(
          (result as { readonly mcpEndpointValidationQueue?: unknown })
            .mcpEndpointValidationQueue,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      if (
        'runtimeSafetyRepository' in result &&
        !isRuntimeSafetyRepository(
          (result as { readonly runtimeSafetyRepository?: unknown }).runtimeSafetyRepository,
        )
      ) {
        throw new Error('Pine Connect API service factory returned an invalid service bundle.');
      }

      return {
        ...result,
        authService,
        keycloakAuthStateStore: isKeycloakAuthStateStore(
          (result as { readonly keycloakAuthStateStore?: unknown }).keycloakAuthStateStore,
        )
          ? (
              result as {
                readonly keycloakAuthStateStore: ApiServiceBundle['keycloakAuthStateStore'];
              }
            ).keycloakAuthStateStore
          : createUnsupportedKeycloakAuthStateStore(),
        connectionService: isConnectionService(
          (result as { readonly connectionService?: unknown }).connectionService,
        )
          ? (result as { readonly connectionService: ApiServiceBundle['connectionService'] })
              .connectionService
          : createUnsupportedConnectionService(),
        permissionService: isPermissionService(
          (result as { readonly permissionService?: unknown }).permissionService,
        )
          ? (result as { readonly permissionService: ApiServiceBundle['permissionService'] })
              .permissionService
          : createUnsupportedPermissionService(),
        vaultTokenService: isVaultTokenService(
          (result as { readonly vaultTokenService?: unknown }).vaultTokenService,
        )
          ? (result as { readonly vaultTokenService: ApiServiceBundle['vaultTokenService'] })
              .vaultTokenService
          : createUnsupportedVaultTokenService(),
        runtimeRouterService: isRuntimeRouterService(
          (result as { readonly runtimeRouterService?: unknown }).runtimeRouterService,
        )
          ? (result as { readonly runtimeRouterService: ApiServiceBundle['runtimeRouterService'] })
              .runtimeRouterService
          : createUnsupportedRuntimeRouterService(),
        highRiskConfirmationService: isHighRiskConfirmationService(
          (result as { readonly highRiskConfirmationService?: unknown })
            .highRiskConfirmationService,
        )
          ? (
              result as {
                readonly highRiskConfirmationService: ApiServiceBundle['highRiskConfirmationService'];
              }
            ).highRiskConfirmationService
          : createUnsupportedHighRiskConfirmationService(),
        providerOAuthService: isProviderOAuthService(
          (result as { readonly providerOAuthService?: unknown }).providerOAuthService,
        )
          ? (result as { readonly providerOAuthService: ApiServiceBundle['providerOAuthService'] })
              .providerOAuthService
          : createUnsupportedProviderOAuthService(),
        providerTokenRevokeService: isProviderTokenRevokeService(
          (result as { readonly providerTokenRevokeService?: unknown }).providerTokenRevokeService,
        )
          ? (
              result as {
                readonly providerTokenRevokeService: ApiServiceBundle['providerTokenRevokeService'];
              }
            ).providerTokenRevokeService
          : createUnsupportedProviderTokenRevokeService(),
        providerMcpClient: isProviderMcpClient(
          (result as { readonly providerMcpClient?: unknown }).providerMcpClient,
        )
          ? (result as { readonly providerMcpClient: ApiServiceBundle['providerMcpClient'] })
              .providerMcpClient
          : createUnsupportedProviderMcpClient(),
        developerMembershipRepository: isDeveloperMembershipRepository(
          (result as { readonly developerMembershipRepository?: unknown })
            .developerMembershipRepository,
        )
          ? (
              result as {
                readonly developerMembershipRepository: ApiServiceBundle['developerMembershipRepository'];
              }
            ).developerMembershipRepository
          : createUnsupportedDeveloperMembershipRepository(),
        providerSubmissionRepository: isProviderSubmissionRepository(
          (result as { readonly providerSubmissionRepository?: unknown })
            .providerSubmissionRepository,
        )
          ? (
              result as {
                readonly providerSubmissionRepository: ApiServiceBundle['providerSubmissionRepository'];
              }
            ).providerSubmissionRepository
          : createUnsupportedProviderSubmissionRepository(),
        mcpServerSubmissionRepository: isMcpServerSubmissionRepository(
          (result as { readonly mcpServerSubmissionRepository?: unknown })
            .mcpServerSubmissionRepository,
        )
          ? (
              result as {
                readonly mcpServerSubmissionRepository: ApiServiceBundle['mcpServerSubmissionRepository'];
              }
            ).mcpServerSubmissionRepository
          : createUnsupportedMcpServerSubmissionRepository(),
        mcpEndpointValidationRepository: isMcpEndpointValidationRepository(
          (result as { readonly mcpEndpointValidationRepository?: unknown })
            .mcpEndpointValidationRepository,
        )
          ? (
              result as {
                readonly mcpEndpointValidationRepository: ApiServiceBundle['mcpEndpointValidationRepository'];
              }
            ).mcpEndpointValidationRepository
          : createUnsupportedMcpEndpointValidationRepository(),
        mcpToolPreviewRepository: isMcpToolPreviewRepository(
          (result as { readonly mcpToolPreviewRepository?: unknown })
            .mcpToolPreviewRepository,
        )
          ? (
              result as {
                readonly mcpToolPreviewRepository: ApiServiceBundle['mcpToolPreviewRepository'];
              }
            ).mcpToolPreviewRepository
          : createUnsupportedMcpToolPreviewRepository(),
        submissionReviewRepository: isSubmissionReviewRepository(
          (result as { readonly submissionReviewRepository?: unknown })
            .submissionReviewRepository,
        )
          ? (
              result as {
                readonly submissionReviewRepository: ApiServiceBundle['submissionReviewRepository'];
              }
            ).submissionReviewRepository
          : createUnsupportedSubmissionReviewRepository(),
        marketplaceListingRepository: isMarketplaceListingRepository(
          (result as { readonly marketplaceListingRepository?: unknown })
            .marketplaceListingRepository,
        )
          ? (
              result as {
                readonly marketplaceListingRepository: ApiServiceBundle['marketplaceListingRepository'];
              }
            ).marketplaceListingRepository
          : createUnsupportedMarketplaceListingRepository(),
        providerAnalyticsRepository: isProviderAnalyticsRepository(
          (result as { readonly providerAnalyticsRepository?: unknown })
            .providerAnalyticsRepository,
        )
          ? (
              result as {
                readonly providerAnalyticsRepository: ApiServiceBundle['providerAnalyticsRepository'];
              }
            ).providerAnalyticsRepository
          : createUnsupportedProviderAnalyticsRepository(),
        commercialReadinessRepository: isCommercialReadinessRepository(
          (result as { readonly commercialReadinessRepository?: unknown })
            .commercialReadinessRepository,
        )
          ? (
              result as {
                readonly commercialReadinessRepository: ApiServiceBundle['commercialReadinessRepository'];
              }
            ).commercialReadinessRepository
          : createUnsupportedCommercialReadinessRepository(),
        organizationPolicyRepository: isOrganizationPolicyRepository(
          (result as { readonly organizationPolicyRepository?: unknown })
            .organizationPolicyRepository,
        )
          ? (
              result as {
                readonly organizationPolicyRepository: ApiServiceBundle['organizationPolicyRepository'];
              }
            ).organizationPolicyRepository
          : createUnsupportedOrganizationPolicyRepository(),
        mcpEndpointValidationQueue: isMcpEndpointValidationQueue(
          (result as { readonly mcpEndpointValidationQueue?: unknown })
            .mcpEndpointValidationQueue,
        )
          ? (
              result as {
                readonly mcpEndpointValidationQueue: ApiServiceBundle['mcpEndpointValidationQueue'];
              }
            ).mcpEndpointValidationQueue
          : createUnsupportedMcpEndpointValidationQueue(),
        runtimeSafetyRepository: isRuntimeSafetyRepository(
          (result as { readonly runtimeSafetyRepository?: unknown }).runtimeSafetyRepository,
        )
          ? (
              result as {
                readonly runtimeSafetyRepository: ApiServiceBundle['runtimeSafetyRepository'];
              }
            ).runtimeSafetyRepository
          : createUnsupportedRuntimeSafetyRepository(),
        auditEventReader: isAuditEventReader(
          (result as { readonly auditEventReader?: unknown }).auditEventReader,
        )
          ? (
              result as {
                readonly auditEventReader: NonNullable<ApiServiceBundle['auditEventReader']>;
              }
            ).auditEventReader
          : createUnsupportedAuditEventReader(),
        userRepository:
          (result as { readonly userRepository?: ApiServiceBundle['userRepository'] })
            .userRepository ?? { findById: () => Promise.resolve(null) },
        connectionRepository:
          (result as { readonly connectionRepository?: ApiServiceBundle['connectionRepository'] })
            .connectionRepository ?? { findByUserId: () => Promise.resolve([]) },
        permissionRepository:
          (result as { readonly permissionRepository?: ApiServiceBundle['permissionRepository'] })
            .permissionRepository ?? { findByUserId: () => Promise.resolve([]) },
      };
    }

    throw new Error('Pine Connect API service factory returned an invalid service bundle.');
  }

  return result;
}

async function normalizeAuthServiceFactory(
  factory: ApiAppOverrides['authServiceFactory'],
): Promise<ApiResolvedServiceBundle> {
  if (!factory) {
    throw new Error('Pine Connect auth service factory is required.');
  }

  const result = await factory();
  if (isApiServiceBundle(result)) {
    return result;
  }
  if (isAuthServiceFactoryResult(result)) {
    const authService = normalizeApiAuthService(result.authService);

    if (!authService) {
      throw new Error('Pine Connect API auth service factory returned an invalid auth service.');
    }

    return {
      ...result,
      authService,
      registryRepository: createUnsupportedRegistryRepository(),
      deepLinkService: createUnsupportedDeepLinkService(),
      keycloakAuthStateStore: createUnsupportedKeycloakAuthStateStore(),
      auditWriter: createUnsupportedAuditWriter(),
      auditEventReader: createUnsupportedAuditEventReader(),
      mcpOAuthService: createUnsupportedMcpOAuthService(),
      connectionService: createUnsupportedConnectionService(),
      permissionService: createUnsupportedPermissionService(),
      vaultTokenService: createUnsupportedVaultTokenService(),
      runtimeRouterService: createUnsupportedRuntimeRouterService(),
      highRiskConfirmationService: createUnsupportedHighRiskConfirmationService(),
      runtimeSafetyRepository: createUnsupportedRuntimeSafetyRepository(),
      providerOAuthService: createUnsupportedProviderOAuthService(),
      providerTokenRevokeService: createUnsupportedProviderTokenRevokeService(),
      providerMcpClient: createUnsupportedProviderMcpClient(),
      developerMembershipRepository: createUnsupportedDeveloperMembershipRepository(),
      providerSubmissionRepository: createUnsupportedProviderSubmissionRepository(),
      mcpServerSubmissionRepository: createUnsupportedMcpServerSubmissionRepository(),
      mcpEndpointValidationRepository: createUnsupportedMcpEndpointValidationRepository(),
      mcpToolPreviewRepository: createUnsupportedMcpToolPreviewRepository(),
      submissionReviewRepository: createUnsupportedSubmissionReviewRepository(),
      marketplaceListingRepository: createUnsupportedMarketplaceListingRepository(),
      providerAnalyticsRepository: createUnsupportedProviderAnalyticsRepository(),
      commercialReadinessRepository: createUnsupportedCommercialReadinessRepository(),
      organizationPolicyRepository: createUnsupportedOrganizationPolicyRepository(),
      mcpEndpointValidationQueue: createUnsupportedMcpEndpointValidationQueue(),
      userRepository: { findById: () => Promise.resolve(null) },
      connectionRepository: { findByUserId: () => Promise.resolve([]) },
      permissionRepository: { findByUserId: () => Promise.resolve([]) },
    };
  }
  const authService = normalizeApiAuthService(result);
  if (!authService) {
    throw new Error('Pine Connect API auth service factory returned an invalid auth service.');
  }

  return {
    authService,
    registryRepository: createUnsupportedRegistryRepository(),
    deepLinkService: createUnsupportedDeepLinkService(),
    keycloakAuthStateStore: createUnsupportedKeycloakAuthStateStore(),
    auditWriter: createUnsupportedAuditWriter(),
    auditEventReader: createUnsupportedAuditEventReader(),
    mcpOAuthService: createUnsupportedMcpOAuthService(),
    connectionService: createUnsupportedConnectionService(),
    permissionService: createUnsupportedPermissionService(),
    vaultTokenService: createUnsupportedVaultTokenService(),
    runtimeRouterService: createUnsupportedRuntimeRouterService(),
    highRiskConfirmationService: createUnsupportedHighRiskConfirmationService(),
    runtimeSafetyRepository: createUnsupportedRuntimeSafetyRepository(),
    providerOAuthService: createUnsupportedProviderOAuthService(),
    providerTokenRevokeService: createUnsupportedProviderTokenRevokeService(),
    providerMcpClient: createUnsupportedProviderMcpClient(),
    developerMembershipRepository: createUnsupportedDeveloperMembershipRepository(),
    providerSubmissionRepository: createUnsupportedProviderSubmissionRepository(),
    mcpServerSubmissionRepository: createUnsupportedMcpServerSubmissionRepository(),
    mcpEndpointValidationRepository: createUnsupportedMcpEndpointValidationRepository(),
    mcpToolPreviewRepository: createUnsupportedMcpToolPreviewRepository(),
    submissionReviewRepository: createUnsupportedSubmissionReviewRepository(),
    marketplaceListingRepository: createUnsupportedMarketplaceListingRepository(),
    providerAnalyticsRepository: createUnsupportedProviderAnalyticsRepository(),
    commercialReadinessRepository: createUnsupportedCommercialReadinessRepository(),
    organizationPolicyRepository: createUnsupportedOrganizationPolicyRepository(),
    mcpEndpointValidationQueue: createUnsupportedMcpEndpointValidationQueue(),
    userRepository: { findById: () => Promise.resolve(null) },
    connectionRepository: { findByUserId: () => Promise.resolve([]) },
    permissionRepository: { findByUserId: () => Promise.resolve([]) },
  };
}

function isApiServiceBundle(value: unknown): value is ApiResolvedServiceBundle {
  return (
    value !== null &&
    typeof value === 'object' &&
    'authService' in value &&
    isApiAuthService((value as { readonly authService?: unknown }).authService) &&
    isOptionalCloseHook((value as { readonly close?: unknown }).close) &&
    'registryRepository' in value &&
    isRegistryRepository((value as { readonly registryRepository?: unknown }).registryRepository) &&
    'deepLinkService' in value &&
    isDeepLinkService((value as { readonly deepLinkService?: unknown }).deepLinkService) &&
    'keycloakAuthStateStore' in value &&
    isKeycloakAuthStateStore(
      (value as { readonly keycloakAuthStateStore?: unknown }).keycloakAuthStateStore,
    ) &&
    'auditWriter' in value &&
    isAuditWriter((value as { readonly auditWriter?: unknown }).auditWriter) &&
    'auditEventReader' in value &&
    isAuditEventReader((value as { readonly auditEventReader?: unknown }).auditEventReader) &&
    'mcpOAuthService' in value &&
    isMcpOAuthService((value as { readonly mcpOAuthService?: unknown }).mcpOAuthService) &&
    'connectionService' in value &&
    isConnectionService((value as { readonly connectionService?: unknown }).connectionService) &&
    'permissionService' in value &&
    isPermissionService((value as { readonly permissionService?: unknown }).permissionService) &&
    'vaultTokenService' in value &&
    isVaultTokenService((value as { readonly vaultTokenService?: unknown }).vaultTokenService) &&
    'runtimeRouterService' in value &&
    isRuntimeRouterService(
      (value as { readonly runtimeRouterService?: unknown }).runtimeRouterService,
    ) &&
    'highRiskConfirmationService' in value &&
    isHighRiskConfirmationService(
      (value as { readonly highRiskConfirmationService?: unknown }).highRiskConfirmationService,
    ) &&
    'runtimeSafetyRepository' in value &&
    isRuntimeSafetyRepository(
      (value as { readonly runtimeSafetyRepository?: unknown }).runtimeSafetyRepository,
    ) &&
    'providerOAuthService' in value &&
    isProviderOAuthService(
      (value as { readonly providerOAuthService?: unknown }).providerOAuthService,
    ) &&
    'providerTokenRevokeService' in value &&
    isProviderTokenRevokeService(
      (value as { readonly providerTokenRevokeService?: unknown }).providerTokenRevokeService,
    ) &&
    'providerMcpClient' in value &&
    isProviderMcpClient((value as { readonly providerMcpClient?: unknown }).providerMcpClient) &&
    'developerMembershipRepository' in value &&
    isDeveloperMembershipRepository(
      (value as { readonly developerMembershipRepository?: unknown })
        .developerMembershipRepository,
    ) &&
    'providerSubmissionRepository' in value &&
    isProviderSubmissionRepository(
      (value as { readonly providerSubmissionRepository?: unknown })
        .providerSubmissionRepository,
    ) &&
    'mcpServerSubmissionRepository' in value &&
    isMcpServerSubmissionRepository(
      (value as { readonly mcpServerSubmissionRepository?: unknown })
        .mcpServerSubmissionRepository,
    ) &&
    'mcpEndpointValidationRepository' in value &&
    isMcpEndpointValidationRepository(
      (value as { readonly mcpEndpointValidationRepository?: unknown })
        .mcpEndpointValidationRepository,
    ) &&
    'mcpToolPreviewRepository' in value &&
    isMcpToolPreviewRepository(
      (value as { readonly mcpToolPreviewRepository?: unknown }).mcpToolPreviewRepository,
    ) &&
    'submissionReviewRepository' in value &&
    isSubmissionReviewRepository(
      (value as { readonly submissionReviewRepository?: unknown }).submissionReviewRepository,
    ) &&
    'marketplaceListingRepository' in value &&
    isMarketplaceListingRepository(
      (value as { readonly marketplaceListingRepository?: unknown })
        .marketplaceListingRepository,
    ) &&
    'providerAnalyticsRepository' in value &&
    isProviderAnalyticsRepository(
      (value as { readonly providerAnalyticsRepository?: unknown })
        .providerAnalyticsRepository,
    ) &&
    'commercialReadinessRepository' in value &&
    isCommercialReadinessRepository(
      (value as { readonly commercialReadinessRepository?: unknown })
        .commercialReadinessRepository,
    ) &&
    'organizationPolicyRepository' in value &&
    isOrganizationPolicyRepository(
      (value as { readonly organizationPolicyRepository?: unknown })
        .organizationPolicyRepository,
    ) &&
    'mcpEndpointValidationQueue' in value &&
    isMcpEndpointValidationQueue(
      (value as { readonly mcpEndpointValidationQueue?: unknown })
        .mcpEndpointValidationQueue,
    )
  );
}

function isLegacyApiServiceBundle(value: unknown): value is ApiLegacyServiceBundle {
  return (
    isAuthServiceFactoryResult(value) &&
    'registryRepository' in value &&
    isRegistryRepository((value as { readonly registryRepository?: unknown }).registryRepository) &&
    'deepLinkService' in value &&
    isDeepLinkService((value as { readonly deepLinkService?: unknown }).deepLinkService) &&
    'auditWriter' in value &&
    isAuditWriter((value as { readonly auditWriter?: unknown }).auditWriter) &&
    'mcpOAuthService' in value &&
    isMcpOAuthService((value as { readonly mcpOAuthService?: unknown }).mcpOAuthService)
  );
}

function isAuthServiceFactoryResult(value: unknown): value is ApiAuthServiceFactoryResult {
  return (
    value !== null &&
    typeof value === 'object' &&
    'authService' in value &&
    normalizeApiAuthService((value as { readonly authService?: unknown }).authService) !== null &&
    isOptionalCloseHook((value as { readonly close?: unknown }).close)
  );
}

function isApiAuthService(value: unknown): value is ApiAuthService {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_AUTH_SERVICE_METHODS.every((method) => typeof candidate[method] === 'function');
}

function isLegacyApiAuthService(value: unknown): value is ApiLegacyAuthService {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return LEGACY_AUTH_SERVICE_METHODS.every((method) => typeof candidate[method] === 'function');
}

function hasFullServiceBundleSurface(value: unknown): boolean {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  return FULL_ONLY_SERVICE_BUNDLE_KEYS.every((key) => key in value);
}

function normalizeApiAuthService(value: unknown): ApiAuthService | null {
  if (isApiAuthService(value)) {
    return value;
  }

  if (!isLegacyApiAuthService(value)) {
    return null;
  }

  return {
    ...value,
    continueWithIdentity: createUnsupportedIdentityContinuation(),
  };
}

function isRegistryRepository(value: unknown): value is ApiServiceBundle['registryRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_REGISTRY_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isDeepLinkService(value: unknown): value is ApiServiceBundle['deepLinkService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_DEEP_LINK_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isKeycloakAuthStateStore(
  value: unknown,
): value is ApiServiceBundle['keycloakAuthStateStore'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_KEYCLOAK_AUTH_STATE_STORE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isAuditWriter(value: unknown): value is ApiServiceBundle['auditWriter'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_AUDIT_WRITER_METHODS.every((method) => typeof candidate[method] === 'function');
}

function isAuditEventReader(
  value: unknown,
): value is NonNullable<ApiServiceBundle['auditEventReader']> {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_AUDIT_EVENT_READER_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMcpOAuthService(value: unknown): value is ApiServiceBundle['mcpOAuthService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MCP_OAUTH_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isConnectionService(value: unknown): value is ApiServiceBundle['connectionService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_CONNECTION_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isPermissionService(value: unknown): value is ApiServiceBundle['permissionService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PERMISSION_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isVaultTokenService(value: unknown): value is ApiServiceBundle['vaultTokenService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_VAULT_TOKEN_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isRuntimeRouterService(value: unknown): value is ApiServiceBundle['runtimeRouterService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_RUNTIME_ROUTER_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isHighRiskConfirmationService(
  value: unknown,
): value is ApiServiceBundle['highRiskConfirmationService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_HIGH_RISK_CONFIRMATION_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isRuntimeSafetyRepository(
  value: unknown,
): value is ApiServiceBundle['runtimeSafetyRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_RUNTIME_SAFETY_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isProviderOAuthService(value: unknown): value is ApiServiceBundle['providerOAuthService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PROVIDER_OAUTH_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isProviderTokenRevokeService(
  value: unknown,
): value is ApiServiceBundle['providerTokenRevokeService'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PROVIDER_TOKEN_REVOKE_SERVICE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isProviderMcpClient(value: unknown): value is ApiServiceBundle['providerMcpClient'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PROVIDER_MCP_CLIENT_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isDeveloperMembershipRepository(
  value: unknown,
): value is ApiServiceBundle['developerMembershipRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_DEVELOPER_MEMBERSHIP_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isProviderSubmissionRepository(
  value: unknown,
): value is ApiServiceBundle['providerSubmissionRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PROVIDER_SUBMISSION_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMcpServerSubmissionRepository(
  value: unknown,
): value is ApiServiceBundle['mcpServerSubmissionRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MCP_SERVER_SUBMISSION_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMcpEndpointValidationRepository(
  value: unknown,
): value is ApiServiceBundle['mcpEndpointValidationRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MCP_ENDPOINT_VALIDATION_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMcpToolPreviewRepository(
  value: unknown,
): value is ApiServiceBundle['mcpToolPreviewRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MCP_TOOL_PREVIEW_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isSubmissionReviewRepository(
  value: unknown,
): value is ApiServiceBundle['submissionReviewRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_SUBMISSION_REVIEW_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMarketplaceListingRepository(
  value: unknown,
): value is ApiServiceBundle['marketplaceListingRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MARKETPLACE_LISTING_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isProviderAnalyticsRepository(
  value: unknown,
): value is ApiServiceBundle['providerAnalyticsRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_PROVIDER_ANALYTICS_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isCommercialReadinessRepository(
  value: unknown,
): value is ApiServiceBundle['commercialReadinessRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_COMMERCIAL_READINESS_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isOrganizationPolicyRepository(
  value: unknown,
): value is ApiServiceBundle['organizationPolicyRepository'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_ORGANIZATION_POLICY_REPOSITORY_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isMcpEndpointValidationQueue(
  value: unknown,
): value is ApiServiceBundle['mcpEndpointValidationQueue'] {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<PropertyKey, unknown>;
  return REQUIRED_MCP_ENDPOINT_VALIDATION_QUEUE_METHODS.every(
    (method) => typeof candidate[method] === 'function',
  );
}

function isOptionalCloseHook(value: unknown): value is ApiServiceBundle['close'] {
  return value === undefined || typeof value === 'function';
}

function createUnsupportedRegistryRepository(): ApiServiceBundle['registryRepository'] {
  const fail = () => {
    throw new Error(
      'Registry repository is unavailable for deprecated authServiceFactory overrides.',
    );
  };

  return {
    upsertCategory: fail,
    upsertProvider: fail,
    upsertMcpServer: fail,
    upsertMcpEndpoint: fail,
    upsertMcpTool: fail,
    createAdminProvider: fail,
    updateAdminProvider: fail,
    updateAdminProviderStatus: fail,
    createAdminMcpServer: fail,
    updateAdminMcpServer: fail,
    updateAdminMcpServerStatus: fail,
    listProviderServers: fail,
    getMcpServerWithTools: fail,
    listMcpServerCatalog: fail,
    getAdminRegistrySummary: fail,
    listAdminProviders: fail,
    getAdminProvider: fail,
    listAdminMcpServers: fail,
    listAdminMcpEndpoints: fail,
    getAdminMcpEndpoint: fail,
    recordDiscoveredMcpTools: fail,
    listAdminMcpTools: fail,
    updateAdminMcpTool: fail,
    updateAdminMcpToolStatus: fail,
    createAdminMcpEndpoint: fail,
    updateAdminMcpEndpoint: fail,
    updateAdminMcpEndpointStatus: fail,
  };
}

function createUnsupportedDeepLinkService(): ApiServiceBundle['deepLinkService'] {
  const fail = () => {
    throw new Error(
      'Deep-link service is unavailable for deprecated authServiceFactory overrides.',
    );
  };

  return {
    create: fail,
    consume: fail,
  };
}

function createUnsupportedKeycloakAuthStateStore(): ApiServiceBundle['keycloakAuthStateStore'] {
  const fail = () => {
    throw new Error('Keycloak auth state store is unavailable for deprecated service overrides.');
  };

  return {
    save: fail,
    consume: fail,
  };
}

function createUnsupportedIdentityContinuation(): ApiAuthService['continueWithIdentity'] {
  return () => {
    return Promise.reject(
      new Error(
        'Identity-provider auth continuation is unavailable for deprecated auth service overrides.',
      ),
    );
  };
}

function createUnsupportedAuditWriter(): ApiServiceBundle['auditWriter'] {
  return {
    write: () => {
      throw new Error('Audit writer is unavailable for deprecated authServiceFactory overrides.');
    },
  };
}

function createUnsupportedAuditEventReader(): NonNullable<ApiServiceBundle['auditEventReader']> {
  const fail = () => {
    throw new Error('Audit event reader is unavailable for deprecated service overrides.');
  };

  return {
    listAuditEvents: fail,
    getOperationsSummary: fail,
    listUserAuditEventsForSar: () => Promise.resolve({ events: [], total: 0 }),
  };
}

function createUnsupportedMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  const fail = () => {
    throw new Error(
      'MCP OAuth service is unavailable for deprecated authServiceFactory overrides.',
    );
  };

  return {
    registerClient: fail,
    createAuthorizationCode: fail,
    exchangeAuthorizationCode: fail,
    verifyAccessToken: fail,
  };
}

function createUnsupportedConnectionService(): ApiServiceBundle['connectionService'] {
  const fail = () => {
    throw new Error('Connection service is unavailable for deprecated service overrides.');
  };

  return {
    getConnectionStatus: fail,
    completeLocalConnection: fail,
    completeOAuthConnection: fail,
    disconnect: fail,
  };
}

function createUnsupportedPermissionService(): ApiServiceBundle['permissionService'] {
  const fail = () => {
    throw new Error('Permission service is unavailable for deprecated service overrides.');
  };

  return {
    listToolPermissions: fail,
    setToolPermission: fail,
    revokeToolPermission: fail,
  };
}

function createUnsupportedVaultTokenService(): ApiServiceBundle['vaultTokenService'] {
  const fail = () => {
    throw new Error('Vault token service is unavailable for deprecated service overrides.');
  };

  return {
    storeToken: fail,
    readAccessToken: fail,
    revokeTokensForConnection: fail,
  };
}

function createUnsupportedRuntimeRouterService(): ApiServiceBundle['runtimeRouterService'] {
  const fail = () => {
    throw new Error('Runtime router service is unavailable for deprecated service overrides.');
  };

  return {
    listExternalTools: () => Promise.resolve([]),
    callExternalTool: fail,
  };
}

function createUnsupportedHighRiskConfirmationService(): ApiServiceBundle['highRiskConfirmationService'] {
  const fail = () => {
    throw new Error(
      'High-risk confirmation service is unavailable for deprecated service overrides.',
    );
  };

  return {
    createSession: fail,
    readSession: fail,
    approveSession: fail,
    denySession: fail,
    consumeConfirmation: fail,
  };
}

function createUnsupportedRuntimeSafetyRepository(): ApiServiceBundle['runtimeSafetyRepository'] {
  const fail = () => {
    throw new Error(
      'Runtime safety repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    listRuntimeSafetyControls: fail,
    activateKillSwitch: fail,
    deactivateKillSwitch: fail,
    upsertRateLimitPolicy: fail,
  };
}

function createUnsupportedProviderOAuthService(): ApiServiceBundle['providerOAuthService'] {
  const fail = () => {
    throw new Error('Provider OAuth service is unavailable for deprecated service overrides.');
  };

  return {
    start: fail,
    completeCallback: fail,
  };
}

function createUnsupportedProviderTokenRevokeService(): ApiServiceBundle['providerTokenRevokeService'] {
  const fail = () => {
    throw new Error(
      'Provider token revoke service is unavailable for deprecated service overrides.',
    );
  };

  return {
    revokeForDisconnect: fail,
  };
}

function createUnsupportedProviderMcpClient(): ApiServiceBundle['providerMcpClient'] {
  const fail = () => {
    throw new Error('Provider MCP client is unavailable for deprecated service overrides.');
  };

  return {
    callTool: fail,
    listTools: fail,
  };
}

function createUnsupportedDeveloperMembershipRepository(): ApiServiceBundle['developerMembershipRepository'] {
  const fail = () => {
    throw new Error(
      'Developer membership repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createMembership: fail,
    updateMembership: fail,
    listActiveMembershipsForUser: fail,
    listAdminMemberships: fail,
    findMembershipById: fail,
  };
}

function createUnsupportedProviderSubmissionRepository(): ApiServiceBundle['providerSubmissionRepository'] {
  const fail = () => {
    throw new Error(
      'Provider submission repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createDraft: fail,
    listForDeveloper: fail,
    updateDeveloperDraft: fail,
    submitDeveloperDraft: fail,
    listForAdminReview: fail,
    findById: fail,
    reviewSubmission: fail,
  };
}

function createUnsupportedMcpServerSubmissionRepository(): ApiServiceBundle['mcpServerSubmissionRepository'] {
  const fail = () => {
    throw new Error(
      'MCP server submission repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createDraft: fail,
    listForDeveloper: fail,
    updateDeveloperDraft: fail,
    submitDeveloperDraft: fail,
    listForAdminReview: fail,
    findById: fail,
    findPromotionDetailsById: fail,
    reviewSubmission: fail,
  };
}

function createUnsupportedMcpEndpointValidationRepository(): ApiServiceBundle['mcpEndpointValidationRepository'] {
  const fail = () => {
    throw new Error(
      'MCP endpoint validation repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createQueuedRun: fail,
    listForDeveloperSubmission: fail,
    listForAdminSubmission: fail,
    claimQueuedRun: fail,
    writeCheckResult: fail,
    completeRun: fail,
    findBackendTargetByRunId: fail,
    findLatestByEndpointSubmissionId: fail,
  };
}

function createUnsupportedMcpToolPreviewRepository(): ApiServiceBundle['mcpToolPreviewRepository'] {
  const fail = () => {
    throw new Error(
      'MCP tool preview repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createRun: fail,
    completeRunWithItems: fail,
    listForDeveloperSubmission: fail,
    listForAdminSubmission: fail,
    upsertSuggestionForDeveloper: fail,
    markImported: fail,
    findBackendTargetByEndpointSubmissionId: fail,
    findImportTargetForAdminRun: fail,
  };
}

function createUnsupportedSubmissionReviewRepository(): ApiServiceBundle['submissionReviewRepository'] {
  const fail = () => {
    throw new Error(
      'Submission review repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    listQueueSummaries: fail,
    getAdminDetail: fail,
    createEvent: fail,
    upsertChecklist: fail,
    listDeveloperFeedbackForUser: fail,
    getDeveloperDetail: fail,
  };
}

function createUnsupportedMarketplaceListingRepository(): ApiServiceBundle['marketplaceListingRepository'] {
  const fail = () => {
    throw new Error(
      'Marketplace listing repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    createDraft: fail,
    listForDeveloper: fail,
    findForDeveloper: fail,
    updateDeveloperDraft: fail,
    submitDeveloperDraft: fail,
    listForAdmin: fail,
    findForAdmin: fail,
    reviewListing: fail,
    publishListing: fail,
    unpublishListing: fail,
    getPublishEligibility: fail,
    listForUserMarketplace: fail,
    findForUserMarketplace: fail,
    listBadgesForAdmin: fail,
    listBadgesForDeveloper: fail,
    listActiveBadgesForListings: fail,
    getBadgeGrantEligibility: fail,
    grantBadge: fail,
    revokeBadge: fail,
  };
}

function createUnsupportedProviderAnalyticsRepository(): ApiServiceBundle['providerAnalyticsRepository'] {
  const fail = () => {
    throw new Error(
      'Provider analytics repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    getProviderAnalyticsSummary: fail,
  };
}

function createUnsupportedCommercialReadinessRepository(): ApiServiceBundle['commercialReadinessRepository'] {
  const fail = () => {
    throw new Error(
      'Commercial readiness repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    listProfiles: fail,
    getProfile: fail,
    upsertProfile: fail,
    createUsageReport: fail,
    getUsageReport: fail,
    listUsageReports: fail,
  };
}

function createUnsupportedOrganizationPolicyRepository(): ApiServiceBundle['organizationPolicyRepository'] {
  const fail = () => {
    throw new Error(
      'Organization marketplace policy repository is unavailable for deprecated service overrides.',
    );
  };

  return {
    listPolicyTemplates: fail,
    getPolicyForOrganization: fail,
    upsertPolicy: fail,
    applyTemplate: fail,
    findActiveMembershipForUser: fail,
    findPolicyForUser: fail,
    findPolicyForOrganization: fail,
    ensureLocalDefaultOrganization: fail,
  };
}

function createUnsupportedMcpEndpointValidationQueue(): ApiServiceBundle['mcpEndpointValidationQueue'] {
  const fail = () => {
    throw new Error(
      'MCP endpoint validation queue is unavailable for deprecated service overrides.',
    );
  };

  return {
    enqueue: fail,
  };
}
