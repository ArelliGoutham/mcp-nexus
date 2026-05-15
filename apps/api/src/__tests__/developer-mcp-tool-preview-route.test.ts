/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/unbound-method -- Route tests assert directly on JSON payloads and Vitest mock call state on service object methods. */
import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  McpEndpointValidationRunStatus,
  StoredMcpEndpointValidationRun,
  StoredMcpServerSubmission,
  StoredMcpToolPreviewRun,
  StoredMcpToolPreviewSuggestion,
  StoredProviderDeveloperMembership,
} from '@pine-connect/db';
import type { ProviderMcpClient } from '@pine-connect/router';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig({
  endpointValidation: {
    staleAfterSeconds: 8640000,
  },
  toolPreview: {
    maxToolsPerRun: 10,
    maxDescriptionChars: 280,
    maxSchemaBytes: 4096,
    maxDeveloperNotesChars: 500,
    allowLowerEnvironmentPreviewWithoutValidation: true,
  },
});
const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const submissionId = '33333333-3333-4333-8333-333333333333';
const endpointId = '66666666-6666-4666-8666-666666666666';
const validationRunId = '77777777-7777-4777-8777-777777777777';
const previewRunId = '99999999-9999-4999-8999-999999999999';
const previewItemId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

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
      authType: 'none',
      hasAuthConfigRef: false,
      hasAuthMetadata: false,
      hasAuthSecret: false,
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

const passedValidationRun = {
  id: validationRunId,
  serverSubmissionId: submissionId,
  endpointSubmissionId: endpointId,
  providerId,
  requestedByUserId: developerUserId,
  requestId: 'req-validation',
  queueJobId: null,
  status: 'passed',
  environment: 'dev',
  transport: 'streamable_http',
  authType: 'none',
  endpointHost: 'dev.swiggy.example',
  endpointPath: '/mcp',
  safeSummary: 'Endpoint validation passed.',
  safeFailureCode: null,
  safeFailureMessage: null,
  attemptCount: 1,
  durationMs: 42,
  startedAt: new Date('2026-05-14T00:02:00.000Z'),
  completedAt: new Date('2026-05-14T00:02:01.000Z'),
  createdAt: new Date('2026-05-14T00:02:00.000Z'),
  updatedAt: new Date('2026-05-14T00:02:01.000Z'),
  checks: [],
} as const satisfies StoredMcpEndpointValidationRun;

const runningPreviewRun = {
  id: previewRunId,
  serverSubmissionId: submissionId,
  endpointSubmissionId: endpointId,
  validationRunId,
  providerId,
  requestedByUserId: developerUserId,
  requestId: 'req-preview',
  status: 'running',
  environment: 'dev',
  safeFailureCode: null,
  safeFailureMessage: null,
  toolCount: 0,
  createdAt: new Date('2026-05-14T00:03:00.000Z'),
  updatedAt: new Date('2026-05-14T00:03:00.000Z'),
  completedAt: null,
  importedAt: null,
  importedByUserId: null,
  items: [],
} as const satisfies StoredMcpToolPreviewRun;

const completedPreviewRun = {
  ...runningPreviewRun,
  status: 'completed',
  toolCount: 1,
  completedAt: new Date('2026-05-14T00:03:01.000Z'),
  items: [
    {
      id: previewItemId,
      previewRunId,
      nativeName: 'search_products',
      wireName: 'swiggy_checkout__search_products',
      displayName: 'Search products',
      description: 'Search available products.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      outputSchema: {},
      schemaFingerprint: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      maskingStatus: 'clean',
      safeWarnings: [],
      createdAt: new Date('2026-05-14T00:03:01.000Z'),
      updatedAt: new Date('2026-05-14T00:03:01.000Z'),
      suggestion: null,
    },
  ],
} as const satisfies StoredMcpToolPreviewRun;

const updatedSuggestion = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  previewItemId,
  suggestedDisplayName: 'Search catalog',
  suggestedDescription: 'Read-only catalog search.',
  suggestedCategorySlug: 'commerce',
  suggestedRiskLevel: 'low',
  suggestedDefaultPermission: 'allow_after_connection',
  developerNotes: 'No checkout side effects.',
  updatedByUserId: developerUserId,
  createdAt: new Date('2026-05-14T00:04:00.000Z'),
  updatedAt: new Date('2026-05-14T00:04:01.000Z'),
} as const satisfies StoredMcpToolPreviewSuggestion;

type McpServerSubmissionRepository = ApiServiceBundle['mcpServerSubmissionRepository'];
type McpEndpointValidationRepository =
  ApiServiceBundle['mcpEndpointValidationRepository'];
type McpToolPreviewRepository = ApiServiceBundle['mcpToolPreviewRepository'];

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
    readonly mcpToolPreviewRepository?: McpToolPreviewRepository;
    readonly providerMcpClient?: ProviderMcpClient;
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpServerSubmissionRepository: McpServerSubmissionRepository;
  readonly mcpEndpointValidationRepository: McpEndpointValidationRepository;
  readonly mcpToolPreviewRepository: McpToolPreviewRepository;
  readonly providerMcpClient: ProviderMcpClient;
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
    mcpToolPreviewRepository:
      overrides.mcpToolPreviewRepository ?? createMcpToolPreviewRepository(),
    mcpEndpointValidationQueue: createMcpEndpointValidationQueue(),
    providerMcpClient: overrides.providerMcpClient ?? createProviderMcpClient(),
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
    createQueuedRun: vi.fn(),
    listForDeveloperSubmission: vi.fn(),
    listForAdminSubmission: vi.fn(),
    claimQueuedRun: vi.fn(),
    writeCheckResult: vi.fn(),
    completeRun: vi.fn<McpEndpointValidationRepository['completeRun']>((input) =>
      Promise.resolve({
        ...passedValidationRun,
        status: input.status as McpEndpointValidationRunStatus,
      }),
    ),
    findBackendTargetByRunId: vi.fn(),
    findLatestByEndpointSubmissionId:
      vi.fn<McpEndpointValidationRepository['findLatestByEndpointSubmissionId']>(() =>
        Promise.resolve(passedValidationRun),
      ),
    ...overrides,
  };
}

function createMcpToolPreviewRepository(
  overrides: Partial<McpToolPreviewRepository> = {},
): McpToolPreviewRepository {
  return {
    createRun: vi.fn<McpToolPreviewRepository['createRun']>(() =>
      Promise.resolve(runningPreviewRun),
    ),
    completeRunWithItems: vi.fn<McpToolPreviewRepository['completeRunWithItems']>(() =>
      Promise.resolve(completedPreviewRun),
    ),
    listForDeveloperSubmission: vi.fn<McpToolPreviewRepository['listForDeveloperSubmission']>(
      () => Promise.resolve([completedPreviewRun]),
    ),
    listForAdminSubmission: vi.fn(),
    upsertSuggestionForDeveloper: vi.fn<McpToolPreviewRepository['upsertSuggestionForDeveloper']>(
      () => Promise.resolve(updatedSuggestion),
    ),
    markImported: vi.fn(),
    findBackendTargetByEndpointSubmissionId:
      vi.fn<McpToolPreviewRepository['findBackendTargetByEndpointSubmissionId']>(() =>
        Promise.resolve({
          serverSubmissionId: submissionId,
          endpointSubmissionId: endpointId,
          providerId,
          providerSlug: 'swiggy',
          mcpServerSlug: 'checkout',
          environment: 'dev',
          endpointUrl: 'https://dev.swiggy.example/mcp',
          transport: 'streamable_http',
          authType: 'none',
          authConfigRef: null,
          authMetadata: {},
        }),
      ),
    findImportTargetForAdminRun: vi.fn<McpToolPreviewRepository['findImportTargetForAdminRun']>(
      () => Promise.resolve(null),
    ),
    ...overrides,
  };
}

function createProviderMcpClient(overrides: Partial<ProviderMcpClient> = {}): ProviderMcpClient {
  return {
    callTool: vi.fn(),
    listTools: vi.fn<NonNullable<ProviderMcpClient['listTools']>>(() =>
      Promise.resolve({
        ok: true,
        tools: [
          {
            name: 'search_products',
            title: 'Search products',
            description: 'Search available products.',
            inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          },
        ],
      }),
    ),
    ...overrides,
  };
}

function createMcpEndpointValidationQueue(): ApiServiceBundle['mcpEndpointValidationQueue'] {
  return {
    enqueue: vi.fn(),
    close: vi.fn(),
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

describe('developer MCP tool preview routes', () => {
  it('requires an authenticated Pine Connect session before preview access', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/mcp-server-submissions/${submissionId}/tool-previews`,
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: 'unauthenticated' });
    expect(services.mcpToolPreviewRepository.listForDeveloperSubmission).not.toHaveBeenCalled();
  });

  it('lists safe preview runs for an owned MCP server submission', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/mcp-server-submissions/${submissionId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      previewRuns: [toPreviewRunJson(completedPreviewRun)],
    });
    expect(services.mcpToolPreviewRepository.listForDeveloperSubmission).toHaveBeenCalledWith({
      submissionId,
      userId: developerUserId,
    });
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
    expect(response.body).not.toContain('authConfigRef');
  });

  it('does not list preview runs for an unowned MCP server submission', async () => {
    const services = createServices({
      memberships: [
        {
          ...activeMembership,
          providerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          providerSlug: 'other-provider',
        },
      ],
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/mcp-server-submissions/${submissionId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(404);
    expect(services.mcpToolPreviewRepository.listForDeveloperSubmission).not.toHaveBeenCalled();
  });

  it('creates a preview run from a fresh passed validation without leaking backend target details', async () => {
    const auditWriter = createAuditWriter();
    const providerMcpClient = createProviderMcpClient();
    const services = createServices({ auditWriter, providerMcpClient });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      previewRun: toPreviewRunJson(completedPreviewRun),
    });
    expect(providerMcpClient.listTools).toHaveBeenCalledWith({
      endpointUrl: 'https://dev.swiggy.example/mcp',
      requestId: expect.any(String),
      providerToken: null,
    });
    expect(services.mcpToolPreviewRepository.createRun).toHaveBeenCalledWith({
      serverSubmissionId: submissionId,
      endpointSubmissionId: endpointId,
      validationRunId,
      requestedByUserId: developerUserId,
      requestId: expect.any(String),
    });
    expect(services.mcpToolPreviewRepository.completeRunWithItems).toHaveBeenCalledWith(
      expect.objectContaining({
        previewRunId,
        status: 'completed',
        safeFailureCode: null,
        safeFailureMessage: null,
      }),
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.mcp_tool_preview_requested',
        actorUserId: developerUserId,
        targetType: 'mcp_tool_preview_run',
        targetId: previewRunId,
        decision: 'allow',
        reason: 'mcp_tool_preview_requested',
      }),
    );
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'https://dev.swiggy.example/mcp',
    );
  });

  it('denies preview requests from non-developer users', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'provider_developer_role_required',
    });
    expect(services.mcpToolPreviewRepository.createRun).not.toHaveBeenCalled();
  });

  it('denies preview requests without an active provider developer membership', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter, memberships: [] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'active_provider_membership_required',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.mcp_tool_preview_access_denied',
        actorUserId: developerUserId,
        decision: 'deny',
        reason: 'active_provider_membership_required',
      }),
    );
    expect(services.mcpToolPreviewRepository.createRun).not.toHaveBeenCalled();
  });

  it('requires a fresh passed validation outside local bypass mode', async () => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
      }),
    });
    const app = await buildApiApp(
      createApiTestConfig({
        environment: 'uat',
        toolPreview: {
          ...config.toolPreview,
          allowLowerEnvironmentPreviewWithoutValidation: false,
        },
      }),
      { serviceFactory: () => services },
    );

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'fresh_passed_validation_required',
    });
    expect(services.providerMcpClient.listTools).not.toHaveBeenCalled();
  });

  it.each([
    ['failed validation', { ...passedValidationRun, status: 'failed' as const }],
    ['blocked validation', { ...passedValidationRun, status: 'blocked' as const }],
    ['running validation', { ...passedValidationRun, status: 'running' as const }],
    ['queued validation', { ...passedValidationRun, status: 'queued' as const }],
    [
      'stale validation',
      {
        ...passedValidationRun,
        completedAt: new Date('2026-05-14T00:02:01.000Z'),
        updatedAt: new Date('2026-05-14T00:02:01.000Z'),
      },
    ],
  ])('denies preview requests with %s', async (_caseName, validationRun) => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() =>
          Promise.resolve(validationRun as StoredMcpEndpointValidationRun),
        ),
      }),
    });
    const app = await buildApiApp(
      createApiTestConfig({
        environment: 'uat',
        endpointValidation: { staleAfterSeconds: 1 },
        toolPreview: {
          ...config.toolPreview,
          allowLowerEnvironmentPreviewWithoutValidation: false,
        },
      }),
      { serviceFactory: () => services },
    );

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'fresh_passed_validation_required',
    });
    expect(services.providerMcpClient.listTools).not.toHaveBeenCalled();
    expect(services.mcpToolPreviewRepository.createRun).not.toHaveBeenCalled();
  });

  it('allows lower-environment local previews without validation only when config permits it', async () => {
    const services = createServices({
      mcpEndpointValidationRepository: createMcpEndpointValidationRepository({
        findLatestByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(201);
    expect(services.providerMcpClient.listTools).toHaveBeenCalled();
    expect(services.mcpToolPreviewRepository.createRun).toHaveBeenCalledWith({
      serverSubmissionId: submissionId,
      endpointSubmissionId: endpointId,
      validationRunId: null,
      requestedByUserId: developerUserId,
      requestId: expect.any(String),
    });
  });

  it('persists safe failure details when provider tools/list fails', async () => {
    const services = createServices({
      providerMcpClient: createProviderMcpClient({
        listTools: vi.fn<NonNullable<ProviderMcpClient['listTools']>>(() =>
          Promise.resolve({
            ok: false as const,
            error: {
              code: 'provider_network_error',
              message: 'Provider MCP endpoint could not be reached.',
              retryable: true,
              attempts: 2,
            },
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/developer/mcp-server-submissions/${submissionId}/endpoints/${endpointId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      error: 'mcp_tool_preview_unavailable',
    });
    expect(services.mcpToolPreviewRepository.completeRunWithItems).toHaveBeenCalledWith({
      previewRunId,
      status: 'failed',
      safeFailureCode: 'provider_network_error',
      safeFailureMessage: 'Provider MCP endpoint could not be reached.',
      items: [],
    });
    expect(response.body).not.toContain('https://dev.swiggy.example/mcp');
  });

  it('updates advisory suggestions for an owned preview item without leaking notes into audit metadata', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/tool-preview-items/${previewItemId}/suggestion`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        suggestedDisplayName: 'Search catalog',
        suggestedDescription: 'Read-only catalog search.',
        suggestedCategorySlug: 'commerce',
        suggestedRiskLevel: 'low',
        suggestedDefaultPermission: 'allow_after_connection',
        developerNotes: 'No checkout side effects.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      suggestion: toSuggestionJson(updatedSuggestion),
    });
    expect(services.mcpToolPreviewRepository.upsertSuggestionForDeveloper).toHaveBeenCalledWith({
      previewItemId,
      userId: developerUserId,
      suggestedDisplayName: 'Search catalog',
      suggestedDescription: 'Read-only catalog search.',
      suggestedCategorySlug: 'commerce',
      suggestedRiskLevel: 'low',
      suggestedDefaultPermission: 'allow_after_connection',
      developerNotes: 'No checkout side effects.',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'developer.mcp_tool_preview_suggestion_updated',
        actorUserId: developerUserId,
        targetType: 'mcp_tool_preview_item',
        targetId: previewItemId,
        decision: 'allow',
        reason: 'mcp_tool_preview_suggestion_updated',
        metadata: expect.objectContaining({
          changedFields: [
            'suggestedDisplayName',
            'suggestedDescription',
            'suggestedCategorySlug',
            'suggestedRiskLevel',
            'suggestedDefaultPermission',
            'developerNotes',
          ],
        }),
      }),
    );
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toContain(
      'No checkout side effects.',
    );
  });

  it('denies suggestion updates for unowned preview items', async () => {
    const services = createServices({
      mcpToolPreviewRepository: createMcpToolPreviewRepository({
        upsertSuggestionForDeveloper: vi.fn(() =>
          Promise.reject(new Error('Preview item is not owned by the developer.')),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/tool-preview-items/${previewItemId}/suggestion`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        suggestedRiskLevel: 'medium',
        suggestedDefaultPermission: 'deny',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'preview_item_not_owned_or_editable',
    });
  });

  it('denies suggestion updates after the MCP server submission is terminal', async () => {
    const services = createServices({
      mcpToolPreviewRepository: createMcpToolPreviewRepository({
        upsertSuggestionForDeveloper: vi.fn(() =>
          Promise.reject(new Error('Preview item is not editable.')),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/tool-preview-items/${previewItemId}/suggestion`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        suggestedRiskLevel: 'medium',
        suggestedDefaultPermission: 'deny',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'preview_item_not_owned_or_editable',
    });
  });

  it('rejects invalid suggestion enum values safely', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/developer/tool-preview-items/${previewItemId}/suggestion`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        suggestedRiskLevel: 'critical',
        suggestedDefaultPermission: 'always_allow',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.body).not.toMatch(/critical|always_allow|developerNotes/iu);
    expect(services.mcpToolPreviewRepository.upsertSuggestionForDeveloper).not.toHaveBeenCalled();
  });
});

function toPreviewRunJson(run: StoredMcpToolPreviewRun) {
  return {
    ...run,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    completedAt: run.completedAt?.toISOString() ?? null,
    importedAt: run.importedAt?.toISOString() ?? null,
    items: run.items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      suggestion: item.suggestion
        ? {
            ...item.suggestion,
            createdAt: item.suggestion.createdAt.toISOString(),
            updatedAt: item.suggestion.updatedAt.toISOString(),
          }
        : null,
    })),
  };
}

function toSuggestionJson(suggestion: StoredMcpToolPreviewSuggestion) {
  return {
    ...suggestion,
    createdAt: suggestion.createdAt.toISOString(),
    updatedAt: suggestion.updatedAt.toISOString(),
  };
}
