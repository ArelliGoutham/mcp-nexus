import { describe, expect, it } from 'vitest';
import {
  McpGatewayService,
  managementToolNames,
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
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search visible Instamart products.',
          riskLevel: 'low',
          defaultPermission: 'ask_user',
        },
      ],
    });
  },
};

describe('management tool service', () => {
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
          wireName: 'swiggy_instamart__search_products',
          displayName: 'Search products',
          description: 'Search visible Instamart products.',
          riskLevel: 'low',
          defaultPermission: 'ask_user',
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
});
