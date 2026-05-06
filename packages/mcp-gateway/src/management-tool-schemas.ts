import { z } from 'zod';

const slugLikeSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

/**
 * Strict empty input schema for management tools that accept no arguments.
 */
export const emptyToolInputSchema = z.object({}).strict();

/**
 * Strict input schema for management tools that reference one connector.
 */
export const connectorRefInputSchema = z
  .object({
    providerSlug: slugLikeSchema,
    mcpServerSlug: slugLikeSchema,
  })
  .strict();

/**
 * Strict input schema for listing connectors with optional filters.
 */
export const listConnectorsInputSchema = z
  .object({
    providerSlug: slugLikeSchema.optional(),
    categorySlug: slugLikeSchema.optional(),
  })
  .strict();

/**
 * Parsed connector reference input.
 */
export type ConnectorRefInput = z.infer<typeof connectorRefInputSchema>;

/**
 * Parsed list-connectors input.
 */
export type ListConnectorsInput = z.infer<typeof listConnectorsInputSchema>;
