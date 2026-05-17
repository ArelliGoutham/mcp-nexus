import type { ApiReferenceConfiguration } from '@scalar/api-reference-react';

export const OPENAPI_ARTIFACT_URL = '/openapi/pine-connect-api.json';

export type ScalarApiReferenceEnvironment = string;

export type ScalarApiReferenceConfigOptions = {
  environment?: ScalarApiReferenceEnvironment;
  enableLocalTryIt?: boolean;
  apiServerUrl?: string;
};

export type LocalTryItOptions = {
  environment: ScalarApiReferenceEnvironment;
  enabled: boolean;
  apiServerUrl?: string;
};

export type PineConnectScalarConfig = Partial<ApiReferenceConfiguration> & {
  url: typeof OPENAPI_ARTIFACT_URL;
  hideTestRequestButton: boolean;
  hideClientButton: true;
  hiddenClients: true;
  persistAuth: false;
  telemetry: false;
  showDeveloperTools: 'never';
  agent: { disabled: true };
  withDefaultFonts: false;
  documentDownloadType: 'json';
};

/** Builds the Scalar configuration used by the docs API reference route. */
export function createScalarApiReferenceConfig(
  options: ScalarApiReferenceConfigOptions = {},
): PineConnectScalarConfig {
  const environment = options.environment ?? 'production';
  const localTryItAllowed = isLocalApiReferenceTryItAllowed({
    environment,
    enabled: options.enableLocalTryIt === true,
    apiServerUrl: options.apiServerUrl,
  });

  return {
    url: OPENAPI_ARTIFACT_URL,
    layout: 'modern',
    theme: 'none',
    hideTestRequestButton: !localTryItAllowed,
    hideClientButton: true,
    hiddenClients: true,
    persistAuth: false,
    telemetry: false,
    showDeveloperTools: 'never',
    agent: { disabled: true },
    withDefaultFonts: false,
    documentDownloadType: 'json',
    hideDarkModeToggle: true,
    hideModels: false,
    showSidebar: true,
    defaultOpenAllTags: false,
    defaultOpenFirstTag: true,
    servers: localTryItAllowed
      ? [{ url: normalizeLocalApiServerUrl(options.apiServerUrl), description: 'Local development API' }]
      : undefined,
    onBeforeRequest: localTryItAllowed ? rejectUnsafeLocalTryItRequest : undefined,
  };
}

/** Returns whether Scalar request execution can be exposed for a local docs session. */
export function isLocalApiReferenceTryItAllowed(options: LocalTryItOptions): boolean {
  return options.environment === 'development' && options.enabled && isLocalApiServerUrl(options.apiServerUrl);
}

function rejectUnsafeLocalTryItRequest(input: { request: Request }) {
  const request = input.request;
  const requestUrl = new URL(request.url);
  if (!isLocalHostname(requestUrl.hostname)) {
    throw new Error('Scalar local try-it is limited to local API servers.');
  }

  const method = request.method.toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    throw new Error('Scalar local try-it only allows read-only request methods.');
  }
}

function isLocalApiServerUrl(value?: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' && isLocalHostname(parsed.hostname);
  } catch {
    return false;
  }
}

function normalizeLocalApiServerUrl(value?: string): string {
  if (!isLocalApiServerUrl(value)) return '';
  const parsed = new URL(value!);
  return parsed.origin;
}

function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}
