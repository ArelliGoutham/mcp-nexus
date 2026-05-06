import {
  JoseSessionCodec,
  LocalDevAuthAdapter,
  PineAuthService,
  type PineAuthServiceOptions,
} from '@pine-connect/auth';
import type { PineConfig } from '@pine-connect/config';
import { createDatabase, KyselyAuditEventWriter, KyselyAuthRepository } from '@pine-connect/db';

/**
 * Auth service surface used by API route handlers.
 */
export type ApiAuthService = Pick<
  PineAuthService,
  'continueAsLocalUser' | 'resolveSession' | 'logout'
>;

/**
 * Auth dependency bundle returned by the API auth service factory.
 */
export interface ApiAuthServiceFactoryResult {
  /** Pine Connect auth service used by route handlers. */
  readonly authService: ApiAuthService;
  /** Releases resources created by the factory, such as database pools. */
  readonly close?: () => Promise<void>;
}

/**
 * Factory function used by the API app to create auth dependencies.
 */
export type ApiAuthServiceFactory = () => Promise<ApiAuthServiceFactoryResult>;

/**
 * Creates the production PineAuthService factory backed by PostgreSQL and audit persistence.
 */
export function createAuthServiceFactory(config: PineConfig): ApiAuthServiceFactory {
  return () => {
    const db = createDatabase(config.database.url);
    const options: PineAuthServiceOptions = {
      repository: new KyselyAuthRepository(db),
      auditWriter: new KyselyAuditEventWriter(db),
      sessionCodec: new JoseSessionCodec(config.session.secret),
      localDevAuthAdapter: new LocalDevAuthAdapter(),
      now: () => new Date(),
      sessionTtlSeconds: config.session.ttlSeconds,
    };

    return Promise.resolve({
      authService: new PineAuthService(options),
      close: async () => {
        await db.destroy();
      },
    });
  };
}
