import type { PineConfig } from '@pine-connect/config';

/**
 * Builds the standards-aligned bearer challenge for Pine Connect's MCP resource.
 */
export function createMcpAuthenticateChallenge(
  config: PineConfig,
  options: {
    readonly scope?: string;
    readonly error?: 'insufficient_scope';
  } = {},
): string {
  const resourceMetadataUrl = new URL(
    '/.well-known/oauth-protected-resource',
    config.urls.apiPublicUrl,
  ).toString();
  const scope = options.scope ?? 'mcp:tools.read mcp:tools.call';
  const parameters = [
    `resource_metadata="${resourceMetadataUrl}"`,
    `scope="${scope}"`,
  ];
  if (options.error) {
    parameters.push(`error="${options.error}"`);
  }

  return `Bearer ${parameters.join(', ')}`;
}
