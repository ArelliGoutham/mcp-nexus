import {
  JoseMcpAccessTokenCodec,
  JoseSessionCodec,
  LocalDevAuthAdapter,
  McpOAuthService,
  PineAuthService,
  type PineAuthServiceOptions,
} from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import { ConnectionService } from '@pine-connect/connections';
import { DeepLinkService } from '@pine-connect/deep-links';
import {
  createDatabase,
  KyselyAuditEventWriter,
  KyselyAuthRepository,
  KyselyConnectionRepository,
  KyselyMcpOAuthRepository,
  KyselyPermissionRepository,
  KyselyRegistryRepository,
  KyselyVaultTokenRepository,
} from '@pine-connect/db';
import { PermissionService } from '@pine-connect/permissions';
import type { RegistryRepository } from '@pine-connect/registry';
import { LocalTokenCipher, VaultTokenService } from '@pine-connect/vault';
import { Redis } from 'ioredis';
import { RedisDeepLinkStore } from '../deep-links/redis-deep-link-store.js';
import { RegistryConnectorTargetResolver } from '../deep-links/registry-connector-target-resolver.js';

/**
 * Auth service surface used by API route handlers.
 */
export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'resolveSession' | 'logout'
>;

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
  'getConnectionStatus' | 'completeLocalConnection' | 'disconnect'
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
  'storeToken' | 'revokeTokensForConnection'
>;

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
  /** Durable audit event writer used by API routes and services. */
  readonly auditWriter: AuditEventWriter;
  /** MCP OAuth service used for client registration, PKCE exchange, and token checks. */
  readonly mcpOAuthService: ApiMcpOAuthService;
  /** Connection service used for user connector connection lifecycle APIs. */
  readonly connectionService: ApiConnectionService;
  /** Permission service used for user connector tool permission APIs. */
  readonly permissionService: ApiPermissionService;
  /** Vault token service used for local-only token persistence. */
  readonly vaultTokenService: ApiVaultTokenService;
  /** Releases resources created by the factory, such as database and Redis clients. */
  readonly close?: () => Promise<void>;
}

/**
 * Compatibility bundle accepted from older tests that do not exercise Slice 8 routes.
 */
export type ApiLegacyServiceBundle = Omit<
  ApiServiceBundle,
  'connectionService' | 'permissionService' | 'vaultTokenService'
> &
  Partial<Pick<ApiServiceBundle, 'connectionService' | 'permissionService' | 'vaultTokenService'>>;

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
  return () => {
    const db = createDatabase(config.database.url);
    const auditWriter = new KyselyAuditEventWriter(db);
    const registryRepository = new KyselyRegistryRepository(db);
    const connectionRepository = new KyselyConnectionRepository(db);
    const vaultTokenRepository = new KyselyVaultTokenRepository(db);
    const permissionRepository = new KyselyPermissionRepository(db);
    const redis = new Redis(config.redis.url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
    const authOptions: PineAuthServiceOptions = {
      repository: new KyselyAuthRepository(db),
      auditWriter,
      sessionCodec: new JoseSessionCodec(config.session.secret),
      localDevAuthAdapter: new LocalDevAuthAdapter(),
      now: () => new Date(),
      sessionTtlSeconds: config.session.ttlSeconds,
    };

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
      deepLinkService: new DeepLinkService({
        store: new RedisDeepLinkStore(redis),
        targetResolver: new RegistryConnectorTargetResolver(registryRepository),
        now: () => new Date(),
        ttlSeconds: config.deepLinks.ttlSeconds,
      }),
      connectionService: new ConnectionService({
        repository: connectionRepository,
        auditWriter,
        now: () => new Date(),
      }),
      permissionService: new PermissionService({
        permissionRepository,
        connectionRepository,
        auditWriter,
        now: () => new Date(),
      }),
      vaultTokenService: createVaultTokenService({
        config,
        repository: vaultTokenRepository,
        auditWriter,
      }),
      auditWriter,
      close: async () => {
        redis.disconnect();
        await db.destroy();
      },
    };
  };
}

function createVaultTokenService(input: {
  readonly config: PineConfig;
  readonly repository: KyselyVaultTokenRepository;
  readonly auditWriter: AuditEventWriter;
}): ApiVaultTokenService {
  if (input.config.vault.encryptionMode !== 'local') {
    return {
      storeToken: () => {
        throw new Error('Vault token storage is unavailable until the KMS adapter is configured.');
      },
      revokeTokensForConnection: () => {
        throw new Error(
          'Vault token revocation is unavailable until the KMS adapter is configured.',
        );
      },
    };
  }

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
