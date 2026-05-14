import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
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
    createDraft: vi.fn<McpServerSubmissionRepository['createDraft']>(() =>
      Promise.resolve(draftSubmission),
    ),
    listForDeveloper: vi.fn<McpServerSubmissionRepository['listForDeveloper']>(() =>
      Promise.resolve([draftSubmission]),
    ),
    updateDeveloperDraft: vi.fn<McpServerSubmissionRepository['updateDeveloperDraft']>(() =>
      Promise.resolve({ ...draftSubmission, mcpServerDisplayName: 'Updated Checkout' }),
    ),
    submitDeveloperDraft: vi.fn<McpServerSubmissionRepository['submitDeveloperDraft']>(() =>
      Promise.resolve({
        ...draftSubmission,
        status: 'submitted',
        submittedByUserId: developerUserId,
        submittedAt: new Date('2026-05-14T00:01:00.000Z'),
      }),
    ),
    listForAdminReview: vi.fn<McpServerSubmissionRepository['listForAdminReview']>(),
    findById: vi.fn<McpServerSubmissionRepository['findById']>(() =>
      Promise.resolve(draftSubmission),
    ),
    findPromotionDetailsById:
      vi.fn<McpServerSubmissionRepository['findPromotionDetailsById']>(),
    reviewSubmission: vi.fn<McpServerSubmissionRepository['reviewSubmission']>(),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly memberships?: readonly StoredProviderDeveloperMembership[];
    readonly mcpServerSubmissionRepository?: McpServerSubmissionRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpServerSubmissionRepository: McpServerSubmissionRepository;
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

describe('developer MCP server submission routes', () => {
  it('lists MCP server submissions for active provider memberships', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/mcp-server-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      submissions: [toSubmissionJson(draftSubmission)],
    });
    expect(services.mcpServerSubmissionRepository.listForDeveloper).toHaveBeenCalledWith(
      developerUserId,
    );
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
    expect(response.body).not.toContain('mcp-auth-config:checkout');
    expect(response.body).not.toContain('raw-provider-secret');
  });

  it('creates owned MCP server drafts and writes safe audit events', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/mcp-server-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerId,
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
      },
    });

    expect(response.statusCode).toBe(201);
    expect(services.mcpServerSubmissionRepository.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        createdByUserId: developerUserId,
        providerSlug: 'swiggy',
        mcpServerSlug: 'checkout',
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.mcp_server_submission_created',
        actorUserId: developerUserId,
        decision: 'allow',
        reason: 'mcp_server_submission_created',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://dev.swiggy.example/mcp',
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('raw-provider-secret');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://auth.swiggy.example',
    );
  });

  it('rejects draft creation for unowned providers', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/mcp-server-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerId: '99999999-9999-4999-8999-999999999999',
        mcpServerSlug: 'checkout',
        mcpServerDisplayName: 'Checkout MCP',
        authBoundary: 'mcp_server',
        endpoints: [
          {
            environment: 'dev',
            endpointUrl: 'https://dev.example.test/mcp',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            authMetadata: {},
            authSecret: null,
            status: 'draft',
          },
        ],
      },
    });

    expect(response.statusCode).toBe(403);
    expect(services.mcpServerSubmissionRepository.createDraft).not.toHaveBeenCalled();
  });

  it('rejects production no-auth endpoints before persistence', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/mcp-server-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerId,
        mcpServerSlug: 'checkout',
        mcpServerDisplayName: 'Checkout MCP',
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
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: 'invalid_mcp_server_submission_input',
    });
    expect(services.mcpServerSubmissionRepository.createDraft).not.toHaveBeenCalled();
  });

  it('updates owned editable submissions and submits them for review', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/developer/mcp-server-submissions/${submissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        mcpServerSlug: 'orders',
        mcpServerDisplayName: 'Orders MCP',
        description: 'Order tools.',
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
      },
    });
    const submitResponse = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/submit`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(submitResponse.statusCode).toBe(200);
    expect(services.mcpServerSubmissionRepository.updateDeveloperDraft).toHaveBeenCalledWith(
      submissionId,
      developerUserId,
      expect.objectContaining({ mcpServerSlug: 'orders' }),
    );
    expect(services.mcpServerSubmissionRepository.submitDeveloperDraft).toHaveBeenCalledWith(
      submissionId,
      developerUserId,
      developerUserId,
    );
  });

  it('returns 404 for terminal or unowned submissions', async () => {
    const mcpServerSubmissionRepository = createMcpServerSubmissionRepository({
      updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    });
    const services = createServices({ mcpServerSubmissionRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/mcp-server-submissions/${submissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        mcpServerSlug: 'blocked',
        mcpServerDisplayName: 'Blocked MCP',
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
      },
    });

    expect(response.statusCode).toBe(404);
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
