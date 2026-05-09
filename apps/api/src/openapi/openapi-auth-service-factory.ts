import type { ApiAuthServiceFactory } from '../auth/auth-service-factory.js';

const unsupported = (): Promise<never> =>
  Promise.reject(new Error('OpenAPI generation auth service must not execute route handlers.'));

/**
 * Creates no-op auth dependencies for OpenAPI generation.
 *
 * @returns An auth service factory that satisfies app construction without opening infrastructure clients.
 */
export function createOpenApiAuthServiceFactory(): ApiAuthServiceFactory {
  return () => ({
    authService: {
      continueAsLocalUser: unsupported,
      continueWithIdentity: unsupported,
      resolveSession: unsupported,
      logout: unsupported,
    },
  });
}
