import {
  getPublicApiBaseUrl,
  getPublicAppBaseUrl,
  getPublicAuthMode,
} from '../../../lib/public-runtime-config.js';

type SearchParamValue = string | string[] | undefined;

type PineConnectAuthPageProps = {
  searchParams: Promise<Record<string, SearchParamValue>>;
};

const DEFAULT_CLIENT_NAME = 'AI client';
const DEFAULT_SCOPE = 'mcp:tools';
const API_CLIENT_TYPES = new Set(['chatgpt', 'claude', 'local_test', 'unknown']);
const MAX_NESTED_AUTH_URL_DEPTH = 3;
const MAX_URL_VALUE_DECODE_PASSES = 2;
const SAFE_QUERY_KEYS = new Set([
  'clientid',
  'clientname',
  'clienttype',
  'codechallenge',
  'codechallengemethod',
  'mode',
  'redirecturi',
  'responsetype',
  'resourcetype',
  'returnto',
  'resource',
  'scope',
]);
const OAUTH_AUTHORIZE_RETURN_TO_KEYS = new Set([
  'client_id',
  'code_challenge',
  'code_challenge_method',
  'redirect_uri',
  'resource',
  'response_type',
  'scope',
  'state',
]);
const OAUTH_AUTHORIZE_URL_VALUE_KEYS = new Set(['redirect_uri', 'resource']);
const NO_ALLOWED_URL_VALUE_KEYS = new Set<string>();
const NAVIGATION_QUERY_KEYS = new Set([
  'callback',
  'continue',
  'next',
  'redirect',
  'redirecturi',
  'return',
  'returnto',
  'target',
  'uri',
  'url',
]);
const ENCODED_URL_SYNTAX_PATTERN = /%(?:25|3a|2f|5c|3f|26|23)/iu;
const MALFORMED_PERCENT_ESCAPE_PATTERN = /%(?![0-9a-f]{2})/iu;
const URL_DELIMITER_PATTERN = /:\/\/|[?#]/u;
const PATH_SEPARATOR_PATTERN = /[\\/]/u;
const URI_SCHEME_PREFIX_PATTERN = /^[a-z][a-z0-9+.-]*:/iu;
const HTTP_URL_PREFIX_PATTERN = /^https?:\/\//iu;
const SCOPE_PATH_OR_QUERY_DELIMITER_PATTERN = /[\\/?#&]/u;
const SCOPE_PERCENT_ESCAPE_PATTERN = /%/u;
const SCOPE_URL_SCHEME_PATTERN = /:\/\/|^(?:https?|javascript|data|file|ftp):/iu;
const SCOPE_SENSITIVE_TEXT_PATTERN = /token|secret|password|session|cookie|authorization|bearer/iu;

function firstValue(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function resolveClientType(clientName: string, clientType: string | undefined): string {
  if (clientType && API_CLIENT_TYPES.has(clientType)) {
    return clientType;
  }

  return inferClientType(clientName);
}

function resolveLocalDevClientType(clientName: string, clientType: string): string {
  if (API_CLIENT_TYPES.has(clientType)) {
    return clientType;
  }

  return inferClientType(clientName);
}

function inferClientType(clientName: string): string {
  const normalizedClientName = clientName.toLowerCase();

  if (normalizedClientName.includes('chatgpt') || normalizedClientName.includes('openai')) {
    return 'chatgpt';
  }

  if (normalizedClientName.includes('claude') || normalizedClientName.includes('anthropic')) {
    return 'claude';
  }

  return 'unknown';
}

function resolveSafePageReturnTo(
  value: string | undefined,
  apiBaseUrl: string,
  appBaseUrl: string,
): string {
  if (!value) {
    return '';
  }

  const candidateValue = value.trim();
  if (!candidateValue || candidateValue.startsWith('//')) {
    return '';
  }

  const appBase = new URL(appBaseUrl);
  const apiBase = new URL(apiBaseUrl);
  let candidate: URL;
  if (candidateValue.startsWith('/')) {
    const baseUrl = candidateValue.startsWith('/oauth/authorize') ? apiBase : appBase;
    candidate = new URL(candidateValue, baseUrl);
  } else {
    try {
      candidate = new URL(candidateValue);
    } catch {
      return '';
    }
  }

  if (
    (candidate.protocol !== 'http:' && candidate.protocol !== 'https:') ||
    candidate.username ||
    candidate.password ||
    candidate.hash
  ) {
    return '';
  }

  if (
    candidate.origin === appBase.origin &&
    (candidate.pathname === '/connectors' || candidate.pathname.startsWith('/connectors/'))
  ) {
    return isSafeUrlQuerySurface(
      candidate,
      { allowState: false, allowedUrlValueKeys: NO_ALLOWED_URL_VALUE_KEYS },
      0,
    )
      ? candidateValue
      : '';
  }
  if (candidate.origin !== apiBase.origin || candidate.pathname !== '/oauth/authorize') {
    return '';
  }

  for (const [key, nestedValue] of candidate.searchParams) {
    if (!OAUTH_AUTHORIZE_RETURN_TO_KEYS.has(key)) {
      return '';
    }
    if (key !== 'state' && isSensitiveQueryKey(key)) {
      return '';
    }
    if (key === 'redirect_uri' && !resolveSafePageRedirectUri(nestedValue)) {
      return '';
    }
    if (key === 'resource' && !resolveSafePageNestedUrl(nestedValue)) {
      return '';
    }
    if (key === 'scope') {
      if (!isSafePageScopeValue(nestedValue)) {
        return '';
      }
      continue;
    }
    if (hasDisallowedNestedUrlValue(key, nestedValue, OAUTH_AUTHORIZE_URL_VALUE_KEYS, 0)) {
      return '';
    }
  }

  return candidateValue;
}

function resolveSafePageScope(value: string | undefined): string {
  if (!value) {
    return DEFAULT_SCOPE;
  }

  const candidateValue = value.trim();
  return candidateValue && isSafePageScopeValue(candidateValue) ? candidateValue : DEFAULT_SCOPE;
}

function isSafePageScopeValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  for (const scopeToken of trimmed.split(/\s+/u)) {
    if (
      !scopeToken ||
      SCOPE_PERCENT_ESCAPE_PATTERN.test(scopeToken) ||
      SCOPE_PATH_OR_QUERY_DELIMITER_PATTERN.test(scopeToken) ||
      SCOPE_URL_SCHEME_PATTERN.test(scopeToken) ||
      SCOPE_SENSITIVE_TEXT_PATTERN.test(normalizeQueryKey(scopeToken))
    ) {
      return false;
    }
  }

  return true;
}

function resolveSafePageRedirectUri(value: string | undefined): string {
  return resolveSafePageNestedUrl(value);
}

function resolveSafePageNestedUrl(value: string | undefined): string {
  if (!value) {
    return '';
  }
  if (hasRemainingEncodedUrlSyntax(value)) {
    return '';
  }

  let sawParseableUrl = false;

  for (const variant of decodeUrlLikeValueVariants(value)) {
    if (!isUrlLikeQueryValueVariant(variant)) {
      continue;
    }
    if (!isHttpUrlValueVariant(variant)) {
      return '';
    }

    try {
      const candidate = new URL(variant);
      sawParseableUrl = true;
      if (
        (candidate.protocol !== 'https:' && candidate.protocol !== 'http:') ||
        candidate.username ||
        candidate.password ||
        !isSafeUrlQuerySurface(
          candidate,
          { allowState: false, allowedUrlValueKeys: NO_ALLOWED_URL_VALUE_KEYS },
          0,
        )
      ) {
        return '';
      }
    } catch {
      return '';
    }
  }

  return sawParseableUrl ? value : '';
}

function isSafeUrlQuerySurface(
  url: URL,
  options: { allowState: boolean; allowedUrlValueKeys: ReadonlySet<string> },
  depth: number,
): boolean {
  if (url.hash) {
    return false;
  }

  for (const [key, value] of url.searchParams) {
    if (options.allowState && normalizeQueryKey(key) === 'state') {
      if (hasDisallowedNestedUrlValue(key, value, options.allowedUrlValueKeys, depth)) {
        return false;
      }
      continue;
    }
    if (isSensitiveQueryKey(key)) {
      return false;
    }
    if (hasDisallowedNestedUrlValue(key, value, options.allowedUrlValueKeys, depth)) {
      return false;
    }
  }

  return true;
}

function hasDisallowedNestedUrlValue(
  key: string,
  value: string,
  allowedUrlValueKeys: ReadonlySet<string>,
  depth: number,
): boolean {
  if (hasRemainingEncodedUrlSyntax(value)) {
    return true;
  }
  if (value.trim() && isNavigationQueryKey(key) && !allowedUrlValueKeys.has(key)) {
    return true;
  }
  if (value.trim() && !allowedUrlValueKeys.has(key) && hasPathSeparatorQueryValue(value)) {
    return true;
  }
  if (!isUrlLikeQueryValue(value)) {
    return false;
  }
  if (!allowedUrlValueKeys.has(key)) {
    return true;
  }
  if (depth >= MAX_NESTED_AUTH_URL_DEPTH) {
    return true;
  }

  const nestedUrls = parseNestedUrlValueVariants(value);
  if (nestedUrls.length === 0) {
    return true;
  }

  return nestedUrls.some((nestedUrl) => {
    if (
      (nestedUrl.protocol !== 'https:' && nestedUrl.protocol !== 'http:') ||
      nestedUrl.username ||
      nestedUrl.password
    ) {
      return true;
    }

    return !isSafeUrlQuerySurface(
      nestedUrl,
      { allowState: false, allowedUrlValueKeys: NO_ALLOWED_URL_VALUE_KEYS },
      depth + 1,
    );
  });
}

function isNavigationQueryKey(key: string): boolean {
  return NAVIGATION_QUERY_KEYS.has(normalizeQueryKey(key));
}

function isHttpUrlValueVariant(value: string): boolean {
  return HTTP_URL_PREFIX_PATTERN.test(value);
}

function parseNestedUrlValueVariants(value: string): readonly URL[] {
  const urls: URL[] = [];

  for (const variant of decodeUrlLikeValueVariants(value)) {
    if (!isUrlLikeQueryValueVariant(variant)) {
      continue;
    }
    if (!isHttpUrlValueVariant(variant)) {
      return [];
    }

    try {
      urls.push(new URL(variant));
    } catch {
      return [];
    }
  }

  return urls;
}

function isUrlLikeQueryValue(value: string): boolean {
  return decodeUrlLikeValueVariants(value).some((variant) => isUrlLikeQueryValueVariant(variant));
}

function isUrlLikeQueryValueVariant(value: string): boolean {
  return (
    value.startsWith('/') ||
    isPathRelativeQueryValueVariant(value) ||
    URI_SCHEME_PREFIX_PATTERN.test(value)
  );
}

function isPathRelativeQueryValueVariant(value: string): boolean {
  return (
    value.startsWith('./') ||
    value.startsWith('../') ||
    value.includes('?') ||
    value.includes('#')
  );
}

function hasPathSeparatorQueryValue(value: string): boolean {
  return decodeUrlLikeValueVariants(value).some((variant) => PATH_SEPARATOR_PATTERN.test(variant));
}

function decodeUrlLikeValueVariants(value: string): readonly string[] {
  const variants = [value];
  let current = value;

  for (let pass = 0; pass < MAX_URL_VALUE_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      break;
    }

    if (decoded === current) {
      break;
    }

    variants.push(decoded);
    current = decoded;
  }

  return variants;
}

function hasRemainingEncodedUrlSyntax(value: string): boolean {
  let current = value;

  for (let pass = 0; pass < MAX_URL_VALUE_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      if (hasMalformedPercentEscapeWithUrlDelimiter(current)) {
        return true;
      }
      return ENCODED_URL_SYNTAX_PATTERN.test(current);
    }

    if (decoded === current) {
      return false;
    }

    current = decoded;
  }

  return ENCODED_URL_SYNTAX_PATTERN.test(current);
}

function hasMalformedPercentEscapeWithUrlDelimiter(value: string): boolean {
  return MALFORMED_PERCENT_ESCAPE_PATTERN.test(value) && URL_DELIMITER_PATTERN.test(value);
}

function isSensitiveQueryKey(key: string): boolean {
  const normalized = normalizeQueryKey(key);
  if (SAFE_QUERY_KEYS.has(normalized)) {
    return false;
  }
  if (
    normalized === 'auth' ||
    normalized === 'key' ||
    normalized.includes('auth') ||
    normalized.includes('key')
  ) {
    return true;
  }
  if (
    normalized === 'code' ||
    normalized === 'codeverifier' ||
    normalized === 'state' ||
    normalized === 'cookie' ||
    normalized === 'session'
  ) {
    return true;
  }

  return (
    normalized.includes('token') ||
    normalized.includes('secret') ||
    normalized.includes('password') ||
    normalized.includes('authorization') ||
    normalized.includes('cookie') ||
    normalized.includes('session')
  );
}

function normalizeQueryKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/gu, '');
}

function buildKeycloakStartUrl(
  apiBaseUrl: string,
  mode: 'login' | 'register',
  fields: {
    clientName: string;
    clientType: string;
    redirectUri: string;
    scope: string;
    returnTo: string;
  },
): string {
  const params = new URLSearchParams({
    mode,
    client_name: fields.clientName,
    client_type: fields.clientType,
    scope: fields.scope,
  });
  if (fields.redirectUri) {
    params.set('redirect_uri', fields.redirectUri);
  }
  if (fields.returnTo) {
    params.set('return_to', fields.returnTo);
  }

  return `${apiBaseUrl}/auth/keycloak/start?${params.toString()}`;
}

export default async function PineConnectAuthPage({ searchParams }: PineConnectAuthPageProps) {
  const params = await searchParams;
  const apiBaseUrl = getPublicApiBaseUrl();
  const appBaseUrl = getPublicAppBaseUrl();
  const publicAuthMode = getPublicAuthMode();
  const clientName = firstValue(params.client_name) ?? DEFAULT_CLIENT_NAME;
  const redirectUri = resolveSafePageRedirectUri(firstValue(params.redirect_uri));
  const scope = resolveSafePageScope(firstValue(params.scope));
  const returnTo = resolveSafePageReturnTo(firstValue(params.return_to), apiBaseUrl, appBaseUrl);
  const clientType = resolveClientType(clientName, firstValue(params.client_type));
  const localDevClientType = resolveLocalDevClientType(clientName, clientType);
  const preservedFields = {
    clientName,
    clientType,
    redirectUri,
    scope,
    returnTo,
  };

  return (
    <main className="auth-shell">
      <section className="auth-workspace" aria-label="Pine Connect authorization">
        <header className="auth-header">
          <p className="eyebrow">Authorization</p>
          <h1>Connect Pine Connect</h1>
          <p>
            Continue with Pine Connect to let <strong>{clientName}</strong> request access to
            available MCP tools.
          </p>
        </header>

        {publicAuthMode === 'keycloak' ? (
          <section className="auth-actions" aria-label="Account actions">
            <a
              className="auth-primary-action"
              href={buildKeycloakStartUrl(apiBaseUrl, 'login', preservedFields)}
            >
              Sign in
            </a>
            <a
              className="auth-secondary-action"
              href={buildKeycloakStartUrl(apiBaseUrl, 'register', preservedFields)}
            >
              Create account
            </a>
          </section>
        ) : null}

        {publicAuthMode === 'dev' ? (
          <form className="dev-auth-form" action={`${apiBaseUrl}/auth/dev/continue`} method="post">
            <input type="hidden" name="redirectUri" value={redirectUri} />
            <input type="hidden" name="clientName" value={clientName} />
            <input type="hidden" name="clientType" value={localDevClientType} />
            <input type="hidden" name="requestedScopes" value={scope} />
            {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
            <button type="submit">Continue as local test user</button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
