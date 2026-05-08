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

/**
 * Returns the app base URL used by server-rendered auth pages to validate safe return targets.
 *
 * The auth page is rendered on the server, so it can read `APP_BASE_URL`.
 * `NEXT_PUBLIC_APP_BASE_URL` is accepted for deployment setups that prefer
 * exposing the same value explicitly to web runtime configuration.
 *
 * @throws Error when neither `APP_BASE_URL` nor `NEXT_PUBLIC_APP_BASE_URL` is configured.
 */
export function getPublicAppBaseUrl(): string {
  const appBaseUrl = process.env.NEXT_PUBLIC_APP_BASE_URL ?? process.env.APP_BASE_URL;

  if (!appBaseUrl) {
    throw new Error('APP_BASE_URL or NEXT_PUBLIC_APP_BASE_URL is required');
  }

  return appBaseUrl.replace(/\/$/u, '');
}

export type PublicAuthMode = 'dev' | 'keycloak';

/**
 * Returns the browser-safe auth mode used to choose local demo versus Keycloak actions.
 */
export function getPublicAuthMode(): PublicAuthMode {
  const rawMode = process.env.NEXT_PUBLIC_AUTH_MODE ?? 'keycloak';
  return rawMode === 'dev' ? 'dev' : 'keycloak';
}
