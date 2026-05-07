import { describe, expect, it } from 'vitest';
import {
  McpGatewayService,
  managementToolNames,
  type GatewayToolDefinition,
  type ManagementToolName,
  type ConnectorCatalogPort,
} from '../index.js';

const context = {
  requestId: 'req-mcp-test',
  environment: 'local',
  appBaseUrl: 'http://localhost:3000',
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    roles: ['end_user'],
  },
} as const;

const catalog: ConnectorCatalogPort = {
  listConnectors() {
    return Promise.resolve([
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Instamart',
        description: 'Search grocery and convenience products.',
        categorySlug: 'food',
        authBoundary: 'mcp_server',
        authType: 'oauth2',
        transport: 'streamable_http',
        toolCount: 1,
      },
    ]);
  },
  getConnectorDetails({ providerSlug, mcpServerSlug }) {
    if (providerSlug !== 'swiggy' || mcpServerSlug !== 'instamart') {
      return Promise.resolve(null);
    }

    return Promise.resolve({
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      providerStatus: 'active',
      mcpServerSlug: 'instamart',
      mcpServerDisplayName: 'Instamart',
      mcpServerStatus: 'active',
      description: 'Search grocery and convenience products.',
      categorySlug: 'food',
      authBoundary: 'mcp_server',
      authType: 'oauth2',
      transport: 'streamable_http',
      tools: [
        {
          name: 'search_products',
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search visible Instamart products.',
          requiredScopes: ['products.read'],
          riskLevel: 'low',
          defaultPermission: 'ask_user',
        },
      ],
    });
  },
};

describe('management tool service', () => {
  it('types gateway tool definition names as management tool names', () => {
    const service = new McpGatewayService({ catalog });
    const definitions: readonly GatewayToolDefinition[] =
      service.listToolDefinitions();
    const names: readonly ManagementToolName[] = definitions.map(
      (tool) => tool.name,
    );

    expect(names).toEqual(managementToolNames);
  });

  it('lists management tool definitions in tool-name order', () => {
    const service = new McpGatewayService({ catalog });

    expect(service.listToolDefinitions().map((tool) => tool.name)).toEqual(
      managementToolNames,
    );
  });

  it('lists catalog connectors without exposing raw credential words', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'list_connectors',
      arguments: {},
      context,
    });

    expect(result.content).toEqual([
      { type: 'text', text: 'Pine Connect found 1 connector(s).' },
    ]);
    expect(result.structuredContent).toEqual({
      connectors: [
        {
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          mcpServerSlug: 'instamart',
          mcpServerDisplayName: 'Instamart',
          description: 'Search grocery and convenience products.',
          categorySlug: 'food',
          authBoundary: 'mcp_server',
          authType: 'oauth2',
          transport: 'streamable_http',
          toolCount: 1,
        },
      ],
    });
    expect(JSON.stringify(result).toLowerCase()).not.toMatch(/token|cookie/u);
  });

  it('treats omitted list connector arguments as empty input', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'list_connectors',
      arguments: undefined,
      context,
    });

    expect(result.content).toEqual([
      { type: 'text', text: 'Pine Connect found 1 connector(s).' },
    ]);
  });

  it('forwards list filters and request context to the catalog port', async () => {
    const listInputs: unknown[] = [];
    const service = new McpGatewayService({
      catalog: {
        ...catalog,
        listConnectors(input) {
          listInputs.push(input);
          return Promise.resolve([]);
        },
      },
    });

    await service.callTool({
      name: 'list_connectors',
      arguments: { providerSlug: 'swiggy', categorySlug: 'food' },
      context,
    });

    expect(listInputs).toEqual([
      {
        environment: 'local',
        providerSlug: 'swiggy',
        categorySlug: 'food',
        requestId: 'req-mcp-test',
        user: context.user,
      },
    ]);
  });

  it('returns connector details with visible tool metadata', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'get_connector_details',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(result.structuredContent).toEqual({
      connector: {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Instamart',
        authBoundary: 'mcp_server',
      },
      tools: [
        {
          name: 'search_products',
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search visible Instamart products.',
          requiredScopes: ['products.read'],
          riskLevel: 'low',
          defaultPermission: 'ask_user',
        },
      ],
    });
  });

  it('forwards request context to the connector details catalog port', async () => {
    const detailInputs: unknown[] = [];
    const service = new McpGatewayService({
      catalog: {
        ...catalog,
        getConnectorDetails(input) {
          detailInputs.push(input);
          return catalog.getConnectorDetails(input);
        },
      },
    });

    await service.callTool({
      name: 'get_connector_details',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(detailInputs).toEqual([
      {
        environment: 'local',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        requestId: 'req-mcp-test',
        user: context.user,
      },
    ]);
  });

  it('returns a safe not-found error for missing connector details', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({
        name: 'get_connector_details',
        arguments: { providerSlug: 'swiggy', mcpServerSlug: 'dineout' },
        context,
      }),
    ).resolves.toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect could not find that connector.',
        },
      ],
    });
  });

  it('returns a safe disconnected placeholder', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'get_connected_connectors',
      arguments: {},
      context,
    });

    expect(result).toEqual({
      content: [
        {
          type: 'text',
          text: 'Pine Connect connection state is not available yet.',
        },
      ],
      structuredContent: {
        connectionStateAvailable: false,
        connections: [],
      },
    });
  });

  it('treats omitted connected connector arguments as empty input', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'get_connected_connectors',
      arguments: undefined,
      context,
    });

    expect(result.structuredContent).toEqual({
      connectionStateAvailable: false,
      connections: [],
    });
  });

  it('returns a safe connection placeholder with the connector management URL', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'start_connector_connection',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(result).toEqual({
      content: [
        {
          type: 'text',
          text: 'Pine Connect connection flows are not available yet.',
        },
      ],
      structuredContent: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        connectionFlowAvailable: false,
        connectorManagementUrl: 'http://localhost:3000/auth/pine-connect',
      },
    });
  });

  it('returns a real connection deep link when a management link provider is configured', async () => {
    const service = new McpGatewayService({
      catalog,
      managementLinks: {
        createLink(input) {
          return Promise.resolve({
            available: true,
            url: `http://localhost:3000/connectors/${input.providerSlug}/${input.mcpServerSlug}/connect?session=opaque-token`,
            expiresAt: new Date('2026-05-07T00:10:00.000Z'),
          });
        },
      },
    });

    const result = await service.callTool({
      name: 'start_connector_connection',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(result).toEqual({
      content: [
        {
          type: 'text',
          text: 'Open the Pine Connect link to connect Swiggy Instamart.',
        },
      ],
      structuredContent: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        connectionFlowAvailable: true,
        connectionUrl:
          'http://localhost:3000/connectors/swiggy/instamart/connect?session=opaque-token',
        expiresAt: '2026-05-07T00:10:00.000Z',
      },
    });
  });

  it('returns a safe permissions placeholder with the connector management URL', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'manage_connector_permissions',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(result).toEqual({
      content: [
        {
          type: 'text',
          text: 'Pine Connect permission management is not available yet.',
        },
      ],
      structuredContent: {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        permissionManagementAvailable: false,
        connectorManagementUrl: 'http://localhost:3000/auth/pine-connect',
      },
    });
  });

  it('returns a real permissions deep link when a management link provider is configured', async () => {
    const service = new McpGatewayService({
      catalog,
      managementLinks: {
        createLink(input) {
          return Promise.resolve({
            available: true,
            url: `http://localhost:3000/connectors/${input.providerSlug}/${input.mcpServerSlug}/permissions?session=opaque-token`,
            expiresAt: new Date('2026-05-07T00:10:00.000Z'),
          });
        },
      },
    });

    const result = await service.callTool({
      name: 'manage_connector_permissions',
      arguments: { providerSlug: 'swiggy', mcpServerSlug: 'instamart' },
      context,
    });

    expect(result.structuredContent).toEqual({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      permissionManagementAvailable: true,
      permissionsUrl:
        'http://localhost:3000/connectors/swiggy/instamart/permissions?session=opaque-token',
      expiresAt: '2026-05-07T00:10:00.000Z',
    });
  });

  it('returns a safe error for unknown tools', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({ name: 'unknown_tool', arguments: {}, context }),
    ).resolves.toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect does not expose the requested tool.',
        },
      ],
    });
  });

  it('rejects invalid connector arguments without leaking supplied credential values', async () => {
    const service = new McpGatewayService({ catalog });

    const result = await service.callTool({
      name: 'get_connector_details',
      arguments: {
        providerSlug: 'TokenSecret',
        mcpServerSlug: 'cookie=session-secret',
      },
      context,
    });

    expect(result).toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect received invalid tool arguments.',
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('TokenSecret');
    expect(JSON.stringify(result)).not.toContain('cookie=session-secret');
  });

  it('rejects extra connector argument properties safely', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({
        name: 'start_connector_connection',
        arguments: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          extra: 'value',
        },
        context,
      }),
    ).resolves.toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect received invalid tool arguments.',
        },
      ],
    });
  });

  it('rejects missing connector reference arguments safely', async () => {
    const service = new McpGatewayService({ catalog });

    await expect(
      service.callTool({
        name: 'start_connector_connection',
        arguments: undefined,
        context,
      }),
    ).resolves.toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Pine Connect received invalid tool arguments.',
        },
      ],
    });
  });
});
