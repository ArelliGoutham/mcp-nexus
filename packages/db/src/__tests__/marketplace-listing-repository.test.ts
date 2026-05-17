import { sql, type Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import {
  KyselyMarketplaceListingRepository,
  MarketplaceListingConflictError,
  MarketplaceListingTransitionError,
} from '../developer/kysely-marketplace-listing-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyMarketplaceListingRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyMarketplaceListingRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearMarketplaceTables(db);
    repository = new KyselyMarketplaceListingRepository(db);
  });

  afterEach(async () => {
    await clearMarketplaceTables(db);
    await db.destroy();
  });

  it('creates a draft listing with safe marketplace fields', async () => {
    const { provider, server, developerUser } = await seedMarketplaceDependencies(db);

    const listing = await repository.createDraft({
      providerId: provider.id,
      mcpServerId: server.id,
      createdByUserId: developerUser.id,
      updatedByUserId: developerUser.id,
      title: 'Instamart Marketplace Tools',
      slug: 'instamart-marketplace-tools',
      shortDescription: 'Grocery catalog and cart automation.',
      longDescription: 'Use safe grocery catalog, cart, and order status tools.',
      categorySlugs: ['quick_commerce'],
      tags: ['groceries', 'orders'],
      targetEnvironments: ['local'],
      documentationUrl: 'https://docs.swiggy.example/instamart',
      supportUrl: 'https://support.swiggy.example',
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: 'asset:logo',
      screenshotAssetRefs: ['asset:screenshot-1'],
      securityReviewRequired: false,
    });

    expect(listing).toMatchObject({
      providerId: provider.id,
      providerSlug: 'swiggy',
      mcpServerId: server.id,
      mcpServerSlug: 'instamart',
      status: 'draft',
      title: 'Instamart Marketplace Tools',
      slug: 'instamart-marketplace-tools',
      targetEnvironments: ['local'],
      documentationUrl: 'https://docs.swiggy.example/instamart',
      securityReviewRequired: false,
      submittedByUserId: null,
      reviewedByUserId: null,
      publishedByUserId: null,
    });
    expect(JSON.stringify(listing)).not.toMatch(unsafeMarketplacePattern);
  });

  it('enforces one listing per provider and MCP server', async () => {
    const { provider, server, developerUser } = await seedMarketplaceDependencies(db);

    await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools'),
    );

    await expect(
      repository.createDraft(
        createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools-copy'),
      ),
    ).rejects.toThrow(/marketplace listing already exists/iu);
  });

  it('maps duplicate slug create conflicts to marketplace listing conflict errors', async () => {
    const { provider, server, developerUser } = await seedMarketplaceDependencies(db);
    const otherServer = await seedAdditionalMcpServer(db, provider.slug, 'instamart-plus');

    await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'shared-listing-slug'),
    );

    await expect(
      repository.createDraft(
        createDraftInput(
          provider.id,
          otherServer.id,
          developerUser.id,
          'shared-listing-slug',
        ),
      ),
    ).rejects.toBeInstanceOf(MarketplaceListingConflictError);
  });

  it('maps duplicate slug update conflicts to marketplace listing conflict errors', async () => {
    const { provider, server, developerUser } = await seedMarketplaceDependencies(db);
    const otherServer = await seedAdditionalMcpServer(db, provider.slug, 'instamart-plus');
    const firstListing = await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'shared-listing-slug'),
    );
    const secondListing = await repository.createDraft(
      createDraftInput(provider.id, otherServer.id, developerUser.id, 'unique-listing-slug'),
    );

    await expect(
      repository.updateDeveloperDraft({
        listingId: secondListing.id,
        userId: developerUser.id,
        updatedByUserId: developerUser.id,
        slug: firstListing.slug,
      }),
    ).rejects.toBeInstanceOf(MarketplaceListingConflictError);
  });

  it('lists only developer-owned listings and never returns backend endpoint fields', async () => {
    const { provider, server, developerUser, otherUser } =
      await seedMarketplaceDependencies(db);
    await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools'),
    );

    const owned = await repository.listForDeveloper({ userId: developerUser.id });
    const unowned = await repository.listForDeveloper({ userId: otherUser.id });

    expect(owned).toHaveLength(1);
    expect(owned[0]).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      slug: 'instamart-tools',
    });
    expect(unowned).toEqual([]);
    expect(JSON.stringify({ owned, unowned })).not.toMatch(unsafeMarketplacePattern);
  });

  it('rejects invalid developer and admin state transitions with typed errors', async () => {
    const { provider, server, developerUser, adminUser } =
      await seedMarketplaceDependencies(db);
    const draft = await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools'),
    );
    const submitted = await repository.submitDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      submittedByUserId: developerUser.id,
    });

    expect(submitted.status).toBe('submitted');
    await expect(
      repository.updateDeveloperDraft({
        listingId: draft.id,
        userId: developerUser.id,
        updatedByUserId: developerUser.id,
        title: 'Edited after submit',
      }),
    ).rejects.toMatchObject({
      code: 'invalid_state_transition',
      fromStatus: 'submitted',
      action: 'developer_update',
    });
    await expect(
      repository.publishListing({
        listingId: draft.id,
        publishedByUserId: adminUser.id,
        hasSecurityAdminCapability: true,
      }),
    ).rejects.toBeInstanceOf(MarketplaceListingTransitionError);
  });

  it('requires unpublished listings to be revised before developer submission', async () => {
    const { provider, server, developerUser, adminUser } =
      await seedMarketplaceDependencies(db);
    const draft = await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools'),
    );
    await repository.submitDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      submittedByUserId: developerUser.id,
    });
    await repository.reviewListing({
      listingId: draft.id,
      reviewedByUserId: adminUser.id,
      decision: 'approve',
      summary: 'Approved for local marketplace publishing.',
    });
    await repository.publishListing({
      listingId: draft.id,
      publishedByUserId: adminUser.id,
      hasSecurityAdminCapability: true,
    });
    const unpublished = await repository.unpublishListing({
      listingId: draft.id,
      unpublishedByUserId: adminUser.id,
      summary: 'Temporarily removed from marketplace.',
    });

    expect(unpublished.status).toBe('unpublished');
    await expect(
      repository.submitDeveloperDraft({
        listingId: draft.id,
        userId: developerUser.id,
        submittedByUserId: developerUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'invalid_state_transition',
      fromStatus: 'unpublished',
      action: 'submit',
    });

    const revised = await repository.updateDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      updatedByUserId: developerUser.id,
      title: 'Instamart Marketplace Tools Revised',
    });
    expect(revised.status).toBe('draft');

    const submitted = await repository.submitDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      submittedByUserId: developerUser.id,
    });
    expect(submitted.status).toBe('submitted');
  });

  it('publishes only approved or unpublished listings with active publish dependencies', async () => {
    const { provider, server, developerUser, adminUser } =
      await seedMarketplaceDependencies(db);
    const draft = await repository.createDraft(
      createDraftInput(provider.id, server.id, developerUser.id, 'instamart-tools'),
    );

    await expect(
      repository.publishListing({
        listingId: draft.id,
        publishedByUserId: adminUser.id,
        hasSecurityAdminCapability: true,
      }),
    ).rejects.toMatchObject({
      code: 'invalid_state_transition',
      fromStatus: 'draft',
      action: 'publish',
    });

    await repository.submitDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      submittedByUserId: developerUser.id,
    });
    const approved = await repository.reviewListing({
      listingId: draft.id,
      reviewedByUserId: adminUser.id,
      decision: 'approve',
      summary: 'Approved for local marketplace publishing.',
    });

    expect(approved.status).toBe('approved');
    expect(
      await repository.getPublishEligibility({
        listingId: draft.id,
        hasSecurityAdminCapability: true,
      }),
    ).toMatchObject({
      eligible: true,
      reasons: [],
      activeEndpointEnvironments: ['local'],
      requiresSecurityAdmin: false,
    });

    const published = await repository.publishListing({
      listingId: draft.id,
      publishedByUserId: adminUser.id,
      hasSecurityAdminCapability: true,
    });
    expect(published).toMatchObject({
      status: 'published',
      publishedByUserId: adminUser.id,
    });

    await db
      .updateTable('mcp_endpoints')
      .set({ status: 'disabled' })
      .where('mcp_server_id', '=', server.id)
      .execute();
    const unpublished = await repository.unpublishListing({
      listingId: draft.id,
      unpublishedByUserId: adminUser.id,
      summary: 'Endpoint dependency disabled.',
    });

    expect(unpublished.status).toBe('unpublished');
    await expect(
      repository.publishListing({
        listingId: draft.id,
        publishedByUserId: adminUser.id,
        hasSecurityAdminCapability: true,
      }),
    ).rejects.toMatchObject({
      code: 'publish_not_eligible',
      reasons: ['no_active_endpoint_for_target_environment'],
    });
  });

  it('requires security admin capability for production or security-sensitive publish', async () => {
    const { provider, server, developerUser, adminUser } =
      await seedMarketplaceDependencies(db);
    await db
      .insertInto('mcp_endpoints')
      .values({
        mcp_server_id: server.id,
        environment: 'prod',
        endpoint_url: 'https://prod.swiggy.example/instamart',
        transport: 'streamable_http',
        auth_type: 'oauth2',
        auth_config_ref: 'provider-auth-config:swiggy',
        status: 'active',
      })
      .executeTakeFirstOrThrow();
    const draft = await repository.createDraft({
      ...createDraftInput(provider.id, server.id, developerUser.id, 'instamart-prod'),
      targetEnvironments: ['prod'],
      securityReviewRequired: true,
    });

    await repository.submitDeveloperDraft({
      listingId: draft.id,
      userId: developerUser.id,
      submittedByUserId: developerUser.id,
    });
    await repository.reviewListing({
      listingId: draft.id,
      reviewedByUserId: adminUser.id,
      decision: 'approve',
      summary: 'Approved after production review.',
    });

    await expect(
      repository.publishListing({
        listingId: draft.id,
        publishedByUserId: adminUser.id,
        hasSecurityAdminCapability: false,
      }),
    ).rejects.toMatchObject({
      code: 'publish_not_eligible',
      reasons: ['security_admin_required'],
    });

    const published = await repository.publishListing({
      listingId: draft.id,
      publishedByUserId: adminUser.id,
      hasSecurityAdminCapability: true,
    });

    expect(published.status).toBe('published');
    expect(JSON.stringify(published)).not.toMatch(unsafeMarketplacePattern);
  });

  it('lists only published marketplace listings visible in the requested environment', async () => {
    await seedUserMarketplaceListings(db);

    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    expect(visible.items.map((listing) => listing.mcpServerSlug)).toContain(
      'swiggy-mock',
    );
    expect(visible.items.map((listing) => listing.mcpServerSlug)).not.toContain(
      'draft-server',
    );
    expect(
      visible.items.every((listing) => listing.targetEnvironments.includes('local')),
    ).toBe(true);
  });

  it('hides unpublished, inactive provider, inactive MCP server, and wrong-environment listings', async () => {
    await seedUserMarketplaceListings(db);

    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    expect(
      visible.items.find((listing) => listing.mcpServerSlug === 'draft-server'),
    ).toBeUndefined();
    expect(
      visible.items.find((listing) => listing.providerSlug === 'inactive-provider'),
    ).toBeUndefined();
    expect(
      visible.items.find((listing) => listing.mcpServerSlug === 'inactive-server'),
    ).toBeUndefined();
    expect(
      visible.items.find((listing) => listing.mcpServerSlug === 'prod-only-server'),
    ).toBeUndefined();
  });

  it('marks published listings without active endpoint or visible tools as temporarily unavailable', async () => {
    await seedUserMarketplaceListings(db);

    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    const noEndpoint = visible.items.find(
      (item) => item.mcpServerSlug === 'published-no-endpoint',
    );
    expect(noEndpoint?.availability).toEqual({
      status: 'temporarily_unavailable',
      reason: 'no_active_endpoint_for_environment',
    });
    expect(noEndpoint?.connectable).toBe(false);

    const noTools = visible.items.find(
      (item) => item.mcpServerSlug === 'published-no-tools',
    );
    expect(noTools?.availability).toEqual({
      status: 'temporarily_unavailable',
      reason: 'no_visible_tools_for_environment',
    });
    expect(noTools?.connectable).toBe(false);
    expect(noTools?.riskClass).toBe('restricted');
  });

  it('marks published listings blocked by runtime kill switches as temporarily unavailable', async () => {
    await seedUserMarketplaceListings(db);
    await db
      .insertInto('runtime_kill_switches')
      .values({
        id: 'ks_marketplace_pinecommerce_swiggy_mock',
        scope: 'mcp_server',
        environment: 'local',
        provider_slug: 'pinecommerce',
        mcp_server_slug: 'swiggy-mock',
        active: true,
        reason: 'Temporarily paused during marketplace safety review.',
        created_by_user_id: 'marketplace-admin',
      })
      .executeTakeFirstOrThrow();

    const listing = await repository.findForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
    });

    expect(listing).toMatchObject({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      availability: {
        status: 'temporarily_unavailable',
        reason: 'runtime_safety_blocked',
      },
      connectable: false,
      visibleToolCount: 2,
    });
  });

  it('finds one visible marketplace listing by provider and MCP server slug', async () => {
    await seedUserMarketplaceListings(db);

    const listing = await repository.findForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
    });

    expect(listing).toMatchObject({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      availability: {
        status: 'available',
        reason: 'active_endpoint_available',
      },
      connectable: true,
      visibleToolCount: 2,
      highRiskToolCount: 1,
    });
    expect(JSON.stringify(listing)).not.toMatch(unsafeMarketplacePattern);
  });

  it('counts visible restricted tools as high-risk in user marketplace projections', async () => {
    await seedUserMarketplaceListings(db);
    await db
      .updateTable('mcp_tools')
      .set({ default_visibility: 'visible' })
      .where('name', '=', 'internal-debug')
      .execute();

    const listing = await repository.findForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
    });

    expect(listing).toMatchObject({
      visibleToolCount: 3,
      highRiskToolCount: 2,
      riskClass: 'restricted',
    });
  });

  it('supports provider, category, tag, search filters and bounded pagination', async () => {
    await seedUserMarketplaceListings(db);

    const result = await repository.listForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      categorySlug: 'quick_commerce',
      tag: 'groceries',
      query: 'swiggy',
      limit: 999,
      offset: -10,
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
    });
    expect(result.limit).toBe(100);
    expect(result.offset).toBe(0);
    expect(result.totalVisible).toBeGreaterThanOrEqual(1);
    expect(result.hasMore).toBe(false);
  });

  it('reports a bounded visible count when more rows exist beyond the requested page', async () => {
    await seedUserMarketplaceListings(db);

    const result = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 1,
      offset: 0,
    });

    expect(result.items).toHaveLength(1);
    expect(result.hasMore).toBe(true);
    expect(result.totalVisible).toBe(2);
  });

  it('applies organization policy filters before paginating user marketplace listings', async () => {
    await seedUserMarketplaceListings(db);
    await db
      .updateTable('marketplace_listings')
      .set({ published_at: new Date('2026-05-17T00:00:00.000Z') })
      .where('slug', '=', 'pinecommerce-swiggy-mock')
      .execute();
    await db
      .updateTable('marketplace_listings')
      .set({ published_at: new Date('2026-05-16T00:00:00.000Z') })
      .where('slug', '=', 'pinecommerce-published-no-endpoint')
      .execute();
    await db
      .updateTable('marketplace_listings')
      .set({ published_at: new Date('2026-05-15T00:00:00.000Z') })
      .where('slug', '=', 'pinecommerce-published-no-tools')
      .execute();

    const result = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 1,
      offset: 0,
      organizationPolicy: {
        status: 'active',
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['high', 'restricted'],
      },
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'published-no-endpoint',
      riskClass: 'low',
    });
    expect(result.items[0]?.mcpServerSlug).not.toBe('swiggy-mock');
    expect(result.items[0]?.mcpServerSlug).not.toBe('published-no-tools');
    expect(result.totalVisible).toBe(1);
    expect(result.hasMore).toBe(false);
  });
});

const unsafeMarketplacePattern =
  /https:\/\/(?:local|prod|dev)\.swiggy\.example\/instamart|auth-config|authConfigRef|endpointUrl|endpoint_url|token|secret|raw review|rawValidation|validationPayload|client_secret/iu;

function createDraftInput(
  providerId: string,
  mcpServerId: string,
  userId: string,
  slug: string,
) {
  return {
    providerId,
    mcpServerId,
    createdByUserId: userId,
    updatedByUserId: userId,
    title: 'Instamart Marketplace Tools',
    slug,
    shortDescription: 'Grocery catalog and cart automation.',
    longDescription: 'Use safe grocery catalog, cart, and order status tools.',
    categorySlugs: ['quick_commerce'],
    tags: ['groceries', 'orders'],
    targetEnvironments: ['local'],
    documentationUrl: null,
    supportUrl: null,
    termsUrl: null,
    privacyUrl: null,
    logoAssetRef: null,
    screenshotAssetRefs: [],
    securityReviewRequired: false,
  } as const;
}

async function seedMarketplaceDependencies(db: Kysely<PineDatabase>) {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const membershipRepository = new KyselyDeveloperMembershipRepository(db);

  await registryRepository.upsertCategory({
    slug: 'quick_commerce',
    displayName: 'Quick Commerce',
    description: null,
    status: 'active',
  });
  const provider = await registryRepository.upsertProvider({
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: null,
    status: 'active',
  });
  const server = await registryRepository.upsertMcpServer({
    providerSlug: provider.slug,
    slug: 'instamart',
    displayName: 'Swiggy Instamart',
    description: 'Groceries and household items.',
    categorySlug: 'quick_commerce',
    authBoundary: 'provider',
    status: 'active',
  });
  await registryRepository.upsertMcpEndpoint({
    providerSlug: provider.slug,
    mcpServerSlug: server.slug,
    environment: 'local',
    endpointUrl: 'https://local.swiggy.example/instamart',
    transport: 'streamable_http',
    authType: 'oauth2',
    authConfigRef: 'provider-auth-config:swiggy',
    status: 'active',
  });

  const developerUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|developer',
    email: 'developer@example.test',
    displayName: 'Developer User',
    roles: ['provider_developer'],
    status: 'active',
  });
  const otherUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|other',
    email: 'other@example.test',
    displayName: 'Other User',
    roles: ['provider_developer'],
    status: 'active',
  });
  const adminUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|admin',
    email: 'admin@example.test',
    displayName: 'Admin User',
    roles: ['pine_admin'],
    status: 'active',
  });

  await membershipRepository.createMembership({
    providerId: provider.id,
    userId: developerUser.id,
    userSubject: developerUser.authSubject,
    userEmail: developerUser.email,
    displayName: developerUser.displayName,
    membershipRole: 'developer',
    status: 'active',
    createdByUserId: adminUser.id,
    updatedByUserId: adminUser.id,
  });

  return { provider, server, developerUser, otherUser, adminUser };
}

async function seedAdditionalMcpServer(
  db: Kysely<PineDatabase>,
  providerSlug: string,
  mcpServerSlug: string,
) {
  const registryRepository = new KyselyRegistryRepository(db);
  const server = await registryRepository.upsertMcpServer({
    providerSlug,
    slug: mcpServerSlug,
    displayName: 'Swiggy Instamart Plus',
    description: 'Additional grocery marketplace tools.',
    categorySlug: 'quick_commerce',
    authBoundary: 'provider',
    status: 'active',
  });
  await registryRepository.upsertMcpEndpoint({
    providerSlug,
    mcpServerSlug: server.slug,
    environment: 'local',
    endpointUrl: `https://local.swiggy.example/${mcpServerSlug}`,
    transport: 'streamable_http',
    authType: 'oauth2',
    authConfigRef: 'provider-auth-config:swiggy',
    status: 'active',
  });
  return server;
}

async function seedUserMarketplaceListings(db: Kysely<PineDatabase>): Promise<void> {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const adminUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|marketplace-admin',
    email: 'marketplace-admin@example.test',
    displayName: 'Marketplace Admin',
    roles: ['pine_admin'],
    status: 'active',
  });

  await registryRepository.upsertCategory({
    slug: 'quick_commerce',
    displayName: 'Quick Commerce',
    description: null,
    status: 'active',
  });
  await registryRepository.upsertCategory({
    slug: 'productivity',
    displayName: 'Productivity',
    description: null,
    status: 'active',
  });

  await seedProviderWithListings(db, registryRepository, adminUser.id, {
    providerSlug: 'pinecommerce',
    providerDisplayName: 'Pinecommerce',
    providerStatus: 'active',
    servers: [
      {
        slug: 'swiggy-mock',
        displayName: 'Swiggy Mock',
        status: 'active',
        listingStatus: 'published',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries', 'orders'],
        targetEnvironments: ['local'],
        endpoints: ['local'],
        tools: [
          { name: 'cart', riskLevel: 'low', visibility: 'visible', status: 'active' },
          {
            name: 'checkout',
            riskLevel: 'high',
            visibility: 'visible',
            status: 'active',
          },
          {
            name: 'internal-debug',
            riskLevel: 'restricted',
            visibility: 'hidden',
            status: 'active',
          },
        ],
      },
      {
        slug: 'draft-server',
        displayName: 'Draft Server',
        status: 'active',
        listingStatus: 'draft',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries'],
        targetEnvironments: ['local'],
        endpoints: ['local'],
        tools: [
          { name: 'draft-tool', riskLevel: 'low', visibility: 'visible', status: 'active' },
        ],
      },
      {
        slug: 'published-no-endpoint',
        displayName: 'Published No Endpoint',
        status: 'active',
        listingStatus: 'published',
        categorySlugs: ['quick_commerce'],
        tags: ['offline'],
        targetEnvironments: ['local'],
        endpoints: [],
        tools: [
          {
            name: 'endpointless-tool',
            riskLevel: 'low',
            visibility: 'visible',
            status: 'active',
          },
        ],
      },
      {
        slug: 'published-no-tools',
        displayName: 'Published No Tools',
        status: 'active',
        listingStatus: 'published',
        categorySlugs: ['productivity'],
        tags: ['automation'],
        targetEnvironments: ['local'],
        endpoints: ['local'],
        tools: [
          {
            name: 'hidden-tool',
            riskLevel: 'low',
            visibility: 'hidden',
            status: 'active',
          },
          {
            name: 'disabled-tool',
            riskLevel: 'low',
            visibility: 'visible',
            status: 'disabled',
          },
        ],
      },
      {
        slug: 'inactive-server',
        displayName: 'Inactive Server',
        status: 'disabled',
        listingStatus: 'published',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries'],
        targetEnvironments: ['local'],
        endpoints: ['local'],
        tools: [
          {
            name: 'inactive-server-tool',
            riskLevel: 'low',
            visibility: 'visible',
            status: 'active',
          },
        ],
      },
      {
        slug: 'prod-only-server',
        displayName: 'Production Only Server',
        status: 'active',
        listingStatus: 'published',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries'],
        targetEnvironments: ['prod'],
        endpoints: ['prod'],
        tools: [
          { name: 'prod-tool', riskLevel: 'low', visibility: 'visible', status: 'active' },
        ],
      },
    ],
  });

  await seedProviderWithListings(db, registryRepository, adminUser.id, {
    providerSlug: 'inactive-provider',
    providerDisplayName: 'Inactive Provider',
    providerStatus: 'disabled',
    servers: [
      {
        slug: 'inactive-provider-server',
        displayName: 'Inactive Provider Server',
        status: 'active',
        listingStatus: 'published',
        categorySlugs: ['quick_commerce'],
        tags: ['groceries'],
        targetEnvironments: ['local'],
        endpoints: ['local'],
        tools: [
          {
            name: 'inactive-provider-tool',
            riskLevel: 'low',
            visibility: 'visible',
            status: 'active',
          },
        ],
      },
    ],
  });
}

async function seedProviderWithListings(
  db: Kysely<PineDatabase>,
  registryRepository: KyselyRegistryRepository,
  userId: string,
  input: {
    readonly providerSlug: string;
    readonly providerDisplayName: string;
    readonly providerStatus: 'active' | 'disabled';
    readonly servers: readonly {
      readonly slug: string;
      readonly displayName: string;
      readonly status: 'active' | 'disabled';
      readonly listingStatus: 'draft' | 'published';
      readonly categorySlugs: readonly string[];
      readonly tags: readonly string[];
      readonly targetEnvironments: readonly ('local' | 'dev' | 'prod')[];
      readonly endpoints: readonly ('local' | 'dev' | 'prod')[];
      readonly tools: readonly {
        readonly name: string;
        readonly riskLevel: 'low' | 'medium' | 'high' | 'restricted';
        readonly visibility: 'visible' | 'hidden';
        readonly status: 'active' | 'disabled';
      }[];
    }[];
  },
): Promise<void> {
  const provider = await registryRepository.upsertProvider({
    slug: input.providerSlug,
    displayName: input.providerDisplayName,
    description: null,
    status: input.providerStatus,
  });

  for (const serverInput of input.servers) {
    const server = await registryRepository.upsertMcpServer({
      providerSlug: provider.slug,
      slug: serverInput.slug,
      displayName: serverInput.displayName,
      description: `${serverInput.displayName} safe marketplace fixture.`,
      categorySlug: serverInput.categorySlugs[0],
      authBoundary: 'provider',
      status: serverInput.status,
    });

    for (const environment of serverInput.endpoints) {
      await registryRepository.upsertMcpEndpoint({
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        environment,
        endpointUrl: `https://${environment}.${provider.slug}.example/${server.slug}`,
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: `provider-auth-config:${provider.slug}`,
        status: 'active',
      });
    }

    for (const tool of serverInput.tools) {
      await registryRepository.upsertMcpTool({
        providerSlug: provider.slug,
        mcpServerSlug: server.slug,
        name: tool.name,
        wireName: `${toWireSegment(provider.slug)}_${toWireSegment(server.slug)}__${toWireSegment(tool.name)}`,
        displayName: tool.name,
        description: null,
        inputSchema: {},
        outputSchema: {},
        requiredScopes: [],
        riskLevel: tool.riskLevel,
        defaultPermission: 'ask_user',
        defaultVisibility: tool.visibility,
        status: tool.status,
      });
    }

    await db
      .insertInto('marketplace_listings')
      .values({
        provider_id: provider.id,
        mcp_server_id: server.id,
        status: serverInput.listingStatus,
        title: serverInput.displayName,
        slug: `${provider.slug}-${server.slug}`,
        short_description: `${serverInput.displayName} safe Swiggy marketplace summary.`,
        long_description: `${serverInput.displayName} safe marketplace detail copy.`,
        category_slugs: jsonbArray(serverInput.categorySlugs),
        tags: jsonbArray(serverInput.tags),
        target_environments: jsonbArray(serverInput.targetEnvironments),
        documentation_url: 'https://docs.example.test',
        support_url: 'https://support.example.test',
        terms_url: 'https://terms.example.test',
        privacy_url: 'https://privacy.example.test',
        logo_asset_ref: `marketplace-assets/${provider.slug}/${server.slug}/logo.svg`,
        screenshot_asset_refs: jsonbArray([
          `marketplace-assets/${provider.slug}/${server.slug}/screenshot.png`,
        ]),
        security_review_required: false,
        created_by_user_id: userId,
        updated_by_user_id: userId,
        published_by_user_id:
          serverInput.listingStatus === 'published' ? userId : null,
        published_at:
          serverInput.listingStatus === 'published' ? new Date('2026-05-16') : null,
      })
      .executeTakeFirstOrThrow();
  }
}

function jsonbArray<T extends string>(values: readonly T[]) {
  return dbJsonbArray(values);
}

function dbJsonbArray<T extends string>(values: readonly T[]) {
  return sql<readonly T[]>`${JSON.stringify(values)}::jsonb`;
}

function toWireSegment(value: string): string {
  return value.replaceAll('-', '_');
}

async function clearMarketplaceTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('runtime_rate_limit_policies').execute();
  await db.deleteFrom('runtime_kill_switches').execute();
  await db.deleteFrom('marketplace_listings').execute();
  await db.deleteFrom('provider_developer_memberships').execute();
  await db.deleteFrom('mcp_endpoints').execute();
  await db.deleteFrom('mcp_tools').execute();
  await db.deleteFrom('mcp_servers').execute();
  await db.deleteFrom('provider_categories').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}
