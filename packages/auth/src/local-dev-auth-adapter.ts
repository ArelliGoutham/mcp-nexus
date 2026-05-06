import type { AuthenticatedIdentity } from './auth-schemas.js';
import type { PineIdentityProvider } from './auth-ports.js';

/**
 * Deterministic local identity provider for development and local AI-client testing.
 */
export class LocalDevAuthAdapter implements PineIdentityProvider {
  readonly provider = 'dev' as const;

  /**
   * Returns the stable local test identity used by dev-auth flows.
   */
  authenticateLocalUser(): Promise<AuthenticatedIdentity> {
    return Promise.resolve({
      authProvider: 'dev',
      authSubject: 'local-test-user',
      email: 'local-user@pineconnect.local',
      displayName: 'Local Test User',
      roles: ['end_user'],
      status: 'active',
    });
  }
}
