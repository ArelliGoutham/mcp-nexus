import { z } from 'zod';

const SCOPE_PATH_OR_QUERY_DELIMITER_PATTERN = /[\\/?#&]/u;
const SCOPE_PERCENT_ESCAPE_PATTERN = /%/u;
const SCOPE_URL_SCHEME_PATTERN = /:\/\/|^(?:https?|javascript|data|file|ftp):/iu;
const SCOPE_SENSITIVE_TEXT_PATTERN = /token|secret|password|session|cookie|authorization|bearer/iu;

const httpsOrLocalhostRedirectSchema = z.string().url().refine(
  (value) => {
    const url = new URL(value);
    return (
      url.protocol === 'https:' ||
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1'
    );
  },
  { message: 'Redirect URI must be HTTPS or localhost.' },
);

const absoluteResourceUriSchema = z.string().url().refine(
  (value) => {
    const url = new URL(value);
    return (
      url.hash.length === 0 &&
      (url.protocol === 'https:' || url.protocol === 'http:')
    );
  },
  { message: 'Resource must be an absolute URI without a fragment.' },
);

const pkceVerifierSchema = z
  .string()
  .min(43)
  .max(128)
  .regex(/^[A-Za-z0-9._~-]+$/u);
const pkceChallengeSchema = z
  .string()
  .min(43)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/u);
const scopeSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(isSafeOAuthScopeValue, { message: 'Scope contains unsafe values.' });

function isSafeOAuthScopeValue(value: string): boolean {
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
      SCOPE_SENSITIVE_TEXT_PATTERN.test(normalizeScopeToken(scopeToken))
    ) {
      return false;
    }
  }

  return true;
}

function normalizeScopeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/gu, '');
}

/**
 * Validates OAuth 2.0 Dynamic Client Registration requests from public MCP clients.
 */
export const clientRegistrationRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(200).default('MCP client'),
  redirect_uris: z.array(httpsOrLocalhostRedirectSchema).min(1).max(20),
  grant_types: z.array(z.literal('authorization_code')).default(['authorization_code']),
  response_types: z.array(z.literal('code')).default(['code']),
  token_endpoint_auth_method: z.literal('none').default('none'),
  scope: scopeSchema.default('mcp:tools'),
});

/**
 * Validates MCP authorization-code requests with PKCE and resource binding.
 */
export const authorizationRequestSchema = z.object({
  response_type: z.literal('code'),
  client_id: z.string().trim().min(1).max(200),
  redirect_uri: httpsOrLocalhostRedirectSchema,
  code_challenge: pkceChallengeSchema,
  code_challenge_method: z.literal('S256'),
  resource: absoluteResourceUriSchema,
  scope: scopeSchema.default('mcp:tools'),
  state: z.string().trim().min(1).max(500).optional(),
});

/**
 * Validates authorization-code token exchange requests from public MCP clients.
 */
export const tokenRequestSchema = z.object({
  grant_type: z.literal('authorization_code'),
  code: z.string().trim().min(1).max(512),
  client_id: z.string().trim().min(1).max(200),
  redirect_uri: httpsOrLocalhostRedirectSchema,
  code_verifier: pkceVerifierSchema,
  resource: absoluteResourceUriSchema,
});

/**
 * Dynamic client registration request accepted by Pine Connect MCP OAuth.
 */
export type ClientRegistrationRequest = z.infer<typeof clientRegistrationRequestSchema>;

/**
 * Authorization request accepted by Pine Connect MCP OAuth.
 */
export type AuthorizationRequest = z.infer<typeof authorizationRequestSchema>;

/**
 * Token request accepted by Pine Connect MCP OAuth.
 */
export type TokenRequest = z.infer<typeof tokenRequestSchema>;
