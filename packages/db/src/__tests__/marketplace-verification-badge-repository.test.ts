import { sql, type Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import {
  KyselyMarketplaceListingRepository,
  MARKETPLACE_ACTIVE_BADGE_LISTING_ID_LIMIT,
  MarketplaceVerificationBadgeGrantEligibilityError,
} from '../developer/kysely-marketplace-listing-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://nexus:pinedev@localhost:5432/mcp_nexus';

describe.skipIf(!runDatabaseTests)('KyselyMarketplaceListingRepository badge persistence', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyMarketplaceListingRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearBadgeTables(db);
    repository = new KyselyMarketplaceListingRepository(db);
  });

  afterEach(async () => {
    await clearBadgeTables(db);
    await db.destroy();
  });

  it('enforces one active badge per listing key and environment while retaining revoked history', async () => {
    const { listing, adminUser, securityAdminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    const firstGrant = await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'identity_verified',
      environment: 'local',
      evidenceSummary: 'Provider identity verified against MCP Nexus registry records.',
      grantedByUserId: adminUser.id,
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verification was reviewed again.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toThrow(/active marketplace verification badge already exists/iu);

    const revoked = await repository.revokeBadge({
      listingId: listing.id,
      badgeId: firstGrant.id,
      revokedByUserId: securityAdminUser.id,
    });
    expect(revoked).toMatchObject({
      id: firstGrant.id,
      status: 'revoked',
      revokedByUserId: securityAdminUser.id,
    });

    const secondGrant = await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'identity_verified',
      environment: 'local',
      evidenceSummary: 'Provider identity reverified for local marketplace testing.',
      grantedByUserId: securityAdminUser.id,
    });

    const adminBadges = await repository.listBadgesForAdmin(listing.id);
    expect(adminBadges).toHaveLength(2);
    expect(adminBadges.map((badge) => badge.status).sort()).toEqual([
      'active',
      'revoked',
    ]);
    const revokedAdminBadge = adminBadges.find((badge) => badge.id === firstGrant.id);
    expect(revokedAdminBadge).toMatchObject({
      revokedByUserId: securityAdminUser.id,
    });
    expect(revokedAdminBadge?.revokedAt).toBeInstanceOf(Date);
    expect(adminBadges.find((badge) => badge.id === secondGrant.id)).toMatchObject({
      status: 'active',
      revokedByUserId: null,
      revokedAt: null,
    });
  });

  it('returns admin badge reads with active and revoked rows including actor IDs', async () => {
    const { listing, adminUser, securityAdminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });
    const active = await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'oauth_verified',
      environment: 'local',
      evidenceSummary: 'OAuth client setup verified for local testing.',
      grantedByUserId: adminUser.id,
    });
    const revoked = await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'security_reviewed',
      environment: 'local',
      evidenceSummary: 'Security review completed for the local marketplace scope.',
      grantedByUserId: securityAdminUser.id,
    });
    await repository.revokeBadge({
      listingId: listing.id,
      badgeId: revoked.id,
      revokedByUserId: securityAdminUser.id,
    });

    const badges = await repository.listBadgesForAdmin(listing.id);

    expect(badges.map((badge) => badge.id)).toEqual([revoked.id, active.id]);
    expect(badges[0]).toMatchObject({
      badgeKey: 'security_reviewed',
      label: 'Security reviewed',
      status: 'revoked',
      grantedByUserId: securityAdminUser.id,
      revokedByUserId: securityAdminUser.id,
      evidenceSummary: 'Security review completed for the local marketplace scope.',
    });
    expect(badges[1]).toMatchObject({
      badgeKey: 'oauth_verified',
      label: 'OAuth verified',
      status: 'active',
      grantedByUserId: adminUser.id,
      revokedByUserId: null,
      evidenceSummary: 'OAuth client setup verified for local testing.',
    });
    expect(JSON.stringify(badges)).not.toMatch(unsafeBadgePattern);
  });

  it('returns developer badge status without actor IDs and with safe guidance', async () => {
    const { listing, developerUser, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'approved',
      targetEnvironments: ['local'],
    });
    await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'identity_verified',
      environment: 'local',
      evidenceSummary: 'Provider identity verified for local marketplace testing.',
      grantedByUserId: adminUser.id,
    });

    const badges = await repository.listBadgesForDeveloper({
      listingId: listing.id,
      userId: developerUser.id,
    });
    const serialized = JSON.stringify(badges);

    expect(badges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          badgeKey: 'identity_verified',
          label: 'Identity verified',
          environment: 'local',
          status: 'active',
          evidenceSummary: 'Provider identity verified for local marketplace testing.',
          guidance: 'MCP Nexus has granted this badge for the scoped environment.',
        }),
        expect.objectContaining({
          badgeKey: 'oauth_verified',
          label: 'OAuth verified',
          environment: 'local',
          status: 'missing',
          evidenceSummary: null,
        }),
        expect.objectContaining({
          badgeKey: 'security_reviewed',
          label: 'Security reviewed',
          environment: 'local',
          status: 'blocked',
          evidenceSummary: null,
          blockedReason: 'listing_status_not_eligible',
        }),
      ]),
    );
    expect(serialized).not.toContain(adminUser.id);
    expect(serialized).not.toMatch(/grantedByUserId|revokedByUserId/iu);
    expect(serialized).not.toMatch(unsafeBadgePattern);
  });

  it('does not reveal badges for listings the developer does not own', async () => {
    const { listing, otherUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.listBadgesForDeveloper({
        listingId: listing.id,
        userId: otherUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_listing_not_found',
    });
  });

  it('adds active public-safe badge projections to user marketplace list and detail reads only', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local', 'prod'],
    });
    const revoked = await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'oauth_verified',
      environment: 'local',
      evidenceSummary: 'OAuth setup was previously verified for local testing.',
      grantedByUserId: adminUser.id,
    });
    await repository.revokeBadge({
      listingId: listing.id,
      badgeId: revoked.id,
      revokedByUserId: adminUser.id,
    });
    await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'identity_verified',
      environment: 'local',
      evidenceSummary: 'Provider identity verified for local marketplace testing.',
      grantedByUserId: adminUser.id,
    });
    await repository.grantBadge({
      listingId: listing.id,
      badgeKey: 'production_ready',
      environment: 'prod',
      evidenceSummary: 'Production readiness approved for the production marketplace.',
      grantedByUserId: adminUser.id,
    });

    const page = await repository.listForUserMarketplace({
      environment: 'local',
      providerSlug: 'swiggy',
      limit: 10,
      offset: 0,
    });
    const detail = await repository.findForUserMarketplace({
      environment: 'local',
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    const activeBadges = await repository.listActiveBadgesForListings([listing.id]);

    expect(page.items[0]?.badges).toHaveLength(1);
    expect(page.items[0]?.badges[0]?.grantedAt).toBeInstanceOf(Date);
    expect(page.items[0]?.badges[0]).toMatchObject(
      {
        listingId: listing.id,
        key: 'identity_verified',
        label: 'Identity verified',
        environment: 'local',
        summary: 'Provider identity verified for local marketplace testing.',
      },
    );
    expect(detail?.badges).toEqual(page.items[0]?.badges);
    expect(activeBadges).toEqual([
      expect.objectContaining({
        listingId: listing.id,
        key: 'identity_verified',
        environment: 'local',
      }),
      expect.objectContaining({
        listingId: listing.id,
        key: 'production_ready',
        environment: 'prod',
      }),
    ]);
    expect(JSON.stringify({ page, detail, activeBadges })).not.toMatch(
      /oauth_verified|revoked|grantedByUserId|revokedByUserId/iu,
    );
  });

  it('rejects production_ready grants outside the production environment', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'production_ready',
        environment: 'local',
        evidenceSummary: 'Production readiness was reviewed for this marketplace listing.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['environment_not_eligible'],
    });
  });

  it('rejects production_ready prod grants when the listing does not target prod', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'production_ready',
        environment: 'prod',
        evidenceSummary: 'Production readiness was reviewed for this marketplace listing.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['listing_environment_not_targeted'],
    });
  });

  it('rejects published-only badge grants for approved listings', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'approved',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'security_reviewed',
        environment: 'local',
        evidenceSummary: 'Security review completed for the local marketplace scope.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['listing_status_not_eligible'],
    });
  });

  it('rejects badge grants for non-targeted listing environments', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'prod',
        evidenceSummary: 'Provider identity verified for production marketplace readiness.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['listing_environment_not_targeted'],
    });
  });

  it('rejects badge grants when provider or MCP server dependencies are inactive', async () => {
    const { provider, server, listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await db
      .updateTable('providers')
      .set({ status: 'disabled' })
      .where('id', '=', provider.id)
      .execute();
    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified for local marketplace testing.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['provider_inactive'],
    });

    await db
      .updateTable('providers')
      .set({ status: 'active' })
      .where('id', '=', provider.id)
      .execute();
    await db
      .updateTable('mcp_servers')
      .set({ status: 'disabled' })
      .where('id', '=', server.id)
      .execute();
    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Provider identity verified for local marketplace testing.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toMatchObject({
      code: 'marketplace_verification_badge_not_grantable',
      reasons: ['mcp_server_inactive'],
    });
  });

  it('rejects active badge list requests above the bounded unique listing limit', async () => {
    const listingIds = Array.from(
      { length: MARKETPLACE_ACTIVE_BADGE_LISTING_ID_LIMIT + 1 },
      (_, index) => `listing-${index}`,
    );

    await expect(repository.listActiveBadgesForListings(listingIds)).rejects.toThrow(
      RangeError,
    );
  });

  it('rejects unsafe evidence summaries before persistence', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'published',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: 'Verified with endpoint https://local.swiggy.example/instamart',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toThrow(/evidence summary is unsafe/iu);
    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'identity_verified',
        environment: 'local',
        evidenceSummary: '{"token":"raw-provider-token"}',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toThrow(/evidence summary is unsafe/iu);
    for (const evidenceSummary of [
      'Verified with raw provider token from the provider console.',
      'Reviewed password reset evidence from the provider.',
      'Confirmed with session ID abc123 from the callback.',
      'Copied raw payload text from the provider response.',
      'Reviewed client_secret from provider console.',
      'Reviewed shared secret from provider console.',
      'Reviewed client-secret from provider console.',
    ]) {
      await expect(
        repository.grantBadge({
          listingId: listing.id,
          badgeKey: 'identity_verified',
          environment: 'local',
          evidenceSummary,
          grantedByUserId: adminUser.id,
        }),
      ).rejects.toThrow(/evidence summary is unsafe/iu);
    }

    const rows = await db
      .selectFrom('marketplace_verification_badges')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirstOrThrow();

    expect(Number(rows.count)).toBe(0);
  });

  it('returns a typed safe badge grant eligibility error without unsafe evidence', async () => {
    const { listing, adminUser } = await seedBadgeListing(db, {
      listingStatus: 'approved',
      targetEnvironments: ['local'],
    });

    await expect(
      repository.grantBadge({
        listingId: listing.id,
        badgeKey: 'production_ready',
        environment: 'prod',
        evidenceSummary: 'Production readiness reviewed with raw provider token.',
        grantedByUserId: adminUser.id,
      }),
    ).rejects.toSatisfy((error) => {
      expect(error).toBeInstanceOf(MarketplaceVerificationBadgeGrantEligibilityError);
      expect(error).toMatchObject({
        code: 'marketplace_verification_badge_not_grantable',
        reasons: [
          'listing_status_not_eligible',
          'listing_environment_not_targeted',
        ],
      });
      expect(JSON.stringify(error)).not.toMatch(unsafeBadgePattern);
      return true;
    });
  });
});

const unsafeBadgePattern =
  /https:\/\/(?:local|prod|dev)\.swiggy\.example\/instamart|provider-auth-config|endpointUrl|endpoint_url|token|secret|raw provider|rawPayload|payload|client_secret/iu;

async function seedBadgeListing(
  db: Kysely<PineDatabase>,
  input: {
    readonly listingStatus: 'approved' | 'published';
    readonly targetEnvironments: readonly ('local' | 'prod')[];
  },
) {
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
  for (const environment of input.targetEnvironments) {
    await registryRepository.upsertMcpEndpoint({
      providerSlug: provider.slug,
      mcpServerSlug: server.slug,
      environment,
      endpointUrl: `https://${environment}.swiggy.example/instamart`,
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:swiggy',
      status: 'active',
    });
  }
  await registryRepository.upsertMcpTool({
    providerSlug: provider.slug,
    mcpServerSlug: server.slug,
    name: 'cart',
    wireName: 'swiggy_instamart__cart',
    displayName: 'Cart',
    description: null,
    inputSchema: {},
    outputSchema: {},
    requiredScopes: [],
    riskLevel: 'low',
    defaultPermission: 'ask_user',
    defaultVisibility: 'visible',
    status: 'active',
  });

  const developerUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|badge-developer',
    email: 'badge-developer@example.test',
    displayName: 'Badge Developer',
    roles: ['provider_developer'],
    status: 'active',
  });
  const otherUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|other-badge-developer',
    email: 'other-badge-developer@example.test',
    displayName: 'Other Badge Developer',
    roles: ['provider_developer'],
    status: 'active',
  });
  const adminUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|badge-admin',
    email: 'badge-admin@example.test',
    displayName: 'Badge Admin',
    roles: ['pine_admin'],
    status: 'active',
  });
  const securityAdminUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|badge-security-admin',
    email: 'badge-security-admin@example.test',
    displayName: 'Badge Security Admin',
    roles: ['pine_security_admin'],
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

  const listing = await db
    .insertInto('marketplace_listings')
    .values({
      provider_id: provider.id,
      mcp_server_id: server.id,
      status: input.listingStatus,
      title: 'Instamart Marketplace Tools',
      slug: 'instamart-tools',
      short_description: 'Grocery catalog and cart automation.',
      long_description: 'Use safe grocery catalog, cart, and order status tools.',
      category_slugs: jsonbArray(['quick_commerce']),
      tags: jsonbArray(['groceries', 'orders']),
      target_environments: jsonbArray(input.targetEnvironments),
      documentation_url: null,
      support_url: null,
      terms_url: null,
      privacy_url: null,
      logo_asset_ref: null,
      screenshot_asset_refs: jsonbArray([]),
      security_review_required: false,
      created_by_user_id: developerUser.id,
      updated_by_user_id: developerUser.id,
      reviewed_by_user_id: adminUser.id,
      published_by_user_id:
        input.listingStatus === 'published' ? adminUser.id : null,
      reviewed_at: new Date('2026-05-16T00:00:00.000Z'),
      published_at:
        input.listingStatus === 'published'
          ? new Date('2026-05-16T00:00:00.000Z')
          : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return { provider, server, listing, developerUser, otherUser, adminUser, securityAdminUser };
}

function jsonbArray<T extends string>(values: readonly T[]) {
  return sql<readonly T[]>`${JSON.stringify(values)}::jsonb`;
}

async function clearBadgeTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('runtime_rate_limit_policies').execute();
  await db.deleteFrom('runtime_kill_switches').execute();
  await db.deleteFrom('marketplace_verification_badges').execute();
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
