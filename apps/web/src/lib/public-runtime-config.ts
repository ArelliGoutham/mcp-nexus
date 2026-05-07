/**
 * Returns the browser-safe API base URL configured for public web routes.
 *
 * The value is read from `NEXT_PUBLIC_API_BASE_URL` and normalized by removing
 * one trailing slash so route builders can append stable path segments.
 *
 * @throws Error when `NEXT_PUBLIC_API_BASE_URL` is not configured.
 */
export function getPublicApiBaseUrl(): string {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is required');
  }

  return apiBaseUrl.replace(/\/$/u, '');
}

export type PublicAuthMode = 'dev' | 'keycloak';

/**
 * Returns the browser-safe auth mode used to choose local demo versus Keycloak actions.
 */
export function getPublicAuthMode(): PublicAuthMode {
  const rawMode = process.env.NEXT_PUBLIC_AUTH_MODE ?? 'keycloak';
  return rawMode === 'dev' ? 'dev' : 'keycloak';
}
