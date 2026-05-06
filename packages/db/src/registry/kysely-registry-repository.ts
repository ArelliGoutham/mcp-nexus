import {
  mcpEndpointInputSchema,
  mcpServerInputSchema,
  mcpToolInputSchema,
  providerCategoryInputSchema,
  providerInputSchema,
  type McpServerCatalogQuery,
  type McpServerCatalogRecord,
  type McpEndpointRecord,
  type McpServerRecord,
  type McpServerWithTools,
  type McpToolRecord,
  type ProviderCategoryRecord,
  type ProviderRecord,
  type ProviderServerSummary,
  type RegistryRepository,
} from '@pine-connect/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  McpEndpointTable,
  McpServerTable,
  McpToolTable,
  PineDatabase,
  ProviderCategoryTable,
  ProviderTable,
} from '../database.js';

type ProviderCategoryRow = Selectable<ProviderCategoryTable>;
type ProviderRow = Selectable<ProviderTable>;
type McpServerRow = Selectable<McpServerTable>;
type McpEndpointRow = Selectable<McpEndpointTable>;
type McpToolRow = Selectable<McpToolTable>;

/**
 * Kysely-backed persistence adapter for admin-managed registry metadata.
 *
 * Registry mutations are audit-eligible when exposed through authenticated admin APIs.
 * This repository has no actor, request, or session context in Slice 2, so it only writes
 * registry state and leaves audit event emission to the future application boundary.
 */
export class KyselyRegistryRepository implements RegistryRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async upsertCategory(input: unknown): Promise<ProviderCategoryRecord> {
    const category = providerCategoryInputSchema.parse(input);
    const row = await this.db
      .insertInto('provider_categories')
      .values({
        slug: category.slug,
        display_name: category.displayName,
        description: category.description,
        status: category.status,
      })
      .onConflict((oc) =>
        oc.column('slug').doUpdateSet({
          display_name: category.displayName,
          description: category.description,
          status: category.status,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapCategory(row);
  }

  async upsertProvider(input: unknown): Promise<ProviderRecord> {
    const provider = providerInputSchema.parse(input);
    const row = await this.db
      .insertInto('providers')
      .values({
        slug: provider.slug,
        display_name: provider.displayName,
        description: provider.description,
        status: provider.status,
      })
      .onConflict((oc) =>
        oc.column('slug').doUpdateSet({
          display_name: provider.displayName,
          description: provider.description,
          status: provider.status,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapProvider(row);
  }

  async upsertMcpServer(input: unknown): Promise<McpServerRecord> {
    const server = mcpServerInputSchema.parse(input);
    const provider = await this.requireProvider(server.providerSlug);
    const categoryId = server.categorySlug
      ? (await this.requireCategory(server.categorySlug)).id
      : null;

    const row = await this.db
      .insertInto('mcp_servers')
      .values({
        provider_id: provider.id,
        category_id: categoryId,
        slug: server.slug,
        display_name: server.displayName,
        description: server.description,
        auth_boundary: server.authBoundary,
        status: server.status,
      })
      .onConflict((oc) =>
        oc.columns(['provider_id', 'slug']).doUpdateSet({
          category_id: categoryId,
          display_name: server.displayName,
          description: server.description,
          auth_boundary: server.authBoundary,
          status: server.status,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapMcpServer(row);
  }

  async upsertMcpEndpoint(input: unknown): Promise<McpEndpointRecord> {
    const endpoint = mcpEndpointInputSchema.parse(input);
    const server = await this.requireMcpServer(endpoint.providerSlug, endpoint.mcpServerSlug);
    this.validateEndpointAuthConfigBoundary(endpoint, server);

    const row = await this.db
      .insertInto('mcp_endpoints')
      .values({
        mcp_server_id: server.id,
        environment: endpoint.environment,
        endpoint_url: endpoint.endpointUrl,
        transport: endpoint.transport,
        auth_type: endpoint.authType,
        auth_config_ref: endpoint.authConfigRef,
        status: endpoint.status,
      })
      .onConflict((oc) =>
        oc.columns(['mcp_server_id', 'environment']).doUpdateSet({
          endpoint_url: endpoint.endpointUrl,
          transport: endpoint.transport,
          auth_type: endpoint.authType,
          auth_config_ref: endpoint.authConfigRef,
          status: endpoint.status,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapMcpEndpoint(row);
  }

  async upsertMcpTool(input: unknown): Promise<McpToolRecord> {
    const tool = mcpToolInputSchema.parse(input);
    const server = await this.requireMcpServer(tool.providerSlug, tool.mcpServerSlug);

    const row = await this.db
      .insertInto('mcp_tools')
      .values({
        mcp_server_id: server.id,
        name: tool.name,
        wire_name: tool.wireName,
        display_name: tool.displayName,
        description: tool.description,
        input_schema: sql`${JSON.stringify(tool.inputSchema)}::jsonb`,
        output_schema: sql`${JSON.stringify(tool.outputSchema)}::jsonb`,
        required_scopes: sql`${JSON.stringify(tool.requiredScopes)}::jsonb`,
        risk_level: tool.riskLevel,
        default_permission: tool.defaultPermission,
        default_visibility: tool.defaultVisibility,
        status: tool.status,
      })
      .onConflict((oc) =>
        oc.columns(['mcp_server_id', 'name']).doUpdateSet({
          wire_name: tool.wireName,
          display_name: tool.displayName,
          description: tool.description,
          input_schema: sql`${JSON.stringify(tool.inputSchema)}::jsonb`,
          output_schema: sql`${JSON.stringify(tool.outputSchema)}::jsonb`,
          required_scopes: sql`${JSON.stringify(tool.requiredScopes)}::jsonb`,
          risk_level: tool.riskLevel,
          default_permission: tool.defaultPermission,
          default_visibility: tool.defaultVisibility,
          status: tool.status,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapMcpTool(row);
  }

  async listProviderServers(providerSlug: string): Promise<readonly ProviderServerSummary[]> {
    const rows = await this.db
      .selectFrom('mcp_servers')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .leftJoin('provider_categories', 'provider_categories.id', 'mcp_servers.category_id')
      .select([
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'mcp_servers.slug as serverSlug',
        'mcp_servers.display_name as serverDisplayName',
        'provider_categories.slug as categorySlug',
        'mcp_servers.auth_boundary as authBoundary',
        'mcp_servers.status as status',
      ])
      .where('providers.slug', '=', providerSlug)
      .orderBy('mcp_servers.slug', 'asc')
      .execute();

    return rows;
  }

  async listMcpServerCatalog(
    query: McpServerCatalogQuery,
  ): Promise<readonly McpServerCatalogRecord[]> {
    const rows = await this.db
      .selectFrom('mcp_servers')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .innerJoin('mcp_endpoints', 'mcp_endpoints.mcp_server_id', 'mcp_servers.id')
      .leftJoin('provider_categories', 'provider_categories.id', 'mcp_servers.category_id')
      .leftJoin('mcp_tools', (join) =>
        join
          .onRef('mcp_tools.mcp_server_id', '=', 'mcp_servers.id')
          .on('mcp_tools.status', '=', 'active')
          .on('mcp_tools.default_visibility', '=', 'visible'),
      )
      .select((eb) => [
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_servers.display_name as mcpServerDisplayName',
        'mcp_servers.description as description',
        'provider_categories.slug as categorySlug',
        'mcp_servers.auth_boundary as authBoundary',
        'mcp_endpoints.auth_type as authType',
        'mcp_endpoints.transport as transport',
        eb.fn.count<string>('mcp_tools.id').as('toolCount'),
      ])
      .where('providers.status', '=', 'active')
      .where('mcp_servers.status', '=', 'active')
      .where('mcp_endpoints.status', '=', 'active')
      .where('mcp_endpoints.environment', '=', query.environment)
      .$if(query.providerSlug !== undefined, (qb) =>
        qb.where('providers.slug', '=', query.providerSlug ?? ''),
      )
      .$if(query.categorySlug !== undefined, (qb) =>
        qb.where('provider_categories.slug', '=', query.categorySlug ?? ''),
      )
      .groupBy([
        'providers.slug',
        'providers.display_name',
        'mcp_servers.slug',
        'mcp_servers.display_name',
        'mcp_servers.description',
        'provider_categories.slug',
        'mcp_servers.auth_boundary',
        'mcp_endpoints.auth_type',
        'mcp_endpoints.transport',
      ])
      .orderBy('providers.slug', 'asc')
      .orderBy('mcp_servers.slug', 'asc')
      .execute();

    return rows.map((row) => ({
      ...row,
      toolCount: Number(row.toolCount),
    }));
  }

  async getMcpServerWithTools(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<McpServerWithTools | null> {
    const provider = await this.findProvider(providerSlug);
    if (!provider) {
      return null;
    }

    const server = await this.findMcpServer(provider.id, mcpServerSlug);
    if (!server) {
      return null;
    }

    const [category, endpoints, tools] = await Promise.all([
      server.category_id === null
        ? Promise.resolve(null)
        : this.db
            .selectFrom('provider_categories')
            .select('slug')
            .where('id', '=', server.category_id)
            .executeTakeFirst(),
      this.db
        .selectFrom('mcp_endpoints')
        .selectAll()
        .where('mcp_server_id', '=', server.id)
        .orderBy('environment', 'asc')
        .execute(),
      this.db
        .selectFrom('mcp_tools')
        .selectAll()
        .where('mcp_server_id', '=', server.id)
        .orderBy('wire_name', 'asc')
        .execute(),
    ]);

    return {
      provider: mapProvider(provider),
      server: mapMcpServer(server),
      categorySlug: category?.slug ?? null,
      endpoints: endpoints.map(mapMcpEndpoint),
      tools: tools.map(mapMcpTool),
    };
  }

  private async requireProvider(slug: string): Promise<ProviderRow> {
    const provider = await this.findProvider(slug);
    if (!provider) {
      throw new Error(`Provider not found: ${slug}`);
    }

    return provider;
  }

  private async requireCategory(slug: string): Promise<ProviderCategoryRow> {
    const category = await this.db
      .selectFrom('provider_categories')
      .selectAll()
      .where('slug', '=', slug)
      .executeTakeFirst();

    if (!category) {
      throw new Error(`Provider category not found: ${slug}`);
    }

    return category;
  }

  private async requireMcpServer(providerSlug: string, mcpServerSlug: string): Promise<McpServerRow> {
    const provider = await this.requireProvider(providerSlug);
    const server = await this.findMcpServer(provider.id, mcpServerSlug);
    if (!server) {
      throw new Error(`MCP server not found: ${providerSlug}/${mcpServerSlug}`);
    }

    return server;
  }

  private validateEndpointAuthConfigBoundary(
    endpoint: ReturnType<typeof mcpEndpointInputSchema.parse>,
    server: McpServerRow,
  ): void {
    if (endpoint.authType === 'none') {
      return;
    }

    const expectedPrefix =
      server.auth_boundary === 'provider' ? 'provider-auth-config:' : 'mcp-auth-config:';

    if (!endpoint.authConfigRef?.startsWith(expectedPrefix)) {
      throw new Error(
        `Endpoint auth config ref does not match auth boundary: ${endpoint.providerSlug}/${endpoint.mcpServerSlug}`,
      );
    }
  }

  private async findProvider(slug: string): Promise<ProviderRow | undefined> {
    return this.db
      .selectFrom('providers')
      .selectAll()
      .where('slug', '=', slug)
      .executeTakeFirst();
  }

  private async findMcpServer(
    providerId: string,
    mcpServerSlug: string,
  ): Promise<McpServerRow | undefined> {
    return this.db
      .selectFrom('mcp_servers')
      .selectAll()
      .where('provider_id', '=', providerId)
      .where('slug', '=', mcpServerSlug)
      .executeTakeFirst();
  }
}

function mapCategory(row: ProviderCategoryRow): ProviderCategoryRecord {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    description: row.description,
    status: row.status,
  };
}

function mapProvider(row: ProviderRow): ProviderRecord {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    description: row.description,
    status: row.status,
  };
}

function mapMcpServer(row: McpServerRow): McpServerRecord {
  return {
    id: row.id,
    providerId: row.provider_id,
    categoryId: row.category_id,
    slug: row.slug,
    displayName: row.display_name,
    description: row.description,
    authBoundary: row.auth_boundary,
    status: row.status,
  };
}

function mapMcpEndpoint(row: McpEndpointRow): McpEndpointRecord {
  return {
    id: row.id,
    mcpServerId: row.mcp_server_id,
    environment: row.environment,
    endpointUrl: row.endpoint_url,
    transport: row.transport,
    authType: row.auth_type,
    authConfigRef: row.auth_config_ref,
    status: row.status,
  };
}

function mapMcpTool(row: McpToolRow): McpToolRecord {
  return {
    id: row.id,
    mcpServerId: row.mcp_server_id,
    name: row.name,
    wireName: row.wire_name,
    displayName: row.display_name,
    description: row.description,
    inputSchema: row.input_schema,
    outputSchema: row.output_schema,
    requiredScopes: row.required_scopes,
    riskLevel: row.risk_level,
    defaultPermission: row.default_permission,
    defaultVisibility: row.default_visibility,
    status: row.status,
  };
}
