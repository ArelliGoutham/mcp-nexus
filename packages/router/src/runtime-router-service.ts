import type { AuditEventWriter, JsonValue } from '@pine-connect/audit';
import type { UserConnection } from '@pine-connect/connections';
import type { EndpointEnvironment } from '@pine-connect/registry';

import { summarizeMaskedPayload } from './masking.js';
import type { ProviderMcpClient, ProviderMcpSafeError } from './provider-mcp-client.js';
import type { RuntimePolicyDecision, RuntimePolicyService } from './runtime-policy-service.js';
import type { RuntimeDenialReason } from './router-schemas.js';

interface TextContentItem {
  readonly type: 'text';
  readonly text: string;
}

/**
 * Runtime router call context for one external MCP tool call.
 */
export interface RuntimeRouterToolCallInput {
  /** Request correlation ID propagated to policy, vault, provider, and audit boundaries. */
  readonly requestId: string;
  /** Authenticated Pine Connect user making the runtime call. */
  readonly user: { readonly id: string; readonly roles: readonly string[] };
  /** External MCP wire tool name requested by the client. */
  readonly toolName: string;
  /** Raw tool arguments supplied by the MCP client. */
  readonly arguments: unknown;
}

/**
 * Safe MCP-style runtime router result.
 */
export interface RuntimeRouterToolCallResult {
  /** Whether the result represents a safe tool-call error. */
  readonly isError?: boolean;
  /** Text content returned to the MCP client. */
  readonly content: readonly TextContentItem[];
  /** Optional structured content returned to the MCP client. */
  readonly structuredContent?: unknown;
}

/**
 * Backend-only provider token resolver port used by the runtime router.
 */
export interface ProviderTokenResolver {
  /**
   * Resolves a backend-only provider access token for one user connection, refreshing when needed.
   *
   * @param input - Request, actor, environment, connection, provider, server, and auth config context.
   * @returns Available raw access token or a safe unavailable reason with optional reconnect URL.
   */
  resolveProviderToken(input: {
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly actorUserId: string;
    readonly userConnection: UserConnection;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly authConfigRef: string | null;
  }): Promise<
    | { readonly available: true; readonly rawToken: string | null }
    | {
        readonly available: false;
        readonly reason:
          | 'missing_provider_token'
          | 'provider_token_expired'
          | 'provider_reconnect_required';
        readonly reconnectUrl?: string;
      }
  >;
}

/**
 * Clock function injected into runtime router services for deterministic audit metadata.
 */
export type RuntimeRouterClock = () => Date;

/**
 * Dependencies required by RuntimeRouterService.
 */
export interface RuntimeRouterServiceOptions {
  /** Runtime environment used for audit events and provider token resolution. */
  readonly environment: EndpointEnvironment;
  /** Policy service that performs registry, connection, scope, and permission decisions. */
  readonly runtimePolicyService: Pick<RuntimePolicyService, 'decide'>;
  /** Backend-only token resolver used for oauth2 provider endpoints. */
  readonly providerTokenResolver: ProviderTokenResolver;
  /** Provider MCP client used after policy and token checks pass. */
  readonly providerClient: ProviderMcpClient;
  /** Audit writer used for runtime decision and provider outcome events. */
  readonly auditWriter: AuditEventWriter;
  /** Clock used for deterministic duration metadata. */
  readonly now: RuntimeRouterClock;
}

/**
 * Orchestrates runtime policy, backend token reads, provider MCP calls, and safe audit events.
 */
export class RuntimeRouterService {
  private readonly environment: EndpointEnvironment;
  private readonly runtimePolicyService: Pick<RuntimePolicyService, 'decide'>;
  private readonly providerTokenResolver: ProviderTokenResolver;
  private readonly providerClient: ProviderMcpClient;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: RuntimeRouterClock;

  /**
   * Creates a runtime router service with replaceable policy, token resolver, provider, and audit ports.
   */
  constructor(options: RuntimeRouterServiceOptions) {
    this.environment = options.environment;
    this.runtimePolicyService = options.runtimePolicyService;
    this.providerTokenResolver = options.providerTokenResolver;
    this.providerClient = options.providerClient;
    this.auditWriter = options.auditWriter;
    this.now = options.now;
  }

  /**
   * Calls an external MCP tool after runtime policy and backend token checks.
   *
   * @param input - Runtime user, request, tool, and argument context.
   * @returns Provider MCP result or a safe MCP-style denial/error.
   */
  async callExternalTool(input: RuntimeRouterToolCallInput): Promise<RuntimeRouterToolCallResult> {
    const startedAt = this.now();
    const decision = await this.runtimePolicyService.decide({
      requestId: input.requestId,
      user: input.user,
      toolName: input.toolName,
    });

    if (!decision.allowed) {
      if (isRuntimeSafetyDenialReason(decision.reason)) {
        await this.writeRuntimeSafetyDeniedAudit(input, decision);
      } else {
        await this.writeDecisionAudit(input, decision, decision.reason);
      }

      return safeErrorResult(decision.reason);
    }

    const providerToken = await this.resolveProviderToken(input, decision);

    if (!providerToken.available) {
      await this.writeTokenDeniedAudit(input, decision, providerToken.reason);

      return safeErrorResult(
        providerToken.reason,
        providerToken.reconnectUrl === undefined ? {} : { reconnectUrl: providerToken.reconnectUrl },
      );
    }

    await this.writeDecisionAudit(input, decision, 'runtime_policy_allowed');

    const providerResult = await this.providerClient.callTool({
      endpointUrl: decision.target.activeEndpoint.endpointUrl,
      requestId: input.requestId,
      nativeToolName: decision.target.tool.name,
      arguments: input.arguments,
      providerToken: providerToken.rawToken,
    });

    if (providerResult.ok) {
      await this.auditWriter.write({
        eventType: 'mcp.tool_call_completed',
        actorUserId: input.user.id,
        targetType: 'mcp_tool',
        targetId: decision.target.tool.id,
        requestId: input.requestId,
        environment: this.environment,
        decision: 'allow',
        reason: 'provider_call_completed',
        metadata: {
          ...allowedTargetMetadata(decision),
          ...payloadSummaryMetadata('argumentPayload', summarizeMaskedPayload(input.arguments)),
          ...payloadSummaryMetadata('providerResultPayload', summarizeMaskedPayload(providerResult.result)),
          durationMs: Math.max(0, this.now().getTime() - startedAt.getTime()),
        },
      });

      return normalizeProviderSuccess(providerResult.result);
    }

    await this.auditWriter.write({
      eventType: 'mcp.tool_call_failed',
      actorUserId: input.user.id,
      targetType: 'mcp_tool',
      targetId: decision.target.tool.id,
      requestId: input.requestId,
      environment: this.environment,
      decision: 'error',
      reason: 'provider_call_failed',
      metadata: {
        ...allowedTargetMetadata(decision),
        ...payloadSummaryMetadata('argumentPayload', summarizeMaskedPayload(input.arguments)),
        upstreamFailureKind: providerResult.error.code,
        providerStatus: providerResult.error.status ?? null,
        providerRetryable: providerResult.error.retryable,
        providerAttempts: providerResult.error.attempts,
        durationMs: Math.max(0, this.now().getTime() - startedAt.getTime()),
      },
    });

    return providerFailureResult(providerResult.error);
  }

  private async resolveProviderToken(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: true }>,
  ): Promise<
    | { readonly available: true; readonly rawToken: string | null }
    | {
        readonly available: false;
        readonly reason:
          | 'missing_provider_token'
          | 'provider_token_expired'
          | 'provider_reconnect_required';
        readonly reconnectUrl?: string;
      }
  > {
    if (decision.target.activeEndpoint.authType === 'none') {
      return { available: true, rawToken: null };
    }

    return this.providerTokenResolver.resolveProviderToken({
      requestId: input.requestId,
      environment: this.environment,
      actorUserId: input.user.id,
      userConnection: decision.target.connection,
      providerSlug: decision.target.provider.slug,
      mcpServerSlug: decision.target.server.slug,
      authConfigRef: decision.target.activeEndpoint.authConfigRef,
    });
  }

  private async writeDecisionAudit(
    input: RuntimeRouterToolCallInput,
    decision: RuntimePolicyDecision,
    reason: string,
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: 'mcp.tool_call_decision',
      actorUserId: input.user.id,
      targetType: 'mcp_tool',
      targetId: decision.allowed ? decision.target.tool.id : decision.safeTarget?.mcpServerId ?? null,
      requestId: input.requestId,
      environment: this.environment,
      decision: decision.allowed ? 'allow' : 'deny',
      reason,
      metadata: decision.allowed ? allowedTargetMetadata(decision) : deniedTargetMetadata(input, decision),
    });
  }

  private async writeTokenDeniedAudit(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: true }>,
    reason: 'missing_provider_token' | 'provider_token_expired' | 'provider_reconnect_required',
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: 'mcp.tool_call_decision',
      actorUserId: input.user.id,
      targetType: 'mcp_tool',
      targetId: decision.target.tool.id,
      requestId: input.requestId,
      environment: this.environment,
      decision: 'deny',
      reason,
      metadata: allowedTargetMetadata(decision),
    });
  }

  private async writeRuntimeSafetyDeniedAudit(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: false }>,
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: runtimeSafetyAuditEventType(decision.reason),
      actorUserId: input.user.id,
      targetType: 'mcp_tool',
      targetId: decision.safeTarget?.mcpServerId ?? null,
      requestId: input.requestId,
      environment: this.environment,
      decision: 'deny',
      reason: decision.reason,
      metadata: deniedTargetMetadata(input, decision),
    });
  }
}

const safeErrorResult = (
  reason: RuntimeDenialReason,
  options: { readonly reconnectUrl?: string } = {},
): RuntimeRouterToolCallResult => {
  const error =
    reason === 'provider_reconnect_required'
      ? {
          code: reason,
          reason,
          ...(options.reconnectUrl === undefined ? {} : { reconnectUrl: options.reconnectUrl }),
        }
      : {
          code: reason,
          reason,
        };

  return {
    isError: true,
    content: [{ type: 'text', text: 'Pine Connect cannot route this tool call.' }],
    structuredContent: { error },
  };
};

const providerFailureResult = (error: ProviderMcpSafeError): RuntimeRouterToolCallResult => ({
  isError: true,
  content: [{ type: 'text', text: error.message }],
  structuredContent: {
    error: {
      code: 'provider_call_failed',
      reason: 'provider_call_failed',
      providerErrorCode: error.code,
      retryable: error.retryable,
    },
  },
});

const normalizeProviderSuccess = (result: unknown): RuntimeRouterToolCallResult => {
  if (isObject(result) && Array.isArray(result.content)) {
    return {
      content: result.content as readonly TextContentItem[],
      ...('structuredContent' in result ? { structuredContent: result.structuredContent } : {}),
    };
  }

  return {
    content: [{ type: 'text', text: 'Provider MCP call completed.' }],
    structuredContent: result,
  };
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const runtimeSafetyDenialReasons = new Set<RuntimeDenialReason>([
  'runtime_safety_policy_unavailable',
  'emergency_kill_switch_active',
  'rate_limit_exceeded',
]);

const isRuntimeSafetyDenialReason = (reason: RuntimeDenialReason): boolean =>
  runtimeSafetyDenialReasons.has(reason);

const runtimeSafetyAuditEventType = (
  reason: RuntimeDenialReason,
): 'runtime.kill_switch_denied' | 'runtime.rate_limit_denied' | 'runtime.tool_call_denied' => {
  if (reason === 'emergency_kill_switch_active') {
    return 'runtime.kill_switch_denied';
  }

  if (reason === 'rate_limit_exceeded') {
    return 'runtime.rate_limit_denied';
  }

  return 'runtime.tool_call_denied';
};

const allowedTargetMetadata = (
  decision: Extract<RuntimePolicyDecision, { readonly allowed: true }>,
): Record<string, JsonValue> => ({
  providerId: decision.target.provider.id,
  providerSlug: decision.target.provider.slug,
  mcpServerId: decision.target.server.id,
  mcpServerSlug: decision.target.server.slug,
  endpointId: decision.target.activeEndpoint.id,
  endpointAuthType: decision.target.activeEndpoint.authType,
  endpointTransport: decision.target.activeEndpoint.transport,
  toolWireName: decision.target.tool.wireName,
  authBoundary: decision.target.authBoundary,
  userConnectionId: decision.target.connection.id,
  requiredScopeCount: decision.target.requiredScopes.length,
});

const deniedTargetMetadata = (
  input: RuntimeRouterToolCallInput,
  decision: Extract<RuntimePolicyDecision, { readonly allowed: false }>,
): Record<string, JsonValue> => ({
  toolWireName: decision.safeTarget?.toolWireName ?? input.toolName,
  ...(decision.safeTarget?.providerId === undefined ? {} : { providerId: decision.safeTarget.providerId }),
  ...(decision.safeTarget?.providerSlug === undefined
    ? {}
    : { providerSlug: decision.safeTarget.providerSlug }),
  ...(decision.safeTarget?.mcpServerId === undefined
    ? {}
    : { mcpServerId: decision.safeTarget.mcpServerId }),
  ...(decision.safeTarget?.mcpServerSlug === undefined
    ? {}
    : { mcpServerSlug: decision.safeTarget.mcpServerSlug }),
  ...(decision.safeTarget?.endpointId === undefined ? {} : { endpointId: decision.safeTarget.endpointId }),
  ...(decision.safeTarget?.authBoundary === undefined
    ? {}
    : { authBoundary: decision.safeTarget.authBoundary }),
  ...(decision.safeTarget?.requiredScopes === undefined
    ? {}
    : { requiredScopeCount: decision.safeTarget.requiredScopes.length }),
  ...(decision.safeTarget?.riskClass === undefined ? {} : { riskClass: decision.safeTarget.riskClass }),
  ...(decision.safeTarget?.killSwitchId === undefined
    ? {}
    : { killSwitchId: decision.safeTarget.killSwitchId }),
  ...(decision.safeTarget?.scope === undefined ? {} : { scope: decision.safeTarget.scope }),
  ...(decision.safeTarget?.policyId === undefined ? {} : { policyId: decision.safeTarget.policyId }),
  ...(decision.safeTarget?.scopeKind === undefined
    ? {}
    : { scopeKind: decision.safeTarget.scopeKind }),
  ...(decision.safeTarget?.retryAfterSeconds === undefined
    ? {}
    : { retryAfterSeconds: decision.safeTarget.retryAfterSeconds }),
});

const payloadSummaryMetadata = (
  prefix: 'argumentPayload' | 'providerResultPayload',
  summary: ReturnType<typeof summarizeMaskedPayload>,
): Record<string, JsonValue> => ({
  [`${prefix}Kind`]: summary.kind,
});
