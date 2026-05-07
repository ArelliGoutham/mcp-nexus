import { z } from 'zod';

/**
 * Default permission policies configured on registry tools.
 */
export const toolDefaultPermissionSchema = z.enum(['allow_after_connection', 'ask_user', 'deny']);

/**
 * Explicit per-user permission decisions.
 */
export const explicitToolPermissionSchema = z.enum(['allow', 'deny']);

/**
 * Sources that explain how an effective permission was resolved.
 */
export const effectiveToolPermissionSourceSchema = z.enum([
  'explicit_allow',
  'explicit_deny',
  'default_allow_after_connection',
  'default_ask_user',
  'default_deny',
  'inactive_connection',
  'missing_required_scope',
]);

/**
 * Effective runtime permission decision for one tool.
 */
export const effectiveToolPermissionSchema = z.object({
  permission: explicitToolPermissionSchema,
  source: effectiveToolPermissionSourceSchema,
});

/**
 * Registry default permission policy for a tool.
 */
export type ToolDefaultPermission = z.infer<typeof toolDefaultPermissionSchema>;

/**
 * Explicit per-user tool permission.
 */
export type ExplicitToolPermission = z.infer<typeof explicitToolPermissionSchema>;

/**
 * Source explaining an effective permission decision.
 */
export type EffectiveToolPermissionSource = z.infer<typeof effectiveToolPermissionSourceSchema>;

/**
 * Effective tool permission decision.
 */
export type EffectiveToolPermission = z.infer<typeof effectiveToolPermissionSchema>;
