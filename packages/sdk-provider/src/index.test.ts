import { describe, expect, it } from 'vitest';
import {
  ProviderSdkValidationError,
  createEndpointMetadata,
  createMcpServerMetadata,
  createProviderMetadata,
  createProviderSubmissionArtifact,
  createToolMetadata,
  validateProviderSubmissionArtifact,
} from './index.js';

const validProvider = () =>
  createProviderMetadata({
    slug: 'local-commerce',
    displayName: 'Local Commerce',
    description: 'Safe local commerce provider metadata.',
    supportEmail: 'support@example.invalid',
    documentationUrl: 'https://docs.example.invalid/local-commerce',
    categorySlug: 'commerce',
    businessMetadata: {
      compliance: 'sandbox',
      nested: { publicReference: 'docs-only' },
    },
  });

const validEndpoint = () =>
  createEndpointMetadata({
    environment: 'dev',
    endpointUrl: 'https://mcp.example.invalid/mcp',
    transport: 'streamable_http',
    authType: 'oauth2',
    authConfigRef: 'mcp-auth-config:local-commerce',
    status: 'draft',
    authMetadata: { audience: 'local-commerce' },
    authSecret: 'must-not-export',
  });

const validTool = () =>
  createToolMetadata({
    name: 'search',
    displayName: 'Search products',
    description: 'Searches the product catalog.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
    },
    outputSchema: {
      type: 'object',
      properties: {
        results: { type: 'array' },
      },
    },
    riskLevel: 'low',
    defaultPermission: 'allow_after_connection',
    defaultVisibility: 'visible',
    permissionGroup: 'catalog.read',
    requiredScopes: ['catalog.read'],
    requiresConfirmation: false,
  });

describe('provider SDK metadata builders', () => {
  it('exports sanitized provider submission artifacts', () => {
    const artifact = createProviderSubmissionArtifact({
      provider: validProvider(),
      mcpServers: [
        createMcpServerMetadata({
          slug: 'commerce',
          displayName: 'Commerce MCP',
          description: 'Commerce tools.',
          authBoundary: 'mcp_server',
          endpoints: [validEndpoint()],
          tools: [validTool()],
        }),
      ],
    });

    expect(validateProviderSubmissionArtifact(artifact)).toEqual({
      ok: true,
      issues: [],
    });

    const serialized = JSON.stringify(artifact);
    expect(serialized).toContain('"schemaVersion":"mcp-nexus.provider-submission.v1"');
    expect(serialized).toContain('"providerSlug":"local-commerce"');
    expect(serialized).not.toContain('must-not-export');
    expect(serialized).not.toContain('authSecret');
  });

  it('rejects unsafe endpoint URLs before export', () => {
    expect(() =>
      createEndpointMetadata({
        ...validEndpoint(),
        endpointUrl: 'https://user:pass@mcp.example.invalid/mcp',
      }),
    ).toThrow(ProviderSdkValidationError);

    expect(() =>
      createEndpointMetadata({
        ...validEndpoint(),
        endpointUrl: 'https://mcp.example.invalid/mcp?token=raw-token',
      }),
    ).toThrow(/secret-like query parameters/u);
  });

  it('enforces endpoint auth boundary and production no-auth rules', () => {
    expect(() =>
      createMcpServerMetadata({
        slug: 'commerce',
        displayName: 'Commerce MCP',
        authBoundary: 'provider',
        endpoints: [validEndpoint()],
        tools: [validTool()],
      }),
    ).toThrow(/auth config reference must match/u);

    expect(() =>
      createEndpointMetadata({
        ...validEndpoint(),
        environment: 'prod',
        authType: 'none',
        authConfigRef: null,
      }),
    ).toThrow(/No-auth MCP endpoints are not allowed in prod/u);
  });

  it('requires explicit high-risk confirmation metadata', () => {
    expect(() =>
      createToolMetadata({
        ...validTool(),
        riskLevel: 'high',
        requiresConfirmation: false,
      }),
    ).toThrow(/High and restricted risk tools require confirmation/u);
  });

  it('removes schema examples and token-like metadata from exported artifacts', () => {
    const artifact = createProviderSubmissionArtifact({
      provider: createProviderMetadata({
        slug: 'local-commerce',
        displayName: 'Local Commerce',
        supportEmail: 'support@example.invalid',
        businessMetadata: {
          public: 'safe',
          token: 'raw-token',
        },
      }),
      mcpServers: [
        createMcpServerMetadata({
          slug: 'commerce',
          displayName: 'Commerce MCP',
          authBoundary: 'mcp_server',
          endpoints: [validEndpoint()],
          tools: [
            createToolMetadata({
              ...validTool(),
              inputSchema: {
                type: 'object',
                properties: {
                  query: {
                    type: 'string',
                    example: 'Bearer unsafe-token-value',
                  },
                },
              },
            }),
          ],
        }),
      ],
    });

    const serialized = JSON.stringify(artifact);
    expect(serialized).toContain('"public":"safe"');
    expect(serialized).not.toContain('raw-token');
    expect(serialized).not.toContain('Bearer unsafe-token-value');
    expect(serialized).not.toContain('"example"');
  });
});
