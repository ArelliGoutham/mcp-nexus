import type { UserConnection, UserConnectionRepository } from '@pine-connect/connections';
import type { UserToolPermission, UserToolPermissionRepository } from '@pine-connect/permissions';
import type {
  McpEndpointRecord,
  McpServerRecord,
  McpServerWithTools,
  McpToolRecord,
  OrganizationMarketplacePolicyRules,
  ProviderRecord,
  RegistryRepository,
} from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';

import {
  RuntimePolicyService,
  type RuntimePolicyServiceOptions,
  type RuntimeSafetyEvaluator,
  type RuntimeToolVisibilityDecision,
} from '../runtime-policy-service.js';
import type { RuntimeDenialReason } from '../router-schemas.js';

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

const endpoint: McpEndpointRecord = {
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

const context = {
  requestId: 'req-runtime-policy-1',
  user: { id: connection.userId, roles: ['end_user'] },
  toolName: tool.wireName,
} as const;

const nonActiveStatuses = ['draft', 'disabled', 'archived'] as const;

type RuntimePolicyDecision = Awaited<ReturnType<RuntimePolicyService['decide']>>;

const allowRuntimeSafetyEvaluator = (): RuntimeSafetyEvaluator => ({
  evaluate: () => Promise.resolve({ allowed: true }),
});

const malformedRuntimeSafetyEvaluator = (result: unknown): RuntimeSafetyEvaluator => ({
  evaluate: () => Promise.resolve(result as never),
});

class RuntimePolicyHarness {
  record: McpServerWithTools | null = { provider, server, categorySlug: null, endpoints: [endpoint], tools: [tool] };
  connection: UserConnection | null = { ...connection };
  activePermission: UserToolPermission | null = null;
  organizationPolicy: OrganizationMarketplacePolicyRules | null = {
    status: 'active',
    defaultListingAvailability: 'allow',
  };
  organizationPolicyResolutionAvailable = true;
  registryLookupCount = 0;
  connectionLookupCount = 0;
  permissionLookupCount = 0;
  organizationPolicyLookupCount = 0;
  runtimeSafetyEvaluator?: RuntimeSafetyEvaluator;

  readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
    getMcpServerWithTools: (providerSlug, mcpServerSlug) => {
      this.registryLookupCount += 1;

      return Promise.resolve(
        providerSlug === provider.slug && mcpServerSlug === server.slug ? this.record : null,
      );
    },
  };

  readonly connectionRepository: Pick<UserConnectionRepository, 'findCurrentConnection'> = {
    findCurrentConnection: () => {
      this.connectionLookupCount += 1;

      return Promise.resolve(this.connection);
    },
  };

  readonly permissionRepository: Pick<UserToolPermissionRepository, 'findActivePermission'> = {
    findActivePermission: () => {
      this.permissionLookupCount += 1;

      return Promise.resolve(this.activePermission);
    },
  };

  readonly organizationPolicyResolver = {
    resolveForUser: ({ userId, environment }: { readonly userId: string; readonly environment: string }) => {
      this.organizationPolicyLookupCount += 1;
      expect(userId).toBe(context.user.id);
      expect(['local', 'dev', 'uat', 'prod']).toContain(environment);

      return Promise.resolve(
        !this.organizationPolicyResolutionAvailable
          ? null
          : {
              organization: {
                id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                slug: 'acme',
              },
              policy: this.organizationPolicy,
            },
      );
    },
  };

  createService() {
    const options = {
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository: this.registryRepository,
      connectionRepository: this.connectionRepository,
      permissionRepository: this.permissionRepository,
      runtimeSafetyEvaluator: this.runtimeSafetyEvaluator ?? allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: this.organizationPolicyResolver,
      now: () => now,
    } satisfies RuntimePolicyServiceOptions;

    return new RuntimePolicyService(options);
  }
}

const expectDeniedWithSafeTarget = (
  decision: RuntimePolicyDecision | RuntimeToolVisibilityDecision,
  reason: RuntimeDenialReason,
  expectedSafeTarget: Record<string, unknown> = {},
) => {
  expect(decision).toMatchObject({ allowed: false, reason });

  if (decision.allowed) {
    throw new Error('Expected runtime policy denial');
  }

  expect(decision.safeTarget).toEqual(
    expect.objectContaining({
      providerId: provider.id,
      providerSlug: provider.slug,
      mcpServerId: server.id,
      mcpServerSlug: server.slug,
      toolWireName: tool.wireName,
      ...expectedSafeTarget,
    }),
  );

  const safeTarget = decision.safeTarget;

  expect(safeTarget).not.toHaveProperty('endpointUrl');
  expect(safeTarget).not.toHaveProperty('url');
  expect(safeTarget).not.toHaveProperty('authConfigRef');
  expect(safeTarget).not.toHaveProperty('nativeToolName');
  expect(safeTarget).not.toHaveProperty('toolName');

  const nonWireStringValues = (Object.entries(safeTarget ?? {}) as Array<[string, unknown]>)
    .filter(([key]) => key !== 'toolWireName')
    .map(([, value]) => value)
    .filter((value): value is string => typeof value === 'string');

  expect(nonWireStringValues).not.toContain(tool.name);
  expect(nonWireStringValues).not.toContain(endpoint.endpointUrl);
  expect(nonWireStringValues).not.toContain(endpoint.authConfigRef);
};

describe('RuntimePolicyService', () => {
  it('denies unknown wire tools', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide({ ...context, toolName: 'unknown_tool__missing' });

    expect(decision).toMatchObject({ allowed: false, reason: 'unknown_tool' });
  });

  it('denies overlong underscore-heavy wire tools before registry lookup', async () => {
    const harness = new RuntimePolicyHarness();
    const connectorSlug = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'].join('_');
    const nativeToolName = Array.from({ length: 40 }, (_, index) => `lookup${index}`).join('_');
    const toolName = `${connectorSlug}__${nativeToolName}`;

    const decision = await harness.createService().decide({ ...context, toolName });

    expect(decision).toEqual({
      allowed: false,
      reason: 'unknown_tool',
      safeTarget: { toolWireName: toolName },
    });
    expect(harness.registryLookupCount).toBe(0);
    expect(harness.connectionLookupCount).toBe(0);
    expect(JSON.stringify(decision)).not.toMatch(/token|secret|accessToken|refreshToken|ciphertext/i);
  });

  it.each(nonActiveStatuses)(
    'denies %s providers before connection or permission lookup',
    async (status) => {
      const harness = new RuntimePolicyHarness();
      harness.record = {
        provider: { ...provider, status },
        server,
        categorySlug: null,
        endpoints: [endpoint],
        tools: [tool],
      };

      const decision = await harness.createService().decide(context);

      expectDeniedWithSafeTarget(decision, 'provider_disabled');
      expect(harness.connectionLookupCount).toBe(0);
      expect(harness.permissionLookupCount).toBe(0);
    },
  );

  it.each(nonActiveStatuses)('denies %s MCP servers before connection lookup', async (status) => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server: { ...server, status },
      categorySlug: null,
      endpoints: [endpoint],
      tools: [tool],
    };

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'mcp_server_disabled');
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('denies when no active endpoint exists for the configured environment', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [{ ...endpoint, environment: 'uat' }],
      tools: [tool],
    };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'endpoint_unavailable' });
  });

  it.each(nonActiveStatuses)(
    'denies %s endpoints for the runtime environment before connection lookup',
    async (status) => {
      const harness = new RuntimePolicyHarness();
      harness.record = {
        provider,
        server,
        categorySlug: null,
        endpoints: [{ ...endpoint, status }],
        tools: [tool],
      };

      const decision = await harness.createService().decide(context);

      expectDeniedWithSafeTarget(decision, 'endpoint_unavailable');
      expect(harness.connectionLookupCount).toBe(0);
      expect(harness.permissionLookupCount).toBe(0);
    },
  );

  it.each(nonActiveStatuses)('denies %s tools before connection lookup', async (status) => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [endpoint],
      tools: [{ ...tool, status }],
    };

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'tool_disabled', { endpointId: endpoint.id });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('denies hidden active tools before connection lookup', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [endpoint],
      tools: [{ ...tool, defaultVisibility: 'hidden' }],
    };

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'tool_disabled', { endpointId: endpoint.id });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('denies organization policy blocked tools before connection lookup', async () => {
    const harness = new RuntimePolicyHarness();
    harness.organizationPolicy = {
      status: 'active',
      defaultListingAvailability: 'allow',
      blockedProviderSlugs: [provider.slug],
    };

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationPolicyReason: 'organization_policy_provider_blocked',
      organizationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      organizationSlug: 'acme',
    });
    expect(harness.organizationPolicyLookupCount).toBe(1);
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('denies default-block organization policy when no allow rule matches', async () => {
    const harness = new RuntimePolicyHarness();
    harness.organizationPolicy = {
      status: 'active',
      defaultListingAvailability: 'block',
      allowedCategorySlugs: ['finance'],
    };

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationPolicyReason: 'organization_policy_default_block',
    });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it.each(['medium', 'restricted'] as const)(
    'denies %s-risk tools through organization policy before connection lookup',
    async (riskLevel) => {
      const harness = new RuntimePolicyHarness();
      const riskTool = { ...tool, riskLevel };
      harness.record = {
        provider,
        server,
        categorySlug: null,
        endpoints: [endpoint],
        tools: [riskTool],
      };
      harness.organizationPolicy = {
        status: 'active',
        defaultListingAvailability: 'allow',
        blockedRiskClasses: [riskLevel],
      };

      const decision = await harness.createService().decide({
        ...context,
        toolName: riskTool.wireName,
      });

      expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
        endpointId: endpoint.id,
        riskClass: riskLevel,
        organizationPolicyReason: 'organization_policy_risk_class_blocked',
      });
      expect(harness.connectionLookupCount).toBe(0);
      expect(harness.permissionLookupCount).toBe(0);
    },
  );

  it('fails closed when organization policy cannot be resolved', async () => {
    const harness = new RuntimePolicyHarness();
    harness.organizationPolicyResolutionAvailable = false;

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationPolicyReason: 'organization_policy_default_block',
    });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('fails closed before connection lookup when no organization policy resolver is injected', async () => {
    const harness = new RuntimePolicyHarness();
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      now: () => now,
    });

    const decision = await service.decide(context);

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationPolicyReason: 'organization_policy_default_block',
    });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('fails closed with organization attribution when membership has no active policy', async () => {
    const harness = new RuntimePolicyHarness();
    harness.organizationPolicy = null;

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      organizationSlug: 'acme',
      organizationPolicyReason: 'organization_policy_default_block',
    });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
  });

  it('blocks no-auth MCP endpoints when runtime config disallows them', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [{ ...endpoint, authType: 'none', authConfigRef: null }],
      tools: [tool],
    };

    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: false },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'no_auth_mcp_blocked' });
  });

  it('blocks prod no-auth MCP endpoints even when runtime config allows no-auth fixtures', async () => {
    const harness = new RuntimePolicyHarness();
    const prodNoAuthEndpoint: McpEndpointRecord = {
      ...endpoint,
      environment: 'prod',
      authType: 'none',
      authConfigRef: 'secret-auth-config-ref',
      endpointUrl: 'https://mcp.swiggy.example/instamart?token=secret-token',
    };
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [prodNoAuthEndpoint],
      tools: [tool],
    };
    const service = new RuntimePolicyService({
      config: { environment: 'prod', allowNoAuthMcp: true },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide(context);

    expectDeniedWithSafeTarget(decision, 'no_auth_mcp_blocked', {
      endpointId: prodNoAuthEndpoint.id,
      requiredScopes: tool.requiredScopes,
    });
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
    expect(JSON.stringify(decision)).not.toMatch(/endpointUrl|authConfigRef|secret|token/i);
  });

  it.each(['local', 'dev'] as const)(
    'allows %s no-auth MCP endpoints when explicitly enabled',
    async (environment) => {
      const harness = new RuntimePolicyHarness();
      const noAuthEndpoint: McpEndpointRecord = {
        ...endpoint,
        environment,
        authType: 'none',
        authConfigRef: null,
      };
      harness.record = {
        provider,
        server,
        categorySlug: null,
        endpoints: [noAuthEndpoint],
        tools: [tool],
      };
      harness.connection = { ...connection, environment };
      const service = new RuntimePolicyService({
        config: { environment, allowNoAuthMcp: true },
        registryRepository: harness.registryRepository,
        connectionRepository: harness.connectionRepository,
        permissionRepository: harness.permissionRepository,
        runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
        organizationPolicyResolver: harness.organizationPolicyResolver,
        now: () => now,
      });

      const decision = await service.decide(context);

      expect(decision).toMatchObject({
        allowed: true,
        reason: 'runtime_policy_allowed',
        target: {
          activeEndpoint: noAuthEndpoint,
          requiredScopes: tool.requiredScopes,
        },
      });
    },
  );

  it('denies when the current connection is missing', async () => {
    const harness = new RuntimePolicyHarness();
    harness.connection = null;

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'missing_connection' });
  });

  it('denies when the current connection is inactive', async () => {
    const harness = new RuntimePolicyHarness();
    harness.connection = { ...connection, status: 'reconnect_required' };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'inactive_connection' });
  });

  it('maps missing required scope permission denials', async () => {
    const harness = new RuntimePolicyHarness();
    harness.connection = { ...connection, scopes: [] };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'missing_required_scope' });
  });

  it('maps other permission denials to permission_not_granted', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [endpoint],
      tools: [{ ...tool, defaultPermission: 'ask_user' }],
    };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'permission_not_granted' });
  });

  it('allows when registry, endpoint, connection, scopes, and permission all pass', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        provider,
        server,
        activeEndpoint: endpoint,
        tool,
        connection,
        authBoundary: 'provider',
        requiredScopes: ['products.read'],
      },
    });
  });

  it('fails closed if runtime safety evaluator is omitted by invalid composition', async () => {
    const harness = new RuntimePolicyHarness();
    const unsafeOptions = {
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    } satisfies Omit<RuntimePolicyServiceOptions, 'runtimeSafetyEvaluator'>;
    const service = new RuntimePolicyService(
      // @ts-expect-error RuntimePolicyService requires an evaluator; this exercises bad JS composition.
      unsafeOptions,
    );

    const decision = await service.decide(context);

    expectDeniedWithSafeTarget(decision, 'runtime_safety_policy_unavailable', {
      endpointId: endpoint.id,
      requiredScopes: tool.requiredScopes,
      riskClass: 'low',
    });
  });

  it('fails closed when the runtime safety evaluator returns malformed allow-like output', async () => {
    const harness = new RuntimePolicyHarness();
    harness.runtimeSafetyEvaluator = malformedRuntimeSafetyEvaluator({ allowed: 'yes' });

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'runtime_safety_policy_unavailable', {
      endpointId: endpoint.id,
      requiredScopes: tool.requiredScopes,
      riskClass: 'low',
    });
  });

  it('fails closed when the runtime safety evaluator returns malformed denial-like output', async () => {
    const harness = new RuntimePolicyHarness();
    harness.runtimeSafetyEvaluator = malformedRuntimeSafetyEvaluator({
      allowed: false,
      reason: 'emergency_kill_switch_active',
    });

    const decision = await harness.createService().decide(context);

    expectDeniedWithSafeTarget(decision, 'runtime_safety_policy_unavailable', {
      endpointId: endpoint.id,
      requiredScopes: tool.requiredScopes,
      riskClass: 'low',
    });
  });

  it('denies when the injected runtime safety evaluator reports an emergency kill switch', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [endpoint],
      tools: [{ ...tool, riskLevel: 'restricted' }],
    };
    harness.runtimeSafetyEvaluator = {
      evaluate: (input) =>
        Promise.resolve({
          allowed: false,
          reason: 'emergency_kill_switch_active',
          target: {
            providerSlug: input.target.providerSlug,
            mcpServerSlug: input.target.mcpServerSlug,
            endpointId: input.target.endpointId,
            toolWireName: input.target.toolWireName,
          },
          killSwitchId: 'kill-switch-tool-1',
          scope: 'tool',
        }),
    };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({
      allowed: false,
      reason: 'emergency_kill_switch_active',
      safeTarget: {
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        endpointId: endpoint.id,
        toolWireName: tool.wireName,
        riskClass: 'restricted',
        killSwitchId: 'kill-switch-tool-1',
        scope: 'tool',
      },
    });
  });

  it('denies when the injected runtime safety evaluator reports a rate limit', async () => {
    const harness = new RuntimePolicyHarness();
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [endpoint],
      tools: [{ ...tool, riskLevel: 'high' }],
    };
    harness.runtimeSafetyEvaluator = {
      evaluate: (input) =>
        Promise.resolve({
          allowed: false,
          reason: 'rate_limit_exceeded',
          target: {
            providerSlug: input.target.providerSlug,
            mcpServerSlug: input.target.mcpServerSlug,
            endpointId: input.target.endpointId,
            toolWireName: input.target.toolWireName,
          },
          policyId: 'policy-user-provider-tool-1',
          scopeKind: 'user_provider_mcp_tool',
          retryAfterSeconds: 30,
        }),
    };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({
      allowed: false,
      reason: 'rate_limit_exceeded',
      safeTarget: {
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        endpointId: endpoint.id,
        toolWireName: tool.wireName,
        riskClass: 'high',
        policyId: 'policy-user-provider-tool-1',
        scopeKind: 'user_provider_mcp_tool',
        retryAfterSeconds: 30,
      },
    });
  });

  it('denies with runtime_safety_policy_unavailable when prod safety policy is unavailable', async () => {
    const harness = new RuntimePolicyHarness();
    const prodEndpoint = { ...endpoint, environment: 'prod' as const };
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [prodEndpoint],
      tools: [tool],
    };
    harness.connection = { ...connection, environment: 'prod' };
    const service = new RuntimePolicyService({
      config: { environment: 'prod', allowNoAuthMcp: false },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: {
        evaluate: (input) =>
          Promise.resolve({
            allowed: false,
            reason: 'runtime_safety_policy_unavailable',
            target: {
              providerSlug: input.target.providerSlug,
              mcpServerSlug: input.target.mcpServerSlug,
              endpointId: input.target.endpointId,
              toolWireName: input.target.toolWireName,
            },
          }),
      },
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide(context);

    expect(decision).toMatchObject({
      allowed: false,
      reason: 'runtime_safety_policy_unavailable',
      safeTarget: {
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        endpointId: prodEndpoint.id,
        toolWireName: tool.wireName,
        riskClass: 'low',
      },
    });
  });

  it('allows local fixture mode when the injected runtime safety evaluator allows', async () => {
    const harness = new RuntimePolicyHarness();
    const localEndpoint: McpEndpointRecord = {
      ...endpoint,
      environment: 'local',
      authType: 'none',
      authConfigRef: null,
    };
    harness.record = {
      provider,
      server,
      categorySlug: null,
      endpoints: [localEndpoint],
      tools: [tool],
    };
    harness.connection = { ...connection, environment: 'local' };
    const safetyInputs: Parameters<RuntimeSafetyEvaluator['evaluate']>[0][] = [];
    const service = new RuntimePolicyService({
      config: { environment: 'local', allowNoAuthMcp: true },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: {
        evaluate: (input) => {
          safetyInputs.push(input);

          return Promise.resolve({ allowed: true });
        },
      },
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide(context);

    expect(decision).toMatchObject({
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        activeEndpoint: localEndpoint,
      },
    });
    expect(safetyInputs).toEqual([
      {
        requestId: context.requestId,
        now,
        target: {
          userId: context.user.id,
          providerSlug: provider.slug,
          mcpServerSlug: server.slug,
          endpointId: localEndpoint.id,
          toolWireName: tool.wireName,
          riskClass: 'low',
        },
      },
    ]);
  });

  it('uses the already-resolved connection for allowed permission decisions', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: true, reason: 'runtime_policy_allowed' });
    expect(harness.connectionLookupCount).toBe(1);
  });

  it('lists an already-resolved visible tool without registry re-resolution or runtime safety consumption', async () => {
    const harness = new RuntimePolicyHarness();
    const evaluateRuntimeSafety = vi.fn(() => Promise.resolve({ allowed: true } as const));
    const runtimeSafetyEvaluator: RuntimeSafetyEvaluator = {
      evaluate: evaluateRuntimeSafety,
    };
    harness.connection = null;
    harness.runtimeSafetyEvaluator = runtimeSafetyEvaluator;

    const decision = await harness.createService().decideListVisibleTool({
      requestId: context.requestId,
      user: context.user,
      target: {
        provider,
        server,
        categorySlug: null,
        activeEndpoint: endpoint,
        tool,
      },
    });

    expect(decision).toEqual({
      allowed: true,
      reason: 'runtime_policy_visible',
    });
    expect(harness.registryLookupCount).toBe(0);
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
    expect(evaluateRuntimeSafety).not.toHaveBeenCalled();
  });

  it('fails closed for visible tool listing when no organization policy resolver is injected', async () => {
    const harness = new RuntimePolicyHarness();
    const evaluateRuntimeSafety = vi.fn(() => Promise.resolve({ allowed: true } as const));
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository: harness.registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: { evaluate: evaluateRuntimeSafety },
      now: () => now,
    });

    const decision = await service.decideListVisibleTool({
      requestId: context.requestId,
      user: context.user,
      target: {
        provider,
        server,
        categorySlug: null,
        activeEndpoint: endpoint,
        tool,
      },
    });

    expectDeniedWithSafeTarget(decision, 'organization_policy_blocked', {
      endpointId: endpoint.id,
      riskClass: 'low',
      organizationPolicyReason: 'organization_policy_default_block',
    });
    expect(harness.registryLookupCount).toBe(0);
    expect(harness.connectionLookupCount).toBe(0);
    expect(harness.permissionLookupCount).toBe(0);
    expect(evaluateRuntimeSafety).not.toHaveBeenCalled();
  });

  it('continues ambiguous connector slug candidates until the record owns the wire name', async () => {
    const wrongProvider: ProviderRecord = {
      ...provider,
      id: '77777777-7777-4777-8777-777777777777',
      slug: 'swiggy_food',
      displayName: 'Swiggy Food',
    };
    const wrongServer: McpServerRecord = {
      ...server,
      id: '88888888-8888-4888-8888-888888888888',
      providerId: wrongProvider.id,
      slug: 'store',
      displayName: 'Store',
    };
    const correctProvider: ProviderRecord = {
      ...provider,
      slug: 'swiggy',
    };
    const correctServer: McpServerRecord = {
      ...server,
      slug: 'food_store',
      displayName: 'Food Store',
    };
    const requestedTool: McpToolRecord = {
      ...tool,
      wireName: 'swiggy_food_store__search_products',
      mcpServerId: correctServer.id,
    };
    const wrongRecord: McpServerWithTools = {
      provider: wrongProvider,
      server: wrongServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: wrongServer.id }],
      tools: [{ ...tool, wireName: 'swiggy_food_store__wrong_tool', mcpServerId: wrongServer.id }],
    };
    const correctRecord: McpServerWithTools = {
      provider: correctProvider,
      server: correctServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: correctServer.id }],
      tools: [requestedTool],
    };

    const harness = new RuntimePolicyHarness();
    harness.connection = { ...connection, providerId: correctProvider.id };
    const registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
      getMcpServerWithTools: (providerSlug, mcpServerSlug) => {
        if (providerSlug === 'swiggy_food' && mcpServerSlug === 'store') {
          return Promise.resolve(wrongRecord);
        }

        if (providerSlug === 'swiggy' && mcpServerSlug === 'food_store') {
          return Promise.resolve(correctRecord);
        }

        return Promise.resolve(null);
      },
    };
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide({
      ...context,
      toolName: requestedTool.wireName,
    });

    expect(decision).toMatchObject({
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        provider: correctProvider,
        server: correctServer,
        tool: requestedTool,
      },
    });
  });

  it('allows hyphenated registry slugs encoded with underscores in wire names', async () => {
    const hyphenatedProvider: ProviderRecord = {
      ...provider,
      id: '77777777-7777-4777-8777-777777777777',
      slug: 'quick-commerce',
      displayName: 'Quick Commerce',
    };
    const hyphenatedServer: McpServerRecord = {
      ...server,
      id: '88888888-8888-4888-8888-888888888888',
      providerId: hyphenatedProvider.id,
      slug: 'same-day-shop',
      displayName: 'Same Day Shop',
    };
    const hyphenatedTool: McpToolRecord = {
      ...tool,
      id: '99999999-9999-4999-8999-999999999999',
      mcpServerId: hyphenatedServer.id,
      wireName: 'quick_commerce_same_day_shop__search_products',
    };
    const hyphenatedRecord: McpServerWithTools = {
      provider: hyphenatedProvider,
      server: hyphenatedServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: hyphenatedServer.id }],
      tools: [hyphenatedTool],
    };
    const harness = new RuntimePolicyHarness();
    harness.connection = { ...connection, providerId: hyphenatedProvider.id };
    const registryLookups: string[] = [];
    const registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
      getMcpServerWithTools: (providerSlug, mcpServerSlug) => {
        registryLookups.push(`${providerSlug}/${mcpServerSlug}`);

        return Promise.resolve(
          providerSlug === hyphenatedProvider.slug && mcpServerSlug === hyphenatedServer.slug
            ? hyphenatedRecord
            : null,
        );
      },
    };
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide({
      ...context,
      toolName: hyphenatedTool.wireName,
    });

    expect(decision).toMatchObject({
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        provider: hyphenatedProvider,
        server: hyphenatedServer,
        tool: hyphenatedTool,
      },
    });
    expect(registryLookups).toContain('quick-commerce/same-day-shop');
  });

  it('chooses the a/b_c record that owns an ambiguous a_b_c wire name', async () => {
    const wrongProvider: ProviderRecord = {
      ...provider,
      id: '77777777-7777-4777-8777-777777777777',
      slug: 'a_b',
      displayName: 'A B',
    };
    const wrongServer: McpServerRecord = {
      ...server,
      id: '88888888-8888-4888-8888-888888888888',
      providerId: wrongProvider.id,
      slug: 'c',
      displayName: 'C',
    };
    const correctProvider: ProviderRecord = {
      ...provider,
      id: '99999999-9999-4999-8999-999999999999',
      slug: 'a',
      displayName: 'A',
    };
    const correctServer: McpServerRecord = {
      ...server,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      providerId: correctProvider.id,
      slug: 'b_c',
      displayName: 'B C',
    };
    const requestedTool: McpToolRecord = {
      ...tool,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      mcpServerId: correctServer.id,
      wireName: 'a_b_c__search_products',
    };
    const wrongRecord: McpServerWithTools = {
      provider: wrongProvider,
      server: wrongServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: wrongServer.id }],
      tools: [
        {
          ...tool,
          id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          mcpServerId: wrongServer.id,
          wireName: 'a_b_c__list_products',
        },
      ],
    };
    const correctRecord: McpServerWithTools = {
      provider: correctProvider,
      server: correctServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: correctServer.id }],
      tools: [requestedTool],
    };
    const harness = new RuntimePolicyHarness();
    harness.connection = { ...connection, providerId: correctProvider.id };
    const registryLookups: string[] = [];
    const registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
      getMcpServerWithTools: (providerSlug, mcpServerSlug) => {
        registryLookups.push(`${providerSlug}/${mcpServerSlug}`);

        if (providerSlug === wrongProvider.slug && mcpServerSlug === wrongServer.slug) {
          return Promise.resolve(wrongRecord);
        }

        if (providerSlug === correctProvider.slug && mcpServerSlug === correctServer.slug) {
          return Promise.resolve(correctRecord);
        }

        return Promise.resolve(null);
      },
    };
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide({
      ...context,
      toolName: requestedTool.wireName,
    });

    expect(decision).toMatchObject({
      allowed: true,
      reason: 'runtime_policy_allowed',
      target: {
        provider: correctProvider,
        server: correctServer,
        tool: requestedTool,
      },
    });
    expect(registryLookups).toContain('a_b/c');
    expect(registryLookups).toContain('a/b_c');
  });

  it('fails closed when multiple registry records own one wire name', async () => {
    const firstProvider: ProviderRecord = {
      ...provider,
      id: '77777777-7777-4777-8777-777777777777',
      slug: 'a_b',
      displayName: 'A B',
    };
    const firstServer: McpServerRecord = {
      ...server,
      id: '88888888-8888-4888-8888-888888888888',
      providerId: firstProvider.id,
      slug: 'c',
      displayName: 'C',
    };
    const secondProvider: ProviderRecord = {
      ...provider,
      id: '99999999-9999-4999-8999-999999999999',
      slug: 'a',
      displayName: 'A',
    };
    const secondServer: McpServerRecord = {
      ...server,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      providerId: secondProvider.id,
      slug: 'b_c',
      displayName: 'B C',
    };
    const requestedWireName = 'a_b_c__search_products';
    const firstRecord: McpServerWithTools = {
      provider: firstProvider,
      server: firstServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: firstServer.id }],
      tools: [
        {
          ...tool,
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          mcpServerId: firstServer.id,
          wireName: requestedWireName,
        },
      ],
    };
    const secondRecord: McpServerWithTools = {
      provider: secondProvider,
      server: secondServer,
      categorySlug: null,
      endpoints: [{ ...endpoint, mcpServerId: secondServer.id }],
      tools: [
        {
          ...tool,
          id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          mcpServerId: secondServer.id,
          wireName: requestedWireName,
        },
      ],
    };
    const harness = new RuntimePolicyHarness();
    const registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
      getMcpServerWithTools: (providerSlug, mcpServerSlug) => {
        if (providerSlug === firstProvider.slug && mcpServerSlug === firstServer.slug) {
          return Promise.resolve(firstRecord);
        }

        if (providerSlug === secondProvider.slug && mcpServerSlug === secondServer.slug) {
          return Promise.resolve(secondRecord);
        }

        return Promise.resolve(null);
      },
    };
    const service = new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository,
      connectionRepository: harness.connectionRepository,
      permissionRepository: harness.permissionRepository,
      runtimeSafetyEvaluator: allowRuntimeSafetyEvaluator(),
      organizationPolicyResolver: harness.organizationPolicyResolver,
      now: () => now,
    });

    const decision = await service.decide({
      ...context,
      toolName: requestedWireName,
    });

    expect(decision).toEqual({
      allowed: false,
      reason: 'unknown_tool',
      safeTarget: { toolWireName: requestedWireName },
    });
    expect(harness.connectionLookupCount).toBe(0);
  });

  it('does not include provider token material in decisions', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide(context);

    expect(JSON.stringify(decision)).not.toMatch(/token|secret|accessToken|refreshToken|ciphertext/i);
  });
});
