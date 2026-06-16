import {
  JoseMcpAccessTokenCodec,
  JoseSessionCodec,
  LocalDevAuthAdapter,
  McpOAuthService,
  PineAuthService,
  type PineAuthServiceOptions,
} from '@pine-connect/auth';
import {
  CompositeAuditEventWriter,
  FileAlertSink,
  FileImmutableAuditSink,
  LocalAlertSink,
  LocalImmutableAuditSink,
  SecurityAlertEvaluator,
  type AlertSink,
  type AuditEventWriter,
  type ImmutableAuditSink,
  type MaskedAuditEventList,
  type OperationsSummary,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import { ConnectionService } from '@pine-connect/connections';
import { DeepLinkService } from '@pine-connect/deep-links';
import type {
  GatewayToolCallInput,
  GatewayToolCallResult,
  GatewayToolContext,
  GatewayToolDefinition,
} from '@pine-connect/mcp-gateway';
import {
  createDatabase,
  KyselyAuditEventReader,
  KyselyAuditEventWriter,
  KyselyAuthRepository,
  KyselyCommercialReadinessRepository,
  KyselyConnectionRepository,
  KyselyDeveloperMembershipRepository,
  KyselyMcpEndpointValidationRepository,
  KyselyMcpToolPreviewRepository,
  KyselyMarketplaceListingRepository,
  KyselyMcpOAuthRepository,
  KyselyMcpServerSubmissionRepository,
  KyselyPermissionRepository,
  KyselyOrganizationPolicyRepository,
  KyselyProviderAnalyticsRepository,
  KyselyProviderSubmissionRepository,
  KyselyRegistryRepository,
  KyselyRuntimeSafetyRepository,
  KyselySubmissionReviewRepository,
  KyselyVaultTokenRepository,
} from '@pine-connect/db';
import { PermissionService } from '@pine-connect/permissions';
import type { RegistryRepository } from '@pine-connect/registry';
import {
  defaultProviderMcpHostnameResolver,
  HttpJsonRpcProviderMcpClient,
  type ProviderMcpClient,
  RuntimePolicyService,
  RuntimeRouterService,
} from '@pine-connect/router';
import {
  HighRiskConfirmationService,
  InMemoryRateLimitCounterStore,
  RedisRateLimitCounterStore,
  RuntimeSafetyPolicyService,
  type HighRiskConfirmationStore,
  type RateLimitCounterStore,
  type RuntimeSafetyPolicyRepository,
} from '@pine-connect/security';
import { FakeKmsTokenCipher, LocalTokenCipher, VaultTokenService } from '@pine-connect/vault';
import { Redis } from 'ioredis';
import {
  RedisKeycloakAuthStateStore,
  type KeycloakAuthStateStore,
} from '../auth/keycloak-auth-state-store.js';
import { RedisDeepLinkStore } from '../deep-links/redis-deep-link-store.js';
import { RegistryConnectorTargetResolver } from '../deep-links/registry-connector-target-resolver.js';
import { MemoryHighRiskConfirmationStore } from '../high-risk-confirmations/memory-high-risk-confirmation-store.js';
import {
  RedisHighRiskConfirmationStore,
  type RedisHighRiskConfirmationClient,
} from '../high-risk-confirmations/redis-high-risk-confirmation-store.js';
import type { AdminRuntimeSafetyRepository } from '../admin/admin-runtime-safety-service.js';
import { BullMqMcpEndpointValidationQueue } from '../developer/bullmq-mcp-endpoint-validation-queue.js';
import {
  InMemoryMcpEndpointValidationQueue,
  type McpEndpointValidationQueue,
} from '../developer/mcp-endpoint-validation-queue.js';
import { FetchProviderOAuthClient } from '../provider-oauth/provider-oauth-client.js';
import { PineConfigProviderOAuthConfigResolver } from '../provider-oauth/provider-oauth-config.js';
import { RedisProviderOAuthStateStore } from '../provider-oauth/redis-provider-oauth-state-store.js';
import { ProviderOAuthService } from '../provider-oauth/provider-oauth-service.js';
import { ProviderTokenRefreshService } from '../provider-oauth/provider-token-refresh-service.js';
import { ProviderTokenRevokeService } from '../provider-oauth/provider-token-revoke-service.js';

/**
 * Auth service surface used by API route handlers.
 */
export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'continueWithIdentity' | 'resolveSession' | 'logout'
>;

/**
 * Deprecated auth-only service surface accepted by legacy API test overrides.
 */
export type ApiLegacyAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'resolveSession' | 'logout'
>;

/**
 * Keycloak auth state store surface used by browser OIDC callback routes.
 */
export type ApiKeycloakAuthStateStore = Pick<KeycloakAuthStateStore, 'save' | 'consume'>;

/**
 * MCP OAuth service surface used by OAuth and MCP route handlers.
 */
export type ApiMcpOAuthService = Pick<
  McpOAuthService,
  'registerClient' | 'createAuthorizationCode' | 'exchangeAuthorizationCode' | 'verifyAccessToken'
>;

/**
 * Connection service surface used by connector connection route handlers.
 */
export type ApiConnectionService = Pick<
  ConnectionService,
  'getConnectionStatus' | 'completeLocalConnection' | 'completeOAuthConnection' | 'disconnect'
>;

/**
 * Permission service surface used by connector permission route handlers.
 */
export type ApiPermissionService = Pick<
  PermissionService,
  'listToolPermissions' | 'setToolPermission' | 'revokeToolPermission'
>;

/**
 * Vault token service surface used by local connection completion route handlers.
 */
export type ApiVaultTokenService = Pick<
  VaultTokenService,
  'storeToken' | 'readAccessToken' | 'revokeTokensForConnection'
>;

type ApiProviderRefreshVaultTokenService = ApiVaultTokenService &
  Pick<VaultTokenService, 'readRefreshToken' | 'storeRefreshedProviderTokens'>;

/**
 * Runtime router service surface used by the MCP gateway route for external tools.
 */
export interface ApiRuntimeRouterService {
  /**
   * Lists user-visible runtime external MCP tools.
   *
   * @param context - Authenticated gateway request context.
   * @returns External tool definitions safe to expose to MCP clients.
   */
  listExternalTools(context: GatewayToolContext): Promise<readonly GatewayToolDefinition[]>;

  /**
   * Calls a user-visible runtime external MCP tool.
   *
   * @param input - Gateway tool-call context and arguments.
   * @returns Safe MCP tool result.
   */
  callExternalTool(input: GatewayToolCallInput): Promise<GatewayToolCallResult>;
}

/**
 * High-risk confirmation service surface used by router and customer routes.
 */
export type ApiHighRiskConfirmationService = Pick<
  HighRiskConfirmationService,
  'createSession' | 'readSession' | 'approveSession' | 'denySession' | 'consumeConfirmation'
>;

/**
 * Provider OAuth service surface used by connector OAuth routes.
 */
export type ApiProviderOAuthService = Pick<ProviderOAuthService, 'start' | 'completeCallback'>;

/**
 * Provider token revoke service surface used by connector disconnect routes.
 */
export type ApiProviderTokenRevokeService = Pick<ProviderTokenRevokeService, 'revokeForDisconnect'>;

/**
 * Provider MCP client surface used by admin tool discovery.
 */
export type ApiProviderMcpClient = Pick<ProviderMcpClient, 'callTool' | 'listTools'>;

const runtimeExternalToolCatalogLimit = 100;
const runtimeExternalToolDecisionLimit = 512;
const runtimeExternalToolScanLimit = 2_048;

/**
 * Developer membership repository surface used by developer onboarding APIs.
 */
export type ApiDeveloperMembershipRepository = Pick<
  KyselyDeveloperMembershipRepository,
  | 'createMembership'
  | 'updateMembership'
  | 'listActiveMembershipsForUser'
  | 'listAdminMemberships'
  | 'findMembershipById'
>;

/**
 * Provider submission repository surface used by developer and admin review APIs.
 */
export type ApiProviderSubmissionRepository = Pick<
  KyselyProviderSubmissionRepository,
  | 'createDraft'
  | 'listForDeveloper'
  | 'updateDeveloperDraft'
  | 'submitDeveloperDraft'
  | 'listForAdminReview'
  | 'findById'
  | 'reviewSubmission'
>;

/**
 * MCP server submission repository surface used by developer and admin review APIs.
 */
export type ApiMcpServerSubmissionRepository = Pick<
  KyselyMcpServerSubmissionRepository,
  | 'createDraft'
  | 'listForDeveloper'
  | 'updateDeveloperDraft'
  | 'submitDeveloperDraft'
  | 'listForAdminReview'
  | 'findById'
  | 'findPromotionDetailsById'
  | 'reviewSubmission'
>;

/**
 * MCP endpoint validation repository surface used by developer validation jobs.
 */
export type ApiMcpEndpointValidationRepository = Pick<
  KyselyMcpEndpointValidationRepository,
  | 'createQueuedRun'
  | 'listForDeveloperSubmission'
  | 'listForAdminSubmission'
  | 'claimQueuedRun'
  | 'writeCheckResult'
  | 'completeRun'
  | 'findBackendTargetByRunId'
  | 'findLatestByEndpointSubmissionId'
>;

/**
 * MCP tool preview repository surface used by developer/admin preview APIs.
 */
export type ApiMcpToolPreviewRepository = Pick<
  KyselyMcpToolPreviewRepository,
  | 'createRun'
  | 'completeRunWithItems'
  | 'listForDeveloperSubmission'
  | 'listForAdminSubmission'
  | 'upsertSuggestionForDeveloper'
  | 'markImported'
  | 'findBackendTargetByEndpointSubmissionId'
  | 'findImportTargetForAdminRun'
>;

/**
 * Submission review repository surface used by unified admin/developer review workflow APIs.
 */
export type ApiSubmissionReviewRepository = Pick<
  KyselySubmissionReviewRepository,
  | 'listQueueSummaries'
  | 'getAdminDetail'
  | 'createEvent'
  | 'upsertChecklist'
  | 'listDeveloperFeedbackForUser'
  | 'getDeveloperDetail'
>;

/**
 * Marketplace listing repository surface used by developer and admin marketplace APIs.
 */
export type ApiMarketplaceListingRepository = Pick<
  KyselyMarketplaceListingRepository,
  | 'createDraft'
  | 'listForDeveloper'
  | 'findForDeveloper'
  | 'updateDeveloperDraft'
  | 'submitDeveloperDraft'
  | 'listForAdmin'
  | 'findForAdmin'
  | 'reviewListing'
  | 'publishListing'
  | 'unpublishListing'
  | 'getPublishEligibility'
  | 'listForUserMarketplace'
  | 'findForUserMarketplace'
  | 'listBadgesForAdmin'
  | 'listBadgesForDeveloper'
  | 'listActiveBadgesForListings'
  | 'getBadgeGrantEligibility'
  | 'grantBadge'
  | 'revokeBadge'
>;

/**
 * Provider analytics repository surface used by developer analytics APIs.
 */
export type ApiProviderAnalyticsRepository = Pick<
  KyselyProviderAnalyticsRepository,
  'getProviderAnalyticsSummary'
>;

/**
 * Commercial readiness repository surface used by admin commercial APIs.
 */
export type ApiCommercialReadinessRepository = Pick<
  KyselyCommercialReadinessRepository,
  | 'listProfiles'
  | 'getProfile'
  | 'upsertProfile'
  | 'createUsageReport'
  | 'getUsageReport'
  | 'listUsageReports'
>;

/**
 * Organization marketplace policy repository surface used by policy admin APIs.
 */
export type ApiOrganizationPolicyRepository = Pick<
  KyselyOrganizationPolicyRepository,
  | 'listPolicyTemplates'
  | 'getPolicyForOrganization'
  | 'upsertPolicy'
  | 'applyTemplate'
  | 'findActiveMembershipForUser'
  | 'findPolicyForUser'
  | 'findPolicyForOrganization'
  | 'ensureLocalDefaultOrganization'
>;

/**
 * Audit event reader surface used by admin audit and operations views.
 */
export interface ApiAuditEventReader {
  /**
   * Lists masked audit events for security admin views.
   */
  listAuditEvents(input: unknown): Promise<MaskedAuditEventList>;

  /**
   * Reads a safe operations health summary for one environment.
   */
  getOperationsSummary(environment: string): Promise<OperationsSummary>;

  /**
   * Lists raw audit events for a specific user for GDPR Article 15 SAR responses.
   */
  listUserAuditEventsForSar(input: {
    readonly actorUserId: string;
    readonly createdAfter: Date;
    readonly limit: number;
  }): Promise<{
    readonly events: ReadonlyArray<{
      readonly event_type: string;
      readonly target_type: string;
      readonly decision: string;
      readonly reason: string;
      readonly environment: string;
      readonly created_at: Date;
    }>;
    readonly total: number;
  }>;
}

/**
 * Shared API dependency bundle used by route handlers.
 */
export interface ApiServiceBundle {
  /** Pine Connect auth service used by route handlers. */
  readonly authService: ApiAuthService;
  /** Registry repository used by management and gateway routes. */
  readonly registryRepository: RegistryRepository;
  /** Deep-link service used to create and consume connector management links. */
  readonly deepLinkService: Pick<DeepLinkService, 'create' | 'consume'>;
  /** Short-lived Keycloak auth state store used by browser OIDC callbacks. */
  readonly keycloakAuthStateStore: ApiKeycloakAuthStateStore;
  /** Durable audit event writer used by API routes and services. */
  readonly auditWriter: AuditEventWriter;
  /** Masked audit event reader used by admin audit and operations routes. */
  readonly auditEventReader?: ApiAuditEventReader;
  /** MCP OAuth service used for client registration, PKCE exchange, and token checks. */
  readonly mcpOAuthService: ApiMcpOAuthService;
  /** Connection service used for user connector connection lifecycle APIs. */
  readonly connectionService: ApiConnectionService;
  /** Permission service used for user connector tool permission APIs. */
  readonly permissionService: ApiPermissionService;
  /** Vault token service used for local-only token persistence. */
  readonly vaultTokenService: ApiVaultTokenService;
  /** Provider OAuth service used for external provider connection start and callback. */
  readonly providerOAuthService: ApiProviderOAuthService;
  /** Provider token revoke service used for best-effort upstream disconnect cleanup. */
  readonly providerTokenRevokeService: ApiProviderTokenRevokeService;
  /** Runtime router service used for external MCP tools. */
  readonly runtimeRouterService: ApiRuntimeRouterService;
  /** High-risk confirmation service used by runtime router and confirmation APIs. */
  readonly highRiskConfirmationService: ApiHighRiskConfirmationService;
  /** Runtime safety repository used by admin emergency-control APIs. */
  readonly runtimeSafetyRepository: AdminRuntimeSafetyRepository;
  /** User repository used by GDPR SAR routes for profile lookup. */
  readonly userRepository: Pick<KyselyAuthRepository, 'findById' | 'findUserConsents'>;
  /** Connection repository used by GDPR SAR routes for connection enumeration. */
  readonly connectionRepository: Pick<KyselyConnectionRepository, 'findByUserId'>;
  /** Permission repository used by GDPR SAR routes for permission enumeration. */
  readonly permissionRepository: Pick<KyselyPermissionRepository, 'findByUserId'>;
  /** Provider MCP client used by admin discovery APIs. */
  readonly providerMcpClient: ApiProviderMcpClient;
  /** Developer membership repository used by developer onboarding APIs. */
  readonly developerMembershipRepository: ApiDeveloperMembershipRepository;
  /** Provider submission repository used by developer drafts and admin review APIs. */
  readonly providerSubmissionRepository: ApiProviderSubmissionRepository;
  /** MCP server submission repository used by developer drafts and admin review APIs. */
  readonly mcpServerSubmissionRepository: ApiMcpServerSubmissionRepository;
  /** MCP endpoint validation repository used by developer validation jobs. */
  readonly mcpEndpointValidationRepository: ApiMcpEndpointValidationRepository;
  /** MCP tool preview repository used by developer tools/list preview APIs. */
  readonly mcpToolPreviewRepository: ApiMcpToolPreviewRepository;
  /** Submission review repository used by unified review workflow APIs. */
  readonly submissionReviewRepository: ApiSubmissionReviewRepository;
  /** Marketplace listing repository used by developer drafts and admin review APIs. */
  readonly marketplaceListingRepository: ApiMarketplaceListingRepository;
  /** Provider analytics repository used by developer aggregate analytics APIs. */
  readonly providerAnalyticsRepository: ApiProviderAnalyticsRepository;
  /** Commercial readiness repository used by admin commercial APIs. */
  readonly commercialReadinessRepository: ApiCommercialReadinessRepository;
  /** Organization marketplace policy repository used by admin policy APIs. */
  readonly organizationPolicyRepository: ApiOrganizationPolicyRepository;
  /** MCP endpoint validation queue used to run safe asynchronous validation jobs. */
  readonly mcpEndpointValidationQueue: McpEndpointValidationQueue;
  /** Releases resources created by the factory, such as database and Redis clients. */
  readonly close?: () => Promise<void>;
}

/**
 * Compatibility bundle accepted from older tests that do not exercise Slice 8 routes.
 */
export type ApiLegacyServiceBundle = Omit<
  ApiServiceBundle,
  | 'keycloakAuthStateStore'
  | 'connectionService'
  | 'permissionService'
  | 'vaultTokenService'
  | 'runtimeRouterService'
  | 'highRiskConfirmationService'
  | 'runtimeSafetyRepository'
  | 'providerOAuthService'
  | 'providerTokenRevokeService'
  | 'providerMcpClient'
  | 'userRepository'
  | 'connectionRepository'
  | 'permissionRepository'
  | 'developerMembershipRepository'
  | 'providerSubmissionRepository'
  | 'mcpServerSubmissionRepository'
  | 'mcpEndpointValidationRepository'
  | 'mcpToolPreviewRepository'
  | 'submissionReviewRepository'
  | 'marketplaceListingRepository'
  | 'providerAnalyticsRepository'
  | 'commercialReadinessRepository'
  | 'organizationPolicyRepository'
  | 'mcpEndpointValidationQueue'
> &
  Partial<
    Pick<
      ApiServiceBundle,
      | 'keycloakAuthStateStore'
      | 'connectionService'
      | 'permissionService'
      | 'runtimeRouterService'
      | 'highRiskConfirmationService'
      | 'providerOAuthService'
      | 'providerTokenRevokeService'
      | 'providerMcpClient'
      | 'userRepository'
      | 'connectionRepository'
      | 'permissionRepository'
      | 'developerMembershipRepository'
      | 'providerSubmissionRepository'
      | 'mcpServerSubmissionRepository'
      | 'mcpEndpointValidationRepository'
      | 'mcpToolPreviewRepository'
      | 'submissionReviewRepository'
      | 'marketplaceListingRepository'
      | 'providerAnalyticsRepository'
      | 'commercialReadinessRepository'
      | 'organizationPolicyRepository'
      | 'mcpEndpointValidationQueue'
    >
  > & {
    readonly vaultTokenService?: Pick<
      ApiVaultTokenService,
      'storeToken' | 'revokeTokensForConnection'
    > &
      Partial<Pick<ApiVaultTokenService, 'readAccessToken'>>;
  };

/**
 * Factory function used by the API app to create shared API dependencies.
 */
export type ApiServiceFactory = () =>
  | Promise<ApiServiceBundle | ApiLegacyServiceBundle>
  | ApiServiceBundle
  | ApiLegacyServiceBundle;

/**
 * Creates production API services backed by one shared database pool.
 */
export function createApiServiceFactory(config: PineConfig): ApiServiceFactory {
  return async () => {
    const db = createDatabase(config.database.url);
    let redis: Redis | undefined;
    let mcpEndpointValidationQueue: McpEndpointValidationQueue | undefined;

    try {
      redis = new Redis(config.redis.url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
      });

      const auditWriter = createAuditWriter(config, db);
      const auditEventReader = new KyselyAuditEventReader(db);
      const registryRepository = new KyselyRegistryRepository(db);
      const connectionRepository = new KyselyConnectionRepository(db);
      const vaultTokenRepository = new KyselyVaultTokenRepository(db);
      const permissionRepository = new KyselyPermissionRepository(db);
      const developerMembershipRepository = new KyselyDeveloperMembershipRepository(db);
      const providerSubmissionRepository = new KyselyProviderSubmissionRepository(db);
      const mcpServerSubmissionRepository = new KyselyMcpServerSubmissionRepository(db);
      const mcpEndpointValidationRepository =
        new KyselyMcpEndpointValidationRepository(db);
      const mcpToolPreviewRepository = new KyselyMcpToolPreviewRepository(db);
      const submissionReviewRepository = new KyselySubmissionReviewRepository(db);
      const marketplaceListingRepository = new KyselyMarketplaceListingRepository(db);
      const providerAnalyticsRepository = new KyselyProviderAnalyticsRepository(db);
      const commercialReadinessRepository = new KyselyCommercialReadinessRepository(db);
      const organizationPolicyRepository = new KyselyOrganizationPolicyRepository(db);
      mcpEndpointValidationQueue = createMcpEndpointValidationQueue(config, redis);
      const runtimeSafetyRepository = createRuntimeSafetyRepository(config, db);
      const rateLimitCounterStore = createRateLimitCounterStore(config, redis);
      const highRiskConfirmationService = new HighRiskConfirmationService({
        store: createHighRiskConfirmationStore(config, redis),
        tokenHashSecret: config.session.secret,
        ttlSeconds: config.highRiskConfirmation.ttlSeconds,
        clock: () => new Date(),
      });

      await validateRateLimitCounterStoreReadiness(config, redis);
      await validateHighRiskConfirmationStoreReadiness(config, redis);
      await validateMcpEndpointValidationQueueReadiness(mcpEndpointValidationQueue);
      await validateRuntimeSafetyRepositoryReadiness(runtimeSafetyRepository);

      const userRepository = new KyselyAuthRepository(db);
      const authOptions: PineAuthServiceOptions = {
        repository: userRepository,
        auditWriter,
        sessionCodec: new JoseSessionCodec(config.session.secret),
        localDevAuthAdapter: new LocalDevAuthAdapter(),
        now: () => new Date(),
        sessionTtlSeconds: config.session.ttlSeconds,
      };
      const vaultTokenService = createVaultTokenService({
        config,
        repository: vaultTokenRepository,
        auditWriter,
      });
      const connectionService = new ConnectionService({
        repository: connectionRepository,
        auditWriter,
        now: () => new Date(),
      });
      const providerOAuthService = new ProviderOAuthService({
        config,
        registryRepository,
        configResolver: new PineConfigProviderOAuthConfigResolver(config),
        stateStore: new RedisProviderOAuthStateStore(redis),
        oauthClient: new FetchProviderOAuthClient(),
        connectionService,
        vaultTokenService,
        auditWriter,
        now: () => new Date(),
      });
      const providerTokenRevokeService = new ProviderTokenRevokeService({
        config,
        configResolver: new PineConfigProviderOAuthConfigResolver(config),
        oauthClient: new FetchProviderOAuthClient(),
        vaultTokenService,
        auditWriter,
      });
      const redisClient = redis;

      return {
        authService: new PineAuthService(authOptions),
        mcpOAuthService: new McpOAuthService({
          repository: new KyselyMcpOAuthRepository(db),
          accessTokenCodec: new JoseMcpAccessTokenCodec(config.session.secret),
          issuer: config.urls.apiPublicUrl,
          audience: config.urls.mcpPublicUrl,
          authCodeTtlSeconds: config.mcpOAuth.authCodeTtlSeconds,
          accessTokenTtlSeconds: config.mcpOAuth.accessTokenTtlSeconds,
          now: () => new Date(),
        }),
        registryRepository,
        auditEventReader,
        deepLinkService: new DeepLinkService({
          store: new RedisDeepLinkStore(redis),
          targetResolver: new RegistryConnectorTargetResolver(registryRepository),
          now: () => new Date(),
          ttlSeconds: config.deepLinks.ttlSeconds,
        }),
        keycloakAuthStateStore: new RedisKeycloakAuthStateStore(redis),
        connectionService,
        permissionService: new PermissionService({
          permissionRepository,
          connectionRepository,
          auditWriter,
          now: () => new Date(),
        }),
        vaultTokenService,
        providerOAuthService,
        providerTokenRevokeService,
        providerMcpClient: new HttpJsonRpcProviderMcpClient(
          buildProviderMcpClientOptions(config),
        ),
        userRepository,
        connectionRepository,
        permissionRepository,
        developerMembershipRepository,
        providerSubmissionRepository,
        mcpServerSubmissionRepository,
        mcpEndpointValidationRepository,
        mcpToolPreviewRepository,
        submissionReviewRepository,
        marketplaceListingRepository,
        providerAnalyticsRepository,
        commercialReadinessRepository,
        organizationPolicyRepository,
        mcpEndpointValidationQueue,
        runtimeRouterService: createRuntimeRouterService({
          config,
          registryRepository,
          connectionRepository,
          connectionService,
          permissionRepository,
          organizationPolicyRepository,
          vaultTokenService,
          runtimeSafetyRepository,
          rateLimitCounterStore,
          confirmationService: highRiskConfirmationService,
          auditWriter,
        }),
        highRiskConfirmationService,
        runtimeSafetyRepository,
        auditWriter,
        close: async () => {
          await mcpEndpointValidationQueue?.close?.();
          redisClient.disconnect();
          await db.destroy();
        },
      };
    } catch (error) {
      try {
        await mcpEndpointValidationQueue?.close?.();
        redis?.disconnect();
        await db.destroy();
      } catch {
        // Preserve the original startup failure without exposing infrastructure details.
      }

      throw error;
    }
  };
}

function buildProviderMcpClientOptions(config: PineConfig): ConstructorParameters<
  typeof HttpJsonRpcProviderMcpClient
>[0] {
  const allowPrivateNetworkUrls = config.environment === 'local';

  return {
    timeoutMs: config.provider.callTimeoutMs,
    maxRetries: config.provider.callMaxRetries,
    allowPrivateNetworkUrls,
    hostnameResolver: allowPrivateNetworkUrls ? null : defaultProviderMcpHostnameResolver,
  };
}

function createMcpEndpointValidationQueue(
  config: PineConfig,
  redis: Redis,
): McpEndpointValidationQueue {
  const adapter = config.endpointValidation.queueAdapter;

  if (adapter === 'memory') {
    if (config.environment !== 'local' && config.environment !== 'dev') {
      throw new Error(
        `The in-memory MCP endpoint validation queue is not allowed when PINE_ENV=${config.environment}.`,
      );
    }

    return new InMemoryMcpEndpointValidationQueue();
  }

  if (adapter === 'bullmq') {
    return new BullMqMcpEndpointValidationQueue({
      queueName: config.endpointValidation.queueName,
      redis,
      maxRetries: config.endpointValidation.maxRetries,
    });
  }

  throw new Error('A MCP endpoint validation queue adapter config is required.');
}

async function validateMcpEndpointValidationQueueReadiness(
  queue: McpEndpointValidationQueue,
): Promise<void> {
  await queue.checkReadiness?.();
}

function createVaultTokenService(input: {
  readonly config: PineConfig;
  readonly repository: KyselyVaultTokenRepository;
  readonly auditWriter: AuditEventWriter;
}): ApiProviderRefreshVaultTokenService {
  if (input.config.vault.encryptionMode === 'local') {
    return new VaultTokenService({
      repository: input.repository,
      cipher: new LocalTokenCipher({
        secret: input.config.vault.localSecret ?? '',
        keyVersion: input.config.vault.keyVersion,
      }),
      auditWriter: input.auditWriter,
      now: () => new Date(),
    });
  }

  const kmsConfig = input.config.vault.kms;

  if (kmsConfig?.provider === 'local-fake') {
    return new VaultTokenService({
      repository: input.repository,
      cipher: new FakeKmsTokenCipher({
        keyId: kmsConfig.keyId,
        keyVersion: input.config.vault.keyVersion,
      }),
      auditWriter: input.auditWriter,
      now: () => new Date(),
    });
  }

  return createUnsupportedKmsVaultTokenService(kmsConfig?.provider ?? 'unknown');
}

function createUnsupportedKmsVaultTokenService(provider: string): ApiProviderRefreshVaultTokenService {
  const unavailable = () => {
    throw new Error(
      `Vault token encryption KMS provider "${provider}" is not configured for this runtime.`,
    );
  };

  return {
    storeToken: unavailable,
    readAccessToken: unavailable,
    readRefreshToken: unavailable,
    storeRefreshedProviderTokens: unavailable,
    revokeTokensForConnection: unavailable,
  };
}

function createRuntimeRouterService(input: {
  readonly config: PineConfig;
  readonly registryRepository: RegistryRepository;
  readonly connectionRepository: KyselyConnectionRepository;
  readonly connectionService: Pick<
    ConnectionService,
    'markReconnectRequired' | 'updateConnectionAfterRefresh'
  >;
  readonly permissionRepository: KyselyPermissionRepository;
  readonly organizationPolicyRepository: ApiOrganizationPolicyRepository;
  readonly vaultTokenService: ApiProviderRefreshVaultTokenService;
  readonly runtimeSafetyRepository: RuntimeSafetyPolicyRepository;
  readonly rateLimitCounterStore: RateLimitCounterStore;
  readonly confirmationService: ApiHighRiskConfirmationService;
  readonly auditWriter: AuditEventWriter;
}): ApiRuntimeRouterService {
  const now = () => new Date();
  const runtimeSafetyEvaluator = new RuntimeSafetyPolicyService({
    repository: input.runtimeSafetyRepository,
    rateLimitCounterStore: input.rateLimitCounterStore,
    environment: input.config.environment,
  });
  const runtimePolicyService = new RuntimePolicyService({
    config: {
      environment: input.config.environment,
      allowNoAuthMcp: input.config.provider.allowNoAuthMcp,
    },
    registryRepository: input.registryRepository,
    connectionRepository: input.connectionRepository,
    permissionRepository: input.permissionRepository,
    runtimeSafetyEvaluator,
    organizationPolicyResolver: {
      resolveForUser: async ({ userId, environment }) => {
        const resolved = await input.organizationPolicyRepository.findPolicyForUser({
          userId,
          environment,
        });

        if (resolved === null) {
          return null;
        }

        return {
          organization: {
            id: resolved.organization.id,
            slug: resolved.organization.slug,
          },
          policy: resolved.policy,
        };
      },
    },
    now,
  });
  const providerTokenResolver = new ProviderTokenRefreshService({
    config: input.config,
    configResolver: new PineConfigProviderOAuthConfigResolver(input.config),
    oauthClient: new FetchProviderOAuthClient(),
    vaultTokenService: input.vaultTokenService,
    connectionService: input.connectionService,
    auditWriter: input.auditWriter,
    now,
  });
  const router = new RuntimeRouterService({
    environment: input.config.environment,
    runtimePolicyService,
    providerTokenResolver,
    providerClient: new HttpJsonRpcProviderMcpClient(
      buildProviderMcpClientOptions(input.config),
    ),
    auditWriter: input.auditWriter,
    now,
    confirmationService: input.confirmationService,
    highRiskConfirmation: {
      enabled: input.config.highRiskConfirmation.enabled,
      requiredRiskLevels: input.config.highRiskConfirmation.requiredRiskLevels,
      baseUrl: input.config.highRiskConfirmation.baseUrl,
    },
  });

  return {
    listExternalTools: async (context) => {
      const catalog = await input.registryRepository.listMcpServerCatalog({
        environment: context.environment,
        limit: runtimeExternalToolCatalogLimit,
      });
      const definitions: GatewayToolDefinition[] = [];
      let remainingAllowedToolBudget = runtimeExternalToolDecisionLimit;
      let remainingScanBudget = runtimeExternalToolScanLimit;
      const organizationPolicyResolution =
        await runtimePolicyService.resolveOrganizationPolicyForUser({
          userId: context.user.id,
        });

      catalogLoop:
      for (const connector of catalog) {
        if (remainingAllowedToolBudget <= 0 || remainingScanBudget <= 0) {
          break;
        }

        const record = await input.registryRepository.getMcpServerWithTools(
          connector.providerSlug,
          connector.mcpServerSlug,
          {
            activeVisibleToolsOnly: true,
            toolLimit: remainingScanBudget,
          },
        );

        if (record === null) {
          continue;
        }

        const activeEndpoint = record.endpoints.find(
          (endpoint) =>
            endpoint.environment === context.environment && endpoint.status === 'active',
        );

        if (activeEndpoint === undefined) {
          continue;
        }

        for (const tool of record.tools) {
          if (remainingAllowedToolBudget <= 0 || remainingScanBudget <= 0) {
            break catalogLoop;
          }

          if (tool.status !== 'active' || tool.defaultVisibility !== 'visible') {
            continue;
          }

          remainingScanBudget -= 1;
          const decision = await runtimePolicyService.decideListVisibleTool({
            requestId: context.requestId,
            user: context.user,
            organizationPolicyResolution,
            target: {
              provider: record.provider,
              server: record.server,
              categorySlug: record.categorySlug,
              activeEndpoint,
              tool,
            },
          });

          if (!decision.allowed) {
            continue;
          }

          remainingAllowedToolBudget -= 1;
          definitions.push({
            name: tool.wireName,
            title: tool.displayName,
            description: tool.description ?? `Call ${tool.displayName}.`,
            inputSchema: tool.inputSchema,
          });
        }
      }

      return definitions;
    },
    callExternalTool: (input) =>
      router.callExternalTool({
        requestId: input.context.requestId,
        user: input.context.user,
        toolName: input.name,
        arguments: input.arguments,
      }),
  };
}

function createDisabledAuditWriter(): AuditEventWriter {
  return {
    write: () => Promise.resolve(),
  };
}

function createAuditWriter(
  config: PineConfig,
  db: ConstructorParameters<typeof KyselyAuditEventWriter>[0],
): AuditEventWriter {
  if (!config.audit.enabled) {
    return createDisabledAuditWriter();
  }

  return new CompositeAuditEventWriter({
    primaryWriter: new KyselyAuditEventWriter(db),
    immutableSink: createImmutableAuditSink(config),
    alertSink: createAlertSink(config),
    alertEvaluator: new SecurityAlertEvaluator(),
    failClosed: config.audit.immutable.failClosed,
  });
}

function createImmutableAuditSink(config: PineConfig): ImmutableAuditSink {
  const sinkId = `pine-connect-api-${config.environment}`;

  if (config.audit.immutable.sink === 'memory') {
    return new LocalImmutableAuditSink({ sinkId });
  }

  if (config.audit.immutable.sink === 'file') {
    if (config.audit.immutable.filePath === null) {
      throw new Error('IMMUTABLE_AUDIT_FILE_PATH is required for file immutable audit sink.');
    }

    return new FileImmutableAuditSink({
      sinkId,
      filePath: config.audit.immutable.filePath,
    });
  }

  throw new Error('Immutable audit sink cannot be disabled when audit is enabled.');
}

function createAlertSink(config: PineConfig): AlertSink {
  if (config.alerting.sink === 'memory') {
    return new LocalAlertSink();
  }

  if (config.alerting.sink === 'file') {
    if (config.alerting.filePath === null) {
      throw new Error('ALERT_FILE_PATH is required for file alert sink.');
    }

    return new FileAlertSink({ filePath: config.alerting.filePath });
  }

  throw new Error('Alert sink cannot be disabled when audit is enabled.');
}

function createRuntimeSafetyRepository(
  config: PineConfig,
  db: ConstructorParameters<typeof KyselyRuntimeSafetyRepository>[0],
): RuntimeSafetyPolicyRepository {
  if (config.runtimeSafety.policySource !== 'database') {
    throw new Error(
      'A database-backed runtime safety policy repository is required for API service startup.',
    );
  }

  return new KyselyRuntimeSafetyRepository(db, config.environment);
}

function createRateLimitCounterStore(config: PineConfig, redis: Redis): RateLimitCounterStore {
  const adapter = config.runtimeSafety.counterAdapter;

  if (adapter === 'memory') {
    if (config.environment !== 'local' && config.environment !== 'dev') {
      throw new Error(
        `The in-memory rate-limit counter adapter is not allowed when PINE_ENV=${config.environment}.`,
      );
    }

    return new InMemoryRateLimitCounterStore({
      clock: () => new Date(),
    });
  }

  if (adapter === 'redis') {
    return new RedisRateLimitCounterStore({ redis });
  }

  throw new Error('A runtime safety rate-limit counter adapter config is required.');
}

function createHighRiskConfirmationStore(
  config: PineConfig,
  redis: Redis,
): HighRiskConfirmationStore {
  if (config.highRiskConfirmation.store === 'memory') {
    if (
      config.highRiskConfirmation.enabled &&
      (config.environment === 'prod' || config.nodeEnvironment === 'production')
    ) {
      throw new Error(
        'HIGH_RISK_CONFIRMATION_STORE=memory is not allowed when high-risk confirmation is enabled in production.',
      );
    }

    return new MemoryHighRiskConfirmationStore();
  }

  if (config.highRiskConfirmation.store === 'redis') {
    return new RedisHighRiskConfirmationStore({
      redis: redis as unknown as RedisHighRiskConfirmationClient,
      retentionSeconds: config.highRiskConfirmation.ttlSeconds * 2,
    });
  }

  throw new Error('A high-risk confirmation store config is required.');
}

async function validateRateLimitCounterStoreReadiness(
  config: PineConfig,
  redis: Redis,
): Promise<void> {
  if (config.runtimeSafety.counterAdapter !== 'redis') {
    return;
  }

  await redis.ping();
}

async function validateHighRiskConfirmationStoreReadiness(
  config: PineConfig,
  redis: Redis,
): Promise<void> {
  if (config.highRiskConfirmation.store !== 'redis') {
    return;
  }

  await redis.ping();
}

async function validateRuntimeSafetyRepositoryReadiness(
  repository: RuntimeSafetyPolicyRepository,
): Promise<void> {
  const input = {
    requestId: 'startup_runtime_safety_readiness',
    target: {
      userId: '00000000-0000-4000-8000-000000000000',
      providerSlug: 'startup-readiness-provider',
      mcpServerSlug: 'startup-readiness-mcp',
      endpointId: 'startup-readiness-endpoint',
      toolWireName: 'startup_readiness__tool',
      riskClass: 'low',
    },
  } as const;

  await repository.listActiveKillSwitches(input);
  await repository.listRateLimitRules(input);
}
