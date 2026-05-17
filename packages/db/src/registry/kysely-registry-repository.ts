import {
  adminMcpEndpointStatusMutationSchema,
  adminMcpToolSummarySchema,
  adminMcpToolStatusMutationSchema,
  adminMcpServerStatusMutationSchema,
  adminProviderStatusMutationSchema,
  discoveredMcpToolInputSchema,
  mcpEndpointInputSchema,
  mcpEndpointUpdateInputSchema,
  mcpServerInputSchema,
  mcpServerUpdateInputSchema,
  mcpToolInputSchema,
  mcpToolUpdateInputSchema,
  providerCategoryInputSchema,
  providerInputSchema,
  providerUpdateInputSchema,
  statusUpdateInputSchema,
  type AdminMcpEndpointSummary,
  type AdminMcpEndpointStatusMutation,
  type AdminMcpToolSummary,
  type AdminMcpToolStatusMutation,
  type AdminMcpServerSummary,
  type AdminMcpServerStatusMutation,
  type AdminProviderDetails,
  type AdminProviderSummary,
  type AdminProviderStatusMutation,
  type AdminRegistrySummary,
  type AuthBoundary,
  type McpServerCatalogQuery,
  type McpServerCatalogRecord,
  type McpEndpointRecord,
  type McpServerRecord,
  type McpServerWithTools,
  type McpServerWithToolsQuery,
  type McpToolRecord,
  type McpToolUpdateInput,
  type ProviderCategoryRecord,
  type ProviderRecord,
  type ProviderServerSummary,
  type ProviderStatus,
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
type CountValue = string | number | bigint;

interface AdminProviderSummaryRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly mcpServerCount: CountValue;
  readonly activeMcpServerCount: CountValue;
  readonly toolCount: CountValue;
  readonly endpointEnvironmentCount: CountValue;
}

interface AdminMcpServerSummaryRow {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
  readonly endpointCount: CountValue;
  readonly activeEndpointCount: CountValue;
  readonly toolCount: CountValue;
  readonly highRiskToolCount: CountValue;
  readonly restrictedToolCount: CountValue;
}

interface AdminProviderStatusMutationRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
}

interface AdminMcpServerStatusMutationRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly status: ProviderStatus;
}

interface AdminMcpEndpointSummaryRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly environment: McpEndpointTable['environment'];
  readonly endpointUrl: string;
  readonly transport: McpEndpointTable['transport'];
  readonly authType: McpEndpointTable['auth_type'];
  readonly authConfigRef: string | null;
  readonly status: ProviderStatus;
}

interface AdminMcpToolSummaryRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: McpToolRow['input_schema'];
  readonly outputSchema: McpToolRow['output_schema'];
  readonly requiredScopes: McpToolRow['required_scopes'];
  readonly riskLevel: McpToolTable['risk_level'];
  readonly defaultPermission: McpToolTable['default_permission'];
  readonly defaultVisibility: McpToolTable['default_visibility'];
  readonly status: ProviderStatus;
  readonly discoveredAt: Date | null;
}

interface AdminMcpToolStatusMutationRow {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly riskLevel: McpToolTable['risk_level'];
  readonly defaultPermission: McpToolTable['default_permission'];
  readonly defaultVisibility: McpToolTable['default_visibility'];
  readonly status: ProviderStatus;
}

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

  async createAdminProvider(input: unknown): Promise<ProviderRecord> {
    const provider = providerInputSchema.parse(input);
    const row = await this.db
      .insertInto('providers')
      .values({
        slug: provider.slug,
        display_name: provider.displayName,
        description: provider.description,
        status: provider.status,
      })
      .onConflict((oc) => oc.column('slug').doNothing())
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      throw new Error(`Provider already exists: ${provider.slug}`);
    }

    return mapProvider(row);
  }

  async updateAdminProvider(
    providerSlug: string,
    input: unknown,
  ): Promise<ProviderRecord | null> {
    const provider = providerUpdateInputSchema.parse(input);
    const row = await this.db
      .updateTable('providers')
      .set({
        display_name: provider.displayName,
        description: provider.description,
        status: provider.status,
        updated_at: sql<Date>`now()`,
      })
      .where('slug', '=', providerSlug)
      .returningAll()
      .executeTakeFirst();

    return row ? mapProvider(row) : null;
  }

  async updateAdminProviderStatus(
    providerSlug: string,
    status: ProviderStatus,
  ): Promise<AdminProviderStatusMutation | null> {
    const update = statusUpdateInputSchema.parse({ status });

    return this.db.transaction().execute(async (trx) => {
      const existing = await trx
        .selectFrom('providers')
        .select([
          'providers.id as id',
          'providers.slug as providerSlug',
          'providers.display_name as providerDisplayName',
          'providers.description as description',
          'providers.status as status',
        ])
        .where('providers.slug', '=', providerSlug)
        .forUpdate('providers')
        .executeTakeFirst();

      if (!existing) {
        return null;
      }

      await trx
        .updateTable('providers')
        .set({
          status: update.status,
        })
        .where('id', '=', existing.id)
        .executeTakeFirstOrThrow();

      return mapAdminProviderStatusMutation(
        {
          ...existing,
          status: update.status,
        },
        existing.status,
      );
    });
  }

  async createAdminMcpServer(input: unknown): Promise<McpServerRecord> {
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
      .onConflict((oc) => oc.columns(['provider_id', 'slug']).doNothing())
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      throw new Error(`MCP server already exists: ${server.providerSlug}/${server.slug}`);
    }

    return mapMcpServer(row);
  }

  async updateAdminMcpServer(
    providerSlug: string,
    mcpServerSlug: string,
    input: unknown,
  ): Promise<McpServerRecord | null> {
    const server = mcpServerUpdateInputSchema.parse(input);
    const provider = await this.findProvider(providerSlug);
    if (!provider) {
      return null;
    }

    const existingServer = await this.findMcpServer(provider.id, mcpServerSlug);
    if (!existingServer) {
      return null;
    }

    const categoryId = server.categorySlug
      ? (await this.requireCategory(server.categorySlug)).id
      : null;
    await this.validateMcpServerAuthBoundaryForExistingEndpoints(
      providerSlug,
      mcpServerSlug,
      existingServer.id,
      server.authBoundary,
    );

    const row = await this.db
      .updateTable('mcp_servers')
      .set({
        category_id: categoryId,
        display_name: server.displayName,
        description: server.description,
        auth_boundary: server.authBoundary,
        status: server.status,
        updated_at: sql<Date>`now()`,
      })
      .where('provider_id', '=', provider.id)
      .where('slug', '=', mcpServerSlug)
      .returningAll()
      .executeTakeFirst();

    return row ? mapMcpServer(row) : null;
  }

  async updateAdminMcpServerStatus(
    providerSlug: string,
    mcpServerSlug: string,
    status: ProviderStatus,
  ): Promise<AdminMcpServerStatusMutation | null> {
    const update = statusUpdateInputSchema.parse({ status });

    return this.db.transaction().execute(async (trx) => {
      const existing = await trx
        .selectFrom('mcp_servers')
        .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
        .leftJoin('provider_categories', 'provider_categories.id', 'mcp_servers.category_id')
        .select([
          'mcp_servers.id as id',
          'providers.slug as providerSlug',
          'mcp_servers.slug as mcpServerSlug',
          'mcp_servers.display_name as mcpServerDisplayName',
          'mcp_servers.description as description',
          'provider_categories.slug as categorySlug',
          'mcp_servers.auth_boundary as authBoundary',
          'mcp_servers.status as status',
        ])
        .where('providers.slug', '=', providerSlug)
        .where('mcp_servers.slug', '=', mcpServerSlug)
        .forUpdate('mcp_servers')
        .executeTakeFirst();

      if (!existing) {
        return null;
      }

      await trx
        .updateTable('mcp_servers')
        .set({
          status: update.status,
        })
        .where('id', '=', existing.id)
        .executeTakeFirstOrThrow();

      return mapAdminMcpServerStatusMutation(
        {
          ...existing,
          status: update.status,
        },
        existing.status,
      );
    });
  }

  async getAdminRegistrySummary(environment: string): Promise<AdminRegistrySummary> {
    const [
      providerCount,
      mcpServerCount,
      endpointCount,
      toolCount,
      disabledProviderCount,
      disabledMcpServerCount,
      disabledEndpointCount,
      disabledToolCount,
    ] = await Promise.all([
      this.db
        .selectFrom('providers')
        .select((eb) => eb.fn.count<string>('providers.id').as('count'))
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_servers')
        .select((eb) => eb.fn.count<string>('mcp_servers.id').as('count'))
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_endpoints')
        .select((eb) => eb.fn.count<string>('mcp_endpoints.id').as('count'))
        .where('mcp_endpoints.environment', '=', environment as McpEndpointTable['environment'])
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_tools')
        .select((eb) => eb.fn.count<string>('mcp_tools.id').as('count'))
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('providers')
        .select((eb) => eb.fn.count<string>('providers.id').as('count'))
        .where('providers.status', '=', 'disabled')
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_servers')
        .select((eb) => eb.fn.count<string>('mcp_servers.id').as('count'))
        .where('mcp_servers.status', '=', 'disabled')
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_endpoints')
        .select((eb) => eb.fn.count<string>('mcp_endpoints.id').as('count'))
        .where('mcp_endpoints.environment', '=', environment as McpEndpointTable['environment'])
        .where('mcp_endpoints.status', '=', 'disabled')
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('mcp_tools')
        .select((eb) => eb.fn.count<string>('mcp_tools.id').as('count'))
        .where('mcp_tools.status', '=', 'disabled')
        .executeTakeFirstOrThrow(),
    ]);

    return {
      environment,
      providerCount: parseCount(providerCount.count),
      mcpServerCount: parseCount(mcpServerCount.count),
      endpointCount: parseCount(endpointCount.count),
      toolCount: parseCount(toolCount.count),
      disabledObjectCount:
        parseCount(disabledProviderCount.count) +
        parseCount(disabledMcpServerCount.count) +
        parseCount(disabledEndpointCount.count) +
        parseCount(disabledToolCount.count),
    };
  }

  async listAdminProviders(environment: string): Promise<readonly AdminProviderSummary[]> {
    const rows = await this.db
      .selectFrom('providers')
      .select([
        'providers.id as id',
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'providers.description as description',
        'providers.status as status',
        sql<string>`(
          select count(*)
          from mcp_servers
          where mcp_servers.provider_id = providers.id
        )`.as('mcpServerCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          where mcp_servers.provider_id = providers.id
            and mcp_servers.status = 'active'
        )`.as('activeMcpServerCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          inner join mcp_tools on mcp_tools.mcp_server_id = mcp_servers.id
          where mcp_servers.provider_id = providers.id
        )`.as('toolCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          inner join mcp_endpoints on mcp_endpoints.mcp_server_id = mcp_servers.id
          where mcp_servers.provider_id = providers.id
            and mcp_endpoints.environment = ${environment}
        )`.as('endpointEnvironmentCount'),
      ])
      .orderBy('providers.slug', 'asc')
      .execute();

    return rows.map((row) => mapAdminProviderSummary(row));
  }

  async getAdminProvider(
    providerSlug: string,
    environment: string,
  ): Promise<AdminProviderDetails | null> {
    const row = await this.db
      .selectFrom('providers')
      .select([
        'providers.id as id',
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'providers.description as description',
        'providers.status as status',
        sql<string>`(
          select count(*)
          from mcp_servers
          where mcp_servers.provider_id = providers.id
        )`.as('mcpServerCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          where mcp_servers.provider_id = providers.id
            and mcp_servers.status = 'active'
        )`.as('activeMcpServerCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          inner join mcp_tools on mcp_tools.mcp_server_id = mcp_servers.id
          where mcp_servers.provider_id = providers.id
        )`.as('toolCount'),
        sql<string>`(
          select count(*)
          from mcp_servers
          inner join mcp_endpoints on mcp_endpoints.mcp_server_id = mcp_servers.id
          where mcp_servers.provider_id = providers.id
            and mcp_endpoints.environment = ${environment}
        )`.as('endpointEnvironmentCount'),
      ])
      .where('providers.slug', '=', providerSlug)
      .executeTakeFirst();

    return row ? mapAdminProviderDetails(row) : null;
  }

  async listAdminMcpServers(
    providerSlug: string,
    environment: string,
  ): Promise<readonly AdminMcpServerSummary[]> {
    const rows = await this.db
      .selectFrom('mcp_servers')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .leftJoin('provider_categories', 'provider_categories.id', 'mcp_servers.category_id')
      .select([
        'providers.slug as providerSlug',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_servers.display_name as mcpServerDisplayName',
        'mcp_servers.description as description',
        'provider_categories.slug as categorySlug',
        'mcp_servers.auth_boundary as authBoundary',
        'mcp_servers.status as status',
        sql<string>`(
          select count(*)
          from mcp_endpoints
          where mcp_endpoints.mcp_server_id = mcp_servers.id
            and mcp_endpoints.environment = ${environment}
        )`.as('endpointCount'),
        sql<string>`(
          select count(*)
          from mcp_endpoints
          where mcp_endpoints.mcp_server_id = mcp_servers.id
            and mcp_endpoints.environment = ${environment}
            and mcp_endpoints.status = 'active'
        )`.as('activeEndpointCount'),
        sql<string>`(
          select count(*)
          from mcp_tools
          where mcp_tools.mcp_server_id = mcp_servers.id
        )`.as('toolCount'),
        sql<string>`(
          select count(*)
          from mcp_tools
          where mcp_tools.mcp_server_id = mcp_servers.id
            and mcp_tools.risk_level = 'high'
        )`.as('highRiskToolCount'),
        sql<string>`(
          select count(*)
          from mcp_tools
          where mcp_tools.mcp_server_id = mcp_servers.id
            and mcp_tools.risk_level = 'restricted'
        )`.as('restrictedToolCount'),
      ])
      .where('providers.slug', '=', providerSlug)
      .orderBy('mcp_servers.slug', 'asc')
      .execute();

    return rows.map((row) => mapAdminMcpServerSummary(row));
  }

  async listAdminMcpEndpoints(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<readonly AdminMcpEndpointSummary[]> {
    const rows = await this.selectAdminMcpEndpointSummaries()
      .where('providers.slug', '=', providerSlug)
      .where('mcp_servers.slug', '=', mcpServerSlug)
      .orderBy('mcp_endpoints.environment', 'asc')
      .execute();

    return rows.map((row) => mapAdminMcpEndpointSummary(row));
  }

  async getAdminMcpEndpoint(
    providerSlug: string,
    mcpServerSlug: string,
    environment: McpEndpointTable['environment'],
  ): Promise<AdminMcpEndpointSummary | null> {
    const row = await this.selectAdminMcpEndpointSummaries()
      .where('providers.slug', '=', providerSlug)
      .where('mcp_servers.slug', '=', mcpServerSlug)
      .where('mcp_endpoints.environment', '=', environment)
      .executeTakeFirst();

    return row ? mapAdminMcpEndpointSummary(row) : null;
  }

  async recordDiscoveredMcpTools(
    providerSlug: string,
    mcpServerSlug: string,
    tools: readonly unknown[],
    discoveredAt: Date,
  ): Promise<readonly AdminMcpToolSummary[]> {
    const server = await this.requireMcpServer(providerSlug, mcpServerSlug);
    const discoveredTools = tools.map((tool) => discoveredMcpToolInputSchema.parse(tool));

    await this.db.transaction().execute(async (trx) => {
      for (const tool of discoveredTools) {
        await trx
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
            risk_level: 'medium',
            default_permission: 'ask_user',
            default_visibility: 'hidden',
            status: 'draft',
            discovered_at: discoveredAt,
          })
          .onConflict((oc) =>
            oc.columns(['mcp_server_id', 'name']).doUpdateSet({
              wire_name: tool.wireName,
              display_name: tool.displayName,
              description: tool.description,
              input_schema: sql`${JSON.stringify(tool.inputSchema)}::jsonb`,
              output_schema: sql`${JSON.stringify(tool.outputSchema)}::jsonb`,
              required_scopes: sql`${JSON.stringify(tool.requiredScopes)}::jsonb`,
              discovered_at: discoveredAt,
              updated_at: sql<Date>`now()`,
            }),
          )
          .execute();
      }
    });

    const discoveredNames = new Set(discoveredTools.map((tool) => tool.name));
    return (await this.listAdminMcpTools(providerSlug, mcpServerSlug)).filter((tool) =>
      discoveredNames.has(tool.name),
    );
  }

  async listAdminMcpTools(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<readonly AdminMcpToolSummary[]> {
    const rows = await this.db
      .selectFrom('mcp_tools')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_tools.mcp_server_id')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .select([
        'mcp_tools.id as id',
        'providers.slug as providerSlug',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_tools.name as name',
        'mcp_tools.wire_name as wireName',
        'mcp_tools.display_name as displayName',
        'mcp_tools.description as description',
        'mcp_tools.input_schema as inputSchema',
        'mcp_tools.output_schema as outputSchema',
        'mcp_tools.required_scopes as requiredScopes',
        'mcp_tools.risk_level as riskLevel',
        'mcp_tools.default_permission as defaultPermission',
        'mcp_tools.default_visibility as defaultVisibility',
        'mcp_tools.status as status',
        'mcp_tools.discovered_at as discoveredAt',
      ])
      .where('providers.slug', '=', providerSlug)
      .where('mcp_servers.slug', '=', mcpServerSlug)
      .orderBy('mcp_tools.name', 'asc')
      .execute();

    return rows.map((row) => mapAdminMcpToolSummary(row));
  }

  async updateAdminMcpTool(
    toolId: string,
    input: unknown,
  ): Promise<AdminMcpToolSummary | null> {
    const update: McpToolUpdateInput = mcpToolUpdateInputSchema.parse(input);
    const row = await this.db
      .updateTable('mcp_tools')
      .set({
        display_name: update.displayName,
        description: update.description,
        risk_level: update.riskLevel,
        default_permission: update.defaultPermission,
        default_visibility: update.defaultVisibility,
        status: update.status,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', toolId)
      .returning('id')
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return this.getAdminMcpToolById(row.id);
  }

  async updateAdminMcpToolStatus(
    toolId: string,
    status: ProviderStatus,
  ): Promise<AdminMcpToolStatusMutation | null> {
    const update = statusUpdateInputSchema.parse({ status });

    return this.db.transaction().execute(async (trx) => {
      const existing = await trx
        .selectFrom('mcp_tools')
        .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_tools.mcp_server_id')
        .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
        .select([
          'mcp_tools.id as id',
          'providers.slug as providerSlug',
          'mcp_servers.slug as mcpServerSlug',
          'mcp_tools.wire_name as wireName',
          'mcp_tools.display_name as displayName',
          'mcp_tools.risk_level as riskLevel',
          'mcp_tools.default_permission as defaultPermission',
          'mcp_tools.default_visibility as defaultVisibility',
          'mcp_tools.status as status',
        ])
        .where('mcp_tools.id', '=', toolId)
        .forUpdate('mcp_tools')
        .executeTakeFirst();

      if (!existing) {
        return null;
      }

      await trx
        .updateTable('mcp_tools')
        .set({
          status: update.status,
        })
        .where('id', '=', existing.id)
        .executeTakeFirstOrThrow();

      return mapAdminMcpToolStatusMutation(
        {
          ...existing,
          status: update.status,
        },
        existing.status,
      );
    });
  }

  async createAdminMcpEndpoint(input: unknown): Promise<McpEndpointRecord> {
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
      .onConflict((oc) => oc.columns(['mcp_server_id', 'environment']).doNothing())
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      throw new Error(
        `MCP endpoint already exists: ${endpoint.providerSlug}/${endpoint.mcpServerSlug}/${endpoint.environment}`,
      );
    }

    return mapMcpEndpoint(row);
  }

  async updateAdminMcpEndpoint(
    providerSlug: string,
    mcpServerSlug: string,
    environment: McpEndpointTable['environment'],
    input: unknown,
  ): Promise<McpEndpointRecord | null> {
    const update = mcpEndpointUpdateInputSchema.parse(input);
    const endpointForValidation = mcpEndpointInputSchema.parse({
      ...update,
      providerSlug,
      mcpServerSlug,
      environment,
    });

    const provider = await this.findProvider(providerSlug);
    if (!provider) {
      return null;
    }

    const server = await this.findMcpServer(provider.id, mcpServerSlug);
    if (!server) {
      return null;
    }

    const existingEndpoint = await this.findMcpEndpoint(server.id, environment);
    if (!existingEndpoint) {
      return null;
    }

    this.validateEndpointAuthConfigBoundary(endpointForValidation, server);

    const row = await this.db
      .updateTable('mcp_endpoints')
      .set({
        endpoint_url: update.endpointUrl,
        transport: update.transport,
        auth_type: update.authType,
        auth_config_ref: update.authConfigRef,
        status: update.status,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', existingEndpoint.id)
      .returningAll()
      .executeTakeFirst();

    return row ? mapMcpEndpoint(row) : null;
  }

  async updateAdminMcpEndpointStatus(
    providerSlug: string,
    mcpServerSlug: string,
    environment: McpEndpointTable['environment'],
    status: ProviderStatus,
  ): Promise<AdminMcpEndpointStatusMutation | null> {
    const update = statusUpdateInputSchema.parse({ status });

    return this.db.transaction().execute(async (trx) => {
      const existing = await trx
        .selectFrom('mcp_endpoints')
        .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_endpoints.mcp_server_id')
        .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
        .select([
          'mcp_endpoints.id as id',
          'providers.slug as providerSlug',
          'mcp_servers.slug as mcpServerSlug',
          'mcp_endpoints.environment as environment',
          'mcp_endpoints.endpoint_url as endpointUrl',
          'mcp_endpoints.transport as transport',
          'mcp_endpoints.auth_type as authType',
          'mcp_endpoints.auth_config_ref as authConfigRef',
          'mcp_endpoints.status as status',
        ])
        .where('providers.slug', '=', providerSlug)
        .where('mcp_servers.slug', '=', mcpServerSlug)
        .where('mcp_endpoints.environment', '=', environment)
        .forUpdate('mcp_endpoints')
        .executeTakeFirst();

      if (!existing) {
        return null;
      }

      await trx
        .updateTable('mcp_endpoints')
        .set({
          status: update.status,
        })
        .where('id', '=', existing.id)
        .executeTakeFirstOrThrow();

      return mapAdminMcpEndpointStatusMutation(
        {
          ...existing,
          status: update.status,
        },
        existing.status,
      );
    });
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
      .$if(query.limit !== undefined, (qb) => qb.limit(query.limit ?? 0))
      .execute();

    return rows.map((row) => ({
      ...row,
      toolCount: Number(row.toolCount),
    }));
  }

  async getMcpServerWithTools(
    providerSlug: string,
    mcpServerSlug: string,
    query: McpServerWithToolsQuery = {},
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
        .$if(query.toolWireName !== undefined, (qb) =>
          qb.where('wire_name', '=', query.toolWireName ?? ''),
        )
        .$if(query.activeVisibleToolsOnly === true, (qb) =>
          qb.where('status', '=', 'active').where('default_visibility', '=', 'visible'),
        )
        .orderBy('wire_name', 'asc')
        .$if(query.toolLimit !== undefined, (qb) => qb.limit(query.toolLimit ?? 0))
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

  private async getAdminMcpToolById(toolId: string): Promise<AdminMcpToolSummary | null> {
    const row = await this.db
      .selectFrom('mcp_tools')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_tools.mcp_server_id')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .select([
        'mcp_tools.id as id',
        'providers.slug as providerSlug',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_tools.name as name',
        'mcp_tools.wire_name as wireName',
        'mcp_tools.display_name as displayName',
        'mcp_tools.description as description',
        'mcp_tools.input_schema as inputSchema',
        'mcp_tools.output_schema as outputSchema',
        'mcp_tools.required_scopes as requiredScopes',
        'mcp_tools.risk_level as riskLevel',
        'mcp_tools.default_permission as defaultPermission',
        'mcp_tools.default_visibility as defaultVisibility',
        'mcp_tools.status as status',
        'mcp_tools.discovered_at as discoveredAt',
      ])
      .where('mcp_tools.id', '=', toolId)
      .executeTakeFirst();

    return row ? mapAdminMcpToolSummary(row) : null;
  }

  private selectAdminMcpEndpointSummaries() {
    return this.db
      .selectFrom('mcp_endpoints')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_endpoints.mcp_server_id')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .select([
        'mcp_endpoints.id as id',
        'providers.slug as providerSlug',
        'mcp_servers.slug as mcpServerSlug',
        'mcp_endpoints.environment as environment',
        'mcp_endpoints.endpoint_url as endpointUrl',
        'mcp_endpoints.transport as transport',
        'mcp_endpoints.auth_type as authType',
        'mcp_endpoints.auth_config_ref as authConfigRef',
        'mcp_endpoints.status as status',
      ]);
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

  private async validateMcpServerAuthBoundaryForExistingEndpoints(
    providerSlug: string,
    mcpServerSlug: string,
    mcpServerId: string,
    authBoundary: AuthBoundary,
  ): Promise<void> {
    const expectedPrefix =
      authBoundary === 'provider' ? 'provider-auth-config:' : 'mcp-auth-config:';
    const conflictingEndpoint = await this.db
      .selectFrom('mcp_endpoints')
      .select(['auth_type', 'auth_config_ref'])
      .where('mcp_server_id', '=', mcpServerId)
      .where('auth_type', '=', 'oauth2')
      .where((eb) =>
        eb.or([
          eb('auth_config_ref', 'is', null),
          eb('auth_config_ref', 'not like', `${expectedPrefix}%`),
        ]),
      )
      .executeTakeFirst();

    if (conflictingEndpoint) {
      throw new Error(
        `MCP server auth boundary conflicts with existing endpoint auth config refs: ${providerSlug}/${mcpServerSlug}`,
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

  private async findMcpEndpoint(
    mcpServerId: string,
    environment: McpEndpointTable['environment'],
  ): Promise<McpEndpointRow | undefined> {
    return this.db
      .selectFrom('mcp_endpoints')
      .selectAll()
      .where('mcp_server_id', '=', mcpServerId)
      .where('environment', '=', environment)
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

function mapAdminProviderSummary(row: AdminProviderSummaryRow): AdminProviderSummary {
  return {
    providerSlug: row.providerSlug,
    providerDisplayName: row.providerDisplayName,
    description: row.description,
    status: row.status,
    mcpServerCount: parseCount(row.mcpServerCount),
    activeMcpServerCount: parseCount(row.activeMcpServerCount),
    toolCount: parseCount(row.toolCount),
    endpointEnvironmentCount: parseCount(row.endpointEnvironmentCount),
  };
}

function mapAdminProviderDetails(row: AdminProviderSummaryRow): AdminProviderDetails {
  return {
    id: row.id,
    ...mapAdminProviderSummary(row),
  };
}

function mapAdminMcpServerSummary(row: AdminMcpServerSummaryRow): AdminMcpServerSummary {
  return {
    providerSlug: row.providerSlug,
    mcpServerSlug: row.mcpServerSlug,
    mcpServerDisplayName: row.mcpServerDisplayName,
    description: row.description,
    categorySlug: row.categorySlug,
    authBoundary: row.authBoundary,
    status: row.status,
    endpointCount: parseCount(row.endpointCount),
    activeEndpointCount: parseCount(row.activeEndpointCount),
    toolCount: parseCount(row.toolCount),
    highRiskToolCount: parseCount(row.highRiskToolCount),
    restrictedToolCount: parseCount(row.restrictedToolCount),
  };
}

function mapAdminProviderStatusMutation(
  row: AdminProviderStatusMutationRow,
  previousStatus: ProviderStatus,
): AdminProviderStatusMutation {
  return adminProviderStatusMutationSchema.parse({
    id: row.id,
    providerSlug: row.providerSlug,
    providerDisplayName: row.providerDisplayName,
    description: row.description,
    status: row.status,
    previousStatus,
    newStatus: row.status,
  });
}

function mapAdminMcpServerStatusMutation(
  row: AdminMcpServerStatusMutationRow,
  previousStatus: ProviderStatus,
): AdminMcpServerStatusMutation {
  return adminMcpServerStatusMutationSchema.parse({
    id: row.id,
    providerSlug: row.providerSlug,
    mcpServerSlug: row.mcpServerSlug,
    mcpServerDisplayName: row.mcpServerDisplayName,
    description: row.description,
    categorySlug: row.categorySlug,
    authBoundary: row.authBoundary,
    status: row.status,
    previousStatus,
    newStatus: row.status,
  });
}

function mapAdminMcpEndpointSummary(
  row: AdminMcpEndpointSummaryRow,
): AdminMcpEndpointSummary {
  const endpointUrl = new URL(row.endpointUrl);

  return {
    id: row.id,
    providerSlug: row.providerSlug,
    mcpServerSlug: row.mcpServerSlug,
    environment: row.environment,
    endpointHost: endpointUrl.host,
    endpointPath: endpointUrl.pathname,
    transport: row.transport,
    authType: row.authType,
    hasAuthConfigRef: row.authConfigRef !== null,
    status: row.status,
  };
}

function mapAdminMcpEndpointStatusMutation(
  row: AdminMcpEndpointSummaryRow,
  previousStatus: ProviderStatus,
): AdminMcpEndpointStatusMutation {
  return adminMcpEndpointStatusMutationSchema.parse({
    ...mapAdminMcpEndpointSummary(row),
    previousStatus,
    newStatus: row.status,
  });
}

function mapAdminMcpToolSummary(row: AdminMcpToolSummaryRow): AdminMcpToolSummary {
  return adminMcpToolSummarySchema.parse({
    id: row.id,
    providerSlug: row.providerSlug,
    mcpServerSlug: row.mcpServerSlug,
    name: row.name,
    wireName: row.wireName,
    displayName: row.displayName,
    description: row.description,
    inputSchema: row.inputSchema,
    outputSchema: row.outputSchema,
    requiredScopes: row.requiredScopes,
    riskLevel: row.riskLevel,
    defaultPermission: row.defaultPermission,
    defaultVisibility: row.defaultVisibility,
    status: row.status,
    discoveredAt: row.discoveredAt,
  });
}

function mapAdminMcpToolStatusMutation(
  row: AdminMcpToolStatusMutationRow,
  previousStatus: ProviderStatus,
): AdminMcpToolStatusMutation {
  return adminMcpToolStatusMutationSchema.parse({
    id: row.id,
    providerSlug: row.providerSlug,
    mcpServerSlug: row.mcpServerSlug,
    wireName: row.wireName,
    displayName: row.displayName,
    riskLevel: row.riskLevel,
    defaultPermission: row.defaultPermission,
    defaultVisibility: row.defaultVisibility,
    status: row.status,
    previousStatus,
    newStatus: row.status,
  });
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

function parseCount(value: CountValue): number {
  return Number(value);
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
    discoveredAt: row.discovered_at,
  };
}
