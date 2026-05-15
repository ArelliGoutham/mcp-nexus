import type { PineRole } from '@pine-connect/auth';
import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type {
  StoredSubmissionReviewChecklist,
  StoredSubmissionReviewDetail,
  StoredSubmissionReviewEvent,
  StoredSubmissionReviewQueueItem,
  SubmissionReviewResourceType,
} from '@pine-connect/db';
import type { JsonObject } from '@pine-connect/registry';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const developerUserId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const providerSubmissionId = '33333333-3333-4333-8333-333333333333';
const mcpServerSubmissionId = '44444444-4444-4444-8444-444444444444';
const reviewerUserId = '55555555-5555-4555-8555-555555555555';

interface SubmissionReviewRepository {
  readonly listQueueSummaries: () => Promise<readonly StoredSubmissionReviewQueueItem[]>;
  readonly getAdminDetail: (input: {
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }) => Promise<StoredSubmissionReviewDetail | null>;
  readonly createEvent: (...args: readonly unknown[]) => Promise<StoredSubmissionReviewEvent>;
  readonly upsertChecklist: (
    ...args: readonly unknown[]
  ) => Promise<StoredSubmissionReviewChecklist>;
  readonly listDeveloperFeedbackForUser: (
    userId: string,
  ) => Promise<readonly StoredSubmissionReviewDetail[]>;
  readonly getDeveloperDetail: (input: {
    readonly userId: string;
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }) => Promise<StoredSubmissionReviewDetail | null>;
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
  lastActivityAt: new Date('2026-05-15T03:00:00.000Z'),
} as const satisfies StoredSubmissionReviewQueueItem;

const mcpQueueItem = {
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  providerSlug: 'swiggy',
  title: 'Swiggy Instamart MCP',
  status: 'changes_requested',
  riskSummary: 'production_gate_required',
  validationStatus: 'failed',
  toolPreviewStatus: 'passed',
  securityReviewStatus: 'required',
  lastActivityAt: new Date('2026-05-15T03:05:00.000Z'),
} as const satisfies StoredSubmissionReviewQueueItem;

const mcpChecklist = {
  id: '66666666-6666-4666-8666-666666666666',
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  securityReviewStatus: 'required',
  validationReviewStatus: 'blocked',
  toolPreviewReviewStatus: 'passed',
  riskReviewStatus: 'required',
  productionGateStatus: 'required',
  safeSummary: 'Fix callback handling before production approval.',
  updatedByUserId: reviewerUserId,
  createdAt: new Date('2026-05-15T03:01:00.000Z'),
  updatedAt: new Date('2026-05-15T03:02:00.000Z'),
} as const satisfies StoredSubmissionReviewChecklist;

const developerVisibleEvent = {
  id: '77777777-7777-4777-8777-777777777777',
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  actorUserId: reviewerUserId,
  eventType: 'review.comment_added',
  decision: 'none',
  visibility: 'developer_visible',
  safeMessage: 'Please add validation evidence for the production endpoint.',
  safeReasonCode: 'review_comment_added',
  metadata: {
    providerSlug: 'swiggy',
    submissionStatus: 'changes_requested',
    messageLength: 61,
    endpointUrl: 'https://mcp.swiggy.example/in',
    authConfigRef: 'provider-auth-config:swiggy',
    rawProviderBody: '{"accessToken":"secret-access-token"}',
  } satisfies JsonObject,
  requestId: 'developer-visible-review-request',
  createdAt: new Date('2026-05-15T03:03:00.000Z'),
} as const satisfies StoredSubmissionReviewEvent;

const internalEvent = {
  id: '88888888-8888-4888-8888-888888888888',
  resourceType: 'mcp_server_submission',
  resourceId: mcpServerSubmissionId,
  providerId,
  actorUserId: reviewerUserId,
  eventType: 'review.internal_note',
  decision: 'none',
  visibility: 'internal',
  safeMessage: 'Internal reviewer note: compare against raw production trace.',
  safeReasonCode: 'internal_note',
  metadata: {
    rawSchema: { password: 'secret-password' },
    providerResponseBody: 'raw provider response body',
  } satisfies JsonObject,
  requestId: 'internal-review-request',
  createdAt: new Date('2026-05-15T03:04:00.000Z'),
} as const satisfies StoredSubmissionReviewEvent;

const providerFeedbackDetail = {
  item: providerQueueItem,
  checklist: null,
  events: [
    {
      ...developerVisibleEvent,
      id: '99999999-9999-4999-8999-999999999999',
      resourceType: 'provider_submission',
      resourceId: providerSubmissionId,
      safeMessage: 'Provider submission is ready for final metadata cleanup.',
      metadata: {
        providerSlug: 'swiggy',
        submissionStatus: 'submitted',
      },
    },
  ],
} as const satisfies StoredSubmissionReviewDetail;

const mcpFeedbackDetail = {
  item: mcpQueueItem,
  checklist: mcpChecklist,
  events: [developerVisibleEvent, internalEvent],
} as const satisfies StoredSubmissionReviewDetail;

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

function createSubmissionReviewRepository(
  overrides: Partial<SubmissionReviewRepository> = {},
): SubmissionReviewRepository {
  return {
    listQueueSummaries: vi.fn<SubmissionReviewRepository['listQueueSummaries']>(() =>
      Promise.resolve([mcpQueueItem, providerQueueItem]),
    ),
    getAdminDetail: vi.fn<SubmissionReviewRepository['getAdminDetail']>(() =>
      Promise.resolve(null),
    ),
    createEvent: vi.fn<SubmissionReviewRepository['createEvent']>(() =>
      Promise.resolve(developerVisibleEvent),
    ),
    upsertChecklist: vi.fn<SubmissionReviewRepository['upsertChecklist']>(() =>
      Promise.resolve(mcpChecklist),
    ),
    listDeveloperFeedbackForUser: vi.fn<
      SubmissionReviewRepository['listDeveloperFeedbackForUser']
    >(() => Promise.resolve([mcpFeedbackDetail, providerFeedbackDetail])),
    getDeveloperDetail: vi.fn<SubmissionReviewRepository['getDeveloperDetail']>((input) => {
      if (
        input.resourceType === 'mcp_server_submission' &&
        input.resourceId === mcpServerSubmissionId
      ) {
        return Promise.resolve(mcpFeedbackDetail);
      }

      if (
        input.resourceType === 'provider_submission' &&
        input.resourceId === providerSubmissionId
      ) {
        return Promise.resolve(providerFeedbackDetail);
      }

      return Promise.resolve(null);
    }),
    ...overrides,
  };
}

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly auditWriter?: AuditEventWriter & {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    };
    readonly submissionReviewRepository?: SubmissionReviewRepository;
  } = {},
): ApiLegacyServiceBundle & {
  readonly submissionReviewRepository: SubmissionReviewRepository;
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

          const now = new Date('2026-05-15T03:00:00.000Z');
          return Promise.resolve({
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            userId: developerUserId,
            sessionBinding: 'hashed-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: developerUserId,
              authProvider: 'keycloak',
              authSubject: 'keycloak|developer',
              email: 'developer@example.test',
              displayName: 'Developer User',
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
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    submissionReviewRepository:
      overrides.submissionReviewRepository ?? createSubmissionReviewRepository(),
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

function getAuditWriteMock(services: { readonly auditWriter: { readonly write: unknown } }) {
  return (
    services.auditWriter as {
      readonly write: ReturnType<typeof vi.fn<ApiServiceBundle['auditWriter']['write']>>;
    }
  ).write;
}

describe('developer review feedback routes', () => {
  it('requires an authenticated Pine Connect session before feedback access', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/reviews',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: 'unauthenticated' });
    expect(
      services.submissionReviewRepository.listDeveloperFeedbackForUser,
    ).not.toHaveBeenCalled();
  });

  it('denies non-provider-developer users and writes safe audit metadata', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({
      roles: ['end_user'],
      auditWriter,
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/reviews',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'developer_review_feedback_denied',
      reason: 'provider_developer_role_required',
    });
    expect(
      services.submissionReviewRepository.listDeveloperFeedbackForUser,
    ).not.toHaveBeenCalled();
    expect(getLastAuditEvent(services)).toMatchObject({
      eventType: 'developer.review_feedback_access_denied',
      actorUserId: developerUserId,
      targetType: 'submission_review',
      targetId: developerUserId,
      decision: 'deny',
      reason: 'provider_developer_role_required',
      metadata: {
        scope: 'list',
        safeReasonCode: 'provider_developer_role_required',
      },
    });
  });

  it('lists developer-visible review feedback for owned provider and MCP submissions', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/developer/reviews',
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      readonly reviews: readonly {
        readonly item: { readonly resourceId: string };
        readonly events: readonly { readonly visibility: string; readonly metadata: JsonObject }[];
      }[];
    }>();
    expect(body.reviews).toHaveLength(2);
    expect(body.reviews.map((review) => review.item.resourceId)).toEqual([
      mcpServerSubmissionId,
      providerSubmissionId,
    ]);
    expect(body.reviews[0]?.events).toHaveLength(1);
    expect(body.reviews[0]?.events[0]?.visibility).toBe('developer_visible');
    expect(JSON.stringify(body)).not.toContain('Internal reviewer note');
    expect(JSON.stringify(body)).not.toContain('secret-access-token');
    expect(JSON.stringify(body)).not.toContain('mcp.swiggy.example');
    expect(
      services.submissionReviewRepository.listDeveloperFeedbackForUser,
    ).toHaveBeenCalledWith(developerUserId);
  });

  it('reads developer-visible feedback detail for owned resources', async () => {
    const auditWriter = createAuditWriter();
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/reviews/mcp_server_submission/${mcpServerSubmissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      review: {
        item: {
          resourceType: 'mcp_server_submission',
          resourceId: mcpServerSubmissionId,
          providerSlug: 'swiggy',
        },
        checklist: {
          validationReviewStatus: 'blocked',
          safeSummary: 'Fix callback handling before production approval.',
        },
        events: [
          {
            eventType: 'review.comment_added',
            visibility: 'developer_visible',
            safeMessage: 'Please add validation evidence for the production endpoint.',
            safeReasonCode: 'review_comment_added',
            metadata: {
              providerSlug: 'swiggy',
              submissionStatus: 'changes_requested',
              messageLength: 61,
            },
          },
        ],
      },
    });
    expect(services.submissionReviewRepository.getDeveloperDetail).toHaveBeenCalledWith({
      userId: developerUserId,
      resourceType: 'mcp_server_submission',
      resourceId: mcpServerSubmissionId,
    });
    expect(getLastAuditEvent(services)).toMatchObject({
      eventType: 'developer.review_feedback_accessed',
      actorUserId: developerUserId,
      targetType: 'submission_review',
      targetId: mcpServerSubmissionId,
      decision: 'allow',
      reason: 'review_feedback_detail_accessed',
      metadata: {
        scope: 'detail',
        resourceType: 'mcp_server_submission',
        resourceId: mcpServerSubmissionId,
        providerId,
        providerSlug: 'swiggy',
        submissionStatus: 'changes_requested',
        safeReasonCode: 'review_feedback_detail_accessed',
      },
    });
  });

  it('does not disclose unowned or missing review feedback detail', async () => {
    const services = createServices({
      submissionReviewRepository: createSubmissionReviewRepository({
        getDeveloperDetail: vi.fn<SubmissionReviewRepository['getDeveloperDetail']>(() =>
          Promise.resolve(null),
        ),
      }),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/developer/reviews/provider_submission/${providerSubmissionId}`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: 'developer_review_feedback_not_found',
    });
    expect(getLastAuditEvent(services)).toMatchObject({
      eventType: 'developer.review_feedback_access_denied',
      actorUserId: developerUserId,
      targetType: 'submission_review',
      targetId: providerSubmissionId,
      decision: 'deny',
      reason: 'review_feedback_not_found_or_not_owned',
      metadata: {
        scope: 'detail',
        resourceType: 'provider_submission',
        resourceId: providerSubmissionId,
        safeReasonCode: 'review_feedback_not_found_or_not_owned',
      },
    });
  });
});

function getLastAuditEvent(
  services: { readonly auditWriter: { readonly write: unknown } },
): Parameters<ApiServiceBundle['auditWriter']['write']>[0] {
  const lastCall = getAuditWriteMock(services).mock.calls.at(-1);
  if (lastCall === undefined) {
    throw new Error('Expected an audit event to be written.');
  }

  return lastCall[0];
}
