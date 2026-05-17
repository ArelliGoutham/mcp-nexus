import type {
  AuthBoundary,
  AdminMcpEndpointSummary,
  AdminMcpEndpointStatusMutation,
  AdminMcpToolSummary,
  AdminMcpToolStatusMutation,
  AdminMcpServerStatusMutation,
  AdminProviderStatusMutation,
  DiscoveredMcpToolInput,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  McpEndpointInput,
  McpEndpointUpdateInput,
  McpServerInput,
  McpServerUpdateInput,
  McpToolInput,
  McpToolUpdateInput,
  ProviderCategoryInput,
  ProviderInput,
  ProviderStatus,
  ProviderUpdateInput,
  ToolDefaultPermission,
  ToolDefaultVisibility,
  ToolRiskLevel,
} from './registry-schemas.js';

export interface ProviderCategoryRecord {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
}

export interface ProviderRecord {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
}

export interface McpServerRecord {
  readonly id: string;
  readonly providerId: string;
  readonly categoryId: string | null;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
}

export interface McpEndpointRecord {
  readonly id: string;
  readonly mcpServerId: string;
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly status: ProviderStatus;
}

export interface McpToolRecord {
  readonly id: string;
  readonly mcpServerId: string;
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: ToolRiskLevel;
  readonly defaultPermission: ToolDefaultPermission;
  readonly defaultVisibility: ToolDefaultVisibility;
  readonly status: ProviderStatus;
  readonly discoveredAt: Date | null;
}

export interface ProviderServerSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly serverSlug: string;
  readonly serverDisplayName: string;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
}

/**
 * Filters for reading the active MCP server catalog available in one endpoint environment.
 */
export interface McpServerCatalogQuery {
  readonly environment: EndpointEnvironment;
  readonly providerSlug?: string;
  readonly categorySlug?: string;
  readonly limit?: number;
}

/**
 * Active MCP server catalog row with environment-specific endpoint metadata.
 */
export interface McpServerCatalogRecord {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly authType: EndpointAuthType;
  readonly transport: EndpointTransport;
  readonly toolCount: number;
}

/**
 * Aggregate registry counts for admin overview screens in one endpoint environment.
 */
export interface AdminRegistrySummary {
  readonly environment: string;
  readonly providerCount: number;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly disabledObjectCount: number;
}

/**
 * Provider row and aggregate counts for admin registry screens.
 */
export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

/**
 * Provider details for admin screens, including the stable provider id.
 */
export interface AdminProviderDetails extends AdminProviderSummary {
  readonly id: string;
}

/**
 * MCP server row and aggregate counts for admin provider detail screens.
 */
export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}

export interface McpServerWithTools {
  readonly provider: ProviderRecord;
  readonly server: McpServerRecord;
  readonly categorySlug: string | null;
  readonly endpoints: readonly McpEndpointRecord[];
  readonly tools: readonly McpToolRecord[];
}

export interface McpServerWithToolsQuery {
  readonly toolWireName?: string;
  readonly activeVisibleToolsOnly?: boolean;
  readonly toolLimit?: number;
}

export interface RegistryRepository {
  upsertCategory(input: ProviderCategoryInput): Promise<ProviderCategoryRecord>;
  upsertProvider(input: ProviderInput): Promise<ProviderRecord>;
  upsertMcpServer(input: McpServerInput): Promise<McpServerRecord>;
  upsertMcpEndpoint(input: McpEndpointInput): Promise<McpEndpointRecord>;
  upsertMcpTool(input: McpToolInput): Promise<McpToolRecord>;
  /** Creates a provider company for admin-managed registry workflows. */
  createAdminProvider(input: ProviderInput): Promise<ProviderRecord>;
  /** Updates an existing provider company without creating missing providers. */
  updateAdminProvider(
    providerSlug: string,
    input: ProviderUpdateInput,
  ): Promise<ProviderRecord | null>;
  /** Updates only provider company status and returns a safe status mutation summary. */
  updateAdminProviderStatus(
    providerSlug: string,
    status: ProviderStatus,
  ): Promise<AdminProviderStatusMutation | null>;
  /** Creates an MCP server under an existing provider for admin-managed registry workflows. */
  createAdminMcpServer(input: McpServerInput): Promise<McpServerRecord>;
  /** Updates an existing MCP server without creating missing servers. */
  updateAdminMcpServer(
    providerSlug: string,
    mcpServerSlug: string,
    input: McpServerUpdateInput,
  ): Promise<McpServerRecord | null>;
  /** Updates only MCP server status and returns a safe status mutation summary. */
  updateAdminMcpServerStatus(
    providerSlug: string,
    mcpServerSlug: string,
    status: ProviderStatus,
  ): Promise<AdminMcpServerStatusMutation | null>;
  /** Returns aggregate registry counts for admin overview screens. */
  getAdminRegistrySummary(environment: string): Promise<AdminRegistrySummary>;
  /** Lists providers with admin-visible aggregate counts. */
  listAdminProviders(environment: string): Promise<readonly AdminProviderSummary[]>;
  /** Returns one provider with admin-visible aggregate counts, or null when missing. */
  getAdminProvider(
    providerSlug: string,
    environment: string,
  ): Promise<AdminProviderDetails | null>;
  /** Lists MCP servers under one provider with admin-visible aggregate counts. */
  listAdminMcpServers(
    providerSlug: string,
    environment: string,
  ): Promise<readonly AdminMcpServerSummary[]>;
  /** Lists safe MCP endpoint summaries under one provider MCP server. */
  listAdminMcpEndpoints(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<readonly AdminMcpEndpointSummary[]>;
  /** Returns one safe MCP endpoint summary under one provider MCP server, or null when missing. */
  getAdminMcpEndpoint(
    providerSlug: string,
    mcpServerSlug: string,
    environment: EndpointEnvironment,
  ): Promise<AdminMcpEndpointSummary | null>;
  /** Records sanitized tool discovery metadata with conservative defaults for new tools. */
  recordDiscoveredMcpTools(
    providerSlug: string,
    mcpServerSlug: string,
    tools: readonly DiscoveredMcpToolInput[],
    discoveredAt: Date,
  ): Promise<readonly AdminMcpToolSummary[]>;
  /** Lists safe MCP tool summaries under one provider MCP server for admin review. */
  listAdminMcpTools(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<readonly AdminMcpToolSummary[]>;
  /** Updates reviewed MCP tool metadata without creating missing tools. */
  updateAdminMcpTool(
    toolId: string,
    input: McpToolUpdateInput,
  ): Promise<AdminMcpToolSummary | null>;
  /** Updates only MCP tool status and returns a safe status mutation summary. */
  updateAdminMcpToolStatus(
    toolId: string,
    status: ProviderStatus,
  ): Promise<AdminMcpToolStatusMutation | null>;
  /** Creates an MCP endpoint under an existing provider MCP server without upsert semantics. */
  createAdminMcpEndpoint(input: McpEndpointInput): Promise<McpEndpointRecord>;
  /** Updates an existing MCP endpoint without creating missing providers, servers, or endpoints. */
  updateAdminMcpEndpoint(
    providerSlug: string,
    mcpServerSlug: string,
    environment: EndpointEnvironment,
    input: McpEndpointUpdateInput,
  ): Promise<McpEndpointRecord | null>;
  /** Updates only MCP endpoint status and returns a safe status mutation summary. */
  updateAdminMcpEndpointStatus(
    providerSlug: string,
    mcpServerSlug: string,
    environment: EndpointEnvironment,
    status: ProviderStatus,
  ): Promise<AdminMcpEndpointStatusMutation | null>;
  listProviderServers(providerSlug: string): Promise<readonly ProviderServerSummary[]>;
  listMcpServerCatalog(
    query: McpServerCatalogQuery,
  ): Promise<readonly McpServerCatalogRecord[]>;
  getMcpServerWithTools(
    providerSlug: string,
    mcpServerSlug: string,
    query?: McpServerWithToolsQuery,
  ): Promise<McpServerWithTools | null>;
}
