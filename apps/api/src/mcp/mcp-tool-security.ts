import type { PineConfig } from '@pine-connect/config';

/**
 * OAuth security scheme exposed in MCP tool metadata for Pine Connect tools.
 */
export interface McpToolOAuthSecurityScheme {
  /** Security scheme type understood by MCP clients that inspect tool metadata. */
  readonly type: 'oauth2';
  /** Pine Connect authorization endpoint. */
  readonly authorizationUrl: string;
  /** Pine Connect token endpoint. */
  readonly tokenUrl: string;
  /** MCP resource URI the access token must target. */
  readonly resource: string;
  /** OAuth scopes accepted by Pine Connect MCP tools. */
  readonly scopes: readonly string[];
}

/**
 * Tool-level metadata attached to every Pine Connect management tool.
 */
export type McpToolSecurityMetadata = Readonly<Record<string, unknown>> & {
  readonly securitySchemes: readonly McpToolOAuthSecurityScheme[];
};

/**
 * Creates non-secret OAuth security metadata for Pine Connect MCP tool listings.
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
