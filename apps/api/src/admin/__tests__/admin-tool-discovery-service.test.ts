import type { AuditEventWriter } from '@pine-connect/audit';
import type { RegistryRepository } from '@pine-connect/registry';
import type { ProviderMcpClient } from '@pine-connect/router';
import { describe, expect, it, vi } from 'vitest';
import { AdminToolDiscoveryService } from '../admin-tool-discovery-service.js';

const discoveredAt = new Date('2026-05-10T12:00:00.000Z');

function createHarness() {
  const repository = {
    getMcpServerWithTools: vi.fn<RegistryRepository['getMcpServerWithTools']>(async () => ({
      provider: {
        id: 'provider-id',
        slug: 'swiggy',
        displayName: 'Swiggy',
        description: null,
        status: 'active' as const,
      },
      server: {
        id: 'server-id',
        providerId: 'provider-id',
        categoryId: null,
        slug: 'instamart',
        displayName: 'Instamart MCP',
        description: null,
        authBoundary: 'mcp_server' as const,
        status: 'active' as const,
      },
      categorySlug: null,
      endpoints: [
        {
          id: 'local-endpoint-id',
          mcpServerId: 'server-id',
          environment: 'local' as const,
          endpointUrl: 'http://localhost:8787/mcp?token=raw-token',
          transport: 'streamable_http' as const,
          authType: 'none' as const,
          authConfigRef: null,
          status: 'active' as const,
        },
        {
          id: 'uat-endpoint-id',
          mcpServerId: 'server-id',
          environment: 'uat' as const,
          endpointUrl: 'https://provider.example/mcp?code=raw-code&state=raw-state',
          transport: 'streamable_http' as const,
          authType: 'oauth2' as const,
          authConfigRef: 'provider-auth-config:swiggy',
          status: 'active' as const,
        },
      ],
      tools: [],
    })),
    recordDiscoveredMcpTools: vi.fn<RegistryRepository['recordDiscoveredMcpTools']>(
      async (providerSlug, mcpServerSlug, tools, timestamp) =>
        tools.map((tool, index) => ({
          id: `tool-id-${index + 1}`,
          providerSlug,
          mcpServerSlug,
          name: tool.name,
          wireName: tool.wireName,
          displayName: tool.displayName,
          description: tool.description,
          inputSchema: tool.inputSchema,
          outputSchema: tool.outputSchema,
          requiredScopes: tool.requiredScopes,
          riskLevel: 'medium' as const,
          defaultPermission: 'ask_user' as const,
          defaultVisibility: 'hidden' as const,
          status: 'draft' as const,
          discoveredAt: timestamp,
        })),
    ),
    listAdminMcpTools: vi.fn<RegistryRepository['listAdminMcpTools']>(),
    updateAdminMcpTool: vi.fn<RegistryRepository['updateAdminMcpTool']>(),
  };
  const providerClient = {
    callTool: vi.fn<ProviderMcpClient['callTool']>(),
    listTools: vi.fn<NonNullable<ProviderMcpClient['listTools']>>(async () => ({
      ok: true,
      tools: [
        {
          name: 'search_products',
          title: 'Search Products',
          description: 'Search inventory.',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                examples: ['Bearer raw-token'],
                default: 'cookie=raw-cookie',
              },
            },
          },
          outputSchema: { type: 'object' },
        },
      ],
    })),
  };
  const auditWriter = { write: vi.fn<AuditEventWriter['write']>(async () => undefined) };
  const service = new AdminToolDiscoveryService({
    registryRepository: repository,
    providerClient,
    auditWriter,
    environment: 'local',
    now: () => discoveredAt,
  });

  return { auditWriter, providerClient, repository, service };
}

describe('AdminToolDiscoveryService', () => {
  it('discovers the requested configured no-auth endpoint without a provider token', async () => {
    const { providerClient, repository, service } = createHarness();

    const result = await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      endpointEnvironment: 'local',
    });

    expect(result.ok).toBe(true);
    expect(providerClient.listTools).toHaveBeenCalledWith({
      endpointUrl: 'http://localhost:8787/mcp?token=raw-token',
      requestId: 'request-id',
      providerToken: null,
    });
    expect(repository.recordDiscoveredMcpTools).toHaveBeenCalledWith(
      'swiggy',
      'instamart',
      [
        expect.objectContaining({
          name: 'search_products',
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search Products',
          description: 'Search inventory.',
          outputSchema: { type: 'object' },
          requiredScopes: [],
        }),
      ],
      discoveredAt,
    );
    expect(JSON.stringify(repository.recordDiscoveredMcpTools.mock.calls)).not.toMatch(
      /Bearer raw-token|raw-cookie/iu,
    );
  });

  it('returns provider_auth_required_for_discovery for OAuth endpoints until service credentials exist', async () => {
    const { auditWriter, providerClient, service } = createHarness();

    const result = await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      endpointEnvironment: 'uat',
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_auth_required_for_discovery',
        message: 'Provider service credentials are required before this endpoint can be discovered.',
        retryable: false,
      },
    });
    expect(providerClient.listTools).not.toHaveBeenCalled();
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|raw-code|raw-state|provider-auth-config/iu,
    );
  });

  it('writes safe discovery audit metadata with counts, status, environment, request id, and slugs only', async () => {
    const { auditWriter, service } = createHarness();

    await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      endpointEnvironment: 'local',
    });

    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.mcp_tools_discovered',
      actorUserId: 'admin-user-id',
      targetType: 'mcp_server',
      targetId: 'server-id',
      requestId: 'request-id',
      environment: 'local',
      decision: 'allow',
      reason: 'admin.mcp_tools_discovered',
      metadata: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        endpointEnvironment: 'local',
        requestId: 'request-id',
        status: 'success',
        discoveredToolCount: 1,
        persistedToolCount: 1,
      },
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|schema|examples|default|token|cookie|code|state|provider.example/iu,
    );
  });

  it('returns safe provider discovery failures without exposing raw provider data', async () => {
    const { auditWriter, providerClient, repository, service } = createHarness();
    providerClient.listTools.mockResolvedValueOnce({
      ok: false,
      error: {
        code: 'provider_http_error',
        message: 'Provider MCP tool discovery failed. raw-token provider body',
        status: 502,
        retryable: true,
        attempts: 2,
      },
    });

    const result = await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      endpointEnvironment: 'local',
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_http_error',
        message: 'Provider MCP tool discovery failed.',
        status: 502,
        retryable: true,
      },
    });
    expect(repository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /endpointUrl|authConfigRef|raw-token|provider body|raw-cookie|raw-code|raw-state|schema/iu,
    );
  });
});
