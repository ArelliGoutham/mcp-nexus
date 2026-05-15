import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  StoredMcpEndpointValidationRun,
  McpServerSubmissionPromotionDetails,
  StoredMcpServerSubmission,
} from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const developerUserId = '33333333-3333-4333-8333-333333333333';
const submissionId = '44444444-4444-4444-8444-444444444444';
const endpointId = '66666666-6666-4666-8666-666666666666';
const validationRunId = '77777777-7777-4777-8777-777777777777';
const freshValidationCompletedAt = new Date(Date.now() - 60_000);
const freshValidationStartedAt = new Date(freshValidationCompletedAt.getTime() - 30_000);

const submittedSubmission = {
  id: submissionId,
  providerId,
  mcpServerId: null,
  createdByUserId: developerUserId,
  updatedByUserId: developerUserId,
  submittedByUserId: developerUserId,
  reviewedByUserId: null,
  status: 'submitted',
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
      environment: 'uat',
      endpointHost: 'uat.swiggy.example',
      endpointPath: '/mcp',
      transport: 'streamable_http',
      authType: 'oauth2',
      hasAuthConfigRef: true,
      hasAuthMetadata: true,
      hasAuthSecret: true,
      status: 'draft',
      createdAt: new Date('2026-05-14T00:00:00.000Z'),
      updatedAt: new Date('2026-05-14T00:01:00.000Z'),
    },
  ],
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:01:00.000Z'),
  submittedAt: new Date('2026-05-14T00:01:00.000Z'),
  reviewedAt: null,
} as const satisfies StoredMcpServerSubmission;

const promotionDetails = {
  id: submissionId,
  providerSlug: 'swiggy',
  mcpServerSlug: 'checkout',
  mcpServerDisplayName: 'Checkout MCP',
  description: 'Checkout and cart tools.',
  categorySlug: 'commerce',
  authBoundary: 'mcp_server',
  status: 'submitted',
  endpoints: [
    {
      environment: 'uat',
      endpointUrl: 'https://uat.swiggy.example/mcp',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'mcp-auth-config:checkout',
      status: 'draft',
    },
  ],
} as const satisfies McpServerSubmissionPromotionDetails;

const passedValidationRun = {
  id: validationRunId,
  serverSubmissionId: submissionId,
  endpointSubmissionId: endpointId,
  providerId,
  requestedByUserId: developerUserId,
  requestId: 'req-validation',
  queueJobId: 'safe-validation-job-1',
  status: 'passed',
  environment: 'uat',
  transport: 'streamable_http',
  authType: 'oauth2',
  endpointHost: 'uat.swiggy.example',
  endpointPath: '/mcp',
  safeSummary: 'Validation passed.',
  safeFailureCode: null,
  safeFailureMessage: null,
  attemptCount: 1,
  durationMs: 42,
  startedAt: freshValidationStartedAt,
  completedAt: freshValidationCompletedAt,
  createdAt: freshValidationStartedAt,
  updatedAt: freshValidationCompletedAt,
  checks: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      validationRunId,
      checkType: 'oauth_metadata',
      status: 'passed',
      safeCode: null,
      safeMessage: 'OAuth metadata is reachable.',
      httpStatus: 200,
      retryable: false,
      durationMs: 21,
      safeMetadata: { metadataReachable: true },
      createdAt: new Date('2026-05-14T00:01:00.000Z'),
      updatedAt: new Date('2026-05-14T00:02:00.000Z'),
    },
  ],
} as const satisfies StoredMcpEndpointValidationRun;

type McpServerSubmissionRepository = ApiServiceBundle['mcpServerSubmissionRepository'];
type McpEndpointValidationRepository =
  ApiServiceBundle['mcpEndpointValidationRepository'];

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

function createMcpServerSubmissionRepository(
  overrides: Partial<McpServerSubmissionRepository> = {},
): McpServerSubmissionRepository {
  return {
    createDraft: vi.fn<McpServerSubmissionRepository['createDraft']>(),
    listForDeveloper: vi.fn<McpServerSubmissionRepository['listForDeveloper']>(),
    updateDeveloperDraft: vi.fn<McpServerSubmissionRepository['updateDeveloperDraft']>(),
    submitDeveloperDraft: vi.fn<McpServerSubmissionRepository['submitDeveloperDraft']>(),
    listForAdminReview: vi.fn<McpServerSubmissionRepository['listForAdminReview']>(() =>
      Promise.resolve([submittedSubmission]),
    ),
    findById: vi.fn<McpServerSubmissionRepository['findById']>(() =>
      Promise.resolve(submittedSubmission),
    ),
    findPromotionDetailsById:
      vi.fn<McpServerSubmissionRepository['findPromotionDetailsById']>(() =>
        Promise.resolve(promotionDetails),
      ),
    reviewSubmission: vi.fn<McpServerSubmissionRepository['reviewSubmission']>((input) =>
      Promise.resolve({
        ...submittedSubmission,
        status: input.status,
        reviewedByUserId: input.reviewedByUserId,
        reviewComment: input.reviewComment,
        reviewedAt: new Date('2026-05-14T00:02:00.000Z'),
      }),
    ),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly mcpServerSubmissionRepository?: McpServerSubmissionRepository;
    readonly mcpEndpointValidationRepository?: McpEndpointValidationRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
    readonly upsertMcpServer?: ApiServiceBundle['registryRepository']['upsertMcpServer'];
    readonly upsertMcpEndpoint?: ApiServiceBundle['registryRepository']['upsertMcpEndpoint'];
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpServerSubmissionRepository: McpServerSubmissionRepository;
  readonly mcpEndpointValidationRepository: McpEndpointValidationRepository;
} {
  const roles = overrides.roles ?? (['pine_admin', 'pine_security_admin'] satisfies PineRole[]);
  const registryOverrides: {
    upsertMcpServer?: ApiServiceBundle['registryRepository']['upsertMcpServer'];
    upsertMcpEndpoint?: ApiServiceBundle['registryRepository']['upsertMcpEndpoint'];
  } = {};
  if (overrides.upsertMcpServer !== undefined) {
    registryOverrides.upsertMcpServer = overrides.upsertMcpServer;
  }
  if (overrides.upsertMcpEndpoint !== undefined) {
    registryOverrides.upsertMcpEndpoint = overrides.upsertMcpEndpoint;
  }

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
            userId: adminUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: adminUserId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|admin',
              email: 'admin@example.test',
              displayName: 'Admin User',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(registryOverrides),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository: createDeveloperMembershipRepository(),
    providerSubmissionRepository: createProviderSubmissionRepository(),
    mcpServerSubmissionRepository:
      overrides.mcpServerSubmissionRepository ?? createMcpServerSubmissionRepository(),
    mcpEndpointValidationRepository:
      overrides.mcpEndpointValidationRepository ?? createMcpEndpointValidationRepository(),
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

function createMcpEndpointValidationRepository(
  overrides: Partial<McpEndpointValidationRepository> = {},
): McpEndpointValidationRepository {
  return {
    createQueuedRun: vi.fn(),
    listForDeveloperSubmission: vi.fn(),
    listForAdminSubmission: vi.fn<McpEndpointValidationRepository['listForAdminSubmission']>(
      () => Promise.resolve([passedValidationRun]),
    ),
    claimQueuedRun: vi.fn(),
    writeCheckResult: vi.fn(),
    completeRun: vi.fn(),
    findBackendTargetByRunId: vi.fn(),
    findLatestByEndpointSubmissionId:
      vi.fn<McpEndpointValidationRepository['findLatestByEndpointSubmissionId']>(() =>
        Promise.resolve(passedValidationRun),
      ),
    ...overrides,
  };
}

function createDeveloperMembershipRepository(): ApiServiceBundle['developerMembershipRepository'] {
  return {
    createMembership: vi.fn(),
    updateMembership: vi.fn(),
    listActiveMembershipsForUser: vi.fn(),
    listAdminMemberships: vi.fn(),
    findMembershipById: vi.fn(),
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

function createRegistryRepository(input: {
  readonly upsertMcpServer?: ApiServiceBundle['registryRepository']['upsertMcpServer'];
  readonly upsertMcpEndpoint?: ApiServiceBundle['registryRepository']['upsertMcpEndpoint'];
}): ApiLegacyServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn,
    upsertProvider: fn,
    upsertMcpServer:
      input.upsertMcpServer ??
      vi.fn(() =>
        Promise.resolve({
          id: '77777777-7777-4777-8777-777777777777',
          providerId,
          categoryId: null,
          slug: 'checkout',
          displayName: 'Checkout MCP',
          description: 'Checkout and cart tools.',
          authBoundary: 'mcp_server' as const,
          status: 'active' as const,
        }),
      ),
    upsertMcpEndpoint:
      input.upsertMcpEndpoint ??
      vi.fn(() =>
        Promise.resolve({
          id: endpointId,
          mcpServerId: '77777777-7777-4777-8777-777777777777',
          environment: 'uat' as const,
          endpointUrl: 'https://uat.swiggy.example/mcp',
          transport: 'streamable_http' as const,
          authType: 'oauth2' as const,
          authConfigRef: 'mcp-auth-config:checkout',
          status: 'active' as const,
        }),
      ),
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

describe('admin MCP server submission routes', () => {
  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to list MCP server submission review queue',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/mcp-server-submissions',
        cookies: { pine_connect_session: signedSessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ submissions: [toSubmissionJson(submittedSubmission)] });
      expect(response.body).not.toContain('https://uat.swiggy.example/mcp');
      expect(response.body).not.toContain('mcp-auth-config:checkout');
    },
  );

  it('allows readonly admins to list safe validation evidence for MCP server submissions', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/mcp-server-submissions/${submissionId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ validationRuns: [toValidationRunJson(passedValidationRun)] });
    expect(services.mcpEndpointValidationRepository.listForAdminSubmission).toHaveBeenCalledWith(
      submissionId,
    );
    expect(response.body).not.toContain('https://uat.swiggy.example/mcp');
    expect(response.body).not.toContain('mcp-auth-config:checkout');
  });

  it('blocks non-admin users from listing validation evidence', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/mcp-server-submissions/${submissionId}/validation-runs`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(services.mcpEndpointValidationRepository.listForAdminSubmission).not.toHaveBeenCalled();
  });

  it('blocks readonly admins from reviewing MCP server submissions', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(403);
    expect(services.mcpServerSubmissionRepository.reviewSubmission).not.toHaveBeenCalled();
  });

  it.each([
    ['request_changes', 'changes_requested', 'admin.mcp_server_submission_changes_requested'],
    ['reject', 'rejected', 'admin.mcp_server_submission_rejected'],
    ['approve', 'approved', 'admin.mcp_server_submission_approved'],
  ] as const)(
    'allows pine_admin to %s MCP server submissions',
    async (decision, status, eventType) => {
      const auditWriter = createAuditWriter();
      const defaultRegistryRepository = createRegistryRepository({});
      const upsertMcpServer = vi.fn<ApiServiceBundle['registryRepository']['upsertMcpServer']>(
        (input) => defaultRegistryRepository.upsertMcpServer(input),
      );
      const upsertMcpEndpoint = vi.fn<ApiServiceBundle['registryRepository']['upsertMcpEndpoint']>(
        (input) => defaultRegistryRepository.upsertMcpEndpoint(input),
      );
      const services = createServices({
        auditWriter,
        upsertMcpServer,
        upsertMcpEndpoint,
      });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: `/admin/mcp-server-submissions/${submissionId}/review`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: { decision, reviewComment: 'Review note.' },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ submission: { id: submissionId, status } });
      expect(services.mcpServerSubmissionRepository.reviewSubmission).toHaveBeenCalledWith({
        submissionId,
        reviewedByUserId: adminUserId,
        status,
        reviewComment: 'Review note.',
      });
      if (decision === 'approve') {
        expect(upsertMcpServer).toHaveBeenCalledWith({
          providerSlug: 'swiggy',
          slug: 'checkout',
          displayName: 'Checkout MCP',
          description: 'Checkout and cart tools.',
          categorySlug: 'commerce',
          authBoundary: 'mcp_server',
          status: 'active',
        });
        expect(upsertMcpEndpoint).toHaveBeenCalledWith({
          providerSlug: 'swiggy',
          mcpServerSlug: 'checkout',
          environment: 'uat',
          endpointUrl: 'https://uat.swiggy.example/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'mcp-auth-config:checkout',
          status: 'active',
        });
      }
      expect(auditWriter.write).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType,
          actorUserId: adminUserId,
          decision: 'allow',
        }),
      );
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('Review note.');
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
        'https://uat.swiggy.example/mcp',
      );
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
        'mcp-auth-config:checkout',
      );
    },
  );

  it('allows production endpoint approval only for admins with registry mutation and security visibility', async () => {
    const prodSubmission = {
      ...submittedSubmission,
      endpoints: submittedSubmission.endpoints.map((endpoint) => ({
        ...endpoint,
        environment: 'prod' as const,
      })),
    };
    const services = createServices({
      roles: ['pine_admin'],
      mcpServerSubmissionRepository: createMcpServerSubmissionRepository({
        listForAdminReview: vi.fn(() => Promise.resolve([prodSubmission])),
        findById: vi.fn(() => Promise.resolve(prodSubmission)),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(200);
    expect(services.mcpServerSubmissionRepository.reviewSubmission).toHaveBeenCalled();
  });

  it('denies MCP server approval when endpoint validation is missing', async () => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ reason: 'endpoint_validation_required' });
    expect(services.mcpServerSubmissionRepository.reviewSubmission).not.toHaveBeenCalled();
  });

  it('denies MCP server approval when latest endpoint validation failed or is blocked', async () => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() =>
          Promise.resolve({
            ...passedValidationRun,
            status: 'failed' as const,
            safeFailureCode: 'provider_http_error',
            safeFailureMessage: 'Provider endpoint returned an error.',
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ reason: 'endpoint_validation_not_passed' });
    expect(services.mcpServerSubmissionRepository.reviewSubmission).not.toHaveBeenCalled();
  });

  it('denies MCP server approval when latest endpoint validation is stale', async () => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() =>
          Promise.resolve({
            ...passedValidationRun,
            completedAt: new Date('2026-05-01T00:00:00.000Z'),
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ reason: 'endpoint_validation_stale' });
    expect(services.mcpServerSubmissionRepository.reviewSubmission).not.toHaveBeenCalled();
  });

  it('allows security-visible admins to override failed validation with a safe reason marker', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({
      auditWriter,
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() =>
          Promise.resolve({
            ...passedValidationRun,
            status: 'failed' as const,
            safeFailureCode: 'provider_http_error',
            safeFailureMessage: 'Provider endpoint returned an error.',
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/mcp-server-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'approve',
        reviewComment: 'Looks good.',
        validationOverrideReason: 'Manual security review passed.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(services.mcpServerSubmissionRepository.reviewSubmission).toHaveBeenCalled();
    const auditEvent = auditWriter.write.mock.calls.at(-1)?.[0];
    expect(auditEvent).toBeDefined();
    if (auditEvent === undefined) {
      throw new Error('Expected approval audit event.');
    }

    expect(auditEvent.eventType).toBe('admin.mcp_server_submission_approved');
    expect(auditEvent.metadata).toMatchObject({
      validationOverride: true,
      validationOverrideReasonLength: 'Manual security review passed.'.length,
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'Manual security review passed.',
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://uat.swiggy.example/mcp',
    );
  });
});

function toSubmissionJson(submission: StoredMcpServerSubmission) {
  return {
    ...submission,
    endpoints: submission.endpoints.map((endpoint) => ({
      ...endpoint,
      createdAt: endpoint.createdAt.toISOString(),
      updatedAt: endpoint.updatedAt.toISOString(),
    })),
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    submittedAt: submission.submittedAt?.toISOString() ?? null,
    reviewedAt: submission.reviewedAt?.toISOString() ?? null,
  };
}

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
