import {
  JoseSessionCodec,
  LocalDevAuthAdapter,
  PineAuthService,
  type PineAuthServiceOptions,
} from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import {
  createDatabase,
  KyselyAuditEventWriter,
  KyselyAuthRepository,
  KyselyRegistryRepository,
} from '@pine-connect/db';
import type { RegistryRepository } from '@pine-connect/registry';

/**
 * Auth service surface used by API route handlers.
 */
export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'resolveSession' | 'logout'
>;

/**
 * Shared API dependency bundle used by route handlers.
 */
export interface ApiServiceBundle {
  /** Pine Connect auth service used by route handlers. */
  readonly authService: ApiAuthService;
  /** Registry repository used by management and gateway routes. */
  readonly registryRepository: RegistryRepository;
  /** Releases resources created by the factory, such as database pools. */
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
    const authOptions: PineAuthServiceOptions = {
      repository: new KyselyAuthRepository(db),
      auditWriter: new KyselyAuditEventWriter(db),
      sessionCodec: new JoseSessionCodec(config.session.secret),
      localDevAuthAdapter: new LocalDevAuthAdapter(),
      now: () => new Date(),
      sessionTtlSeconds: config.session.ttlSeconds,
    };

    return {
      authService: new PineAuthService(authOptions),
      registryRepository: new KyselyRegistryRepository(db),
      close: async () => {
        await db.destroy();
      },
    };
  };
}
