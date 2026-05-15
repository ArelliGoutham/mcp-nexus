import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addAdminSubmissionReviewComment,
  applyAdminSubmissionReviewDecision,
  getAdminSubmissionReview,
  importAdminMcpToolPreviewRun,
  listAdminMcpEndpointValidationRuns,
  listAdminMcpServerSubmissions,
  listAdminMcpToolPreviewRuns,
  listAdminProviderSubmissions,
  listAdminSubmissionReviews,
  reviewAdminMcpServerSubmission,
  reviewAdminProviderSubmission,
  updateAdminSubmissionReviewChecklist,
} from './admin-api-client.js';

describe('admin-api-client provider submissions', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    vi.restoreAllMocks();
  });

  it('lists safe provider submissions for admin review', async () => {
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
                  submittedByUserId: 'developer-1',
                  reviewedByUserId: null,
                  status: 'submitted',
                  providerSlug: 'swiggy',
                  providerDisplayName: 'Swiggy',
                  description: 'Quick commerce provider.',
                  supportEmail: 'support@swiggy.example',
                  supportUrl: null,
                  businessWebsiteUrl: 'https://swiggy.example',
                  documentationUrl: null,
                  categorySlug: 'quick-commerce',
                  businessMetadata: { operatingCountries: ['IN'] },
                  reviewComment: null,
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:01:00.000Z',
                  submittedAt: '2026-05-14T08:02:00.000Z',
                  reviewedAt: null,
                  refreshToken: 'provider-secret',
                },
              ],
            }),
        }),
      ),
    );

    await expect(listAdminProviderSubmissions()).resolves.toMatchObject({
      submissions: [
        {
          id: 'submission-1',
          providerSlug: 'swiggy',
          providerDisplayName: 'Swiggy',
          status: 'submitted',
          businessMetadata: { operatingCountries: ['IN'] },
        },
      ],
    });
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/provider-submissions', {
      credentials: 'include',
    });
  });

  it('reviews a submitted provider submission without exposing unsafe response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                id: 'submission-1',
                providerId: 'provider-1',
                createdByUserId: 'developer-1',
                updatedByUserId: 'developer-1',
                submittedByUserId: 'developer-1',
                reviewedByUserId: 'admin-1',
                status: 'approved',
                providerSlug: 'swiggy',
                providerDisplayName: 'Swiggy',
                description: 'Quick commerce provider.',
                supportEmail: 'support@swiggy.example',
                supportUrl: null,
                businessWebsiteUrl: null,
                documentationUrl: null,
                categorySlug: null,
                businessMetadata: {},
                reviewComment: null,
                createdAt: '2026-05-14T08:00:00.000Z',
                updatedAt: '2026-05-14T08:03:00.000Z',
                submittedAt: '2026-05-14T08:02:00.000Z',
                reviewedAt: '2026-05-14T08:03:00.000Z',
                token: 'raw-token',
              },
            }),
        }),
      ),
    );

    await expect(
      reviewAdminProviderSubmission('submission-1', {
        decision: 'approve',
        reviewComment: null,
      }),
    ).resolves.toMatchObject({
      submission: {
        id: 'submission-1',
        status: 'approved',
        reviewedByUserId: 'admin-1',
      },
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/provider-submissions/submission-1/review',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', reviewComment: null }),
        credentials: 'include',
      },
    );
  });

  it('maps provider submission review API failures to safe admin messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 404,
          json: () =>
            Promise.resolve({
              error: 'provider_submission_not_found',
              message: 'Pine Connect could not find a submitted provider submission to review.',
              endpointUrl: 'https://provider.example.test/mcp?token=raw-token',
            }),
        }),
      ),
    );

    await expect(
      reviewAdminProviderSubmission('missing-submission', {
        decision: 'reject',
        reviewComment: 'Not enough profile detail.',
      }),
    ).rejects.toThrow('Pine Connect could not find a submitted provider submission to review.');
  });

  it('lists safe MCP tool preview evidence for admin review', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              previewRuns: [
                {
                  id: 'preview-run-1',
                  serverSubmissionId: 'mcp-submission-1',
                  endpointSubmissionId: 'endpoint-submission-1',
                  validationRunId: 'validation-run-1',
                  providerId: 'provider-1',
                  requestedByUserId: 'developer-1',
                  requestId: 'request-1',
                  status: 'completed',
                  environment: 'local',
                  safeFailureCode: null,
                  safeFailureMessage: null,
                  toolCount: 1,
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:01:00.000Z',
                  completedAt: '2026-05-14T08:01:00.000Z',
                  importedAt: null,
                  importedByUserId: null,
                  items: [
                    {
                      id: 'preview-item-1',
                      previewRunId: 'preview-run-1',
                      nativeName: 'create_order',
                      wireName: 'swiggy__create_order',
                      displayName: 'Create order',
                      description: 'Create an order.',
                      inputSchema: { type: 'object', properties: { cartId: { type: 'string' } } },
                      outputSchema: { type: 'object', properties: {} },
                      schemaFingerprint: 'sha256:abc123',
                      maskingStatus: 'clean',
                      safeWarnings: ['examples removed'],
                      createdAt: '2026-05-14T08:00:00.000Z',
                      updatedAt: '2026-05-14T08:00:00.000Z',
                      suggestion: {
                        id: 'suggestion-1',
                        previewItemId: 'preview-item-1',
                        suggestedDisplayName: 'Place order',
                        suggestedDescription: 'Place an ecommerce order.',
                        suggestedCategorySlug: 'commerce',
                        suggestedRiskLevel: 'high',
                        suggestedDefaultPermission: 'ask_user',
                        developerNotes: null,
                        updatedByUserId: 'developer-1',
                        createdAt: '2026-05-14T08:00:00.000Z',
                        updatedAt: '2026-05-14T08:01:00.000Z',
                      },
                      endpointUrl: 'https://mcp.swiggy.example/in?token=raw-token',
                      authConfigRef: 'provider-auth-config:swiggy',
                      authMetadata: { clientSecret: 'raw-client-secret' },
                    },
                  ],
                  providerResponseBody: '{"token":"raw"}',
                },
              ],
            }),
        }),
      ),
    );

    const result = await listAdminMcpToolPreviewRuns('mcp-submission-1');

    expect(result).toMatchObject({
      previewRuns: [
        {
          id: 'preview-run-1',
          status: 'completed',
          toolCount: 1,
          items: [
            {
              nativeName: 'create_order',
              wireName: 'swiggy__create_order',
              schemaFingerprint: 'sha256:abc123',
              maskingStatus: 'clean',
              suggestion: {
                suggestedDisplayName: 'Place order',
                suggestedRiskLevel: 'high',
                developerNotes: null,
              },
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('raw-client-secret');
    expect(JSON.stringify(result)).not.toContain('providerResponseBody');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/mcp-server-submissions/mcp-submission-1/tool-previews',
      { credentials: 'include' },
    );
  });

  it('imports a safe MCP tool preview run into admin tool review', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              previewRun: {
                id: 'preview-run-1',
                serverSubmissionId: 'mcp-submission-1',
                endpointSubmissionId: 'endpoint-submission-1',
                validationRunId: 'validation-run-1',
                providerId: 'provider-1',
                requestedByUserId: 'developer-1',
                requestId: 'request-1',
                status: 'completed',
                environment: 'local',
                safeFailureCode: null,
                safeFailureMessage: null,
                toolCount: 1,
                createdAt: '2026-05-14T08:00:00.000Z',
                updatedAt: '2026-05-14T08:01:00.000Z',
                completedAt: '2026-05-14T08:01:00.000Z',
                importedAt: '2026-05-14T08:02:00.000Z',
                importedByUserId: 'admin-1',
                items: [],
              },
              tools: [
                {
                  id: 'tool-1',
                  providerSlug: 'swiggy',
                  mcpServerSlug: 'instamart',
                  name: 'create_order',
                  wireName: 'swiggy__create_order',
                  displayName: 'Place order',
                  description: 'Place an ecommerce order.',
                  inputSchema: { type: 'object', properties: { cartId: { type: 'string' } } },
                  outputSchema: { type: 'object', properties: {} },
                  requiredScopes: [],
                  riskLevel: 'medium',
                  defaultPermission: 'ask_user',
                  defaultVisibility: 'hidden',
                  status: 'draft',
                  discoveredAt: '2026-05-14T08:02:00.000Z',
                  endpointUrl: 'https://mcp.swiggy.example/in?token=raw-token',
                },
              ],
            }),
        }),
      ),
    );

    const result = await importAdminMcpToolPreviewRun('preview-run-1');

    expect(result).toMatchObject({
      previewRun: {
        id: 'preview-run-1',
        importedAt: '2026-05-14T08:02:00.000Z',
        importedByUserId: 'admin-1',
      },
      tools: [
        {
          id: 'tool-1',
          wireName: 'swiggy__create_order',
          displayName: 'Place order',
          defaultPermission: 'ask_user',
          defaultVisibility: 'hidden',
          status: 'draft',
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example');
    expect(JSON.stringify(result)).not.toContain('raw-token');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/tool-preview-runs/preview-run-1/import',
      { method: 'POST', credentials: 'include' },
    );
  });

  it('maps MCP tool preview import failures to safe admin messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          json: () =>
            Promise.resolve({
              error: 'mcp_tool_preview_import_denied',
              message: 'Your Pine Connect admin account cannot import that MCP tool preview.',
              reason: 'security_admin_required_for_high_risk_preview_import',
              endpointUrl: 'https://mcp.swiggy.example/in?token=raw-token',
            }),
        }),
      ),
    );

    await expect(importAdminMcpToolPreviewRun('preview-run-1')).rejects.toThrow(
      'Your Pine Connect admin account cannot import that MCP tool preview.',
    );
  });

  it('lists safe MCP server submissions for admin review without unsafe endpoint fields', async () => {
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
                  submittedByUserId: 'developer-1',
                  reviewedByUserId: null,
                  status: 'submitted',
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
                      environment: 'prod',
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
                    },
                  ],
                  createdAt: '2026-05-14T08:00:00.000Z',
                  updatedAt: '2026-05-14T08:01:00.000Z',
                  submittedAt: '2026-05-14T08:02:00.000Z',
                  reviewedAt: null,
                },
              ],
            }),
        }),
      ),
    );

    const result = await listAdminMcpServerSubmissions();

    expect(result).toMatchObject({
      submissions: [
        {
          id: 'mcp-submission-1',
          status: 'submitted',
          mcpServerSlug: 'swiggy-food',
          endpoints: [
            {
              environment: 'prod',
              endpointHost: 'mcp.swiggy.example',
              endpointPath: '/food',
              hasAuthConfigRef: true,
              hasAuthMetadata: true,
              hasAuthSecret: true,
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('oauth-secret');
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/mcp-server-submissions', {
      credentials: 'include',
    });
  });

  it('reviews a submitted MCP server submission without exposing unsafe response fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                id: 'mcp-submission-1',
                providerId: 'provider-1',
                mcpServerId: 'mcp-1',
                createdByUserId: 'developer-1',
                updatedByUserId: 'developer-1',
                submittedByUserId: 'developer-1',
                reviewedByUserId: 'admin-1',
                status: 'approved',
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
                    environment: 'prod',
                    endpointHost: 'mcp.swiggy.example',
                    endpointPath: '/food',
                    transport: 'streamable_http',
                    authType: 'oauth2',
                    hasAuthConfigRef: true,
                    hasAuthMetadata: true,
                    hasAuthSecret: true,
                    status: 'active',
                    createdAt: '2026-05-14T08:00:00.000Z',
                    updatedAt: '2026-05-14T08:03:00.000Z',
                    endpointUrl: 'https://mcp.swiggy.example/food',
                  },
                ],
                createdAt: '2026-05-14T08:00:00.000Z',
                updatedAt: '2026-05-14T08:03:00.000Z',
                submittedAt: '2026-05-14T08:02:00.000Z',
                reviewedAt: '2026-05-14T08:03:00.000Z',
              },
            }),
        }),
      ),
    );

    const result = await reviewAdminMcpServerSubmission('mcp-submission-1', {
      decision: 'approve',
      reviewComment: null,
    });

    expect(result).toMatchObject({
      submission: {
        id: 'mcp-submission-1',
        status: 'approved',
        reviewedByUserId: 'admin-1',
      },
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/food');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/mcp-server-submissions/mcp-submission-1/review',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', reviewComment: null }),
        credentials: 'include',
      },
    );
  });

  it('lists safe MCP endpoint validation evidence for admin review', async () => {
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
                  endpointSubmissionId: 'endpoint-submission-1',
                  providerId: 'provider-1',
                  requestedByUserId: 'developer-1',
                  requestId: 'request-1',
                  queueJobId: 'queue-job-1',
                  status: 'failed',
                  environment: 'local',
                  transport: 'streamable_http',
                  authType: 'oauth2',
                  endpointHost: 'mcp.swiggy.example',
                  endpointPath: '/in',
                  safeSummary: 'OAuth metadata could not be reached.',
                  safeFailureCode: 'oauth_metadata_unreachable',
                  safeFailureMessage: 'Provider OAuth metadata is unreachable.',
                  attemptCount: 1,
                  durationMs: 120,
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
                      durationMs: 119,
                      safeMetadata: {
                        metadataReachable: false,
                        providerResponse: 'raw provider body must not survive',
                      },
                      createdAt: '2026-05-14T08:00:00.000Z',
                      updatedAt: '2026-05-14T08:01:02.000Z',
                      endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
                    },
                  ],
                  endpointUrl: 'https://mcp.swiggy.example/in?token=raw',
                  authConfigRef: 'provider-auth-config:swiggy',
                  authSecret: 'oauth-secret',
                },
              ],
            }),
        }),
      ),
    );

    const result = await listAdminMcpEndpointValidationRuns('mcp-submission-1');

    expect(result).toMatchObject({
      validationRuns: [
        {
          id: 'validation-run-1',
          status: 'failed',
          endpointSubmissionId: 'endpoint-submission-1',
          endpointHost: 'mcp.swiggy.example',
          endpointPath: '/in',
          safeFailureMessage: 'Provider OAuth metadata is unreachable.',
          checks: [
            {
              checkType: 'oauth_metadata',
              status: 'failed',
              safeMessage: 'Provider OAuth metadata is unreachable.',
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://mcp.swiggy.example/in?token=raw');
    expect(JSON.stringify(result)).not.toContain('provider-auth-config:swiggy');
    expect(JSON.stringify(result)).not.toContain('oauth-secret');
    expect(JSON.stringify(result)).not.toContain('raw provider body');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/mcp-server-submissions/mcp-submission-1/validation-runs',
      { credentials: 'include' },
    );
  });

  it('sends a safe validation override reason when reviewing an MCP server submission', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              submission: {
                id: 'mcp-submission-1',
                providerId: 'provider-1',
                mcpServerId: 'mcp-1',
                createdByUserId: 'developer-1',
                updatedByUserId: 'developer-1',
                submittedByUserId: 'developer-1',
                reviewedByUserId: 'admin-1',
                status: 'approved',
                providerSlug: 'swiggy',
                mcpServerSlug: 'swiggy-food',
                mcpServerDisplayName: 'Swiggy Food',
                description: 'Food ordering MCP.',
                categorySlug: 'food',
                authBoundary: 'provider',
                reviewComment: null,
                endpoints: [],
                createdAt: '2026-05-14T08:00:00.000Z',
                updatedAt: '2026-05-14T08:03:00.000Z',
                submittedAt: '2026-05-14T08:02:00.000Z',
                reviewedAt: '2026-05-14T08:03:00.000Z',
              },
            }),
        }),
      ),
    );

    await reviewAdminMcpServerSubmission('mcp-submission-1', {
      decision: 'approve',
      reviewComment: null,
      validationOverrideReason: 'Security admin accepted provider evidence ticket PC-123.',
    });

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/admin/mcp-server-submissions/mcp-submission-1/review',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          decision: 'approve',
          reviewComment: null,
          validationOverrideReason: 'Security admin accepted provider evidence ticket PC-123.',
        }),
        credentials: 'include',
      },
    );
  });

  it('maps MCP server submission review API failures to safe admin messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 404,
          json: () =>
            Promise.resolve({
              error: 'mcp_server_submission_not_found',
              message: 'Pine Connect could not find a submitted MCP server submission to review.',
              endpointUrl: 'https://provider.example.test/mcp?token=raw-token',
            }),
        }),
      ),
    );

    await expect(
      reviewAdminMcpServerSubmission('missing-submission', {
        decision: 'reject',
        reviewComment: 'Endpoint ownership is unclear.',
      }),
    ).rejects.toThrow('Pine Connect could not find a submitted MCP server submission to review.');
  });

  it('maps MCP endpoint validation evidence failures to safe admin messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 503,
          json: () =>
            Promise.resolve({
              error: 'mcp_endpoint_validation_evidence_unavailable',
              message: 'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
              endpointUrl: 'https://provider.example.test/mcp?token=raw-token',
            }),
        }),
      ),
    );

    await expect(listAdminMcpEndpointValidationRuns('mcp-submission-1')).rejects.toThrow(
      'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
    );
  });
});

describe('admin-api-client unified submission reviews', () => {
  const providerSubmissionId = '11111111-1111-4111-8111-111111111111';
  const mcpSubmissionId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    vi.restoreAllMocks();
  });

  it('lists unified provider and MCP submission review queue items safely', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              reviews: [
                {
                  resourceType: 'provider_submission',
                  resourceId: providerSubmissionId,
                  providerId: 'provider-1',
                  providerSlug: 'swiggy',
                  title: 'Swiggy',
                  status: 'submitted',
                  riskSummary: 'ready',
                  validationStatus: 'not_required',
                  toolPreviewStatus: 'not_required',
                  securityReviewStatus: 'passed',
                  lastActivityAt: '2026-05-15T08:00:00.000Z',
                  endpointUrl: 'https://provider.example.test/mcp?token=raw',
                },
                {
                  resourceType: 'mcp_server_submission',
                  resourceId: mcpSubmissionId,
                  providerId: 'provider-1',
                  providerSlug: 'swiggy',
                  title: 'Swiggy Food',
                  status: 'submitted',
                  riskSummary: 'production gate required',
                  validationStatus: 'passed',
                  toolPreviewStatus: 'required',
                  securityReviewStatus: 'required',
                  lastActivityAt: '2026-05-15T08:01:00.000Z',
                  authConfigRef: 'raw-auth-ref',
                },
              ],
            }),
        }),
      ),
    );

    const result = await listAdminSubmissionReviews();

    expect(result).toMatchObject({
      reviews: [
        {
          resourceType: 'provider_submission',
          resourceId: providerSubmissionId,
          title: 'Swiggy',
          securityReviewStatus: 'passed',
        },
        {
          resourceType: 'mcp_server_submission',
          resourceId: mcpSubmissionId,
          title: 'Swiggy Food',
          validationStatus: 'passed',
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('https://provider.example.test');
    expect(JSON.stringify(result)).not.toContain('raw-auth-ref');
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/admin/reviews', {
      credentials: 'include',
    });
  });

  it('reads a unified submission review detail with sanitized events and evidence statuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              review: {
                item: {
                  resourceType: 'mcp_server_submission',
                  resourceId: mcpSubmissionId,
                  providerId: 'provider-1',
                  providerSlug: 'swiggy',
                  title: 'Swiggy Food',
                  status: 'submitted',
                  riskSummary: 'production gate required',
                  validationStatus: 'passed',
                  toolPreviewStatus: 'required',
                  securityReviewStatus: 'required',
                  lastActivityAt: '2026-05-15T08:01:00.000Z',
                  endpointUrl: 'https://provider.example.test/mcp?token=raw',
                },
                checklist: {
                  id: 'checklist-1',
                  resourceType: 'mcp_server_submission',
                  resourceId: mcpSubmissionId,
                  providerId: 'provider-1',
                  securityReviewStatus: 'required',
                  validationReviewStatus: 'passed',
                  toolPreviewReviewStatus: 'required',
                  riskReviewStatus: 'required',
                  productionGateStatus: 'required',
                  safeSummary: 'Security review required for high-risk tools.',
                  updatedByUserId: 'admin-1',
                  createdAt: '2026-05-15T08:00:00.000Z',
                  updatedAt: '2026-05-15T08:01:00.000Z',
                },
                validationSummary: { status: 'passed' },
                toolPreviewSummary: { status: 'completed' },
                events: [
                  {
                    id: 'event-1',
                    resourceType: 'mcp_server_submission',
                    resourceId: mcpSubmissionId,
                    providerId: 'provider-1',
                    actorUserId: 'admin-1',
                    eventType: 'admin.review_comment_added',
                    decision: 'none',
                    visibility: 'developer_visible',
                    safeMessage: 'Please provide production evidence.',
                    safeReasonCode: 'developer_feedback',
                    metadata: {
                      safeTicket: 'PC-123',
                      endpointUrl: 'https://provider.example.test/mcp?token=raw',
                      providerResponseBody: '{"token":"raw"}',
                    },
                    requestId: 'request-1',
                    createdAt: '2026-05-15T08:02:00.000Z',
                    authMetadata: { clientSecret: 'raw-secret' },
                  },
                ],
              },
            }),
        }),
      ),
    );

    const result = await getAdminSubmissionReview('mcp_server_submission', mcpSubmissionId);

    expect(result).toMatchObject({
      review: {
        item: {
          resourceType: 'mcp_server_submission',
          title: 'Swiggy Food',
          validationStatus: 'passed',
        },
        checklist: {
          productionGateStatus: 'required',
          safeSummary: 'Security review required for high-risk tools.',
        },
        validationSummary: { status: 'passed' },
        toolPreviewSummary: { status: 'completed' },
        events: [
          {
            eventType: 'admin.review_comment_added',
            visibility: 'developer_visible',
            safeMessage: 'Please provide production evidence.',
            metadata: { safeTicket: 'PC-123' },
          },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toContain('https://provider.example.test');
    expect(JSON.stringify(result)).not.toContain('providerResponseBody');
    expect(JSON.stringify(result)).not.toContain('raw-secret');
    expect(fetch).toHaveBeenCalledWith(
      `http://localhost:4000/admin/reviews/mcp_server_submission/${mcpSubmissionId}`,
      { credentials: 'include' },
    );
  });

  it('adds an internal review comment and maps unsafe comment failures safely', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: () =>
          Promise.resolve({
            event: {
              id: 'event-2',
              resourceType: 'mcp_server_submission',
              resourceId: mcpSubmissionId,
              providerId: 'provider-1',
              actorUserId: 'admin-1',
              eventType: 'admin.review_comment_added',
              decision: 'none',
              visibility: 'internal',
              safeMessage: 'Security review accepted.',
              safeReasonCode: 'internal_note',
              metadata: { endpointUrl: 'https://provider.example.test/mcp?token=raw' },
              requestId: 'request-2',
              createdAt: '2026-05-15T08:03:00.000Z',
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () =>
          Promise.resolve({
            error: 'unsafe_review_comment',
            message: 'Pine Connect rejected that review comment because it may contain unsafe material.',
            endpointUrl: 'https://provider.example.test/mcp?token=raw',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      addAdminSubmissionReviewComment('mcp_server_submission', mcpSubmissionId, {
        visibility: 'internal',
        message: 'Security review accepted.',
      }),
    ).resolves.toMatchObject({
      event: {
        visibility: 'internal',
        safeMessage: 'Security review accepted.',
        metadata: {},
      },
    });

    await expect(
      addAdminSubmissionReviewComment('mcp_server_submission', mcpSubmissionId, {
        visibility: 'developer_visible',
        message: 'raw-token',
      }),
    ).rejects.toThrow('Pine Connect rejected that review comment because it may contain unsafe material.');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `http://localhost:4000/admin/reviews/mcp_server_submission/${mcpSubmissionId}/comments`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visibility: 'internal', message: 'Security review accepted.' }),
        credentials: 'include',
      },
    );
  });

  it('updates review checklist gates and maps denied checklist updates safely', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            checklist: {
              id: 'checklist-1',
              resourceType: 'mcp_server_submission',
              resourceId: mcpSubmissionId,
              providerId: 'provider-1',
              securityReviewStatus: 'passed',
              validationReviewStatus: 'passed',
              toolPreviewReviewStatus: 'passed',
              riskReviewStatus: 'passed',
              productionGateStatus: 'passed',
              safeSummary: 'Ready for approval.',
              updatedByUserId: 'admin-1',
              createdAt: '2026-05-15T08:00:00.000Z',
              updatedAt: '2026-05-15T08:04:00.000Z',
              authConfigRef: 'raw-auth-ref',
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: () =>
          Promise.resolve({
            error: 'insufficient_admin_role',
            message: 'Pine Connect could not apply that review checklist update.',
            reason: 'security_admin_required',
            authConfigRef: 'raw-auth-ref',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      updateAdminSubmissionReviewChecklist('mcp_server_submission', mcpSubmissionId, {
        securityReviewStatus: 'passed',
        productionGateStatus: 'passed',
        safeSummary: 'Ready for approval.',
      }),
    ).resolves.toMatchObject({
      checklist: {
        securityReviewStatus: 'passed',
        productionGateStatus: 'passed',
        safeSummary: 'Ready for approval.',
      },
    });

    await expect(
      updateAdminSubmissionReviewChecklist('mcp_server_submission', mcpSubmissionId, {
        securityReviewStatus: 'passed',
      }),
    ).rejects.toThrow('Pine Connect could not apply that review checklist update.');

    const firstFetchResult = fetchMock.mock.results[0];
    if (firstFetchResult === undefined) {
      throw new Error('Expected checklist update fetch to be called.');
    }
    expect(JSON.stringify(await firstFetchResult.value)).not.toContain('raw-auth-ref');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `http://localhost:4000/admin/reviews/mcp_server_submission/${mcpSubmissionId}/checklist`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          securityReviewStatus: 'passed',
          productionGateStatus: 'passed',
          safeSummary: 'Ready for approval.',
        }),
        credentials: 'include',
      },
    );
  });

  it('applies a review decision and maps decision gate failures safely', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            submission: {
              id: mcpSubmissionId,
              status: 'approved',
              reviewComment: 'Approved.',
              endpointUrl: 'https://provider.example.test/mcp?token=raw',
            },
            event: {
              id: 'event-3',
              resourceType: 'mcp_server_submission',
              resourceId: mcpSubmissionId,
              providerId: 'provider-1',
              actorUserId: 'admin-1',
              eventType: 'admin.review_decision_applied',
              decision: 'allow',
              visibility: 'developer_visible',
              safeMessage: 'Approved.',
              safeReasonCode: 'approved',
              metadata: { decision: 'approve', providerResponseBody: '{"token":"raw"}' },
              requestId: 'request-3',
              createdAt: '2026-05-15T08:05:00.000Z',
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: () =>
          Promise.resolve({
            error: 'submission_review_decision_denied',
            message: 'Pine Connect denied that submission review decision.',
            reason: 'production_gate_required',
            providerResponseBody: '{"token":"raw"}',
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      applyAdminSubmissionReviewDecision('mcp_server_submission', mcpSubmissionId, {
        decision: 'approve',
        message: 'Approved.',
      }),
    ).resolves.toMatchObject({
      submission: {
        id: mcpSubmissionId,
        status: 'approved',
      },
      event: {
        decision: 'allow',
        safeMessage: 'Approved.',
        metadata: { decision: 'approve' },
      },
    });

    await expect(
      applyAdminSubmissionReviewDecision('mcp_server_submission', mcpSubmissionId, {
        decision: 'approve',
      }),
    ).rejects.toThrow('Pine Connect denied that submission review decision.');

    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('providerResponseBody');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `http://localhost:4000/admin/reviews/mcp_server_submission/${mcpSubmissionId}/decision`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', message: 'Approved.' }),
        credentials: 'include',
      },
    );
  });
});
