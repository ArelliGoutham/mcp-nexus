import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  McpEndpointInput,
  McpServerInput,
  McpToolInput,
  ProviderCategoryInput,
  ProviderInput,
  ProviderStatus,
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

export interface McpServerWithTools {
  readonly provider: ProviderRecord;
  readonly server: McpServerRecord;
  readonly categorySlug: string | null;
  readonly endpoints: readonly McpEndpointRecord[];
  readonly tools: readonly McpToolRecord[];
}

export interface RegistryRepository {
  upsertCategory(input: ProviderCategoryInput): Promise<ProviderCategoryRecord>;
  upsertProvider(input: ProviderInput): Promise<ProviderRecord>;
  upsertMcpServer(input: McpServerInput): Promise<McpServerRecord>;
  upsertMcpEndpoint(input: McpEndpointInput): Promise<McpEndpointRecord>;
  upsertMcpTool(input: McpToolInput): Promise<McpToolRecord>;
  listProviderServers(providerSlug: string): Promise<readonly ProviderServerSummary[]>;
  listMcpServerCatalog(
    query: McpServerCatalogQuery,
  ): Promise<readonly McpServerCatalogRecord[]>;
  getMcpServerWithTools(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<McpServerWithTools | null>;
}
