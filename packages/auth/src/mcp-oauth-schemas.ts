import { z } from 'zod';
import {
  isSafeAuthScopeValue,
  isSafeOAuthRedirectUri,
  isSafeOAuthResourceUri,
} from './auth-url-policy.js';

const httpsOrLocalhostRedirectSchema = z
  .string()
  .url()
  .refine(isSafeOAuthRedirectUri, { message: 'Redirect URI must be HTTPS or localhost.' });

const absoluteResourceUriSchema = z.string().url().refine(
  isSafeOAuthResourceUri,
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
  .refine(isSafeAuthScopeValue, { message: 'Scope contains unsafe values.' })
  .refine(isSupportedMcpScopeValue, { message: 'Scope contains unsupported MCP values.' });

export const mcpOAuthSupportedScopes = ['mcp:tools.read', 'mcp:tools.call'] as const;
export const defaultMcpOAuthScope = mcpOAuthSupportedScopes.join(' ');

/**
 * Validates OAuth 2.0 Dynamic Client Registration requests from public MCP clients.
 */
export const clientRegistrationRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(200).default('MCP client'),
  redirect_uris: z.array(httpsOrLocalhostRedirectSchema).min(1).max(20),
  grant_types: z
    .array(z.enum(['authorization_code', 'refresh_token']))
    .min(1)
    .refine((value) => value.includes('authorization_code'), {
      message: 'Dynamic MCP clients must support authorization_code.',
    })
    .default(['authorization_code']),
  response_types: z.array(z.literal('code')).default(['code']),
  token_endpoint_auth_method: z.literal('none').default('none'),
  scope: scopeSchema.default(defaultMcpOAuthScope),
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
  scope: scopeSchema.default(defaultMcpOAuthScope),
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

function isSupportedMcpScopeValue(value: string): boolean {
  const supportedScopes = new Set<string>(mcpOAuthSupportedScopes);
  return value
    .trim()
    .split(/\s+/u)
    .every((scope) => supportedScopes.has(scope));
}
