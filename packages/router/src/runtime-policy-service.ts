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
  type ProviderRecord,
  type RegistryRepository,
  evaluateProductionEndpointGuardrail,
  wireNameSchema,
} from '@pine-connect/registry';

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
}

type ResolvedRegistryRecord = NonNullable<
  Awaited<ReturnType<RegistryRepository['getMcpServerWithTools']>>
>;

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

  constructor(options: RuntimePolicyServiceOptions) {
    this.config = options.config;
    this.registryRepository = options.registryRepository;
    this.connectionRepository = options.connectionRepository;
    this.permissionRepository = options.permissionRepository;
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
    };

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

const deny = (
  reason: RuntimeDenialReason,
  safeTarget?: RuntimeSafeTarget,
): RuntimePolicyDecision => ({
  allowed: false,
  reason,
  ...(safeTarget === undefined ? {} : { safeTarget }),
});
