import { z } from 'zod';

/**
 * JSON-compatible value accepted in audit event metadata.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

const exactSensitiveMetadataKeys = new Set([
  'accesstoken',
  'authconfigref',
  'authorizationcode',
  'cookie',
  'endpointurl',
  'rawproviderresponse',
  'refreshtoken',
  'toolrequestpayload',
]);

const sensitiveMaterialKeyPattern =
  /token|secret|password|cookie|authorization|auth[_-]?code|api[_-]?key|jwt|bearer|client[_-]?assertion|credentials?/iu;

const normalizeMetadataKey = (key: string): string => key.replace(/[_-]/gu, '').toLowerCase();

const isSensitiveMetadataKey = (key: string): boolean =>
  exactSensitiveMetadataKeys.has(normalizeMetadataKey(key)) ||
  sensitiveMaterialKeyPattern.test(key);

/**
 * Explicit event types accepted by the audit writer.
 */
export const auditEventTypes = [
  'admin.kill_switch_activated',
  'admin.kill_switch_deactivated',
  'admin.mcp_endpoint_created',
  'admin.mcp_endpoint_status_updated',
  'admin.mcp_endpoint_updated',
  'admin.mcp_server_created',
  'admin.mcp_server_status_updated',
  'admin.mcp_server_updated',
  'admin.mcp_tool_metadata_updated',
  'admin.mcp_tool_status_updated',
  'admin.mcp_tools_discovered',
  'admin.provider_created',
  'admin.provider_status_updated',
  'admin.provider_updated',
  'admin.rate_limit_policy_updated',
  'auth.ai_client_connection_recorded',
  'auth.keycloak_callback_denied',
  'auth.keycloak_start_created',
  'auth.keycloak_start_denied',
  'auth.login_succeeded',
  'auth.logout_succeeded',
  'auth.pine_connect_authorize_denied',
  'auth.session_created',
  'auth.session_rejected',
  'connection.disconnected',
  'connection.local_completed',
  'connection.oauth_completed',
  'connection.reconnect_required',
  'connection.refresh_completed',
  'connectorcatalog.access',
  'deeplink.connect_connector',
  'deeplink.consume',
  'deeplink.manage_permissions',
  'mcp.auth_denied',
  'mcp.tool_call_completed',
  'mcp.tool_call_decision',
  'mcp.tool_call_failed',
  'oauth.authorization_code_issued',
  'oauth.authorization_denied',
  'oauth.client_registered',
  'oauth.client_registration_denied',
  'oauth.token_denied',
  'oauth.token_issued',
  'permission.granted',
  'permission.revoked',
  'provider.oauth_callback',
  'provider.oauth_started',
  'provider.token_refresh_completed',
  'provider.token_refresh_failed',
  'provider.token_refresh_started',
  'provider.token_revoke_completed',
  'provider.token_revoke_failed',
  'provider.token_revoke_started',
  'runtime.kill_switch_denied',
  'runtime.rate_limit_denied',
  'runtime.tool_call_denied',
  'runtime.tool_decision',
  'vault.token_stored',
  'vault.tokens_revoked',
  'vault.tokens_rotated_after_refresh',
] as const;

/**
 * Validates explicit Pine Connect audit event types.
 */
export const auditEventTypeSchema = z.enum(auditEventTypes);

/**
 * Validates JSON-compatible values accepted in audit event metadata.
 */
export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const isJsonObject = (value: JsonValue): value is { readonly [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJsonArray = (value: JsonValue): value is readonly JsonValue[] => Array.isArray(value);

const nulCharacter = '\u0000';

const formatMetadataPath = (path: readonly string[], key: string): string =>
  [...path, key.includes(nulCharacter) ? '<invalid-key>' : key].join('.');

const addSensitiveMetadataKeyIssues = (
  value: JsonValue,
  context: z.RefinementCtx,
  path: readonly string[] = [],
): void => {
  if (isJsonArray(value)) {
    value.forEach((item, index) => {
      addSensitiveMetadataKeyIssues(item, context, [...path, `[${index}]`]);
    });
    return;
  }

  if (typeof value === 'string') {
    if (value.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path],
        message: `Audit metadata value at ${path.join('.')} contains a NUL character.`,
      });
    }

    return;
  }

  if (!isJsonObject(value)) {
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const metadataPath = formatMetadataPath(path, key);

    if (key.includes(nulCharacter)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path, key],
        message: `Audit metadata key ${metadataPath} contains a NUL character.`,
      });
    }

    if (isSensitiveMetadataKey(key)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metadata', ...path, key],
        message: `Audit metadata key ${metadataPath} is sensitive.`,
      });
    }

    addSensitiveMetadataKeyIssues(nestedValue, context, [...path, key]);
  }
};

/**
 * Allowed outcome classifications for Pine Connect audit events.
 */
export const auditDecisionSchema = z.enum(['allow', 'deny', 'error']);

/**
 * Validates masked Pine Connect audit events before they are written.
 */
export const auditEventSchema = z
  .object({
    eventType: auditEventTypeSchema,
    actorUserId: z.uuid().nullable(),
    targetType: z.string().min(1),
    targetId: z.string().min(1).nullable(),
    requestId: z.string().min(1).max(128),
    environment: z.enum(['local', 'dev', 'uat', 'prod']),
    decision: auditDecisionSchema,
    reason: z.string().min(1).max(256),
    metadata: z.record(z.string(), jsonValueSchema).default({}),
  })
  .superRefine((value, context) => {
    addSensitiveMetadataKeyIssues(value.metadata, context);
  });

/**
 * Outcome classification for a Pine Connect audit event.
 */
export type AuditDecision = z.infer<typeof auditDecisionSchema>;

/**
 * Explicit Pine Connect audit event type.
 */
export type AuditEventType = z.infer<typeof auditEventTypeSchema>;

/**
 * Masked audit event accepted by the audit writer port.
 */
export type AuditEvent = z.infer<typeof auditEventSchema>;
