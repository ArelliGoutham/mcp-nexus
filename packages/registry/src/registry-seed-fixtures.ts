import type {
  McpEndpointInput,
  McpServerInput,
  McpToolInput,
  ProviderCategoryInput,
  ProviderInput,
} from './registry-schemas.js';

export interface RegistrySeedFixture {
  readonly categories: readonly ProviderCategoryInput[];
  readonly provider: ProviderInput;
  readonly servers: readonly McpServerInput[];
  readonly endpoints: readonly McpEndpointInput[];
  readonly tools: readonly McpToolInput[];
}

export const localRegistrySeed: RegistrySeedFixture = {
  categories: [
    {
      slug: 'local_testing',
      displayName: 'Local Testing',
      description: 'Local-only MCP servers used for developer validation.',
      status: 'active',
    },
  ],
  provider: {
    slug: 'local_test',
    displayName: 'Local Test Provider',
    description: 'Internal provider for no-auth local MCP validation.',
    status: 'active',
  },
  servers: [
    {
      providerSlug: 'local_test',
      slug: 'echo',
      displayName: 'Local Echo MCP',
      description: 'Local no-auth MCP fixture for request routing validation.',
      categorySlug: 'local_testing',
      authBoundary: 'mcp_server',
      status: 'active',
    },
  ],
  endpoints: [
    {
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      environment: 'local',
      endpointUrl: 'http://127.0.0.1:5050/mcp',
      transport: 'streamable_http',
      authType: 'none',
      authConfigRef: null,
      status: 'active',
    },
  ],
  tools: [
    {
      providerSlug: 'local_test',
      mcpServerSlug: 'echo',
      name: 'echo',
      wireName: 'local_test_echo__echo',
      displayName: 'Echo',
      description: 'Returns the provided input for local validation.',
      inputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
        required: ['message'],
      },
      outputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
        },
      },
      requiredScopes: [],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
  ],
};

export const swiggyRegistrySeed: RegistrySeedFixture = {
  categories: [
    {
      slug: 'food_delivery',
      displayName: 'Food Delivery',
      description: 'Restaurant discovery and food ordering MCP servers.',
      status: 'active',
    },
    {
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: 'Fast grocery and convenience catalog MCP servers.',
      status: 'active',
    },
    {
      slug: 'dining',
      displayName: 'Dining',
      description: 'Dining discovery and reservation MCP servers.',
      status: 'active',
    },
  ],
  provider: {
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: 'Swiggy-hosted MCP server examples for Phase 1 validation.',
    status: 'active',
  },
  servers: [
    {
      providerSlug: 'swiggy',
      slug: 'food',
      displayName: 'Swiggy Food',
      description: 'Food restaurant search and ordering MCP server.',
      categorySlug: 'food_delivery',
      authBoundary: 'provider',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: 'Instamart product catalog MCP server.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Swiggy Dineout',
      description: 'Dining discovery MCP server with isolated auth metadata.',
      categorySlug: 'dining',
      authBoundary: 'mcp_server',
      status: 'active',
    },
  ],
  endpoints: [
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/food',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'dineout',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/dineout',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'mcp-auth-config:swiggy-dineout',
      status: 'draft',
    },
  ],
  tools: [
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'food',
      name: 'search_restaurants',
      wireName: 'swiggy_food__search_restaurants',
      displayName: 'Search restaurants',
      description: 'Searches restaurants available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['restaurants.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches Instamart products available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    },
    {
      providerSlug: 'swiggy',
      mcpServerSlug: 'dineout',
      name: 'search_restaurants',
      wireName: 'swiggy_dineout__search_restaurants',
      displayName: 'Search dining restaurants',
      description: 'Searches dining restaurants available to the user.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['dining.read'],
      riskLevel: 'low',
      defaultPermission: 'ask_user',
      defaultVisibility: 'visible',
      status: 'active',
    },
  ],
};

export const defaultRegistrySeeds = [localRegistrySeed, swiggyRegistrySeed] as const;
