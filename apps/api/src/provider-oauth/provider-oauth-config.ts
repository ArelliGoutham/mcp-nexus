import type { PineConfig, ProviderOAuthRuntimeConfig } from '@pine-connect/config';

/**
 * Resolves provider OAuth runtime configuration by registry auth config reference.
 */
export interface ProviderOAuthConfigResolver {
  /**
   * Finds OAuth client configuration for a registry auth config reference.
   *
   * @param authConfigRef - Registry auth config reference such as `provider-auth-config:swiggy`.
   * @returns Runtime OAuth config or null when the reference is not configured.
   */
  resolve(authConfigRef: string): ProviderOAuthRuntimeConfig | null;
}

/**
 * Provider OAuth config resolver backed by parsed Pine Connect runtime config.
 */
export class PineConfigProviderOAuthConfigResolver implements ProviderOAuthConfigResolver {
  constructor(private readonly config: Pick<PineConfig, 'providerOAuth'>) {}

  resolve(authConfigRef: string): ProviderOAuthRuntimeConfig | null {
    return this.config.providerOAuth.configs[authConfigRef] ?? null;
  }
}
