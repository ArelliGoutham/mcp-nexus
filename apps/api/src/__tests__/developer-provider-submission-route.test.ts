import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { StoredProviderDeveloperMembership, StoredProviderSubmission } from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const submissionId = '33333333-3333-4333-8333-333333333333';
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
  createdByUserId: developerUserId,
  updatedByUserId: developerUserId,
  submittedByUserId: null,
  reviewedByUserId: null,
  status: 'draft',
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy',
  description: 'Food delivery provider.',
  supportEmail: 'support@swiggy.example',
  supportUrl: 'https://support.swiggy.example',
  businessWebsiteUrl: 'https://swiggy.example',
  documentationUrl: null,
  categorySlug: 'commerce',
  businessMetadata: { businessType: 'commerce' },
  reviewComment: null,
  createdAt: new Date('2026-05-14T00:00:00.000Z'),
  updatedAt: new Date('2026-05-14T00:00:00.000Z'),
  submittedAt: null,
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

function createProviderSubmissionRepository(
  overrides: Partial<ProviderSubmissionRepository> = {},
): ProviderSubmissionRepository {
  return {
    createDraft: vi.fn<ProviderSubmissionRepository['createDraft']>(() =>
      Promise.resolve(draftSubmission),
    ),
    listForDeveloper: vi.fn<ProviderSubmissionRepository['listForDeveloper']>(() =>
      Promise.resolve([draftSubmission]),
    ),
    updateDeveloperDraft: vi.fn<ProviderSubmissionRepository['updateDeveloperDraft']>(() =>
      Promise.resolve({ ...draftSubmission, providerDisplayName: 'Updated Swiggy' }),
    ),
    submitDeveloperDraft: vi.fn<ProviderSubmissionRepository['submitDeveloperDraft']>(() =>
      Promise.resolve({
        ...draftSubmission,
        status: 'submitted',
        submittedByUserId: developerUserId,
        submittedAt: new Date('2026-05-14T00:01:00.000Z'),
      }),
    ),
    listForAdminReview: vi.fn<ProviderSubmissionRepository['listForAdminReview']>(),
    findById: vi.fn<ProviderSubmissionRepository['findById']>(() =>
      Promise.resolve(draftSubmission),
    ),
    reviewSubmission: vi.fn<ProviderSubmissionRepository['reviewSubmission']>(),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly memberships?: readonly StoredProviderDeveloperMembership[];
    readonly providerSubmissionRepository?: ProviderSubmissionRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly providerSubmissionRepository: ProviderSubmissionRepository;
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

describe('developer provider submission routes', () => {
  it('lists provider submissions for active provider memberships', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/provider-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      submissions: [toSubmissionJson(draftSubmission)],
    });
    expect(services.providerSubmissionRepository.listForDeveloper).toHaveBeenCalledWith(
      developerUserId,
    );
    expect(response.body).not.toContain('hashed-session-binding');
  });

  it('creates owned provider drafts and writes safe audit events', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/provider-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerId,
        providerDisplayName: 'Swiggy',
        description: 'Food delivery provider.',
        supportEmail: 'support@swiggy.example',
        supportUrl: 'https://support.swiggy.example',
        businessWebsiteUrl: 'https://swiggy.example',
        documentationUrl: null,
        categorySlug: 'commerce',
        businessMetadata: { businessType: 'commerce', apiKey: 'must-not-audit' },
      },
    });

    expect(response.statusCode).toBe(201);
    expect(services.providerSubmissionRepository.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        createdByUserId: developerUserId,
        providerSlug: 'swiggy',
        supportEmail: 'support@swiggy.example',
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_submission_created',
        actorUserId: developerUserId,
        decision: 'allow',
        reason: 'provider_submission_created',
      }),
    );
    expect(auditWriter.write.mock.calls[0]?.[0].metadata).not.toHaveProperty(
      'businessMetadata',
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain('must-not-audit');
  });

  it('rejects draft creation for unowned providers', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/developer/provider-submissions',
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerId: '99999999-9999-4999-8999-999999999999',
        providerDisplayName: 'Unowned',
        supportEmail: 'support@example.test',
        businessMetadata: {},
      },
    });

    expect(response.statusCode).toBe(403);
    expect(services.providerSubmissionRepository.createDraft).not.toHaveBeenCalled();
  });

  it('updates owned editable submissions and submits them for review', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/developer/provider-submissions/${submissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerDisplayName: 'Updated Swiggy',
        description: 'Updated profile.',
        supportEmail: 'mcp-support@swiggy.example',
        supportUrl: null,
        businessWebsiteUrl: 'https://swiggy.example',
        documentationUrl: null,
        categorySlug: 'quick-commerce',
        businessMetadata: { businessType: 'quick-commerce' },
      },
    });
    const submitResponse = await app.inject({
      method: 'POST',
      url: `/developer/provider-submissions/${submissionId}/submit`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(submitResponse.statusCode).toBe(200);
    expect(services.providerSubmissionRepository.updateDeveloperDraft).toHaveBeenCalledWith(
      submissionId,
      developerUserId,
      expect.objectContaining({ providerDisplayName: 'Updated Swiggy' }),
    );
    expect(services.providerSubmissionRepository.submitDeveloperDraft).toHaveBeenCalledWith(
      submissionId,
      developerUserId,
      developerUserId,
    );
  });

  it('returns 404 for terminal or unowned submissions', async () => {
    const providerSubmissionRepository = createProviderSubmissionRepository({
      updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    });
    const services = createServices({ providerSubmissionRepository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/provider-submissions/${submissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        providerDisplayName: 'No update',
        supportEmail: 'support@swiggy.example',
        businessMetadata: {},
      },
    });

    expect(response.statusCode).toBe(404);
  });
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
