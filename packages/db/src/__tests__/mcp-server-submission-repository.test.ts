import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { KyselyMcpServerSubmissionRepository } from '../developer/kysely-mcp-server-submission-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyMcpServerSubmissionRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyMcpServerSubmissionRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearSubmissionTables(db);
    repository = new KyselyMcpServerSubmissionRepository(db);
  });

  afterEach(async () => {
    await clearSubmissionTables(db);
    await db.destroy();
  });

  it('creates and lists safe MCP server drafts with masked endpoint details', async () => {
    const { provider, developerUser } = await seedSubmissionDependencies(db);

    const draft = await repository.createDraft({
      providerId: provider.id,
      createdByUserId: developerUser.id,
      updatedByUserId: developerUser.id,
      providerSlug: provider.slug,
      mcpServerSlug: 'checkout',
      mcpServerDisplayName: 'Checkout MCP',
      description: 'Checkout and cart tools.',
      categorySlug: null,
      authBoundary: 'mcp_server',
      endpoints: [
        {
          environment: 'dev',
          endpointUrl: 'https://dev.swiggy.example/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'mcp-auth-config:checkout',
          authMetadata: {
            issuerUrl: 'https://auth.swiggy.example',
            scopeHint: 'orders.read carts.write',
          },
          authSecret: 'raw-provider-secret',
          status: 'draft',
        },
      ],
    });

    expect(draft).toMatchObject({
      providerId: provider.id,
      providerSlug: 'swiggy',
      mcpServerSlug: 'checkout',
      mcpServerDisplayName: 'Checkout MCP',
      authBoundary: 'mcp_server',
      status: 'draft',
      endpoints: [
        {
          environment: 'dev',
          endpointHost: 'dev.swiggy.example',
          endpointPath: '/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          hasAuthConfigRef: true,
          hasAuthMetadata: true,
          hasAuthSecret: true,
          status: 'draft',
        },
      ],
    });
    expect(JSON.stringify(draft)).not.toContain('https://dev.swiggy.example/mcp');
    expect(JSON.stringify(draft)).not.toContain('mcp-auth-config:checkout');
    expect(JSON.stringify(draft)).not.toContain('raw-provider-secret');
    expect(JSON.stringify(draft)).not.toContain('https://auth.swiggy.example');
    expect(JSON.stringify(draft)).not.toContain('orders.read');

    await expect(repository.listForDeveloper(developerUser.id)).resolves.toEqual([draft]);
  });

  it('updates, submits, and reviews only editable developer submissions', async () => {
    const { provider, developerUser, adminUser } = await seedSubmissionDependencies(db);
    const draft = await createDraft(repository, provider.id, provider.slug, developerUser.id);

    const updated = await repository.updateDeveloperDraft(draft.id, developerUser.id, {
      updatedByUserId: developerUser.id,
      mcpServerSlug: 'orders',
      mcpServerDisplayName: 'Orders MCP',
      description: 'Order management tools.',
      categorySlug: 'commerce',
      authBoundary: 'provider',
      endpoints: [
        {
          environment: 'uat',
          endpointUrl: 'https://uat.swiggy.example/mcp',
          transport: 'sse',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:swiggy',
          authMetadata: {},
          authSecret: null,
          status: 'draft',
        },
      ],
    });

    expect(updated).toMatchObject({
      id: draft.id,
      mcpServerSlug: 'orders',
      categorySlug: 'commerce',
      authBoundary: 'provider',
      status: 'draft',
      endpoints: [{ environment: 'uat', transport: 'sse', hasAuthSecret: false }],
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
      reviewComment: 'Approved for registry promotion.',
    });

    expect(approved).toMatchObject({
      id: draft.id,
      status: 'approved',
      reviewedByUserId: adminUser.id,
      reviewComment: 'Approved for registry promotion.',
    });

    await expect(
      repository.updateDeveloperDraft(draft.id, developerUser.id, {
        updatedByUserId: developerUser.id,
        mcpServerSlug: 'blocked',
        mcpServerDisplayName: 'Blocked',
        description: null,
        categorySlug: null,
        authBoundary: 'mcp_server',
        endpoints: [
          {
            environment: 'dev',
            endpointUrl: 'https://blocked.swiggy.example/mcp',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            authMetadata: {},
            authSecret: null,
            status: 'draft',
          },
        ],
      }),
    ).resolves.toBeNull();
  });

  it('rejects production no-auth endpoint submissions before persistence', async () => {
    const { provider, developerUser } = await seedSubmissionDependencies(db);

    await expect(
      repository.createDraft({
        providerId: provider.id,
        createdByUserId: developerUser.id,
        updatedByUserId: developerUser.id,
        providerSlug: provider.slug,
        mcpServerSlug: 'prod-no-auth',
        mcpServerDisplayName: 'Prod No Auth',
        description: null,
        categorySlug: null,
        authBoundary: 'provider',
        endpoints: [
          {
            environment: 'prod',
            endpointUrl: 'https://prod.swiggy.example/mcp',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            authMetadata: {},
            authSecret: null,
            status: 'draft',
          },
        ],
      }),
    ).rejects.toThrow('No-auth MCP endpoints are not allowed in prod.');
  });

  it('does not list submissions for users without active provider membership', async () => {
    const { provider, developerUser, otherUser } = await seedSubmissionDependencies(db);
    await createDraft(repository, provider.id, provider.slug, developerUser.id);

    await expect(repository.listForDeveloper(otherUser.id)).resolves.toEqual([]);
  });
});

async function seedSubmissionDependencies(db: Kysely<PineDatabase>) {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const membershipRepository = new KyselyDeveloperMembershipRepository(db);

  const category = await registryRepository.upsertCategory({
    slug: 'commerce',
    displayName: 'Commerce',
    description: null,
    status: 'active',
  });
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

  return { category, provider, developerUser, otherUser, adminUser };
}

function createDraft(
  repository: KyselyMcpServerSubmissionRepository,
  providerId: string,
  providerSlug: string,
  userId: string,
) {
  return repository.createDraft({
    providerId,
    createdByUserId: userId,
    updatedByUserId: userId,
    providerSlug,
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    description: null,
    categorySlug: null,
    authBoundary: 'mcp_server',
    endpoints: [
      {
        environment: 'dev',
        endpointUrl: 'https://dev.swiggy.example/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        authMetadata: {},
        authSecret: null,
        status: 'draft',
      },
    ],
  });
}

async function clearSubmissionTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('mcp_endpoint_submissions').execute();
  await db.deleteFrom('mcp_server_submissions').execute();
  await db.deleteFrom('provider_submissions').execute();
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
