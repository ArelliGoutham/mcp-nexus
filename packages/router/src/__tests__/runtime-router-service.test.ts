import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type { UserConnection } from '@pine-connect/connections';
import type {
  McpEndpointRecord,
  McpServerRecord,
  McpToolRecord,
  ProviderRecord,
} from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';

import type { ProviderMcpClient } from '../provider-mcp-client.js';
import type { RuntimePolicyDecision } from '../runtime-policy-service.js';
import { RuntimeRouterService, type ProviderTokenResolver } from '../runtime-router-service.js';

const now = new Date('2026-05-07T00:00:00.000Z');

const provider: ProviderRecord = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'swiggy',
  displayName: 'Swiggy',
  description: null,
  status: 'active',
};

const server: McpServerRecord = {
  id: '22222222-2222-4222-8222-222222222222',
  providerId: provider.id,
  categoryId: null,
  slug: 'instamart',
  displayName: 'Swiggy Instamart',
  description: null,
  authBoundary: 'provider',
  status: 'active',
};

const oauthEndpoint: McpEndpointRecord = {
  id: '33333333-3333-4333-8333-333333333333',
  mcpServerId: server.id,
  environment: 'dev',
  endpointUrl: 'https://mcp.swiggy.example/instamart',
  transport: 'streamable_http',
  authType: 'oauth2',
  authConfigRef: 'provider-auth-config:swiggy',
  status: 'active',
};

const tool: McpToolRecord = {
  id: '44444444-4444-4444-8444-444444444444',
  mcpServerId: server.id,
  name: 'search_products',
  wireName: 'swiggy_instamart__search_products',
  displayName: 'Search products',
  description: null,
  inputSchema: { type: 'object' },
  outputSchema: { type: 'object' },
  requiredScopes: ['products.read'],
  riskLevel: 'low',
  defaultPermission: 'allow_after_connection',
  defaultVisibility: 'visible',
  status: 'active',
  discoveredAt: null,
};

const connection: UserConnection = {
  id: '55555555-5555-4555-8555-555555555555',
  userId: '66666666-6666-4666-8666-666666666666',
  providerId: provider.id,
  mcpServerId: null,
  authBoundary: 'provider',
  environment: 'dev',
  externalAccountRef: 'external-account-1',
  status: 'active',
  scopes: ['products.read'],
  connectedAt: now,
  createdAt: now,
  updatedAt: now,
  revokedAt: null,
};

type AllowedRuntimePolicyDecision = Extract<RuntimePolicyDecision, { readonly allowed: true }>;
type DeniedRuntimePolicyDecision = Extract<RuntimePolicyDecision, { readonly allowed: false }>;
type RuntimeSafetyDeniedReason = Extract<
  DeniedRuntimePolicyDecision['reason'],
  'runtime_safety_policy_unavailable' | 'emergency_kill_switch_active' | 'rate_limit_exceeded'
>;
type RuntimeSafetySafeTargetMetadata = Partial<NonNullable<DeniedRuntimePolicyDecision['safeTarget']>>;
type HighRiskConfirmationServicePort = ConstructorParameters<typeof RuntimeRouterService>[0]['confirmationService'];

const allowedDecision = (endpoint: McpEndpointRecord = oauthEndpoint): AllowedRuntimePolicyDecision => ({
  allowed: true,
  reason: 'runtime_policy_allowed',
  target: {
    provider,
    server,
    activeEndpoint: endpoint,
    tool,
    connection,
    authBoundary: 'provider',
    requiredScopes: tool.requiredScopes,
  },
});

const runtimeSafetyDeniedDecision = (
  reason: RuntimeSafetyDeniedReason,
  safetyMetadata: RuntimeSafetySafeTargetMetadata = {},
): DeniedRuntimePolicyDecision => ({
    allowed: false,
    reason,
    safeTarget: {
      providerId: provider.id,
      providerSlug: provider.slug,
      mcpServerId: server.id,
      mcpServerSlug: server.slug,
      endpointId: oauthEndpoint.id,
      toolWireName: tool.wireName,
      authBoundary: 'provider',
      requiredScopes: tool.requiredScopes,
      riskClass: tool.riskLevel,
      ...safetyMetadata,
    },
  });

class InMemoryAuditWriter implements AuditEventWriter {
  readonly events: AuditEvent[] = [];

  write(event: AuditEvent): Promise<void> {
    this.events.push(auditEventSchema.parse(event));
    return Promise.resolve();
  }
}

class RuntimeRouterHarness {
  policyDecision: RuntimePolicyDecision = allowedDecision();
  tokenResult: Awaited<ReturnType<ProviderTokenResolver['resolveProviderToken']>> = {
    available: true,
    rawToken: 'raw-provider-token',
  };
  readonly auditWriter = new InMemoryAuditWriter();
  readonly providerCallToolMock = vi
    .fn<ProviderMcpClient['callTool']>()
    .mockResolvedValue({ ok: true, result: { content: [{ type: 'text', text: 'ok' }] } });
  readonly resolveProviderTokenMock = vi
    .fn<ProviderTokenResolver['resolveProviderToken']>()
    .mockImplementation(() => Promise.resolve(this.tokenResult));
  readonly providerClient: ProviderMcpClient = {
    callTool: this.providerCallToolMock,
  };
  readonly policyService = {
    decide: vi.fn(() => Promise.resolve(this.policyDecision)),
  };
  readonly createConfirmationSessionMock = vi.fn<NonNullable<HighRiskConfirmationServicePort>['createSession']>();
  readonly consumeConfirmationMock = vi.fn<NonNullable<HighRiskConfirmationServicePort>['consumeConfirmation']>();
  confirmationEnabled = false;
  confirmationRequiredRiskLevels: readonly ('high' | 'restricted')[] = ['high', 'restricted'];

  createService() {
    return new RuntimeRouterService({
      environment: 'dev',
      runtimePolicyService: this.policyService,
      providerTokenResolver: {
        resolveProviderToken: this.resolveProviderTokenMock,
      },
      providerClient: this.providerClient,
      auditWriter: this.auditWriter,
      now: () => now,
      confirmationService: {
        createSession: this.createConfirmationSessionMock,
        consumeConfirmation: this.consumeConfirmationMock,
      },
      highRiskConfirmation: {
        enabled: this.confirmationEnabled,
        requiredRiskLevels: this.confirmationRequiredRiskLevels,
        baseUrl: 'https://app.dev.pineconnect.example',
      },
    });
  }

  call(argumentsValue: unknown = { query: 'milk' }) {
    return this.createService().callExternalTool({
      requestId: 'req-router-1',
      user: { id: connection.userId, roles: ['end_user'] },
      toolName: tool.wireName,
      arguments: argumentsValue,
    });
  }
}

describe('RuntimeRouterService', () => {
  it('denies high-risk calls without confirmation before token resolution or provider calls', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };
    harness.createConfirmationSessionMock.mockResolvedValueOnce({
      sessionId: 'hiconf_session_1',
      confirmationToken: 'raw-confirmation-token',
      intentDigest: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      expiresAt: new Date('2026-05-07T00:05:00.000Z'),
    });

    const result = await harness.call({ query: 'milk', secret: 'do-not-return' });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'confirmation_required',
          reason: 'confirmation_required',
          confirmation: {
            url: 'https://app.dev.pineconnect.example/confirmations/hiconf_session_1',
            sessionId: 'hiconf_session_1',
            toolWireName: tool.wireName,
            riskLevel: 'high',
            intentDigest: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            expiresAt: '2026-05-07T00:05:00.000Z',
          },
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toMatch(/raw-confirmation-token|do-not-return|milk/u);
  });

  it('denies restricted calls without confirmation before token resolution or provider calls', async () => {
    const harness = new RuntimeRouterHarness();
    const restrictedTool = { ...tool, riskLevel: 'restricted' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: restrictedTool,
        requiredScopes: restrictedTool.requiredScopes,
      },
    };
    harness.createConfirmationSessionMock.mockResolvedValueOnce({
      sessionId: 'hiconf_session_2',
      confirmationToken: 'raw-confirmation-token',
      intentDigest: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      expiresAt: new Date('2026-05-07T00:05:00.000Z'),
    });

    const result = await harness.call({ query: 'milk' });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'confirmation_required',
          reason: 'confirmation_required',
          confirmation: {
            sessionId: 'hiconf_session_2',
            riskLevel: 'restricted',
          },
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
  });

  it.each(['low', 'medium'] as const)(
    'continues %s-risk calls without confirmation and preserves provider confirmationToken arguments',
    async (riskLevel) => {
      const harness = new RuntimeRouterHarness();
      const lowerRiskTool = { ...tool, riskLevel };
      harness.confirmationEnabled = true;
      harness.policyDecision = {
        ...allowedDecision(),
        target: {
          ...allowedDecision().target,
          tool: lowerRiskTool,
          requiredScopes: lowerRiskTool.requiredScopes,
        },
      };

      await harness.call({
        query: 'milk',
        confirmationToken: 'provider-native-confirmation-token',
        nested: {
          confirmationToken: 'provider-native-nested-token',
        },
      });

      expect(harness.createConfirmationSessionMock).not.toHaveBeenCalled();
      expect(harness.consumeConfirmationMock).not.toHaveBeenCalled();
      expect(harness.resolveProviderTokenMock).toHaveBeenCalled();
      expect(harness.providerCallToolMock).toHaveBeenCalledWith(
        expect.objectContaining({
          arguments: {
            query: 'milk',
            confirmationToken: 'provider-native-confirmation-token',
            nested: {
              confirmationToken: 'provider-native-nested-token',
            },
          },
        }),
      );
    },
  );

  it('passes provider confirmationToken arguments through unchanged when confirmation is disabled', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };

    await harness.call({
      query: 'milk',
      confirmationToken: 'provider-native-confirmation-token',
      nested: {
        confirmationToken: 'provider-native-nested-token',
      },
    });

    expect(harness.createConfirmationSessionMock).not.toHaveBeenCalled();
    expect(harness.consumeConfirmationMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        arguments: {
          query: 'milk',
          confirmationToken: 'provider-native-confirmation-token',
          nested: {
            confirmationToken: 'provider-native-nested-token',
          },
        },
      }),
    );
  });

  it('allows high-risk calls with a valid confirmation token', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };
    harness.consumeConfirmationMock.mockResolvedValueOnce({
      consumed: true,
      sessionId: 'hiconf_session_1',
      consumedAt: now,
    });

    const result = await harness.call({
      query: 'milk',
      pineConnectConfirmationToken: {
        sessionId: 'hiconf_session_1',
        token: 'raw-confirmation-token',
      },
    });

    expect(result.isError).toBeUndefined();
    expect(harness.consumeConfirmationMock).toHaveBeenCalledWith({
      userId: connection.userId,
      providerSlug: provider.slug,
      mcpServerSlug: server.slug,
      toolWireName: tool.wireName,
      riskLevel: 'high',
      sessionId: 'hiconf_session_1',
      confirmationToken: 'raw-confirmation-token',
      requestArguments: { query: 'milk' },
    });
    expect(harness.providerCallToolMock).toHaveBeenCalled();
  });

  it.each(['not_found', 'mismatch', 'expired', 'already_consumed'] as const)(
    'denies %s confirmation consume failures before token resolution or provider calls',
    async (reason) => {
      const harness = new RuntimeRouterHarness();
      const highRiskTool = { ...tool, riskLevel: 'high' as const };
      harness.confirmationEnabled = true;
      harness.policyDecision = {
        ...allowedDecision(),
        target: {
          ...allowedDecision().target,
          tool: highRiskTool,
          requiredScopes: highRiskTool.requiredScopes,
        },
      };
      harness.consumeConfirmationMock.mockResolvedValueOnce({ consumed: false, reason });

      const result = await harness.call({
        query: 'milk',
        confirmationToken: {
          sessionId: 'hiconf_session_1',
          token: 'wrong-token',
        },
      });

      expect(result).toMatchObject({
        isError: true,
        structuredContent: {
          error: {
            code: 'confirmation_required',
            reason: 'confirmation_required',
          },
        },
      });
      expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
      expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    },
  );

  it('denies malformed confirmation token data without creating a new session or calling providers', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };

    const result = await harness.call({
      query: 'milk',
      pineConnectConfirmationToken: {
        sessionId: 'hiconf_session_1',
      },
    });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'confirmation_required',
          reason: 'confirmation_required',
        },
      },
    });
    expect(harness.createConfirmationSessionMock).not.toHaveBeenCalled();
    expect(harness.consumeConfirmationMock).not.toHaveBeenCalled();
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
  });

  it('fails closed when confirmation policy is unavailable', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };
    harness.createConfirmationSessionMock.mockRejectedValueOnce(new Error('store offline'));

    const result = await harness.call({ query: 'milk' });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'confirmation_policy_unavailable',
          reason: 'confirmation_policy_unavailable',
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
  });

  it('strips confirmation token fields from provider-bound arguments', async () => {
    const harness = new RuntimeRouterHarness();
    const highRiskTool = { ...tool, riskLevel: 'high' as const };
    harness.confirmationEnabled = true;
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: highRiskTool,
        requiredScopes: highRiskTool.requiredScopes,
      },
    };
    harness.consumeConfirmationMock.mockResolvedValueOnce({
      consumed: true,
      sessionId: 'hiconf_session_1',
      consumedAt: now,
    });

    await harness.call({
      query: 'milk',
      _pineConnectConfirmationToken: {
        sessionId: 'hiconf_session_1',
        token: 'raw-confirmation-token',
      },
      nested: {
        confirmationToken: 'nested-confirmation-token',
      },
    });

    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        arguments: {
          query: 'milk',
          nested: {},
        },
      }),
    );
  });

  it('refreshes expired provider tokens through the resolver before calling the downstream MCP', async () => {
    const harness = new RuntimeRouterHarness();
    harness.resolveProviderTokenMock.mockResolvedValueOnce({
      available: true,
      rawToken: 'new-access-token',
    });

    const result = await harness.call({ query: 'milk' });

    expect(result.isError).toBeUndefined();
    expect(harness.resolveProviderTokenMock).toHaveBeenCalledWith({
      requestId: 'req-router-1',
      environment: 'dev',
      actorUserId: connection.userId,
      userConnection: connection,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      authConfigRef: oauthEndpoint.authConfigRef,
    });
    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({ providerToken: 'new-access-token' }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(/new-access-token/iu);
  });

  it('returns reconnect-required without calling downstream MCP when refresh cannot recover', async () => {
    const harness = new RuntimeRouterHarness();
    harness.resolveProviderTokenMock.mockResolvedValueOnce({
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl:
        'https://app.dev.pineconnect.example/connectors/swiggy/instamart?intent=reconnect',
    });

    const result = await harness.call({ query: 'milk' });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'provider_reconnect_required',
          reason: 'provider_reconnect_required',
          reconnectUrl:
            'https://app.dev.pineconnect.example/connectors/swiggy/instamart?intent=reconnect',
        },
      },
    });
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
  });

  it('audits denied policy decisions and does not call the provider client', async () => {
    const harness = new RuntimeRouterHarness();
    harness.policyDecision = {
      allowed: false,
      reason: 'permission_not_granted',
      safeTarget: {
        providerId: provider.id,
        providerSlug: provider.slug,
        mcpServerId: server.id,
        mcpServerSlug: server.slug,
        toolWireName: tool.wireName,
        authBoundary: 'provider',
      },
    };

    const result = await harness.call();

    expect(result).toMatchObject({ isError: true });
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'mcp.tool_call_decision',
        actorUserId: connection.userId,
        decision: 'deny',
        reason: 'permission_not_granted',
      }),
    );
  });

  it('audits organization policy runtime denials with dedicated safe metadata', async () => {
    const harness = new RuntimeRouterHarness();
    harness.policyDecision = {
      allowed: false,
      reason: 'organization_policy_blocked',
      safeTarget: {
        providerId: provider.id,
        providerSlug: provider.slug,
        mcpServerId: server.id,
        mcpServerSlug: server.slug,
        endpointId: oauthEndpoint.id,
        toolWireName: tool.wireName,
        authBoundary: 'provider',
        requiredScopes: tool.requiredScopes,
        riskClass: 'restricted',
        organizationId: '77777777-7777-4777-8777-777777777777',
        organizationSlug: 'acme',
        organizationPolicyReason: 'organization_policy_risk_class_blocked',
      },
    };

    const result = await harness.call({
      query: 'milk',
      rawArgs: { token: 'raw-argument-token' },
      endpointUrl: oauthEndpoint.endpointUrl,
      authConfigRef: oauthEndpoint.authConfigRef,
      providerResponse: { cookie: 'raw-cookie-value' },
      email: 'user@example.test',
    });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'organization_policy_blocked',
          reason: 'organization_policy_blocked',
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toHaveLength(1);
    expect(harness.auditWriter.events[0]).toMatchObject({
      eventType: 'organization.marketplace_policy_runtime_denied',
      actorUserId: connection.userId,
      targetType: 'organization_marketplace_policy',
      targetId: '77777777-7777-4777-8777-777777777777',
      decision: 'deny',
      reason: 'organization_policy_risk_class_blocked',
      metadata: {
        organizationId: '77777777-7777-4777-8777-777777777777',
        organizationResolved: true,
        organizationSlug: 'acme',
        environment: 'dev',
        decision: 'deny',
        reasonCode: 'organization_policy_risk_class_blocked',
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        toolWireName: tool.wireName,
        riskClass: 'restricted',
      },
    });
    expect(harness.auditWriter.events).not.toContainEqual(
      expect.objectContaining({ eventType: 'mcp.tool_call_decision' }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
      /raw-argument-token|endpointUrl|https:\/\/mcp\.swiggy\.example|authConfigRef|provider-auth-config|providerResponse|raw-cookie-value|cookie|user@example.test|raw-provider-token/iu,
    );
  });

  it('audits kill-switch runtime safety denials before token resolution or provider calls', async () => {
    const harness = new RuntimeRouterHarness();
    harness.policyDecision = runtimeSafetyDeniedDecision('emergency_kill_switch_active', {
      killSwitchId: 'kill-switch-tool-1',
      scope: 'tool',
    });

    const result = await harness.call({
      query: 'milk',
      secret: 'raw-argument-secret',
      nested: { payload: 'raw-payload-value' },
    });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'emergency_kill_switch_active',
          reason: 'emergency_kill_switch_active',
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toHaveLength(1);
    expect(harness.auditWriter.events[0]).toMatchObject({
      eventType: 'runtime.kill_switch_denied',
      actorUserId: connection.userId,
      decision: 'deny',
      reason: 'emergency_kill_switch_active',
      metadata: {
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        endpointId: oauthEndpoint.id,
        toolWireName: tool.wireName,
        riskClass: 'low',
        killSwitchId: 'kill-switch-tool-1',
        scope: 'tool',
      },
    });
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('providerId');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('mcpServerId');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('authBoundary');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('requiredScopeCount');
    expect(harness.auditWriter.events).not.toContainEqual(
      expect.objectContaining({ eventType: 'mcp.tool_call_decision' }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
      /raw-argument-secret|raw-payload-value|milk|endpointUrl|authConfigRef|raw-provider-token/i,
    );
  });

  it('audits rate-limit runtime safety denials before token resolution or provider calls', async () => {
    const harness = new RuntimeRouterHarness();
    harness.policyDecision = runtimeSafetyDeniedDecision('rate_limit_exceeded', {
      policyId: 'policy-user-provider-tool-1',
      scopeKind: 'user_provider_mcp_tool',
      retryAfterSeconds: 30,
    });

    const result = await harness.call({ payload: 'do-not-audit' });

    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'rate_limit_exceeded',
          reason: 'rate_limit_exceeded',
        },
      },
    });
    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toHaveLength(1);
    expect(harness.auditWriter.events[0]).toMatchObject({
      eventType: 'runtime.rate_limit_denied',
      decision: 'deny',
      reason: 'rate_limit_exceeded',
      metadata: {
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        endpointId: oauthEndpoint.id,
        toolWireName: tool.wireName,
        riskClass: 'low',
        policyId: 'policy-user-provider-tool-1',
        scopeKind: 'user_provider_mcp_tool',
        retryAfterSeconds: 30,
      },
    });
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('providerId');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('mcpServerId');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('authBoundary');
    expect(harness.auditWriter.events[0]?.metadata).not.toHaveProperty('requiredScopeCount');
    expect(harness.auditWriter.events).not.toContainEqual(
      expect.objectContaining({ eventType: 'mcp.tool_call_decision' }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(/do-not-audit/i);
  });

  it('resolves a provider token for allowed oauth2 calls and passes the raw token only to the provider client', async () => {
    const harness = new RuntimeRouterHarness();

    await harness.call({ query: 'milk' });

    expect(harness.resolveProviderTokenMock).toHaveBeenCalledWith({
      requestId: 'req-router-1',
      environment: 'dev',
      actorUserId: connection.userId,
      userConnection: connection,
      providerSlug: provider.slug,
      mcpServerSlug: server.slug,
      authConfigRef: oauthEndpoint.authConfigRef,
    });
    expect(harness.providerCallToolMock).toHaveBeenCalledWith({
      endpointUrl: oauthEndpoint.endpointUrl,
      requestId: 'req-router-1',
      nativeToolName: 'search_products',
      arguments: { query: 'milk' },
      providerToken: 'raw-provider-token',
    });
  });

  it('calls the provider with the stored native tool name instead of parsing the wire name', async () => {
    const harness = new RuntimeRouterHarness();
    const nativeTool: McpToolRecord = {
      ...tool,
      name: 'search.products',
      wireName: 'swiggy_instamart__search_products_a1b2c3d4',
    };
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: nativeTool,
        requiredScopes: nativeTool.requiredScopes,
      },
    };

    await harness.createService().callExternalTool({
      requestId: 'req-router-1',
      user: { id: connection.userId, roles: ['end_user'] },
      toolName: nativeTool.wireName,
      arguments: { query: 'milk' },
    });

    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nativeToolName: 'search.products',
      }),
    );
  });

  it('does not audit provider-native tool names for allowed calls', async () => {
    const harness = new RuntimeRouterHarness();
    const nativeTool: McpToolRecord = {
      ...tool,
      name: 'lookup.raw-provider-token',
      wireName: 'swiggy_instamart__lookup_raw_provider_token_1234abcd',
    };
    harness.policyDecision = {
      ...allowedDecision(),
      target: {
        ...allowedDecision().target,
        tool: nativeTool,
        requiredScopes: nativeTool.requiredScopes,
      },
    };

    await harness.createService().callExternalTool({
      requestId: 'req-router-1',
      user: { id: connection.userId, roles: ['end_user'] },
      toolName: nativeTool.wireName,
      arguments: { query: 'milk' },
    });

    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nativeToolName: 'lookup.raw-provider-token',
      }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(/lookup\.raw-provider-token/iu);
  });

  it('skips token resolution for allowed no-auth calls and passes a null provider token', async () => {
    const harness = new RuntimeRouterHarness();
    harness.policyDecision = allowedDecision({
      ...oauthEndpoint,
      authType: 'none',
      authConfigRef: null,
      endpointUrl: 'https://local-provider.example/mcp',
    });

    await harness.call({ ping: true });

    expect(harness.resolveProviderTokenMock).not.toHaveBeenCalled();
    expect(harness.providerCallToolMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpointUrl: 'https://local-provider.example/mcp',
        nativeToolName: 'search_products',
        providerToken: null,
      }),
    );
  });

  it('audits missing provider tokens as one deny decision and does not call the provider', async () => {
    const harness = new RuntimeRouterHarness();
    harness.tokenResult = { available: false, reason: 'missing_provider_token' };

    const result = await harness.call();

    const decisionEvents = harness.auditWriter.events.filter(
      (event) => event.eventType === 'mcp.tool_call_decision',
    );
    expect(result).toMatchObject({
      isError: true,
      structuredContent: {
        error: {
          code: 'missing_provider_token',
          reason: 'missing_provider_token',
        },
      },
    });
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(decisionEvents).toHaveLength(1);
    expect(decisionEvents[0]).toMatchObject({
      decision: 'deny',
      reason: 'missing_provider_token',
    });
  });

  it('audits expired provider tokens as one deny decision and does not call the provider', async () => {
    const harness = new RuntimeRouterHarness();
    harness.tokenResult = { available: false, reason: 'provider_token_expired' };

    const result = await harness.call();

    const decisionEvents = harness.auditWriter.events.filter(
      (event) => event.eventType === 'mcp.tool_call_decision',
    );
    expect(result).toMatchObject({ isError: true });
    expect(harness.providerCallToolMock).not.toHaveBeenCalled();
    expect(decisionEvents).toHaveLength(1);
    expect(decisionEvents[0]).toMatchObject({
      decision: 'deny',
      reason: 'provider_token_expired',
    });
  });

  it('writes completed audit events for provider success', async () => {
    const harness = new RuntimeRouterHarness();

    const result = await harness.call();

    expect(result).toEqual({ content: [{ type: 'text', text: 'ok' }] });
    expect(harness.auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'mcp.tool_call_completed',
        decision: 'allow',
        reason: 'provider_call_completed',
      }),
    );
  });

  it('writes failed audit events and returns a safe MCP error for provider failure', async () => {
    const harness = new RuntimeRouterHarness();
    harness.providerCallToolMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'provider_http_error',
        message: 'Provider MCP call failed.',
        status: 502,
        retryable: true,
        attempts: 2,
      },
    });

    const result = await harness.call({ secret: 'do-not-audit' });

    expect(result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'Provider MCP call failed.' }],
      structuredContent: {
        error: {
          code: 'provider_call_failed',
          reason: 'provider_call_failed',
        },
      },
    });
    expect(harness.auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'mcp.tool_call_failed',
        decision: 'error',
        reason: 'provider_call_failed',
      }),
    );
  });

  it('does not include token, ciphertext, secret, or authorization keys in audit metadata', async () => {
    const harness = new RuntimeRouterHarness();

    await harness.call({
      accessToken: 'argument-token',
      ciphertext: 'encrypted',
      nested: { authorization: 'Bearer nested', secret: 'hidden' },
    });

    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
      /raw-provider-token|argument-token|encrypted|Bearer nested|hidden/i,
    );
    for (const event of harness.auditWriter.events) {
      expect(JSON.stringify(Object.keys(event.metadata))).not.toMatch(
        /token|ciphertext|secret|authorization/i,
      );
    }
  });

  it('prepares completion audit metadata for cyclic provider results without raw payload bodies', async () => {
    const harness = new RuntimeRouterHarness();
    const providerResult: { content: Array<{ type: 'text'; text: string }>; self?: unknown } = {
      content: [{ type: 'text', text: 'ok' }],
    };
    providerResult.self = providerResult;
    harness.providerCallToolMock.mockResolvedValue({ ok: true, result: providerResult });

    await expect(harness.call({ query: 'milk' })).resolves.toEqual({
      content: [{ type: 'text', text: 'ok' }],
    });

    const completedEvent = harness.auditWriter.events.find(
      (event) => event.eventType === 'mcp.tool_call_completed',
    );
    expect(completedEvent?.metadata).toMatchObject({
      argumentPayloadKind: 'object',
      providerResultPayloadKind: 'object',
    });
    expect(completedEvent?.metadata).not.toHaveProperty('argumentPayloadMasked');
    expect(completedEvent?.metadata).not.toHaveProperty('providerResultPayloadMasked');
    expect(JSON.stringify(completedEvent?.metadata)).not.toContain('milk');
    expect(JSON.stringify(completedEvent?.metadata)).not.toContain('ok');
  });
});
