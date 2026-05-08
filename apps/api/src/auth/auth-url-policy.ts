import type { PineConfig } from '@pine-connect/config';
import {
  isSafeAuthRedirectUri,
  isSafeAuthScopeValue,
  isSensitiveAuthQueryKey,
  resolveSafeAuthReturnTo as resolveSafeAuthReturnToForUrls,
} from '@pine-connect/auth/auth-url-policy';

export { isSafeAuthRedirectUri, isSafeAuthScopeValue, isSensitiveAuthQueryKey };

/**
 * Resolves an auth return target using API runtime URL configuration.
 */
export function resolveSafeAuthReturnTo(
  config: PineConfig,
  value: string | undefined,
): string | null {
  return resolveSafeAuthReturnToForUrls(
    {
      appBaseUrl: config.urls.appBaseUrl,
      apiPublicUrl: config.urls.apiPublicUrl,
    },
    value,
  );
}
