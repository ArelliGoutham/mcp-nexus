/**
 * Safe runtime safety denial reasons that can cross module boundaries without
 * exposing infrastructure internals or sensitive request payloads.
 */
export type RuntimeSafetyDenialReason =
  | 'runtime_safety_policy_unavailable'
  | 'emergency_kill_switch_active'
  | 'rate_limit_exceeded';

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
