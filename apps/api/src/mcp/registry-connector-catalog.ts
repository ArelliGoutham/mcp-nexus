import type { ConnectorCatalogPort, ConnectorDetail } from '@pine-connect/mcp-gateway';
import type { RegistryRepository } from '@pine-connect/registry';
import { resolveRegistryConnectorDetails } from './registry-connector-resolution.js';

type ListConnectorInput = Parameters<ConnectorCatalogPort['listConnectors']>[0];
type GetConnectorDetailsInput = Parameters<ConnectorCatalogPort['getConnectorDetails']>[0];

/**
 * Adapts registry repository records to the MCP gateway connector catalog port.
 */
export class RegistryConnectorCatalog implements ConnectorCatalogPort {
  constructor(private readonly repository: RegistryRepository) {}

  async listConnectors(input: ListConnectorInput) {
    return this.repository.listMcpServerCatalog({
      environment: input.environment,
      ...(input.providerSlug === undefined ? {} : { providerSlug: input.providerSlug }),
      ...(input.categorySlug === undefined ? {} : { categorySlug: input.categorySlug }),
    });
  }

  async getConnectorDetails(input: GetConnectorDetailsInput): Promise<ConnectorDetail | null> {
    const connector = await resolveRegistryConnectorDetails(this.repository, {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      environment: input.environment,
    });
    if (connector === null) {
      return null;
    }

    return {
      providerSlug: connector.provider.slug,
      providerDisplayName: connector.provider.displayName,
      providerStatus: connector.provider.status,
      mcpServerSlug: connector.server.slug,
      mcpServerDisplayName: connector.server.displayName,
      mcpServerStatus: connector.server.status,
      description: connector.server.description,
      categorySlug: connector.categorySlug,
      authBoundary: connector.server.authBoundary,
      authType: connector.activeEndpoint.authType,
      transport: connector.activeEndpoint.transport,
      tools: connector.tools.map((tool) => ({
        name: tool.name,
        wireName: tool.wireName,
        displayName: tool.displayName,
        description: tool.description,
        riskLevel: tool.riskLevel,
        defaultPermission: tool.defaultPermission,
        requiredScopes: tool.requiredScopes,
      })),
    };
  }
}
