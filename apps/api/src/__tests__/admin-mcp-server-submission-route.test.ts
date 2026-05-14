import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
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

type McpServerSubmissionRepository = ApiServiceBundle['mcpServerSubmissionRepository'];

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
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
    readonly upsertMcpServer?: ApiServiceBundle['registryRepository']['upsertMcpServer'];
    readonly upsertMcpEndpoint?: ApiServiceBundle['registryRepository']['upsertMcpEndpoint'];
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpServerSubmissionRepository: McpServerSubmissionRepository;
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
