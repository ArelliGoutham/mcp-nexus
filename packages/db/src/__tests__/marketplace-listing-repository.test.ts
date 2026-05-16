import type { Kysely } from 'kysely';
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

async function clearMarketplaceTables(db: Kysely<PineDatabase>): Promise<void> {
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
