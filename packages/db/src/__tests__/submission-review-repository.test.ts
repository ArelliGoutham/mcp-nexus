import type { Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyAuthRepository } from '../auth/kysely-auth-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { KyselyDeveloperMembershipRepository } from '../developer/kysely-developer-membership-repository.js';
import { KyselyMcpServerSubmissionRepository } from '../developer/kysely-mcp-server-submission-repository.js';
import { KyselyProviderSubmissionRepository } from '../developer/kysely-provider-submission-repository.js';
import { KyselySubmissionReviewRepository } from '../developer/kysely-submission-review-repository.js';
import { createMigrator } from '../migrator.js';
import { KyselyRegistryRepository } from '../registry/kysely-registry-repository.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://nexus:pinedev@localhost:5432/mcp_nexus';

describe.skipIf(!runDatabaseTests)('KyselySubmissionReviewRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselySubmissionReviewRepository;
  let providerSubmissions: KyselyProviderSubmissionRepository;
  let mcpSubmissions: KyselyMcpServerSubmissionRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearReviewTables(db);
    repository = new KyselySubmissionReviewRepository(db);
    providerSubmissions = new KyselyProviderSubmissionRepository(db);
    mcpSubmissions = new KyselyMcpServerSubmissionRepository(db);
  });

  afterEach(async () => {
    await clearReviewTables(db);
    await db.destroy();
  });

  it('creates append-only review events for provider submissions', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const providerSubmission = await createProviderSubmission(
      providerSubmissions,
      provider.id,
      developerUser.id,
    );

    const event = await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'developer_visible',
      safeMessage: 'Please clarify support escalation hours.',
      safeReasonCode: 'support_hours_required',
      metadata: { changedFields: ['supportEmail'], providerSlug: provider.slug },
      requestId: 'req-provider-review-event',
    });

    expect(event).toMatchObject({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'developer_visible',
      safeMessage: 'Please clarify support escalation hours.',
      safeReasonCode: 'support_hours_required',
      requestId: 'req-provider-review-event',
    });
    expect(JSON.stringify(event)).not.toMatch(/token|secret|password|cookie|auth_config/iu);
  });

  it('creates append-only review events for MCP server submissions', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const mcpSubmission = await createMcpSubmission(
      mcpSubmissions,
      provider.id,
      provider.slug,
      developerUser.id,
    );

    const event = await repository.createEvent({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_checklist_updated',
      decision: 'none',
      visibility: 'internal',
      safeMessage: 'Validation review passed.',
      safeReasonCode: 'validation_review_passed',
      metadata: { validationReviewStatus: 'passed' },
      requestId: 'req-mcp-review-event',
    });

    expect(event).toMatchObject({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      eventType: 'admin.review_checklist_updated',
      visibility: 'internal',
      safeReasonCode: 'validation_review_passed',
    });
  });

  it('upserts current checklist state for a reviewable resource', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const mcpSubmission = await createMcpSubmission(
      mcpSubmissions,
      provider.id,
      provider.slug,
      developerUser.id,
    );

    const first = await repository.upsertChecklist({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      securityReviewStatus: 'required',
      validationReviewStatus: 'required',
      toolPreviewReviewStatus: 'not_required',
      riskReviewStatus: 'not_required',
      productionGateStatus: 'required',
      safeSummary: 'Production review pending.',
      updatedByUserId: adminUser.id,
    });
    const updated = await repository.upsertChecklist({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      securityReviewStatus: 'passed',
      validationReviewStatus: 'passed',
      toolPreviewReviewStatus: 'passed',
      riskReviewStatus: 'passed',
      productionGateStatus: 'passed',
      safeSummary: 'Production review passed.',
      updatedByUserId: adminUser.id,
    });

    expect(updated.id).toBe(first.id);
    expect(updated).toMatchObject({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      securityReviewStatus: 'passed',
      validationReviewStatus: 'passed',
      productionGateStatus: 'passed',
      safeSummary: 'Production review passed.',
      updatedByUserId: adminUser.id,
    });
  });

  it('lists unified review queue summaries sorted by latest activity', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const providerSubmission = await createProviderSubmission(
      providerSubmissions,
      provider.id,
      developerUser.id,
    );
    const mcpSubmission = await createMcpSubmission(
      mcpSubmissions,
      provider.id,
      provider.slug,
      developerUser.id,
    );
    await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'internal',
      safeMessage: 'Internal provider note.',
      safeReasonCode: 'provider_note',
      metadata: {},
      requestId: 'req-provider-queue',
    });
    await repository.createEvent({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'developer_visible',
      safeMessage: 'MCP evidence is ready.',
      safeReasonCode: 'mcp_ready',
      metadata: {},
      requestId: 'req-mcp-queue',
    });

    const queue = await repository.listQueueSummaries();

    expect(queue).toHaveLength(2);
    expect(queue[0]?.lastActivityAt.getTime()).toBeGreaterThanOrEqual(
      queue[1]?.lastActivityAt.getTime() ?? 0,
    );
    expect(queue.map((item) => item.resourceType).sort()).toEqual([
      'mcp_server_submission',
      'provider_submission',
    ]);
    expect(JSON.stringify(queue)).not.toMatch(
      /https:\/\/dev\.swiggy\.example\/mcp|auth-config|raw-provider-secret|client_secret/iu,
    );
  });

  it('reads admin review detail with internal and developer-visible events', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const providerSubmission = await createProviderSubmission(
      providerSubmissions,
      provider.id,
      developerUser.id,
    );
    await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'internal',
      safeMessage: 'Internal note for MCP Nexus reviewers.',
      safeReasonCode: 'internal_note',
      metadata: {},
      requestId: 'req-internal-note',
    });
    await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.provider_submission_changes_requested',
      decision: 'deny',
      visibility: 'developer_visible',
      safeMessage: 'Please add provider support documentation.',
      safeReasonCode: 'docs_required',
      metadata: {},
      requestId: 'req-visible-note',
    });

    const detail = await repository.getAdminDetail({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
    });

    expect(detail?.events.map((event) => event.visibility).sort()).toEqual([
      'developer_visible',
      'internal',
    ]);
    expect(detail?.events.map((event) => event.safeMessage)).toContain(
      'Internal note for MCP Nexus reviewers.',
    );
  });

  it('reads developer-visible events for owned resources only', async () => {
    const { provider, developerUser, otherUser, adminUser } = await seedReviewDependencies(db);
    const providerSubmission = await createProviderSubmission(
      providerSubmissions,
      provider.id,
      developerUser.id,
    );
    await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.provider_submission_changes_requested',
      decision: 'deny',
      visibility: 'developer_visible',
      safeMessage: 'Please add updated support contact information.',
      safeReasonCode: 'support_contact_required',
      metadata: {},
      requestId: 'req-owned-visible',
    });
    await repository.createEvent({
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'internal',
      safeMessage: 'Internal-only reviewer note.',
      safeReasonCode: 'internal_note',
      metadata: {},
      requestId: 'req-owned-internal',
    });

    const owned = await repository.getDeveloperDetail({
      userId: developerUser.id,
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
    });
    const unowned = await repository.getDeveloperDetail({
      userId: otherUser.id,
      resourceType: 'provider_submission',
      resourceId: providerSubmission.id,
    });

    expect(owned?.events).toHaveLength(1);
    expect(owned?.events[0]?.safeMessage).toBe(
      'Please add updated support contact information.',
    );
    expect(JSON.stringify(owned)).not.toContain('Internal-only reviewer note.');
    expect(unowned).toBeNull();
  });

  it('safe reads never return backend endpoint, auth, raw provider, or secret values', async () => {
    const { provider, developerUser, adminUser } = await seedReviewDependencies(db);
    const mcpSubmission = await createMcpSubmission(
      mcpSubmissions,
      provider.id,
      provider.slug,
      developerUser.id,
    );
    await repository.createEvent({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
      providerId: provider.id,
      actorUserId: adminUser.id,
      eventType: 'admin.review_comment_added',
      decision: 'none',
      visibility: 'developer_visible',
      safeMessage: 'Safe validation summary only.',
      safeReasonCode: 'safe_summary',
      metadata: {
        endpointCount: 1,
        validationReviewStatus: 'passed',
        changedFields: ['validationReviewStatus'],
      },
      requestId: 'req-safe-read',
    });

    const adminDetail = await repository.getAdminDetail({
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
    });
    const developerDetail = await repository.getDeveloperDetail({
      userId: developerUser.id,
      resourceType: 'mcp_server_submission',
      resourceId: mcpSubmission.id,
    });

    expect(JSON.stringify({ adminDetail, developerDetail })).not.toMatch(
      /https:\/\/dev\.swiggy\.example\/mcp|auth-config|raw-provider-secret|issuerUrl|client_secret|rawProviderBody|rawRejectedSchema/iu,
    );
  });
});

async function seedReviewDependencies(db: Kysely<PineDatabase>) {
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

async function createProviderSubmission(
  repository: KyselyProviderSubmissionRepository,
  providerId: string,
  userId: string,
) {
  const draft = await repository.createDraft({
    providerId,
    createdByUserId: userId,
    updatedByUserId: userId,
    providerSlug: 'swiggy',
    providerDisplayName: 'Swiggy',
    description: 'Quick commerce provider.',
    supportEmail: 'support@swiggy.example',
    supportUrl: null,
    businessWebsiteUrl: null,
    documentationUrl: null,
    categorySlug: 'quick-commerce',
    businessMetadata: {},
  });

  const submitted = await repository.submitDeveloperDraft(draft.id, userId, userId);
  if (!submitted) {
    throw new Error('Expected provider submission to be submitted.');
  }

  return submitted;
}

async function createMcpSubmission(
  repository: KyselyMcpServerSubmissionRepository,
  providerId: string,
  providerSlug: string,
  userId: string,
) {
  const draft = await repository.createDraft({
    providerId,
    createdByUserId: userId,
    updatedByUserId: userId,
    providerSlug,
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    description: 'Checkout tools.',
    categorySlug: null,
    authBoundary: 'mcp_server',
    endpoints: [
      {
        environment: 'dev',
        endpointUrl: 'https://dev.swiggy.example/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'mcp-auth-config:checkout',
        authMetadata: { issuerUrl: 'https://auth.swiggy.example' },
        authSecret: 'raw-provider-secret',
        status: 'draft',
      },
    ],
  });

  const submitted = await repository.submitDeveloperDraft(draft.id, userId, userId);
  if (!submitted) {
    throw new Error('Expected MCP server submission to be submitted.');
  }

  return submitted;
}

async function clearReviewTables(db: Kysely<PineDatabase>): Promise<void> {
  await db.deleteFrom('submission_review_checklists').execute();
  await db.deleteFrom('submission_review_events').execute();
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
