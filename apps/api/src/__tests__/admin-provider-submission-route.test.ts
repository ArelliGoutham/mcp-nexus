import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { StoredProviderSubmission } from '@pine-connect/db';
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

const submittedSubmission = {
  id: submissionId,
  providerId,
  createdByUserId: developerUserId,
  updatedByUserId: developerUserId,
  submittedByUserId: developerUserId,
  reviewedByUserId: null,
  status: 'submitted',
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy Partner',
  description: 'Provider metadata pending review.',
  supportEmail: 'support@swiggy.example',
  supportUrl: null,
  businessWebsiteUrl: 'https://swiggy.example',
  documentationUrl: null,
  categorySlug: 'commerce',
  businessMetadata: { businessType: 'commerce' },
  reviewComment: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:01:00.000Z'),
  submittedAt: new Date('2026-05-14T00:01:00.000Z'),
  reviewedAt: null,
} as const satisfies StoredProviderSubmission;

type ProviderSubmissionRepository = ApiServiceBundle['providerSubmissionRepository'];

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

function createProviderSubmissionRepository(
  overrides: Partial<ProviderSubmissionRepository> = {},
): ProviderSubmissionRepository {
  return {
    createDraft: vi.fn<ProviderSubmissionRepository['createDraft']>(),
    listForDeveloper: vi.fn<ProviderSubmissionRepository['listForDeveloper']>(),
    updateDeveloperDraft: vi.fn<ProviderSubmissionRepository['updateDeveloperDraft']>(),
    submitDeveloperDraft: vi.fn<ProviderSubmissionRepository['submitDeveloperDraft']>(),
    listForAdminReview: vi.fn<ProviderSubmissionRepository['listForAdminReview']>(() =>
      Promise.resolve([submittedSubmission]),
    ),
    findById: vi.fn<ProviderSubmissionRepository['findById']>(() =>
      Promise.resolve(submittedSubmission),
    ),
    reviewSubmission: vi.fn<ProviderSubmissionRepository['reviewSubmission']>((input) =>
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
    readonly providerSubmissionRepository?: ProviderSubmissionRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
    readonly updateAdminProvider?: ApiServiceBundle['registryRepository']['updateAdminProvider'];
  } = {},
): ApiLegacyServiceBundle & {
  readonly providerSubmissionRepository: ProviderSubmissionRepository;
} {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);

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
    registryRepository: createRegistryRepository(overrides.updateAdminProvider),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    developerMembershipRepository: createDeveloperMembershipRepository(),
    providerSubmissionRepository:
      overrides.providerSubmissionRepository ?? createProviderSubmissionRepository(),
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

function createRegistryRepository(
  updateAdminProvider: ApiServiceBundle['registryRepository']['updateAdminProvider'] = vi.fn<
    ApiServiceBundle['registryRepository']['updateAdminProvider']
  >(() =>
    Promise.resolve({
      id: providerId,
      slug: 'swiggy',
      displayName: 'Swiggy Partner',
      description: 'Provider metadata pending review.',
      status: 'active' as const,
      createdAt: new Date('2026-05-14T00:00:00.000Z'),
      updatedAt: new Date('2026-05-14T00:02:00.000Z'),
    }),
  ),
): ApiLegacyServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn,
    upsertProvider: fn,
    upsertMcpServer: fn,
    upsertMcpEndpoint: fn,
    upsertMcpTool: fn,
    createAdminProvider: fn,
    updateAdminProvider,
    updateAdminProviderStatus: fn,
    createAdminMcpServer: fn,
    updateAdminMcpServer: fn,
    updateAdminMcpServerStatus: fn,
    listProviderServers: fn,
    listMcpServerCatalog: fn,
    getAdminRegistrySummary: fn,
    listAdminProviders: fn,
    getAdminProvider: vi.fn(() =>
      Promise.resolve({
        id: providerId,
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy Partner',
        description: 'Provider metadata pending review.',
        status: 'active' as const,
        mcpServerCount: 0,
        activeMcpServerCount: 0,
        toolCount: 0,
        endpointEnvironmentCount: 0,
      }),
    ),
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

describe('admin provider submission routes', () => {
  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to list provider submission review queue',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/provider-submissions',
        cookies: { pine_connect_session: signedSessionCookie },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ submissions: [toSubmissionJson(submittedSubmission)] });
    },
  );

  it('blocks readonly admins from reviewing provider submissions', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/provider-submissions/${submissionId}/review`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: { decision: 'approve', reviewComment: 'Looks good.' },
    });

    expect(response.statusCode).toBe(403);
    expect(services.providerSubmissionRepository.reviewSubmission).not.toHaveBeenCalled();
  });

  it.each([
    ['request_changes', 'changes_requested', 'admin.provider_submission_changes_requested'],
    ['reject', 'rejected', 'admin.provider_submission_rejected'],
    ['approve', 'approved', 'admin.provider_submission_approved'],
  ] as const)(
    'allows pine_admin to %s provider submissions',
    async (decision, status, eventType) => {
      const auditWriter = createAuditWriter();
      const updateAdminProvider = vi.fn<
        ApiServiceBundle['registryRepository']['updateAdminProvider']
      >(() =>
        Promise.resolve({
          id: providerId,
          slug: 'swiggy',
          displayName: 'Swiggy Partner',
          description: 'Provider metadata pending review.',
          status: 'active' as const,
          createdAt: new Date('2026-05-14T00:00:00.000Z'),
          updatedAt: new Date('2026-05-14T00:02:00.000Z'),
        }),
      );
      const services = createServices({ auditWriter, updateAdminProvider });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: `/admin/provider-submissions/${submissionId}/review`,
        cookies: { pine_connect_session: signedSessionCookie },
        payload: { decision, reviewComment: 'Review note.' },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ submission: { id: submissionId, status } });
      expect(services.providerSubmissionRepository.reviewSubmission).toHaveBeenCalledWith({
        submissionId,
        reviewedByUserId: adminUserId,
        status,
        reviewComment: 'Review note.',
      });
      if (decision === 'approve') {
        expect(updateAdminProvider).toHaveBeenCalledWith('swiggy', {
          displayName: 'Swiggy Partner',
          description: 'Provider metadata pending review.',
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
      expect(auditWriter.write.mock.calls[0]?.[0].metadata).not.toHaveProperty(
        'businessMetadata',
      );
      expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('Review note.');
    },
  );
});

function toSubmissionJson(submission: StoredProviderSubmission) {
  return {
    ...submission,
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    submittedAt: submission.submittedAt?.toISOString() ?? null,
    reviewedAt: submission.reviewedAt?.toISOString() ?? null,
  };
}
