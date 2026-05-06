import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  ProviderStatus,
  ToolDefaultPermission,
  ToolDefaultVisibility,
  ToolRiskLevel,
} from '@pine-connect/registry';
import type { ColumnType, Generated } from 'kysely';

export type TimestampColumn = ColumnType<Date, Date | undefined, Date | undefined>;
export type JsonObjectColumn = ColumnType<JsonObject, JsonObject | undefined, JsonObject>;
export type StringArrayColumn = ColumnType<
  readonly string[],
  readonly string[] | undefined,
  readonly string[]
>;

/**
 * Row shape for Pine Connect runtime metadata values created by foundational migrations.
 */
export interface RuntimeMetadataTable {
  readonly key: string;
  readonly value: string;
  readonly created_at: Date;
}

/**
 * Row shape for provider categories used to group MCP servers.
 */
export interface ProviderCategoryTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for registered provider companies.
 */
export interface ProviderTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for provider-hosted MCP servers.
 */
export interface McpServerTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly category_id: string | null;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly auth_boundary: AuthBoundary;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for environment-specific MCP endpoints.
 */
export interface McpEndpointTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly environment: EndpointEnvironment;
  readonly endpoint_url: string;
  readonly transport: EndpointTransport;
  readonly auth_type: EndpointAuthType;
  readonly auth_config_ref: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for registered MCP tools.
 */
export interface McpToolTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly name: string;
  readonly wire_name: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly input_schema: JsonObjectColumn;
  readonly output_schema: JsonObjectColumn;
  readonly required_scopes: StringArrayColumn;
  readonly risk_level: ToolRiskLevel;
  readonly default_permission: ToolDefaultPermission;
  readonly default_visibility: ToolDefaultVisibility;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Database schema known to the Pine Connect database package.
 */
export interface PineDatabase {
  readonly pine_runtime_metadata: RuntimeMetadataTable;
  readonly provider_categories: ProviderCategoryTable;
  readonly providers: ProviderTable;
  readonly mcp_servers: McpServerTable;
  readonly mcp_endpoints: McpEndpointTable;
  readonly mcp_tools: McpToolTable;
}

/**
 * Creates a PostgreSQL-backed Kysely database instance.
 */
export function createDatabase(databaseUrl: string): Kysely<PineDatabase> {
  return new Kysely<PineDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: databaseUrl,
        max: 10,
      }),
    }),
  });
}
