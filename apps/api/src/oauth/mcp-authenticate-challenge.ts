import type { PineConfig } from '@pine-connect/config';

/**
 * Builds the standards-aligned bearer challenge for Pine Connect's MCP resource.
 */
export function createMcpAuthenticateChallenge(config: PineConfig): string {
  const resourceMetadataUrl = new URL(
    '/.well-known/oauth-protected-resource',
    config.urls.apiPublicUrl,
  ).toString();

  return `Bearer resource_metadata="${resourceMetadataUrl}"`;
}
