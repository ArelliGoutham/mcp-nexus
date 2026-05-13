import type { AuditEventWriter } from '@pine-connect/audit';
import type { RegistryRepository } from '@pine-connect/registry';
import type { ProviderMcpClient } from '@pine-connect/router';
import { describe, expect, it, vi } from 'vitest';
import { AdminToolDiscoveryService } from '../admin-tool-discovery-service.js';

const discoveredAt = new Date('2026-05-10T12:00:00.000Z');

function createHarness() {
  const repository = {
    getMcpServerWithTools: vi.fn<RegistryRepository['getMcpServerWithTools']>(() =>
      Promise.resolve({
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
      }),
    ),
    recordDiscoveredMcpTools: vi.fn<RegistryRepository['recordDiscoveredMcpTools']>(
      (providerSlug, mcpServerSlug, tools, timestamp) =>
        Promise.resolve(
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
    ),
    listAdminMcpTools: vi.fn<RegistryRepository['listAdminMcpTools']>(),
    updateAdminMcpTool: vi.fn<RegistryRepository['updateAdminMcpTool']>(),
  };
  const providerClient = {
    callTool: vi.fn<ProviderMcpClient['callTool']>(),
    listTools: vi.fn<NonNullable<ProviderMcpClient['listTools']>>(() =>
      Promise.resolve({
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
      }),
    ),
  };
  const auditWriter = {
    write: vi.fn<AuditEventWriter['write']>(() => Promise.resolve(undefined)),
  };
  const service = new AdminToolDiscoveryService({
    registryRepository: repository,
    providerClient,
    auditWriter,
    environment: 'local',
    now: () => discoveredAt,
  });

  return { auditWriter, providerClient, repository, service };
}

function getFirstDiscoveredTools(
  repository: ReturnType<typeof createHarness>['repository'],
): Parameters<RegistryRepository['recordDiscoveredMcpTools']>[2] {
  const [call] = repository.recordDiscoveredMcpTools.mock.calls;

  if (!call) {
    throw new Error('Expected discovered tools to be recorded.');
  }

  return call[2];
}

function getFirstAuditEvent(
  auditWriter: ReturnType<typeof createHarness>['auditWriter'],
): Parameters<AuditEventWriter['write']>[0] {
  const [call] = auditWriter.write.mock.calls;

  if (!call) {
    throw new Error('Expected audit event to be written.');
  }

  return call[0];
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

  it('preserves provider-native tool names and generates distinct safe wire names', async () => {
    const { repository, providerClient, service } = createHarness();
    providerClient.listTools.mockResolvedValueOnce({
      ok: true,
      tools: [
        {
          name: 'search.products',
          title: 'Search Products',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
        },
        {
          name: 'search/products',
          title: 'Search Products Alternate',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
        },
      ],
    });

    const result = await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      endpointEnvironment: 'local',
    });

    expect(result.ok).toBe(true);
    const discoveredTools = getFirstDiscoveredTools(repository);
    expect(discoveredTools[0]?.name).toBe('search.products');
    expect(discoveredTools[0]?.wireName).toMatch(
      /^swiggy_instamart__search_products_[a-f0-9]{8}$/u,
    );
    expect(discoveredTools[1]?.name).toBe('search/products');
    expect(discoveredTools[1]?.wireName).toMatch(
      /^swiggy_instamart__search_products_[a-f0-9]{8}$/u,
    );
    expect(discoveredTools?.[0]?.wireName).not.toBe(discoveredTools?.[1]?.wireName);
  });

  it('generates bounded wire names for valid long provider, server, and native tool names', async () => {
    const { repository, providerClient, service } = createHarness();
    const providerSlug = 'p'.repeat(80);
    const mcpServerSlug = 's'.repeat(80);
    const nativeToolName = `lookup.${'x'.repeat(232)}`;
    providerClient.listTools.mockResolvedValueOnce({
      ok: true,
      tools: [
        {
          name: nativeToolName,
          title: 'Lookup Products',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
        },
      ],
    });

    const result = await service.discoverTools({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      providerSlug,
      mcpServerSlug,
      endpointEnvironment: 'local',
    });

    expect(result.ok).toBe(true);
    const discoveredTools = getFirstDiscoveredTools(repository);
    expect(discoveredTools[0]?.name).toBe(nativeToolName);
    expect(discoveredTools[0]?.wireName).toMatch(
      new RegExp(`^${providerSlug}_${mcpServerSlug}__lookup_x+_[a-f0-9]{8}$`, 'u'),
    );
    expect(discoveredTools?.[0]?.wireName.length).toBeLessThanOrEqual(240);
  });

  it('returns a safe discovery validation failure when provider tool metadata is invalid', async () => {
    const { auditWriter, providerClient, repository, service } = createHarness();
    providerClient.listTools.mockResolvedValueOnce({
      ok: true,
      tools: [
        {
          name: ' ',
          title: 'Bad provider token raw-token',
          description: 'Provider returned invalid metadata with raw-cookie',
          inputSchema: { type: 'object', default: 'raw-token' },
          outputSchema: { type: 'object' },
        },
      ],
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
        code: 'provider_invalid_json',
        message: 'Provider MCP tool discovery failed.',
        retryable: false,
      },
    });
    expect(repository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /Bad provider token|raw-token|raw-cookie|schema|default/iu,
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
        message:
          'Provider service credentials are required before this endpoint can be discovered.',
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

  it('audits tool metadata updates using safe wire names without native provider tool names', async () => {
    const { auditWriter, repository, service } = createHarness();
    repository.updateAdminMcpTool.mockResolvedValueOnce({
      id: 'tool-id-1',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'lookup.raw-token',
      wireName: 'swiggy_instamart__lookup_raw_token_1234abcd',
      displayName: 'Lookup',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: [],
      riskLevel: 'medium',
      defaultPermission: 'ask_user',
      defaultVisibility: 'hidden',
      status: 'draft',
      discoveredAt,
    });

    await service.updateToolMetadata({
      actorUserId: 'admin-user-id',
      requestId: 'request-id',
      toolId: 'tool-id-1',
      input: {
        displayName: 'Lookup',
        description: null,
        riskLevel: 'medium',
        defaultPermission: 'ask_user',
        defaultVisibility: 'hidden',
        status: 'draft',
      },
    });

    const auditEvent = getFirstAuditEvent(auditWriter);
    expect(auditEvent.eventType).toBe('admin.mcp_tool_metadata_updated');
    expect(auditEvent.metadata).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      wireName: 'swiggy_instamart__lookup_raw_token_1234abcd',
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(/lookup\.raw-token/iu);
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
