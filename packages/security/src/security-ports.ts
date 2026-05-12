import { z } from 'zod';
import type { KillSwitchRecord } from './kill-switch-policy.js';
import {
  rateLimitRuleSchema,
  rateLimitScopeKindSchema,
  rateLimitScopeTargetSchema,
  riskClassSchema,
  type RateLimitRule,
  type RateLimitScopeKind,
  type RateLimitScopeTarget,
  type RiskClass,
} from './rate-limit-policy.js';

export type { KillSwitchRecord } from './kill-switch-policy.js';

const runtimeSafetyDenialReasons = [
  'runtime_safety_policy_unavailable',
  'emergency_kill_switch_active',
  'rate_limit_exceeded',
] as const;
const runtimeSafetyEnvironments = ['local', 'dev', 'uat', 'prod'] as const;

/**
 * Zod schema for runtime safety policy environments.
 */
export const runtimeSafetyEnvironmentSchema = z.enum(runtimeSafetyEnvironments);

/**
 * Zod schema for runtime target metadata that is safe for policy evaluation.
 */
export const runtimeSafetyTargetSchema = rateLimitScopeTargetSchema
  .extend({
    riskClass: riskClassSchema,
  })
  .strict();

/**
 * Zod schema for repository/config supplied rate-limit rules.
 */
export const configuredRateLimitRuleSchema = rateLimitRuleSchema
  .extend({
    policyId: rateLimitScopeTargetSchema.shape.userId,
    scopeKind: rateLimitScopeKindSchema,
  })
  .strict();

/**
 * Zod schema for safe target metadata included in denial decisions.
 */
export const runtimeSafetyDecisionTargetSchema = z
  .object({
    providerSlug: rateLimitScopeTargetSchema.shape.providerSlug,
    mcpServerSlug: rateLimitScopeTargetSchema.shape.mcpServerSlug,
    endpointId: rateLimitScopeTargetSchema.shape.endpointId.optional(),
    toolWireName: rateLimitScopeTargetSchema.shape.toolWireName,
  })
  .strict();

/**
 * Zod schema for inputs consumed by rate-limit counter adapters.
 */
export const rateLimitConsumeInputSchema = z
  .object({
    policyId: rateLimitScopeTargetSchema.shape.userId,
    scopeKind: rateLimitScopeKindSchema,
    scopeKey: z.string().trim().min(1).max(1000),
    limit: z.number().int().positive(),
    windowSeconds: z.number().int().positive(),
    now: z.date(),
    requestId: z.string().trim().min(1).max(240),
    target: runtimeSafetyTargetSchema,
  })
  .strict();

/**
 * Zod schema for rate-limit counter adapter consumption results.
 */
export const rateLimitConsumeResultSchema = z.discriminatedUnion('allowed', [
  z
    .object({
      allowed: z.literal(true),
      remaining: z.number().int().min(0).optional(),
      resetAt: z.date().optional(),
    })
    .strict(),
  z
    .object({
      allowed: z.literal(false),
      remaining: z.number().int().min(0).optional(),
      retryAfterSeconds: z.number().int().min(0).optional(),
      resetAt: z.date().optional(),
    })
    .strict(),
]);

/**
 * Runtime environment mode used to choose fail-closed or explicit local
 * fallback behavior.
 */
export type RuntimeSafetyEnvironment = z.infer<typeof runtimeSafetyEnvironmentSchema>;

/**
 * Runtime target metadata that is safe for policy evaluation, counters, audit
 * metadata, and structured logs.
 */
export interface RuntimeSafetyTarget extends RateLimitScopeTarget {
  /** Registry-derived risk class used to select configured safety policies. */
  readonly riskClass: RiskClass;
}

/**
 * Repository input containing request correlation context and safe runtime
 * target metadata.
 */
export interface RuntimeSafetyPolicyRepositoryInput {
  /** Request correlation identifier for logs, traces, and audit metadata. */
  readonly requestId: string;
  /** Safe runtime target metadata for repository policy lookup. */
  readonly target: RuntimeSafetyTarget;
}

/**
 * Rate-limit rule supplied by repository or configuration storage for one
 * cumulative runtime scope.
 */
export interface ConfiguredRateLimitRule extends RateLimitRule {
  /** Stable repository/config identity for this rate-limit policy. */
  readonly policyId: string;
  /** Cumulative scope level this rule applies to. */
  readonly scopeKind: RateLimitScopeKind;
}

/**
 * Input consumed by replaceable rate-limit counter adapters.
 */
export interface RateLimitConsumeInput {
  /** Stable repository/config identity for the policy being consumed. */
  readonly policyId: string;
  /** Cumulative scope level being consumed. */
  readonly scopeKind: RateLimitScopeKind;
  /** Stable, payload-free counter key for the scope. */
  readonly scopeKey: string;
  /** Maximum allowed attempts within the configured window. */
  readonly limit: number;
  /** Fixed or rolling window length in seconds, as implemented by the adapter. */
  readonly windowSeconds: number;
  /** Evaluation timestamp supplied by the caller for deterministic behavior. */
  readonly now: Date;
  /** Request correlation identifier for logs, traces, and audit metadata. */
  readonly requestId: string;
  /** Safe runtime target metadata; never include payloads, tokens, URLs, or auth refs. */
  readonly target: RuntimeSafetyTarget;
}

/**
 * Result returned by a rate-limit counter adapter after attempting to consume
 * one request from a configured scope.
 */
export type RateLimitConsumeResult =
  | {
      /** Whether the request remains under this counter's configured limit. */
      readonly allowed: true;
      /** Remaining attempts in the current window, when known. */
      readonly remaining?: number;
      /** Window reset timestamp, when known. */
      readonly resetAt?: Date;
    }
  | {
      /** Whether the request remains under this counter's configured limit. */
      readonly allowed: false;
      /** Remaining attempts in the current window, normally zero when denied. */
      readonly remaining?: number;
      /** Seconds until the caller should retry, when known. */
      readonly retryAfterSeconds?: number;
      /** Window reset timestamp, when known. */
      readonly resetAt?: Date;
    };

/**
 * Repository port for kill-switch and configured rate-limit policy data.
 */
export interface RuntimeSafetyPolicyRepository {
  /**
   * Lists active emergency kill-switch records that may apply to a runtime
   * target.
   */
  listActiveKillSwitches(
    input: RuntimeSafetyPolicyRepositoryInput,
  ): Promise<readonly KillSwitchRecord[]>;

  /**
   * Lists repository/config supplied rate-limit rules that may apply to a
   * runtime target.
   */
  listRateLimitRules(
    input: RuntimeSafetyPolicyRepositoryInput,
  ): Promise<readonly ConfiguredRateLimitRule[]>;
}

/**
 * Counter-store port for consuming configured runtime rate-limit counters.
 */
export interface RateLimitCounterStore {
  /**
   * Consumes one attempt from a safe, payload-free rate-limit counter.
   */
  consume(input: RateLimitConsumeInput): Promise<RateLimitConsumeResult>;
}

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
export const runtimeSafetyDecisionSchema = z.union([
  z.object({ allowed: z.literal(true) }).strict(),
  z
    .object({
      allowed: z.literal(false),
      reason: z.literal('runtime_safety_policy_unavailable'),
      target: runtimeSafetyDecisionTargetSchema,
    })
    .strict(),
  z
    .object({
      allowed: z.literal(false),
      reason: z.literal('emergency_kill_switch_active'),
      target: runtimeSafetyDecisionTargetSchema,
      killSwitchId: z.string().trim().min(1).max(240),
      scope: z.enum(['provider', 'mcp_server', 'endpoint', 'tool']),
    })
    .strict(),
  z
    .object({
      allowed: z.literal(false),
      reason: z.literal('rate_limit_exceeded'),
      target: runtimeSafetyDecisionTargetSchema,
      policyId: rateLimitScopeTargetSchema.shape.userId,
      scopeKind: rateLimitScopeKindSchema,
      retryAfterSeconds: z.number().int().min(0).optional(),
      resetAt: z.date().optional(),
    })
    .strict(),
]);

/**
 * Safe target metadata included in runtime safety denial decisions.
 */
export interface RuntimeSafetyDecisionTarget {
  /** Provider registry slug. */
  readonly providerSlug: string;
  /** MCP server registry slug. */
  readonly mcpServerSlug: string;
  /** Provider endpoint identifier, when relevant to the decision. */
  readonly endpointId?: string;
  /** Registry tool wire name used by router runtime calls. */
  readonly toolWireName: string;
}

/**
 * Shared allow/deny decision shape for runtime safety policy checks.
 */
export type RuntimeSafetyDecision =
  | {
      /** Whether the runtime action may proceed. */
      readonly allowed: true;
    }
  | RuntimeSafetyUnavailableDecision
  | RuntimeSafetyKillSwitchDecision
  | RuntimeSafetyRateLimitDecision;

/**
 * Denial returned when runtime safety policy data or counters are unavailable.
 */
export interface RuntimeSafetyUnavailableDecision {
  /** Whether the runtime action may proceed. */
  readonly allowed: false;
  /** Safe denial reason suitable for logs, audit metadata, and callers. */
  readonly reason: Extract<RuntimeSafetyDenialReason, 'runtime_safety_policy_unavailable'>;
  /** Safe runtime target metadata for audit and observability. */
  readonly target: RuntimeSafetyDecisionTarget;
}

/**
 * Denial returned when an active emergency kill switch matches the target.
 */
export interface RuntimeSafetyKillSwitchDecision {
  /** Whether the runtime action may proceed. */
  readonly allowed: false;
  /** Safe denial reason suitable for logs, audit metadata, and callers. */
  readonly reason: Extract<RuntimeSafetyDenialReason, 'emergency_kill_switch_active'>;
  /** Safe runtime target metadata for audit and observability. */
  readonly target: RuntimeSafetyDecisionTarget;
  /** Identifier of the kill switch that caused the denial. */
  readonly killSwitchId: string;
  /** Scope level of the kill switch that caused the denial. */
  readonly scope: KillSwitchRecord['scope'];
}

/**
 * Denial returned when a configured rate-limit counter is exceeded.
 */
export interface RuntimeSafetyRateLimitDecision {
  /** Whether the runtime action may proceed. */
  readonly allowed: false;
  /** Safe denial reason suitable for logs, audit metadata, and callers. */
  readonly reason: Extract<RuntimeSafetyDenialReason, 'rate_limit_exceeded'>;
  /** Safe runtime target metadata for audit and observability. */
  readonly target: RuntimeSafetyDecisionTarget;
  /** Stable repository/config identity for the exceeded policy. */
  readonly policyId: string;
  /** Cumulative scope level that exceeded its configured counter. */
  readonly scopeKind: RateLimitScopeKind;
  /** Seconds until retry, when supplied by the counter store. */
  readonly retryAfterSeconds?: number;
  /** Window reset timestamp, when supplied by the counter store. */
  readonly resetAt?: Date;
}
