import type { PineRole } from '@pine-connect/auth';
import {
  auditEventSchema,
  maskAuditProviderId,
  providerAnalyticsSummarySchema,
  type AuditEvent,
  type AuditEventWriter,
  type ProviderAnalyticsSummary,
} from '@pine-connect/audit';
import type { StoredCommercialProfile, StoredCommercialUsageReport } from '@pine-connect/db';
import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const signedSessionCookie = 'signed-session-cookie-value';
const commercialOperatorUserId = '11111111-1111-4111-8111-111111111111';
const pineAdminUserId = '12121212-1212-4121-8121-121212121212';
const endUserId = '13131313-1313-4131-8131-131313131313';
const organizationAdminUserId = '14141414-1414-4141-8141-141414141414';
const providerId = '22222222-2222-4222-8222-222222222222';
const reportId = '33333333-3333-4333-8333-333333333333';
const rawRequestId = 'req_commercial_raw_123';
const rawToken = 'Bearer eyJrawrawrawrawrawraw.rawrawraw.rawrawraw';
const rawPaymentCredential = 'FAKE_STRIPE_TEST_KEY_commercial_payment_credential_123456';
const DAY_MS = 24 * 60 * 60 * 1000;
const reportFixtureNow = Date.now();
const reportPeriodStart = new Date(reportFixtureNow - 14 * DAY_MS);
const reportPeriodEnd = new Date(reportFixtureNow - 7 * DAY_MS);

const config = {
  ...createApiTestConfig(),
  providerAnalytics: {
    retentionDays: 30,
    defaultBucket: 'day' as const,
    maxBuckets: 30,
    exportEnabled: true,
    smallCountThreshold: 5,
  },
};

type TestCommercialRepository = {
  readonly listProfiles: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['listProfiles']>
  >;
  readonly getProfile: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['getProfile']>
  >;
  readonly upsertProfile: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['upsertProfile']>
  >;
  readonly createUsageReport: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['createUsageReport']>
  >;
  readonly getUsageReport: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['getUsageReport']>
  >;
  readonly listUsageReports: ReturnType<
    typeof vi.fn<ApiServiceBundle['commercialReadinessRepository']['listUsageReports']>
  >;
};

type TestProviderAnalyticsRepository = ApiServiceBundle['providerAnalyticsRepository'];

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn<(event: AuditEvent) => Promise<void>>>;
} {
  return {
    write: vi.fn<(event: AuditEvent) => Promise<void>>((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createProfile(overrides: Partial<StoredCommercialProfile> = {}): StoredCommercialProfile {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    providerId,
    environment: 'local',
    planKey: 'growth',
    commercialStatus: 'active',
    billingAccountRef: 'acct.swiggy.local',
    billingContactRef: 'contact.ops.local',
    effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
    effectiveUntil: null,
    safeNotes: 'Aggregate reporting enabled for commercial operations.',
    createdByUserId: commercialOperatorUserId,
    updatedByUserId: commercialOperatorUserId,
    createdAt: new Date('2026-05-17T00:00:00.000Z'),
    updatedAt: new Date('2026-05-17T00:00:00.000Z'),
    ...overrides,
  };
}

function createSummary(
  overrides: Partial<ProviderAnalyticsSummary> = {},
): ProviderAnalyticsSummary {
  return providerAnalyticsSummarySchema.parse({
    provider: {
      id: maskAuditProviderId(providerId),
      slug: 'swiggy',
      displayName: 'Swiggy',
    },
    environment: 'local',
    window: {
      from: '2026-05-01T00:00:00.000Z',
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
      toolCallCount: 42,
      allowedCount: 40,
      deniedCount: 2,
      errorCount: 0,
      confirmationRequiredCount: 0,
      reconnectRequiredCount: 0,
      listingViewCount: 9,
      connectStartCount: 3,
      validationPassCount: 6,
      validationFailCount: 0,
    },
    latencyBands: {
      under250Ms: 20,
      under1000Ms: 22,
      under5000Ms: 0,
      over5000Ms: 0,
      unknown: 0,
    },
    denialReasons: [
      {
        category: 'permission_denied',
        count: 2,
        suppressed: false,
      },
    ],
    buckets: [
      {
        start: '2026-05-15T00:00:00.000Z',
        end: '2026-05-16T00:00:00.000Z',
        toolCallCount: 42,
        allowedCount: 40,
        deniedCount: 2,
        errorCount: 0,
        confirmationRequiredCount: 0,
        reconnectRequiredCount: 0,
        listingViewCount: 9,
        connectStartCount: 3,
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

function createReport(
  overrides: Partial<StoredCommercialUsageReport> = {},
): StoredCommercialUsageReport {
  const summary = createSummary();
  const { suppressed: _totalsSuppressed, ...totals } = summary.totals;
  const { suppressed: _latencySuppressed, ...latencyBands } = summary.latencyBands;
  return {
    id: reportId,
    providerId,
    environment: 'local',
    periodStart: new Date('2026-05-01T00:00:00.000Z'),
    periodEnd: new Date('2026-05-16T00:00:00.000Z'),
    reportKind: 'provider_usage_summary',
    format: 'json',
    artifact: {
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      provider: summary.provider,
      environment: summary.environment,
      generatedAt: summary.generatedAt,
      window: summary.window,
      privacy: summary.privacy,
      freshness: summary.freshness,
      totals,
      latencyBands,
      denialReasons: summary.denialReasons,
      buckets: summary.buckets,
      validationHealth: summary.validationHealth,
    },
    generatedByUserId: commercialOperatorUserId,
    generatedAt: new Date('2026-05-16T00:00:00.000Z'),
    createdAt: new Date('2026-05-16T00:00:00.000Z'),
    ...overrides,
  };
}

function createCommercialRepository(
  overrides: Partial<TestCommercialRepository> = {},
): TestCommercialRepository {
  return {
    listProfiles: vi.fn(() => Promise.resolve([createProfile()])),
    getProfile: vi.fn(() => Promise.resolve(createProfile())),
    upsertProfile: vi.fn(() => Promise.resolve(createProfile())),
    createUsageReport: vi.fn((input: object) =>
      Promise.resolve(
        createReport({
          ...(input as Partial<StoredCommercialUsageReport>),
        }),
      ),
    ),
    getUsageReport: vi.fn(() => Promise.resolve(createReport())),
    listUsageReports: vi.fn(() => Promise.resolve([createReport()])),
    ...overrides,
  };
}

function createProviderAnalyticsRepository(
  summary = createSummary(),
): TestProviderAnalyticsRepository {
  return {
    getProviderAnalyticsSummary: vi.fn(() => Promise.resolve(summary)),
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly auditWriter?: ReturnType<typeof createAuditWriter>;
    readonly commercialReadinessRepository?: TestCommercialRepository;
    readonly providerAnalyticsRepository?: TestProviderAnalyticsRepository;
  } = {},
): ApiLegacyServiceBundle & {
  readonly commercialReadinessRepository: TestCommercialRepository;
  readonly providerAnalyticsRepository: TestProviderAnalyticsRepository;
  readonly auditWriter: ReturnType<typeof createAuditWriter>;
} {
  const roles = overrides.roles ?? (['pine_commercial_operator'] satisfies PineRole[]);
  const userId = roles.includes('pine_admin')
    ? pineAdminUserId
    : roles.includes('end_user')
      ? endUserId
      : roles.includes('organization_admin')
        ? organizationAdminUserId
        : commercialOperatorUserId;
  const auditWriter = overrides.auditWriter ?? createAuditWriter();

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-17T00:00:00.000Z');
          return Promise.resolve({
            id: '55555555-5555-4555-8555-555555555555',
            userId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: userId,
              authProvider: 'keycloak' as const,
              authSubject: 'keycloak|commercial',
              email: 'commercial@example.test',
              displayName: 'Commercial User',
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
    auditWriter,
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    commercialReadinessRepository:
      overrides.commercialReadinessRepository ?? createCommercialRepository(),
    providerAnalyticsRepository:
      overrides.providerAnalyticsRepository ?? createProviderAnalyticsRepository(),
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

async function requestWithAdminSession(
  services: ReturnType<typeof createServices>,
  request: {
    readonly method: 'GET' | 'POST' | 'PUT';
    readonly url: string;
    readonly payload?: object;
    readonly cookies?: Record<string, string>;
    readonly headers?: Record<string, string>;
  },
) {
  const app = await buildApiApp(config, { serviceFactory: () => services });

  return app.inject({
    ...request,
    cookies: { ...request.cookies, pine_connect_session: signedSessionCookie },
  });
}

function createLogCaptureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });

  return {
    stream,
    output: () => chunks.join(''),
  };
}

function validProfilePayload() {
  return {
    environment: 'local',
    planKey: 'growth',
    commercialStatus: 'active',
    billingAccountRef: 'acct.swiggy.local',
    billingContactRef: 'contact.ops.local',
    effectiveFrom: '2026-05-01T00:00:00.000Z',
    effectiveUntil: null,
    safeNotes: 'Aggregate reporting enabled for commercial operations.',
  };
}

function validReportPayload() {
  return {
    environment: 'local',
    periodStart: reportPeriodStart.toISOString(),
    periodEnd: reportPeriodEnd.toISOString(),
    reportKind: 'provider_usage_summary',
    format: 'json',
    bucket: 'day',
  };
}

function responseText(response: { readonly body: string }): string {
  return response.body;
}

describe('admin commercial routes', () => {
  it('requires authentication before commercial repository access', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/commercial/profiles?environment=local',
    });

    expect(response.statusCode).toBe(401);
    expect(services.commercialReadinessRepository.listProfiles).not.toHaveBeenCalled();
  });

  it('checks authentication before commercial input validation', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PUT',
      url: '/admin/commercial/providers/not-a-uuid/profile',
      payload: {
        environment: 'not-an-environment',
        billingAccountRef: rawPaymentCredential,
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: 'authentication_required' });
    expect(responseText(response)).not.toContain(rawPaymentCredential);
    expect(services.commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
  });

  it('denies unauthorized profile mutations and writes safe audit metadata', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ roles: ['end_user'], auditWriter });

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: validProfilePayload(),
      headers: {
        'x-request-id': rawRequestId,
        authorization: rawToken,
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'commercial_forbidden',
      reason: 'commercial_access_denied',
    });
    expect(services.commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.provider_profile_access_denied',
        actorUserId: endUserId,
        targetType: 'commercial_provider_profile',
        targetId: providerId,
        decision: 'deny',
        reason: 'commercial_access_denied',
        metadata: {
          providerId,
          providerSlug: 'unknown',
          environment: 'local',
          decision: 'deny',
          reasonCode: 'commercial_access_denied',
        },
      }),
    );
    const metadata = auditWriter.write.mock.calls[0]?.[0].metadata;
    expect(JSON.stringify(metadata)).not.toContain(endUserId);
    expect(JSON.stringify(metadata)).not.toContain(rawRequestId);
    expect(JSON.stringify(metadata)).not.toContain(rawToken);
  });

  it('denies unauthorized commercial profile lists and writes safe audit metadata', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ roles: ['organization_admin'], auditWriter });

    const response = await requestWithAdminSession(services, {
      method: 'GET',
      url: '/admin/commercial/profiles?environment=local',
      headers: {
        'x-request-id': rawRequestId,
        authorization: rawToken,
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'commercial_forbidden',
      reason: 'commercial_access_denied',
    });
    expect(services.commercialReadinessRepository.listProfiles).not.toHaveBeenCalled();
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.provider_profile_access_denied',
        actorUserId: organizationAdminUserId,
        targetType: 'commercial_provider_profile',
        targetId: null,
        decision: 'deny',
        reason: 'commercial_access_denied',
        metadata: {
          providerId: '00000000-0000-4000-8000-000000000000',
          providerSlug: 'profile-list',
          environment: 'local',
          decision: 'deny',
          reasonCode: 'commercial_access_denied',
        },
      }),
    );
    const metadata = auditWriter.write.mock.calls[0]?.[0].metadata;
    expect(JSON.stringify(metadata)).not.toContain(organizationAdminUserId);
    expect(JSON.stringify(metadata)).not.toContain(rawRequestId);
    expect(JSON.stringify(metadata)).not.toContain(rawToken);
  });

  it('rejects unsafe commercial safe notes before repository access', async () => {
    const services = createServices();

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: {
        ...validProfilePayload(),
        safeNotes: `Approved by userId=${commercialOperatorUserId}`,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_commercial_request',
      message: 'Pine Connect could not validate that commercial request.',
    });
    expect(responseText(response)).not.toContain(commercialOperatorUserId);
    expect(services.commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
  });

  it('uses the configured environment for denied commercial audit events', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ roles: ['end_user'], auditWriter });

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: {
        ...validProfilePayload(),
        environment: 'prod',
      },
    });

    expect(response.statusCode).toBe(403);
    const deniedAuditEvent = auditWriter.write.mock.calls[0]?.[0];
    expect(deniedAuditEvent).toMatchObject({ environment: 'local' });
    expect(deniedAuditEvent?.metadata).toMatchObject({ environment: 'local' });
  });

  it('does not log raw user IDs when admin-session access is denied', async () => {
    const logs = createLogCaptureStream();
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      {
        serviceFactory: () => services,
        loggerStream: logs.stream,
      },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/admin/commercial/profiles?environment=local',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(logs.output()).toContain('insufficient_admin_role');
    expect(logs.output()).not.toContain(endUserId);
    await app.close();
  });

  it('allows pine_commercial_operator to upsert safe commercial profiles', async () => {
    const auditWriter = createAuditWriter();
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({ auditWriter, commercialReadinessRepository });

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: validProfilePayload(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      profile: {
        id: '44444444-4444-4444-8444-444444444444',
        providerId,
        environment: 'local',
        planKey: 'growth',
        commercialStatus: 'active',
        billingAccountRef: 'acct.swiggy.local',
        billingContactRef: 'contact.ops.local',
        effectiveFrom: '2026-05-01T00:00:00.000Z',
        effectiveUntil: null,
        safeNotes: 'Aggregate reporting enabled for commercial operations.',
        createdAt: '2026-05-17T00:00:00.000Z',
        updatedAt: '2026-05-17T00:00:00.000Z',
      },
    });
    expect(commercialReadinessRepository.upsertProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        environment: 'local',
        planKey: 'growth',
        commercialStatus: 'active',
        actorUserId: commercialOperatorUserId,
      }),
    );
    expect(responseText(response)).not.toContain(commercialOperatorUserId);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.provider_profile_updated',
        actorUserId: commercialOperatorUserId,
        targetId: providerId,
        decision: 'allow',
        reason: 'commercial_provider_profile_updated',
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls[0]?.[0].metadata)).not.toContain(
      commercialOperatorUserId,
    );
  });

  it('writes profile mutation audit before persistence and returns safely when persistence fails', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({
      auditWriter,
      commercialReadinessRepository: createCommercialRepository({
        upsertProfile: vi.fn(() =>
          Promise.reject(new Error(`database failed with ${rawPaymentCredential}`)),
        ),
      }),
    });

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: validProfilePayload(),
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'commercial_unavailable',
      message: 'Pine Connect could not complete that commercial request right now.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.provider_profile_updated',
        decision: 'allow',
      }),
    );
    expect(responseText(response)).not.toContain(rawPaymentCredential);
  });

  it('does not persist commercial profile changes when audit storage fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable'));
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({
      auditWriter,
      commercialReadinessRepository,
    });

    const response = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: validProfilePayload(),
    });

    expect(response.statusCode).toBe(503);
    expect(commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
  });

  it('allows pine_admin to read profiles but denies profile mutation', async () => {
    const auditWriter = createAuditWriter();
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({
      roles: ['pine_admin'],
      auditWriter,
      commercialReadinessRepository,
    });

    const readResponse = await requestWithAdminSession(services, {
      method: 'GET',
      url: `/admin/commercial/providers/${providerId}/profile?environment=local`,
    });

    expect(readResponse.statusCode).toBe(200);
    expect(readResponse.json()).toMatchObject({
      profile: {
        providerId,
        environment: 'local',
        planKey: 'growth',
      },
    });

    const mutateResponse = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: validProfilePayload(),
    });

    expect(mutateResponse.statusCode).toBe(403);
    expect(mutateResponse.json()).toMatchObject({
      error: 'commercial_forbidden',
      reason: 'commercial_access_denied',
    });
    expect(commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
  });

  it('generates usage reports from safe aggregate provider analytics', async () => {
    const auditWriter = createAuditWriter();
    const commercialReadinessRepository = createCommercialRepository();
    const providerAnalyticsRepository = createProviderAnalyticsRepository();
    const services = createServices({
      auditWriter,
      commercialReadinessRepository,
      providerAnalyticsRepository,
    });

    const response = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: validReportPayload(),
    });

    expect(response.statusCode).toBe(201);
    expect(providerAnalyticsRepository.getProviderAnalyticsSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId,
        environment: 'local',
        from: reportPeriodStart,
        to: reportPeriodEnd,
        bucket: 'day',
        retentionDays: 30,
        smallCountThreshold: 5,
      }),
    );
    const reportCreateInput = commercialReadinessRepository.createUsageReport.mock.calls[0]?.[0];
    expect(reportCreateInput).toMatchObject({
      providerId,
      environment: 'local',
      reportKind: 'provider_usage_summary',
      format: 'json',
      generatedByUserId: commercialOperatorUserId,
    });
    expect(reportCreateInput?.artifact).toMatchObject({
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      provider: {
        id: maskAuditProviderId(providerId),
        slug: 'swiggy',
        displayName: 'Swiggy',
      },
    });
    expect(reportCreateInput?.artifact.totals).toMatchObject({
      toolCallCount: 42,
    });
    expect(responseText(response)).not.toContain(commercialOperatorUserId);
    expect(responseText(response)).not.toContain(rawPaymentCredential);
    const generatedAuditEvent = auditWriter.write.mock.calls[0]?.[0];
    expect(generatedAuditEvent).toEqual(
      expect.objectContaining({
        eventType: 'commercial.usage_report_generated',
        actorUserId: commercialOperatorUserId,
        targetType: 'commercial_usage_report',
        targetId: reportCreateInput?.id,
        decision: 'allow',
        reason: 'commercial_usage_report_generated',
      }),
    );
    expect(response.json()).toMatchObject({
      report: {
        id: reportCreateInput?.id,
      },
    });
  });

  it('does not persist usage reports when audit storage fails', async () => {
    const auditWriter = createAuditWriter();
    auditWriter.write.mockRejectedValueOnce(new Error('audit unavailable'));
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({
      auditWriter,
      commercialReadinessRepository,
    });

    const response = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: validReportPayload(),
    });

    expect(response.statusCode).toBe(503);
    expect(commercialReadinessRepository.createUsageReport).not.toHaveBeenCalled();
  });

  it('reads reports without exposing raw user IDs or payment credentials and audits export', async () => {
    const auditWriter = createAuditWriter();
    const commercialReadinessRepository = createCommercialRepository({
      getUsageReport: vi.fn(() =>
        Promise.resolve(
          createReport({
            generatedByUserId: '99999999-9999-4999-8999-999999999999',
          }),
        ),
      ),
    });
    const services = createServices({
      roles: ['pine_admin'],
      auditWriter,
      commercialReadinessRepository,
    });

    const response = await requestWithAdminSession(services, {
      method: 'GET',
      url: `/admin/commercial/usage-reports/${reportId}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      report: {
        id: reportId,
        providerId,
        environment: 'local',
        reportKind: 'provider_usage_summary',
        artifact: {
          containsUserLevelData: false,
          containsRawPayloads: false,
          containsSecrets: false,
          containsPaymentCredentials: false,
        },
      },
    });
    expect(responseText(response)).not.toContain('generatedByUserId');
    expect(responseText(response)).not.toContain('99999999-9999-4999-8999-999999999999');
    expect(responseText(response)).not.toContain(rawPaymentCredential);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.usage_report_exported',
        actorUserId: pineAdminUserId,
        targetType: 'commercial_usage_report',
        targetId: reportId,
        decision: 'allow',
        reason: 'commercial_usage_report_exported',
      }),
    );
  });

  it('does not read or audit usage reports from another environment', async () => {
    const auditWriter = createAuditWriter();
    const commercialReadinessRepository = createCommercialRepository({
      getUsageReport: vi.fn(() =>
        Promise.resolve(
          createReport({
            environment: 'prod',
          }),
        ),
      ),
    });
    const services = createServices({
      roles: ['pine_admin'],
      auditWriter,
      commercialReadinessRepository,
    });

    const response = await requestWithAdminSession(services, {
      method: 'GET',
      url: `/admin/commercial/usage-reports/${reportId}`,
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'commercial_usage_report_not_found',
      message: 'Pine Connect could not find that commercial usage report.',
    });
    expect(auditWriter.write).not.toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'commercial.usage_report_exported',
      }),
    );
  });

  it('rejects commercial report periods outside retention or in the future', async () => {
    const providerAnalyticsRepository = createProviderAnalyticsRepository();
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({
      providerAnalyticsRepository,
      commercialReadinessRepository,
    });

    const oldPeriodResponse = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: {
        ...validReportPayload(),
        periodStart: '2026-01-01T00:00:00.000Z',
        periodEnd: '2026-01-02T00:00:00.000Z',
      },
    });
    const futurePeriodResponse = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: {
        ...validReportPayload(),
        periodStart: '2027-01-01T00:00:00.000Z',
        periodEnd: '2027-01-02T00:00:00.000Z',
      },
    });

    expect(oldPeriodResponse.statusCode).toBe(400);
    expect(futurePeriodResponse.statusCode).toBe(400);
    expect(oldPeriodResponse.json()).toEqual({
      error: 'invalid_commercial_request',
      message: 'Pine Connect could not validate that commercial request.',
    });
    expect(futurePeriodResponse.json()).toEqual({
      error: 'invalid_commercial_request',
      message: 'Pine Connect could not validate that commercial request.',
    });
    expect(providerAnalyticsRepository.getProviderAnalyticsSummary).not.toHaveBeenCalled();
    expect(commercialReadinessRepository.createUsageReport).not.toHaveBeenCalled();
  });

  it('returns safe validation errors for invalid periods and unsafe billing references', async () => {
    const commercialReadinessRepository = createCommercialRepository();
    const services = createServices({ commercialReadinessRepository });

    const invalidPeriodResponse = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: {
        ...validReportPayload(),
        periodStart: '2026-05-16T00:00:00.000Z',
        periodEnd: '2026-05-01T00:00:00.000Z',
      },
    });
    const unsafeBillingResponse = await requestWithAdminSession(services, {
      method: 'PUT',
      url: `/admin/commercial/providers/${providerId}/profile`,
      payload: {
        ...validProfilePayload(),
        billingAccountRef: rawPaymentCredential,
      },
    });

    expect(invalidPeriodResponse.statusCode).toBe(400);
    expect(invalidPeriodResponse.json()).toEqual({
      error: 'invalid_commercial_request',
      message: 'Pine Connect could not validate that commercial request.',
    });
    expect(unsafeBillingResponse.statusCode).toBe(400);
    expect(unsafeBillingResponse.json()).toEqual({
      error: 'invalid_commercial_request',
      message: 'Pine Connect could not validate that commercial request.',
    });
    expect(responseText(invalidPeriodResponse)).not.toContain(providerId);
    expect(responseText(unsafeBillingResponse)).not.toContain(rawPaymentCredential);
    expect(commercialReadinessRepository.createUsageReport).not.toHaveBeenCalled();
    expect(commercialReadinessRepository.upsertProfile).not.toHaveBeenCalled();
  });

  it('returns a safe unavailable response when report generation repositories fail', async () => {
    const providerAnalyticsRepository = {
      getProviderAnalyticsSummary: vi.fn(() =>
        Promise.reject(new Error(`database failed with ${rawPaymentCredential}`)),
      ),
    };
    const services = createServices({ providerAnalyticsRepository });

    const response = await requestWithAdminSession(services, {
      method: 'POST',
      url: `/admin/commercial/providers/${providerId}/usage-reports`,
      payload: validReportPayload(),
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'commercial_unavailable',
      message: 'Pine Connect could not complete that commercial request right now.',
    });
    expect(responseText(response)).not.toContain(rawPaymentCredential);
    expect(responseText(response)).not.toContain('database failed');
  });
});
