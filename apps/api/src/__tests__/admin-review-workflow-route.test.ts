import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  ReviewMcpServerSubmissionInput,
  ReviewProviderSubmissionInput,
  StoredProviderSubmission,
  StoredMcpServerSubmission,
  StoredSubmissionReviewChecklist,
  StoredSubmissionReviewDetail,
  StoredSubmissionReviewEvent,
  StoredSubmissionReviewQueueItem,
} from '@pine-connect/db';
import type { JsonObject } from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';
import {
  buildSafeReviewComment,
  type SafeReviewCommentInput,
} from '../admin/admin-review-workflow-service.js';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const providerSubmissionId = '33333333-3333-4333-8333-333333333333';
const mcpServerSubmissionId = '44444444-4444-4444-8444-444444444444';
const submittedAt = new Date('2026-05-15T01:55:00.000Z');
const updatedAt = new Date('2026-05-15T02:04:00.000Z');

interface SubmissionReviewRepository {
  readonly listQueueSummaries: () => Promise<readonly StoredSubmissionReviewQueueItem[]>;
  readonly getAdminDetail: (input: {
    readonly resourceType: StoredSubmissionReviewQueueItem['resourceType'];
    readonly resourceId: string;
  }) => Promise<StoredSubmissionReviewDetail | null>;
  readonly createEvent: (...args: readonly unknown[]) => Promise<StoredSubmissionReviewEvent>;
  readonly upsertChecklist: (
    ...args: readonly unknown[]
  ) => Promise<StoredSubmissionReviewChecklist>;
  readonly listDeveloperFeedbackForUser: (
    ...args: readonly unknown[]
  ) => Promise<readonly StoredSubmissionReviewDetail[]>;
  readonly getDeveloperDetail: (
    ...args: readonly unknown[]
  ) => Promise<StoredSubmissionReviewDetail | null>;
}

const providerQueueItem = {
  resourceType: 'provider_submission',
  resourceId: providerSubmissionId,
  providerId,
  providerSlug: 'swiggy',
  title: 'Swiggy Partner',
  status: 'submitted',
  riskSummary: 'security_review_passed',
  validationStatus: 'not_required',
  toolPreviewStatus: 'not_required',
  securityReviewStatus: 'passed',
  lastActivityAt: new Date('2026-05-15T02:00:00.000Z'),
} as const satisfies StoredSubmissionReviewQueueItem;

const mcpServerQueueItem = {
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  providerSlug: 'swiggy',
  title: 'Swiggy Instamart MCP',
  status: 'submitted',
  riskSummary: 'production_gate_required',
  validationStatus: 'passed',
  toolPreviewStatus: 'passed',
  securityReviewStatus: 'required',
  lastActivityAt: new Date('2026-05-15T02:05:00.000Z'),
} as const satisfies StoredSubmissionReviewQueueItem;

const mcpChecklist = {
  id: '55555555-5555-4555-8555-555555555555',
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  securityReviewStatus: 'required',
  validationReviewStatus: 'passed',
  toolPreviewReviewStatus: 'passed',
  riskReviewStatus: 'required',
  productionGateStatus: 'required',
  safeSummary: 'Production endpoint requires security approval.',
  updatedByUserId: adminUserId,
  createdAt: new Date('2026-05-15T02:01:00.000Z'),
  updatedAt: new Date('2026-05-15T02:02:00.000Z'),
} as const satisfies StoredSubmissionReviewChecklist;

const mcpReviewEvent = {
  id: '66666666-6666-4666-8666-666666666666',
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  actorUserId: adminUserId,
  eventType: 'review.validation_completed',
  decision: 'none',
  visibility: 'internal',
  safeMessage: 'Validation and tool preview completed.',
  safeReasonCode: 'validation_and_tool_preview_ready',
  metadata: {
    validationRunCount: 1,
    toolPreviewCount: 12,
    endpointUrl: 'https://provider.example/internal/mcp',
    authConfigRef: 'auth-config-secret-ref',
    authMetadata: { accessToken: 'secret-access-token' },
    rawProviderBody: '{"clientSecret":"secret"}',
    rawSchema: { password: 'secret-password' },
  } satisfies JsonObject,
  requestId: 'review-request-id',
  createdAt: new Date('2026-05-15T02:03:00.000Z'),
} as const satisfies StoredSubmissionReviewEvent;

const submittedProviderSubmission = {
  id: providerSubmissionId,
  providerId,
  createdByUserId: 'developer-user-id',
  updatedByUserId: 'developer-user-id',
  submittedByUserId: 'developer-user-id',
  reviewedByUserId: null,
  status: 'submitted',
  providerSlug: 'swiggy',
  providerDisplayName: 'Swiggy Partner',
  description: 'Swiggy-hosted MCP provider.',
  supportEmail: 'support@swiggy.example',
  supportUrl: null,
  businessWebsiteUrl: null,
  documentationUrl: null,
  categorySlug: 'commerce',
  businessMetadata: {},
  reviewComment: null,
  createdAt: submittedAt,
  updatedAt,
  submittedAt,
  reviewedAt: null,
} as const satisfies StoredProviderSubmission;

const approvedProviderSubmission = {
  ...submittedProviderSubmission,
  reviewedByUserId: adminUserId,
  status: 'approved',
  reviewComment: null,
  reviewedAt: new Date('2026-05-15T02:10:00.000Z'),
} as const satisfies StoredProviderSubmission;

const submittedMcpServerSubmission = {
  id: mcpServerSubmissionId,
  providerId,
  mcpServerId: null,
  createdByUserId: 'developer-user-id',
  updatedByUserId: 'developer-user-id',
  submittedByUserId: 'developer-user-id',
  reviewedByUserId: null,
  status: 'submitted',
  providerSlug: 'swiggy',
  mcpServerSlug: 'instamart',
  mcpServerDisplayName: 'Swiggy Instamart MCP',
  description: 'Quick commerce MCP.',
  categorySlug: 'commerce',
  authBoundary: 'provider',
  reviewComment: null,
  endpoints: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      environment: 'dev',
      endpointHost: 'mcp.swiggy.example',
      endpointPath: '/in',
      transport: 'streamable_http',
      authType: 'oauth2',
      hasAuthConfigRef: true,
      hasAuthMetadata: false,
      hasAuthSecret: false,
      status: 'active',
      createdAt: submittedAt,
      updatedAt,
    },
  ],
  createdAt: submittedAt,
  updatedAt,
  submittedAt,
  reviewedAt: null,
} as const satisfies StoredMcpServerSubmission;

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

function getAuditWriteMock(services: { readonly auditWriter: { readonly write: unknown } }) {
  return (
    services.auditWriter as {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    }
  ).write;
}

function createSubmissionReviewRepository(
  overrides: Partial<SubmissionReviewRepository> = {},
): SubmissionReviewRepository {
  return {
    listQueueSummaries: vi.fn<SubmissionReviewRepository['listQueueSummaries']>(() =>
      Promise.resolve([mcpServerQueueItem, providerQueueItem]),
    ),
    getAdminDetail: vi.fn<SubmissionReviewRepository['getAdminDetail']>((input) => {
      if (
        input.resourceType === 'mcp_server_submission' &&
        input.resourceId === mcpServerSubmissionId
      ) {
        return Promise.resolve({
          item: mcpServerQueueItem,
          checklist: mcpChecklist,
          events: [mcpReviewEvent],
        });
      }

      if (
        input.resourceType === 'provider_submission' &&
        input.resourceId === providerSubmissionId
      ) {
        return Promise.resolve({
          item: providerQueueItem,
          checklist: null,
          events: [],
        });
      }

      return Promise.resolve(null);
    }),
    createEvent: vi.fn<SubmissionReviewRepository['createEvent']>(() =>
      Promise.resolve(mcpReviewEvent),
    ),
    upsertChecklist: vi.fn<SubmissionReviewRepository['upsertChecklist']>(() =>
      Promise.resolve(mcpChecklist),
    ),
    listDeveloperFeedbackForUser: vi.fn<
      SubmissionReviewRepository['listDeveloperFeedbackForUser']
    >(() => Promise.resolve([])),
    getDeveloperDetail: vi.fn<SubmissionReviewRepository['getDeveloperDetail']>(() =>
      Promise.resolve(null),
    ),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly submissionReviewRepository?: SubmissionReviewRepository;
    readonly providerSubmissionRepository?: ApiServiceBundle['providerSubmissionRepository'];
    readonly mcpServerSubmissionRepository?: ApiServiceBundle['mcpServerSubmissionRepository'];
    readonly mcpEndpointValidationRepository?: ApiServiceBundle['mcpEndpointValidationRepository'];
  } = {},
): ApiLegacyServiceBundle & {
  readonly submissionReviewRepository: SubmissionReviewRepository;
} {
  const roles = overrides.roles ?? (['pine_readonly_admin'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-15T02:00:00.000Z');
          return Promise.resolve({
            id: '77777777-7777-4777-8777-777777777777',
            userId: adminUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: adminUserId,
              authProvider: 'keycloak',
              authSubject: 'keycloak|admin',
              email: 'admin@example.test',
              displayName: 'Admin User',
              roles: [...roles],
              status: 'active',
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter: createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    submissionReviewRepository:
      overrides.submissionReviewRepository ?? createSubmissionReviewRepository(),
    providerSubmissionRepository:
      overrides.providerSubmissionRepository ?? createProviderSubmissionRepository(),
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
  return {
    createDraft: vi.fn(),
    listForDeveloper: vi.fn(() => Promise.resolve([])),
    updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    submitDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    listForAdminReview: vi.fn(() => Promise.resolve([submittedProviderSubmission])),
    findById: vi.fn((submissionId: string) =>
      Promise.resolve(submissionId === providerSubmissionId ? submittedProviderSubmission : null),
    ),
    reviewSubmission: vi.fn((input: ReviewProviderSubmissionInput) =>
      Promise.resolve({
        ...submittedProviderSubmission,
        reviewedByUserId: input.reviewedByUserId,
        status: input.status,
        reviewComment: input.reviewComment,
        reviewedAt: new Date('2026-05-15T02:10:00.000Z'),
      }),
    ),
  };
}

function createMcpServerSubmissionRepository(): ApiServiceBundle['mcpServerSubmissionRepository'] {
  return {
    createDraft: vi.fn(),
    listForDeveloper: vi.fn(() => Promise.resolve([])),
    updateDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    submitDeveloperDraft: vi.fn(() => Promise.resolve(null)),
    listForAdminReview: vi.fn(() => Promise.resolve([submittedMcpServerSubmission])),
    findById: vi.fn((submissionId: string) =>
      Promise.resolve(
        submissionId === mcpServerSubmissionId ? submittedMcpServerSubmission : null,
      ),
    ),
    findPromotionDetailsById: vi.fn(() => Promise.resolve(null)),
    reviewSubmission: vi.fn((input: ReviewMcpServerSubmissionInput) =>
      Promise.resolve({
        ...submittedMcpServerSubmission,
        reviewedByUserId: input.reviewedByUserId,
        status: input.status,
        reviewComment: input.reviewComment,
        reviewedAt: new Date('2026-05-15T02:10:00.000Z'),
      }),
    ),
  };
}

function createMcpEndpointValidationRepository(): ApiServiceBundle['mcpEndpointValidationRepository'] {
  return {
    createQueuedRun: vi.fn(),
    listForDeveloperSubmission: vi.fn(() => Promise.resolve([])),
    listForAdminSubmission: vi.fn(() => Promise.resolve([])),
    claimQueuedRun: vi.fn(() => Promise.resolve(null)),
    writeCheckResult: vi.fn(() => Promise.resolve(null)),
    completeRun: vi.fn(() => Promise.resolve(null)),
    findBackendTargetByRunId: vi.fn(() => Promise.resolve(null)),
    findLatestByEndpointSubmissionId: vi.fn(() => Promise.resolve(null)),
  };
}

describe('admin review workflow safe comment validation', () => {
  it.each([
    ['bearer token', 'Authorization: Bearer abc.def.secret'],
    ['cookie', 'Cookie: pine_connect_session=session-secret'],
    ['API key', 'api_key=provider-api-key-secret'],
    ['password', 'password=raw-password'],
    ['OAuth authorization code', 'authorization_code=oauth-code-secret'],
  ] as const)('rejects comments containing %s', (_label, message) => {
    const result = buildSafeReviewComment({
      visibility: 'internal',
      message,
    });

    expect(result).toEqual({
      status: 'denied',
      reason: 'review_comment_contains_sensitive_material',
    });
  });

  it('rejects endpoint URLs in developer-visible comments', () => {
    const result = buildSafeReviewComment({
      visibility: 'developer_visible',
      message: 'Please check https://provider.example/internal/mcp for validation.',
    });

    expect(result).toEqual({
      status: 'denied',
      reason: 'developer_visible_review_comment_contains_url',
    });
  });

  it('accepts safe change-request text', () => {
    const input = {
      visibility: 'developer_visible',
      message:
        'Please add support escalation hours and rerun validation before resubmitting.',
    } satisfies SafeReviewCommentInput;

    const result = buildSafeReviewComment(input);

    expect(result).toEqual({
      status: 'allowed',
      comment: {
        visibility: 'developer_visible',
        safeMessage:
          'Please add support escalation hours and rerun validation before resubmitting.',
      },
    });
  });
});

describe('admin unified review workflow routes', () => {
  it('returns 401 when listing reviews without an authenticated session', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/reviews',
    });

    expect(response.statusCode).toBe(401);
  });

  it.each(['end_user', 'provider_developer'] satisfies PineRole[])(
    'returns 403 when %s lists reviews',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/reviews',
        cookies: { pine_connect_session: signedSessionCookie },
      });

      expect(response.statusCode).toBe(403);
    },
  );

  it('allows readonly admins to list a unified provider and MCP review queue', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/reviews',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      reviews: [toQueueItemJson(mcpServerQueueItem), toQueueItemJson(providerQueueItem)],
    });
    expect(services.submissionReviewRepository.listQueueSummaries).toHaveBeenCalledTimes(1);
  });

  it('allows readonly admins to read safe MCP review detail evidence', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/reviews/mcp_server_submission/${mcpServerSubmissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      review: {
        item: toQueueItemJson(mcpServerQueueItem),
        checklist: toChecklistJson(mcpChecklist),
        validationSummary: { status: 'passed' },
        toolPreviewSummary: { status: 'passed' },
        events: [
          expect.objectContaining({
            id: mcpReviewEvent.id,
            eventType: 'review.validation_completed',
            metadata: {
              validationRunCount: 1,
              toolPreviewCount: 12,
            },
          }),
        ],
      },
    });

    const serialized = JSON.stringify(response.json());
    expect(serialized).not.toContain('https://provider.example/internal/mcp');
    expect(serialized).not.toContain('auth-config-secret-ref');
    expect(serialized).not.toContain('secret-access-token');
    expect(serialized).not.toContain('rawProviderBody');
    expect(serialized).not.toContain('rawSchema');
    expect(serialized).not.toContain('clientSecret');
    expect(serialized).not.toContain('secret-password');
  });

  it('prevents readonly admins from adding review comments', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/comments`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        visibility: 'internal',
        message: 'Looks ready for approval.',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(services.submissionReviewRepository.createEvent).not.toHaveBeenCalled();
  });

  it('prevents readonly admins from updating review checklist gates', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/admin/reviews/mcp_server_submission/${mcpServerSubmissionId}/checklist`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        securityReviewStatus: 'passed',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(services.submissionReviewRepository.upsertChecklist).not.toHaveBeenCalled();
  });

  it('rejects unsafe review comments before persistence', async () => {
    const services = createServices({ roles: ['pine_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/comments`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        visibility: 'developer_visible',
        message: 'Use password=raw-provider-password to verify this endpoint.',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: 'unsafe_review_comment',
      reason: 'review_comment_contains_sensitive_material',
    });
    expect(services.submissionReviewRepository.createEvent).not.toHaveBeenCalled();
  });

  it('allows pine admins to add developer-visible safe review comments with safe audit metadata', async () => {
    const services = createServices({ roles: ['pine_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/comments`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        visibility: 'developer_visible',
        message: 'Please add support escalation hours before approval.',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(services.submissionReviewRepository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        providerId,
        actorUserId: adminUserId,
        eventType: 'review.comment_added',
        decision: 'none',
        visibility: 'developer_visible',
        safeMessage: 'Please add support escalation hours before approval.',
        safeReasonCode: 'review_comment_added',
      }),
    );
    const auditEvent = getAuditWriteMock(services).mock.calls.at(-1)?.[0];
    expect(auditEvent).toMatchObject({
      eventType: 'admin.review_comment_added',
      targetType: 'submission_review',
      targetId: providerSubmissionId,
      decision: 'allow',
      reason: 'review_comment_added',
    });
    expect(auditEvent?.metadata).toMatchObject({
      resourceType: 'provider_submission',
      resourceId: providerSubmissionId,
      providerId,
      providerSlug: 'swiggy',
      visibility: 'developer_visible',
    });
    expect(JSON.stringify(getAuditWriteMock(services).mock.calls)).not.toContain(
      'Please add support escalation hours',
    );
  });

  it('allows pine admins to add internal safe review comments', async () => {
    const services = createServices({ roles: ['pine_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/comments`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        visibility: 'internal',
        message: 'Internal compliance note for reviewer handoff.',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(services.submissionReviewRepository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        providerId,
        eventType: 'review.comment_added',
        visibility: 'internal',
        safeMessage: 'Internal compliance note for reviewer handoff.',
      }),
    );
  });

  it('allows pine admins to update checklist gates with safe audit metadata', async () => {
    const services = createServices({ roles: ['pine_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: `/admin/reviews/mcp_server_submission/${mcpServerSubmissionId}/checklist`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        securityReviewStatus: 'passed',
        validationReviewStatus: 'passed',
        toolPreviewReviewStatus: 'passed',
        riskReviewStatus: 'passed',
        productionGateStatus: 'passed',
        safeSummary: 'Security gates passed.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(services.submissionReviewRepository.upsertChecklist).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'mcp_server_submission',
        resourceId: mcpServerSubmissionId,
        providerId,
        securityReviewStatus: 'passed',
        validationReviewStatus: 'passed',
        toolPreviewReviewStatus: 'passed',
        riskReviewStatus: 'passed',
        productionGateStatus: 'passed',
        safeSummary: 'Security gates passed.',
        updatedByUserId: adminUserId,
      }),
    );
    const auditEvent = getAuditWriteMock(services).mock.calls.at(-1)?.[0];
    expect(auditEvent).toMatchObject({
      eventType: 'admin.review_checklist_updated',
      targetType: 'submission_review',
      targetId: mcpServerSubmissionId,
      decision: 'allow',
      reason: 'review_checklist_updated',
    });
    expect(auditEvent?.metadata).toMatchObject({
      resourceType: 'mcp_server_submission',
      resourceId: mcpServerSubmissionId,
      providerId,
    });
    expect(auditEvent?.metadata.changedFields).toEqual(
      expect.arrayContaining(['securityReviewStatus']),
    );
  });

  it('prevents readonly admins from applying review decisions', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/decision`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'approve',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(services.providerSubmissionRepository?.reviewSubmission).not.toHaveBeenCalled();
  });

  it('routes standard provider approvals through existing provider review promotion', async () => {
    const providerSubmissionRepository = createProviderSubmissionRepository();
    const services = createServices({
      roles: ['pine_admin'],
      providerSubmissionRepository,
      submissionReviewRepository: createSubmissionReviewRepository({
        getAdminDetail: vi.fn(() =>
          Promise.resolve({
            item: {
              ...providerQueueItem,
              securityReviewStatus: 'passed',
              validationStatus: 'not_required',
              toolPreviewStatus: 'not_required',
              riskSummary: 'standard_review',
            },
            checklist: {
              ...mcpChecklist,
              resourceType: 'provider_submission',
              resourceId: providerSubmissionId,
              securityReviewStatus: 'passed',
              validationReviewStatus: 'not_required',
              toolPreviewReviewStatus: 'not_required',
              riskReviewStatus: 'not_required',
              productionGateStatus: 'not_required',
            },
            events: [],
          } satisfies StoredSubmissionReviewDetail),
        ),
      }),
    });
    (
      services.registryRepository as unknown as {
        readonly updateAdminProvider: ReturnType<
          typeof vi.fn<ApiServiceBundle['registryRepository']['updateAdminProvider']>
        >;
      }
    ).updateAdminProvider.mockResolvedValue({
      id: providerId,
      slug: 'swiggy',
      displayName: 'Swiggy Partner',
      description: 'Swiggy-hosted MCP provider.',
      status: 'active',
    });
    vi.mocked(providerSubmissionRepository.reviewSubmission).mockResolvedValue(
      approvedProviderSubmission,
    );
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/decision`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'approve',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(providerSubmissionRepository.reviewSubmission).toHaveBeenCalledWith({
      submissionId: providerSubmissionId,
      reviewedByUserId: adminUserId,
      status: 'approved',
      reviewComment: null,
    });
    expect(services.submissionReviewRepository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        providerId,
        eventType: 'review.decision_applied',
        decision: 'allow',
        visibility: 'internal',
        safeReasonCode: 'review_decision_approved',
      }),
    );
  });

  it('routes provider change requests with developer-visible safe feedback', async () => {
    const providerSubmissionRepository = createProviderSubmissionRepository();
    const services = createServices({
      roles: ['pine_admin'],
      providerSubmissionRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/decision`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'request_changes',
        message: 'Please add merchant onboarding evidence before resubmitting.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(providerSubmissionRepository.reviewSubmission).toHaveBeenCalledWith({
      submissionId: providerSubmissionId,
      reviewedByUserId: adminUserId,
      status: 'changes_requested',
      reviewComment: 'Please add merchant onboarding evidence before resubmitting.',
    });
    expect(services.submissionReviewRepository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        eventType: 'review.decision_applied',
        decision: 'allow',
        visibility: 'developer_visible',
        safeMessage: 'Please add merchant onboarding evidence before resubmitting.',
        safeReasonCode: 'review_decision_changes_requested',
      }),
    );
  });

  it('routes standard provider rejections through existing provider review promotion', async () => {
    const providerSubmissionRepository = createProviderSubmissionRepository();
    const services = createServices({
      roles: ['pine_admin'],
      providerSubmissionRepository,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/provider_submission/${providerSubmissionId}/decision`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'reject',
        message: 'The submitted business profile is outside the approved category.',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(providerSubmissionRepository.reviewSubmission).toHaveBeenCalledWith({
      submissionId: providerSubmissionId,
      reviewedByUserId: adminUserId,
      status: 'rejected',
      reviewComment: 'The submitted business profile is outside the approved category.',
    });
    expect(services.submissionReviewRepository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        eventType: 'review.decision_applied',
        decision: 'allow',
        visibility: 'developer_visible',
        safeReasonCode: 'review_decision_rejected',
      }),
    );
  });

  it('denies approval when review gates are not passed and writes safe denial audit metadata', async () => {
    const services = createServices({
      roles: ['pine_admin'],
      submissionReviewRepository: createSubmissionReviewRepository({
        getAdminDetail: vi.fn(() =>
          Promise.resolve({
            item: mcpServerQueueItem,
            checklist: mcpChecklist,
            events: [],
          }),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/reviews/mcp_server_submission/${mcpServerSubmissionId}/decision`,
      cookies: { pine_connect_session: signedSessionCookie },
      payload: {
        decision: 'approve',
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'submission_review_decision_denied',
      reason: 'review_gates_not_passed',
    });
    expect(services.mcpServerSubmissionRepository?.reviewSubmission).not.toHaveBeenCalled();
    const auditEvent = getAuditWriteMock(services).mock.calls.at(-1)?.[0];
    expect(auditEvent).toMatchObject({
      eventType: 'admin.review_decision_denied',
      targetType: 'submission_review',
      targetId: mcpServerSubmissionId,
      decision: 'deny',
      reason: 'review_gates_not_passed',
    });
    expect(auditEvent?.metadata).toMatchObject({
      resourceType: 'mcp_server_submission',
      resourceId: mcpServerSubmissionId,
      providerId,
      safeReasonCode: 'review_gates_not_passed',
    });
  });
});

function toQueueItemJson(item: StoredSubmissionReviewQueueItem) {
  return {
    ...item,
    lastActivityAt: item.lastActivityAt.toISOString(),
  };
}

function toChecklistJson(checklist: StoredSubmissionReviewChecklist) {
  return {
    ...checklist,
    createdAt: checklist.createdAt.toISOString(),
    updatedAt: checklist.updatedAt.toISOString(),
  };
}
