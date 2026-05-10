const DEFAULT_RETURN_PATH = '/connectors';
const AUTH_PAGE_RETURN_PATH = '/auth/pine-connect';
const OAUTH_AUTHORIZE_PATH = '/oauth/authorize';
const MAX_NESTED_AUTH_URL_DEPTH = 3;
const MAX_URL_VALUE_DECODE_PASSES = 2;

const SAFE_AUTH_QUERY_KEYS = new Set([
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
const NAVIGATION_AUTH_QUERY_KEYS = new Set([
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
const URI_SCHEME_PREFIX_PATTERN = /^[a-z][a-z0-9+.-]*:/iu;
const HTTP_URL_PREFIX_PATTERN = /^https?:\/\//iu;
const SCOPE_PATH_OR_QUERY_DELIMITER_PATTERN = /[\\/?#&]/u;
const SCOPE_PERCENT_ESCAPE_PATTERN = /%/u;
const SCOPE_URL_SCHEME_PATTERN = /:\/\/|^(?:https?|javascript|data|file|ftp):/iu;
const SCOPE_SENSITIVE_TEXT_PATTERN =
  /token|secret|password|session|cookie|authorization|bearer|jwt|clientassertion|credential|apikey|privatekey|authcode|codeverifier|otpcode|resetcode/iu;
const SENSITIVE_AUTH_QUERY_KEYS = new Set([
  'auth',
  'authorization',
  'authorizationcode',
  'authcode',
  'apikey',
  'bearer',
  'clientassertion',
  'code',
  'codeverifier',
  'cookie',
  'credential',
  'credentials',
  'jwt',
  'key',
  'keyid',
  'oauth',
  'password',
  'privatekey',
  'session',
  'state',
]);
const COLLAPSED_SENSITIVE_AUTH_QUERY_STEMS = [
  'accesstoken',
  'apikey',
  'authcode',
  'authorizationcode',
  'authorizationheader',
  'bearer',
  'bearertoken',
  'clientassertion',
  'clientsecret',
  'codeverifier',
  'credential',
  'credentials',
  'idtoken',
  'jwt',
  'otpcode',
  'privatekey',
  'refreshtoken',
  'resetcode',
  'secretkey',
  'sessionid',
  'sessiontoken',
] as const;
const COLLAPSED_SENSITIVE_AUTH_QUERY_SUFFIXES = ['', 'header', 'value'] as const;

/**
 * Public URL origins used to resolve safe Pine Connect auth return targets.
 */
export interface AuthReturnToConfig {
  /** Public web portal base URL. */
  readonly appBaseUrl: string;
  /** Public API base URL. */
  readonly apiPublicUrl: string;
}

/**
 * Returns true when an auth-related query key may carry OAuth codes, tokens, secrets, or state.
 */
export function isSensitiveAuthQueryKey(key: string): boolean {
  const normalized = normalizeAuthQueryKey(key);
  if (SAFE_AUTH_QUERY_KEYS.has(normalized)) {
    return false;
  }

  return (
    SENSITIVE_AUTH_QUERY_KEYS.has(normalized) ||
    hasCollapsedSensitiveAuthQueryForm(normalized) ||
    hasSensitiveAuthQuerySuffix(normalized) ||
    hasSensitiveAuthQueryWord(key)
  );
}

/**
 * Validates a browser/client redirect URI before preserving it through auth pages or forms.
 */
export function isSafeAuthRedirectUri(value: string): boolean {
  return isSafeNestedAuthUrl(value);
}

/**
 * Validates an OAuth redirect URI before accepting it in OAuth requests.
 */
export function isSafeOAuthRedirectUri(value: string): boolean {
  if (!isSafeAuthRedirectUri(value)) {
    return false;
  }

  const url = new URL(value);
  return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

/**
 * Validates an OAuth resource URI before accepting it in OAuth requests.
 */
export function isSafeOAuthResourceUri(value: string): boolean {
  if (!isSafeNestedAuthUrl(value)) {
    return false;
  }

  const url = new URL(value);
  return url.hash.length === 0 && (url.protocol === 'https:' || url.protocol === 'http:');
}

/**
 * Validates OAuth scope values before preserving them through auth redirects or state.
 */
export function isSafeAuthScopeValue(value: string): boolean {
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
      SCOPE_SENSITIVE_TEXT_PATTERN.test(normalizeAuthQueryKey(scopeToken))
    ) {
      return false;
    }
  }

  return true;
}

function isSafeNestedAuthUrl(value: string): boolean {
  if (hasRemainingEncodedUrlSyntax(value)) {
    return false;
  }

  let sawParseableUrl = false;

  for (const variant of decodeUrlLikeValueVariants(value)) {
    if (!isUrlLikeAuthQueryValueVariant(variant)) {
      continue;
    }
    if (!isHttpUrlValueVariant(variant)) {
      return false;
    }

    try {
      const url = new URL(variant);
      sawParseableUrl = true;
      if (
        (url.protocol !== 'https:' && url.protocol !== 'http:') ||
        url.username ||
        url.password ||
        !isSafeUrlQuerySurface(
          url,
          { allowState: false, allowedUrlValueKeys: NO_ALLOWED_URL_VALUE_KEYS },
          0,
        )
      ) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return sawParseableUrl;
}

/**
 * Resolves a return target into an absolute Pine Connect URL or rejects it when it is unsafe.
 */
export function resolveSafeAuthReturnTo(
  config: AuthReturnToConfig,
  value: string | undefined,
): string | null {
  if (!value) {
    return new URL(DEFAULT_RETURN_PATH, config.appBaseUrl).toString();
  }

  const candidate = parseAuthReturnToCandidate(config, value);
  if (!candidate) {
    return null;
  }

  const appOrigin = new URL(config.appBaseUrl).origin;
  const apiOrigin = new URL(config.apiPublicUrl).origin;
  if (candidate.origin === appOrigin && isAllowedAppReturnPath(candidate.pathname)) {
    if (
      !isSafeUrlQuerySurface(
        candidate,
        { allowState: false, allowedUrlValueKeys: NO_ALLOWED_URL_VALUE_KEYS },
        0,
      )
    ) {
      return null;
    }
    return candidate.toString();
  }
  if (candidate.origin === apiOrigin && candidate.pathname === OAUTH_AUTHORIZE_PATH) {
    if (!isSafeOauthAuthorizeReturnTo(candidate)) {
      return null;
    }
    return candidate.toString();
  }

  return null;
}

/**
 * Returns true when a return target is safe for Pine Connect auth resume.
 */
export function isSafeAuthReturnTo(config: AuthReturnToConfig, value: string | undefined): boolean {
  return resolveSafeAuthReturnTo(config, value) !== null;
}

function parseAuthReturnToCandidate(config: AuthReturnToConfig, value: string): URL | null {
  const appBaseUrl = new URL(config.appBaseUrl);
  const apiPublicUrl = new URL(config.apiPublicUrl);
  let candidate: URL;
  if (value.startsWith('/')) {
    if (value.startsWith('//')) {
      return null;
    }
    const baseUrl = value.startsWith(OAUTH_AUTHORIZE_PATH) ? apiPublicUrl : appBaseUrl;
    candidate = new URL(value, baseUrl);
  } else {
    try {
      candidate = new URL(value);
    } catch {
      return null;
    }
  }

  if (
    (candidate.protocol !== 'http:' && candidate.protocol !== 'https:') ||
    candidate.username ||
    candidate.password ||
    candidate.hash
  ) {
    return null;
  }

  return candidate;
}

function isAllowedAppReturnPath(pathname: string): boolean {
  return (
    pathname === DEFAULT_RETURN_PATH ||
    pathname.startsWith(`${DEFAULT_RETURN_PATH}/`) ||
    pathname === AUTH_PAGE_RETURN_PATH
  );
}

function isSafeOauthAuthorizeReturnTo(url: URL): boolean {
  if (url.hash) {
    return false;
  }

  for (const [key, value] of url.searchParams) {
    if (!OAUTH_AUTHORIZE_RETURN_TO_KEYS.has(key)) {
      return false;
    }
    if (key !== 'state' && isSensitiveAuthQueryKey(key)) {
      return false;
    }
    if (key === 'redirect_uri' && !isSafeAuthRedirectUri(value)) {
      return false;
    }
    if (key === 'resource' && !isSafeNestedAuthUrl(value)) {
      return false;
    }
    if (key === 'scope') {
      if (!isSafeAuthScopeValue(value)) {
        return false;
      }
      continue;
    }
    if (hasDisallowedNestedUrlValue(key, value, OAUTH_AUTHORIZE_URL_VALUE_KEYS, 0)) {
      return false;
    }
  }

  return true;
}

function isSafeUrlQuerySurface(
  url: URL,
  options: { readonly allowState: boolean; readonly allowedUrlValueKeys: ReadonlySet<string> },
  depth: number,
): boolean {
  if (url.hash) {
    return false;
  }

  for (const [key, value] of url.searchParams) {
    if (options.allowState && normalizeAuthQueryKey(key) === 'state') {
      if (hasDisallowedNestedUrlValue(key, value, options.allowedUrlValueKeys, depth)) {
        return false;
      }
      continue;
    }
    if (isSensitiveAuthQueryKey(key)) {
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
  if (
    value.trim() &&
    isNavigationAuthQueryKey(key) &&
    !allowedUrlValueKeys.has(key)
  ) {
    return true;
  }
  if (!isUrlLikeAuthQueryValue(value)) {
    return false;
  }
  if (!allowedUrlValueKeys.has(key)) {
    return true;
  }
  if (depth >= MAX_NESTED_AUTH_URL_DEPTH) {
    return true;
  }

  const nestedUrls = parseNestedAuthUrlValueVariants(value);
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

function isNavigationAuthQueryKey(key: string): boolean {
  return NAVIGATION_AUTH_QUERY_KEYS.has(normalizeAuthQueryKey(key));
}

function isHttpUrlValueVariant(value: string): boolean {
  return HTTP_URL_PREFIX_PATTERN.test(value);
}

function parseNestedAuthUrlValueVariants(value: string): readonly URL[] {
  const urls: URL[] = [];

  for (const variant of decodeUrlLikeValueVariants(value)) {
    if (!isUrlLikeAuthQueryValueVariant(variant)) {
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

function isUrlLikeAuthQueryValue(value: string): boolean {
  return decodeUrlLikeValueVariants(value).some((variant) =>
    isUrlLikeAuthQueryValueVariant(variant),
  );
}

function isUrlLikeAuthQueryValueVariant(value: string): boolean {
  return (
    value.startsWith('/') ||
    isPathRelativeAuthQueryValueVariant(value) ||
    URI_SCHEME_PREFIX_PATTERN.test(value)
  );
}

function isPathRelativeAuthQueryValueVariant(value: string): boolean {
  return (
    value.startsWith('./') ||
    value.startsWith('../') ||
    value.includes('?') ||
    value.includes('#')
  );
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

function normalizeAuthQueryKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/gu, '');
}

function authQueryKeyWords(key: string): readonly string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/gu, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word.length > 0);
}

function hasSensitiveAuthQueryWord(key: string): boolean {
  const words = authQueryKeyWords(key);
  return (
    words.includes('token') ||
    words.includes('secret') ||
    words.includes('password') ||
    words.includes('cookie') ||
    words.includes('session') ||
    words.includes('authorization') ||
    words.includes('bearer') ||
    words.includes('jwt') ||
    words.includes('credential') ||
    words.includes('credentials') ||
    words.includes('code') ||
    words.includes('key')
  );
}

function hasCollapsedSensitiveAuthQueryForm(normalized: string): boolean {
  return COLLAPSED_SENSITIVE_AUTH_QUERY_STEMS.some((stem) =>
    COLLAPSED_SENSITIVE_AUTH_QUERY_SUFFIXES.some((suffix) => normalized === `${stem}${suffix}`),
  );
}

function hasSensitiveAuthQuerySuffix(normalized: string): boolean {
  return (
    normalized.startsWith('token') ||
    normalized.endsWith('token') ||
    normalized.startsWith('secret') ||
    normalized.endsWith('secret') ||
    normalized.startsWith('password') ||
    normalized.endsWith('password') ||
    normalized.startsWith('cookie') ||
    normalized.endsWith('cookie') ||
    normalized.startsWith('session') ||
    normalized.endsWith('session') ||
    normalized.endsWith('authorization') ||
    normalized.startsWith('credential') ||
    normalized.endsWith('credential') ||
    normalized.startsWith('credentials') ||
    normalized.endsWith('credentials') ||
    normalized.startsWith('jwt') ||
    normalized.endsWith('jwt') ||
    normalized.startsWith('bearer') ||
    normalized.endsWith('bearer')
  );
}
