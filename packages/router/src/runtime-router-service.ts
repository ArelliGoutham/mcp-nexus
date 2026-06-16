import type { AuditEventWriter, JsonValue } from '@pine-connect/audit';
import type { UserConnection } from '@pine-connect/connections';
import type { EndpointEnvironment } from '@pine-connect/registry';
import {
  computeHighRiskConfirmationIntentDigest,
  stripConfirmationTokenFields,
  type HighRiskConfirmationService,
  type RiskClass,
} from '@pine-connect/security';

import { summarizeMaskedPayload } from './masking.js';
import type { ProviderMcpClient, ProviderMcpSafeError } from './provider-mcp-client.js';
import type { RuntimePolicyDecision, RuntimePolicyService } from './runtime-policy-service.js';
import type { RuntimeDenialReason } from './router-schemas.js';
import { scanForPromptInjection } from './prompt-injection-scanner.js';
import { scanForPii } from './pii-monitor.js';

interface TextContentItem {
  readonly type: 'text';
  readonly text: string;
}

interface NormalizeContext {
  readonly auditWriter: AuditEventWriter;
  readonly requestId: string;
  readonly actorUserId: string;
  readonly toolId: string;
  readonly environment: EndpointEnvironment;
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
 * Runtime high-risk confirmation policy used by the router after allow decisions.
 */
export interface RuntimeRouterHighRiskConfirmationPolicy {
  /** Whether confirmation enforcement is active. */
  readonly enabled: boolean;
  /** Risk levels that require a consumed confirmation before provider calls. */
  readonly requiredRiskLevels: readonly RiskClass[];
  /** UI base URL used to construct safe confirmation challenge links. */
  readonly baseUrl: string;
}

/**
 * Confirmation service port used at the router boundary.
 */
export type RuntimeRouterHighRiskConfirmationService = Pick<
  HighRiskConfirmationService,
  'createSession' | 'consumeConfirmation'
>;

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
  /** Optional high-risk confirmation service used before token/provider boundaries. */
  readonly confirmationService?: RuntimeRouterHighRiskConfirmationService;
  /** Optional high-risk confirmation enforcement policy. */
  readonly highRiskConfirmation?: RuntimeRouterHighRiskConfirmationPolicy;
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
  private readonly confirmationService: RuntimeRouterHighRiskConfirmationService | undefined;
  private readonly highRiskConfirmation: RuntimeRouterHighRiskConfirmationPolicy;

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
    this.confirmationService = options.confirmationService;
    this.highRiskConfirmation = options.highRiskConfirmation ?? {
      enabled: false,
      requiredRiskLevels: [],
      baseUrl: '',
    };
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
      if (decision.reason === 'organization_policy_blocked') {
        await this.writeOrganizationPolicyRuntimeDeniedAudit(input, decision);
      } else if (isRuntimeSafetyDenialReason(decision.reason)) {
        await this.writeRuntimeSafetyDeniedAudit(input, decision);
      } else {
        await this.writeDecisionAudit(input, decision, decision.reason);
      }

      return safeErrorResult(decision.reason);
    }

    const confirmationDecision = await this.enforceHighRiskConfirmation(input, decision);

    if (!confirmationDecision.allowed) {
      return confirmationDecision.result;
    }

    const providerArguments = confirmationDecision.providerArguments;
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
      arguments: providerArguments,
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
          ...payloadSummaryMetadata('argumentPayload', summarizeMaskedPayload(providerArguments)),
          ...payloadSummaryMetadata('providerResultPayload', summarizeMaskedPayload(providerResult.result)),
          durationMs: Math.max(0, this.now().getTime() - startedAt.getTime()),
        },
      });

      return normalizeProviderSuccess(providerResult.result, {
        auditWriter: this.auditWriter,
        requestId: input.requestId,
        actorUserId: input.user.id,
        toolId: decision.target.tool.id,
        environment: this.environment,
      });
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
        ...payloadSummaryMetadata('argumentPayload', summarizeMaskedPayload(providerArguments)),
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

  private async enforceHighRiskConfirmation(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: true }>,
  ): Promise<
    | { readonly allowed: true; readonly providerArguments: unknown }
    | { readonly allowed: false; readonly result: RuntimeRouterToolCallResult }
  > {
    if (
      !this.highRiskConfirmation.enabled ||
      !this.highRiskConfirmation.requiredRiskLevels.includes(decision.target.tool.riskLevel)
    ) {
      return { allowed: true, providerArguments: input.arguments };
    }

    const providerArguments = stripConfirmationTokenFields(input.arguments);

    if (this.confirmationService === undefined) {
      await this.writeConfirmationDeniedAudit(input, decision, 'confirmation_policy_unavailable');
      return { allowed: false, result: safeErrorResult('confirmation_policy_unavailable') };
    }

    const target = {
      userId: input.user.id,
      providerSlug: decision.target.provider.slug,
      mcpServerSlug: decision.target.server.slug,
      toolWireName: decision.target.tool.wireName,
      riskLevel: decision.target.tool.riskLevel,
    };
    const extractedToken = extractConfirmationToken(input.arguments);

    if (extractedToken.kind === 'malformed') {
      await this.writeConfirmationDeniedAudit(input, decision, 'confirmation_required', {
        confirmationRejectReason: 'malformed_confirmation_token',
      });
      return { allowed: false, result: safeErrorResult('confirmation_required') };
    }

    try {
      if (extractedToken.kind === 'missing') {
        const session = await this.confirmationService.createSession({
          ...target,
          requestArguments: providerArguments,
        });
        const confirmation = {
          url: confirmationUrl(this.highRiskConfirmation.baseUrl, session.sessionId),
          sessionId: session.sessionId,
          toolWireName: decision.target.tool.wireName,
          riskLevel: decision.target.tool.riskLevel,
          intentDigest: session.intentDigest,
          expiresAt: session.expiresAt.toISOString(),
        };

        await this.writeConfirmationDeniedAudit(input, decision, 'confirmation_required', {
          confirmationSessionId: session.sessionId,
          confirmationIntentDigest: session.intentDigest,
          confirmationExpiresAt: session.expiresAt.toISOString(),
        });

        return {
          allowed: false,
          result: safeErrorResult('confirmation_required', { confirmation }),
        };
      }

      const consumeResult = await this.confirmationService.consumeConfirmation({
        ...target,
        sessionId: extractedToken.sessionId,
        confirmationToken: extractedToken.confirmationToken,
        requestArguments: providerArguments,
      });

      if (!consumeResult.consumed) {
        await this.writeConfirmationDeniedAudit(input, decision, 'confirmation_required', {
          confirmationRejectReason: consumeResult.reason,
          confirmationIntentDigest: computeHighRiskConfirmationIntentDigest({
            ...target,
            requestArguments: providerArguments,
          }),
        });
        return { allowed: false, result: safeErrorResult('confirmation_required') };
      }
    } catch {
      await this.writeConfirmationDeniedAudit(input, decision, 'confirmation_policy_unavailable');
      return { allowed: false, result: safeErrorResult('confirmation_policy_unavailable') };
    }

    return { allowed: true, providerArguments };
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

  private async writeOrganizationPolicyRuntimeDeniedAudit(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: false }>,
  ): Promise<void> {
    const organizationId = decision.safeTarget?.organizationId ?? null;
    const organizationSlug = decision.safeTarget?.organizationSlug;
    const reason =
      decision.safeTarget?.organizationPolicyReason ?? 'organization_policy_default_block';

    await this.auditWriter.write({
      eventType: 'organization.marketplace_policy_runtime_denied',
      actorUserId: input.user.id,
      targetType: 'organization_marketplace_policy',
      targetId: organizationId,
      requestId: input.requestId,
      environment: this.environment,
      decision: 'deny',
      reason,
      metadata: {
        organizationId,
        organizationResolved: organizationId !== null,
        ...(organizationSlug === undefined ? {} : { organizationSlug }),
        environment: this.environment,
        decision: 'deny',
        reasonCode: reason,
        providerSlug: decision.safeTarget?.providerSlug ?? 'unknown',
        mcpServerSlug: decision.safeTarget?.mcpServerSlug ?? 'unknown',
        toolWireName: decision.safeTarget?.toolWireName ?? input.toolName,
        riskClass: organizationMarketplaceRiskClassMetadata(decision.safeTarget?.riskClass),
      },
    });
  }

  private async writeConfirmationDeniedAudit(
    input: RuntimeRouterToolCallInput,
    decision: Extract<RuntimePolicyDecision, { readonly allowed: true }>,
    reason: 'confirmation_required' | 'confirmation_policy_unavailable',
    metadata: Record<string, JsonValue> = {},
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
      metadata: {
        ...allowedTargetMetadata(decision),
        confirmationRiskLevel: decision.target.tool.riskLevel,
        ...metadata,
      },
    });
  }
}

interface ExtractedConfirmationToken {
  readonly sessionId: string;
  readonly confirmationToken: string;
}

type ConfirmationTokenExtraction =
  | { readonly kind: 'missing' }
  | { readonly kind: 'malformed' }
  | ({ readonly kind: 'present' } & ExtractedConfirmationToken);

const safeErrorResult = (
  reason: RuntimeDenialReason,
  options: {
    readonly reconnectUrl?: string;
    readonly confirmation?: {
      readonly url: string;
      readonly sessionId: string;
      readonly toolWireName: string;
      readonly riskLevel: RiskClass;
      readonly intentDigest: string;
      readonly expiresAt: string;
    };
  } = {},
): RuntimeRouterToolCallResult => {
  const error =
    reason === 'provider_reconnect_required'
      ? {
          code: reason,
          reason,
          ...(options.reconnectUrl === undefined ? {} : { reconnectUrl: options.reconnectUrl }),
        }
      : reason === 'confirmation_required'
        ? {
            code: reason,
            reason,
            ...(options.confirmation === undefined ? {} : { confirmation: options.confirmation }),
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

const normalizeProviderSuccess = (
  result: unknown,
  ctx: NormalizeContext,
): RuntimeRouterToolCallResult => {
  if (isObject(result) && Array.isArray(result.content)) {
    const scannedContent = (result.content as readonly TextContentItem[]).map(
      (item) => {
        if (item.type !== 'text') return item;

        // Prompt injection detection (OWASP LLM01)
        const injectionScan = scanForPromptInjection(item.text);
        if (injectionScan.detected) {
          void ctx.auditWriter.write({
            eventType: 'security.prompt_injection_detected',
            actorUserId: ctx.actorUserId,
            targetType: 'mcp_tool',
            targetId: ctx.toolId,
            requestId: ctx.requestId,
            environment: ctx.environment,
            decision: 'deny',
            reason: injectionScan.matchedCategory,
            metadata: {},
          });
          return { type: 'text' as const, text: injectionScan.safeReplacement };
        }

        // PII monitoring (OWASP LLM06) — observe only, do not redact
        const piiScan = scanForPii(item.text);
        if (piiScan.detected) {
          void ctx.auditWriter.write({
            eventType: 'security.pii_detected_in_tool_response',
            actorUserId: ctx.actorUserId,
            targetType: 'mcp_tool',
            targetId: ctx.toolId,
            requestId: ctx.requestId,
            environment: ctx.environment,
            decision: 'allow',
            reason: 'pii_observed',
            metadata: { piiCategories: [...piiScan.categories] },
          });
        }

        return item;
      },
    );

    return {
      content: scannedContent,
      ...(isObject(result) && 'structuredContent' in result
        ? { structuredContent: result['structuredContent'] }
        : {}),
    };
  }

  return {
    content: [{ type: 'text', text: 'Provider MCP call completed.' }],
    structuredContent: result,
  };
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const extractConfirmationToken = (argumentsValue: unknown): ConfirmationTokenExtraction => {
  if (!isObject(argumentsValue)) {
    return { kind: 'missing' };
  }

  for (const key of [
    '_pineConnectConfirmationToken',
    'pineConnectConfirmationToken',
    'confirmationToken',
  ]) {
    const value = argumentsValue[key];

    if (value === undefined) {
      continue;
    }

    if (isObject(value)) {
      const sessionId = value.sessionId;
      const confirmationToken = value.token ?? value.confirmationToken;

      if (typeof sessionId === 'string' && typeof confirmationToken === 'string') {
        return { kind: 'present', sessionId, confirmationToken };
      }
    }

    return { kind: 'malformed' };
  }

  return { kind: 'missing' };
};

const confirmationUrl = (baseUrl: string, sessionId: string): string =>
  `${baseUrl.replace(/\/+$/u, '')}/confirmations/${sessionId}`;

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

const organizationMarketplaceRiskClassMetadata = (
  riskClass: string | undefined,
): 'low' | 'medium' | 'high' | 'restricted' => {
  switch (riskClass) {
    case 'low':
    case 'medium':
    case 'high':
    case 'restricted':
      return riskClass;
    default:
      return 'restricted';
  }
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
  ...(decision.safeTarget?.providerSlug === undefined
    ? {}
    : { providerSlug: decision.safeTarget.providerSlug }),
  ...(decision.safeTarget?.mcpServerSlug === undefined
    ? {}
    : { mcpServerSlug: decision.safeTarget.mcpServerSlug }),
  ...(decision.safeTarget?.endpointId === undefined ? {} : { endpointId: decision.safeTarget.endpointId }),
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
