import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { KyselyMcpEndpointValidationRepository } from '../developer/kysely-mcp-endpoint-validation-repository.js';
import { KyselyMcpServerSubmissionRepository } from '../developer/kysely-mcp-server-submission-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyMcpEndpointValidationRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyMcpEndpointValidationRepository;
  let submissions: KyselyMcpServerSubmissionRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearValidationTables(db);
    repository = new KyselyMcpEndpointValidationRepository(db);
    submissions = new KyselyMcpServerSubmissionRepository(db);
  });

  afterEach(async () => {
    await clearValidationTables(db);
    await db.destroy();
  });

  it('creates a queued validation run with safe endpoint snapshots and check rows', async () => {
    const { developerUser, serverSubmission } = await seedValidationDependencies(
      db,
      submissions,
    );
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);

    const run = await repository.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-validation-create',
    });

    expect(run).toMatchObject({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      providerId: serverSubmission.providerId,
      requestedByUserId: developerUser.id,
      queueJobId: null,
      status: 'queued',
      environment: 'dev',
      transport: 'streamable_http',
      authType: 'none',
      endpointHost: 'dev.swiggy.example',
      endpointPath: '/mcp',
      checks: [
        { checkType: 'reachability', status: 'queued' },
        { checkType: 'mcp_initialize', status: 'queued' },
        { checkType: 'mcp_tools_list', status: 'queued' },
      ],
    });
    expect(JSON.stringify(run)).not.toContain('https://dev.swiggy.example/mcp');
    expect(JSON.stringify(run)).not.toContain('auth-config');
  });

  it('lists safe validation history only for developer-owned submissions', async () => {
    const { developerUser, otherUser, serverSubmission } =
      await seedValidationDependencies(db, submissions);
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    await repository.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-validation-history',
    });

    const ownedRuns = await repository.listForDeveloperSubmission({
      submissionId: serverSubmission.id,
      userId: developerUser.id,
    });
    const unownedRuns = await repository.listForDeveloperSubmission({
      submissionId: serverSubmission.id,
      userId: otherUser.id,
    });

    expect(ownedRuns).toHaveLength(1);
    expect(unownedRuns).toEqual([]);
    expect(JSON.stringify(ownedRuns)).not.toContain('https://dev.swiggy.example/mcp');
  });

  it('lists admin evidence and latest validation by endpoint submission', async () => {
    const { developerUser, serverSubmission } = await seedValidationDependencies(
      db,
      submissions,
    );
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-validation-admin',
    });
    await repository.claimQueuedRun(run.id, 'queue-job-1');
    await repository.writeCheckResult({
      validationRunId: run.id,
      checkType: 'reachability',
      status: 'passed',
      safeCode: 'reachable',
      safeMessage: 'Endpoint accepted the validation request.',
      httpStatus: 200,
      retryable: false,
      durationMs: 25,
      safeMetadata: { method: 'post' },
    });
    await repository.completeRun({
      validationRunId: run.id,
      status: 'passed',
      safeSummary: 'Endpoint validation passed.',
      safeFailureCode: null,
      safeFailureMessage: null,
      durationMs: 75,
    });

    const evidence = await repository.listForAdminSubmission(serverSubmission.id);
    const latest = await repository.findLatestByEndpointSubmissionId(endpoint.id);

    expect(evidence).toHaveLength(1);
    expect(latest).toMatchObject({
      id: run.id,
      status: 'passed',
      safeSummary: 'Endpoint validation passed.',
    });
    expect(latest?.checks).toContainEqual(
      expect.objectContaining({
        checkType: 'reachability',
        status: 'passed',
        safeMetadata: { method: 'post' },
      }),
    );
  });

  it('claims queued runs and exposes backend-only validation target details', async () => {
    const { developerUser, serverSubmission } = await seedValidationDependencies(
      db,
      submissions,
    );
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-validation-target',
    });

    const claimed = await repository.claimQueuedRun(run.id, 'queue-job-2');
    const secondClaim = await repository.claimQueuedRun(run.id, 'queue-job-2b');
    const target = await repository.findBackendTargetByRunId(run.id);

    expect(claimed).toMatchObject({
      id: run.id,
      status: 'running',
      queueJobId: 'queue-job-2',
    });
    expect(secondClaim).toBeNull();
    expect(target).toMatchObject({
      validationRunId: run.id,
      endpointSubmissionId: endpoint.id,
      endpointUrl: 'https://dev.swiggy.example/mcp',
      authConfigRef: null,
      authMetadata: {},
    });
  });

  it('rejects unknown validation run and check statuses', async () => {
    const { developerUser, serverSubmission } = await seedValidationDependencies(
      db,
      submissions,
    );
    const endpoint = getSeededEndpoint(serverSubmission.endpoints);
    const run = await repository.createQueuedRun({
      serverSubmissionId: serverSubmission.id,
      endpointSubmissionId: endpoint.id,
      requestedByUserId: developerUser.id,
      requestId: 'req-validation-status',
    });

    await expect(
      repository.completeRun({
        validationRunId: run.id,
        status: 'unknown',
        safeSummary: null,
        safeFailureCode: null,
        safeFailureMessage: null,
        durationMs: null,
      }),
    ).rejects.toThrow('Unsupported validation run status.');
    await expect(
      repository.writeCheckResult({
        validationRunId: run.id,
        checkType: 'reachability',
        status: 'unknown',
        safeCode: null,
        safeMessage: null,
        httpStatus: null,
        retryable: false,
        durationMs: null,
        safeMetadata: {},
      }),
    ).rejects.toThrow('Unsupported validation check status.');
  });
});

async function seedValidationDependencies(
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
    throw new Error('Expected seedValidationDependencies to create one endpoint.');
  }
  return endpoint;
}

async function clearValidationTables(db: Kysely<PineDatabase>): Promise<void> {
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
