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
import { DeepLinkService } from '@pine-connect/deep-links';
import {
  createDatabase,
  KyselyAuditEventWriter,
  KyselyAuthRepository,
  KyselyMcpOAuthRepository,
  KyselyRegistryRepository,
} from '@pine-connect/db';
import type { RegistryRepository } from '@pine-connect/registry';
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
  /** Releases resources created by the factory, such as database and Redis clients. */
  readonly close?: () => Promise<void>;
}

/**
 * Factory function used by the API app to create shared API dependencies.
 */
export type ApiServiceFactory = () => Promise<ApiServiceBundle> | ApiServiceBundle;

/**
 * Creates production API services backed by one shared database pool.
 */
export function createApiServiceFactory(config: PineConfig): ApiServiceFactory {
  return () => {
    const db = createDatabase(config.database.url);
    const auditWriter = new KyselyAuditEventWriter(db);
    const registryRepository = new KyselyRegistryRepository(db);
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
      auditWriter,
      close: async () => {
        redis.disconnect();
        await db.destroy();
      },
    };
  };
}
