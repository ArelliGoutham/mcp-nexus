import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  McpEndpointValidationRunStatus,
  StoredMcpEndpointValidationRun,
  StoredMcpServerSubmission,
  StoredProviderDeveloperMembership,
} from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const submissionId = '33333333-3333-4333-8333-333333333333';
const endpointId = '66666666-6666-4666-8666-666666666666';
const validationRunId = '77777777-7777-4777-8777-777777777777';

const activeMembership = {
  id: '44444444-4444-4444-8444-444444444444',
  providerId,
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  userId: developerUserId,
  userSubject: 'keycloak|developer',
  userEmail: 'developer@example.test',
  displayName: 'Developer User',
  membershipRole: 'developer',
  status: 'active',
  createdByUserId: null,
  updatedByUserId: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
} as const satisfies StoredProviderDeveloperMembership;

const draftSubmission = {
  id: submissionId,
  providerId,
  mcpServerId: null,
  createdByUserId: developerUserId,
  updatedByUserId: developerUserId,
  submittedByUserId: null,
  reviewedByUserId: null,
  status: 'draft',
  providerSlug: 'swiggy',
  mcpServerSlug: 'checkout',
  mcpServerDisplayName: 'Checkout MCP',
  description: 'Checkout and cart tools.',
  categorySlug: 'commerce',
  authBoundary: 'mcp_server',
  reviewComment: null,
  endpoints: [
    {
      id: endpointId,
      environment: 'dev',
      endpointHost: 'dev.swiggy.example',
      endpointPath: '/mcp',
      transport: 'streamable_http',
      authType: 'oauth2',
      hasAuthConfigRef: true,
      hasAuthMetadata: true,
      hasAuthSecret: true,
      status: 'draft',
      createdAt: new Date('2026-05-14T00:00:00.000Z'),
      updatedAt: new Date('2026-05-14T00:00:00.000Z'),
    },
  ],
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
  submittedAt: null,
  reviewedAt: null,
} as const satisfies StoredMcpServerSubmission;

const queuedValidationRun = {
  id: validationRunId,
  serverSubmissionId: submissionId,
  endpointSubmissionId: endpointId,
  providerId,
  requestedByUserId: developerUserId,
  requestId: 'req-validation',
  queueJobId: null,
  status: 'queued',
  environment: 'dev',
  transport: 'streamable_http',
  authType: 'oauth2',
  endpointHost: 'dev.swiggy.example',
  endpointPath: '/mcp',
  safeSummary: null,
  safeFailureCode: null,
  safeFailureMessage: null,
  attemptCount: 0,
  durationMs: null,
  startedAt: null,
  completedAt: null,
  createdAt: new Date('2026-05-14T00:02:00.000Z'),
  updatedAt: new Date('2026-05-14T00:02:00.000Z'),
  checks: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      validationRunId,
      checkType: 'reachability',
      status: 'queued',
      safeCode: null,
      safeMessage: null,
      httpStatus: null,
      retryable: false,
      durationMs: null,
      safeMetadata: {},
      createdAt: new Date('2026-05-14T00:02:00.000Z'),
      updatedAt: new Date('2026-05-14T00:02:00.000Z'),
    },
  ],
} as const satisfies StoredMcpEndpointValidationRun;

type McpServerSubmissionRepository = ApiServiceBundle['mcpServerSubmissionRepository'];
type McpEndpointValidationRepository =
  ApiServiceBundle['mcpEndpointValidationRepository'];
type McpEndpointValidationQueue = ApiServiceBundle['mcpEndpointValidationQueue'];
type MockMcpEndpointValidationQueue = McpEndpointValidationQueue & {
  readonly enqueue: ReturnType<typeof vi.fn<McpEndpointValidationQueue['enqueue']>>;
  readonly close: ReturnType<typeof vi.fn<NonNullable<McpEndpointValidationQueue['close']>>>;
};

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
} {
  return {
    write: vi.fn<ApiServiceBundle['auditWriter']['write']>((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly memberships?: readonly StoredProviderDeveloperMembership[];
    readonly mcpServerSubmissionRepository?: McpServerSubmissionRepository;
    readonly mcpEndpointValidationRepository?: McpEndpointValidationRepository;
    readonly mcpEndpointValidationQueue?: McpEndpointValidationQueue;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpServerSubmissionRepository: McpServerSubmissionRepository;
  readonly mcpEndpointValidationRepository: McpEndpointValidationRepository;
  readonly mcpEndpointValidationQueue: McpEndpointValidationQueue;
} {
  const roles = overrides.roles ?? (['provider_developer'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-14T00:00:00.000Z');
          return Promise.resolve({
            id: '55555555-5555-4555-8555-555555555555',
            userId: developerUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: developerUserId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|developer',
              email: 'developer@example.test',
              displayName: 'Developer User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository: createDeveloperMembershipRepository(overrides.memberships),
    providerSubmissionRepository: createProviderSubmissionRepository(),
    mcpServerSubmissionRepository:
      overrides.mcpServerSubmissionRepository ?? createMcpServerSubmissionRepository(),
    mcpEndpointValidationRepository:
      overrides.mcpEndpointValidationRepository ?? createMcpEndpointValidationRepository(),
    mcpEndpointValidationQueue:
      overrides.mcpEndpointValidationQueue ?? createMcpEndpointValidationQueue(),
  };
}

function createDeveloperMembershipRepository(
  memberships: readonly StoredProviderDeveloperMembership[] = [activeMembership],
): ApiServiceBundle['developerMembershipRepository'] {
  return {
    createMembership: vi.fn(),
    updateMembership: vi.fn(),
    listActiveMembershipsForUser: vi.fn(() => Promise.resolve(memberships)),
    listAdminMemberships: vi.fn(),
    findMembershipById: vi.fn(),
  };
}

function createMcpServerSubmissionRepository(
  overrides: Partial<McpServerSubmissionRepository> = {},
): McpServerSubmissionRepository {
  return {
    createDraft: vi.fn(),
    listForDeveloper: vi.fn(),
    updateDeveloperDraft: vi.fn(),
    submitDeveloperDraft: vi.fn(),
    listForAdminReview: vi.fn(),
    findById: vi.fn<McpServerSubmissionRepository['findById']>(() =>
      Promise.resolve(draftSubmission),
    ),
    findPromotionDetailsById: vi.fn(),
    reviewSubmission: vi.fn(),
    ...overrides,
  };
}

function createMcpEndpointValidationRepository(
  overrides: Partial<McpEndpointValidationRepository> = {},
): McpEndpointValidationRepository {
  return {
    createQueuedRun: vi.fn<McpEndpointValidationRepository['createQueuedRun']>(() =>
      Promise.resolve(queuedValidationRun),
    ),
    listForDeveloperSubmission:
      vi.fn<McpEndpointValidationRepository['listForDeveloperSubmission']>(() =>
        Promise.resolve([queuedValidationRun]),
      ),
    listForAdminSubmission: vi.fn(),
    claimQueuedRun: vi.fn(),
    writeCheckResult: vi.fn(),
    completeRun: vi.fn<McpEndpointValidationRepository['completeRun']>((input) =>
      Promise.resolve({
        ...queuedValidationRun,
        status: input.status as McpEndpointValidationRunStatus,
      }),
    ),
    findBackendTargetByRunId: vi.fn(),
    findLatestByEndpointSubmissionId: vi.fn(),
    ...overrides,
  };
}

function createMcpEndpointValidationQueue(
  overrides: Partial<MockMcpEndpointValidationQueue> = {},
): MockMcpEndpointValidationQueue {
  return {
    enqueue: vi.fn<McpEndpointValidationQueue['enqueue']>(() =>
      Promise.resolve({ jobId: 'safe-validation-job-1' }),
    ),
    close: vi.fn<NonNullable<McpEndpointValidationQueue['close']>>(),
    ...overrides,
  };
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

function createRegistryRepository(): ApiLegacyServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn,
    upsertProvider: fn,
    upsertMcpServer: fn,
    upsertMcpEndpoint: fn,
    upsertMcpTool: fn,
    createAdminProvider: fn,
    updateAdminProvider: fn,
    updateAdminProviderStatus: fn,
    createAdminMcpServer: fn,
    updateAdminMcpServer: fn,
    updateAdminMcpServerStatus: fn,
    listProviderServers: fn,
    listMcpServerCatalog: fn,
    getAdminRegistrySummary: fn,
    listAdminProviders: fn,
    getAdminProvider: fn,
    listAdminMcpServers: fn,
    listAdminMcpEndpoints: fn,
    getAdminMcpEndpoint: fn,
    recordDiscoveredMcpTools: fn,
    listAdminMcpTools: fn,
    updateAdminMcpTool: fn,
    updateAdminMcpToolStatus: fn,
    createAdminMcpEndpoint: fn,
    updateAdminMcpEndpoint: fn,
    updateAdminMcpEndpointStatus: fn,
    getMcpServerWithTools: fn,
  };
}

function createProviderSubmissionRepository(): ApiServiceBundle['providerSubmissionRepository'] {
  const fn = vi.fn();
  return {
    createDraft: fn,
    listForDeveloper: fn,
    updateDeveloperDraft: fn,
    submitDeveloperDraft: fn,
    listForAdminReview: fn,
    findById: fn,
    reviewSubmission: fn,
  };
}

describe('developer MCP endpoint validation routes', () => {
  it('lists safe validation runs for an owned MCP server submission', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/mcp-server-submissions/${submissionId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      validationRuns: [toValidationRunJson(queuedValidationRun)],
    });
    expect(
      services.mcpEndpointValidationRepository.listForDeveloperSubmission,
    ).toHaveBeenCalledWith({
      submissionId,
      userId: developerUserId,
    });
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
    expect(response.body).not.toContain('mcp-auth-config:checkout');
  });

  it('creates a queued validation run and enqueues only safe identifiers', async () => {
    const auditWriter = createAuditWriter();
    const validationQueue = createMcpEndpointValidationQueue();
    const services = createServices({
      auditWriter,
      mcpEndpointValidationQueue: validationQueue,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({
      validationRun: toValidationRunJson(queuedValidationRun),
      queueJobId: 'safe-validation-job-1',
    });
    expect(services.mcpEndpointValidationRepository.createQueuedRun).toHaveBeenCalledWith(
      expect.objectContaining({
        serverSubmissionId: submissionId,
        endpointSubmissionId: endpointId,
        requestedByUserId: developerUserId,
      }),
    );
    const enqueueInput = validationQueue.enqueue.mock.calls[0]?.[0];
    expect(enqueueInput?.validationRunId).toBe(validationRunId);
    expect(typeof enqueueInput?.requestId).toBe('string');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.mcp_endpoint_validation_requested',
        actorUserId: developerUserId,
        decision: 'allow',
        reason: 'mcp_endpoint_validation_requested',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://dev.swiggy.example/mcp',
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'mcp-auth-config:checkout',
    );
  });

  it('denies validation requests from non-developer users', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(services.mcpEndpointValidationRepository.createQueuedRun).not.toHaveBeenCalled();
    const validationQueue = services.mcpEndpointValidationQueue as MockMcpEndpointValidationQueue;
    expect(validationQueue.enqueue.mock.calls).toHaveLength(0);
  });

  it('denies validation for terminal submissions', async () => {
    const services = createServices({
      mcpServerSubmissionRepository: createMcpServerSubmissionRepository({
        findById: vi.fn(() =>
          Promise.resolve({
            ...draftSubmission,
            status: 'approved' as const,
            reviewedAt: new Date('2026-05-14T00:03:00.000Z'),
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'editable_submission_required',
    });
    expect(services.mcpEndpointValidationRepository.createQueuedRun).not.toHaveBeenCalled();
  });

  it('returns a safe unavailable response when queue enqueue fails', async () => {
    const services = createServices({
      mcpEndpointValidationQueue: createMcpEndpointValidationQueue({
        enqueue: vi.fn(() => Promise.reject(new Error('Redis password leaked'))),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      error: 'mcp_endpoint_validation_unavailable',
    });
    expect(response.body).not.toContain('Redis password leaked');
    expect(services.mcpEndpointValidationRepository.completeRun).toHaveBeenCalledWith({
      validationRunId,
      status: 'blocked',
      safeSummary: 'Validation could not be queued.',
      safeFailureCode: 'validation_queue_unavailable',
      safeFailureMessage: 'Pine Connect could not queue endpoint validation. Try again shortly.',
      durationMs: null,
    });
  });
});

function toValidationRunJson(run: StoredMcpEndpointValidationRun) {
  return {
    ...run,
    checks: run.checks.map((check) => ({
      ...check,
      createdAt: check.createdAt.toISOString(),
      updatedAt: check.updatedAt.toISOString(),
    })),
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
  };
}
