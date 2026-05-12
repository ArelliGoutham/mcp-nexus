import { z } from 'zod';

const runtimeSafetyDenialReasons = [
  'runtime_safety_policy_unavailable',
  'emergency_kill_switch_active',
  'rate_limit_exceeded',
] as const;

/**
 * Zod schema for safe runtime safety denial reasons.
 */
export const runtimeSafetyDenialReasonSchema = z.enum(runtimeSafetyDenialReasons);

/**
 * Safe runtime safety denial reasons that can cross module boundaries without
 * exposing infrastructure internals or sensitive request payloads.
 */
export type RuntimeSafetyDenialReason = z.infer<typeof runtimeSafetyDenialReasonSchema>;

/**
 * Zod schema for shared runtime safety allow/deny decisions.
 */
export const runtimeSafetyDecisionSchema = z.discriminatedUnion('allowed', [
  z.object({ allowed: z.literal(true) }).strict(),
  z
    .object({
      allowed: z.literal(false),
      reason: runtimeSafetyDenialReasonSchema,
    })
    .strict(),
]);

/**
 * Shared allow/deny decision shape for runtime safety policy checks.
 */
export type RuntimeSafetyDecision =
  | {
      /** Whether the runtime action may proceed. */
      readonly allowed: true;
    }
  | {
      /** Whether the runtime action may proceed. */
      readonly allowed: false;
      /** Safe denial reason suitable for logs, audit metadata, and callers. */
      readonly reason: RuntimeSafetyDenialReason;
    };
