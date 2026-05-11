/**
 * Supported cumulative rate-limit scope levels for runtime tool calls.
 */
export type RateLimitScopeKind =
  | 'user'
  | 'user_provider'
  | 'user_provider_mcp'
  | 'user_provider_mcp_endpoint'
  | 'user_provider_mcp_tool';

/**
 * A concrete rate-limit scope key that can be evaluated by an infrastructure
 * rate limiter.
 */
export interface RateLimitScope {
  /** The semantic level represented by the scope key. */
  kind: RateLimitScopeKind;
  /** Stable, payload-free identifier for this rate-limit bucket. */
  key: string;
}

/**
 * Runtime target identifiers used to derive cumulative rate-limit scopes.
 */
export interface RateLimitScopeTarget {
  /** Pine Connect user identifier. */
  userId: string;
  /** Provider registry slug. */
  providerSlug: string;
  /** MCP server registry slug. */
  mcpServerSlug: string;
  /** Provider endpoint identifier. */
  endpointId: string;
  /** Tool registry slug. */
  toolSlug: string;
}

/**
 * Numeric rate-limit rule supplied by runtime configuration.
 */
export interface RateLimitRule {
  /** Maximum allowed attempts within the configured window. */
  limit: number;
  /** Rolling or fixed window length in seconds, as interpreted by the caller. */
  windowSeconds: number;
}

/**
 * Runtime risk classes used to select configured rate-limit rules.
 */
export type RiskClass = 'readonly' | 'write' | 'high_risk' | 'restricted' | 'unknown';

/**
 * Caller-provided risk defaults. The restricted class may intentionally reuse
 * the unknown fallback when callers have not configured a separate rule yet.
 */
export type RiskRateLimitDefaults = Record<Exclude<RiskClass, 'restricted'>, RateLimitRule> &
  Partial<Record<'restricted', RateLimitRule>>;

/**
 * Input for resolving a configured rate-limit policy by runtime risk class.
 */
export interface ResolveRiskRateLimitPolicyInput {
  /** Runtime environment name from caller configuration. */
  environment: string;
  /** Risk class assigned by registry or permission policy. */
  riskClass: RiskClass;
  /** Caller-provided defaults; this module does not define production numbers. */
  configuredDefaults: RiskRateLimitDefaults;
}

/**
 * Builds cumulative, payload-free rate-limit scopes from broadest to most
 * specific target level.
 */
export function buildRateLimitScopes(target: RateLimitScopeTarget): RateLimitScope[] {
  const userKey = `user:${target.userId}`;
  const providerKey = `${userKey}:provider:${target.providerSlug}`;
  const mcpKey = `${providerKey}:mcp:${target.mcpServerSlug}`;

  return [
    { kind: 'user', key: userKey },
    { kind: 'user_provider', key: providerKey },
    { kind: 'user_provider_mcp', key: mcpKey },
    {
      kind: 'user_provider_mcp_endpoint',
      key: `${mcpKey}:endpoint:${target.endpointId}`,
    },
    {
      kind: 'user_provider_mcp_tool',
      key: `${mcpKey}:tool:${target.toolSlug}`,
    },
  ];
}

/**
 * Resolves the caller-configured rate-limit rule for a risk class without
 * hardcoding any runtime defaults in domain code.
 */
export function resolveRiskRateLimitPolicy(
  input: ResolveRiskRateLimitPolicyInput,
): RateLimitRule {
  if (input.riskClass === 'restricted') {
    return input.configuredDefaults.restricted ?? input.configuredDefaults.unknown;
  }

  return input.configuredDefaults[input.riskClass];
}
