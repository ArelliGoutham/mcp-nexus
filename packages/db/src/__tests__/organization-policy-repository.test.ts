import { sql, type Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type PineDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';
import { KyselyOrganizationPolicyRepository } from '../organizations/kysely-organization-policy-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

const unsafePolicyPattern =
  /email|token|secret|password|cookie|authorization|authConfigRef|endpointUrl|https?:\/\//iu;

describe.skipIf(!runDatabaseTests)(
  'KyselyOrganizationPolicyRepository',
  () => {
    let db: Kysely<PineDatabase>;
    let repository: KyselyOrganizationPolicyRepository;

    beforeEach(async () => {
      db = createDatabase(databaseUrl);
      const result = await createMigrator(db).migrateToLatest();
      expect(result.error).toBeUndefined();
      await clearOrganizationPolicyTables(db);
      repository = new KyselyOrganizationPolicyRepository(db);
    });

    afterEach(async () => {
      await clearOrganizationPolicyTables(db);
      await db.destroy();
    });

    it('persists a local default organization and active admin membership without copying user email', async () => {
      const admin = await seedUser(db, {
        subject: 'local-org-admin',
        email: 'org-admin@pineconnect.local',
        displayName: 'Local Org Admin',
      });

      const result = await repository.ensureLocalDefaultOrganization({
        slug: 'local-default-org',
        displayName: 'Local Default Organization',
        adminUserId: admin.id,
      });
      const second = await repository.ensureLocalDefaultOrganization({
        slug: 'local-default-org',
        displayName: 'Local Default Organization',
        adminUserId: admin.id,
      });

      const organizations = await db
        .selectFrom('pine_organizations')
        .selectAll()
        .execute();
      const memberships = await db
        .selectFrom('pine_organization_memberships')
        .selectAll()
        .execute();

      expect(second.organization.id).toBe(result.organization.id);
      expect(organizations).toHaveLength(1);
      expect(memberships).toHaveLength(1);
      expect(result.organization).toMatchObject({
        slug: 'local-default-org',
        displayName: 'Local Default Organization',
        status: 'active',
      });
      expect(result.adminMembership).toMatchObject({
        organizationId: result.organization.id,
        userId: admin.id,
        role: 'admin',
        status: 'active',
      });
      expect(JSON.stringify(result)).not.toContain(admin.email);
    });

    it('requires an active admin membership for mutation authorization helper reads', async () => {
      const admin = await seedUser(db, {
        subject: 'active-admin',
        email: 'active-admin@pineconnect.local',
        displayName: 'Active Admin',
      });
      const member = await seedUser(db, {
        subject: 'active-member',
        email: 'active-member@pineconnect.local',
        displayName: 'Active Member',
      });
      const inactiveAdmin = await seedUser(db, {
        subject: 'inactive-admin',
        email: 'inactive-admin@pineconnect.local',
        displayName: 'Inactive Admin',
      });
      const { organization } = await repository.ensureLocalDefaultOrganization({
        slug: 'policy-authz-org',
        displayName: 'Policy Authz Org',
        adminUserId: admin.id,
      });
      await insertMembership(db, {
        organizationId: organization.id,
        userId: member.id,
        role: 'member',
        status: 'active',
      });
      await insertMembership(db, {
        organizationId: organization.id,
        userId: inactiveAdmin.id,
        role: 'admin',
        status: 'inactive',
      });

      await expect(
        repository.findActiveMembershipForUser({
          organizationId: organization.id,
          userId: admin.id,
          requiredRole: 'admin',
        }),
      ).resolves.toMatchObject({
        organizationId: organization.id,
        userId: admin.id,
        role: 'admin',
        status: 'active',
      });
      await expect(
        repository.findActiveMembershipForUser({
          organizationId: organization.id,
          userId: member.id,
          requiredRole: 'admin',
        }),
      ).resolves.toBeNull();
      await expect(
        repository.findActiveMembershipForUser({
          organizationId: organization.id,
          userId: inactiveAdmin.id,
          requiredRole: 'admin',
        }),
      ).resolves.toBeNull();
    });

    it('rejects active memberships when the organization is disabled', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      await disableOrganization(db, organization.id);

      await expect(
        repository.findActiveMembershipForUser({
          organizationId: organization.id,
          userId: admin.id,
          requiredRole: 'admin',
        }),
      ).resolves.toBeNull();
    });

    it('keeps one active policy per organization and environment', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      const first = await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Balanced local policy.',
      });
      const second = await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'block',
        allowedRiskClasses: ['low'],
        safeSummary: 'Low risk local policy.',
      });

      const activeRows = await db
        .selectFrom('organization_marketplace_policies')
        .select(['id', 'status', 'default_listing_availability'])
        .where('organization_id', '=', organization.id)
        .where('environment', '=', 'local')
        .where('status', '=', 'active')
        .execute();

      expect(second.id).toBe(first.id);
      expect(activeRows).toEqual([
        {
          id: first.id,
          status: 'active',
          default_listing_availability: 'block',
        },
      ]);
    });

    it('serializes concurrent active policy writes for one organization and environment', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      const writes = await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          repository.upsertPolicy({
            organizationId: organization.id,
            environment: 'local',
            actorUserId: admin.id,
            defaultListingAvailability: index % 2 === 0 ? 'allow' : 'block',
            allowedProviderSlugs: [`provider-${index}`],
            safeSummary: `Concurrent policy write ${index}.`,
          }),
        ),
      );

      const activeRows = await db
        .selectFrom('organization_marketplace_policies')
        .select(['id', 'status'])
        .where('organization_id', '=', organization.id)
        .where('environment', '=', 'local')
        .where('status', '=', 'active')
        .execute();

      expect(new Set(writes.map((write) => write.id))).toHaveLength(1);
      expect(activeRows).toHaveLength(1);
    });

    it('applies code-owned templates by creating or updating an active policy', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      const first = await repository.applyTemplate({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        templateKey: 'balanced_marketplace',
      });
      const second = await repository.applyTemplate({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        templateKey: 'low_risk_only',
      });
      const policy = await repository.getPolicyForOrganization({
        organizationId: organization.id,
        environment: 'local',
      });

      expect(second.id).toBe(first.id);
      expect(policy).toMatchObject({
        id: first.id,
        templateKey: 'low_risk_only',
        defaultListingAvailability: 'block',
        allowedRiskClasses: ['low'],
        status: 'active',
      });
    });

    it('normalizes explicit bounded arrays and MCP server refs before persistence', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      const policy = await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'block',
        allowedCategorySlugs: [' quick-commerce ', 'quick-commerce', 'Retail'],
        blockedProviderSlugs: [' Swiggy ', 'swiggy'],
        allowedMcpServerRefs: [' Swiggy/Instamart ', 'swiggy/instamart'],
        blockedMcpServerRefs: ['legacy-provider/Unsafe-Server'],
        allowedRiskClasses: ['low', 'medium', 'low'],
        blockedRiskClasses: ['restricted', 'high', 'high'],
        safeSummary: 'Normalized policy rules for local marketplace testing.',
      });

      expect(policy).toMatchObject({
        allowedCategorySlugs: ['quick-commerce', 'retail'],
        blockedProviderSlugs: ['swiggy'],
        allowedMcpServerRefs: ['swiggy/instamart'],
        blockedMcpServerRefs: ['legacy-provider/unsafe-server'],
        allowedRiskClasses: ['low', 'medium'],
        blockedRiskClasses: ['high', 'restricted'],
      });
      await expect(
        repository.upsertPolicy({
          organizationId: organization.id,
          environment: 'local',
          actorUserId: admin.id,
          defaultListingAvailability: 'allow',
          allowedProviderSlugs: Array.from({ length: 101 }, (_, index) => `p${index}`),
          safeSummary: 'Oversized provider allow list should fail.',
        }),
      ).rejects.toMatchObject({ code: 'organization_policy_invalid_rules' });
    });

    it('rejects safe summaries that contain raw credentials, payloads, endpoints, or user identifiers', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      const unsafeSummaries = [
        'Includes user alice@example.com for support follow-up.',
        'OAuth authorization code is abc123.',
        'Use authConfigRef org-auth-ref for this policy.',
        'Raw provider response was copied into this summary.',
        'Raw provider payload copied into summary',
        'Raw payload: {"secret":"value"}.',
        'Tool args include customer location.',
        'Cookie session value is present.',
        'Bearer token was captured.',
        'Client secret is configured.',
        'Endpoint URL is https://provider.example.test/callback.',
        'Provider URL is provider.example.test/mcp',
      ];

      for (const safeSummary of unsafeSummaries) {
        await expect(
          repository.upsertPolicy({
            organizationId: organization.id,
            environment: 'local',
            actorUserId: admin.id,
            defaultListingAvailability: 'allow',
            safeSummary,
          }),
        ).rejects.toMatchObject({ code: 'organization_policy_invalid_summary' });
      }
    });

    it('enforces safe summary checks in the database constraint', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      const unsafeSummaries = [
        'Provider URL is provider.example.test/mcp',
        'Raw provider payload copied into summary',
      ];

      for (const safeSummary of unsafeSummaries) {
        await expect(
          insertPolicyRow(db, {
            organizationId: organization.id,
            actorUserId: admin.id,
            safeSummary,
          }),
        ).rejects.toThrow();
      }
    });

    it('accepts plain-language safe summaries without provider payload or URL details', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      await expect(
        repository.upsertPolicy({
          organizationId: organization.id,
          environment: 'local',
          actorUserId: admin.id,
          defaultListingAvailability: 'allow',
          safeSummary: 'Marketplace policy permits approved low risk listings for local testing.',
        }),
      ).resolves.toMatchObject({
        safeSummary: 'Marketplace policy permits approved low risk listings for local testing.',
      });
    });

    it('accepts safe summaries with URL and URI substrings inside plain-language words', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);

      await expect(
        repository.upsertPolicy({
          organizationId: organization.id,
          environment: 'local',
          actorUserId: admin.id,
          defaultListingAvailability: 'allow',
          safeSummary: 'Policy applies during local testing',
        }),
      ).resolves.toMatchObject({
        safeSummary: 'Policy applies during local testing',
      });
      await expect(
        insertPolicyRow(db, {
          organizationId: organization.id,
          actorUserId: admin.id,
          environment: 'dev',
          safeSummary: 'Security review passed',
        }),
      ).resolves.toBeUndefined();
    });

    it('finds active user policy through active membership and returns safe DTOs only', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'allow',
        blockedProviderSlugs: ['legacy-provider'],
        blockedMcpServerRefs: ['legacy-provider/unsafe-server'],
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Safe marketplace policy summary.',
      });

      const templates = repository.listPolicyTemplates();
      const found = await repository.findPolicyForUser({
        userId: admin.id,
        environment: 'local',
      });
      const serialized = JSON.stringify({ templates, found });

      expect(templates.map((template) => template.key)).toEqual([
        'balanced_marketplace',
        'low_risk_only',
        'approved_quick_commerce',
        'provider_allowlist',
        'category_allowlist',
      ]);
      expect(found).toMatchObject({
        organization: {
          id: organization.id,
          slug: organization.slug,
          displayName: organization.displayName,
        },
        membership: {
          organizationId: organization.id,
          userId: admin.id,
          role: 'admin',
          status: 'active',
        },
        policy: {
          organizationId: organization.id,
          blockedProviderSlugs: ['legacy-provider'],
          blockedMcpServerRefs: ['legacy-provider/unsafe-server'],
        },
      });
      expect(serialized).not.toContain(admin.email);
      expect(serialized).not.toMatch(unsafePolicyPattern);
    });

    it('scopes user policy lookup to a requested active organization', async () => {
      const { organization: firstOrganization, admin } =
        await seedOrganizationWithAdmin(db, repository);
      const { organization: secondOrganization } = await repository.ensureLocalDefaultOrganization({
        slug: `second-org-${crypto.randomUUID()}`,
        displayName: 'Second Organization',
        adminUserId: admin.id,
      });
      await repository.upsertPolicy({
        organizationId: firstOrganization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'allow',
        safeSummary: 'First organization policy.',
      });
      await repository.upsertPolicy({
        organizationId: secondOrganization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'block',
        safeSummary: 'Second organization policy.',
      });

      await expect(
        repository.findPolicyForUser({
          userId: admin.id,
          organizationId: secondOrganization.id,
          environment: 'local',
        }),
      ).resolves.toMatchObject({
        organization: {
          id: secondOrganization.id,
        },
        membership: {
          organizationId: secondOrganization.id,
          userId: admin.id,
          status: 'active',
        },
        policy: {
          organizationId: secondOrganization.id,
          defaultListingAvailability: 'block',
        },
      });
    });

    it('finds active organization policy by organization without requiring user membership', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      const readonlyAdmin = await seedUser(db, {
        subject: 'readonly-admin-without-membership',
        email: 'readonly-admin@pineconnect.local',
        displayName: 'Readonly Admin',
      });
      await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Safe marketplace policy summary.',
      });

      const found = await repository.findPolicyForOrganization({
        organizationId: organization.id,
        environment: 'local',
      });
      const membershipScoped = await repository.findPolicyForUser({
        userId: readonlyAdmin.id,
        organizationId: organization.id,
        environment: 'local',
      });
      const serialized = JSON.stringify(found);

      expect(membershipScoped).toBeNull();
      expect(found).toMatchObject({
        organization: {
          id: organization.id,
          slug: organization.slug,
          displayName: organization.displayName,
        },
        policy: {
          organizationId: organization.id,
          blockedRiskClasses: ['restricted'],
        },
      });
      expect(serialized).not.toContain(readonlyAdmin.email);
      expect(serialized).not.toMatch(unsafePolicyPattern);
    });

    it('fails closed for unscoped multi-organization user policy lookup', async () => {
      const { admin } = await seedOrganizationWithAdmin(db, repository);
      await repository.ensureLocalDefaultOrganization({
        slug: `multi-org-${crypto.randomUUID()}`,
        displayName: 'Multi Organization',
        adminUserId: admin.id,
      });

      await expect(
        repository.findPolicyForUser({
          userId: admin.id,
          environment: 'local',
        }),
      ).resolves.toBeNull();
    });

    it('does not find user policy through a disabled organization', async () => {
      const { organization, admin } = await seedOrganizationWithAdmin(db, repository);
      await repository.upsertPolicy({
        organizationId: organization.id,
        environment: 'local',
        actorUserId: admin.id,
        defaultListingAvailability: 'allow',
        safeSummary: 'Disabled organization policy.',
      });
      await disableOrganization(db, organization.id);

      await expect(
        repository.findPolicyForUser({
          userId: admin.id,
          organizationId: organization.id,
          environment: 'local',
        }),
      ).resolves.toBeNull();
    });
  },
);

async function clearOrganizationPolicyTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('organization_marketplace_policies').execute();
  await db.deleteFrom('pine_organization_memberships').execute();
  await db.deleteFrom('pine_organizations').execute();
  await db.deleteFrom('pine_users').execute();
}

async function seedOrganizationWithAdmin(
  db: Kysely<PineDatabase>,
  repository: KyselyOrganizationPolicyRepository,
) {
  const admin = await seedUser(db, {
    subject: `org-admin-${crypto.randomUUID()}`,
    email: `org-admin-${crypto.randomUUID()}@pineconnect.local`,
    displayName: 'Organization Admin',
  });
  const { organization, adminMembership } =
    await repository.ensureLocalDefaultOrganization({
      slug: `org-${crypto.randomUUID()}`,
      displayName: 'Organization Policy Test',
      adminUserId: admin.id,
    });

  return { admin, organization, adminMembership };
}

async function seedUser(
  db: Kysely<PineDatabase>,
  input: {
    readonly subject: string;
    readonly email: string;
    readonly displayName: string;
  },
) {
  return db
    .insertInto('pine_users')
    .values({
      auth_provider: 'dev',
      auth_subject: input.subject,
      email: input.email,
      display_name: input.displayName,
      roles: sql`${JSON.stringify(['end_user', 'organization_admin'])}::jsonb`,
      status: 'active',
    })
    .returning(['id', 'email'])
    .executeTakeFirstOrThrow();
}

async function insertMembership(
  db: Kysely<PineDatabase>,
  input: {
    readonly organizationId: string;
    readonly userId: string;
    readonly role: 'admin' | 'member';
    readonly status: 'active' | 'inactive';
  },
): Promise<void> {
  await db
    .insertInto('pine_organization_memberships')
    .values({
      organization_id: input.organizationId,
      user_id: input.userId,
      role: input.role,
      status: input.status,
    })
    .execute();
}

async function disableOrganization(
  db: Kysely<PineDatabase>,
  organizationId: string,
): Promise<void> {
  await db
    .updateTable('pine_organizations')
    .set({
      status: 'disabled',
      updated_at: new Date(),
    })
    .where('id', '=', organizationId)
    .execute();
}

async function insertPolicyRow(
  db: Kysely<PineDatabase>,
  input: {
    readonly organizationId: string;
    readonly actorUserId: string;
    readonly environment?: 'local' | 'dev' | 'uat' | 'prod';
    readonly safeSummary: string;
  },
): Promise<void> {
  await db
    .insertInto('organization_marketplace_policies')
    .values({
      organization_id: input.organizationId,
      environment: input.environment ?? 'local',
      status: 'active',
      default_listing_availability: 'allow',
      safe_summary: input.safeSummary,
      created_by_user_id: input.actorUserId,
      updated_by_user_id: input.actorUserId,
    })
    .execute();
}
