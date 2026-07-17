import { z } from 'zod';

/**
 * Roles recognized by MCP Nexus application services and RBAC checks.
 */
export const pineRoleSchema = z.enum([
  'end_user',
  'pine_admin',
  'pine_security_admin',
  'pine_readonly_admin',
  'pine_commercial_operator',
  'organization_admin',
  'provider_developer',
]);

/**
 * Runtime environments recognized by MCP Nexus auth flows.
 */
export const authEnvironmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);

/**
 * MCP Nexus user identity persisted by auth repositories.
 */
export const pineUserSchema = z.object({
  id: z.uuid(),
  authProvider: z.enum(['dev', 'keycloak']),
  authSubject: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  roles: z.array(pineRoleSchema).min(1),
  status: z.enum(['active', 'disabled']),
});

/**
 * Server-side MCP Nexus session record.
 */
export const pineSessionSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  sessionBinding: z.string().min(1),
  roles: z.array(pineRoleSchema).min(1),
  createdAt: z.date(),
  expiresAt: z.date(),
  revokedAt: z.date().nullable(),
});

/**
 * MCP Nexus session record with its owning user.
 */
export const pineSessionWithUserSchema = pineSessionSchema.extend({
  user: pineUserSchema,
});

/**
 * AI-client connection state for clients such as ChatGPT, Claude, and local tests.
 */
export const aiClientConnectionSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  clientName: z.string().min(1),
  clientType: z.enum(['chatgpt', 'claude', 'local_test', 'unknown']),
  externalClientId: z.string().min(1).nullable(),
  redirectUri: z.string().url().nullable(),
  requestedScopes: z.array(z.string().min(1)),
  grantedScopes: z.array(z.string().min(1)),
  status: z.enum(['active', 'revoked']),
});

/**
 * Identity returned by a MCP Nexus identity provider before persistence.
 */
export const authenticatedIdentitySchema = pineUserSchema.omit({ id: true });

/**
 * AI-client connection details accepted by auth orchestration flows.
 */
export const aiClientConnectionInputSchema = aiClientConnectionSchema
  .pick({
    clientName: true,
    clientType: true,
    externalClientId: true,
    redirectUri: true,
    requestedScopes: true,
  })
  .extend({
    externalClientId: z.string().min(1).nullable().optional(),
    redirectUri: z.string().url().nullable().optional(),
  });

/**
 * MCP Nexus role value.
 */
export type PineRole = z.infer<typeof pineRoleSchema>;

/**
 * MCP Nexus runtime environment value.
 */
export type AuthEnvironment = z.infer<typeof authEnvironmentSchema>;

/**
 * MCP Nexus user record.
 */
export type PineUser = z.infer<typeof pineUserSchema>;

/**
 * MCP Nexus session record.
 */
export type PineSession = z.infer<typeof pineSessionSchema>;

/**
 * MCP Nexus session record joined with user details.
 */
export type PineSessionWithUser = z.infer<typeof pineSessionWithUserSchema>;

/**
 * AI-client connection record.
 */
export type AiClientConnection = z.infer<typeof aiClientConnectionSchema>;

/**
 * Identity returned by an upstream or local auth provider.
 */
export type AuthenticatedIdentity = z.infer<typeof authenticatedIdentitySchema>;

/**
 * AI-client connection input accepted during auth continuation.
 */
export type AiClientConnectionInput = z.infer<typeof aiClientConnectionInputSchema>;
