import type { ConnectorCatalogPort, ConnectorDetail } from '@pine-connect/mcp-gateway';
import type { EndpointEnvironment, RegistryRepository } from '@pine-connect/registry';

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
    const record = await this.repository.getMcpServerWithTools(
      input.providerSlug,
      input.mcpServerSlug,
    );

    if (record === null) {
      return null;
    }

    if (record.provider.status !== 'active' || record.server.status !== 'active') {
      return null;
    }

    const activeEndpoint = record.endpoints.find(
      (endpoint) => isActiveEndpointForEnvironment(endpoint, input.environment),
    );

    if (activeEndpoint === undefined) {
      return null;
    }

    return {
      providerSlug: record.provider.slug,
      providerDisplayName: record.provider.displayName,
      providerStatus: record.provider.status,
      mcpServerSlug: record.server.slug,
      mcpServerDisplayName: record.server.displayName,
      mcpServerStatus: record.server.status,
      description: record.server.description,
      categorySlug: record.categorySlug,
      authBoundary: record.server.authBoundary,
      authType: activeEndpoint.authType,
      transport: activeEndpoint.transport,
      tools: record.tools
        .filter((tool) => tool.status === 'active' && tool.defaultVisibility === 'visible')
        .map((tool) => ({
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

function isActiveEndpointForEnvironment(
  endpoint: {
    readonly environment: EndpointEnvironment;
    readonly status: string;
  },
  environment: EndpointEnvironment,
) {
  return endpoint.environment === environment && endpoint.status === 'active';
}
