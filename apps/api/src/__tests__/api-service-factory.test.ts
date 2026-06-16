import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PineConnectAudit from '@pine-connect/audit';
import { loadConfigFromEnv } from '@pine-connect/config';
import type * as PineConnectDb from '@pine-connect/db';
import type * as PineConnectSecurity from '@pine-connect/security';
import type { StoreEncryptedVaultTokenInput, StoredVaultToken } from '@pine-connect/db';
import type { RegistryRepository } from '@pine-connect/registry';
import { buildApiApp } from '../app.js';
import type {
  ApiAuthService,
  ApiAuthServiceFactoryResult,
  ApiLegacyAuthService,
} from '../auth/auth-service-factory.js';
import { RedisHighRiskConfirmationStore } from '../high-risk-confirmations/redis-high-risk-confirmation-store.js';
import { createApiServiceFactory, type ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const routerMocks = vi.hoisted(() => {
  const runtimePolicyService = {
    decide: vi.fn(),
    decideListVisibleTool: vi.fn(),
    resolveOrganizationPolicyForUser: vi.fn(() =>
      Promise.resolve({
        status: 'resolved',
        resolved: {
          organization: {
            id: '99999999-9999-4999-8999-999999999998',
            slug: 'acme',
          },
          policy: {
            defaultListingAvailability: 'allow',
            status: 'active',
          },
        },
      }),
    ),
  };
  const providerClient = { callTool: vi.fn() };
  const runtimeRouterService = { callExternalTool: vi.fn() };

  return {
    runtimePolicyService,
    providerClient,
    runtimeRouterService,
    defaultProviderMcpHostnameResolver: vi.fn(),
    RuntimePolicyService: vi.fn(function RuntimePolicyServiceMock() {
      return runtimePolicyService;
    }),
    HttpJsonRpcProviderMcpClient: vi.fn(function HttpJsonRpcProviderMcpClientMock() {
      return providerClient;
    }),
    RuntimeRouterService: vi.fn(function RuntimeRouterServiceMock() {
      return runtimeRouterService;
    }),
  };
});

const providerTokenRefreshMocks = vi.hoisted(() => {
  const providerTokenResolver = { resolveProviderToken: vi.fn() };

  return {
    providerTokenResolver,
    ProviderTokenRefreshService: vi.fn(function ProviderTokenRefreshServiceMock(_options: unknown) {
      return providerTokenResolver;
    }),
  };
});

const securityMocks = vi.hoisted(() => {
  const runtimeSafetyPolicyService = {
    evaluate: vi.fn(() => Promise.resolve({ allowed: true })),
  };
  const inMemoryRateLimitCounterStore = {
    consume: vi.fn(),
  };
  const redisRateLimitCounterStore = {
    consume: vi.fn(),
  };
  const highRiskConfirmationService = {
    createSession: vi.fn(),
    readSession: vi.fn(),
    approveSession: vi.fn(),
    denySession: vi.fn(),
    consumeConfirmation: vi.fn(),
  };

  return {
    runtimeSafetyPolicyService,
    inMemoryRateLimitCounterStore,
    redisRateLimitCounterStore,
    highRiskConfirmationService,
    RuntimeSafetyPolicyService: vi.fn(function RuntimeSafetyPolicyServiceMock() {
      return runtimeSafetyPolicyService;
    }),
    InMemoryRateLimitCounterStore: vi.fn(function InMemoryRateLimitCounterStoreMock() {
      return inMemoryRateLimitCounterStore;
    }),
    RedisRateLimitCounterStore: vi.fn(function RedisRateLimitCounterStoreMock() {
      return redisRateLimitCounterStore;
    }),
    HighRiskConfirmationService: vi.fn(function HighRiskConfirmationServiceMock() {
      return highRiskConfirmationService;
    }),
  };
});

const auditMocks = vi.hoisted(() => {
  const compositeAuditWriter = {
    write: vi.fn(() => Promise.resolve()),
  };
  const localImmutableAuditSink = {
    append: vi.fn(),
  };
  const fileImmutableAuditSink = {
    append: vi.fn(),
  };
  const localAlertSink = {
    publish: vi.fn(),
  };
  const fileAlertSink = {
    publish: vi.fn(),
  };
  const securityAlertEvaluator = {
    evaluate: vi.fn(() => []),
  };

  return {
    compositeAuditWriter,
    localImmutableAuditSink,
    fileImmutableAuditSink,
    localAlertSink,
    fileAlertSink,
    securityAlertEvaluator,
    CompositeAuditEventWriter: vi.fn(function CompositeAuditEventWriterMock() {
      return compositeAuditWriter;
    }),
    LocalImmutableAuditSink: vi.fn(function LocalImmutableAuditSinkMock() {
      return localImmutableAuditSink;
    }),
    FileImmutableAuditSink: vi.fn(function FileImmutableAuditSinkMock() {
      return fileImmutableAuditSink;
    }),
    LocalAlertSink: vi.fn(function LocalAlertSinkMock() {
      return localAlertSink;
    }),
    FileAlertSink: vi.fn(function FileAlertSinkMock() {
      return fileAlertSink;
    }),
    SecurityAlertEvaluator: vi.fn(function SecurityAlertEvaluatorMock() {
      return securityAlertEvaluator;
    }),
  };
});

const redisMocks = vi.hoisted(() => {
  const redisClient = {
    disconnect: vi.fn(),
    eval: vi.fn(),
    ping: vi.fn(() => Promise.resolve('PONG')),
  };

  return {
    redisClient,
    Redis: vi.fn(function RedisMock() {
      return redisClient;
    }),
  };
});

const bullmqMocks = vi.hoisted(() => {
  const queue = {
    add: vi.fn(() => Promise.resolve({ id: 'bullmq-validation-job' })),
    close: vi.fn(() => Promise.resolve()),
    waitUntilReady: vi.fn(() => Promise.resolve()),
  };

  return {
    queue,
    Queue: vi.fn(function QueueMock() {
      return queue;
    }),
  };
});

const dbMocks = vi.hoisted(() => {
  const db = { destroy: vi.fn(() => Promise.resolve()) };
  const runtimeSafetyRepository = {
    listActiveKillSwitches: vi.fn(() => Promise.resolve([])),
    listRateLimitRules: vi.fn(() => Promise.resolve([])),
  };
  const vaultTokenRepository = {
    storeEncryptedToken: vi.fn((input: StoreEncryptedVaultTokenInput): Promise<StoredVaultToken> => {
      const storedToken: StoredVaultToken = {
        id: '77777777-7777-4777-8777-777777777777',
        userConnectionId: input.userConnectionId,
        tokenType: input.tokenType,
        encryptedToken: input.encryptedToken,
        expiresAt: input.expiresAt,
        scopes: input.scopes,
        createdAt: input.createdAt ?? new Date('2026-05-11T00:00:00.000Z'),
        updatedAt: input.createdAt ?? new Date('2026-05-11T00:00:00.000Z'),
        rotatedAt: input.rotatedAt ?? null,
        revokedAt: null,
      };

      return Promise.resolve(storedToken);
    }),
    findCurrentToken: vi.fn(() => Promise.resolve(null)),
    revokeTokensForConnection: vi.fn(() => Promise.resolve(0)),
    planTokenReencryption: vi.fn(),
  };
  const providerAnalyticsRepository = {
    getProviderAnalyticsSummary: vi.fn(),
  };
  const commercialReadinessRepository = {
    listProfiles: vi.fn(),
    getProfile: vi.fn(),
    upsertProfile: vi.fn(),
    createUsageReport: vi.fn(),
    getUsageReport: vi.fn(),
    listUsageReports: vi.fn(),
  };
  const registryRepository = {
    listMcpServerCatalog: vi.fn<RegistryRepository['listMcpServerCatalog']>(() =>
      Promise.resolve([]),
    ),
    getMcpServerWithTools: vi.fn<RegistryRepository['getMcpServerWithTools']>(() =>
      Promise.resolve(null),
    ),
  };
  const organizationPolicyRepository = {
    listPolicyTemplates: vi.fn(),
    getPolicyForOrganization: vi.fn(),
    upsertPolicy: vi.fn(),
    applyTemplate: vi.fn(),
    findActiveMembershipForUser: vi.fn(),
    findPolicyForUser: vi.fn(),
    findPolicyForOrganization: vi.fn(),
    ensureLocalDefaultOrganization: vi.fn(),
  };

  return {
    db,
    runtimeSafetyRepository,
    vaultTokenRepository,
    providerAnalyticsRepository,
    commercialReadinessRepository,
    registryRepository,
    organizationPolicyRepository,
    createDatabase: vi.fn(() => db),
    KyselyRuntimeSafetyRepository: vi.fn(function KyselyRuntimeSafetyRepositoryMock() {
      return runtimeSafetyRepository;
    }),
    KyselyVaultTokenRepository: vi.fn(function KyselyVaultTokenRepositoryMock() {
      return vaultTokenRepository;
    }),
    KyselyProviderAnalyticsRepository: vi.fn(function KyselyProviderAnalyticsRepositoryMock() {
      return providerAnalyticsRepository;
    }),
    KyselyCommercialReadinessRepository: vi.fn(
      function KyselyCommercialReadinessRepositoryMock() {
        return commercialReadinessRepository;
      },
    ),
    KyselyRegistryRepository: vi.fn(function KyselyRegistryRepositoryMock() {
      return registryRepository;
    }),
    KyselyOrganizationPolicyRepository: vi.fn(function KyselyOrganizationPolicyRepositoryMock() {
      return organizationPolicyRepository;
    }),
  };
});

vi.mock('@pine-connect/router', () => ({
  defaultProviderMcpHostnameResolver: routerMocks.defaultProviderMcpHostnameResolver,
  RuntimePolicyService: routerMocks.RuntimePolicyService,
  HttpJsonRpcProviderMcpClient: routerMocks.HttpJsonRpcProviderMcpClient,
  RuntimeRouterService: routerMocks.RuntimeRouterService,
}));

vi.mock('@pine-connect/db', async () => {
  const actual = await vi.importActual<typeof PineConnectDb>('@pine-connect/db');

  return {
    ...actual,
    createDatabase: dbMocks.createDatabase,
    KyselyRuntimeSafetyRepository: dbMocks.KyselyRuntimeSafetyRepository,
    KyselyRegistryRepository: dbMocks.KyselyRegistryRepository,
    KyselyVaultTokenRepository: dbMocks.KyselyVaultTokenRepository,
    KyselyProviderAnalyticsRepository: dbMocks.KyselyProviderAnalyticsRepository,
    KyselyCommercialReadinessRepository: dbMocks.KyselyCommercialReadinessRepository,
    KyselyOrganizationPolicyRepository: dbMocks.KyselyOrganizationPolicyRepository,
  };
});

vi.mock('@pine-connect/security', async () => {
  const actual = await vi.importActual<typeof PineConnectSecurity>('@pine-connect/security');

  return {
    ...actual,
    RuntimeSafetyPolicyService: securityMocks.RuntimeSafetyPolicyService,
    InMemoryRateLimitCounterStore: securityMocks.InMemoryRateLimitCounterStore,
    RedisRateLimitCounterStore: securityMocks.RedisRateLimitCounterStore,
    HighRiskConfirmationService: securityMocks.HighRiskConfirmationService,
  };
});

vi.mock('@pine-connect/audit', async () => {
  const actual = await vi.importActual<typeof PineConnectAudit>('@pine-connect/audit');

  return {
    ...actual,
    CompositeAuditEventWriter: auditMocks.CompositeAuditEventWriter,
    LocalImmutableAuditSink: auditMocks.LocalImmutableAuditSink,
    FileImmutableAuditSink: auditMocks.FileImmutableAuditSink,
    LocalAlertSink: auditMocks.LocalAlertSink,
    FileAlertSink: auditMocks.FileAlertSink,
    SecurityAlertEvaluator: auditMocks.SecurityAlertEvaluator,
  };
});

vi.mock('ioredis', () => ({
  Redis: redisMocks.Redis,
}));

vi.mock('bullmq', () => ({
  Queue: bullmqMocks.Queue,
}));

vi.mock('../provider-oauth/provider-token-refresh-service.js', () => ({
  ProviderTokenRefreshService: providerTokenRefreshMocks.ProviderTokenRefreshService,
}));

const config = createApiTestConfig();

const legacyAuthServiceFactoryResult: ApiAuthServiceFactoryResult = {
  authService: {
    continueAsLocalUser: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  },
};

void legacyAuthServiceFactoryResult;

beforeEach(() => {
  vi.clearAllMocks();
  redisMocks.redisClient.ping.mockResolvedValue('PONG');
});

function firstMockCallArgument(mock: {
  readonly mock: { readonly calls: readonly (readonly unknown[])[] };
}): unknown {
  return mock.mock.calls[0]?.[0];
}

function createAuthService(): ApiAuthService {
  return {
    continueAsLocalUser: vi.fn(),
    continueWithIdentity: vi.fn(),
    resolveSession: vi.fn(),
    logout: vi.fn(),
  };
}

function createRegistryRepository(): ApiServiceBundle['registryRepository'] {
  return {
    upsertCategory: vi.fn(),
    upsertProvider: vi.fn(),
    upsertMcpServer: vi.fn(),
    upsertMcpEndpoint: vi.fn(),
    upsertMcpTool: vi.fn(),
    createAdminProvider: vi.fn(),
    updateAdminProvider: vi.fn(),
    updateAdminProviderStatus: vi.fn(),
    createAdminMcpServer: vi.fn(),
    updateAdminMcpServer: vi.fn(),
    updateAdminMcpServerStatus: vi.fn(),
    listProviderServers: vi.fn(),
    getMcpServerWithTools: vi.fn(),
    listMcpServerCatalog: vi.fn(),
    getAdminRegistrySummary: vi.fn(),
    listAdminProviders: vi.fn(),
    getAdminProvider: vi.fn(),
    listAdminMcpServers: vi.fn(),
    listAdminMcpEndpoints: vi.fn(),
    getAdminMcpEndpoint: vi.fn(),
    recordDiscoveredMcpTools: vi.fn(),
    listAdminMcpTools: vi.fn(),
    updateAdminMcpTool: vi.fn(),
    updateAdminMcpToolStatus: vi.fn(),
    createAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpointStatus: vi.fn(),
  };
}

function createDeepLinkService(): ApiServiceBundle['deepLinkService'] {
  return {
    create: vi.fn(),
    consume: vi.fn(),
  };
}

function createKeycloakAuthStateStore(): ApiServiceBundle['keycloakAuthStateStore'] {
  return {
    save: vi.fn(),
    consume: vi.fn(),
  };
}

function createAuditWriter(): ApiServiceBundle['auditWriter'] {
  return {
    write: vi.fn(() => Promise.resolve()),
  };
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

function createConnectionService(): ApiServiceBundle['connectionService'] {
  return {
    getConnectionStatus: vi.fn(),
    completeLocalConnection: vi.fn(),
    completeOAuthConnection: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createPermissionService(): ApiServiceBundle['permissionService'] {
  return {
    listToolPermissions: vi.fn(),
    setToolPermission: vi.fn(),
    revokeToolPermission: vi.fn(),
  };
}

function createVaultTokenService(): ApiServiceBundle['vaultTokenService'] {
  return {
    storeToken: vi.fn(),
    readAccessToken: vi.fn(),
    revokeTokensForConnection: vi.fn(),
  };
}

function createRuntimeRouterService(): ApiServiceBundle['runtimeRouterService'] {
  return {
    listExternalTools: vi.fn(() => Promise.resolve([])),
    callExternalTool: vi.fn(),
  };
}

function createHighRiskConfirmationService(): ApiServiceBundle['highRiskConfirmationService'] {
  return {
    createSession: vi.fn(),
    readSession: vi.fn(),
    approveSession: vi.fn(),
    denySession: vi.fn(),
    consumeConfirmation: vi.fn(),
  };
}

function createProviderOAuthService(): ApiServiceBundle['providerOAuthService'] {
  return {
    start: vi.fn(),
    completeCallback: vi.fn(),
  };
}

function createProviderTokenRevokeService(): ApiServiceBundle['providerTokenRevokeService'] {
  return {
    revokeForDisconnect: vi.fn(),
  };
}

function createProviderMcpClient(): ApiServiceBundle['providerMcpClient'] {
  return {
    callTool: vi.fn(),
    listTools: vi.fn(),
  };
}

function createRuntimeSafetyRepository(): ApiServiceBundle['runtimeSafetyRepository'] {
  return {
    listRuntimeSafetyControls: vi.fn<
      ApiServiceBundle['runtimeSafetyRepository']['listRuntimeSafetyControls']
    >(() =>
      Promise.resolve({ killSwitches: [], rateLimitPolicies: [] }),
    ),
    activateKillSwitch: vi.fn<
      ApiServiceBundle['runtimeSafetyRepository']['activateKillSwitch']
    >(() => Promise.reject(new Error('Unused runtime safety repository test double.'))),
    deactivateKillSwitch: vi.fn<
      ApiServiceBundle['runtimeSafetyRepository']['deactivateKillSwitch']
    >(() => Promise.resolve(null)),
    upsertRateLimitPolicy: vi.fn<
      ApiServiceBundle['runtimeSafetyRepository']['upsertRateLimitPolicy']
    >(() => Promise.reject(new Error('Unused runtime safety repository test double.'))),
  };
}

function createDeveloperMembershipRepository(): ApiServiceBundle['developerMembershipRepository'] {
  return {
    createMembership: vi.fn(),
    updateMembership: vi.fn(),
    listActiveMembershipsForUser: vi.fn(() => Promise.resolve([])),
    listAdminMemberships: vi.fn(() => Promise.resolve([])),
    findMembershipById: vi.fn(() => Promise.resolve(null)),
  };
}

function createProviderSubmissionRepository(): ApiServiceBundle['providerSubmissionRepository'] {
  return {
    createDraft: vi.fn(),
    listForDeveloper: vi.fn(() => Promise.resolve([])),
    updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    submitDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    listForAdminReview: vi.fn(() => Promise.resolve([])),
    findById: vi.fn(() => Promise.resolve(null)),
    reviewSubmission: vi.fn(() => Promise.resolve(null)),
  };
}

function createMcpServerSubmissionRepository(): ApiServiceBundle['mcpServerSubmissionRepository'] {
  return {
    createDraft: vi.fn(),
    listForDeveloper: vi.fn(() => Promise.resolve([])),
    updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    submitDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    listForAdminReview: vi.fn(() => Promise.resolve([])),
    findById: vi.fn(() => Promise.resolve(null)),
    findPromotionDetailsById: vi.fn(() => Promise.resolve(null)),
    reviewSubmission: vi.fn(() => Promise.resolve(null)),
  };
}

function createMcpEndpointValidationRepository(): ApiServiceBundle['mcpEndpointValidationRepository'] {
  return {
    createQueuedRun: vi.fn(),
    listForDeveloperSubmission: vi.fn(() => Promise.resolve([])),
    listForAdminSubmission: vi.fn(() => Promise.resolve([])),
    claimQueuedRun: vi.fn(() => Promise.resolve(null)),
    writeCheckResult: vi.fn(() => Promise.resolve(null)),
    completeRun: vi.fn(() => Promise.resolve(null)),
    findBackendTargetByRunId: vi.fn(() => Promise.resolve(null)),
    findLatestByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
  };
}

function createMcpToolPreviewRepository(): ApiServiceBundle['mcpToolPreviewRepository'] {
  return {
    createRun: vi.fn(),
    completeRunWithItems: vi.fn(),
    listForDeveloperSubmission: vi.fn(() => Promise.resolve([])),
    listForAdminSubmission: vi.fn(() => Promise.resolve([])),
    upsertSuggestionForDeveloper: vi.fn(),
    markImported: vi.fn(() => Promise.resolve(null)),
    findBackendTargetByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
    findImportTargetForAdminRun: vi.fn(() => Promise.resolve(null)),
  };
}

function createSubmissionReviewRepository(): ApiServiceBundle['submissionReviewRepository'] {
  return {
    listQueueSummaries: vi.fn(() => Promise.resolve([])),
    getAdminDetail: vi.fn(() => Promise.resolve(null)),
    createEvent: vi.fn(),
    upsertChecklist: vi.fn(),
    listDeveloperFeedbackForUser: vi.fn(() => Promise.resolve([])),
    getDeveloperDetail: vi.fn(() => Promise.resolve(null)),
  };
}

function createMarketplaceListingRepository(): ApiServiceBundle['marketplaceListingRepository'] {
  const listing = {} as PineConnectDb.StoredMarketplaceListing;

  return {
    createDraft: vi.fn(() => Promise.resolve(listing)),
    listForDeveloper: vi.fn(() => Promise.resolve([])),
    findForDeveloper: vi.fn(() => Promise.resolve(null)),
    updateDeveloperDraft: vi.fn(() => Promise.resolve(listing)),
    submitDeveloperDraft: vi.fn(() => Promise.resolve(listing)),
    listForAdmin: vi.fn(() => Promise.resolve([])),
    findForAdmin: vi.fn(() => Promise.resolve(null)),
    reviewListing: vi.fn(() => Promise.resolve(listing)),
    publishListing: vi.fn(() => Promise.resolve(listing)),
    unpublishListing: vi.fn(() => Promise.resolve(listing)),
    getPublishEligibility: vi.fn(() =>
      Promise.resolve({
        listingId: '00000000-0000-4000-8000-000000000000',
        eligible: false,
        reasons: [],
        requiresSecurityAdmin: false,
        activeEndpointEnvironments: [],
      }),
    ),
    listForUserMarketplace: vi.fn<ApiServiceBundle['marketplaceListingRepository']['listForUserMarketplace']>(
      ({ limit, offset }) =>
        Promise.resolve({
          items: [],
          limit,
          offset,
          totalVisible: 0,
          hasMore: false,
        }),
    ),
    findForUserMarketplace: vi.fn<ApiServiceBundle['marketplaceListingRepository']['findForUserMarketplace']>(
      () => Promise.resolve(null),
    ),
    listBadgesForAdmin: vi.fn(() => Promise.resolve([])),
    listBadgesForDeveloper: vi.fn(() => Promise.resolve([])),
    listActiveBadgesForListings: vi.fn(() => Promise.resolve([])),
    getBadgeGrantEligibility: vi.fn(() => Promise.resolve([])),
    grantBadge: vi.fn(),
    revokeBadge: vi.fn(() => Promise.resolve(null)),
  };
}

function expectMarketplaceBadgeRepositoryMethods(repository: unknown): void {
  const candidate = repository as Record<string, unknown>;
  expect(typeof candidate.listBadgesForAdmin).toBe('function');
  expect(typeof candidate.grantBadge).toBe('function');
  expect(typeof candidate.revokeBadge).toBe('function');
  expect(typeof candidate.listActiveBadgesForListings).toBe('function');
  expect(typeof candidate.listBadgesForDeveloper).toBe('function');
  expect(typeof candidate.getBadgeGrantEligibility).toBe('function');
}

function createProviderAnalyticsRepository(): ApiServiceBundle['providerAnalyticsRepository'] {
  return {
    getProviderAnalyticsSummary: vi.fn(),
  };
}

function createCommercialReadinessRepository(): ApiServiceBundle['commercialReadinessRepository'] {
  return {
    listProfiles: vi.fn(),
    getProfile: vi.fn(),
    upsertProfile: vi.fn(),
    createUsageReport: vi.fn(),
    getUsageReport: vi.fn(),
    listUsageReports: vi.fn(),
  };
}

function createOrganizationPolicyRepository(): ApiServiceBundle['organizationPolicyRepository'] {
  return {
    listPolicyTemplates: vi.fn(() => []),
    getPolicyForOrganization: vi.fn(() => Promise.resolve(null)),
    upsertPolicy: vi.fn(),
    applyTemplate: vi.fn(),
    findActiveMembershipForUser: vi.fn(() => Promise.resolve(null)),
    findPolicyForUser: vi.fn(() => Promise.resolve(null)),
    findPolicyForOrganization: vi.fn(() => Promise.resolve(null)),
    ensureLocalDefaultOrganization: vi.fn(),
  };
}

function withRuntimeSafetyConfig(
  overrides: Parameters<typeof createApiTestConfig>[0] = {},
): ReturnType<typeof createApiTestConfig> {
  return {
    ...createApiTestConfig(overrides),
    runtimeSafety: {
      policySource: 'database',
      counterAdapter: 'memory',
      ...overrides.runtimeSafety,
    },
  };
}

const validProdEnv = {
  PINE_ENV: 'prod',
  NODE_ENV: 'production',
  API_HOST: '127.0.0.1',
  API_PORT: '4000',
  API_PUBLIC_URL: 'https://api.pineconnect.example',
  APP_BASE_URL: 'https://app.pineconnect.example',
  MCP_PUBLIC_URL: 'https://api.pineconnect.example/mcp',
  DATABASE_URL: 'postgres://pine:pinedev@localhost:5432/pine_connect',
  REDIS_URL: 'redis://localhost:6379',
  KEYCLOAK_ISSUER_URL: 'https://auth.pineconnect.example/realms/pine-connect',
  KEYCLOAK_CLIENT_ID: 'pine-connect-web',
  KEYCLOAK_CLIENT_SECRET: 'local-secret',
  AUTH_MODE: 'keycloak',
  SESSION_SECRET: 'local-development-session-secret-change-me-0001',
  SESSION_COOKIE_SECURE: 'true',
  TOKEN_ENCRYPTION_MODE: 'kms',
  TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
  TOKEN_ENCRYPTION_KMS_PROVIDER: 'aws',
  TOKEN_ENCRYPTION_KMS_KEY_ID: 'arn:aws:kms:ap-south-1:123456789012:key/prod-key',
  LOG_LEVEL: 'info',
  LOGGING_ENABLED: 'true',
  RUNTIME_SAFETY_POLICY_SOURCE: 'database',
  RUNTIME_SAFETY_COUNTER_ADAPTER: 'redis',
  IMMUTABLE_AUDIT_SINK: 'file',
  IMMUTABLE_AUDIT_FAIL_CLOSED: 'true',
  IMMUTABLE_AUDIT_FILE_PATH: '/var/lib/pine-connect/audit/immutable-audit.jsonl',
  ALERT_SINK: 'file',
  ALERT_FILE_PATH: '/var/log/pine-connect/audit-alerts.jsonl',
} as const;

function createCompleteServiceBundle(overrides: Partial<ApiServiceBundle> = {}): ApiServiceBundle {
  return {
    authService: createAuthService(),
    registryRepository: createRegistryRepository(),
    deepLinkService: createDeepLinkService(),
    keycloakAuthStateStore: createKeycloakAuthStateStore(),
    auditWriter: createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    connectionService: createConnectionService(),
    permissionService: createPermissionService(),
    vaultTokenService: createVaultTokenService(),
    runtimeRouterService: createRuntimeRouterService(),
    highRiskConfirmationService: createHighRiskConfirmationService(),
    providerOAuthService: createProviderOAuthService(),
    providerTokenRevokeService: createProviderTokenRevokeService(),
    providerMcpClient: createProviderMcpClient(),
    runtimeSafetyRepository: createRuntimeSafetyRepository(),
    developerMembershipRepository: createDeveloperMembershipRepository(),
    providerSubmissionRepository: createProviderSubmissionRepository(),
    mcpServerSubmissionRepository: createMcpServerSubmissionRepository(),
    mcpEndpointValidationRepository: createMcpEndpointValidationRepository(),
    mcpToolPreviewRepository: createMcpToolPreviewRepository(),
    submissionReviewRepository: createSubmissionReviewRepository(),
    marketplaceListingRepository: createMarketplaceListingRepository(),
    providerAnalyticsRepository: createProviderAnalyticsRepository(),
    commercialReadinessRepository: createCommercialReadinessRepository(),
    organizationPolicyRepository: createOrganizationPolicyRepository(),
    mcpEndpointValidationQueue: {
      enqueue: vi.fn(() =>
        Promise.resolve({
          jobId: 'test-validation-job',
        }),
      ),
      checkReadiness: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
    },
    userRepository: { findById: vi.fn(() => Promise.resolve(null)) },
    connectionRepository: { findByUserId: vi.fn(() => Promise.resolve([])) },
    permissionRepository: { findByUserId: vi.fn(() => Promise.resolve([])) },
    ...overrides,
  };
}

type CompositeAuditWriterOptionsForTest = {
  readonly primaryWriter?: unknown;
  readonly immutableSink?: unknown;
  readonly alertSink?: unknown;
  readonly alertEvaluator?: unknown;
  readonly failClosed?: boolean;
};

describe('createApiServiceFactory audit writer wiring', () => {
  it('wraps the durable audit writer with memory immutable audit and alert sinks when audit is enabled', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(auditMocks.LocalImmutableAuditSink).toHaveBeenCalledWith({
        sinkId: 'pine-connect-api-local',
      });
      expect(auditMocks.LocalAlertSink).toHaveBeenCalledTimes(1);
      expect(auditMocks.SecurityAlertEvaluator).toHaveBeenCalledTimes(1);
      expect(auditMocks.CompositeAuditEventWriter).toHaveBeenCalledTimes(1);
      const compositeOptions = firstMockCallArgument(
        auditMocks.CompositeAuditEventWriter,
      ) as CompositeAuditWriterOptionsForTest | undefined;
      expect(compositeOptions?.primaryWriter).toBeTypeOf('object');
      expect(compositeOptions).toMatchObject({
        immutableSink: auditMocks.localImmutableAuditSink,
        alertSink: auditMocks.localAlertSink,
        alertEvaluator: auditMocks.securityAlertEvaluator,
        failClosed: false,
      });
      expect(auditMocks.FileImmutableAuditSink).not.toHaveBeenCalled();
      expect(auditMocks.FileAlertSink).not.toHaveBeenCalled();
      expect(bundle.auditWriter).toBe(auditMocks.compositeAuditWriter);
    } finally {
      await bundle.close?.();
    }
  });

  it('wires configured file immutable audit and alert sinks', async () => {
    const factoryConfig = withRuntimeSafetyConfig({
      audit: {
        immutable: {
          sink: 'file',
          failClosed: true,
          filePath: '/tmp/pine-connect/immutable-audit.jsonl',
        },
      },
      alerting: {
        sink: 'file',
        filePath: '/tmp/pine-connect/audit-alerts.jsonl',
      },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(auditMocks.FileImmutableAuditSink).toHaveBeenCalledWith({
        sinkId: 'pine-connect-api-local',
        filePath: '/tmp/pine-connect/immutable-audit.jsonl',
      });
      expect(auditMocks.FileAlertSink).toHaveBeenCalledWith({
        filePath: '/tmp/pine-connect/audit-alerts.jsonl',
      });
      expect(auditMocks.CompositeAuditEventWriter).toHaveBeenCalledTimes(1);
      const compositeOptions = firstMockCallArgument(
        auditMocks.CompositeAuditEventWriter,
      ) as CompositeAuditWriterOptionsForTest | undefined;
      expect(compositeOptions).toMatchObject({
        immutableSink: auditMocks.fileImmutableAuditSink,
        alertSink: auditMocks.fileAlertSink,
        failClosed: true,
      });
      expect(auditMocks.LocalImmutableAuditSink).not.toHaveBeenCalled();
      expect(auditMocks.LocalAlertSink).not.toHaveBeenCalled();
      expect(bundle.auditWriter).toBe(auditMocks.compositeAuditWriter);
    } finally {
      await bundle.close?.();
    }
  });

  it('rejects disabled immutable audit configuration in production config validation', () => {
    expect(() =>
      loadConfigFromEnv({
        ...validProdEnv,
        IMMUTABLE_AUDIT_SINK: 'disabled',
      }),
    ).toThrow(/IMMUTABLE_AUDIT_SINK=file/u);
  });

  it('uses the disabled audit writer without immutable audit or alert sinks when local audit is disabled', async () => {
    const factoryConfig = withRuntimeSafetyConfig({
      audit: { enabled: false },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      await expect(bundle.auditWriter.write({
        eventType: 'connectorcatalog.access',
        actorUserId: null,
        targetType: 'connector_catalog',
        targetId: 'catalog',
        requestId: 'req_disabled_audit',
        environment: 'local',
        decision: 'allow',
        reason: 'audit_disabled_test',
        metadata: {},
      })).resolves.toBeUndefined();
      expect(auditMocks.CompositeAuditEventWriter).not.toHaveBeenCalled();
      expect(auditMocks.LocalImmutableAuditSink).not.toHaveBeenCalled();
      expect(auditMocks.FileImmutableAuditSink).not.toHaveBeenCalled();
      expect(auditMocks.LocalAlertSink).not.toHaveBeenCalled();
      expect(auditMocks.FileAlertSink).not.toHaveBeenCalled();
      expect(auditMocks.SecurityAlertEvaluator).not.toHaveBeenCalled();
      expect(bundle.auditWriter).not.toBe(auditMocks.compositeAuditWriter);
    } finally {
      await bundle.close?.();
    }
  });
});

describe('createApiServiceFactory runtime router wiring', () => {
  it('creates a usable vault token service for local fake-KMS config', async () => {
    const factoryConfig = createApiTestConfig({
      audit: { enabled: false },
      vault: {
        encryptionMode: 'kms',
        localSecret: null,
        keyVersion: 'fake-v2',
        kms: {
          provider: 'local-fake',
          keyId: 'fake-kms-key',
        },
      },
    });
    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      if (bundle.vaultTokenService === undefined) {
        throw new Error('Expected createApiServiceFactory to construct vaultTokenService.');
      }

      const result = await bundle.vaultTokenService.storeToken({
        requestId: 'req_fake_kms',
        environment: 'dev',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        userConnectionId: '22222222-2222-4222-8222-222222222222',
        tokenType: 'access_token',
        rawToken: 'provider-access-token',
        scopes: ['read'],
        expiresAt: null,
      });

      expect(result.token).toMatchObject({
        userConnectionId: '22222222-2222-4222-8222-222222222222',
        tokenType: 'access_token',
        keyId: 'fake-kms-key',
        keyVersion: 'fake-v2',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      });
      const storeInput = dbMocks.vaultTokenRepository.storeEncryptedToken.mock.calls[0]?.[0];
      expect(storeInput?.encryptedToken.ciphertext).toMatch(/^kms:v1:/u);
      expect(storeInput?.encryptedToken).toMatchObject({
        keyId: 'fake-kms-key',
        keyVersion: 'fake-v2',
        algorithm: 'FAKE-KMS-AES-256-GCM',
      });
    } finally {
      await bundle.close?.();
    }
  });

  it('fails closed for unsupported AWS KMS vault token writes without exposing secrets', async () => {
    const rawToken = 'provider-access-token-secret-value';
    const keyId = 'arn:aws:kms:ap-south-1:123456789012:key/prod-key';
    const factoryConfig = createApiTestConfig({
      audit: { enabled: false },
      vault: {
        encryptionMode: 'kms',
        localSecret: null,
        keyVersion: 'aws-v1',
        kms: {
          provider: 'aws',
          keyId,
        },
      },
    });
    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      if (bundle.vaultTokenService === undefined) {
        throw new Error('Expected createApiServiceFactory to construct vaultTokenService.');
      }

      const vaultTokenService = bundle.vaultTokenService;
      let thrownError: unknown;

      try {
        await Promise.resolve().then(() =>
          vaultTokenService.storeToken({
            requestId: 'req_aws_kms',
            environment: 'prod',
            actorUserId: '11111111-1111-4111-8111-111111111111',
            userConnectionId: '22222222-2222-4222-8222-222222222222',
            tokenType: 'access_token',
            rawToken,
            scopes: ['read'],
            expiresAt: null,
          }),
        );
      } catch (error: unknown) {
        thrownError = error;
      }

      expect(thrownError).toBeInstanceOf(Error);
      if (!(thrownError instanceof Error)) {
        throw new Error('Expected unsupported AWS KMS write to reject with an Error.');
      }

      expect(thrownError.message).toMatch(/KMS provider "aws" is not configured/i);
      expect(thrownError.message).not.toContain(rawToken);
      expect(thrownError.message).not.toContain(keyId);
      expect(thrownError.message).not.toMatch(/prod-key|123456789012|access-token-secret/u);
      expect(dbMocks.vaultTokenRepository.storeEncryptedToken).not.toHaveBeenCalled();
    } finally {
      await bundle.close?.();
    }
  });

  it('creates a Redis-backed Keycloak auth state store in the service bundle', async () => {
    const factory = createApiServiceFactory(withRuntimeSafetyConfig());
    const services = await factory();

    const store = services.keycloakAuthStateStore;
    expect(store).toBeDefined();
    if (!store) {
      throw new Error('Expected createApiServiceFactory to construct keycloakAuthStateStore.');
    }
    expect(typeof store.save).toBe('function');
    expect(typeof store.consume).toBe('function');

    await services.close?.();
  });

  it('constructs the runtime router services with provider policy and call options', async () => {
    const factoryConfig = withRuntimeSafetyConfig({
      provider: {
        allowNoAuthMcp: false,
        callTimeoutMs: 12_345,
        callMaxRetries: 7,
      },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      if (bundle.runtimeRouterService === undefined) {
        throw new Error('Expected createApiServiceFactory to construct runtimeRouterService.');
      }

      expect(typeof bundle.runtimeRouterService.listExternalTools).toBe('function');
      expect(typeof bundle.runtimeRouterService.callExternalTool).toBe('function');
      expect(routerMocks.RuntimePolicyService).toHaveBeenCalledWith(
        expect.objectContaining({
          config: {
            environment: factoryConfig.environment,
            allowNoAuthMcp: false,
          },
        }),
      );
      const policyOptions = firstMockCallArgument(routerMocks.RuntimePolicyService) as
        | {
            readonly runtimeSafetyEvaluator?: {
              readonly evaluate?: unknown;
            };
            readonly organizationPolicyResolver?: {
              readonly resolveForUser?: unknown;
            };
          }
        | undefined;
      expect(dbMocks.KyselyRuntimeSafetyRepository).toHaveBeenCalledWith(
        dbMocks.db,
        factoryConfig.environment,
      );
      const inMemoryCounterOptions = firstMockCallArgument(
        securityMocks.InMemoryRateLimitCounterStore,
      ) as { readonly clock?: unknown } | undefined;
      expect(typeof inMemoryCounterOptions?.clock).toBe('function');
      expect(securityMocks.RuntimeSafetyPolicyService).toHaveBeenCalledWith({
        repository: dbMocks.runtimeSafetyRepository,
        rateLimitCounterStore: securityMocks.inMemoryRateLimitCounterStore,
        environment: factoryConfig.environment,
      });
      expect(policyOptions?.runtimeSafetyEvaluator).toBe(securityMocks.runtimeSafetyPolicyService);
      expect(typeof policyOptions?.organizationPolicyResolver?.resolveForUser).toBe('function');
      expect(routerMocks.HttpJsonRpcProviderMcpClient).toHaveBeenCalledWith({
        timeoutMs: 12_345,
        maxRetries: 7,
        allowPrivateNetworkUrls: true,
        hostnameResolver: null,
      });
      expect(routerMocks.RuntimeRouterService).toHaveBeenCalledWith(
        expect.objectContaining({
          environment: factoryConfig.environment,
          runtimePolicyService: routerMocks.runtimePolicyService,
          providerClient: routerMocks.providerClient,
          confirmationService: securityMocks.highRiskConfirmationService,
          highRiskConfirmation: {
            enabled: true,
            requiredRiskLevels: ['high', 'restricted'],
            baseUrl: factoryConfig.highRiskConfirmation.baseUrl,
          },
        }),
      );
      const routerOptions = firstMockCallArgument(routerMocks.RuntimeRouterService) as
        | {
            readonly providerTokenResolver?: {
              readonly resolveProviderToken?: unknown;
            };
          }
        | undefined;
      expect(typeof routerOptions?.providerTokenResolver?.resolveProviderToken).toBe('function');

      const refreshOptions = firstMockCallArgument(
        providerTokenRefreshMocks.ProviderTokenRefreshService,
      ) as
        | {
            readonly config?: typeof factoryConfig;
            readonly configResolver?: { readonly resolve?: unknown };
            readonly oauthClient?: {
              readonly exchangeCode?: unknown;
              readonly refreshToken?: unknown;
            };
            readonly vaultTokenService?: {
              readonly storeToken?: unknown;
              readonly readAccessToken?: unknown;
              readonly readRefreshToken?: unknown;
            };
            readonly connectionService?: {
              readonly markReconnectRequired?: unknown;
              readonly updateConnectionAfterRefresh?: unknown;
            };
            readonly auditWriter?: { readonly write?: unknown };
            readonly now?: unknown;
          }
        | undefined;
      expect(refreshOptions?.config).toBe(factoryConfig);
      expect(typeof refreshOptions?.configResolver?.resolve).toBe('function');
      expect(typeof refreshOptions?.oauthClient?.exchangeCode).toBe('function');
      expect(typeof refreshOptions?.oauthClient?.refreshToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.storeToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.readAccessToken).toBe('function');
      expect(typeof refreshOptions?.vaultTokenService?.readRefreshToken).toBe('function');
      expect(typeof refreshOptions?.connectionService?.markReconnectRequired).toBe('function');
      expect(typeof refreshOptions?.connectionService?.updateConnectionAfterRefresh).toBe(
        'function',
      );
      expect(typeof refreshOptions?.auditWriter?.write).toBe('function');
      expect(typeof refreshOptions?.now).toBe('function');
      expect(refreshOptions?.config?.urls.appBaseUrl).toBe(factoryConfig.urls.appBaseUrl);
      expect(routerOptions?.providerTokenResolver).toBe(
        providerTokenRefreshMocks.providerTokenResolver,
      );
      expect(bundle.highRiskConfirmationService).toBe(securityMocks.highRiskConfirmationService);
    } finally {
      await bundle.close?.();
    }
  });

  it('bounds runtime external tools/list catalog reads and per-tool decisions', async () => {
    const factoryConfig = withRuntimeSafetyConfig();
    const visibleTools = Array.from({ length: 3 }, (_, index) => ({
      id: `44444444-4444-4444-8444-44444444444${index}`,
      mcpServerId: '33333333-3333-4333-8333-333333333333',
      name: `tool_${index}`,
      wireName: `bounded_server__tool_${index}`,
      displayName: `Tool ${index}`,
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: [],
      riskLevel: 'low' as const,
      defaultPermission: 'allow_after_connection' as const,
      defaultVisibility: 'visible' as const,
      status: 'active' as const,
      discoveredAt: null,
    }));
    dbMocks.registryRepository.listMcpServerCatalog.mockResolvedValueOnce([
      {
        providerSlug: 'bounded',
        providerDisplayName: 'Bounded',
        mcpServerSlug: 'server',
        mcpServerDisplayName: 'Server',
        description: null,
        categorySlug: null,
        authBoundary: 'provider',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: visibleTools.length,
      },
    ]);
    dbMocks.registryRepository.getMcpServerWithTools.mockResolvedValueOnce({
      provider: {
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'bounded',
        displayName: 'Bounded',
        description: null,
        status: 'active',
      },
      server: {
        id: '33333333-3333-4333-8333-333333333333',
        providerId: '11111111-1111-4111-8111-111111111111',
        categoryId: null,
        slug: 'server',
        displayName: 'Server',
        description: null,
        authBoundary: 'provider',
        status: 'active',
      },
      categorySlug: null,
      endpoints: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          mcpServerId: '33333333-3333-4333-8333-333333333333',
          environment: factoryConfig.environment,
          endpointUrl: 'https://mcp.bounded.example/server',
          transport: 'streamable_http' as const,
          authType: 'oauth2' as const,
          authConfigRef: 'provider-auth-config:bounded',
          status: 'active' as const,
        },
      ],
      tools: visibleTools,
    });
    routerMocks.runtimePolicyService.decideListVisibleTool.mockResolvedValue({
      allowed: false,
      reason: 'permission_not_granted',
      safeTarget: { toolWireName: 'bounded_server__tool_0' },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      const definitions = await bundle.runtimeRouterService?.listExternalTools({
        requestId: 'req-tools-list-bounds',
        environment: factoryConfig.environment,
        appBaseUrl: factoryConfig.urls.appBaseUrl,
        user: {
          id: '99999999-9999-4999-8999-999999999999',
          roles: ['end_user'],
        },
      });

      expect(definitions).toEqual([]);
      expect(dbMocks.registryRepository.listMcpServerCatalog).toHaveBeenCalledWith({
        environment: factoryConfig.environment,
        limit: 100,
      });
      expect(dbMocks.registryRepository.getMcpServerWithTools).toHaveBeenCalledWith(
        'bounded',
        'server',
        {
          activeVisibleToolsOnly: true,
          toolLimit: 2048,
        },
      );
      expect(routerMocks.runtimePolicyService.decide).not.toHaveBeenCalled();
      expect(routerMocks.runtimePolicyService.decideListVisibleTool).toHaveBeenCalledTimes(
        visibleTools.length,
      );
      const firstVisibilityDecisionInput = routerMocks.runtimePolicyService.decideListVisibleTool
        .mock.calls[0]?.[0] as
        | {
            readonly requestId: string;
            readonly user: { readonly id: string; readonly roles: readonly string[] };
            readonly organizationPolicyResolution: unknown;
            readonly target: {
              readonly provider: { readonly slug: string };
              readonly server: { readonly slug: string };
              readonly activeEndpoint: { readonly environment: string };
              readonly tool: (typeof visibleTools)[number];
            };
          }
        | undefined;
      expect(firstVisibilityDecisionInput?.requestId).toBe('req-tools-list-bounds');
      expect(firstVisibilityDecisionInput?.user).toEqual({
        id: '99999999-9999-4999-8999-999999999999',
        roles: ['end_user'],
      });
      expect(firstVisibilityDecisionInput?.organizationPolicyResolution).toEqual(
        expect.objectContaining({ status: 'resolved' }),
      );
      expect(
        routerMocks.runtimePolicyService.resolveOrganizationPolicyForUser,
      ).toHaveBeenCalledTimes(1);
      expect(firstVisibilityDecisionInput?.target.provider.slug).toBe('bounded');
      expect(firstVisibilityDecisionInput?.target.server.slug).toBe('server');
      expect(firstVisibilityDecisionInput?.target.activeEndpoint.environment).toBe(
        factoryConfig.environment,
      );
      expect(firstVisibilityDecisionInput?.target.tool).toBe(visibleTools[0]);
    } finally {
      await bundle.close?.();
    }
  });

  it('does not let organization-policy blocked tools exhaust the allowed tools/list budget', async () => {
    const factoryConfig = withRuntimeSafetyConfig();
    const visibleTools = Array.from({ length: 514 }, (_, index) => ({
      id: `44444444-4444-4444-8444-${String(index + 1).padStart(12, '0')}`,
      mcpServerId: '33333333-3333-4333-8333-333333333333',
      name: `tool_${index}`,
      wireName: `bounded_server__tool_${index}`,
      displayName: `Tool ${index}`,
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: [],
      riskLevel: 'low' as const,
      defaultPermission: 'allow_after_connection' as const,
      defaultVisibility: 'visible' as const,
      status: 'active' as const,
      discoveredAt: null,
    }));
    dbMocks.registryRepository.listMcpServerCatalog.mockResolvedValueOnce([
      {
        providerSlug: 'bounded',
        providerDisplayName: 'Bounded',
        mcpServerSlug: 'server',
        mcpServerDisplayName: 'Server',
        description: null,
        categorySlug: null,
        authBoundary: 'provider',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: visibleTools.length,
      },
    ]);
    dbMocks.registryRepository.getMcpServerWithTools.mockResolvedValueOnce({
      provider: {
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'bounded',
        displayName: 'Bounded',
        description: null,
        status: 'active',
      },
      server: {
        id: '33333333-3333-4333-8333-333333333333',
        providerId: '11111111-1111-4111-8111-111111111111',
        categoryId: null,
        slug: 'server',
        displayName: 'Server',
        description: null,
        authBoundary: 'provider',
        status: 'active',
      },
      categorySlug: null,
      endpoints: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          mcpServerId: '33333333-3333-4333-8333-333333333333',
          environment: factoryConfig.environment,
          endpointUrl: 'https://mcp.bounded.example/server',
          transport: 'streamable_http' as const,
          authType: 'oauth2' as const,
          authConfigRef: 'provider-auth-config:bounded',
          status: 'active' as const,
        },
      ],
      tools: visibleTools,
    });
    routerMocks.runtimePolicyService.decideListVisibleTool.mockImplementation(
      (input: {
        readonly target: {
          readonly tool: {
            readonly wireName: string;
          };
        };
      }) =>
      Promise.resolve(
        input.target.tool.wireName === 'bounded_server__tool_513'
          ? { allowed: true, reason: 'runtime_policy_visible' }
          : {
              allowed: false,
              reason: 'organization_policy_blocked',
              safeTarget: { toolWireName: input.target.tool.wireName },
            },
      ),
    );

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      const definitions = await bundle.runtimeRouterService?.listExternalTools({
        requestId: 'req-tools-list-filtered-budget',
        environment: factoryConfig.environment,
        appBaseUrl: factoryConfig.urls.appBaseUrl,
        user: {
          id: '99999999-9999-4999-8999-999999999999',
          roles: ['end_user'],
        },
      });

      expect(definitions).toEqual([
        {
          name: 'bounded_server__tool_513',
          title: 'Tool 513',
          description: 'Call Tool 513.',
          inputSchema: { type: 'object' },
        },
      ]);
      expect(routerMocks.runtimePolicyService.decideListVisibleTool).toHaveBeenCalledTimes(514);
      expect(
        routerMocks.runtimePolicyService.resolveOrganizationPolicyForUser,
      ).toHaveBeenCalledTimes(1);
      expect(routerMocks.runtimePolicyService.decide).not.toHaveBeenCalled();
    } finally {
      await bundle.close?.();
    }
  });

  it('wires a Redis-backed high-risk confirmation service when configured', async () => {
    const factoryConfig = withRuntimeSafetyConfig({
      highRiskConfirmation: {
        enabled: true,
        store: 'redis',
        ttlSeconds: 123,
        baseUrl: 'https://app.dev.pineconnect.example/confirm',
        requiredRiskLevels: ['restricted'],
      },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(securityMocks.HighRiskConfirmationService).toHaveBeenCalledWith(
        expect.objectContaining({
          tokenHashSecret: factoryConfig.session.secret,
          ttlSeconds: 123,
        }),
      );
      const confirmationOptions = firstMockCallArgument(
        securityMocks.HighRiskConfirmationService,
      ) as { readonly store?: unknown } | undefined;
      expect(confirmationOptions?.store).toBeInstanceOf(RedisHighRiskConfirmationStore);
      const routerOptions = firstMockCallArgument(routerMocks.RuntimeRouterService) as
        | {
            readonly confirmationService?: unknown;
            readonly highRiskConfirmation?: unknown;
          }
        | undefined;
      expect(routerOptions?.confirmationService).toBe(securityMocks.highRiskConfirmationService);
      expect(routerOptions?.highRiskConfirmation).toEqual({
        enabled: true,
        requiredRiskLevels: ['restricted'],
        baseUrl: 'https://app.dev.pineconnect.example/confirm',
      });
      expect(bundle.highRiskConfirmationService).toBe(securityMocks.highRiskConfirmationService);
    } finally {
      await bundle.close?.();
    }
  });

  it('uses a schema-valid tool wire name for runtime safety repository readiness', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      const killSwitchInput = firstMockCallArgument(
        dbMocks.runtimeSafetyRepository.listActiveKillSwitches,
      ) as { readonly target?: { readonly toolWireName?: string } } | undefined;
      const rateLimitInput = firstMockCallArgument(
        dbMocks.runtimeSafetyRepository.listRateLimitRules,
      ) as { readonly target?: { readonly toolWireName?: string } } | undefined;

      expect(killSwitchInput?.target?.toolWireName).toBe('startup_readiness__tool');
      expect(rateLimitInput?.target?.toolWireName).toBe('startup_readiness__tool');
    } finally {
      await bundle.close?.();
    }
  });

  it('constructs a Redis-backed runtime safety counter adapter in production', async () => {
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'redis',
      },
    } as ReturnType<typeof createApiTestConfig>;

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      const redisCounterOptions = firstMockCallArgument(securityMocks.RedisRateLimitCounterStore) as
        | {
            readonly redis?: unknown;
          }
        | undefined;
      expect(redisCounterOptions?.redis).toBeTypeOf('object');
      expect(securityMocks.InMemoryRateLimitCounterStore).not.toHaveBeenCalled();
      expect(securityMocks.RuntimeSafetyPolicyService).toHaveBeenCalledWith({
        repository: dbMocks.runtimeSafetyRepository,
        rateLimitCounterStore: securityMocks.redisRateLimitCounterStore,
        environment: 'prod',
      });
    } finally {
      await bundle.close?.();
    }
  });

  it('wires a deterministic in-memory MCP endpoint validation queue locally', async () => {
    const factoryConfig = withRuntimeSafetyConfig({
      endpointValidation: {
        queueAdapter: 'memory',
        queueName: 'local-validation',
        workerConcurrency: 1,
        timeoutMs: 2500,
        maxRetries: 0,
        staleAfterSeconds: 600,
      },
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(bundle.mcpEndpointValidationRepository).toBeDefined();
      if (!bundle.mcpEndpointValidationQueue) {
        throw new Error('Expected MCP endpoint validation queue to be wired.');
      }
      const result = await bundle.mcpEndpointValidationQueue.enqueue({
        validationRunId: '11111111-1111-4111-8111-111111111111',
        requestId: 'req_validation_queue',
      });
      expect(result.jobId).toMatch(/^memory-validation-/u);
      expect(JSON.stringify(result)).not.toMatch(/endpointUrl|authConfigRef|secret|token/iu);
      expect(bullmqMocks.Queue).not.toHaveBeenCalled();
    } finally {
      await bundle.close?.();
    }
  });

  it('wires the provider analytics repository into the API service bundle', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(dbMocks.KyselyProviderAnalyticsRepository).toHaveBeenCalledWith(dbMocks.db);
      if (bundle.providerAnalyticsRepository === undefined) {
        throw new Error('Expected createApiServiceFactory to construct providerAnalyticsRepository.');
      }
      expect(bundle.providerAnalyticsRepository).toBe(dbMocks.providerAnalyticsRepository);
      expect(typeof bundle.providerAnalyticsRepository.getProviderAnalyticsSummary).toBe(
        'function',
      );
    } finally {
      await bundle.close?.();
    }
  });

  it('wires the commercial readiness repository into the API service bundle', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(dbMocks.KyselyCommercialReadinessRepository).toHaveBeenCalledWith(dbMocks.db);
      if (bundle.commercialReadinessRepository === undefined) {
        throw new Error(
          'Expected createApiServiceFactory to construct commercialReadinessRepository.',
        );
      }
      expect(bundle.commercialReadinessRepository).toBe(
        dbMocks.commercialReadinessRepository,
      );
      expect(typeof bundle.commercialReadinessRepository.createUsageReport).toBe(
        'function',
      );
    } finally {
      await bundle.close?.();
    }
  });

  it('wires the organization marketplace policy repository into the API service bundle', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(dbMocks.KyselyOrganizationPolicyRepository).toHaveBeenCalledWith(dbMocks.db);
      expect(
        (bundle as { readonly organizationPolicyRepository?: unknown })
          .organizationPolicyRepository,
      ).toBe(dbMocks.organizationPolicyRepository);
    } finally {
      await bundle.close?.();
    }
  });

  it('preserves organization attribution when runtime policy resolver finds membership without active policy', async () => {
    const factoryConfig = withRuntimeSafetyConfig();
    dbMocks.organizationPolicyRepository.findPolicyForUser.mockResolvedValueOnce({
      organization: {
        id: '33333333-3333-4333-8333-333333333333',
        slug: 'acme',
      },
      policy: null,
    });

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      const policyOptions = firstMockCallArgument(routerMocks.RuntimePolicyService) as
        | {
            readonly organizationPolicyResolver?: {
              readonly resolveForUser?: (input: {
                readonly userId: string;
                readonly environment: typeof factoryConfig.environment;
              }) => Promise<unknown>;
            };
          }
        | undefined;
      const resolved = await policyOptions?.organizationPolicyResolver?.resolveForUser?.({
        userId: '99999999-9999-4999-8999-999999999999',
        environment: factoryConfig.environment,
      });

      expect(resolved).toEqual({
        organization: {
          id: '33333333-3333-4333-8333-333333333333',
          slug: 'acme',
        },
        policy: null,
      });
    } finally {
      await bundle.close?.();
    }
  });

  it('wires marketplace verification badge repository methods into the API service bundle', async () => {
    const factoryConfig = withRuntimeSafetyConfig();

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expectMarketplaceBadgeRepositoryMethods(bundle.marketplaceListingRepository);
    } finally {
      await bundle.close?.();
    }
  });

  it('wires a BullMQ MCP endpoint validation queue with config-driven name in production', async () => {
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'redis',
      },
      endpointValidation: {
        queueAdapter: 'bullmq',
        queueName: 'prod-provider-validation',
        workerConcurrency: 4,
        timeoutMs: 8000,
        maxRetries: 2,
        staleAfterSeconds: 3600,
      },
    } as ReturnType<typeof createApiTestConfig>;

    const bundle = await createApiServiceFactory(factoryConfig)();

    try {
      expect(bullmqMocks.Queue).toHaveBeenCalledWith(
        'prod-provider-validation',
        expect.objectContaining({
          connection: redisMocks.redisClient,
        }),
      );
      expect(bullmqMocks.queue.waitUntilReady).toHaveBeenCalled();
      if (!bundle.mcpEndpointValidationQueue) {
        throw new Error('Expected MCP endpoint validation queue to be wired.');
      }
      const result = await bundle.mcpEndpointValidationQueue.enqueue({
        validationRunId: '22222222-2222-4222-8222-222222222222',
        requestId: 'req_bullmq_validation_queue',
      });
      expect(result).toEqual({ jobId: 'bullmq-validation-job' });
      expect(bullmqMocks.queue.add).toHaveBeenCalledWith(
        'validate-endpoint',
        {
          validationRunId: '22222222-2222-4222-8222-222222222222',
          requestId: 'req_bullmq_validation_queue',
        },
        expect.objectContaining({
          attempts: 3,
        }),
      );
    } finally {
      await bundle.close?.();
    }
  });

  it('refuses startup when BullMQ validation queue readiness fails', async () => {
    bullmqMocks.queue.waitUntilReady.mockRejectedValueOnce(
      new Error('validation queue unavailable'),
    );
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'redis',
      },
      endpointValidation: {
        queueAdapter: 'bullmq',
        queueName: 'prod-provider-validation',
        workerConcurrency: 4,
        timeoutMs: 8000,
        maxRetries: 2,
        staleAfterSeconds: 3600,
      },
    } as ReturnType<typeof createApiTestConfig>;

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /validation queue unavailable/u,
    );
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
    expect(bullmqMocks.queue.close).toHaveBeenCalled();
    expect(redisMocks.redisClient.disconnect).toHaveBeenCalled();
    expect(dbMocks.db.destroy).toHaveBeenCalled();
  });

  it('refuses startup and cleans up when Redis counter readiness fails in production', async () => {
    redisMocks.redisClient.ping.mockRejectedValueOnce(new Error('redis unavailable'));
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'redis',
      },
    } as ReturnType<typeof createApiTestConfig>;

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(/redis unavailable/i);
    expect(redisMocks.redisClient.ping).toHaveBeenCalledTimes(1);
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
    expect(redisMocks.redisClient.disconnect).toHaveBeenCalled();
    expect(dbMocks.db.destroy).toHaveBeenCalled();
  });

  it('refuses startup before router wiring when Redis confirmation store readiness fails', async () => {
    redisMocks.redisClient.ping.mockRejectedValueOnce(new Error('confirmation redis unavailable'));
    const factoryConfig = withRuntimeSafetyConfig({
      highRiskConfirmation: {
        enabled: true,
        store: 'redis',
        ttlSeconds: 300,
        baseUrl: 'https://app.dev.pineconnect.example/confirm',
        requiredRiskLevels: ['high', 'restricted'],
      },
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'memory',
      },
    });

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /confirmation redis unavailable/i,
    );
    expect(redisMocks.redisClient.ping).toHaveBeenCalledTimes(1);
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
    expect(redisMocks.redisClient.disconnect).toHaveBeenCalled();
    expect(dbMocks.db.destroy).toHaveBeenCalled();
  });

  it('refuses startup and destroys the database when Redis construction throws synchronously', async () => {
    const constructorError = new Error('Invalid URL');
    redisMocks.Redis.mockImplementationOnce(function RedisThrowingMock() {
      throw constructorError;
    });
    const factoryConfig = withRuntimeSafetyConfig();

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(constructorError);
    expect(redisMocks.redisClient.ping).not.toHaveBeenCalled();
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
    expect(dbMocks.db.destroy).toHaveBeenCalled();
  });

  it('refuses production startup when runtime safety policy source is not database-backed', async () => {
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'none',
        counterAdapter: 'redis',
      },
    } as ReturnType<typeof createApiTestConfig>;

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /database-backed runtime safety policy repository/i,
    );
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
  });

  it('refuses production startup when rate-limit counter adapter config is missing', async () => {
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: null,
      },
    } as ReturnType<typeof createApiTestConfig>;

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /rate-limit counter adapter/i,
    );
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
  });

  it('does not wire the in-memory counter adapter in production', async () => {
    const factoryConfig = {
      ...createApiTestConfig({ environment: 'prod' }),
      runtimeSafety: {
        policySource: 'database',
        counterAdapter: 'memory',
      },
    } as ReturnType<typeof createApiTestConfig>;

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /in-memory rate-limit counter adapter.*prod/i,
    );
    expect(securityMocks.InMemoryRateLimitCounterStore).not.toHaveBeenCalled();
  });

  it('refuses startup when the runtime safety repository readiness check fails', async () => {
    dbMocks.runtimeSafetyRepository.listActiveKillSwitches.mockRejectedValueOnce(
      new Error('runtime safety repository unavailable'),
    );
    const factoryConfig = withRuntimeSafetyConfig({
      environment: 'prod',
      runtimeSafety: {
        counterAdapter: 'redis',
      },
    });

    await expect(createApiServiceFactory(factoryConfig)()).rejects.toThrow(
      /runtime safety repository unavailable/i,
    );
    expect(routerMocks.RuntimePolicyService).not.toHaveBeenCalled();
    expect(dbMocks.db.destroy).toHaveBeenCalled();
  });
});

describe('buildApiApp service bundle wiring', () => {
  it('supports deprecated auth-only service factory overrides', async () => {
    const localUserResult: Awaited<ReturnType<ApiAuthService['continueAsLocalUser']>> = {
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'local-user@pineconnect.local',
        displayName: 'Local Test User',
        roles: ['end_user'],
        authProvider: 'dev',
        authSubject: 'local-test-user',
        status: 'active',
      },
      session: {
        id: '22222222-2222-4222-8222-222222222222',
        userId: '11111111-1111-4111-8111-111111111111',
        sessionBinding: 'sha256:stored-only',
        roles: ['end_user'],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
        revokedAt: null,
      },
      aiClientConnection: null,
      sessionCookieValue: 'signed-session-cookie-value',
    };
    const continueAsLocalUser = vi.fn(() => Promise.resolve(localUserResult));
    const authService: ApiLegacyAuthService = {
      continueAsLocalUser,
      resolveSession: vi.fn(),
      logout: vi.fn(),
    };
    const app = await buildApiApp(config, {
      authServiceFactory: () => authService,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/auth/dev/continue',
      payload: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools'],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      authenticated: true,
      user: { email: 'local-user@pineconnect.local' },
    });
    expect(continueAsLocalUser).toHaveBeenCalledOnce();

    await app.close();
  });

  it('closes deprecated auth-only service bundle resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      authServiceFactory: () => ({
        authService: createAuthService(),
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });

  it('closes shared API service resources when the app closes', async () => {
    const close = vi.fn(() => Promise.resolve());
    const app = await buildApiApp(config, {
      serviceFactory: () => ({
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
        close,
      }),
    });

    await app.close();

    expect(close).toHaveBeenCalledOnce();
  });

  it.each([
    ['null result', null],
    [
      'missing auth service',
      {
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid auth service',
      {
        authService: { continueAsLocalUser: vi.fn() },
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'complete bundle missing continueWithIdentity',
      createCompleteServiceBundle({
        authService: {
          continueAsLocalUser: vi.fn(),
          resolveSession: vi.fn(),
          logout: vi.fn(),
        } as unknown as ApiServiceBundle['authService'],
      }),
    ],
    [
      'complete bundle with non-function continueWithIdentity',
      createCompleteServiceBundle({
        authService: {
          continueAsLocalUser: vi.fn(),
          continueWithIdentity: 'not-a-function',
          resolveSession: vi.fn(),
          logout: vi.fn(),
        } as unknown as ApiServiceBundle['authService'],
      }),
    ],
    [
      'null registry repository',
      {
        authService: createAuthService(),
        registryRepository: null,
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid registry repository',
      {
        authService: createAuthService(),
        registryRepository: { upsertCategory: vi.fn() } as unknown as ApiServiceBundle['registryRepository'],
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'missing deep-link service',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid keycloak auth state store',
      createCompleteServiceBundle({
        keycloakAuthStateStore: {
          save: 'not-a-function',
          consume: vi.fn(),
        } as unknown as ApiServiceBundle['keycloakAuthStateStore'],
      }),
    ],
    [
      'invalid audit writer',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: {},
        mcpOAuthService: createMcpOAuthService(),
      },
    ],
    [
      'invalid MCP OAuth service',
      {
        authService: createAuthService(),
        registryRepository: createRegistryRepository(),
        deepLinkService: createDeepLinkService(),
        keycloakAuthStateStore: createKeycloakAuthStateStore(),
        auditWriter: createAuditWriter(),
        mcpOAuthService: { registerClient: vi.fn() },
      },
    ],
    [
      'invalid runtime router service',
      createCompleteServiceBundle({
        runtimeRouterService: {
          listExternalTools: vi.fn(),
        } as unknown as ApiServiceBundle['runtimeRouterService'],
      }),
    ],
    [
      'invalid high-risk confirmation service',
      createCompleteServiceBundle({
        highRiskConfirmationService: {
          readSession: vi.fn(),
          approveSession: vi.fn(),
        } as unknown as ApiServiceBundle['highRiskConfirmationService'],
      }),
    ],
    [
      'vault token service missing readAccessToken',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
          revokeTokensForConnection: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
    [
      'vault token service missing revokeTokensForConnection',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
          readAccessToken: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
    [
      'vault token service missing runtime token methods',
      createCompleteServiceBundle({
        vaultTokenService: {
          storeToken: vi.fn(),
        } as unknown as ApiServiceBundle['vaultTokenService'],
      }),
    ],
    [
      'complete bundle missing provider token revoke service',
      (() => {
        const { providerTokenRevokeService: _providerTokenRevokeService, ...bundle } =
          createCompleteServiceBundle();

        return bundle;
      })(),
    ],
    [
      'invalid provider token revoke service',
      createCompleteServiceBundle({
        providerTokenRevokeService: {
          revokeForDisconnect: 'not-a-function',
        } as unknown as ApiServiceBundle['providerTokenRevokeService'],
      }),
    ],
    [
      'invalid provider analytics repository',
      createCompleteServiceBundle({
        providerAnalyticsRepository: {
          getProviderAnalyticsSummary: 'not-a-function',
        } as unknown as ApiServiceBundle['providerAnalyticsRepository'],
      }),
    ],
    [
      'invalid commercial readiness repository',
      createCompleteServiceBundle({
        commercialReadinessRepository: {
          listProfiles: vi.fn(),
          getProfile: vi.fn(),
          upsertProfile: vi.fn(),
          createUsageReport: 'not-a-function',
          getUsageReport: vi.fn(),
          listUsageReports: vi.fn(),
        } as unknown as ApiServiceBundle['commercialReadinessRepository'],
      }),
    ],
    [
      'marketplace listing repository missing badge methods',
      (() => {
        const { grantBadge: _grantBadge, ...repository } = createMarketplaceListingRepository();

        return createCompleteServiceBundle({
          marketplaceListingRepository:
            repository as unknown as ApiServiceBundle['marketplaceListingRepository'],
        });
      })(),
    ],
  ])('rejects invalid shared service factory output: %s', async (_name, serviceBundle) => {
    await expect(
      buildApiApp(config, {
        serviceFactory: () => serviceBundle as ApiServiceBundle,
      }),
    ).rejects.toThrow('Pine Connect API service factory returned an invalid service bundle.');
  });

  it.each([
    ['null result', null],
    ['unrelated object', {}],
    ['null auth service bundle', { authService: null }],
    ['missing auth method', { authService: { continueAsLocalUser: vi.fn() } }],
  ])('rejects invalid deprecated auth service factory output: %s', async (_name, authResult) => {
    await expect(
      buildApiApp(config, {
        authServiceFactory: () => authResult as ApiAuthService,
      }),
    ).rejects.toThrow('Pine Connect API auth service factory returned an invalid auth service.');
  });
});
