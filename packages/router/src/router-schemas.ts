import { z } from 'zod';

/**
 * Runtime-safe denial reasons emitted by router policy and provider-call checks.
 */
export const runtimeDenialReasons = [
  'unknown_tool',
  'provider_not_registered',
  'provider_disabled',
  'mcp_server_not_registered',
  'mcp_server_disabled',
  'endpoint_unavailable',
  'tool_not_registered',
  'tool_disabled',
  'no_auth_mcp_blocked',
  'missing_connection',
  'inactive_connection',
  'missing_required_scope',
  'permission_not_granted',
  'missing_provider_token',
  'provider_token_expired',
  'provider_reconnect_required',
  'provider_call_failed',
  'organization_policy_blocked',
  'runtime_safety_policy_unavailable',
  'emergency_kill_switch_active',
  'rate_limit_exceeded',
  'confirmation_required',
  'confirmation_policy_unavailable',
] as const;

/**
 * Zod schema for router denial reasons that are safe to expose in audit metadata and diagnostics.
 */
export const runtimeDenialReasonSchema = z.enum(runtimeDenialReasons);

/**
 * Runtime-safe denial reason emitted when a tool call cannot be routed.
 */
export type RuntimeDenialReason = z.infer<typeof runtimeDenialReasonSchema>;
