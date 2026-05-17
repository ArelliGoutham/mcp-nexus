import type { UserConnection, UserConnectionRepository } from '@pine-connect/connections';
import {
  resolveScopedEffectiveToolPermission,
  type UserToolPermissionRepository,
} from '@pine-connect/permissions';
import {
  type AuthBoundary,
  type McpEndpointRecord,
  type McpServerRecord,
  type McpToolRecord,
  type OrganizationMarketplacePolicyDecision,
  type OrganizationMarketplacePolicyRules,
  type OrganizationMarketplaceRiskClass,
  type ProviderRecord,
  type RegistryRepository,
  evaluateOrganizationMarketplacePolicy,
  evaluateProductionEndpointGuardrail,
  wireNameSchema,
} from '@pine-connect/registry';
import {
  runtimeSafetyDecisionSchema,
  type RuntimeSafetyDecision,
  type RuntimeSafetyTarget,
} from '@pine-connect/security';

import type { RuntimeDenialReason } from './router-schemas.js';

/**
 * Runtime policy configuration used for environment-specific tool-call decisions.
 */
export interface RuntimePolicyConfig {
  /** Pine Connect runtime environment used to select active MCP endpoints and connections. */
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  /** Allows unauthenticated MCP endpoints when true, intended for local controlled fixtures. */
  readonly allowNoAuthMcp: boolean;
}

/**
 * Authenticated request context for one external MCP tool call.
 */
export interface RuntimeToolCallContext {
  /** Request correlation ID propagated from the inbound gateway request. */
  readonly requestId: string;
  /** Authenticated Pine Connect user making the tool call. */
  readonly user: { readonly id: string; readonly roles: readonly string[] };
  /** External MCP tool wire name requested by the client. */
  readonly toolName: string;
}

/**
 * Safe target metadata that can be attached to denied runtime policy decisions.
 */
export interface RuntimeSafeTarget {
  /** Provider registry ID when resolved. */
  readonly providerId?: string;
  /** Provider registry slug when resolved. */
  readonly providerSlug?: string;
  /** MCP server registry ID when resolved. */
  readonly mcpServerId?: string;
  /** MCP server registry slug when resolved. */
  readonly mcpServerSlug?: string;
  /** MCP endpoint registry ID when selected. */
  readonly endpointId?: string;
  /** Requested or resolved external MCP tool wire name. */
  readonly toolWireName: string;
  /** Registry auth boundary used for connection and permission lookup when resolved. */
  readonly authBoundary?: AuthBoundary;
  /** Provider scopes required by the resolved tool, never token material. */
  readonly requiredScopes?: readonly string[];
  /** Registry-derived runtime safety risk class. */
  readonly riskClass?: RuntimeSafetyTarget['riskClass'];
  /** Runtime safety kill-switch ID when a kill switch denies the call. */
  readonly killSwitchId?: string;
  /** Runtime safety kill-switch scope when a kill switch denies the call. */
  readonly scope?: 'provider' | 'mcp_server' | 'endpoint' | 'tool';
  /** Runtime safety rate-limit policy ID when a rate limit denies the call. */
  readonly policyId?: string;
  /** Runtime safety rate-limit scope when a rate limit denies the call. */
  readonly scopeKind?:
    | 'user'
    | 'user_provider'
    | 'user_provider_mcp'
    | 'user_provider_mcp_endpoint'
    | 'user_provider_mcp_tool';
  /** Seconds until retry when supplied by runtime safety rate-limit policy. */
  readonly retryAfterSeconds?: number;
  /** Safe organization ID when organization policy is resolved. */
  readonly organizationId?: string;
  /** Safe organization slug when organization policy is resolved. */
  readonly organizationSlug?: string;
  /** Fine-grained safe organization policy reason. */
  readonly organizationPolicyReason?: Exclude<
    OrganizationMarketplacePolicyDecision,
    { readonly allowed: true }
  >['reason'];
}

/**
 * Fully resolved runtime target for an allowed external MCP tool call.
 */
export interface RuntimeResolvedTarget {
  /** Active provider registry record that owns the MCP server. */
  readonly provider: ProviderRecord;
  /** Active MCP server registry record that owns the tool. */
  readonly server: McpServerRecord;
  /** Active endpoint selected for the configured runtime environment. */
  readonly activeEndpoint: McpEndpointRecord;
  /** Active visible MCP tool resolved by wire name. */
  readonly tool: McpToolRecord;
  /** Current active user connection for the selected auth boundary. */
  readonly connection: UserConnection;
  /** Auth boundary selected by the registry MCP server. */
  readonly authBoundary: AuthBoundary;
  /** Provider scopes required by the resolved tool. */
  readonly requiredScopes: readonly string[];
}

/**
 * Runtime policy allow or deny decision for one external MCP tool call.
 */
export type RuntimePolicyDecision =
  | {
      readonly allowed: true;
      readonly reason: 'runtime_policy_allowed';
      readonly target: RuntimeResolvedTarget;
    }
  | {
      readonly allowed: false;
      readonly reason: RuntimeDenialReason;
      readonly safeTarget?: RuntimeSafeTarget;
    };

/**
 * Already-resolved target metadata used for non-consuming runtime tool visibility decisions.
 */
export interface RuntimeVisibleToolTarget {
  /** Active provider registry record that owns the MCP server. */
  readonly provider: ProviderRecord;
  /** Active MCP server registry record that owns the tool. */
  readonly server: McpServerRecord;
  /** Marketplace category slug for organization policy matching. */
  readonly categorySlug: string | null;
  /** Active endpoint selected for the configured runtime environment. */
  readonly activeEndpoint: McpEndpointRecord;
  /** Active visible MCP tool being considered for listing. */
  readonly tool: McpToolRecord;
}

/**
 * Authenticated request context for one external MCP tool listing decision.
 */
export interface RuntimeToolVisibilityContext {
  /** Request correlation ID propagated from the inbound gateway request. */
  readonly requestId: string;
  /** Authenticated Pine Connect user listing runtime tools. */
  readonly user: { readonly id: string; readonly roles: readonly string[] };
  /** Already-resolved provider/server/endpoint/tool target metadata. */
  readonly target: RuntimeVisibleToolTarget;
  /** Request-scoped organization policy resolution, shared across tools/list candidates. */
  readonly organizationPolicyResolution?: RuntimeOrganizationPolicyResolution;
}

/**
 * Runtime policy allow or deny decision for listing one external MCP tool.
 */
export type RuntimeToolVisibilityDecision =
  | {
      readonly allowed: true;
      readonly reason: 'runtime_policy_visible';
    }
  | {
      readonly allowed: false;
      readonly reason: RuntimeDenialReason;
      readonly safeTarget?: RuntimeSafeTarget;
    };

/**
 * Narrow runtime safety evaluator port supplied by composition wiring.
 */
export interface RuntimeSafetyEvaluator {
  /**
   * Evaluates kill switches and rate limits for a resolved runtime target.
   */
  evaluate(input: {
    readonly requestId: string;
    readonly now: Date;
    readonly target: RuntimeSafetyTarget;
  }): Promise<RuntimeSafetyDecision>;
}

/**
 * Resolver for active organization marketplace policy used by runtime decisions.
 */
export interface RuntimeOrganizationPolicyResolver {
  /**
   * Resolves the caller's active organization policy for the runtime environment.
   */
  resolveForUser(input: {
    readonly userId: string;
    readonly environment: RuntimePolicyConfig['environment'];
  }): Promise<{
    readonly organization: {
      readonly id: string;
      readonly slug: string;
    };
    readonly policy: OrganizationMarketplacePolicyRules | null;
  } | null>;
}

export interface RuntimeResolvedOrganizationPolicy {
  readonly organization: {
    readonly id: string;
    readonly slug: string;
  };
  readonly policy: OrganizationMarketplacePolicyRules | null;
}

export type RuntimeOrganizationPolicyResolution =
  | {
      readonly status: 'resolved';
      readonly resolved: RuntimeResolvedOrganizationPolicy | null;
    }
  | {
      readonly status: 'unavailable';
    };

/**
 * Clock function injected into runtime policy services for deterministic safety checks.
 */
export type RuntimePolicyClock = () => Date;

/**
 * Dependencies required by RuntimePolicyService.
 */
export interface RuntimePolicyServiceOptions {
  /** Static runtime policy configuration. */
  readonly config: RuntimePolicyConfig;
  /** Registry repository used to resolve provider, MCP server, endpoint, and tool metadata. */
  readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'>;
  /** Connection repository used to resolve the user's current provider or MCP-server connection. */
  readonly connectionRepository: Pick<UserConnectionRepository, 'findCurrentConnection'>;
  /** Permission repository used to resolve active explicit per-tool runtime permission. */
  readonly permissionRepository: Pick<UserToolPermissionRepository, 'findActivePermission'>;
  /** Runtime safety evaluator used for kill switches and rate limits before any allow decision. */
  readonly runtimeSafetyEvaluator: RuntimeSafetyEvaluator;
  /** Organization marketplace policy resolver used before token or provider access. */
  readonly organizationPolicyResolver?: RuntimeOrganizationPolicyResolver;
  /** Clock used for deterministic runtime safety evaluation timestamps. */
  readonly now?: RuntimePolicyClock;
}

type ResolvedRegistryRecord = NonNullable<
  Awaited<ReturnType<RegistryRepository['getMcpServerWithTools']>>
>;
type ParsedRuntimeSafetyDecision = ReturnType<(typeof runtimeSafetyDecisionSchema)['parse']>;

interface ConnectorSlugCandidate {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

const maxConnectorSlugCandidates = 512;

/**
 * Resolves and enforces runtime policy before an external MCP tool call is routed.
 */
export class RuntimePolicyService {
  private readonly config: RuntimePolicyConfig;
  private readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'>;
  private readonly connectionRepository: Pick<UserConnectionRepository, 'findCurrentConnection'>;
  private readonly permissionRepository: Pick<UserToolPermissionRepository, 'findActivePermission'>;
  private readonly runtimeSafetyEvaluator: RuntimeSafetyEvaluator | undefined;
  private readonly organizationPolicyResolver: RuntimeOrganizationPolicyResolver | undefined;
  private readonly now: RuntimePolicyClock;

  constructor(options: RuntimePolicyServiceOptions) {
    this.config = options.config;
    this.registryRepository = options.registryRepository;
    this.connectionRepository = options.connectionRepository;
    this.permissionRepository = options.permissionRepository;
    this.runtimeSafetyEvaluator = options.runtimeSafetyEvaluator;
    this.organizationPolicyResolver = options.organizationPolicyResolver;
    this.now = options.now ?? (() => new Date());
  }

  /**
   * Resolves organization policy once for request-scoped runtime list decisions.
   */
  async resolveOrganizationPolicyForUser(input: {
    readonly userId: string;
  }): Promise<RuntimeOrganizationPolicyResolution> {
    if (this.organizationPolicyResolver === undefined) {
      return { status: 'unavailable' };
    }

    try {
      return {
        status: 'resolved',
        resolved: await this.organizationPolicyResolver.resolveForUser({
          userId: input.userId,
          environment: this.config.environment,
        }),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Decides whether an external MCP tool call can be routed for the authenticated user.
   *
   * @param context - Runtime request and tool-call context.
   * @returns A safe allow or deny decision with deterministic reason codes.
   */
  async decide(context: RuntimeToolCallContext): Promise<RuntimePolicyDecision> {
    const parsedToolName = parseRuntimeToolName(context.toolName);

    if (parsedToolName === null) {
      return deny('unknown_tool', { toolWireName: context.toolName });
    }

    const registryRecord = await this.resolveRegistryRecord(
      parsedToolName.connectorSlug,
      context.toolName,
    );

    if (registryRecord === null) {
      return deny('unknown_tool', { toolWireName: context.toolName });
    }

    const safeTarget = toSafeTarget(registryRecord, context.toolName);

    if (registryRecord.provider.status !== 'active') {
      return deny('provider_disabled', safeTarget);
    }

    if (registryRecord.server.status !== 'active') {
      return deny('mcp_server_disabled', safeTarget);
    }

    const activeEndpoint = registryRecord.endpoints.find(
      (endpoint) =>
        endpoint.environment === this.config.environment && endpoint.status === 'active',
    );

    if (activeEndpoint === undefined) {
      return deny('endpoint_unavailable', safeTarget);
    }

    const tool = registryRecord.tools.find(
      (candidate) =>
        candidate.wireName === context.toolName &&
        candidate.status === 'active' &&
        candidate.defaultVisibility === 'visible',
    );

    if (tool === undefined) {
      const disabledTool = registryRecord.tools.find(
        (candidate) => candidate.wireName === context.toolName,
      );

      return deny(disabledTool === undefined ? 'tool_not_registered' : 'tool_disabled', {
        ...safeTarget,
        endpointId: activeEndpoint.id,
      });
    }

    const resolvedSafeTarget = {
      ...safeTarget,
      endpointId: activeEndpoint.id,
      requiredScopes: tool.requiredScopes,
      riskClass: riskClassFromToolRiskLevel(tool.riskLevel),
    };

    const organizationPolicyDecision = await this.evaluateOrganizationPolicy({
      context,
      registryRecord,
      resolvedSafeTarget,
    });

    if (organizationPolicyDecision !== null) {
      return organizationPolicyDecision;
    }

    const productionGuardrailViolation = evaluateProductionEndpointGuardrail({
      providerSlug: registryRecord.provider.slug,
      mcpServerSlug: registryRecord.server.slug,
      endpointId: activeEndpoint.id,
      environment: activeEndpoint.environment,
      authType: activeEndpoint.authType,
      status: activeEndpoint.status,
    });

    if (productionGuardrailViolation !== null) {
      return deny('no_auth_mcp_blocked', resolvedSafeTarget);
    }

    if (activeEndpoint.authType === 'none' && !this.config.allowNoAuthMcp) {
      return deny('no_auth_mcp_blocked', resolvedSafeTarget);
    }

    const authBoundary = registryRecord.server.authBoundary;
    const connection = await this.connectionRepository.findCurrentConnection({
      userId: context.user.id,
      providerId: registryRecord.provider.id,
      mcpServerId: authBoundary === 'provider' ? null : registryRecord.server.id,
      authBoundary,
      environment: this.config.environment,
    });

    if (connection === null) {
      return deny('missing_connection', resolvedSafeTarget);
    }

    if (connection.status !== 'active') {
      return deny('inactive_connection', resolvedSafeTarget);
    }

    const explicitPermission = await this.permissionRepository.findActivePermission({
      userId: context.user.id,
      mcpToolId: tool.id,
    });
    const permission = resolveScopedEffectiveToolPermission({
      connectionStatus: connection.status,
      defaultPermission: tool.defaultPermission,
      explicitPermission: explicitPermission?.permission ?? null,
      connectionScopes: connection.scopes,
      requiredScopes: tool.requiredScopes,
    });

    if (permission.source === 'missing_required_scope') {
      return deny('missing_required_scope', resolvedSafeTarget);
    }

    if (permission.permission !== 'allow') {
      return deny('permission_not_granted', resolvedSafeTarget);
    }

    const safetyDecision = await this.evaluateRuntimeSafety({
      context,
      registryRecord,
      activeEndpoint,
      tool,
      riskClass: resolvedSafeTarget.riskClass,
      resolvedSafeTarget,
    });

    if (safetyDecision !== null) {
      return safetyDecision;
    }

    return {
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        provider: registryRecord.provider,
        server: registryRecord.server,
        activeEndpoint,
        tool,
        connection,
        authBoundary,
        requiredScopes: tool.requiredScopes,
      },
    };
  }

  /**
   * Decides whether an already-resolved external MCP tool is safe to expose in tools/list.
   *
   * This path intentionally avoids runtime safety rate-limit evaluation. The call path still
   * enforces runtime safety immediately before provider access.
   */
  async decideListVisibleTool(
    context: RuntimeToolVisibilityContext,
  ): Promise<RuntimeToolVisibilityDecision> {
    const registryRecord: ResolvedRegistryRecord = {
      provider: context.target.provider,
      server: context.target.server,
      categorySlug: context.target.categorySlug,
      endpoints: [context.target.activeEndpoint],
      tools: [context.target.tool],
    };
    const safeTarget = toSafeTarget(registryRecord, context.target.tool.wireName);

    if (registryRecord.provider.status !== 'active') {
      return deny('provider_disabled', safeTarget);
    }

    if (registryRecord.server.status !== 'active') {
      return deny('mcp_server_disabled', safeTarget);
    }

    const activeEndpoint =
      context.target.activeEndpoint.environment === this.config.environment &&
      context.target.activeEndpoint.status === 'active'
        ? context.target.activeEndpoint
        : undefined;

    if (activeEndpoint === undefined) {
      return deny('endpoint_unavailable', safeTarget);
    }

    const tool = context.target.tool;
    if (tool.status !== 'active' || tool.defaultVisibility !== 'visible') {
      return deny('tool_disabled', {
        ...safeTarget,
        endpointId: activeEndpoint.id,
      });
    }

    const resolvedSafeTarget = {
      ...safeTarget,
      endpointId: activeEndpoint.id,
      requiredScopes: tool.requiredScopes,
      riskClass: riskClassFromToolRiskLevel(tool.riskLevel),
    };

    const organizationPolicyInput = {
      context: {
        requestId: context.requestId,
        user: context.user,
        toolName: tool.wireName,
      },
      registryRecord,
      resolvedSafeTarget,
      ...(context.organizationPolicyResolution === undefined
        ? {}
        : { resolvedOrganizationPolicy: context.organizationPolicyResolution }),
    };

    const organizationPolicyDecision = await this.evaluateOrganizationPolicy(organizationPolicyInput);

    if (organizationPolicyDecision !== null) {
      return organizationPolicyDecision;
    }

    const productionGuardrailViolation = evaluateProductionEndpointGuardrail({
      providerSlug: registryRecord.provider.slug,
      mcpServerSlug: registryRecord.server.slug,
      endpointId: activeEndpoint.id,
      environment: activeEndpoint.environment,
      authType: activeEndpoint.authType,
      status: activeEndpoint.status,
    });

    if (productionGuardrailViolation !== null) {
      return deny('no_auth_mcp_blocked', resolvedSafeTarget);
    }

    if (activeEndpoint.authType === 'none' && !this.config.allowNoAuthMcp) {
      return deny('no_auth_mcp_blocked', resolvedSafeTarget);
    }

    return {
      allowed: true,
      reason: 'runtime_policy_visible',
    };
  }

  private async evaluateRuntimeSafety(input: {
    readonly context: RuntimeToolCallContext;
    readonly registryRecord: ResolvedRegistryRecord;
    readonly activeEndpoint: McpEndpointRecord;
    readonly tool: McpToolRecord;
    readonly riskClass: RuntimeSafetyTarget['riskClass'];
    readonly resolvedSafeTarget: RuntimeSafeTarget;
  }): Promise<Extract<RuntimePolicyDecision, { readonly allowed: false }> | null> {
    if (this.runtimeSafetyEvaluator === undefined) {
      return deny('runtime_safety_policy_unavailable', input.resolvedSafeTarget);
    }

    const target: RuntimeSafetyTarget = {
      userId: input.context.user.id,
      providerSlug: input.registryRecord.provider.slug,
      mcpServerSlug: input.registryRecord.server.slug,
      endpointId: input.activeEndpoint.id,
      toolWireName: input.tool.wireName,
      riskClass: input.riskClass,
    };

    let decision: ParsedRuntimeSafetyDecision;

    try {
      const rawDecision = await this.runtimeSafetyEvaluator.evaluate({
        requestId: input.context.requestId,
        now: this.now(),
        target,
      });
      decision = runtimeSafetyDecisionSchema.parse(rawDecision);
    } catch {
      return deny('runtime_safety_policy_unavailable', input.resolvedSafeTarget);
    }

    if (decision.allowed) {
      return null;
    }

    return deny(decision.reason, safetyDeniedSafeTarget(input.resolvedSafeTarget, decision));
  }

  private async evaluateOrganizationPolicy(input: {
    readonly context: RuntimeToolCallContext;
    readonly registryRecord: ResolvedRegistryRecord;
    readonly resolvedSafeTarget: RuntimeSafeTarget;
    readonly resolvedOrganizationPolicy?: RuntimeOrganizationPolicyResolution;
  }): Promise<Extract<RuntimePolicyDecision, { readonly allowed: false }> | null> {
    const organizationPolicyResolution =
      input.resolvedOrganizationPolicy ??
      (await this.resolveOrganizationPolicyForUser({ userId: input.context.user.id }));

    if (organizationPolicyResolution.status === 'unavailable') {
      return deny('organization_policy_blocked', {
        ...input.resolvedSafeTarget,
        organizationPolicyReason: 'organization_policy_default_block',
      });
    }

    const resolvedPolicy = organizationPolicyResolution.resolved;

    if (resolvedPolicy === null) {
      return deny('organization_policy_blocked', {
        ...input.resolvedSafeTarget,
        organizationPolicyReason: 'organization_policy_default_block',
      });
    }

    if (resolvedPolicy.policy === null) {
      return deny('organization_policy_blocked', {
        ...input.resolvedSafeTarget,
        organizationId: resolvedPolicy.organization.id,
        organizationSlug: resolvedPolicy.organization.slug,
        organizationPolicyReason: 'organization_policy_default_block',
      });
    }

    const decision = evaluateOrganizationMarketplacePolicy({
      policy: toOrganizationPolicyRules(resolvedPolicy.policy),
      target: {
        providerSlug: input.registryRecord.provider.slug,
        mcpServerRef: `${input.registryRecord.provider.slug}/${input.registryRecord.server.slug}`,
        categorySlugs:
          input.registryRecord.categorySlug === null
            ? []
            : [input.registryRecord.categorySlug],
        riskClass: organizationRiskClassFromToolRiskLevel(
          input.registryRecord.tools.find(
            (tool) => tool.wireName === input.context.toolName,
          )?.riskLevel,
        ),
      },
    });

    if (decision.allowed) {
      return null;
    }

    return deny('organization_policy_blocked', {
      ...input.resolvedSafeTarget,
      organizationId: resolvedPolicy.organization.id,
      organizationSlug: resolvedPolicy.organization.slug,
      organizationPolicyReason: decision.reason,
    });
  }

  private async resolveRegistryRecord(
    connectorSlug: string,
    toolWireName: string,
  ): Promise<ResolvedRegistryRecord | null> {
    const candidates = connectorSlugCandidates(connectorSlug);

    if (candidates === null) {
      return null;
    }

    const owningRecordKeys = new Set<string>();
    let owningRecord: ResolvedRegistryRecord | null = null;

    for (const candidate of candidates) {
      const record = await this.registryRepository.getMcpServerWithTools(
        candidate.providerSlug,
        candidate.mcpServerSlug,
        { toolWireName },
      );

      if (record === null || !record.tools.some((tool) => tool.wireName === toolWireName)) {
        continue;
      }

      const recordKey = `${record.provider.id}:${record.server.id}`;

      if (owningRecordKeys.has(recordKey)) {
        continue;
      }

      owningRecordKeys.add(recordKey);

      if (owningRecord !== null) {
        return null;
      }

      owningRecord = record;
    }

    return owningRecord;
  }
}

const parseRuntimeToolName = (
  toolName: string,
): { readonly connectorSlug: string; readonly nativeToolName: string } | null => {
  const parsedWireName = wireNameSchema.safeParse(toolName);

  if (!parsedWireName.success || parsedWireName.data !== toolName) {
    return null;
  }

  const separatorIndex = toolName.indexOf('__');

  if (separatorIndex < 1) {
    return null;
  }

  const connectorSlug = toolName.slice(0, separatorIndex);
  const nativeToolName = toolName.slice(separatorIndex + 2);

  return { connectorSlug, nativeToolName };
};

const connectorSlugCandidates = (
  connectorSlug: string,
): readonly ConnectorSlugCandidate[] | null => {
  const slugParts = connectorSlug.split('_');

  if (connectorSlugCandidateCountExceedsLimit(slugParts.length)) {
    return null;
  }

  const candidates: ConnectorSlugCandidate[] = [];
  const seenCandidates = new Set<string>();

  for (
    let providerPartCount = slugParts.length - 1;
    providerPartCount >= 1;
    providerPartCount -= 1
  ) {
    const providerSlugVariants = slugVariants(slugParts.slice(0, providerPartCount));
    const mcpServerSlugVariants = slugVariants(slugParts.slice(providerPartCount));

    for (const providerSlug of providerSlugVariants) {
      for (const mcpServerSlug of mcpServerSlugVariants) {
        const candidateKey = `${providerSlug}/${mcpServerSlug}`;

        if (seenCandidates.has(candidateKey)) {
          continue;
        }

        seenCandidates.add(candidateKey);
        candidates.push({ providerSlug, mcpServerSlug });

        if (candidates.length > maxConnectorSlugCandidates) {
          return null;
        }
      }
    }
  }

  return candidates;
};

const connectorSlugCandidateCountExceedsLimit = (slugPartCount: number): boolean => {
  let candidateCount = 0;

  for (
    let providerPartCount = slugPartCount - 1;
    providerPartCount >= 1;
    providerPartCount -= 1
  ) {
    const providerSlugVariantCount = countSlugVariants(providerPartCount);
    const mcpServerSlugVariantCount = countSlugVariants(slugPartCount - providerPartCount);
    candidateCount += providerSlugVariantCount * mcpServerSlugVariantCount;

    if (candidateCount > maxConnectorSlugCandidates) {
      return true;
    }
  }

  return false;
};

const countSlugVariants = (slugPartCount: number): number => {
  let variantCount = 1;

  for (let index = 1; index < slugPartCount; index += 1) {
    variantCount *= 2;

    if (variantCount > maxConnectorSlugCandidates) {
      return variantCount;
    }
  }

  return variantCount;
};

const slugVariants = (slugParts: readonly string[]): readonly string[] => {
  let variants = [slugParts[0] ?? ''];

  for (const slugPart of slugParts.slice(1)) {
    variants = variants.flatMap((variant) => [
      `${variant}_${slugPart}`,
      `${variant}-${slugPart}`,
    ]);
  }

  return variants;
};

const toSafeTarget = (
  record: ResolvedRegistryRecord,
  toolWireName: string,
): RuntimeSafeTarget => ({
  providerId: record.provider.id,
  providerSlug: record.provider.slug,
  mcpServerId: record.server.id,
  mcpServerSlug: record.server.slug,
  toolWireName,
  authBoundary: record.server.authBoundary,
});

const riskClassFromToolRiskLevel = (
  riskLevel: McpToolRecord['riskLevel'],
): RuntimeSafetyTarget['riskClass'] => {
  switch (riskLevel) {
    case 'low':
    case 'medium':
    case 'high':
    case 'restricted':
      return riskLevel;
    default:
      return 'unknown';
  }
};

const organizationRiskClassFromToolRiskLevel = (
  riskLevel: McpToolRecord['riskLevel'] | undefined,
): OrganizationMarketplaceRiskClass => {
  switch (riskLevel) {
    case 'low':
    case 'medium':
    case 'high':
    case 'restricted':
      return riskLevel;
    default:
      return 'restricted';
  }
};

const toOrganizationPolicyRules = (
  policy: OrganizationMarketplacePolicyRules,
): OrganizationMarketplacePolicyRules => {
  const rules: OrganizationMarketplacePolicyRules = {
    defaultListingAvailability: policy.defaultListingAvailability,
  };

  return {
    ...rules,
    ...(policy.status === undefined ? {} : { status: policy.status }),
    ...(policy.allowedCategorySlugs === undefined
      ? {}
      : { allowedCategorySlugs: policy.allowedCategorySlugs }),
    ...(policy.blockedCategorySlugs === undefined
      ? {}
      : { blockedCategorySlugs: policy.blockedCategorySlugs }),
    ...(policy.allowedProviderSlugs === undefined
      ? {}
      : { allowedProviderSlugs: policy.allowedProviderSlugs }),
    ...(policy.blockedProviderSlugs === undefined
      ? {}
      : { blockedProviderSlugs: policy.blockedProviderSlugs }),
    ...(policy.allowedMcpServerRefs === undefined
      ? {}
      : { allowedMcpServerRefs: policy.allowedMcpServerRefs }),
    ...(policy.blockedMcpServerRefs === undefined
      ? {}
      : { blockedMcpServerRefs: policy.blockedMcpServerRefs }),
    ...(policy.allowedRiskClasses === undefined
      ? {}
      : { allowedRiskClasses: policy.allowedRiskClasses }),
    ...(policy.blockedRiskClasses === undefined
      ? {}
      : { blockedRiskClasses: policy.blockedRiskClasses }),
  };
};

const safetyDeniedSafeTarget = (
  resolvedSafeTarget: RuntimeSafeTarget,
  decision: Exclude<ParsedRuntimeSafetyDecision, { readonly allowed: true }>,
): RuntimeSafeTarget => {
  const endpointId = resolvedSafeTarget.endpointId ?? decision.target.endpointId;
  const safeTarget: RuntimeSafeTarget = {
    ...resolvedSafeTarget,
    providerSlug: resolvedSafeTarget.providerSlug ?? decision.target.providerSlug,
    mcpServerSlug: resolvedSafeTarget.mcpServerSlug ?? decision.target.mcpServerSlug,
    toolWireName: resolvedSafeTarget.toolWireName,
    ...(endpointId === undefined ? {} : { endpointId }),
  };

  if (decision.reason === 'emergency_kill_switch_active') {
    return {
      ...safeTarget,
      killSwitchId: decision.killSwitchId,
      scope: decision.scope,
    };
  }

  if (decision.reason === 'rate_limit_exceeded') {
    return {
      ...safeTarget,
      policyId: decision.policyId,
      scopeKind: decision.scopeKind,
      ...(decision.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: decision.retryAfterSeconds }),
    };
  }

  return safeTarget;
};

const deny = (
  reason: RuntimeDenialReason,
  safeTarget?: RuntimeSafeTarget,
): Extract<RuntimePolicyDecision, { readonly allowed: false }> => ({
  allowed: false,
  reason,
  ...(safeTarget === undefined ? {} : { safeTarget }),
});
