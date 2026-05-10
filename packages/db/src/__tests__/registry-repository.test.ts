import type { Kysely } from 'kysely';
import type { RegistryRepository } from '@pine-connect/registry';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyRegistryRepository', () => {
  let db: Kysely<PineDatabase>;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearRegistryTables(db);
  });

  afterEach(async () => {
    await clearRegistryTables(db);
    await db.destroy();
  });

  it('stores one provider with multiple MCP servers and auth boundaries', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertCategory({
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: null,
      status: 'active',
    });
    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'food',
      displayName: 'Swiggy Food',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Swiggy Dineout',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'mcp_server',
      status: 'active',
    });

    const servers = await repository.listProviderServers('swiggy');

    expect(servers.map((server) => [server.serverSlug, server.authBoundary])).toEqual([
      ['dineout', 'mcp_server'],
      ['food', 'provider'],
    ]);
  });

  it('stores endpoint and tool metadata for one MCP server', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertCategory({
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: null,
      status: 'active',
    });
    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: null,
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });
    await repository.upsertMcpTool({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    });

    const server = await repository.getMcpServerWithTools('swiggy', 'instamart');

    expect(server?.provider.slug).toBe('swiggy');
    expect(server?.server.slug).toBe('instamart');
    expect(server?.categorySlug).toBe('quick_commerce');
    expect(server?.endpoints).toHaveLength(1);
    expect(server?.endpoints[0]?.authConfigRef).toBe('provider-auth-config:swiggy');
    expect(server?.tools.map((tool) => tool.wireName)).toEqual([
      'swiggy_instamart__search_products',
    ]);
  });

  it('lists active connector catalog rows for one environment only', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertCategory({
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: null,
      status: 'active',
    });
    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: 'Groceries and household items',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'local',
      endpointUrl: 'http://127.0.0.1:9001/mcp',
      transport: 'streamable_http',
      authType: 'none',
      authConfigRef: null,
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });
    await repository.upsertMcpTool({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      wireName: 'swiggy_instamart__search_products',
      displayName: 'Search products',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['products.read'],
      riskLevel: 'low',
      defaultPermission: 'allow_after_connection',
      defaultVisibility: 'visible',
      status: 'active',
    });
    await repository.upsertMcpTool({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'internal_reprice',
      wireName: 'swiggy_instamart__internal_reprice',
      displayName: 'Internal reprice',
      description: null,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      requiredScopes: ['pricing.write'],
      riskLevel: 'restricted',
      defaultPermission: 'deny',
      defaultVisibility: 'hidden',
      status: 'active',
    });

    const catalog = await repository.listMcpServerCatalog({ environment: 'local' });

    expect(catalog).toEqual([
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: 'Groceries and household items',
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        authType: 'none',
        transport: 'streamable_http',
        toolCount: 1,
      },
    ]);
  });

  it('rejects raw URL auth config refs at the database constraint', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    const server = await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    await expect(
      db
        .insertInto('mcp_endpoints')
        .values({
          mcp_server_id: server.id,
          environment: 'dev',
          endpoint_url: 'https://mcp.swiggy.example/instamart',
          transport: 'streamable_http',
          auth_type: 'oauth2',
          auth_config_ref: 'https://secrets.example.invalid/oauth',
          status: 'active',
        })
        .executeTakeFirstOrThrow(),
    ).rejects.toThrow();
  });

  it('rejects MCP auth config refs for provider-boundary servers', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    await expect(
      repository.upsertMcpEndpoint({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'mcp-auth-config:instamart',
        status: 'active',
      }),
    ).rejects.toThrow(
      'Endpoint auth config ref does not match auth boundary: swiggy/instamart',
    );
  });

  it('rejects provider auth config refs for mcp-server-boundary servers', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Swiggy Dineout',
      description: null,
      categorySlug: null,
      authBoundary: 'mcp_server',
      status: 'active',
    });

    await expect(
      repository.upsertMcpEndpoint({
        providerSlug: 'swiggy',
        mcpServerSlug: 'dineout',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/dineout',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).rejects.toThrow(
      'Endpoint auth config ref does not match auth boundary: swiggy/dineout',
    );
  });

  it('rejects oauth2 endpoints without auth config refs at the database constraint', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    const server = await repository.upsertMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Swiggy Instamart',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    await expect(
      db
        .insertInto('mcp_endpoints')
        .values({
          mcp_server_id: server.id,
          environment: 'dev',
          endpoint_url: 'https://mcp.swiggy.example/instamart',
          transport: 'streamable_http',
          auth_type: 'oauth2',
          auth_config_ref: null,
          status: 'active',
        })
        .executeTakeFirstOrThrow(),
    ).rejects.toThrow();
  });

  it('rejects no-auth endpoints with auth config refs at the database constraint', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertProvider({
      slug: 'local_test',
      displayName: 'Local Test',
      description: null,
      status: 'active',
    });
    const server = await repository.upsertMcpServer({
      providerSlug: 'local_test',
      slug: 'echo',
      displayName: 'Local Echo',
      description: null,
      categorySlug: null,
      authBoundary: 'mcp_server',
      status: 'active',
    });

    await expect(
      db
        .insertInto('mcp_endpoints')
        .values({
          mcp_server_id: server.id,
          environment: 'local',
          endpoint_url: 'http://127.0.0.1:5050/mcp',
          transport: 'streamable_http',
          auth_type: 'none',
          auth_config_ref: 'mcp-auth-config:echo',
          status: 'active',
        })
        .executeTakeFirstOrThrow(),
    ).rejects.toThrow();
  });

  it('seeds local and Swiggy registry fixtures idempotently', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    const { seedDefaultRegistry } = await import('../registry/registry-seed.js');

    await seedDefaultRegistry(repository);
    await seedDefaultRegistry(repository);

    const swiggyServers = await repository.listProviderServers('swiggy');
    const localServers = await repository.listProviderServers('local_test');

    expect(swiggyServers.map((server) => server.serverSlug).sort()).toEqual([
      'dineout',
      'food',
      'instamart',
    ]);
    expect(localServers).toEqual([
      expect.objectContaining({
        providerSlug: 'local_test',
        serverSlug: 'echo',
        authBoundary: 'mcp_server',
      }),
    ]);

    const swiggyInstamart = await repository.getMcpServerWithTools('swiggy', 'instamart');
    const localEcho = await repository.getMcpServerWithTools('local_test', 'echo');

    expect(swiggyInstamart?.endpoints).toHaveLength(1);
    expect(swiggyInstamart?.tools.map((tool) => tool.wireName)).toEqual([
      'swiggy_instamart__search_products',
    ]);
    expect(localEcho?.endpoints).toHaveLength(1);
    expect(localEcho?.tools.map((tool) => tool.wireName)).toEqual([
      'local_test_echo__echo',
    ]);
  });

  it('returns an admin registry summary including inactive objects and requested-environment endpoints only', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await seedAdminRegistryFixture(repository);

    const summary = await repository.getAdminRegistrySummary('local');

    expect(summary).toEqual({
      environment: 'local',
      providerCount: 3,
      mcpServerCount: 4,
      endpointCount: 3,
      toolCount: 5,
      disabledObjectCount: 4,
    });
  });

  it('lists admin provider summaries including disabled providers and requested-environment counts', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await seedAdminRegistryFixture(repository);

    const providers = await repository.listAdminProviders('local');

    expect(providers).toEqual([
      {
        providerSlug: 'disabled_provider',
        providerDisplayName: 'Disabled Provider',
        description: 'Temporarily off',
        status: 'disabled',
        mcpServerCount: 1,
        activeMcpServerCount: 1,
        toolCount: 1,
        endpointEnvironmentCount: 1,
      },
      {
        providerSlug: 'draft_provider',
        providerDisplayName: 'Draft Provider',
        description: null,
        status: 'draft',
        mcpServerCount: 1,
        activeMcpServerCount: 0,
        toolCount: 1,
        endpointEnvironmentCount: 0,
      },
      {
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy',
        description: 'Food and grocery',
        status: 'active',
        mcpServerCount: 2,
        activeMcpServerCount: 1,
        toolCount: 3,
        endpointEnvironmentCount: 2,
      },
    ]);
  });

  it('returns admin provider details for an existing provider and null for a missing provider', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await seedAdminRegistryFixture(repository);

    const provider = await repository.getAdminProvider('swiggy', 'local');
    const missingProvider = await repository.getAdminProvider('missing_provider', 'local');

    expect(typeof provider?.id).toBe('string');
    expect(provider).toMatchObject({
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      description: 'Food and grocery',
      status: 'active',
      mcpServerCount: 2,
      activeMcpServerCount: 1,
      toolCount: 3,
      endpointEnvironmentCount: 2,
    });
    expect(missingProvider).toBeNull();
  });

  it('lists admin MCP server summaries including disabled servers and high or restricted risk counts', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await seedAdminRegistryFixture(repository);

    const servers = await repository.listAdminMcpServers('swiggy', 'local');

    expect(servers).toEqual([
      {
        providerSlug: 'swiggy',
        mcpServerSlug: 'dineout',
        mcpServerDisplayName: 'Swiggy Dineout',
        description: null,
        categorySlug: 'quick_commerce',
        authBoundary: 'mcp_server',
        status: 'disabled',
        endpointCount: 1,
        activeEndpointCount: 0,
        toolCount: 1,
        highRiskToolCount: 0,
        restrictedToolCount: 1,
      },
      {
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: 'Groceries and household items',
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        status: 'active',
        endpointCount: 1,
        activeEndpointCount: 1,
        toolCount: 2,
        highRiskToolCount: 1,
        restrictedToolCount: 0,
      },
    ]);
    for (const server of servers) {
      expect(server).not.toHaveProperty('endpointUrl');
      expect(server).not.toHaveProperty('authConfigRef');
    }
  });

  it('creates and updates provider metadata without exposing upsert semantics to admin mutations', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    const created = await repository.createAdminProvider({
      slug: 'zomato',
      displayName: 'Zomato',
      description: 'Food delivery MCP services.',
      status: 'draft',
    });
    const updated = await repository.updateAdminProvider('zomato', {
      displayName: 'Zomato Platform',
      description: 'Food delivery and dining MCP services.',
      status: 'active',
    });
    const missing = await repository.updateAdminProvider('missing-provider', {
      displayName: 'Missing',
      description: null,
      status: 'active',
    });

    await expect(
      repository.createAdminProvider({
        slug: 'zomato',
        displayName: 'Duplicate Zomato',
        description: null,
        status: 'draft',
      }),
    ).rejects.toThrow('Provider already exists: zomato');
    expect(created.slug).toBe('zomato');
    expect(updated).toMatchObject({
      slug: 'zomato',
      displayName: 'Zomato Platform',
      description: 'Food delivery and dining MCP services.',
      status: 'active',
    });
    expect(missing).toBeNull();
  });

  it('creates and updates MCP server metadata under an existing provider', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.upsertCategory({
      slug: 'quick_commerce',
      displayName: 'Quick Commerce',
      description: null,
      status: 'active',
    });
    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });

    const created = await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: 'Quick commerce.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'draft',
    });
    const updated = await repository.updateAdminMcpServer('swiggy', 'instamart', {
      displayName: 'Swiggy Instamart MCP',
      description: 'Quick commerce and groceries.',
      categorySlug: null,
      authBoundary: 'mcp_server',
      status: 'active',
    });
    const missing = await repository.updateAdminMcpServer('swiggy', 'missing-server', {
      displayName: 'Missing MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    await expect(
      repository.createAdminMcpServer({
        providerSlug: 'swiggy',
        slug: 'instamart',
        displayName: 'Duplicate Instamart',
        description: null,
        categorySlug: null,
        authBoundary: 'provider',
        status: 'draft',
      }),
    ).rejects.toThrow('MCP server already exists: swiggy/instamart');
    expect(created.slug).toBe('instamart');
    expect(updated).toMatchObject({
      slug: 'instamart',
      displayName: 'Swiggy Instamart MCP',
      description: 'Quick commerce and groceries.',
      authBoundary: 'mcp_server',
      status: 'active',
    });
    expect(missing).toBeNull();
  });

  it('returns null when updating an MCP server under a missing provider', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    const missing = await repository.updateAdminMcpServer('missing-provider', 'instamart', {
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    expect(missing).toBeNull();
  });

  it('rejects MCP server auth boundary updates that conflict with existing endpoint auth refs', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'active',
    });

    await expect(
      repository.updateAdminMcpServer('swiggy', 'instamart', {
        displayName: 'Instamart MCP',
        description: null,
        categorySlug: null,
        authBoundary: 'mcp_server',
        status: 'active',
      }),
    ).rejects.toThrow(
      'MCP server auth boundary conflicts with existing endpoint auth config refs: swiggy/instamart',
    );
  });

  it('lists safe admin MCP endpoint summaries for one server', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'local',
      endpointUrl: 'http://127.0.0.1:9001/mcp?debug=true',
      transport: 'streamable_http',
      authType: 'none',
      authConfigRef: null,
      status: 'active',
    });
    await repository.upsertMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointUrl: 'https://mcp.swiggy.example/instamart?token=secret',
      transport: 'sse',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });

    const endpoints = await repository.listAdminMcpEndpoints('swiggy', 'instamart');

    expect(endpoints.every((endpoint) => typeof endpoint.id === 'string')).toBe(true);
    expect(endpoints).toEqual([
      {
        id: endpoints[0]?.id,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'local',
        endpointHost: '127.0.0.1:9001',
        endpointPath: '/mcp',
        transport: 'streamable_http',
        authType: 'none',
        hasAuthConfigRef: false,
        status: 'active',
      },
      {
        id: endpoints[1]?.id,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'uat',
        endpointHost: 'mcp.swiggy.example',
        endpointPath: '/instamart',
        transport: 'sse',
        authType: 'oauth2',
        hasAuthConfigRef: true,
        status: 'draft',
      },
    ]);
    for (const endpoint of endpoints) {
      expect(endpoint).not.toHaveProperty('endpointUrl');
      expect(endpoint).not.toHaveProperty('authConfigRef');
    }
  });

  it('records newly discovered MCP tools with conservative review defaults', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);

    const discoveredAt = new Date('2026-05-10T07:30:00.000Z');
    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: ['products.read'],
      },
    ], discoveredAt);

    const tools = await repository.listAdminMcpTools('swiggy', 'instamart');

    expect(tools).toEqual([
      {
        id: tools[0]?.id,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Searches grocery products.',
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: ['products.read'],
        riskLevel: 'medium',
        defaultPermission: 'ask_user',
        defaultVisibility: 'hidden',
        status: 'draft',
        discoveredAt,
      },
    ]);
  });

  it('records native provider MCP tool names separately from safe wire names', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);

    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search.products',
        wireName: 'swiggy_instamart__search_products_a1b2c3d4',
        displayName: 'Search products',
        description: null,
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: [],
      },
      {
        name: 'search/products',
        wireName: 'swiggy_instamart__search_products_d4c3b2a1',
        displayName: 'Search products alternate',
        description: null,
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: [],
      },
    ], new Date('2026-05-10T07:30:00.000Z'));

    const tools = await repository.listAdminMcpTools('swiggy', 'instamart');

    expect(tools.map((tool) => tool.name)).toEqual(['search.products', 'search/products']);
    expect(tools.map((tool) => tool.wireName)).toEqual([
      'swiggy_instamart__search_products_a1b2c3d4',
      'swiggy_instamart__search_products_d4c3b2a1',
    ]);
  });

  it('preserves reviewed classification while rediscovery refreshes discovered metadata', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);

    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: 'Old description.',
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: ['products.read'],
      },
    ], new Date('2026-05-10T07:30:00.000Z'));
    const [tool] = await repository.listAdminMcpTools('swiggy', 'instamart');
    if (!tool) {
      throw new Error('Expected discovered tool to exist.');
    }

    await repository.updateAdminMcpTool(tool.id, {
      displayName: 'Reviewed search products',
      description: 'Reviewed description.',
      riskLevel: 'restricted',
      defaultPermission: 'deny',
      defaultVisibility: 'visible',
      status: 'active',
    });

    const rediscoveredAt = new Date('2026-05-10T08:45:00.000Z');
    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products_v2',
        displayName: 'Search products v2',
        description: 'Fresh provider description.',
        inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
        outputSchema: { type: 'object', properties: { products: { type: 'array' } } },
        requiredScopes: ['products.read', 'catalog.read'],
      },
    ], rediscoveredAt);

    const [rediscovered] = await repository.listAdminMcpTools('swiggy', 'instamart');

    expect(rediscovered).toMatchObject({
      id: tool.id,
      wireName: 'swiggy_instamart__search_products_v2',
      displayName: 'Search products v2',
      description: 'Fresh provider description.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      outputSchema: { type: 'object', properties: { products: { type: 'array' } } },
      requiredScopes: ['products.read', 'catalog.read'],
      riskLevel: 'restricted',
      defaultPermission: 'deny',
      defaultVisibility: 'visible',
      status: 'active',
      discoveredAt: rediscoveredAt,
    });
  });

  it('lists safe admin MCP tool summaries scoped to one provider server', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'dineout',
      displayName: 'Dineout MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    const discoveredAt = new Date('2026-05-10T07:30:00.000Z');
    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: null,
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: [],
      },
    ], discoveredAt);
    await repository.recordDiscoveredMcpTools('swiggy', 'dineout', [
      {
        name: 'search_restaurants',
        wireName: 'swiggy_dineout__search_restaurants',
        displayName: 'Search restaurants',
        description: null,
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: [],
      },
    ], discoveredAt);

    const tools = await repository.listAdminMcpTools('swiggy', 'instamart');

    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      name: 'search_products',
      discoveredAt,
    });
    expect(tools[0]).not.toHaveProperty('mcpServerId');
    expect(tools[0]).not.toHaveProperty('createdAt');
    expect(tools[0]).not.toHaveProperty('updatedAt');
  });

  it('returns null when updating missing admin MCP tool metadata', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);

    const update = await repository.updateAdminMcpTool(
      '8f8b5f45-937e-44e2-b9f8-3b09700ad2b7',
      {
        displayName: 'Missing tool',
        description: null,
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
        defaultVisibility: 'visible',
        status: 'active',
      },
    );

    expect(update).toBeNull();
    expect(await repository.listAdminMcpTools('swiggy', 'instamart')).toEqual([]);
  });

  it('sanitizes discovered tool schemas before storing them', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);
    await createDiscoveryFixture(repository);

    await repository.recordDiscoveredMcpTools('swiggy', 'instamart', [
      {
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        description: null,
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              examples: ['milk', 'FAKE_STRIPE_TEST_KEY_51MxTOKENSECRET'],
              default: 'raw-token',
              const: 'raw-secret',
              enum: ['safe_value', 'ghp_1234567890abcdef1234567890abcdef1234'],
            },
          },
        },
        outputSchema: {
          type: 'object',
          example: {
            cookie: 'raw-cookie',
            code: 'raw-code',
            state: 'raw-state',
          },
        },
        requiredScopes: [],
      },
    ], new Date('2026-05-10T07:30:00.000Z'));

    const [tool] = await repository.listAdminMcpTools('swiggy', 'instamart');
    if (!tool) {
      throw new Error('Expected sanitized tool to exist.');
    }

    expect(tool.inputSchema).toEqual({
      type: 'object',
      properties: {
        query: {
          type: 'string',
          enum: ['safe_value'],
        },
      },
    });
    expect(tool.outputSchema).toEqual({ type: 'object' });
  });

  it('creates admin MCP endpoints and rejects duplicate environments', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });

    const created = await repository.createAdminMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });

    await expect(
      repository.createAdminMcpEndpoint({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/duplicate',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      }),
    ).rejects.toThrow('MCP endpoint already exists: swiggy/instamart/dev');
    expect(created).toMatchObject({
      environment: 'dev',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });
  });

  it('updates admin MCP endpoints without creating missing endpoints', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.createAdminMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });

    const updated = await repository.updateAdminMcpEndpoint('swiggy', 'instamart', 'uat', {
      endpointUrl: 'https://mcp.swiggy.example/instamart-v2',
      transport: 'sse',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy-v2',
      status: 'active',
    });
    const missingProvider = await repository.updateAdminMcpEndpoint(
      'missing-provider',
      'instamart',
      'uat',
      {
        endpointUrl: 'https://mcp.swiggy.example/missing',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      },
    );
    const missingServer = await repository.updateAdminMcpEndpoint(
      'swiggy',
      'missing-server',
      'uat',
      {
        endpointUrl: 'https://mcp.swiggy.example/missing',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      },
    );
    const missingEndpoint = await repository.updateAdminMcpEndpoint(
      'swiggy',
      'instamart',
      'prod',
      {
        endpointUrl: 'https://mcp.swiggy.example/prod',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:swiggy',
        status: 'active',
      },
    );

    expect(updated).toMatchObject({
      environment: 'uat',
      endpointUrl: 'https://mcp.swiggy.example/instamart-v2',
      transport: 'sse',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy-v2',
      status: 'active',
    });
    expect(missingProvider).toBeNull();
    expect(missingServer).toBeNull();
    expect(missingEndpoint).toBeNull();
  });

  it('rejects invalid admin MCP endpoint mutations at the repository boundary', async () => {
    const { KyselyRegistryRepository } = await import(
      '../registry/kysely-registry-repository.js'
    );
    const repository = new KyselyRegistryRepository(db);

    await repository.createAdminProvider({
      slug: 'swiggy',
      displayName: 'Swiggy',
      description: null,
      status: 'active',
    });
    await repository.createAdminMcpServer({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: null,
      categorySlug: null,
      authBoundary: 'provider',
      status: 'active',
    });
    await repository.createAdminMcpEndpoint({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      environment: 'uat',
      endpointUrl: 'https://mcp.swiggy.example/instamart',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'draft',
    });

    await expect(
      repository.createAdminMcpEndpoint({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'prod',
        endpointUrl: 'https://mcp.swiggy.example/prod',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }),
    ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');
    await expect(
      repository.createAdminMcpEndpoint({
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        environment: 'dev',
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'mcp-auth-config:instamart',
        status: 'active',
      }),
    ).rejects.toThrow(
      'Endpoint auth config ref does not match auth boundary: swiggy/instamart',
    );
    await expect(
      repository.updateAdminMcpEndpoint('swiggy', 'instamart', 'prod', {
        endpointUrl: 'https://mcp.swiggy.example/prod',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'active',
      }),
    ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');
    await expect(
      repository.updateAdminMcpEndpoint('swiggy', 'instamart', 'uat', {
        endpointUrl: 'https://mcp.swiggy.example/instamart',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'mcp-auth-config:instamart',
        status: 'active',
      }),
    ).rejects.toThrow(
      'Endpoint auth config ref does not match auth boundary: swiggy/instamart',
    );
  });
});

async function createDiscoveryFixture(repository: RegistryRepository): Promise<void> {
  await repository.createAdminProvider({
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: null,
    status: 'active',
  });
  await repository.createAdminMcpServer({
    providerSlug: 'swiggy',
    slug: 'instamart',
    displayName: 'Instamart MCP',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });
}

async function seedAdminRegistryFixture(repository: RegistryRepository): Promise<void> {
  await repository.upsertCategory({
    slug: 'quick_commerce',
    displayName: 'Quick Commerce',
    description: null,
    status: 'active',
  });
  await repository.upsertProvider({
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: 'Food and grocery',
    status: 'active',
  });
  await repository.upsertProvider({
    slug: 'disabled_provider',
    displayName: 'Disabled Provider',
    description: 'Temporarily off',
    status: 'disabled',
  });
  await repository.upsertProvider({
    slug: 'draft_provider',
    displayName: 'Draft Provider',
    description: null,
    status: 'draft',
  });
  await repository.upsertMcpServer({
    providerSlug: 'swiggy',
    slug: 'instamart',
    displayName: 'Swiggy Instamart',
    description: 'Groceries and household items',
    categorySlug: 'quick_commerce',
    authBoundary: 'provider',
    status: 'active',
  });
  await repository.upsertMcpServer({
    providerSlug: 'swiggy',
    slug: 'dineout',
    displayName: 'Swiggy Dineout',
    description: null,
    categorySlug: 'quick_commerce',
    authBoundary: 'mcp_server',
    status: 'disabled',
  });
  await repository.upsertMcpServer({
    providerSlug: 'disabled_provider',
    slug: 'checkout',
    displayName: 'Disabled Checkout',
    description: null,
    categorySlug: null,
    authBoundary: 'provider',
    status: 'active',
  });
  await repository.upsertMcpServer({
    providerSlug: 'draft_provider',
    slug: 'echo',
    displayName: 'Draft Echo',
    description: null,
    categorySlug: null,
    authBoundary: 'mcp_server',
    status: 'draft',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    environment: 'local',
    endpointUrl: 'http://127.0.0.1:9001/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'active',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    environment: 'uat',
    endpointUrl: 'https://mcp.swiggy.example/instamart',
    transport: 'streamable_http',
    authType: 'oauth2',
    authConfigRef: 'provider-auth-config:swiggy',
    status: 'disabled',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'swiggy',
    mcpServerSlug: 'dineout',
    environment: 'local',
    endpointUrl: 'http://127.0.0.1:9002/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'disabled',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'disabled_provider',
    mcpServerSlug: 'checkout',
    environment: 'local',
    endpointUrl: 'http://127.0.0.1:9003/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'draft',
  });
  await repository.upsertMcpEndpoint({
    providerSlug: 'draft_provider',
    mcpServerSlug: 'echo',
    environment: 'dev',
    endpointUrl: 'http://127.0.0.1:9004/mcp',
    transport: 'streamable_http',
    authType: 'none',
    authConfigRef: null,
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    name: 'search_products',
    wireName: 'swiggy_instamart__search_products',
    displayName: 'Search products',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['products.read'],
    riskLevel: 'low',
    defaultPermission: 'allow_after_connection',
    defaultVisibility: 'visible',
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'swiggy',
    mcpServerSlug: 'instamart',
    name: 'export_inventory',
    wireName: 'swiggy_instamart__export_inventory',
    displayName: 'Export inventory',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['inventory.read'],
    riskLevel: 'high',
    defaultPermission: 'ask_user',
    defaultVisibility: 'hidden',
    status: 'active',
  });
  await repository.upsertMcpTool({
    providerSlug: 'swiggy',
    mcpServerSlug: 'dineout',
    name: 'delete_booking',
    wireName: 'swiggy_dineout__delete_booking',
    displayName: 'Delete booking',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['booking.write'],
    riskLevel: 'restricted',
    defaultPermission: 'deny',
    defaultVisibility: 'hidden',
    status: 'disabled',
  });
  await repository.upsertMcpTool({
    providerSlug: 'disabled_provider',
    mcpServerSlug: 'checkout',
    name: 'create_checkout',
    wireName: 'disabled_provider_checkout__create_checkout',
    displayName: 'Create checkout',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: ['checkout.write'],
    riskLevel: 'medium',
    defaultPermission: 'ask_user',
    defaultVisibility: 'visible',
    status: 'draft',
  });
  await repository.upsertMcpTool({
    providerSlug: 'draft_provider',
    mcpServerSlug: 'echo',
    name: 'echo_message',
    wireName: 'draft_provider_echo__echo_message',
    displayName: 'Echo message',
    description: null,
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    requiredScopes: [],
    riskLevel: 'restricted',
    defaultPermission: 'deny',
    defaultVisibility: 'visible',
    status: 'active',
  });
}

async function clearRegistryTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('vault_tokens').execute();
  await db.deleteFrom('user_connections').execute();
  await db.deleteFrom('user_tool_permissions').execute();
  await db.deleteFrom('mcp_tools').execute();
  await db.deleteFrom('mcp_endpoints').execute();
  await db.deleteFrom('mcp_servers').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('provider_categories').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}
