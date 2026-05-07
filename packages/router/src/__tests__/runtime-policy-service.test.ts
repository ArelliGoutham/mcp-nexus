import type { UserConnection, UserConnectionRepository } from '@pine-connect/connections';
import type { EffectiveToolPermission, PermissionService } from '@pine-connect/permissions';
import type {
  McpEndpointRecord,
  McpServerRecord,
  McpServerWithTools,
  McpToolRecord,
  ProviderRecord,
  RegistryRepository,
} from '@pine-connect/registry';
import { describe, expect, it } from 'vitest';

import { RuntimePolicyService } from '../runtime-policy-service.js';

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

class RuntimePolicyHarness {
  record: McpServerWithTools | null = { provider, server, categorySlug: null, endpoints: [endpoint], tools: [tool] };
  connection: UserConnection | null = { ...connection };
  permission: EffectiveToolPermission = { permission: 'allow', source: 'default_allow_after_connection' };

  readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'> = {
    getMcpServerWithTools: (providerSlug, mcpServerSlug) =>
      Promise.resolve(
        providerSlug === provider.slug && mcpServerSlug === server.slug ? this.record : null,
      ),
  };

  readonly connectionRepository: Pick<UserConnectionRepository, 'findCurrentConnection'> = {
    findCurrentConnection: () => Promise.resolve(this.connection),
  };

  readonly permissionService: Pick<PermissionService, 'resolveToolPermission'> = {
    resolveToolPermission: () => Promise.resolve(this.permission),
  };

  createService() {
    return new RuntimePolicyService({
      config: { environment: 'dev', allowNoAuthMcp: true },
      registryRepository: this.registryRepository,
      connectionRepository: this.connectionRepository,
      permissionService: this.permissionService,
    });
  }
}

describe('RuntimePolicyService', () => {
  it('denies unknown wire tools', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide({ ...context, toolName: 'unknown_tool__missing' });

    expect(decision).toMatchObject({ allowed: false, reason: 'unknown_tool' });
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
      permissionService: harness.permissionService,
    });

    const decision = await service.decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'no_auth_mcp_blocked' });
  });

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
    harness.permission = { permission: 'deny', source: 'missing_required_scope' };

    const decision = await harness.createService().decide(context);

    expect(decision).toMatchObject({ allowed: false, reason: 'missing_required_scope' });
  });

  it('maps other permission denials to permission_not_granted', async () => {
    const harness = new RuntimePolicyHarness();
    harness.permission = { permission: 'deny', source: 'default_ask_user' };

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

  it('does not include provider token material in decisions', async () => {
    const harness = new RuntimePolicyHarness();

    const decision = await harness.createService().decide(context);

    expect(JSON.stringify(decision)).not.toMatch(/token|secret|accessToken|refreshToken|ciphertext/i);
  });
});
