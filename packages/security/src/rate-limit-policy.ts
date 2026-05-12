import { z } from 'zod';

const rateLimitScopeKinds = [
  'user',
  'user_provider',
  'user_provider_mcp',
  'user_provider_mcp_endpoint',
  'user_provider_mcp_tool',
] as const;
const riskClasses = ['low', 'medium', 'high', 'restricted', 'unknown'] as const;
const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[A-Za-z0-9_-]+$/u);

/**
 * Zod schema for supported cumulative rate-limit scope levels.
 */
export const rateLimitScopeKindSchema = z.enum(rateLimitScopeKinds);

/**
 * Zod schema for registry-aligned runtime risk classes.
 */
export const riskClassSchema = z.enum(riskClasses);

/**
 * Zod schema for caller-provided numeric rate-limit rules.
 */
export const rateLimitRuleSchema = z
  .object({
    limit: z.number().int().positive(),
    windowSeconds: z.number().int().positive(),
  })
  .strict();

/**
 * Zod schema for concrete rate-limit scope keys.
 */
export const rateLimitScopeSchema = z
  .object({
    kind: rateLimitScopeKindSchema,
    key: z.string().trim().min(1).max(1000),
  })
  .strict();

/**
 * Zod schema for safe runtime identifiers used to derive rate-limit scopes.
 */
export const rateLimitScopeTargetSchema = z
  .object({
    userId: identifierSchema,
    providerSlug: identifierSchema,
    mcpServerSlug: identifierSchema,
    endpointId: identifierSchema,
    toolWireName: z
      .string()
      .trim()
      .min(3)
      .max(240)
      .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u),
  })
  .strict();

/**
 * Supported cumulative rate-limit scope levels for runtime tool calls.
 */
export type RateLimitScopeKind = z.infer<typeof rateLimitScopeKindSchema>;

/**
 * A concrete rate-limit scope key that can be evaluated by an infrastructure
 * rate limiter.
 */
export interface RateLimitScope {
  /** The semantic level represented by the scope key. */
  readonly kind: RateLimitScopeKind;
  /** Stable, payload-free identifier for this rate-limit bucket. */
  readonly key: string;
}

/**
 * Runtime target identifiers used to derive cumulative rate-limit scopes.
 */
export interface RateLimitScopeTarget {
  /** Pine Connect user identifier. */
  readonly userId: string;
  /** Provider registry slug. */
  readonly providerSlug: string;
  /** MCP server registry slug. */
  readonly mcpServerSlug: string;
  /** Provider endpoint identifier. */
  readonly endpointId: string;
  /** Registry tool wire name used by router runtime calls. */
  readonly toolWireName: string;
}

/**
 * Numeric rate-limit rule supplied by runtime configuration.
 */
export interface RateLimitRule {
  /** Maximum allowed attempts within the configured window. */
  readonly limit: number;
  /** Rolling or fixed window length in seconds, as interpreted by the caller. */
  readonly windowSeconds: number;
}

/**
 * Runtime risk classes aligned to registry tool risk levels, with an unknown
 * fallback for missing or unrecognized metadata.
 */
export type RiskClass = z.infer<typeof riskClassSchema>;

/**
 * Caller-provided risk defaults. This module does not define production
 * numeric defaults.
 */
export type RiskRateLimitDefaults = Readonly<Record<RiskClass, RateLimitRule>>;

/**
 * Input for resolving a configured rate-limit policy by runtime risk class.
 */
export interface ResolveRiskRateLimitPolicyInput {
  /** Risk class assigned by registry or permission policy. */
  readonly riskClass: RiskClass;
  /** Caller-provided defaults; this module does not define production numbers. */
  readonly configuredDefaults: RiskRateLimitDefaults;
}

/**
 * Builds cumulative, payload-free rate-limit scopes from broadest to most
 * specific target level.
 */
export function buildRateLimitScopes(target: RateLimitScopeTarget): readonly RateLimitScope[] {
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
      key: `${mcpKey}:tool:${target.toolWireName}`,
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
  return input.configuredDefaults[input.riskClass];
}
