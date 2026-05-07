import { endpointEnvironments, slugSchema } from '@pine-connect/registry';
import { z } from 'zod';

/**
 * Supported browser destinations for short-lived connector management deep links.
 */
export const deepLinkActions = ['connect_connector', 'manage_permissions'] as const;

/**
 * Validates a supported connector management deep-link action.
 */
export const deepLinkActionSchema = z.enum(deepLinkActions);

/**
 * Validates an opaque base64url deep-link token.
 */
export const deepLinkTokenSchema = z
  .string()
  .min(32)
  .max(512)
  .regex(/^[A-Za-z0-9_-]+$/u);

/**
 * Validates a connector target bound to a deep-link session.
 */
export const deepLinkTargetSchema = z.object({
  action: deepLinkActionSchema,
  environment: z.enum(endpointEnvironments),
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
});

/**
 * Validates deep-link creation requests.
 */
export const createDeepLinkInputSchema = deepLinkTargetSchema.extend({
  userId: z.string().uuid(),
});

/**
 * Validates deep-link consumption requests.
 */
export const consumeDeepLinkInputSchema = createDeepLinkInputSchema.extend({
  token: deepLinkTokenSchema,
});

/**
 * Connector management action encoded into a deep-link session.
 */
export type DeepLinkAction = z.infer<typeof deepLinkActionSchema>;

/**
 * Public token accepted by the deep-link consume flow.
 */
export type DeepLinkToken = z.infer<typeof deepLinkTokenSchema>;

/**
 * Connector target bound to a deep-link session.
 */
export type DeepLinkTarget = z.infer<typeof deepLinkTargetSchema>;

/**
 * Input required to create a deep-link session.
 */
export type CreateDeepLinkInput = z.infer<typeof createDeepLinkInputSchema>;

/**
 * Input required to consume a deep-link session.
 */
export type ConsumeDeepLinkInput = z.infer<typeof consumeDeepLinkInputSchema>;
