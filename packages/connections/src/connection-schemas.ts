import { z } from 'zod';

/**
 * Lifecycle statuses for a user's provider or MCP-server connection.
 */
export const connectionStatuses = [
  'active',
  'token_expired',
  'refresh_failed',
  'reconnect_required',
  'revoked_by_user',
  'revoked_by_provider',
  'disabled_by_admin',
] as const;

/**
 * Validates a connection lifecycle status.
 */
export const connectionStatusSchema = z.enum(connectionStatuses);

/**
 * Validates whether authorization is shared at provider scope or isolated per MCP server.
 */
export const connectionAuthBoundarySchema = z.enum(['provider', 'mcp_server']);

/**
 * Validates the runtime environment a user connection belongs to.
 */
export const connectionEnvironmentSchema = z.enum(['local', 'dev', 'uat', 'prod']);

/**
 * Validates a persisted user connection record without token material.
 */
export const userConnectionSchema = z
  .object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    providerId: z.string().uuid(),
    mcpServerId: z.string().uuid().nullable(),
    authBoundary: connectionAuthBoundarySchema,
    environment: connectionEnvironmentSchema,
    externalAccountRef: z.string().min(1).max(512).nullable(),
    status: connectionStatusSchema,
    scopes: z.array(z.string().trim().min(1).max(240)),
    connectedAt: z.date(),
    createdAt: z.date(),
    updatedAt: z.date(),
    revokedAt: z.date().nullable(),
  })
  .superRefine((value, context) => {
    if (value.authBoundary === 'provider' && value.mcpServerId !== null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mcpServerId'],
        message: 'Provider-level connections require mcpServerId to be null.',
      });
    }

    if (value.authBoundary === 'mcp_server' && value.mcpServerId === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mcpServerId'],
        message: 'MCP-server-level connections require a non-null mcpServerId.',
      });
    }
  });

/**
 * Connection lifecycle status.
 */
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

/**
 * Authorization scope for a user connection.
 */
export type ConnectionAuthBoundary = z.infer<typeof connectionAuthBoundarySchema>;

/**
 * Runtime environment for a user connection.
 */
export type ConnectionEnvironment = z.infer<typeof connectionEnvironmentSchema>;

/**
 * User connection record exposed by the connections package.
 */
export type UserConnection = z.infer<typeof userConnectionSchema>;
