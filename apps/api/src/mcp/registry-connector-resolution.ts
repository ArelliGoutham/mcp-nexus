import type {
  EndpointEnvironment,
  McpEndpointRecord,
  McpToolRecord,
  RegistryRepository,
} from '@pine-connect/registry';

type RegistryConnectorRecord = NonNullable<
  Awaited<ReturnType<RegistryRepository['getMcpServerWithTools']>>
>;

type RegistryConnectorDetailsRepository = Pick<RegistryRepository, 'getMcpServerWithTools'>;

/**
 * Registry connector details that are eligible for user-facing connection and permission flows.
 */
export interface ResolvedRegistryConnector {
  /** Active registry provider owning the MCP server. */
  readonly provider: RegistryConnectorRecord['provider'];
  /** Active MCP server reachable in the requested environment. */
  readonly server: RegistryConnectorRecord['server'];
  /** Optional registry category slug associated with the MCP server. */
  readonly categorySlug: RegistryConnectorRecord['categorySlug'];
  /** Active endpoint selected for the requested environment. */
  readonly activeEndpoint: McpEndpointRecord;
  /** Active visible tools belonging to the selected MCP server. */
  readonly tools: readonly McpToolRecord[];
}

/**
 * Resolves registry connector details using the server-side connector catalog policy.
 */
export async function resolveRegistryConnectorDetails(
  repository: RegistryConnectorDetailsRepository,
  input: {
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly environment: EndpointEnvironment;
  },
): Promise<ResolvedRegistryConnector | null> {
  const record = await repository.getMcpServerWithTools(input.providerSlug, input.mcpServerSlug);

  if (record === null) {
    return null;
  }

  if (record.provider.status !== 'active' || record.server.status !== 'active') {
    return null;
  }

  const activeEndpoint = record.endpoints.find(
    (endpoint) => endpoint.environment === input.environment && endpoint.status === 'active',
  );

  if (activeEndpoint === undefined) {
    return null;
  }

  return {
    provider: record.provider,
    server: record.server,
    categorySlug: record.categorySlug,
    activeEndpoint,
    tools: record.tools.filter(
      (tool) =>
        tool.mcpServerId === record.server.id &&
        tool.status === 'active' &&
        tool.defaultVisibility === 'visible',
    ),
  };
}
