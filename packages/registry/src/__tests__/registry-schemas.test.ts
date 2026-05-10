import { describe, expect, it } from 'vitest';
import {
  adminMcpEndpointSafeSummarySchema,
  adminMcpToolSummarySchema,
  discoveredMcpToolInputSchema,
  mcpEndpointInputSchema,
  mcpEndpointUpdateInputSchema,
  mcpServerInputSchema,
  mcpToolInputSchema,
  mcpToolUpdateInputSchema,
  providerInputSchema,
} from '../registry-schemas.js';

describe('registry schemas', () => {
  it('accepts provider-level and mcp-server-level auth boundaries', () => {
    expect(
      mcpServerInputSchema.parse({
        providerSlug: 'swiggy',
        slug: 'food',
        displayName: 'Swiggy Food',
        description: 'Food ordering MCP server.',
        categorySlug: 'food_delivery',
        authBoundary: 'provider',
        status: 'active',
      }).authBoundary,
    ).toBe('provider');

    expect(
      mcpServerInputSchema.parse({
        providerSlug: 'swiggy',
        slug: 'dineout',
        displayName: 'Swiggy Dineout',
        description: 'Dining discovery MCP server.',
        categorySlug: 'dining',
        authBoundary: 'mcp_server',
        status: 'active',
      }).authBoundary,
    ).toBe('mcp_server');
  });

  it('normalizes display inputs without accepting unsafe slugs', () => {
    expect(
      providerInputSchema.parse({
        slug: 'swiggy',
        displayName: '  Swiggy  ',
        description: '  Consumer services  ',
        status: 'active',
      }),
    ).toMatchObject({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: 'Consumer services',
      status: 'active',
    });

    expect(() =>
      providerInputSchema.parse({
        slug: 'Swiggy Food',
        displayName: 'Swiggy',
        status: 'active',
      }),
    ).toThrow();
  });

  it('applies provider and tool defaults while normalizing blank descriptions', () => {
    expect(
      providerInputSchema.parse({
        slug: 'swiggy',
        displayName: 'Swiggy',
        description: '   ',
      }),
    ).toMatchObject({
      description: null,
      status: 'draft',
    });

    expect(
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: '   ',
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toMatchObject({
      description: null,
      inputSchema: {},
      outputSchema: {},
      requiredScopes: [],
      defaultVisibility: 'visible',
      status: 'draft',
    });
  });

  it('allows discovered provider tool names that differ from Pine Connect wire names', () => {
    const discoveredTool = discoveredMcpToolInputSchema.parse({
      name: 'search.products',
      wireName: 'swiggy_instamart__search_products_a1b2c3d4',
      displayName: 'Search Products',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: [],
    });

    expect(discoveredTool.name).toBe('search.products');
    expect(() =>
      adminMcpToolSummarySchema.parse({
        id: '11111111-1111-4111-8111-111111111111',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search/products',
        wireName: 'swiggy_instamart__search_products_d4c3b2a1',
        displayName: 'Search Products',
        description: null,
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: [],
        riskLevel: 'medium',
        defaultPermission: 'ask_user',
        defaultVisibility: 'hidden',
        status: 'draft',
        discoveredAt: null,
      }),
    ).not.toThrow();
  });

  it('blocks no-auth production endpoints at registry validation', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'prod',
        endpointUrl: 'https://local.example.invalid/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }),
    ).toThrow();
  });

  it('accepts local http endpoint URLs for local registry validation', () => {
    expect(
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        endpointUrl: 'http://127.0.0.1:5050/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }).endpointUrl,
    ).toBe('http://127.0.0.1:5050/mcp');
  });

  it('accepts provider and MCP auth config reference metadata', () => {
    for (const authConfigRef of [
      'provider-auth-config:swiggy',
      'mcp-auth-config:swiggy-dineout',
    ]) {
      expect(
        mcpEndpointInputSchema.parse({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          environment: 'dev',
          endpointUrl: 'https://mcp.swiggy.example/instamart',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef,
          status: 'active',
        }).authConfigRef,
      ).toBe(authConfigRef);
    }
  });

  it('accepts OAuth endpoints for every environment', () => {
    for (const environment of ['local', 'dev', 'uat', 'prod'] as const) {
      expect(
        mcpEndpointInputSchema.parse({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          environment,
          endpointUrl: `https://mcp.swiggy.example/${environment}/instamart`,
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:swiggy',
          status: 'active',
        }).environment,
      ).toBe(environment);
    }
  });

  it('rejects oauth2 endpoints without auth config references', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: null,
        status: 'active',
      }),
    ).toThrow('OAuth endpoints require an auth config reference.');
  });

  it('rejects no-auth endpoints with auth config references', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        endpointUrl: 'http://127.0.0.1:5050/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).toThrow('No-auth endpoints cannot have an auth config reference.');
  });

  it('accepts oauth2 endpoints with provider auth config references', () => {
    expect(
      mcpEndpointInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }).authConfigRef,
    ).toBe('provider-auth-config:swiggy');
  });

  it('accepts local no-auth endpoints without auth config references', () => {
    expect(
      mcpEndpointInputSchema.parse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        endpointUrl: 'http://127.0.0.1:5050/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }).authConfigRef,
    ).toBeNull();
  });

  it('rejects unsafe auth config references', () => {
    for (const authConfigRef of [
      'https://secrets.example.invalid/oauth',
      'abc.def.ghi',
      'FAKE_STRIPE_TEST_KEY_abc123',
      'provider-auth-config:Swiggy',
      ' provider-auth-config:swiggy',
      'provider-auth-config:swiggy ',
      'provider-auth-config:swiggy dineout',
      'vault-auth-config:swiggy',
    ]) {
      expect(() =>
        mcpEndpointInputSchema.parse({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          environment: 'dev',
          endpointUrl: 'https://mcp.swiggy.example/instamart',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef,
          status: 'active',
        }),
      ).toThrow();
    }
  });

  it('rejects non-http endpoint URL schemes', () => {
    for (const endpointUrl of ['ftp://example.com/mcp', 'mailto:test@example.com']) {
      expect(() =>
        mcpEndpointInputSchema.parse({
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          environment: 'dev',
          endpointUrl,
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:swiggy',
          status: 'active',
        }),
      ).toThrow();
    }
  });

  it('rejects endpoint URLs that embed credentials', () => {
    expect(() =>
      mcpEndpointInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://user:pass@example.com/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).toThrow();
  });

  it('parses MCP endpoint update inputs without provider or server slugs', () => {
    const update = mcpEndpointUpdateInputSchema.parse({
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'sse',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'disabled',
    });

    expect(update).toEqual({
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'sse',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'disabled',
    });
    expect(update).not.toHaveProperty('providerSlug');
    expect(update).not.toHaveProperty('mcpServerSlug');
    expect(update).not.toHaveProperty('environment');

    expect(() =>
      mcpEndpointUpdateInputSchema.parse({
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).toThrow('No-auth endpoints cannot have an auth config reference.');
  });

  it('parses safe admin MCP endpoint summaries without raw URL or auth config fields', () => {
    const summary = adminMcpEndpointSafeSummarySchema.parse({
      id: 'a2a8b10f-a2db-4596-aad7-30e6869f0d83',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointHost: 'mcp.swiggy.example',
      endpointPath: '/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      hasAuthConfigRef: true,
      status: 'active',
    });

    expect(summary).toEqual({
      id: 'a2a8b10f-a2db-4596-aad7-30e6869f0d83',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointHost: 'mcp.swiggy.example',
      endpointPath: '/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      hasAuthConfigRef: true,
      status: 'active',
    });
    expect(summary).not.toHaveProperty('endpointUrl');
    expect(summary).not.toHaveProperty('authConfigRef');

    expect(() =>
      adminMcpEndpointSafeSummarySchema.parse({
        ...summary,
        endpointUrl: 'https://mcp.swiggy.example/instamart?token=secret',
        authConfigRef: 'provider-auth-config:swiggy',
      }),
    ).toThrow();
  });

  it('accepts tool schemas, required scopes, and permission defaults', () => {
    const tool = mcpToolInputSchema.parse({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches grocery products.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
        },
        required: ['query'],
      },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    });

    expect(tool.requiredScopes).toEqual(['products.read']);
    expect(tool.wireName).toBe('swiggy_instamart__search_products');
  });

  it('rejects non-json values inside tool schemas', () => {
    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: undefined },
          },
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();

    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          validate: () => true,
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();
  });

  it('rejects built-in object instances inside tool schemas', () => {
    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: /not-json/u,
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();

    expect(() =>
      mcpToolInputSchema.parse({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: {
          type: 'object',
          generatedAt: new Date('2026-05-06T00:00:00.000Z'),
        },
        outputSchema: { type: 'object' },
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
      }),
    ).toThrow();
  });

  it('accepts reviewed admin MCP tool metadata updates', () => {
    const update = mcpToolUpdateInputSchema.parse({
      displayName: 'Search products',
      description: 'Find products visible to the connected customer.',
      riskLevel: 'high',
      defaultPermission: 'ask_user',
      defaultVisibility: 'hidden',
      status: 'active',
    });

    expect(update).toEqual({
      displayName: 'Search products',
      description: 'Find products visible to the connected customer.',
      riskLevel: 'high',
      defaultPermission: 'ask_user',
      defaultVisibility: 'hidden',
      status: 'active',
    });
  });

  it('accepts safe admin MCP tool summaries with discovery metadata only', () => {
    const summary = adminMcpToolSummarySchema.parse({
      id: '8f8b5f45-937e-44e2-b9f8-3b09700ad2b7',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches grocery products.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'medium',
      defaultPermission: 'ask_user',
      defaultVisibility: 'hidden',
      status: 'draft',
      discoveredAt: new Date('2026-05-10T07:30:00.000Z'),
    });

    expect(summary.providerSlug).toBe('swiggy');
    expect(summary.discoveredAt?.toISOString()).toBe('2026-05-10T07:30:00.000Z');
    expect(summary).not.toHaveProperty('endpointUrl');
    expect(summary).not.toHaveProperty('authConfigRef');
  });

  it('sanitizes discovered tool schemas before persistence', () => {
    const discovered = discoveredMcpToolInputSchema.parse({
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: 'Searches grocery products.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            examples: ['normal query', 'FAKE_STRIPE_TEST_KEY_51MxTOKENSECRET'],
            default: 'raw-token',
            const: 'raw-secret',
            enum: ['safe_value', 'ghp_1234567890abcdef1234567890abcdef1234'],
          },
        },
      },
      outputSchema: {
        type: 'object',
        example: {
          cookie: 'raw-cookie',
        },
      },
      requiredScopes: ['products.read'],
    });

    expect(discovered.inputSchema).toEqual({
      type: 'object',
      properties: {
        query: {
          type: 'string',
          enum: ['safe_value'],
        },
      },
    });
    expect(discovered.outputSchema).toEqual({ type: 'object' });
  });
});
