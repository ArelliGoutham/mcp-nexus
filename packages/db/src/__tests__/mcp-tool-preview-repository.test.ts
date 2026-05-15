import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { KyselyMcpEndpointValidationRepository } from '../developer/kysely-mcp-endpoint-validation-repository.js';
import { KyselyMcpServerSubmissionRepository } from '../developer/kysely-mcp-server-submission-repository.js';
import { KyselyMcpToolPreviewRepository } from '../developer/kysely-mcp-tool-preview-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyMcpToolPreviewRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyMcpToolPreviewRepository;
  let submissions: KyselyMcpServerSubmissionRepository;
  let validations: KyselyMcpEndpointValidationRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearPreviewTables(db);
    repository = new KyselyMcpToolPreviewRepository(db);
    submissions = new KyselyMcpServerSubmissionRepository(db);
    validations = new KyselyMcpEndpointValidationRepository(db);
  });

  afterEach(async () => {
    await clearPreviewTables(db);
    await db.destroy();
  });

  it('creates a preview run and stores sanitized preview items with fingerprints', async () => {
    const { developerUser, serverSubmission } = await seedPreviewDependencies(db, submissions);
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const validationRun = await validations.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-validation',
    });

    const run = await repository.createRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: validationRun.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-create',
    });
    const completed = await repository.completeRunWithItems({
      previewRunId: run.id,
      status: 'completed',
      safeFailureCode: null,
      safeFailureMessage: null,
      items: [
        {
          nativeName: 'search_products',
          wireName: 'swiggy_checkout__search_products',
          displayName: 'Search products',
          description: 'Search a safe product catalog.',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:search-products',
          maskingStatus: 'clean',
          safeWarnings: [],
        },
      ],
    });

    expect(completed).toMatchObject({
      id: run.id,
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: validationRun.id,
      providerId: serverSubmission.providerId,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-create',
      status: 'completed',
      environment: 'dev',
      toolCount: 1,
      items: [
        {
          nativeName: 'search_products',
          wireName: 'swiggy_checkout__search_products',
          displayName: 'Search products',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:search-products',
          maskingStatus: 'clean',
          safeWarnings: [],
          suggestion: null,
        },
      ],
    });
    expect(JSON.stringify(completed)).not.toMatch(
      /https:\/\/dev\.swiggy\.example\/mcp|auth-config|raw-token|raw-cookie/iu,
    );
  });

  it('lists preview runs only for developer-owned submissions and exposes admin review evidence', async () => {
    const { developerUser, otherUser, serverSubmission } = await seedPreviewDependencies(
      db,
      submissions,
    );
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: null,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-list',
    });
    await repository.completeRunWithItems({
      previewRunId: run.id,
      status: 'completed',
      safeFailureCode: null,
      safeFailureMessage: null,
      items: [
        {
          nativeName: 'checkout',
          wireName: 'swiggy_checkout__checkout',
          displayName: 'Checkout',
          description: 'Create a checkout session.',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:checkout',
          maskingStatus: 'masked',
          safeWarnings: ['secret_examples_masked'],
        },
      ],
    });

    const ownedRuns = await repository.listForDeveloperSubmission({
      submissionId: serverSubmission.id,
      userId: developerUser.id,
    });
    const unownedRuns = await repository.listForDeveloperSubmission({
      submissionId: serverSubmission.id,
      userId: otherUser.id,
    });
    const adminRuns = await repository.listForAdminSubmission(serverSubmission.id);

    expect(ownedRuns).toHaveLength(1);
    expect(unownedRuns).toEqual([]);
    expect(adminRuns).toHaveLength(1);
    expect(adminRuns[0]?.items[0]).toMatchObject({
      nativeName: 'checkout',
      maskingStatus: 'masked',
      safeWarnings: ['secret_examples_masked'],
    });
    expect(JSON.stringify({ ownedRuns, adminRuns })).not.toMatch(
      /https:\/\/dev\.swiggy\.example\/mcp|auth-config|raw-token|raw-cookie/iu,
    );
  });

  it('finds safe admin import targets without exposing backend endpoint secrets', async () => {
    const { developerUser, serverSubmission } = await seedPreviewDependencies(db, submissions);
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: null,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-admin-import-target',
    });
    await repository.completeRunWithItems({
      previewRunId: run.id,
      status: 'completed',
      safeFailureCode: null,
      safeFailureMessage: null,
      items: [
        {
          nativeName: 'search_products',
          wireName: 'swiggy_checkout__search_products',
          displayName: 'Search products',
          description: 'Search a safe product catalog.',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:search-products',
          maskingStatus: 'clean',
          safeWarnings: [],
        },
      ],
    });

    const target = await repository.findImportTargetForAdminRun(run.id);

    expect(target).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'checkout',
      previewRun: {
        id: run.id,
        serverSubmissionId: serverSubmission.id,
        endpointSubmissionId: endpoint.id,
        status: 'completed',
        items: [
          {
            nativeName: 'search_products',
            wireName: 'swiggy_checkout__search_products',
            maskingStatus: 'clean',
          },
        ],
      },
    });
    expect(JSON.stringify(target)).not.toMatch(
      /https:\/\/dev\.swiggy\.example\/mcp|auth-config|raw-token|raw-cookie/iu,
    );
  });

  it('upserts developer suggestions for owned preview items without mutating live tools', async () => {
    const { developerUser, serverSubmission } = await seedPreviewDependencies(db, submissions);
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: null,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-suggestion',
    });
    const completed = await repository.completeRunWithItems({
      previewRunId: run.id,
      status: 'completed',
      safeFailureCode: null,
      safeFailureMessage: null,
      items: [
        {
          nativeName: 'lookup',
          wireName: 'swiggy_checkout__lookup',
          displayName: 'Lookup',
          description: 'Lookup.',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:lookup',
          maskingStatus: 'clean',
          safeWarnings: [],
        },
      ],
    });
    const previewItem = requireFirstItem(completed);

    const suggestion = await repository.upsertSuggestionForDeveloper({
      previewItemId: previewItem.id,
      userId: developerUser.id,
      suggestedDisplayName: 'Lookup catalog',
      suggestedDescription: 'Read-only catalog lookup.',
      suggestedCategorySlug: 'commerce',
      suggestedRiskLevel: 'low',
      suggestedDefaultPermission: 'allow_after_connection',
      developerNotes: 'No checkout or payment side effects.',
    });
    const tools = await db.selectFrom('mcp_tools').selectAll().execute();

    expect(suggestion).toMatchObject({
      previewItemId: previewItem.id,
      suggestedDisplayName: 'Lookup catalog',
      suggestedRiskLevel: 'low',
      suggestedDefaultPermission: 'allow_after_connection',
      developerNotes: 'No checkout or payment side effects.',
      updatedByUserId: developerUser.id,
    });
    expect(tools).toEqual([]);
  });

  it('denies suggestion updates for unowned preview items and marks imported runs', async () => {
    const { developerUser, otherUser, adminUser, serverSubmission } =
      await seedPreviewDependencies(db, submissions);
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      validationRunId: null,
      requestedByUserId: developerUser.id,
      requestId: 'req-preview-import',
    });
    const completed = await repository.completeRunWithItems({
      previewRunId: run.id,
      status: 'completed',
      safeFailureCode: null,
      safeFailureMessage: null,
      items: [
        {
          nativeName: 'orders',
          wireName: 'swiggy_checkout__orders',
          displayName: 'Orders',
          description: null,
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          schemaFingerprint: 'sha256:orders',
          maskingStatus: 'clean',
          safeWarnings: [],
        },
      ],
    });
    const previewItem = requireFirstItem(completed);

    await expect(
      repository.upsertSuggestionForDeveloper({
        previewItemId: previewItem.id,
        userId: otherUser.id,
        suggestedDisplayName: 'Orders',
        suggestedDescription: null,
        suggestedCategorySlug: null,
        suggestedRiskLevel: 'medium',
        suggestedDefaultPermission: 'deny',
        developerNotes: null,
      }),
    ).rejects.toThrow('Preview item is not owned by the developer.');

    const imported = await repository.markImported({
      previewRunId: run.id,
      importedByUserId: adminUser.id,
    });

    expect(imported).toMatchObject({
      id: run.id,
      status: 'imported',
      importedByUserId: adminUser.id,
      toolCount: 1,
    });
    expect(imported?.importedAt).toBeInstanceOf(Date);
  });
});

async function seedPreviewDependencies(
  db: Kysely<PineDatabase>,
  submissions: KyselyMcpServerSubmissionRepository,
) {
  const authRepository = new KyselyAuthRepository(db);
  const registryRepository = new KyselyRegistryRepository(db);
  const membershipRepository = new KyselyDeveloperMembershipRepository(db);

  await registryRepository.upsertCategory({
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

  const serverSubmission = await submissions.createDraft({
    providerId: provider.id,
    createdByUserId: developerUser.id,
    updatedByUserId: developerUser.id,
    providerSlug: provider.slug,
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    description: 'Checkout and cart tools.',
    categorySlug: 'commerce',
    authBoundary: 'mcp_server',
    endpoints: [
      {
        environment: 'dev',
        endpointUrl: 'https://dev.swiggy.example/mcp?token=raw-token',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        authMetadata: { unsafe: 'raw-cookie' },
        authSecret: null,
        status: 'draft',
      },
    ],
  });

  return { adminUser, developerUser, otherUser, provider, serverSubmission };
}

type SeededEndpointSubmission = Awaited<
  ReturnType<KyselyMcpServerSubmissionRepository['createDraft']>
>['endpoints'][number];

function getSeededEndpoint(
  endpoints: readonly SeededEndpointSubmission[],
): SeededEndpointSubmission {
  const endpoint = endpoints[0];
  if (endpoint === undefined) {
    throw new Error('Expected seedPreviewDependencies to create one endpoint.');
  }
  return endpoint;
}

function requireFirstItem(run: Awaited<ReturnType<KyselyMcpToolPreviewRepository['createRun']>>) {
  const item = run.items[0];
  if (item === undefined) {
    throw new Error('Expected preview run to include one item.');
  }
  return item;
}

async function clearPreviewTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('mcp_tool_preview_suggestions').execute();
  await db.deleteFrom('mcp_tool_preview_items').execute();
  await db.deleteFrom('mcp_tool_preview_runs').execute();
  await db.deleteFrom('mcp_endpoint_validation_checks').execute();
  await db.deleteFrom('mcp_endpoint_validation_runs').execute();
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
