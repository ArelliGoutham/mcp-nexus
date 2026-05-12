import { evaluateKillSwitchDecision, killSwitchRecordSchema } from './kill-switch-policy.js';
import type { KillSwitchRecord } from './kill-switch-policy.js';
import { buildRateLimitScopes } from './rate-limit-policy.js';
import {
  configuredRateLimitRuleSchema,
  rateLimitConsumeResultSchema,
  runtimeSafetyTargetSchema,
  type ConfiguredRateLimitRule,
  type RateLimitCounterStore,
  type RuntimeSafetyDecision,
  type RuntimeSafetyDecisionTarget,
  type RuntimeSafetyEnvironment,
  type RuntimeSafetyPolicyRepository,
  type RuntimeSafetyTarget,
} from './security-ports.js';

const unavailableFallbackTarget: RuntimeSafetyDecisionTarget = {
  providerSlug: 'unknown_provider',
  mcpServerSlug: 'unknown_mcp',
  endpointId: 'unknown_endpoint',
  toolWireName: 'unknown__unknown_tool',
};

/**
 * Constructor dependencies for RuntimeSafetyPolicyService.
 */
export interface RuntimeSafetyPolicyServiceDependencies {
  /** Repository that supplies kill-switch and rate-limit configuration. */
  readonly repository: RuntimeSafetyPolicyRepository;
  /** Counter adapter used to consume configured rate-limit buckets. */
  readonly rateLimitCounterStore: RateLimitCounterStore;
  /** Runtime environment mode used for fail-closed behavior. */
  readonly environment: RuntimeSafetyEnvironment;
  /** Explicit lower-environment opt-in for allowing local fallback on dependency failure. */
  readonly allowLocalPolicyFallbackOnUnavailable?: boolean;
}

/**
 * Input for evaluating runtime kill-switch and rate-limit policy.
 */
export interface EvaluateRuntimeSafetyPolicyInput {
  /** Safe runtime target metadata for the attempted tool call. */
  readonly target: RuntimeSafetyTarget;
  /** Request correlation identifier for logs, traces, and audit metadata. */
  readonly requestId: string;
  /** Evaluation timestamp supplied by the caller for deterministic behavior. */
  readonly now: Date;
}

/**
 * Composes repository-supplied kill switches and rate-limit rules behind
 * replaceable ports for runtime tool-call safety checks.
 */
export class RuntimeSafetyPolicyService {
  private readonly repository: RuntimeSafetyPolicyRepository;
  private readonly rateLimitCounterStore: RateLimitCounterStore;
  private readonly environment: RuntimeSafetyEnvironment;
  private readonly allowLocalPolicyFallbackOnUnavailable: boolean;

  /**
   * Creates a runtime safety policy service with explicit dependencies.
   */
  constructor(dependencies: RuntimeSafetyPolicyServiceDependencies) {
    this.repository = dependencies.repository;
    this.rateLimitCounterStore = dependencies.rateLimitCounterStore;
    this.environment = dependencies.environment;
    this.allowLocalPolicyFallbackOnUnavailable =
      dependencies.allowLocalPolicyFallbackOnUnavailable ?? false;
  }

  /**
   * Evaluates emergency kill switches before consuming configured rate-limit
   * counters, returning only safe denial metadata.
   */
  async evaluate(input: EvaluateRuntimeSafetyPolicyInput): Promise<RuntimeSafetyDecision> {
    let sanitizedTarget: RuntimeSafetyTarget;

    try {
      sanitizedTarget = sanitizeRuntimeSafetyTarget(input.target);
    } catch {
      return {
        allowed: false,
        reason: 'runtime_safety_policy_unavailable',
        target: unavailableFallbackTarget,
      };
    }

    const target = safeDecisionTarget(sanitizedTarget);

    try {
      const repositoryInput = {
        requestId: input.requestId,
        target: sanitizedTarget,
      };

      const killSwitches = await this.repository.listActiveKillSwitches(repositoryInput);
      const validatedKillSwitches = killSwitches.map(validateKillSwitchRecord);
      const killSwitchDecision = evaluateKillSwitchDecision({
        target: sanitizedTarget,
        records: validatedKillSwitches,
      });

      if (!killSwitchDecision.allowed) {
        return {
          allowed: false,
          reason: 'emergency_kill_switch_active',
          target,
          killSwitchId: killSwitchDecision.killSwitchId,
          scope: killSwitchDecision.scope,
        };
      }

      const rules = await this.repository.listRateLimitRules(repositoryInput);
      const validatedRules = rules.map((rule) => configuredRateLimitRuleSchema.parse(rule));

      for (const rule of orderRulesByCumulativeScope(validatedRules, sanitizedTarget)) {
        const consumeResult = rateLimitConsumeResultSchema.parse(
          await this.rateLimitCounterStore.consume({
            policyId: rule.policyId,
            scopeKind: rule.scopeKind,
            scopeKey: rule.scopeKey,
            limit: rule.limit,
            windowSeconds: rule.windowSeconds,
            now: input.now,
            requestId: input.requestId,
            target: sanitizedTarget,
          }),
        );

        if (!consumeResult.allowed) {
          const denial: RuntimeSafetyDecision = {
            allowed: false,
            reason: 'rate_limit_exceeded',
            target,
            policyId: rule.policyId,
            scopeKind: rule.scopeKind,
          };

          return {
            ...denial,
            ...(consumeResult.retryAfterSeconds === undefined
              ? {}
              : { retryAfterSeconds: consumeResult.retryAfterSeconds }),
            ...(consumeResult.resetAt === undefined ? {} : { resetAt: consumeResult.resetAt }),
          };
        }
      }

      return { allowed: true };
    } catch {
      if (this.canUseLocalFallback()) {
        return { allowed: true };
      }

      return {
        allowed: false,
        reason: 'runtime_safety_policy_unavailable',
        target,
      };
    }
  }

  private canUseLocalFallback(): boolean {
    return (
      (this.environment === 'local' || this.environment === 'dev') &&
      this.allowLocalPolicyFallbackOnUnavailable
    );
  }
}

function sanitizeRuntimeSafetyTarget(target: RuntimeSafetyTarget): RuntimeSafetyTarget {
  return runtimeSafetyTargetSchema.parse({
    userId: target.userId,
    providerSlug: target.providerSlug,
    mcpServerSlug: target.mcpServerSlug,
    endpointId: target.endpointId,
    toolWireName: target.toolWireName,
    riskClass: target.riskClass,
  });
}

function validateKillSwitchRecord(record: KillSwitchRecord): KillSwitchRecord {
  const parsed = killSwitchRecordSchema.parse(record);

  return {
    id: parsed.id,
    scope: parsed.scope,
    providerSlug: parsed.providerSlug,
    active: parsed.active,
    reason: parsed.reason,
    ...(parsed.mcpServerSlug === undefined ? {} : { mcpServerSlug: parsed.mcpServerSlug }),
    ...(parsed.endpointId === undefined ? {} : { endpointId: parsed.endpointId }),
    ...(parsed.toolWireName === undefined ? {} : { toolWireName: parsed.toolWireName }),
  };
}

interface OrderedRateLimitRule extends ConfiguredRateLimitRule {
  readonly scopeKey: string;
}

function orderRulesByCumulativeScope(
  rules: readonly ConfiguredRateLimitRule[],
  target: RuntimeSafetyTarget,
): readonly OrderedRateLimitRule[] {
  const scopes = buildRateLimitScopes(target);
  const scopeOrder = new Map(scopes.map((scope, index) => [scope.kind, index]));
  const scopeKeys = new Map(scopes.map((scope) => [scope.kind, scope.key]));

  return rules
    .map((rule, index) => ({
      ...rule,
      index,
      scopeKey: scopeKeys.get(rule.scopeKind),
      order: scopeOrder.get(rule.scopeKind),
    }))
    .filter(
      (
        rule,
      ): rule is ConfiguredRateLimitRule & {
        readonly index: number;
        readonly scopeKey: string;
        readonly order: number;
      } => rule.scopeKey !== undefined && rule.order !== undefined,
    )
    .sort((left, right) => left.order - right.order || left.index - right.index)
    .map(({ index: _index, order: _order, ...rule }) => rule);
}

function safeDecisionTarget(target: RuntimeSafetyTarget): RuntimeSafetyDecisionTarget {
  return {
    providerSlug: target.providerSlug,
    mcpServerSlug: target.mcpServerSlug,
    endpointId: target.endpointId,
    toolWireName: target.toolWireName,
  };
}
