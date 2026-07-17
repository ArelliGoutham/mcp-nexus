import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDeveloperMarketplaceListingDraft,
  DeveloperApiError,
  type DeveloperSessionResponse,
  type DeveloperReviewFeedbackDetail,
  createMcpServerSubmissionDraft,
  createProviderSubmissionDraft,
  getDeveloperSession,
  getProviderAnalyticsReport,
  getProviderAnalyticsSummary,
  listDeveloperMarketplaceListingBadges,
  listDeveloperMarketplaceListings,
  listDeveloperReviewFeedback,
  listMcpEndpointValidationRuns,
  listMcpToolPreviewRuns,
  listMcpServerSubmissions,
  listProviderSubmissions,
  requestMcpEndpointValidationRun,
  requestMcpToolPreviewRun,
  submitDeveloperMarketplaceListingDraft,
  submitMcpServerSubmissionDraft,
  submitProviderSubmissionDraft,
  updateMcpToolPreviewSuggestion,
  updateMcpServerSubmissionDraft,
  updateProviderSubmissionDraft,
  type ProviderAnalyticsSummary,
} from '../../lib/developer-api-client.js';
import type * as DeveloperApiClientModule from '../../lib/developer-api-client.js';
import {
  logoutKeycloakSession,
  logoutSession,
} from '../../lib/connector-api-client.js';
import { DeveloperPortalView } from './developer-portal-view.js';

vi.mock('../../lib/developer-api-client.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    createDeveloperMarketplaceListingDraft: vi.fn(),
    createMcpServerSubmissionDraft: vi.fn(),
    createProviderSubmissionDraft: vi.fn(),
    getDeveloperSession: vi.fn(),
    getProviderAnalyticsReport: vi.fn(),
    getProviderAnalyticsSummary: vi.fn(),
    listDeveloperMarketplaceListings: vi.fn(),
    listDeveloperMarketplaceListingBadges: vi.fn(),
    listDeveloperReviewFeedback: vi.fn(),
    listMcpEndpointValidationRuns: vi.fn(),
    listMcpToolPreviewRuns: vi.fn(),
    listMcpServerSubmissions: vi.fn(),
    listProviderSubmissions: vi.fn(),
    requestMcpEndpointValidationRun: vi.fn(),
    requestMcpToolPreviewRun: vi.fn(),
    submitDeveloperMarketplaceListingDraft: vi.fn(),
    submitMcpServerSubmissionDraft: vi.fn(),
    submitProviderSubmissionDraft: vi.fn(),
    updateDeveloperMarketplaceListingDraft: vi.fn(),
    updateMcpToolPreviewSuggestion: vi.fn(),
    updateMcpServerSubmissionDraft: vi.fn(),
    updateProviderSubmissionDraft: vi.fn(),
  };
});

vi.mock('../../lib/connector-api-client.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    logoutKeycloakSession: vi.fn(),
    logoutSession: vi.fn(),
  };
});

const developerSession = {
  authenticated: true,
  user: {
    id: 'developer-1',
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
      userId: 'developer-1',
      userSubject: 'keycloak|developer',
      userEmail: 'developer@example.test',
      displayName: 'Developer User',
      membershipRole: 'developer',
      status: 'active',
    },
    {
      id: 'membership-2',
      providerId: 'provider-2',
      providerSlug: 'pinecommerce',
      providerDisplayName: 'Pinecommerce',
      userId: 'developer-1',
      userSubject: 'keycloak|developer',
      userEmail: 'developer@example.test',
      displayName: 'Developer User',
      membershipRole: 'owner',
      status: 'active',
    },
  ],
} satisfies DeveloperSessionResponse;

describe('DeveloperPortalView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getDeveloperSession).mockResolvedValue(developerSession);
    vi.mocked(getProviderAnalyticsSummary).mockResolvedValue(createProviderAnalyticsSummary());
    vi.mocked(getProviderAnalyticsReport).mockResolvedValue(createProviderAnalyticsReport());
    vi.mocked(listProviderSubmissions).mockResolvedValue({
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
          description: 'Quick commerce provider profile.',
          supportEmail: 'support@swiggy.example',
          supportUrl: null,
          businessWebsiteUrl: 'https://swiggy.example',
          documentationUrl: null,
          categorySlug: 'quick-commerce',
          businessMetadata: { operatingCountries: ['IN'] },
          reviewComment: null,
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
          submittedAt: null,
          reviewedAt: null,
        },
        {
          id: 'submission-2',
          providerId: 'provider-2',
          createdByUserId: 'developer-1',
          updatedByUserId: 'developer-1',
          submittedByUserId: 'developer-1',
          reviewedByUserId: null,
          status: 'submitted',
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pinecommerce',
          description: null,
          supportEmail: 'support@pinecommerce.example',
          supportUrl: null,
          businessWebsiteUrl: null,
          documentationUrl: null,
          categorySlug: null,
          businessMetadata: {},
          reviewComment: null,
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
          submittedAt: '2026-05-14T08:02:00.000Z',
          reviewedAt: null,
        },
      ],
    });
    vi.mocked(listMcpServerSubmissions).mockResolvedValue({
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
            },
          ],
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
          submittedAt: null,
          reviewedAt: null,
        },
        {
          id: 'mcp-submission-2',
          providerId: 'provider-1',
          mcpServerId: 'mcp-server-1',
          createdByUserId: 'developer-1',
          updatedByUserId: 'developer-1',
          submittedByUserId: 'developer-1',
          reviewedByUserId: 'admin-1',
          status: 'approved',
          providerSlug: 'swiggy',
          mcpServerSlug: 'swiggy-marketplace-food',
          mcpServerDisplayName: 'Swiggy Marketplace Food',
          description: 'Food ordering MCP.',
          categorySlug: 'food',
          authBoundary: 'provider',
          reviewComment: null,
          endpoints: [],
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
          submittedAt: '2026-05-14T08:02:00.000Z',
          reviewedAt: '2026-05-14T08:03:00.000Z',
        },
        {
          id: 'mcp-submission-3',
          providerId: 'provider-2',
          mcpServerId: 'mcp-server-2',
          createdByUserId: 'developer-1',
          updatedByUserId: 'developer-1',
          submittedByUserId: 'developer-1',
          reviewedByUserId: 'admin-1',
          status: 'approved',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'pinecommerce-catalog',
          mcpServerDisplayName: 'Pinecommerce Catalog',
          description: 'Catalog MCP.',
          categorySlug: 'catalog',
          authBoundary: 'provider',
          reviewComment: null,
          endpoints: [],
          createdAt: '2026-05-14T08:00:00.000Z',
          updatedAt: '2026-05-14T08:00:00.000Z',
          submittedAt: '2026-05-14T08:02:00.000Z',
          reviewedAt: '2026-05-14T08:03:00.000Z',
        },
      ],
    });
    const marketplaceListing = {
      id: 'listing-1',
      providerId: 'provider-1',
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      mcpServerId: 'mcp-server-1',
      mcpServerSlug: 'swiggy-food',
      mcpServerDisplayName: 'Swiggy Food',
      status: 'draft' as const,
      title: 'Swiggy Food Ordering',
      slug: 'swiggy-food-ordering',
      shortDescription: 'Order food from Swiggy.',
      longDescription: 'Safe marketplace listing copy.',
      categorySlugs: ['food'],
      tags: ['orders'],
      targetEnvironments: ['local'],
      documentationUrl: null,
      supportUrl: null,
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: null,
      screenshotAssetRefs: [],
      securityReviewRequired: false,
      createdByUserId: 'developer-1',
      updatedByUserId: null,
      submittedByUserId: null,
      reviewedByUserId: null,
      publishedByUserId: null,
      unpublishedByUserId: null,
      reviewSummary: null,
      changeRequestSummary: null,
      createdAt: '2026-05-16T08:00:00.000Z',
      updatedAt: '2026-05-16T08:00:00.000Z',
      submittedAt: null,
      reviewedAt: null,
      publishedAt: null,
      unpublishedAt: null,
    };
    vi.mocked(listDeveloperMarketplaceListings).mockResolvedValue({
      listings: [
        marketplaceListing,
      ],
    });
    vi.mocked(listDeveloperMarketplaceListingBadges).mockResolvedValue({
      badges: [
        {
          badgeKey: 'identity_verified',
          label: 'Identity verified',
          description: 'MCP Nexus verified the provider identity for the scoped environment.',
          environment: 'local',
          environmentLabel: 'Local',
          status: 'active',
          evidenceSummary: 'Provider identity verified for local testing.',
          grantedAt: '2026-05-16T00:00:00.000Z',
          guidance: 'No action needed. MCP Nexus granted this badge after review.',
          blockedReason: null,
        },
        {
          badgeKey: 'oauth_verified',
          label: 'OAuth verified',
          description: 'MCP Nexus verified the provider OAuth setup for the scoped environment.',
          environment: 'local',
          environmentLabel: 'Local',
          status: 'missing',
          evidenceSummary: null,
          grantedAt: null,
          guidance: 'Submit OAuth validation evidence for MCP Nexus review.',
          blockedReason: null,
        },
      ],
      catalog: [],
    });
    vi.mocked(submitDeveloperMarketplaceListingDraft).mockResolvedValue({
      listing: {
        ...marketplaceListing,
        status: 'submitted',
      },
    });
    vi.mocked(createDeveloperMarketplaceListingDraft).mockResolvedValue({
      listing: marketplaceListing,
    });
    vi.mocked(listMcpEndpointValidationRuns).mockResolvedValue({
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
        },
      ],
    });
    vi.mocked(requestMcpEndpointValidationRun).mockResolvedValue({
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
    });
    vi.mocked(listMcpToolPreviewRuns).mockResolvedValue({
      previewRuns: [],
    });
    vi.mocked(listDeveloperReviewFeedback).mockResolvedValue({
      reviews: [
        createReviewFeedback({
          resourceType: 'provider_submission',
          resourceId: 'submission-2',
          title: 'Pinecommerce',
          status: 'changes_requested',
          safeMessage: 'Please add validation evidence for the production endpoint.',
        }),
        createReviewFeedback({
          resourceType: 'mcp_server_submission',
          resourceId: 'mcp-submission-1',
          title: 'Swiggy Food',
          status: 'changes_requested',
          safeMessage: 'Tool preview is approved; production gate still needs security review.',
        }),
      ],
    });
    vi.mocked(requestMcpToolPreviewRun).mockResolvedValue({
      previewRun: createToolPreviewRun(),
    });
    vi.mocked(updateMcpToolPreviewSuggestion).mockResolvedValue({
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
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders the overview with provider switcher, checklist, and zero-state status cards', async () => {
    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Build and validate provider MCP integrations' })).toBeTruthy();
    const providerSwitcher = screen.getByLabelText('Active provider membership');
    expect(within(providerSwitcher).getByRole('button', { name: 'Swiggy' })).toBeTruthy();
    expect(within(providerSwitcher).getByRole('button', { name: 'Pinecommerce' })).toBeTruthy();

    fireEvent.click(within(providerSwitcher).getByRole('button', { name: 'Pinecommerce' }));
    expect(screen.getByText('Selected provider: Pinecommerce')).toBeTruthy();

    const checklist = screen.getByRole('list', { name: 'Onboarding checklist' });
    expect(within(checklist).getByText('Provider profile')).toBeTruthy();
    expect(within(checklist).getByText('MCP server submission')).toBeTruthy();
    expect(within(checklist).getByText('Endpoint validation')).toBeTruthy();
    expect(within(checklist).getByText('Tool discovery review')).toBeTruthy();
    expect(within(checklist).getByText('MCP Nexus review')).toBeTruthy();

    const submissionStatus = screen.getByRole('region', { name: 'Submission status overview' });
    expect(within(submissionStatus).getByText('Draft submissions')).toBeTruthy();
    expect(within(submissionStatus).getAllByText('0')).toHaveLength(4);
    expect(document.body.textContent).not.toContain('provider-secret');
  });

  it('renders active provider memberships on the providers page', async () => {
    render(<DeveloperPortalView activeSection="providers" />);

    expect(await screen.findByRole('heading', { name: 'Provider memberships' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Swiggy' })).toBeTruthy();
    expect(screen.getByText('developer')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Pinecommerce' })).toBeTruthy();
    expect(screen.getByText('owner')).toBeTruthy();
  });

  it('renders provider analytics with scoped totals, trends, and report summary', async () => {
    render(<DeveloperPortalView activeSection="analytics" />);

    expect(await screen.findByRole('heading', { name: 'Provider analytics' })).toBeTruthy();

    const controls = screen.getByLabelText('Provider analytics controls');
    expect(within(controls).getByRole('button', { name: 'Swiggy' })).toBeTruthy();
    expect(within(controls).getByRole('button', { name: 'Pinecommerce' })).toBeTruthy();

    expect(await screen.findByRole('heading', { name: 'Swiggy' })).toBeTruthy();
    expect(getProviderAnalyticsSummary).toHaveBeenCalledWith('provider-1');
    const totals = screen.getByRole('region', { name: 'Provider analytics totals' });
    expect(within(totals).getByText('Tool calls')).toBeTruthy();
    expect(within(totals).getByText('Allowed calls')).toBeTruthy();
    expect(within(totals).getByText('Denied calls')).toBeTruthy();
    expect(within(totals).getByText('Errors')).toBeTruthy();
    expect(screen.getByText('Permission Denied')).toBeTruthy();
    expect(screen.getByText('Rate Limited')).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Validation health' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Provider analytics trends' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load report summary' }));

    await waitFor(() => expect(getProviderAnalyticsReport).toHaveBeenCalledWith('provider-1'));
    expect(await screen.findByRole('region', { name: 'Provider analytics report summary' })).toBeTruthy();
    expect(screen.getByText('Provider Analytics Summary')).toBeTruthy();
    expect(screen.getByText('Generated by')).toBeTruthy();
    expect(screen.getAllByText('no').length).toBeGreaterThanOrEqual(3);

    expect(document.body.textContent).not.toContain('request-analytics-unsafe');
    expect(document.body.textContent).not.toContain('actor-user-unsafe');
    expect(document.body.textContent).not.toContain('https://mcp.provider.example/sse');
    expect(document.body.textContent).not.toContain('rawPayload');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('switches provider analytics scope through active memberships', async () => {
    render(<DeveloperPortalView activeSection="analytics" />);

    await screen.findByRole('heading', { name: 'Provider analytics' });
    fireEvent.click(screen.getByRole('button', { name: 'Pinecommerce' }));

    await waitFor(() => expect(getProviderAnalyticsSummary).toHaveBeenCalledWith('provider-2'));
    expect(screen.getByText('Selected provider: Pinecommerce')).toBeTruthy();
  });

  it('ignores stale provider analytics report responses after provider switch', async () => {
    let resolveReport: (report: Awaited<ReturnType<typeof getProviderAnalyticsReport>>) => void =
      () => undefined;
    vi.mocked(getProviderAnalyticsReport).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReport = resolve;
        }),
    );

    render(<DeveloperPortalView activeSection="analytics" />);

    await screen.findByRole('heading', { name: 'Provider analytics' });
    fireEvent.click(await screen.findByRole('button', { name: 'Load report summary' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pinecommerce' }));
    resolveReport(createProviderAnalyticsReport());

    await waitFor(() => expect(getProviderAnalyticsSummary).toHaveBeenCalledWith('provider-2'));
    expect(screen.getByText('Selected provider: Pinecommerce')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Provider analytics report summary' })).toBeNull(),
    );
  });

  it('renders provider analytics privacy suppression state without raw details', async () => {
    vi.mocked(getProviderAnalyticsSummary).mockResolvedValueOnce({
      ...createProviderAnalyticsSummary(),
      privacy: {
        smallCountThreshold: 3,
        suppressed: true,
      },
      denialReasons: [
        {
          category: 'permission_denied',
          count: 0,
          suppressed: true,
        },
      ],
      buckets: [
        {
          start: '2026-05-15T00:00:00.000Z',
          end: '2026-05-16T00:00:00.000Z',
          toolCallCount: 0,
          allowedCount: 0,
          deniedCount: 0,
          errorCount: 0,
          confirmationRequiredCount: 0,
          reconnectRequiredCount: 0,
          listingViewCount: 0,
          connectStartCount: 0,
          suppressed: true,
        },
      ],
    });

    render(<DeveloperPortalView activeSection="analytics" />);

    expect(
      await screen.findByText(/Some low-count analytics are suppressed for privacy/u),
    ).toBeTruthy();
    expect(screen.getAllByText('suppressed').length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).not.toContain('provider-secret');
    expect(document.body.textContent).not.toContain('accessToken');
  });

  it('fails closed when malformed provider analytics responses contain unsafe strings', async () => {
    const actualClient = await vi.importActual<{
      readonly getProviderAnalyticsSummary: typeof getProviderAnalyticsSummary;
    }>('../../lib/developer-api-client.js');
    vi.mocked(getProviderAnalyticsSummary).mockImplementationOnce(
      actualClient.getProviderAnalyticsSummary,
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ...createProviderAnalyticsSummary(),
              provider: {
                ...createProviderAnalyticsSummary().provider,
                displayName: 'https://mcp.provider.example/sse bearer raw-token',
              },
              requestId: 'request-analytics-unsafe',
              actorUserId: 'actor-user-unsafe',
              rawMetadata: { accessToken: 'raw-token' },
              rawPayload: '{"token":"raw-token"}',
            }),
        }),
      ),
    );

    render(<DeveloperPortalView activeSection="analytics" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'MCP Nexus could not load developer portal data. Please try again.',
    );
    expect(document.body.textContent).not.toContain('https://mcp.provider.example/sse');
    expect(document.body.textContent).not.toContain('request-analytics-unsafe');
    expect(document.body.textContent).not.toContain('actor-user-unsafe');
    expect(document.body.textContent).not.toContain('rawPayload');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('renders safe provider analytics errors only', async () => {
    vi.mocked(getProviderAnalyticsSummary).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 403,
        reason: 'provider_membership_required',
        userMessage: 'Your MCP Nexus account cannot access provider analytics for that provider.',
      }),
    );

    render(<DeveloperPortalView activeSection="analytics" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your MCP Nexus account cannot access provider analytics for that provider.',
    );
    expect(document.body.textContent).not.toContain('https://mcp.provider.example/sse');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('renders live validation runs with provider filters and safe failure details', async () => {
    render(<DeveloperPortalView activeSection="validation" />);

    expect(await screen.findByRole('heading', { name: 'Validation' })).toBeTruthy();
    expect(await screen.findByText('Swiggy Food')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Swiggy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pinecommerce' })).toBeTruthy();
    expect(screen.getAllByText('failed').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Provider OAuth metadata is unreachable.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('mcp.swiggy.example')).toBeTruthy();
    expect(screen.getByText('/food')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Run validation' })).toBeTruthy();
    expect(listMcpEndpointValidationRuns).toHaveBeenCalledWith('mcp-submission-1');
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('oauth-secret');
  });

  it('requests endpoint validation from the validation page', async () => {
    render(<DeveloperPortalView activeSection="validation" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Run validation' }));

    await waitFor(() =>
      expect(requestMcpEndpointValidationRun).toHaveBeenCalledWith(
        'mcp-submission-1',
        'endpoint-1',
      ),
    );
    expect(await screen.findByText('Validation queued for Swiggy Food.')).toBeTruthy();
  });

  it('shows tool preview availability after passed validation and requests preview safely', async () => {
    vi.mocked(listMcpEndpointValidationRuns).mockResolvedValue({
      validationRuns: [createPassedValidationRun()],
    });

    render(<DeveloperPortalView activeSection="validation" />);

    expect(await screen.findByRole('heading', { name: 'Validation' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Request tool preview' })).toBeTruthy();
    expect(listMcpToolPreviewRuns).toHaveBeenCalledWith('mcp-submission-1');

    fireEvent.click(screen.getByRole('button', { name: 'Request tool preview' }));

    await waitFor(() =>
      expect(requestMcpToolPreviewRun).toHaveBeenCalledWith('mcp-submission-1', 'endpoint-1'),
    );
    expect(await screen.findByText('Tool preview requested for Swiggy Food.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('renders sanitized tool preview evidence and submits advisory suggestions', async () => {
    vi.mocked(listMcpEndpointValidationRuns).mockResolvedValue({
      validationRuns: [createPassedValidationRun()],
    });
    vi.mocked(listMcpToolPreviewRuns).mockResolvedValue({
      previewRuns: [createToolPreviewRun()],
    });

    render(<DeveloperPortalView activeSection="validation" />);

    const preview = await screen.findByRole('region', { name: 'Swiggy Food tool preview' });
    expect(within(preview).getByText('Search products')).toBeTruthy();
    expect(within(preview).getByText('swiggy_food__search_products')).toBeTruthy();
    expect(within(preview).getByText('masked')).toBeTruthy();
    expect(within(preview).getByText('description_masked')).toBeTruthy();
    expect(
      within(preview).getByText(
        'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      ),
    ).toBeTruthy();
    expect(within(preview).getByText(/"query"/u)).toBeTruthy();

    fireEvent.change(within(preview).getByLabelText('Suggested display name'), {
      target: { value: 'Search catalog' },
    });
    fireEvent.change(within(preview).getByLabelText('Suggested description'), {
      target: { value: 'Read-only catalog search.' },
    });
    fireEvent.change(within(preview).getByLabelText('Suggested category'), {
      target: { value: 'commerce' },
    });
    fireEvent.change(within(preview).getByLabelText('Suggested risk'), {
      target: { value: 'low' },
    });
    fireEvent.change(within(preview).getByLabelText('Suggested default permission'), {
      target: { value: 'allow_after_connection' },
    });
    fireEvent.change(within(preview).getByLabelText('Developer notes'), {
      target: { value: 'No checkout side effects.' },
    });
    fireEvent.click(within(preview).getByRole('button', { name: 'Save suggestion' }));

    await waitFor(() =>
      expect(updateMcpToolPreviewSuggestion).toHaveBeenCalledWith('preview-item-1', {
        suggestedDisplayName: 'Search catalog',
        suggestedDescription: 'Read-only catalog search.',
        suggestedCategorySlug: 'commerce',
        suggestedRiskLevel: 'low',
        suggestedDefaultPermission: 'allow_after_connection',
        developerNotes: 'No checkout side effects.',
      }),
    );
    expect(await screen.findByText('Tool preview suggestion saved.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('oauth-secret');
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('shows safe tool preview errors only', async () => {
    vi.mocked(listMcpEndpointValidationRuns).mockResolvedValue({
      validationRuns: [createPassedValidationRun()],
    });
    vi.mocked(listMcpToolPreviewRuns).mockRejectedValue(
      new DeveloperApiError({
        statusCode: 403,
        reason: 'fresh_passed_validation_required',
        userMessage: 'Your MCP Nexus account cannot preview that MCP endpoint submission.',
      }),
    );

    render(<DeveloperPortalView activeSection="validation" />);

    expect(
      await screen.findByText('Your MCP Nexus account cannot preview that MCP endpoint submission.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('raw-token');
  });

  it('renders live provider submissions with safe status counts', async () => {
    render(<DeveloperPortalView activeSection="submissions" />);

    expect(await screen.findByRole('heading', { name: 'Provider submissions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New provider submission' })).toBeTruthy();
    const draftCard = await screen.findByRole('article', { name: 'Swiggy provider submission' });

    const statusOverview = screen.getByRole('region', { name: 'Submission status overview' });
    expect(within(statusOverview).getByText('Draft submissions')).toBeTruthy();
    expect(within(statusOverview).getAllByText('1')).toHaveLength(2);
    expect(within(statusOverview).getByText('Submitted for review')).toBeTruthy();

    expect(within(draftCard).getByText('draft')).toBeTruthy();
    expect(within(draftCard).getByText('support@swiggy.example')).toBeTruthy();
    expect(within(draftCard).getByRole('button', { name: 'Edit submission' })).toBeTruthy();
    expect(within(draftCard).getByRole('button', { name: 'Submit for MCP Nexus review' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('provider-secret');
  });

  it('renders MCP server submission cards with masked endpoint and auth data', async () => {
    render(<DeveloperPortalView activeSection="submissions" />);

    expect(await screen.findByRole('heading', { name: 'Provider submissions' })).toBeTruthy();
    const mcpCard = await screen.findByRole('article', { name: 'Swiggy Food MCP server submission' });

    expect(within(mcpCard).getByText('swiggy-food')).toBeTruthy();
    expect(within(mcpCard).getByText('mcp.swiggy.example')).toBeTruthy();
    expect(within(mcpCard).getByText('/food')).toBeTruthy();
    expect(within(mcpCard).getByText('uat')).toBeTruthy();
    expect(within(mcpCard).getByText('auth config masked')).toBeTruthy();
    expect(within(mcpCard).getByText('auth metadata masked')).toBeTruthy();
    expect(within(mcpCard).getByText('secret present')).toBeTruthy();
    expect(within(mcpCard).getAllByText('Validation: failed').length).toBeGreaterThanOrEqual(1);
    expect(within(mcpCard).getByRole('button', { name: 'Run endpoint validation' })).toBeTruthy();
    expect(within(mcpCard).getByRole('button', { name: 'Edit MCP submission' })).toBeTruthy();
    expect(within(mcpCard).getByRole('button', { name: 'Submit MCP for MCP Nexus review' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('oauth-secret');
  });

  it('renders developer-visible review feedback on provider submission cards', async () => {
    render(<DeveloperPortalView activeSection="submissions" />);

    const providerCard = await screen.findByRole('article', {
      name: 'Pinecommerce provider submission',
    });

    expect(within(providerCard).getByText('Latest Pine feedback')).toBeTruthy();
    expect(within(providerCard).getByText('Review status: changes requested')).toBeTruthy();
    expect(
      within(providerCard).getByText('Please add validation evidence for the production endpoint.'),
    ).toBeTruthy();
    expect(within(providerCard).getByText('Validation: failed')).toBeTruthy();
    expect(within(providerCard).getByText('Tool preview: passed')).toBeTruthy();
  });

  it('renders developer-visible review feedback on MCP submission cards', async () => {
    render(<DeveloperPortalView activeSection="submissions" />);

    const mcpCard = await screen.findByRole('article', {
      name: 'Swiggy Food MCP server submission',
    });

    expect(within(mcpCard).getByText('Latest Pine feedback')).toBeTruthy();
    expect(
      within(mcpCard).getByText(
        'Tool preview is approved; production gate still needs security review.',
      ),
    ).toBeTruthy();
    expect(within(mcpCard).getByText('Production gate: required')).toBeTruthy();
  });

  it('does not render internal review notes or raw review metadata in submissions', async () => {
    vi.mocked(listDeveloperReviewFeedback).mockResolvedValue({
      reviews: [
        {
          ...createReviewFeedback({
            resourceType: 'mcp_server_submission',
            resourceId: 'mcp-submission-1',
            title: 'Swiggy Food',
            safeMessage: 'Developer-visible feedback only.',
          }),
          events: [
            {
              id: 'event-visible',
              resourceType: 'mcp_server_submission',
              resourceId: 'mcp-submission-1',
              providerId: 'provider-1',
              actorUserId: 'reviewer-1',
              eventType: 'comment_added',
              decision: 'deny',
              visibility: 'developer_visible',
              safeMessage: 'Developer-visible feedback only.',
              safeReasonCode: 'validation_evidence_missing',
              metadata: {
                ticket: 'PC-123',
                endpointUrl: 'https://mcp.swiggy.example/food',
                token: 'bearer raw-token',
              },
              requestId: 'request-visible',
              createdAt: '2026-05-14T08:10:00.000Z',
            },
            {
              id: 'event-internal',
              resourceType: 'mcp_server_submission',
              resourceId: 'mcp-submission-1',
              providerId: 'provider-1',
              actorUserId: 'reviewer-1',
              eventType: 'comment_added',
              decision: 'deny',
              visibility: 'internal',
              safeMessage: 'Internal reviewer note',
              safeReasonCode: 'internal_note',
              metadata: { ticket: 'PC-internal' },
              requestId: 'request-internal',
              createdAt: '2026-05-14T08:11:00.000Z',
            },
          ] as unknown as DeveloperReviewFeedbackDetail['events'],
        },
      ],
    });

    render(<DeveloperPortalView activeSection="submissions" />);

    const mcpCard = await screen.findByRole('article', {
      name: 'Swiggy Food MCP server submission',
    });
    expect(within(mcpCard).getByText('Developer-visible feedback only.')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Internal reviewer note');
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('bearer raw-token');
    expect(document.body.textContent).not.toContain('PC-internal');
  });

  it('requests endpoint validation from MCP submission cards', async () => {
    render(<DeveloperPortalView activeSection="submissions" />);

    const mcpCard = await screen.findByRole('article', { name: 'Swiggy Food MCP server submission' });
    fireEvent.click(within(mcpCard).getByRole('button', { name: 'Run endpoint validation' }));

    await waitFor(() =>
      expect(requestMcpEndpointValidationRun).toHaveBeenCalledWith(
        'mcp-submission-1',
        'endpoint-1',
      ),
    );
    expect(await screen.findByText('Endpoint validation queued.')).toBeTruthy();
  });

  it('creates a provider submission draft from active membership data', async () => {
    vi.mocked(createProviderSubmissionDraft).mockResolvedValue({
      submission: {
        id: 'submission-3',
        providerId: 'provider-1',
        createdByUserId: 'developer-1',
        updatedByUserId: 'developer-1',
        submittedByUserId: null,
        reviewedByUserId: null,
        status: 'draft',
        providerSlug: 'swiggy',
        providerDisplayName: 'Swiggy India',
        description: 'Updated profile.',
        supportEmail: 'support@swiggy.example',
        supportUrl: null,
        businessWebsiteUrl: 'https://swiggy.example',
        documentationUrl: null,
        categorySlug: 'quick-commerce',
        businessMetadata: { country: 'IN' },
        reviewComment: null,
        createdAt: '2026-05-14T08:05:00.000Z',
        updatedAt: '2026-05-14T08:05:00.000Z',
        submittedAt: null,
        reviewedAt: null,
      },
    });

    render(<DeveloperPortalView activeSection="submissions" />);

    fireEvent.click(await screen.findByRole('button', { name: 'New provider submission' }));
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'provider-1' } });
    fireEvent.change(screen.getByLabelText('Provider display name'), {
      target: { value: 'Swiggy India' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Updated profile.' },
    });
    fireEvent.change(screen.getByLabelText('Support email'), {
      target: { value: 'support@swiggy.example' },
    });
    fireEvent.change(screen.getByLabelText('Business website URL'), {
      target: { value: 'https://swiggy.example' },
    });
    fireEvent.change(screen.getByLabelText('Category slug'), {
      target: { value: 'quick-commerce' },
    });
    fireEvent.change(screen.getByLabelText('Business metadata JSON'), {
      target: { value: '{"country":"IN"}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() =>
      expect(createProviderSubmissionDraft).toHaveBeenCalledWith({
        providerId: 'provider-1',
        providerDisplayName: 'Swiggy India',
        description: 'Updated profile.',
        supportEmail: 'support@swiggy.example',
        supportUrl: null,
        businessWebsiteUrl: 'https://swiggy.example',
        documentationUrl: null,
        categorySlug: 'quick-commerce',
        businessMetadata: { country: 'IN' },
      }),
    );
    expect(listProviderSubmissions).toHaveBeenCalledTimes(2);
  });

  it('creates an MCP server submission draft from active membership data', async () => {
    vi.mocked(createMcpServerSubmissionDraft).mockResolvedValue({
      submission: {
        id: 'mcp-submission-2',
        providerId: 'provider-1',
        mcpServerId: null,
        createdByUserId: 'developer-1',
        updatedByUserId: 'developer-1',
        submittedByUserId: null,
        reviewedByUserId: null,
        status: 'draft',
        providerSlug: 'swiggy',
        mcpServerSlug: 'swiggy-instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: 'Quick commerce MCP.',
        categorySlug: 'quick-commerce',
        authBoundary: 'provider',
        reviewComment: null,
        endpoints: [
          {
            id: 'endpoint-2',
            environment: 'uat',
            endpointHost: 'mcp.swiggy.example',
            endpointPath: '/in',
            transport: 'streamable_http',
            authType: 'none',
            hasAuthConfigRef: false,
            hasAuthMetadata: false,
            hasAuthSecret: false,
            status: 'draft',
            createdAt: '2026-05-14T08:05:00.000Z',
            updatedAt: '2026-05-14T08:05:00.000Z',
          },
        ],
        createdAt: '2026-05-14T08:05:00.000Z',
        updatedAt: '2026-05-14T08:05:00.000Z',
        submittedAt: null,
        reviewedAt: null,
      },
    });

    render(<DeveloperPortalView activeSection="submissions" />);

    fireEvent.click(await screen.findByRole('button', { name: 'New MCP server submission' }));
    fireEvent.change(screen.getByLabelText('MCP server slug'), {
      target: { value: 'swiggy-instamart' },
    });
    fireEvent.change(screen.getByLabelText('MCP server display name'), {
      target: { value: 'Swiggy Instamart' },
    });
    fireEvent.change(screen.getByLabelText('MCP description'), {
      target: { value: 'Quick commerce MCP.' },
    });
    fireEvent.change(screen.getByLabelText('MCP category slug'), {
      target: { value: 'quick-commerce' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'https://mcp.swiggy.example/in' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint auth type'), {
      target: { value: 'none' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save MCP draft' }));

    await waitFor(() =>
      expect(createMcpServerSubmissionDraft).toHaveBeenCalledWith({
        providerId: 'provider-1',
        mcpServerSlug: 'swiggy-instamart',
        mcpServerDisplayName: 'Swiggy Instamart',
        description: 'Quick commerce MCP.',
        categorySlug: 'quick-commerce',
        authBoundary: 'provider',
        endpoints: [
          {
            environment: 'uat',
            endpointUrl: 'https://mcp.swiggy.example/in',
            transport: 'streamable_http',
            authType: 'none',
            authConfigRef: null,
            authMetadata: {},
            authSecret: null,
            status: 'draft',
          },
        ],
      }),
    );
    expect(listMcpServerSubmissions).toHaveBeenCalledTimes(2);
  });

  it('edits and submits editable MCP server submissions', async () => {
    vi.mocked(updateMcpServerSubmissionDraft).mockResolvedValue({
      submission: {
        ...(await vi.mocked(listMcpServerSubmissions).getMockImplementation()?.())?.submissions[0],
        description: 'Updated MCP description.',
      } as never,
    });
    vi.mocked(submitMcpServerSubmissionDraft).mockResolvedValue({
      submission: {
        ...(await vi.mocked(listMcpServerSubmissions).getMockImplementation()?.())?.submissions[0],
        status: 'submitted',
        submittedByUserId: 'developer-1',
        submittedAt: '2026-05-14T08:06:00.000Z',
      } as never,
    });

    render(<DeveloperPortalView activeSection="submissions" />);

    const mcpCard = await screen.findByRole('article', { name: 'Swiggy Food MCP server submission' });
    fireEvent.click(within(mcpCard).getByRole('button', { name: 'Edit MCP submission' }));
    fireEvent.change(screen.getByLabelText('MCP description'), {
      target: { value: 'Updated MCP description.' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'https://mcp.swiggy.example/food' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint auth config ref'), {
      target: { value: 'provider-auth-config:swiggy' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save MCP changes' }));

    await waitFor(() =>
      expect(updateMcpServerSubmissionDraft).toHaveBeenCalledWith(
        'mcp-submission-1',
        expect.objectContaining({ description: 'Updated MCP description.' }),
      ),
    );

    fireEvent.click(within(mcpCard).getByRole('button', { name: 'Submit MCP for MCP Nexus review' }));
    await waitFor(() =>
      expect(submitMcpServerSubmissionDraft).toHaveBeenCalledWith('mcp-submission-1'),
    );
  });

  it('shows safe MCP submission validation errors for production no-auth endpoints', async () => {
    vi.mocked(createMcpServerSubmissionDraft).mockRejectedValue(
      new DeveloperApiError({
        statusCode: 400,
        userMessage: 'MCP server submission input is invalid.',
      }),
    );

    render(<DeveloperPortalView activeSection="submissions" />);

    fireEvent.click(await screen.findByRole('button', { name: 'New MCP server submission' }));
    fireEvent.change(screen.getByLabelText('MCP server slug'), {
      target: { value: 'swiggy-prod' },
    });
    fireEvent.change(screen.getByLabelText('MCP server display name'), {
      target: { value: 'Swiggy Prod' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint environment'), {
      target: { value: 'prod' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'https://mcp.swiggy.example/prod' },
    });
    fireEvent.change(screen.getByLabelText('Endpoint auth type'), {
      target: { value: 'none' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save MCP draft' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'MCP server submission input is invalid.',
    );
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/prod');
  });

  it('edits and submits editable provider submissions', async () => {
    vi.mocked(updateProviderSubmissionDraft).mockResolvedValue({
      submission: {
        ...(await vi.mocked(listProviderSubmissions).getMockImplementation()?.())?.submissions[0],
        description: 'Changed profile.',
      } as never,
    });
    vi.mocked(submitProviderSubmissionDraft).mockResolvedValue({
      submission: {
        ...(await vi.mocked(listProviderSubmissions).getMockImplementation()?.())?.submissions[0],
        status: 'submitted',
        submittedByUserId: 'developer-1',
        submittedAt: '2026-05-14T08:06:00.000Z',
      } as never,
    });

    render(<DeveloperPortalView activeSection="submissions" />);

    const draftCard = await screen.findByRole('article', { name: 'Swiggy provider submission' });
    fireEvent.click(within(draftCard).getByRole('button', { name: 'Edit submission' }));
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Changed profile.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateProviderSubmissionDraft).toHaveBeenCalledWith(
        'submission-1',
        expect.objectContaining({ description: 'Changed profile.' }),
      ),
    );

    fireEvent.click(within(draftCard).getByRole('button', { name: 'Submit for MCP Nexus review' }));
    await waitFor(() =>
      expect(submitProviderSubmissionDraft).toHaveBeenCalledWith('submission-1'),
    );
  });

  it('renders safe account controls and logout actions', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
    });
    vi.mocked(logoutSession).mockResolvedValue({ authenticated: false });
    vi.mocked(logoutKeycloakSession).mockResolvedValue({
      authenticated: false,
      keycloakLogoutUrl: 'http://localhost:8080/logout',
    });

    render(<DeveloperPortalView activeSection="account" />);

    expect(await screen.findByRole('heading', { name: 'Developer account' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(logoutSession).toHaveBeenCalled());
    expect(assign).toHaveBeenCalledWith('/auth/mcp-nexus');

    fireEvent.click(screen.getByRole('button', { name: 'Reset login session' }));
    await waitFor(() => expect(logoutKeycloakSession).toHaveBeenCalled());
    expect(assign).toHaveBeenCalledWith('http://localhost:8080/logout');
  });

  it('renders a sign-in state for unauthenticated developer access', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 401,
        userMessage: 'Sign in to access MCP Nexus developer onboarding.',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer sign-in required' })).toBeTruthy();
    const card = screen.getByRole('region', { name: 'Developer sign-in required' });
    expect(
      within(card).getByText('Keycloak handles credentials, MFA, and session cookies.'),
    ).toBeTruthy();
    expect(
      within(card).getByRole('link', { name: 'Sign in to developer portal' }).getAttribute('href'),
    ).toBe('/auth/mcp-nexus');
  });

  it('renders a safe denied state for non-developer users', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 403,
        userMessage: 'Your MCP Nexus account cannot access developer onboarding.',
        reason: 'provider_developer_role_required',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer access denied' })).toBeTruthy();
    const card = screen.getByRole('region', { name: 'Developer access denied' });
    expect(
      within(card).getByText('Your MCP Nexus account cannot access developer onboarding.'),
    ).toBeTruthy();
    expect(within(card).getByText('Required access')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open customer portal' })).toHaveAttribute(
      'href',
      '/connectors',
    );
  });

  it('renders a safe retry state when developer access cannot be verified', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 503,
        userMessage: 'MCP Nexus could not verify developer access. Try again shortly.',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer portal unavailable' })).toBeTruthy();
    expect(screen.getByText('MCP Nexus could not verify developer access. Try again shortly.')).toBeTruthy();
  });

  it('renders marketplace listing drafts, submits editable listings, and hides publish controls', async () => {
    render(<DeveloperPortalView activeSection="marketplace" />);

    expect(await screen.findByRole('heading', { name: 'Marketplace listings' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Swiggy Food Ordering' })).toBeTruthy();
    expect(screen.getByText('swiggy / swiggy-food')).toBeTruthy();
    expect(screen.getByText('Order food from Swiggy.')).toBeTruthy();
    expect(screen.getByText('Draft')).toBeTruthy();
    expect(screen.getByText('1 active badge')).toBeTruthy();
    expect(screen.getByText('Identity verified (Local)')).toBeTruthy();
    expect(screen.getByText('OAuth verified missing (Local)')).toBeTruthy();
    expect(screen.getByText('Submit OAuth validation evidence for MCP Nexus review.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /publish/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /unpublish/i })).toBeNull();
    expect(document.body.textContent).not.toContain('endpointUrl');
    expect(document.body.textContent).not.toContain('authConfigRef');
    expect(document.body.textContent).not.toContain('token=');

    fireEvent.click(screen.getByRole('button', { name: 'Submit Swiggy Food Ordering for review' }));

    await waitFor(() => {
      expect(submitDeveloperMarketplaceListingDraft).toHaveBeenCalledWith('listing-1');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Marketplace listing submitted for MCP Nexus review.',
    );
  });

  it('developer badge client rejects unsafe guidance and evidence summaries', async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    const actual = await vi.importActual<typeof DeveloperApiClientModule>(
      '../../lib/developer-api-client.js',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [
                {
                  badgeKey: 'identity_verified',
                  label: 'Identity verified',
                  description: 'MCP Nexus verified the provider identity for the scoped environment.',
                  environment: 'local',
                  environmentLabel: 'Local',
                  status: 'active',
                  evidenceSummary:
                    'Provider response at https://internal.example.test/oauth?token=raw',
                  grantedAt: '2026-05-16T00:00:00.000Z',
                  guidance: 'No action needed. MCP Nexus granted this badge after review.',
                  blockedReason: null,
                },
              ],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'MCP Nexus verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
              ],
            }),
        }),
      ),
    );

    await expect(actual.listDeveloperMarketplaceListingBadges('listing-1')).rejects.toMatchObject({
      userMessage: 'MCP Nexus could not load developer portal data. Please try again.',
    });
  });

  it('developer badge client rejects server-supplied environment labels', async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    const actual = await vi.importActual<typeof DeveloperApiClientModule>(
      '../../lib/developer-api-client.js',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              badges: [
                {
                  badgeKey: 'identity_verified',
                  label: 'Identity verified',
                  description: 'MCP Nexus verified the provider identity for the scoped environment.',
                  environment: 'local',
                  environmentLabel: 'Local token=raw',
                  status: 'active',
                  evidenceSummary: 'Provider identity verified for local testing.',
                  grantedAt: '2026-05-16T00:00:00.000Z',
                  guidance: 'No action needed. MCP Nexus granted this badge after review.',
                  blockedReason: null,
                },
              ],
              catalog: [
                {
                  key: 'identity_verified',
                  label: 'Identity verified',
                  description: 'MCP Nexus verified the provider identity for the scoped environment.',
                  sensitivity: 'standard',
                  eligibleListingStatuses: ['approved', 'published'],
                  allowedEnvironments: ['local', 'dev', 'uat', 'prod'],
                },
              ],
            }),
        }),
      ),
    );

    await expect(actual.listDeveloperMarketplaceListingBadges('listing-1')).rejects.toMatchObject({
      userMessage: 'MCP Nexus could not load developer portal data. Please try again.',
    });
  });

  it('keeps marketplace MCP server choices scoped to the selected provider', async () => {
    render(<DeveloperPortalView activeSection="marketplace" />);

    expect(await screen.findByRole('heading', { name: 'Marketplace listings' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'New marketplace listing' }));

    const providerSelect = screen.getByLabelText('Provider');
    const serverSelect = screen.getByLabelText('MCP server');

    expect(providerSelect).toHaveValue('provider-1');
    expect(serverSelect).toHaveValue('mcp-server-1');
    expect(
      within(serverSelect).getByRole('option', { name: 'swiggy / Swiggy Marketplace Food' }),
    ).toBeTruthy();
    expect(
      within(serverSelect).queryByRole('option', { name: 'pinecommerce / Pinecommerce Catalog' }),
    ).toBeNull();

    fireEvent.change(providerSelect, { target: { value: 'provider-2' } });

    expect(providerSelect).toHaveValue('provider-2');
    expect(serverSelect).toHaveValue('mcp-server-2');
    expect(
      within(serverSelect).queryByRole('option', { name: 'swiggy / Swiggy Marketplace Food' }),
    ).toBeNull();
    expect(
      within(serverSelect).getByRole('option', { name: 'pinecommerce / Pinecommerce Catalog' }),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Pinecommerce Catalog Listing' },
    });
    fireEvent.change(screen.getByLabelText('Slug'), {
      target: { value: 'pinecommerce-catalog-listing' },
    });
    fireEvent.change(screen.getByLabelText('Short description'), {
      target: { value: 'Browse Pinecommerce catalog data.' },
    });
    fireEvent.change(screen.getByLabelText('Long description'), {
      target: { value: 'Safe Pinecommerce catalog marketplace copy.' },
    });
    fireEvent.change(screen.getByLabelText('Categories'), { target: { value: 'catalog' } });
    fireEvent.change(screen.getByLabelText('Target environments'), {
      target: { value: 'local' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save listing draft' }));

    await waitFor(() => {
      expect(createDeveloperMarketplaceListingDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          providerId: 'provider-2',
          mcpServerId: 'mcp-server-2',
        }),
      );
    });
    expect(createDeveloperMarketplaceListingDraft).not.toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'provider-2',
        mcpServerId: 'mcp-server-1',
      }),
    );
  });
});

function createPassedValidationRun() {
  return {
    id: 'validation-run-3',
    serverSubmissionId: 'mcp-submission-1',
    endpointSubmissionId: 'endpoint-1',
    providerId: 'provider-1',
    requestedByUserId: 'developer-1',
    requestId: 'request-3',
    queueJobId: 'queue-job-3',
    status: 'passed' as const,
    environment: 'uat' as const,
    transport: 'streamable_http' as const,
    authType: 'oauth2' as const,
    endpointHost: 'mcp.swiggy.example',
    endpointPath: '/food',
    safeSummary: 'Endpoint validation passed.',
    safeFailureCode: null,
    safeFailureMessage: null,
    attemptCount: 1,
    durationMs: 123,
    startedAt: '2026-05-14T08:01:00.000Z',
    completedAt: '2026-05-14T08:01:02.000Z',
    createdAt: '2026-05-14T08:00:00.000Z',
    updatedAt: '2026-05-14T08:01:02.000Z',
    checks: [],
  };
}

function createReviewFeedback(input: {
  readonly resourceType: 'provider_submission' | 'mcp_server_submission';
  readonly resourceId: string;
  readonly title: string;
  readonly status?: string;
  readonly safeMessage: string;
}): DeveloperReviewFeedbackDetail {
  return {
    item: {
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: 'provider-1',
      providerSlug: 'swiggy',
      title: input.title,
      status: input.status ?? 'changes_requested',
      riskSummary: 'production_gate_required',
      validationStatus: 'failed',
      toolPreviewStatus: 'passed',
      securityReviewStatus: 'required',
      lastActivityAt: '2026-05-14T08:10:00.000Z',
    },
    checklist: {
      id: `checklist-${input.resourceId}`,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: 'provider-1',
      securityReviewStatus: 'required',
      validationReviewStatus: 'blocked',
      toolPreviewReviewStatus: 'passed',
      riskReviewStatus: 'required',
      productionGateStatus: 'required',
      safeSummary: 'Validation evidence needs one more production-like run.',
      updatedByUserId: 'reviewer-1',
      createdAt: '2026-05-14T08:09:00.000Z',
      updatedAt: '2026-05-14T08:10:00.000Z',
    },
    validationSummary: { status: 'failed' },
    toolPreviewSummary: { status: 'passed' },
    events: [
      {
        id: `event-${input.resourceId}`,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        providerId: 'provider-1',
        actorUserId: 'reviewer-1',
        eventType: 'comment_added',
        decision: 'deny',
        visibility: 'developer_visible',
        safeMessage: input.safeMessage,
        safeReasonCode: 'validation_evidence_missing',
        metadata: { ticket: 'PC-123' },
        requestId: 'request-1',
        createdAt: '2026-05-14T08:10:00.000Z',
      },
    ],
  };
}

function createToolPreviewRun() {
  return {
    id: 'preview-run-1',
    serverSubmissionId: 'mcp-submission-1',
    endpointSubmissionId: 'endpoint-1',
    validationRunId: 'validation-run-3',
    providerId: 'provider-1',
    requestedByUserId: 'developer-1',
    requestId: 'request-preview-1',
    status: 'completed' as const,
    environment: 'uat' as const,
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
        maskingStatus: 'masked' as const,
        safeWarnings: ['description_masked'],
        createdAt: '2026-05-14T08:03:01.000Z',
        updatedAt: '2026-05-14T08:03:01.000Z',
        suggestion: null,
      },
    ],
  };
}

function createProviderAnalyticsSummary(): ProviderAnalyticsSummary {
  return {
    provider: {
      id: 'provider_123456789abc',
      slug: 'swiggy',
      displayName: 'Swiggy',
    },
    environment: 'local',
    window: {
      from: '2026-05-15T00:00:00.000Z',
      to: '2026-05-16T00:00:00.000Z',
      bucket: 'day',
      retentionDays: 30,
    },
    generatedAt: '2026-05-16T00:00:00.000Z',
    freshness: {
      lastEventAt: '2026-05-15T18:00:00.000Z',
      stalenessSeconds: 21600,
    },
    privacy: {
      smallCountThreshold: 3,
      suppressed: false,
    },
    totals: {
      toolCallCount: 42,
      allowedCount: 32,
      deniedCount: 6,
      errorCount: 4,
      confirmationRequiredCount: 3,
      reconnectRequiredCount: 3,
      listingViewCount: 8,
      connectStartCount: 5,
      validationPassCount: 3,
      validationFailCount: 1,
      suppressed: false,
    },
    latencyBands: {
      under250Ms: 12,
      under1000Ms: 18,
      under5000Ms: 8,
      over5000Ms: 4,
      unknown: 0,
      suppressed: false,
    },
    denialReasons: [
      {
        category: 'permission_denied',
        count: 3,
        suppressed: false,
      },
      {
        category: 'rate_limited',
        count: 3,
        suppressed: false,
      },
    ],
    buckets: [
      {
        start: '2026-05-15T00:00:00.000Z',
        end: '2026-05-16T00:00:00.000Z',
        toolCallCount: 12,
        allowedCount: 6,
        deniedCount: 3,
        errorCount: 3,
        confirmationRequiredCount: 3,
        reconnectRequiredCount: 0,
        listingViewCount: 2,
        connectStartCount: 1,
        suppressed: false,
      },
    ],
    validationHealth: {
      latestStatus: 'passed',
      passedCount: 3,
      failedCount: 1,
      suppressed: false,
      lastRunAt: '2026-05-15T12:00:00.000Z',
    },
  };
}

function createProviderAnalyticsReport() {
  return {
    ...createProviderAnalyticsSummary(),
    report: {
      kind: 'provider_analytics_summary',
      format: 'json',
      generatedBy: 'provider_developer',
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
    },
  } as const;
}
