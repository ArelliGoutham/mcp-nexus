import type { RegistryRepository } from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';

describe('RegistryConnectorCatalog', () => {
  it('maps registry catalog rows to gateway connector items and strips gateway-only context before repository call', async () => {
    const listMcpServerCatalog = vi.fn(() =>
      Promise.resolve([
        {
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          mcpServerSlug: 'instamart',
          mcpServerDisplayName: 'Swiggy Instamart',
          description: null,
          categorySlug: 'quick_commerce',
          authBoundary: 'provider',
          authType: 'oauth2',
          transport: 'streamable_http',
          toolCount: 1,
        },
      ]),
    );
    const repository = {
      listMcpServerCatalog,
      getMcpServerWithTools: vi.fn(),
    } as unknown as RegistryRepository;
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.listConnectors({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        categorySlug: 'quick_commerce',
      }),
    ).resolves.toEqual([
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: null,
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: 1,
      },
    ]);
    expect(listMcpServerCatalog).toHaveBeenCalledWith({
      environment: 'local',
      providerSlug: 'swiggy',
      categorySlug: 'quick_commerce',
    });
  });

  it('filters connector details to active visible tools for the current environment', async () => {
    const getMcpServerWithTools = vi.fn(() =>
      Promise.resolve({
        provider: {
          id: 'provider-id',
          slug: 'swiggy',
          displayName: 'Swiggy',
          description: null,
          status: 'active',
        },
        server: {
          id: 'server-id',
          providerId: 'provider-id',
          categoryId: 'category-id',
          slug: 'instamart',
          displayName: 'Swiggy Instamart',
          description: null,
          authBoundary: 'provider',
          status: 'active',
        },
        categorySlug: 'quick_commerce',
        endpoints: [
          {
            id: 'endpoint-local',
            mcpServerId: 'server-id',
            environment: 'local',
            endpointUrl: 'http://127.0.0.1:9001/mcp',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            status: 'active',
          },
          {
            id: 'endpoint-uat',
            mcpServerId: 'server-id',
            environment: 'uat',
            endpointUrl: 'https://uat.example.com/mcp',
            transport: 'sse',
            authType: 'oauth2',
            authConfigRef: 'provider-auth-config:swiggy',
            status: 'active',
          },
          {
            id: 'endpoint-dev',
            mcpServerId: 'server-id',
            environment: 'dev',
            endpointUrl: 'https://dev.example.com/mcp',
            transport: 'streamable_http',
            authType: 'oauth2',
            authConfigRef: 'provider-auth-config:swiggy',
            status: 'draft',
          },
        ],
        tools: [
          {
            id: 'tool-1',
            mcpServerId: 'server-id',
            name: 'search_products',
            wireName: 'swiggy_instamart__search_products',
            displayName: 'Search products',
            description: 'Search Swiggy Instamart products.',
            inputSchema: {},
            outputSchema: {},
            requiredScopes: ['products.read'],
            riskLevel: 'low',
            defaultPermission: 'allow_after_connection',
            defaultVisibility: 'visible',
            status: 'active',
          },
          {
            id: 'tool-2',
            mcpServerId: 'server-id',
            name: 'delete_catalog',
            wireName: 'swiggy_instamart__delete_catalog',
            displayName: 'Delete catalog',
            description: null,
            inputSchema: {},
            outputSchema: {},
            requiredScopes: ['catalog.write'],
            riskLevel: 'restricted',
            defaultPermission: 'deny',
            defaultVisibility: 'hidden',
            status: 'active',
          },
          {
            id: 'tool-3',
            mcpServerId: 'server-id',
            name: 'sync_catalog',
            wireName: 'swiggy_instamart__sync_catalog',
            displayName: 'Sync catalog',
            description: null,
            inputSchema: {},
            outputSchema: {},
            requiredScopes: ['catalog.write'],
            riskLevel: 'medium',
            defaultPermission: 'ask_user',
            defaultVisibility: 'visible',
            status: 'draft',
          },
        ],
      }),
    );
    const repository = {
      listMcpServerCatalog: vi.fn(),
      getMcpServerWithTools,
    } as unknown as RegistryRepository;
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toEqual({
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      providerStatus: 'active',
      mcpServerSlug: 'instamart',
      mcpServerDisplayName: 'Swiggy Instamart',
      mcpServerStatus: 'active',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      authType: 'none',
      transport: 'streamable_http',
      tools: [
        {
          name: 'search_products',
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search Swiggy Instamart products.',
          riskLevel: 'low',
          defaultPermission: 'allow_after_connection',
          requiredScopes: ['products.read'],
        },
      ],
    });
    expect(getMcpServerWithTools).toHaveBeenCalledWith('swiggy', 'instamart');
  });

  it('returns null when repository returns null', async () => {
    const repository = {
      listMcpServerCatalog: vi.fn(),
      getMcpServerWithTools: vi.fn(() => Promise.resolve(null)),
    } as unknown as RegistryRepository;
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toBeNull();
  });

  it('returns null when provider is disabled', async () => {
    const repository = createDetailsRepository({ providerStatus: 'disabled' });
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toBeNull();
  });

  it('returns null when server is disabled', async () => {
    const repository = createDetailsRepository({ serverStatus: 'disabled' });
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toBeNull();
  });

  it('returns null when there is no active endpoint for requested environment', async () => {
    const repository = createDetailsRepository({
      endpointEnvironment: 'uat',
      endpointStatus: 'active',
    });
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toBeNull();
  });

  it('returns null when the requested environment endpoint is draft', async () => {
    const repository = createDetailsRepository({ endpointStatus: 'draft' });
    const catalog = new RegistryConnectorCatalog(repository);

    await expect(
      catalog.getConnectorDetails({
        environment: 'local',
        requestId: 'req-catalog',
        user: { id: 'user-1', roles: ['end_user'] },
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
      }),
    ).resolves.toBeNull();
  });
});

function createDetailsRepository({
  providerStatus = 'active',
  serverStatus = 'active',
  endpointEnvironment = 'local',
  endpointStatus = 'active',
}: {
  readonly providerStatus?: 'active' | 'disabled';
  readonly serverStatus?: 'active' | 'disabled';
  readonly endpointEnvironment?: 'local' | 'uat';
  readonly endpointStatus?: 'active' | 'draft';
} = {}): RegistryRepository {
  return {
    listMcpServerCatalog: vi.fn(),
    getMcpServerWithTools: vi.fn(() =>
      Promise.resolve({
        provider: {
          id: 'provider-id',
          slug: 'swiggy',
          displayName: 'Swiggy',
          description: null,
          status: providerStatus,
        },
        server: {
          id: 'server-id',
          providerId: 'provider-id',
          categoryId: 'category-id',
          slug: 'instamart',
          displayName: 'Swiggy Instamart',
          description: null,
          authBoundary: 'provider',
          status: serverStatus,
        },
        categorySlug: 'quick_commerce',
        endpoints: [
          {
            id: 'endpoint-id',
            mcpServerId: 'server-id',
            environment: endpointEnvironment,
            endpointUrl: 'http://127.0.0.1:9001/mcp',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            status: endpointStatus,
          },
        ],
        tools: [],
      }),
    ),
  } as unknown as RegistryRepository;
}
