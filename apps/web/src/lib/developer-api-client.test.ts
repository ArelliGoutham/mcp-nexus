import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeveloperApiError,
  createMcpServerSubmissionDraft,
  createProviderSubmissionDraft,
  getDeveloperReviewFeedback,
  getDeveloperApiErrorMessage,
  getDeveloperSession,
  listMcpEndpointValidationRuns,
  listMcpToolPreviewRuns,
  listMcpServerSubmissions,
  listDeveloperReviewFeedback,
  listProviderSubmissions,
  requestMcpEndpointValidationRun,
  requestMcpToolPreviewRun,
  submitMcpServerSubmissionDraft,
  submitProviderSubmissionDraft,
  updateMcpToolPreviewSuggestion,
  updateMcpServerSubmissionDraft,
  updateProviderSubmissionDraft,
} from './developer-api-client.js';

describe('developer-api-client', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    vi.restoreAllMocks();
  });

  it('loads the current developer session and active provider memberships', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              authenticated: true,
              user: {
                id: 'user-1',
                email: 'developer@example.test',
                displayName: 'Developer User',
                roles: ['provider_developer'],
              },
              capabilities: {
                canAccessDeveloperPortal: true,
                canManageProviderSubmissions: false,
                reason: 'active_provider_membership',
              },
              memberships: [
                {
                  id: 'membership-1',
                  providerId: 'provider-1',
                  providerSlug: 'swiggy',
                  providerDisplayName: 'Swiggy',
                  userId: 'user-1',
                  userSubject: 'keycloak|developer',
                  userEmail: 'developer@example.test',
                  displayName: 'Developer User',
                  membershipRole: 'developer',
                  status: 'active',
                  refreshToken: 'provider-secret',
                },
              ],
            }),
        }),
      ),
    );

    await expect(getDeveloperSession()).resolves.toMatchObject({
      authenticated: true,
      user: {
        email: 'developer@example.test',
        roles: ['provider_developer'],
      },
      memberships: [
        {
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          membershipRole: 'developer',
          status: 'active',
        },
      ],
    });
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/developer/session', {
      credentials: 'include',
    });
  });

  it('preserves safe unauthenticated developer messages with status code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 401,
          json: () =>
            Promise.resolve({
              error: 'unauthenticated',
              message: 'Sign in to access Pine Connect developer onboarding.',
              cookie: 'pine_connect_session=secret',
            }),
        }),
      ),
    );

    await expect(getDeveloperSession()).rejects.toMatchObject({
      statusCode: 401,
      userMessage: 'Sign in to access Pine Connect developer onboarding.',
    });
  });

  it('maps developer access denied reasons to safe messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'developer_access_denied',
              message: 'Your Pine Connect account cannot access developer onboarding.',
              reason: 'active_provider_membership_required',
              token: 'raw-token',
            }),
        }),
      ),
    );

    await expect(getDeveloperSession()).rejects.toMatchObject({
      statusCode: 403,
      reason: 'active_provider_membership_required',
      userMessage: 'Your Pine Connect account cannot access developer onboarding.',
    });
  });

  it('uses safe retryable messages for unavailable developer sessions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              error: 'developer_session_unavailable',
              message: 'Pine Connect could not verify developer access. Try again shortly.',
              providerToken: 'secret',
            }),
        }),
      ),
    );

    await expect(getDeveloperSession()).rejects.toMatchObject({
      statusCode: 503,
      userMessage: 'Pine Connect could not verify developer access. Try again shortly.',
    });
  });

  it('hides malformed response details behind a generic safe message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ token: 'raw-token' }),
        }),
      ),
    );

    await expect(getDeveloperSession()).rejects.toThrow(
      'Pine Connect could not load developer portal data. Please try again.',
    );
  });

  it('returns a safe unavailable message for network failures', () => {
    const error = getDeveloperApiErrorMessage(new TypeError('Failed to fetch token=secret'));

    expect(error).toBe('Pine Connect API is unavailable. Try again shortly.');
  });

  it('returns safe messages from DeveloperApiError only', () => {
    const error = new DeveloperApiError({
      statusCode: 403,
      userMessage: 'Your Pine Connect account cannot access developer onboarding.',
      reason: 'provider_developer_role_required',
    });

    expect(getDeveloperApiErrorMessage(error)).toBe(
      'Your Pine Connect account cannot access developer onboarding.',
    );
  });

  it('lists safe developer-owned provider submissions without unsafe fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submissions: [
                {
                  id: 'submission-1',
                  providerId: 'provider-1',
                  createdByUserId: 'developer-1',
                  updatedByUserId: 'developer-1',
                  submittedByUserId: null,
                  reviewedByUserId: null,
                  status: 'draft',
                  providerSlug: 'swiggy',
                  providerDisplayName: 'Swiggy',
                  description: 'Quick commerce provider.',
                  supportEmail: 'support@swiggy.example',
                  supportUrl: 'https://support.swiggy.example',
                  businessWebsiteUrl: 'https://swiggy.example',
                  documentationUrl: 'https://docs.swiggy.example',
                  categorySlug: 'quick-commerce',
                  businessMetadata: { operatingCountries: ['IN'] },
                  reviewComment: null,
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:00:00.000Z',
                  submittedAt: null,
                  reviewedAt: null,
                  refreshToken: 'provider-secret',
                },
              ],
            }),
        }),
      ),
    );

    await expect(listProviderSubmissions()).resolves.toMatchObject({
      submissions: [
        {
          id: 'submission-1',
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          status: 'draft',
          supportEmail: 'support@swiggy.example',
          businessMetadata: { operatingCountries: ['IN'] },
        },
      ],
    });
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/developer/provider-submissions', {
      credentials: 'include',
    });
  });

  it('creates, updates, and submits provider submission drafts through safe mutation calls', async () => {
    const submission = {
      id: 'submission-1',
      providerId: 'provider-1',
      createdByUserId: 'developer-1',
      updatedByUserId: 'developer-1',
      submittedByUserId: null,
      reviewedByUserId: null,
      status: 'draft',
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      description: 'Quick commerce provider.',
      supportEmail: 'support@swiggy.example',
      supportUrl: null,
      businessWebsiteUrl: null,
      documentationUrl: null,
      categorySlug: 'quick-commerce',
      businessMetadata: {},
      reviewComment: null,
      createdAt: '2026-05-14T08:00:00.000Z',
      updatedAt: '2026-05-14T08:00:00.000Z',
      submittedAt: null,
      reviewedAt: null,
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 201,
          json: () => Promise.resolve({ submission }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                ...submission,
                description: 'Updated provider profile.',
                updatedAt: '2026-05-14T08:01:00.000Z',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                ...submission,
                status: 'submitted',
                submittedByUserId: 'developer-1',
                submittedAt: '2026-05-14T08:02:00.000Z',
              },
            }),
        }),
    );

    const input = {
      providerDisplayName: 'Swiggy',
      description: 'Quick commerce provider.',
      supportEmail: 'support@swiggy.example',
      supportUrl: null,
      businessWebsiteUrl: null,
      documentationUrl: null,
      categorySlug: 'quick-commerce',
      businessMetadata: {},
    };

    await expect(
      createProviderSubmissionDraft({ providerId: 'provider-1', ...input }),
    ).resolves.toMatchObject({ submission: { id: 'submission-1', status: 'draft' } });
    await expect(
      updateProviderSubmissionDraft('submission-1', {
        ...input,
        description: 'Updated provider profile.',
      }),
    ).resolves.toMatchObject({
      submission: { id: 'submission-1', description: 'Updated provider profile.' },
    });
    await expect(submitProviderSubmissionDraft('submission-1')).resolves.toMatchObject({
      submission: { id: 'submission-1', status: 'submitted' },
    });

    expect(fetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/developer/provider-submissions',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerId: 'provider-1', ...input }),
        credentials: 'include',
      },
    );
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'http://localhost:4000/developer/provider-submissions/submission-1',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...input,
          description: 'Updated provider profile.',
        }),
        credentials: 'include',
      },
    );
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      'http://localhost:4000/developer/provider-submissions/submission-1/submit',
      {
        method: 'POST',
        credentials: 'include',
      },
    );
  });

  it('uses safe provider submission errors without exposing raw response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'developer_provider_submission_denied',
              message: 'Your Pine Connect account cannot manage that provider submission.',
              refreshToken: 'provider-secret',
            }),
        }),
      ),
    );

    await expect(listProviderSubmissions()).rejects.toMatchObject({
      statusCode: 403,
      userMessage: 'Your Pine Connect account cannot manage that provider submission.',
    });
  });

  it('lists safe developer-owned MCP server submissions without unsafe endpoint fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submissions: [
                {
                  id: 'mcp-submission-1',
                  providerId: 'provider-1',
                  mcpServerId: null,
                  createdByUserId: 'developer-1',
                  updatedByUserId: 'developer-1',
                  submittedByUserId: null,
                  reviewedByUserId: null,
                  status: 'draft',
                  providerSlug: 'swiggy',
                  mcpServerSlug: 'swiggy-food',
                  mcpServerDisplayName: 'Swiggy Food',
                  description: 'Food ordering MCP.',
                  categorySlug: 'food',
                  authBoundary: 'provider',
                  reviewComment: null,
                  endpoints: [
                    {
                      id: 'endpoint-1',
                      environment: 'uat',
                      endpointHost: 'mcp.swiggy.example',
                      endpointPath: '/food',
                      transport: 'streamable_http',
                      authType: 'oauth2',
                      hasAuthConfigRef: true,
                      hasAuthMetadata: true,
                      hasAuthSecret: true,
                      status: 'draft',
                      createdAt: '2026-05-14T08:00:00.000Z',
                      updatedAt: '2026-05-14T08:00:00.000Z',
                      endpointUrl: 'https://mcp.swiggy.example/food',
                      authConfigRef: 'provider-auth-config:swiggy',
                      authSecret: 'oauth-secret',
                      authMetadata: { clientSecret: 'raw-secret' },
                    },
                  ],
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:00:00.000Z',
                  submittedAt: null,
                  reviewedAt: null,
                },
              ],
            }),
        }),
      ),
    );

    const result = await listMcpServerSubmissions();

    expect(result).toMatchObject({
      submissions: [
        {
          id: 'mcp-submission-1',
          providerSlug: 'swiggy',
          mcpServerSlug: 'swiggy-food',
          mcpServerDisplayName: 'Swiggy Food',
          authBoundary: 'provider',
          endpoints: [
            {
              environment: 'uat',
              endpointHost: 'mcp.swiggy.example',
              endpointPath: '/food',
              authType: 'oauth2',
              hasAuthConfigRef: true,
              hasAuthMetadata: true,
              hasAuthSecret: true,
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('oauth-secret');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/developer/mcp-server-submissions', {
      credentials: 'include',
    });
  });

  it('creates, updates, and submits MCP server submission drafts through safe mutation calls', async () => {
    const submission = {
      id: 'mcp-submission-1',
      providerId: 'provider-1',
      mcpServerId: null,
      createdByUserId: 'developer-1',
      updatedByUserId: 'developer-1',
      submittedByUserId: null,
      reviewedByUserId: null,
      status: 'draft',
      providerSlug: 'swiggy',
      mcpServerSlug: 'swiggy-food',
      mcpServerDisplayName: 'Swiggy Food',
      description: 'Food ordering MCP.',
      categorySlug: 'food',
      authBoundary: 'provider',
      reviewComment: null,
      endpoints: [
        {
          id: 'endpoint-1',
          environment: 'uat',
          endpointHost: 'mcp.swiggy.example',
          endpointPath: '/food',
          transport: 'streamable_http',
          authType: 'oauth2',
          hasAuthConfigRef: true,
          hasAuthMetadata: false,
          hasAuthSecret: true,
          status: 'draft',
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
        },
      ],
      createdAt: '2026-05-14T08:00:00.000Z',
      updatedAt: '2026-05-14T08:00:00.000Z',
      submittedAt: null,
      reviewedAt: null,
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 201,
          json: () => Promise.resolve({ submission }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                ...submission,
                description: 'Updated MCP server.',
                updatedAt: '2026-05-14T08:01:00.000Z',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                ...submission,
                status: 'submitted',
                submittedByUserId: 'developer-1',
                submittedAt: '2026-05-14T08:02:00.000Z',
              },
            }),
        }),
    );

    const input = {
      mcpServerSlug: 'swiggy-food',
      mcpServerDisplayName: 'Swiggy Food',
      description: 'Food ordering MCP.',
      categorySlug: 'food',
      authBoundary: 'provider' as const,
      endpoints: [
        {
          environment: 'uat' as const,
          endpointUrl: 'https://mcp.swiggy.example/food',
          transport: 'streamable_http' as const,
          authType: 'oauth2' as const,
          authConfigRef: 'provider-auth-config:swiggy',
          authMetadata: {},
          authSecret: 'oauth-secret',
          status: 'draft' as const,
        },
      ],
    };

    await expect(
      createMcpServerSubmissionDraft({ providerId: 'provider-1', ...input }),
    ).resolves.toMatchObject({ submission: { id: 'mcp-submission-1', status: 'draft' } });
    await expect(
      updateMcpServerSubmissionDraft('mcp-submission-1', {
        ...input,
        description: 'Updated MCP server.',
      }),
    ).resolves.toMatchObject({
      submission: { id: 'mcp-submission-1', description: 'Updated MCP server.' },
    });
    await expect(submitMcpServerSubmissionDraft('mcp-submission-1')).resolves.toMatchObject({
      submission: { id: 'mcp-submission-1', status: 'submitted' },
    });

    expect(fetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/developer/mcp-server-submissions',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerId: 'provider-1', ...input }),
        credentials: 'include',
      },
    );
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...input,
          description: 'Updated MCP server.',
        }),
        credentials: 'include',
      },
    );
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1/submit',
      {
        method: 'POST',
        credentials: 'include',
      },
    );
  });

  it('uses safe MCP server submission errors without exposing raw response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 400,
          json: () =>
            Promise.resolve({
              error: 'invalid_mcp_server_submission',
              message: 'MCP server submission input is invalid.',
              endpointUrl: 'https://mcp.swiggy.example/prod',
              authSecret: 'oauth-secret',
            }),
        }),
      ),
    );

    await expect(listMcpServerSubmissions()).rejects.toMatchObject({
      statusCode: 400,
      userMessage: 'MCP server submission input is invalid.',
    });
  });

  it('lists safe MCP endpoint validation runs without unsafe validation fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              validationRuns: [
                {
                  id: 'validation-run-1',
                  serverSubmissionId: 'mcp-submission-1',
                  endpointSubmissionId: 'endpoint-1',
                  providerId: 'provider-1',
                  requestedByUserId: 'developer-1',
                  requestId: 'request-1',
                  queueJobId: 'queue-job-1',
                  status: 'failed',
                  environment: 'uat',
                  transport: 'streamable_http',
                  authType: 'oauth2',
                  endpointHost: 'mcp.swiggy.example',
                  endpointPath: '/food',
                  safeSummary: 'OAuth metadata could not be reached.',
                  safeFailureCode: 'oauth_metadata_unreachable',
                  safeFailureMessage: 'Provider OAuth metadata is unreachable.',
                  attemptCount: 1,
                  durationMs: 123,
                  startedAt: '2026-05-14T08:01:00.000Z',
                  completedAt: '2026-05-14T08:01:02.000Z',
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:01:02.000Z',
                  checks: [
                    {
                      id: 'check-1',
                      validationRunId: 'validation-run-1',
                      checkType: 'oauth_metadata',
                      status: 'failed',
                      safeCode: 'oauth_metadata_unreachable',
                      safeMessage: 'Provider OAuth metadata is unreachable.',
                      httpStatus: 503,
                      retryable: true,
                      durationMs: 120,
                      safeMetadata: { metadataReachable: false },
                      createdAt: '2026-05-14T08:00:00.000Z',
                      updatedAt: '2026-05-14T08:01:02.000Z',
                    },
                  ],
                  endpointUrl: 'https://mcp.swiggy.example/food',
                  authConfigRef: 'provider-auth-config:swiggy',
                  rawProviderResponse: 'token=secret',
                },
              ],
            }),
        }),
      ),
    );

    const result = await listMcpEndpointValidationRuns('mcp-submission-1');

    expect(result).toMatchObject({
      validationRuns: [
        {
          id: 'validation-run-1',
          status: 'failed',
          endpointHost: 'mcp.swiggy.example',
          endpointPath: '/food',
          safeFailureCode: 'oauth_metadata_unreachable',
          checks: [{ checkType: 'oauth_metadata', safeMetadata: { metadataReachable: false } }],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('token=secret');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1/validation-runs',
      { credentials: 'include' },
    );
  });

  it('requests validation for an MCP endpoint submission through a safe mutation call', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 202,
          json: () =>
            Promise.resolve({
              validationRun: {
                id: 'validation-run-2',
                serverSubmissionId: 'mcp-submission-1',
                endpointSubmissionId: 'endpoint-1',
                providerId: 'provider-1',
                requestedByUserId: 'developer-1',
                requestId: 'request-2',
                queueJobId: 'queue-job-2',
                status: 'queued',
                environment: 'uat',
                transport: 'streamable_http',
                authType: 'oauth2',
                endpointHost: 'mcp.swiggy.example',
                endpointPath: '/food',
                safeSummary: null,
                safeFailureCode: null,
                safeFailureMessage: null,
                attemptCount: 0,
                durationMs: null,
                startedAt: null,
                completedAt: null,
                createdAt: '2026-05-14T08:03:00.000Z',
                updatedAt: '2026-05-14T08:03:00.000Z',
                checks: [],
              },
              queueJobId: 'queue-job-2',
            }),
        }),
      ),
    );

    await expect(
      requestMcpEndpointValidationRun('mcp-submission-1', 'endpoint-1'),
    ).resolves.toMatchObject({
      validationRun: {
        id: 'validation-run-2',
        status: 'queued',
        endpointSubmissionId: 'endpoint-1',
      },
      queueJobId: 'queue-job-2',
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1/endpoints/endpoint-1/validation-runs',
      { method: 'POST', credentials: 'include' },
    );
  });

  it('uses safe validation errors without exposing raw response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'developer_mcp_endpoint_validation_denied',
              message: 'Your Pine Connect account cannot validate that MCP endpoint submission.',
              reason: 'editable_submission_required',
              endpointUrl: 'https://mcp.swiggy.example/prod',
              authSecret: 'oauth-secret',
            }),
        }),
      ),
    );

    await expect(listMcpEndpointValidationRuns('mcp-submission-1')).rejects.toMatchObject({
      statusCode: 403,
      userMessage: 'Your Pine Connect account cannot validate that MCP endpoint submission.',
    });
  });

  it('lists safe MCP tool preview runs without backend endpoint or auth fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              previewRuns: [createToolPreviewRunResponse()],
            }),
        }),
      ),
    );

    const result = await listMcpToolPreviewRuns('mcp-submission-1');

    expect(result).toMatchObject({
      previewRuns: [
        {
          id: 'preview-run-1',
          status: 'completed',
          toolCount: 1,
          items: [
            {
              id: 'preview-item-1',
              wireName: 'swiggy_food__search_products',
              maskingStatus: 'masked',
              schemaFingerprint:
                'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
              suggestion: {
                suggestedDisplayName: 'Search catalog',
                suggestedRiskLevel: 'low',
              },
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('raw-token');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1/tool-previews',
      { credentials: 'include' },
    );
  });

  it('requests an MCP tool preview for an endpoint through a safe mutation call', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 201,
          json: () =>
            Promise.resolve({
              previewRun: createToolPreviewRunResponse(),
            }),
        }),
      ),
    );

    await expect(
      requestMcpToolPreviewRun('mcp-submission-1', 'endpoint-1'),
    ).resolves.toMatchObject({
      previewRun: {
        id: 'preview-run-1',
        status: 'completed',
        endpointSubmissionId: 'endpoint-1',
      },
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/mcp-server-submissions/mcp-submission-1/endpoints/endpoint-1/tool-previews',
      { method: 'POST', credentials: 'include' },
    );
  });

  it('updates advisory MCP tool preview suggestions through a safe mutation call', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              suggestion: {
                id: 'suggestion-1',
                previewItemId: 'preview-item-1',
                suggestedDisplayName: 'Search catalog',
                suggestedDescription: 'Read-only catalog search.',
                suggestedCategorySlug: 'commerce',
                suggestedRiskLevel: 'low',
                suggestedDefaultPermission: 'allow_after_connection',
                developerNotes: 'No checkout side effects.',
                updatedByUserId: 'developer-1',
                createdAt: '2026-05-14T08:04:00.000Z',
                updatedAt: '2026-05-14T08:04:01.000Z',
                rawProviderResponse: 'raw-token',
              },
            }),
        }),
      ),
    );

    const result = await updateMcpToolPreviewSuggestion('preview-item-1', {
      suggestedDisplayName: 'Search catalog',
      suggestedDescription: 'Read-only catalog search.',
      suggestedCategorySlug: 'commerce',
      suggestedRiskLevel: 'low',
      suggestedDefaultPermission: 'allow_after_connection',
      developerNotes: 'No checkout side effects.',
    });

    expect(result).toMatchObject({
      suggestion: {
        id: 'suggestion-1',
        previewItemId: 'preview-item-1',
        suggestedRiskLevel: 'low',
        developerNotes: 'No checkout side effects.',
      },
    });
    expect(JSON.stringify(result)).not.toContain('raw-token');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/tool-preview-items/preview-item-1/suggestion',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          suggestedDisplayName: 'Search catalog',
          suggestedDescription: 'Read-only catalog search.',
          suggestedCategorySlug: 'commerce',
          suggestedRiskLevel: 'low',
          suggestedDefaultPermission: 'allow_after_connection',
          developerNotes: 'No checkout side effects.',
        }),
        credentials: 'include',
      },
    );
  });

  it('uses safe MCP tool preview errors without exposing raw response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'developer_mcp_tool_preview_denied',
              message: 'Your Pine Connect account cannot preview that MCP endpoint submission.',
              reason: 'fresh_passed_validation_required',
              endpointUrl: 'https://mcp.swiggy.example/prod',
              authSecret: 'oauth-secret',
            }),
        }),
      ),
    );

    await expect(requestMcpToolPreviewRun('mcp-submission-1', 'endpoint-1')).rejects.toMatchObject({
      statusCode: 403,
      reason: 'fresh_passed_validation_required',
      userMessage: 'Your Pine Connect account cannot preview that MCP endpoint submission.',
    });
  });

  it('lists safe developer review feedback without internal events or unsafe metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              reviews: [createDeveloperReviewFeedbackResponse()],
            }),
        }),
      ),
    );

    const result = await listDeveloperReviewFeedback();

    expect(result).toMatchObject({
      reviews: [
        {
          item: {
            resourceType: 'provider_submission',
            resourceId: 'provider-submission-1',
            providerSlug: 'swiggy',
            title: 'Swiggy',
            status: 'changes_requested',
          },
          checklist: {
            validationReviewStatus: 'blocked',
            safeSummary: 'Validation evidence needs one more production-like run.',
          },
          validationSummary: { status: 'failed' },
          toolPreviewSummary: { status: 'passed' },
          events: [
            {
              eventType: 'comment_added',
              visibility: 'developer_visible',
              safeMessage: 'Please add validation evidence for the production endpoint.',
              metadata: {
                ticket: 'PC-123',
                nested: { safeReasonCode: 'validation_evidence_missing' },
              },
            },
          ],
        },
      ],
    });
    expect(result.reviews[0]?.events).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain('Internal reviewer note');
    expect(JSON.stringify(result)).not.toContain('bearer raw-token');
    expect(JSON.stringify(result)).not.toContain('rawProviderResponse');
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/developer/reviews', {
      credentials: 'include',
    });
  });

  it('reads one safe developer review feedback detail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              review: createDeveloperReviewFeedbackResponse({
                resourceType: 'mcp_server_submission',
                resourceId: 'mcp-submission-1',
                title: 'Swiggy Food MCP',
              }),
            }),
        }),
      ),
    );

    await expect(
      getDeveloperReviewFeedback('mcp_server_submission', 'mcp-submission-1'),
    ).resolves.toMatchObject({
      review: {
        item: {
          resourceType: 'mcp_server_submission',
          resourceId: 'mcp-submission-1',
          title: 'Swiggy Food MCP',
        },
        events: [{ visibility: 'developer_visible' }],
      },
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/developer/reviews/mcp_server_submission/mcp-submission-1',
      { credentials: 'include' },
    );
  });

  it('uses safe developer review feedback errors without exposing raw fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'developer_review_feedback_denied',
              message: 'Your Pine Connect account cannot access developer review feedback.',
              reason: 'provider_developer_role_required',
              refreshToken: 'provider-secret',
              authCode: 'secret-code',
            }),
        }),
      ),
    );

    await expect(listDeveloperReviewFeedback()).rejects.toMatchObject({
      statusCode: 403,
      reason: 'provider_developer_role_required',
      userMessage: 'Your Pine Connect account cannot access developer review feedback.',
    });
  });
});

function createToolPreviewRunResponse() {
  return {
    id: 'preview-run-1',
    serverSubmissionId: 'mcp-submission-1',
    endpointSubmissionId: 'endpoint-1',
    validationRunId: 'validation-run-1',
    providerId: 'provider-1',
    requestedByUserId: 'developer-1',
    requestId: 'request-preview-1',
    status: 'completed',
    environment: 'uat',
    safeFailureCode: null,
    safeFailureMessage: null,
    toolCount: 1,
    createdAt: '2026-05-14T08:03:00.000Z',
    updatedAt: '2026-05-14T08:03:01.000Z',
    completedAt: '2026-05-14T08:03:01.000Z',
    importedAt: null,
    importedByUserId: null,
    items: [
      {
        id: 'preview-item-1',
        previewRunId: 'preview-run-1',
        nativeName: 'search_products',
        wireName: 'swiggy_food__search_products',
        displayName: 'Search products',
        description: 'Search available products. [masked]',
        inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
        outputSchema: {},
        schemaFingerprint: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        maskingStatus: 'masked',
        safeWarnings: ['description_masked'],
        createdAt: '2026-05-14T08:03:01.000Z',
        updatedAt: '2026-05-14T08:03:01.000Z',
        endpointUrl: 'https://mcp.swiggy.example/food',
        authConfigRef: 'provider-auth-config:swiggy',
        rawProviderResponse: 'raw-token',
        suggestion: {
          id: 'suggestion-1',
          previewItemId: 'preview-item-1',
          suggestedDisplayName: 'Search catalog',
          suggestedDescription: 'Read-only catalog search.',
          suggestedCategorySlug: 'commerce',
          suggestedRiskLevel: 'low',
          suggestedDefaultPermission: 'allow_after_connection',
          developerNotes: 'No checkout side effects.',
          updatedByUserId: 'developer-1',
          createdAt: '2026-05-14T08:04:00.000Z',
          updatedAt: '2026-05-14T08:04:01.000Z',
        },
      },
    ],
  };
}

function createDeveloperReviewFeedbackResponse(
  overrides: Partial<{
    readonly resourceType: 'provider_submission' | 'mcp_server_submission';
    readonly resourceId: string;
    readonly title: string;
  }> = {},
) {
  const resourceType = overrides.resourceType ?? 'provider_submission';
  const resourceId = overrides.resourceId ?? 'provider-submission-1';
  return {
    item: {
      resourceType,
      resourceId,
      providerId: 'provider-1',
      providerSlug: 'swiggy',
      title: overrides.title ?? 'Swiggy',
      status: 'changes_requested',
      riskSummary: 'medium',
      validationStatus: 'failed',
      toolPreviewStatus: 'passed',
      securityReviewStatus: 'required',
      lastActivityAt: '2026-05-14T08:10:00.000Z',
      endpointUrl: 'https://mcp.swiggy.example/food',
      authSecret: 'oauth-secret',
    },
    checklist: {
      id: 'checklist-1',
      resourceType,
      resourceId,
      providerId: 'provider-1',
      securityReviewStatus: 'required',
      validationReviewStatus: 'blocked',
      toolPreviewReviewStatus: 'passed',
      riskReviewStatus: 'required',
      productionGateStatus: 'required',
      safeSummary: 'Validation evidence needs one more production-like run.',
      updatedByUserId: 'pine-reviewer-1',
      createdAt: '2026-05-14T08:09:00.000Z',
      updatedAt: '2026-05-14T08:10:00.000Z',
      rawProviderResponse: 'bearer raw-token',
    },
    validationSummary: { status: 'failed', endpointUrl: 'https://mcp.swiggy.example/food' },
    toolPreviewSummary: { status: 'passed', authConfigRef: 'provider-auth-config:swiggy' },
    events: [
      {
        id: 'event-1',
        resourceType,
        resourceId,
        providerId: 'provider-1',
        actorUserId: 'pine-reviewer-1',
        eventType: 'comment_added',
        decision: 'deny',
        visibility: 'developer_visible',
        safeMessage: 'Please add validation evidence for the production endpoint.',
        safeReasonCode: 'validation_evidence_missing',
        metadata: {
          ticket: 'PC-123',
          rawProviderResponse: 'bearer raw-token',
          callbackUrl: 'https://mcp.swiggy.example/food',
          nested: {
            safeReasonCode: 'validation_evidence_missing',
            authSecret: 'oauth-secret',
          },
        },
        requestId: 'request-1',
        createdAt: '2026-05-14T08:10:00.000Z',
      },
      {
        id: 'event-2',
        resourceType,
        resourceId,
        providerId: 'provider-1',
        actorUserId: 'pine-reviewer-1',
        eventType: 'comment_added',
        decision: 'deny',
        visibility: 'internal',
        safeMessage: 'Internal reviewer note',
        safeReasonCode: 'internal_note',
        metadata: { ticket: 'PC-internal' },
        requestId: 'request-2',
        createdAt: '2026-05-14T08:11:00.000Z',
      },
    ],
  };
}
