import type { PineRole } from '@pine-connect/auth';
import {
  auditEventSchema,
  maskAuditProviderId,
  providerAnalyticsReportSchema,
  providerAnalyticsSummarySchema,
  type AuditEventWriter,
  type ProviderAnalyticsReport,
  type ProviderAnalyticsSummary,
} from '@pine-connect/audit';
import type { StoredProviderDeveloperMembership } from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const otherProviderId = '99999999-9999-4999-8999-999999999999';
const rawRequestId = 'req_provider_analytics_raw_123';
const rawToken = 'Bearer eyJrawrawrawrawrawrawraw.rawrawraw.rawrawraw';
const rawEndpointUrl = 'https://api.swiggy.example/mcp?access_token=secret';

const config = {
  ...createApiTestConfig(),
  providerAnalytics: {
    retentionDays: 30,
    defaultBucket: 'day' as const,
    maxBuckets: 7,
    exportEnabled: true,
    smallCountThreshold: 5,
  },
};

const activeMembership = {
  id: '55555555-5555-4555-8555-555555555555',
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

type ProviderAnalyticsRepository = ApiServiceBundle['providerAnalyticsRepository'];

function createSummary(overrides: Partial<ProviderAnalyticsSummary> = {}): ProviderAnalyticsSummary {
  return providerAnalyticsSummarySchema.parse({
    provider: {
      id: maskAuditProviderId(providerId),
      slug: 'swiggy',
      displayName: 'Swiggy',
    },
    environment: 'local',
    window: {
      from: '2026-04-16T00:00:00.000Z',
      to: '2026-05-16T00:00:00.000Z',
      bucket: 'day',
      retentionDays: 30,
    },
    generatedAt: '2026-05-16T00:00:00.000Z',
    freshness: {
      lastEventAt: '2026-05-15T12:00:00.000Z',
      stalenessSeconds: 43_200,
    },
    privacy: {
      smallCountThreshold: 5,
      suppressed: false,
    },
    totals: {
      toolCallCount: 10,
      allowedCount: 8,
      deniedCount: 2,
      errorCount: 0,
      confirmationRequiredCount: 0,
      reconnectRequiredCount: 0,
      listingViewCount: 0,
      connectStartCount: 0,
      validationPassCount: 6,
      validationFailCount: 0,
    },
    latencyBands: {
      under250Ms: 6,
      under1000Ms: 4,
      under5000Ms: 0,
      over5000Ms: 0,
      unknown: 0,
    },
    denialReasons: [],
    buckets: [
      {
        start: '2026-05-15T00:00:00.000Z',
        end: '2026-05-16T00:00:00.000Z',
        toolCallCount: 10,
        allowedCount: 8,
        deniedCount: 2,
        errorCount: 0,
        confirmationRequiredCount: 0,
        reconnectRequiredCount: 0,
        listingViewCount: 0,
        connectStartCount: 0,
        suppressed: false,
      },
    ],
    validationHealth: {
      latestStatus: 'passed',
      passedCount: 6,
      failedCount: 0,
      suppressed: false,
      lastRunAt: '2026-05-15T12:00:00.000Z',
    },
    ...overrides,
  });
}

function createReport(summary = createSummary()): ProviderAnalyticsReport {
  return providerAnalyticsReportSchema.parse({
    ...summary,
    report: {
      kind: 'provider_analytics_summary',
      format: 'json',
      generatedBy: 'provider_developer',
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
    },
  });
}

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

function createProviderAnalyticsRepository(
  summary = createSummary(),
): ProviderAnalyticsRepository {
  return {
    getProviderAnalyticsSummary: vi.fn(() => Promise.resolve(summary)),
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly memberships?: readonly StoredProviderDeveloperMembership[];
    readonly providerAnalyticsRepository?: ProviderAnalyticsRepository;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly providerAnalyticsRepository: ProviderAnalyticsRepository;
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
            id: '66666666-6666-4666-8666-666666666666',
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
    mcpServerSubmissionRepository: createMcpServerSubmissionRepository(),
    providerAnalyticsRepository:
      overrides.providerAnalyticsRepository ?? createProviderAnalyticsRepository(),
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

function createMcpServerSubmissionRepository(): ApiServiceBundle['mcpServerSubmissionRepository'] {
  const fn = vi.fn();
  return {
    createDraft: fn,
    listForDeveloper: fn,
    updateDeveloperDraft: fn,
    submitDeveloperDraft: fn,
    listForAdminReview: fn,
    findById: fn,
    findPromotionDetailsById: fn,
    reviewSubmission: fn,
  };
}

describe('developer provider analytics routes', () => {
  it('requires authentication before analytics repository access', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics`,
    });

    expect(response.statusCode).toBe(401);
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
  });

  it('denies authenticated users without provider developer role before repository access', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ roles: ['end_user'], auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics`,
      cookies: { pine_connect_session: signedSessionCookie },
      headers: {
        'x-request-id': rawRequestId,
        authorization: rawToken,
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_provider_analytics_denied',
      reason: 'provider_developer_role_required',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_accessed',
        actorUserId: developerUserId,
        targetType: 'provider_analytics',
        targetId: providerId,
        decision: 'deny',
        reason: 'provider_developer_role_required',
        metadata: {
          providerId: maskAuditProviderId(providerId),
          providerSlug: 'unknown',
          environment: 'local',
          bucket: 'day',
          windowDays: 7,
          reasonCode: 'provider_developer_role_required',
        },
      }),
    );
    const metadata = auditWriter.write.mock.calls[0]?.[0].metadata;
    expect(JSON.stringify(metadata)).not.toContain(providerId);
    expect(JSON.stringify(metadata)).not.toContain(developerUserId);
    expect(JSON.stringify(metadata)).not.toContain(rawRequestId);
    expect(JSON.stringify(metadata)).not.toContain(rawToken);
  });

  it('allows active provider developers to read owned provider analytics', async () => {
    const auditWriter = createAuditWriter();
    const repository = createProviderAnalyticsRepository();
    const services = createServices({ auditWriter, providerAnalyticsRepository: repository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics?from=2026-05-15T00:00:00.000Z&to=2026-05-16T00:00:00.000Z&bucket=day`,
      cookies: { pine_connect_session: signedSessionCookie },
      headers: {
        'x-request-id': rawRequestId,
        authorization: rawToken,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      provider: {
        id: maskAuditProviderId(providerId),
        slug: 'swiggy',
      },
      environment: 'local',
    });
    expect(JSON.stringify(response.json())).not.toContain(providerId);
    expect(repository.getProviderAnalyticsSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        environment: 'local',
        bucket: 'day',
        retentionDays: 30,
        smallCountThreshold: 5,
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_accessed',
        actorUserId: developerUserId,
        targetType: 'provider_analytics',
        targetId: providerId,
        decision: 'allow',
        reason: 'provider_analytics_accessed',
        metadata: {
          providerId: maskAuditProviderId(providerId),
          providerSlug: 'swiggy',
          environment: 'local',
          bucket: 'day',
          windowDays: 1,
          reasonCode: 'provider_analytics_access_granted',
        },
      }),
    );
    const metadata = auditWriter.write.mock.calls[0]?.[0].metadata;
    expect(JSON.stringify(metadata)).not.toContain(rawRequestId);
    expect(JSON.stringify(metadata)).not.toContain(developerUserId);
    expect(JSON.stringify(metadata)).not.toContain(rawToken);
    expect(JSON.stringify(metadata)).not.toContain(rawEndpointUrl);
  });

  it('denies users without active provider memberships before repository access and audits safely', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ memberships: [], auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_provider_analytics_denied',
      reason: 'active_provider_membership_required',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_accessed',
        targetId: providerId,
        decision: 'deny',
        reason: 'active_provider_membership_required',
        metadata: {
          providerId: maskAuditProviderId(providerId),
          providerSlug: 'unknown',
          environment: 'local',
          bucket: 'day',
          windowDays: 7,
          reasonCode: 'active_provider_membership_required',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls[0]?.[0].metadata)).not.toContain(
      providerId,
    );
  });

  it('denies inactive or unowned providers before repository access and audits safely', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${otherProviderId}/analytics`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_provider_analytics_denied',
      reason: 'provider_membership_required',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_accessed',
        targetId: otherProviderId,
        decision: 'deny',
        reason: 'provider_membership_required',
        metadata: {
          providerId: maskAuditProviderId(otherProviderId),
          providerSlug: 'unknown',
          environment: 'local',
          bucket: 'day',
          windowDays: 7,
          reasonCode: 'provider_membership_required',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls[0]?.[0].metadata)).not.toContain(
      otherProviderId,
    );
  });

  it('rejects cross-environment analytics requests before repository access and audits safely', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics?environment=prod`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: 'developer_provider_analytics_invalid_request',
      message: 'Provider analytics can only be requested for the current API environment.',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_accessed',
        targetId: providerId,
        decision: 'deny',
        reason: 'provider_analytics_environment_mismatch',
        metadata: {
          providerId: maskAuditProviderId(providerId),
          providerSlug: 'unknown',
          environment: 'prod',
          bucket: 'day',
          windowDays: 7,
          reasonCode: 'provider_analytics_environment_mismatch',
        },
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls[0]?.[0].metadata)).not.toContain(
      providerId,
    );
  });

  it('clamps analytics range and bucket using config bounds', async () => {
    const repository = createProviderAnalyticsRepository();
    const services = createServices({ providerAnalyticsRepository: repository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics?from=2025-01-01T00:00:00.000Z&to=2026-05-16T00:00:00.000Z&bucket=hour`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    const input = vi.mocked(repository.getProviderAnalyticsSummary).mock.calls[0]?.[0];
    expect(input?.bucket).toBe('day');
    expect(input?.from.toISOString()).toBe('2026-05-09T00:00:00.000Z');
    expect(input?.to.toISOString()).toBe('2026-05-16T00:00:00.000Z');
    expect(input?.retentionDays).toBe(30);
    expect(input?.smallCountThreshold).toBe(5);
  });

  it('returns a safe disabled report response without repository access when exports are disabled', async () => {
    const services = createServices();
    const app = await buildApiApp(
      {
        ...config,
        providerAnalytics: {
          ...config.providerAnalytics,
          exportEnabled: false,
        },
      },
      { serviceFactory: () => services },
    );

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics/report`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'developer_provider_analytics_export_disabled',
      message: 'Provider analytics report export is disabled for this environment.',
      reason: 'provider_analytics_export_disabled',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(JSON.stringify(response.json())).not.toContain(providerId);
  });

  it('returns unavailable when disabled export audit write fails without leaking details', async () => {
    const auditWriter = {
      write: vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
        Promise.reject(new Error('database secret audit failure')),
      ),
    };
    const services = createServices({ auditWriter });
    const app = await buildApiApp(
      {
        ...config,
        providerAnalytics: {
          ...config.providerAnalytics,
          exportEnabled: false,
        },
      },
      { serviceFactory: () => services },
    );

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics/report`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'developer_provider_analytics_unavailable',
      message: 'Pine Connect could not load provider analytics. Try again shortly.',
    });
    expect(services.providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(JSON.stringify(response.json())).not.toContain('database secret audit failure');
    expect(JSON.stringify(response.json())).not.toContain(providerId);
  });

  it('writes safe export audit metadata and returns report JSON', async () => {
    const auditWriter = createAuditWriter();
    const repository = createProviderAnalyticsRepository(createSummary());
    const services = createServices({ auditWriter, providerAnalyticsRepository: repository });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/providers/${providerId}/analytics/report`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(createReport());
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.provider_analytics_exported',
        targetId: providerId,
        metadata: {
          providerId: maskAuditProviderId(providerId),
          providerSlug: 'swiggy',
          environment: 'local',
          bucket: 'day',
          windowDays: 7,
          reportKind: 'provider_analytics_summary',
          reasonCode: 'provider_analytics_export_granted',
        },
      }),
    );
    const metadata = auditWriter.write.mock.calls[0]?.[0].metadata;
    expect(JSON.stringify(metadata)).not.toContain(developerUserId);
    expect(JSON.stringify(metadata)).not.toContain(rawRequestId);
    expect(JSON.stringify(metadata)).not.toContain(rawToken);
    expect(JSON.stringify(metadata)).not.toContain(rawEndpointUrl);
  });
});
