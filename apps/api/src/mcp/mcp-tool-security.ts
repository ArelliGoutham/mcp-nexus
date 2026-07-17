import type { PineConfig } from '@pine-connect/config';

/**
 * OAuth security scheme exposed in MCP tool metadata for MCP Nexus tools.
 */
export interface McpToolOAuthSecurityScheme {
  /** Security scheme type understood by MCP clients that inspect tool metadata. */
  readonly type: 'oauth2';
  /** MCP Nexus authorization endpoint. */
  readonly authorizationUrl: string;
  /** MCP Nexus token endpoint. */
  readonly tokenUrl: string;
  /** MCP resource URI the access token must target. */
  readonly resource: string;
  /** OAuth scopes accepted by MCP Nexus MCP tools. */
  readonly scopes: readonly string[];
}

/**
 * Tool-level metadata attached to every MCP Nexus management tool.
 */
export type McpToolSecurityMetadata = Readonly<Record<string, unknown>> & {
  readonly securitySchemes: readonly McpToolOAuthSecurityScheme[];
};

/**
 * Creates non-secret OAuth security metadata for MCP Nexus MCP tool listings.
 */
export function createMcpToolSecurityMetadata(config: PineConfig): McpToolSecurityMetadata {
  return {
    securitySchemes: [
      {
        type: 'oauth2',
        authorizationUrl: new URL('/oauth/authorize', config.urls.apiPublicUrl).toString(),
        tokenUrl: new URL('/oauth/token', config.urls.apiPublicUrl).toString(),
        resource: config.urls.mcpPublicUrl,
        scopes: ['mcp:tools.read', 'mcp:tools.call'],
      },
    ],
  };
}
