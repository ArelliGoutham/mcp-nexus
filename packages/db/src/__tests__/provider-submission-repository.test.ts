import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { KyselyProviderSubmissionRepository } from '../developer/kysely-provider-submission-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyProviderSubmissionRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyProviderSubmissionRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearSubmissionTables(db);
    repository = new KyselyProviderSubmissionRepository(db);
  });

  afterEach(async () => {
    await clearSubmissionTables(db);
    await db.destroy();
  });

  it('creates and lists metadata-only provider drafts for active memberships', async () => {
    const { provider, developerUser } = await seedSubmissionDependencies(db);

    const draft = await repository.createDraft({
      providerId: provider.id,
      createdByUserId: developerUser.id,
      updatedByUserId: developerUser.id,
      providerSlug: provider.slug,
      providerDisplayName: 'Swiggy Partner',
      description: 'Food delivery MCP provider.',
      supportEmail: 'support@swiggy.example',
      supportUrl: 'https://support.swiggy.example',
      businessWebsiteUrl: 'https://swiggy.example',
      documentationUrl: 'https://docs.swiggy.example',
      categorySlug: 'commerce',
      businessMetadata: { businessType: 'commerce', country: 'IN' },
    });

    expect(draft).toMatchObject({
      providerId: provider.id,
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy Partner',
      status: 'draft',
      supportEmail: 'support@swiggy.example',
      categorySlug: 'commerce',
    });
    expect(JSON.stringify(draft)).not.toMatch(/token|secret|password|cookie/iu);

    await expect(repository.listForDeveloper(developerUser.id)).resolves.toEqual([draft]);
  });

  it('updates and submits only editable developer submissions', async () => {
    const { provider, developerUser, adminUser } = await seedSubmissionDependencies(db);
    const draft = await createDraft(repository, provider.id, developerUser.id);

    const updated = await repository.updateDeveloperDraft(draft.id, developerUser.id, {
      updatedByUserId: developerUser.id,
      providerDisplayName: 'Updated Swiggy',
      description: 'Updated profile.',
      supportEmail: 'mcp-support@swiggy.example',
      supportUrl: null,
      businessWebsiteUrl: 'https://swiggy.example',
      documentationUrl: null,
      categorySlug: 'quick-commerce',
      businessMetadata: { businessType: 'quick-commerce' },
    });

    expect(updated).toMatchObject({
      id: draft.id,
      providerDisplayName: 'Updated Swiggy',
      status: 'draft',
      supportUrl: null,
    });

    const submitted = await repository.submitDeveloperDraft(
      draft.id,
      developerUser.id,
      developerUser.id,
    );

    expect(submitted).toMatchObject({
      id: draft.id,
      status: 'submitted',
      submittedByUserId: developerUser.id,
    });
    expect(submitted?.submittedAt).toBeInstanceOf(Date);

    const approved = await repository.reviewSubmission({
      submissionId: draft.id,
      reviewedByUserId: adminUser.id,
      status: 'approved',
      reviewComment: 'Approved for registry update.',
    });

    expect(approved).toMatchObject({
      id: draft.id,
      status: 'approved',
      reviewedByUserId: adminUser.id,
      reviewComment: 'Approved for registry update.',
    });
    await expect(
      repository.updateDeveloperDraft(draft.id, developerUser.id, {
        updatedByUserId: developerUser.id,
        providerDisplayName: 'Should not update',
        description: null,
        supportEmail: 'support@swiggy.example',
        supportUrl: null,
        businessWebsiteUrl: null,
        documentationUrl: null,
        categorySlug: null,
        businessMetadata: {},
      }),
    ).resolves.toBeNull();
  });

  it('does not list submissions for users without active provider membership', async () => {
    const { provider, developerUser, otherUser } = await seedSubmissionDependencies(db);
    await createDraft(repository, provider.id, developerUser.id);

    await expect(repository.listForDeveloper(otherUser.id)).resolves.toEqual([]);
  });
});

async function seedSubmissionDependencies(db: Kysely<PineDatabase>) {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const membershipRepository = new KyselyDeveloperMembershipRepository(db);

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

  return { provider, developerUser, otherUser, adminUser };
}

function createDraft(
  repository: KyselyProviderSubmissionRepository,
  providerId: string,
  userId: string,
) {
  return repository.createDraft({
    providerId,
    createdByUserId: userId,
    updatedByUserId: userId,
    providerSlug: 'swiggy',
    providerDisplayName: 'Swiggy',
    description: null,
    supportEmail: 'support@swiggy.example',
    supportUrl: null,
    businessWebsiteUrl: null,
    documentationUrl: null,
    categorySlug: null,
    businessMetadata: {},
  });
}

async function clearSubmissionTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('provider_submissions').execute();
  await db.deleteFrom('provider_developer_memberships').execute();
  await db.deleteFrom('providers').execute();
  await db.deleteFrom('audit_events').execute();
  await db.deleteFrom('ai_client_connections').execute();
  await db.deleteFrom('pine_sessions').execute();
  await db.deleteFrom('pine_users').execute();
}
