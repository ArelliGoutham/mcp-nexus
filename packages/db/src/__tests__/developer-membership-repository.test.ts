import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';
import type { PineDatabase } from '../database.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyDeveloperMembershipRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyDeveloperMembershipRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearDeveloperMembershipTables(db);
    repository = new KyselyDeveloperMembershipRepository(db);
  });

  afterEach(async () => {
    await clearDeveloperMembershipTables(db);
    await db.destroy();
  });

  it('creates and lists an active provider developer membership', async () => {
    const { provider, developerUser, adminUser } = await seedMembershipDependencies(db);

    const membership = await repository.createMembership({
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

    expect(membership).toMatchObject({
      providerId: provider.id,
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      userId: developerUser.id,
      userSubject: 'keycloak|developer',
      userEmail: 'developer@example.test',
      displayName: 'Developer User',
      membershipRole: 'developer',
      status: 'active',
      createdByUserId: adminUser.id,
      updatedByUserId: adminUser.id,
    });

    await expect(repository.listActiveMembershipsForUser(developerUser.id)).resolves.toEqual([
      membership,
    ]);
  });

  it('lists admin membership summaries and inactive memberships', async () => {
    const { provider, developerUser, adminUser } = await seedMembershipDependencies(db);

    const membership = await repository.createMembership({
      providerId: provider.id,
      userId: developerUser.id,
      userSubject: developerUser.authSubject,
      userEmail: developerUser.email,
      displayName: developerUser.displayName,
      membershipRole: 'developer',
      status: 'inactive',
      createdByUserId: adminUser.id,
      updatedByUserId: adminUser.id,
    });

    const summaries = await repository.listAdminMemberships();

    expect(summaries).toEqual([membership]);
    await expect(repository.listActiveMembershipsForUser(developerUser.id)).resolves.toEqual([]);
  });

  it('updates membership role and status without deleting the row', async () => {
    const { provider, developerUser, adminUser } = await seedMembershipDependencies(db);
    const membership = await repository.createMembership({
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

    const updated = await repository.updateMembership(membership.id, {
      membershipRole: 'owner',
      status: 'inactive',
      updatedByUserId: adminUser.id,
    });

    expect(updated).toMatchObject({
      id: membership.id,
      membershipRole: 'owner',
      status: 'inactive',
      updatedByUserId: adminUser.id,
    });

    await expect(repository.findMembershipById(membership.id)).resolves.toMatchObject({
      id: membership.id,
      membershipRole: 'owner',
      status: 'inactive',
    });
  });

  it('rejects memberships for missing providers through foreign key constraints', async () => {
    const { developerUser, adminUser } = await seedMembershipDependencies(db);

    await expect(
      repository.createMembership({
        providerId: '11111111-1111-4111-8111-111111111111',
        userId: developerUser.id,
        userSubject: developerUser.authSubject,
        userEmail: developerUser.email,
        displayName: developerUser.displayName,
        membershipRole: 'developer',
        status: 'active',
        createdByUserId: adminUser.id,
        updatedByUserId: adminUser.id,
      }),
    ).rejects.toThrow();
  });
});

async function seedMembershipDependencies(db: Kysely<PineDatabase>) {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);

  const provider = await registryRepository.upsertProvider({
    slug: 'swiggy',
    displayName: 'Swiggy',
    description: null,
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
  const adminUser = await authRepository.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'keycloak|admin',
    email: 'admin@example.test',
    displayName: 'Admin User',
    roles: ['pine_admin'],
    status: 'active',
  });

  return { provider, developerUser, adminUser };
}

async function clearDeveloperMembershipTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('provider_developer_memberships').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}
