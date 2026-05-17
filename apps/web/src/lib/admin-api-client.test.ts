import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addAdminSubmissionReviewComment,
  applyOrganizationMarketplacePolicyTemplate,
  applyAdminSubmissionReviewDecision,
  generateAdminCommercialUsageReport,
  getAdminCommercialProfile,
  getOrganizationMarketplacePolicy,
  getAdminMarketplaceListingDetail,
  getAdminCommercialUsageReport,
  getAdminSubmissionReview,
  importAdminMcpToolPreviewRun,
  listAdminCommercialProfiles,
  listOrganizationMarketplacePolicyTemplates,
  listAdminMarketplaceListings,
  listAdminMcpEndpointValidationRuns,
  listAdminMcpServerSubmissions,
  listAdminMcpToolPreviewRuns,
  listAdminProviderSubmissions,
  listAdminSubmissionReviews,
  publishAdminMarketplaceListing,
  reviewAdminMarketplaceListing,
  reviewAdminMcpServerSubmission,
  reviewAdminProviderSubmission,
  unpublishAdminMarketplaceListing,
  upsertAdminCommercialProfile,
  updateOrganizationMarketplacePolicy,
  updateAdminSubmissionReviewChecklist,
} from './admin-api-client.js';

describe('admin-api-client provider submissions', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    vi.restoreAllMocks();
  });

  it('loads and mutates commercial profiles and reports through safe admin endpoints', async () => {
    const providerId = '22222222-2222-4222-8222-222222222222';
    const reportId = '33333333-3333-4333-8333-333333333333';
    const profile = {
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
    };
    const report = {
      id: reportId,
      providerId,
      environment: 'local',
      periodStart: '2026-05-01T00:00:00.000Z',
      periodEnd: '2026-05-16T00:00:00.000Z',
      reportKind: 'provider_usage_summary',
      format: 'json',
      generatedAt: '2026-05-16T00:00:00.000Z',
      createdAt: '2026-05-16T00:00:00.000Z',
      artifact: {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        provider: {
          id: 'provider_abc123def456',
          slug: 'swiggy',
          displayName: 'Swiggy',
        },
        environment: 'local',
        generatedAt: '2026-05-16T00:00:00.000Z',
        window: {
          from: '2026-05-01T00:00:00.000Z',
          to: '2026-05-16T00:00:00.000Z',
          bucket: 'day',
          retentionDays: 30,
        },
        privacy: {
          smallCountThreshold: 5,
          suppressed: false,
        },
        freshness: {
          lastEventAt: '2026-05-15T12:00:00.000Z',
          stalenessSeconds: 43200,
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
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ profiles: [profile] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ profile }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ profile }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ report }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ report }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      listAdminCommercialProfiles({ environment: 'local', status: 'active' }),
    ).resolves.toMatchObject({
      profiles: [{ providerId, planKey: 'growth', commercialStatus: 'active' }],
    });
    await expect(getAdminCommercialProfile(providerId, 'local')).resolves.toMatchObject({
      profile: { providerId, environment: 'local' },
    });
    await expect(
      upsertAdminCommercialProfile(providerId, {
        environment: 'local',
        planKey: 'growth',
        commercialStatus: 'active',
        billingAccountRef: 'acct.swiggy.local',
        billingContactRef: 'contact.ops.local',
        effectiveFrom: '2026-05-01T00:00:00.000Z',
        effectiveUntil: null,
        safeNotes: 'Aggregate reporting enabled for commercial operations.',
      }),
    ).resolves.toMatchObject({ profile: { billingAccountRef: 'acct.swiggy.local' } });
    await expect(
      generateAdminCommercialUsageReport(providerId, {
        environment: 'local',
        periodStart: '2026-05-01T00:00:00.000Z',
        periodEnd: '2026-05-16T00:00:00.000Z',
        reportKind: 'provider_usage_summary',
        format: 'json',
        bucket: 'day',
      }),
    ).resolves.toMatchObject({
      report: {
        id: reportId,
        artifact: {
          containsPaymentCredentials: false,
          totals: { toolCallCount: 42 },
        },
      },
    });
    await expect(getAdminCommercialUsageReport(reportId)).resolves.toMatchObject({
      report: {
        id: reportId,
        artifact: { provider: { slug: 'swiggy' } },
      },
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/admin/commercial/profiles?environment=local&status=active',
      { credentials: 'include' },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `http://localhost:4000/admin/commercial/providers/${providerId}/profile?environment=local`,
      { credentials: 'include' },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `http://localhost:4000/admin/commercial/providers/${providerId}/profile`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          environment: 'local',
          planKey: 'growth',
          commercialStatus: 'active',
          billingAccountRef: 'acct.swiggy.local',
          billingContactRef: 'contact.ops.local',
          effectiveFrom: '2026-05-01T00:00:00.000Z',
          effectiveUntil: null,
          safeNotes: 'Aggregate reporting enabled for commercial operations.',
        }),
        credentials: 'include',
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `http://localhost:4000/admin/commercial/providers/${providerId}/usage-reports`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          environment: 'local',
          periodStart: '2026-05-01T00:00:00.000Z',
          periodEnd: '2026-05-16T00:00:00.000Z',
          reportKind: 'provider_usage_summary',
          format: 'json',
          bucket: 'day',
        }),
        credentials: 'include',
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      `http://localhost:4000/admin/commercial/usage-reports/${reportId}`,
      { credentials: 'include' },
    );
  });

  it('rejects commercial API payloads containing unsafe response keys or report internals', async () => {
    const unsafeProfileResponse = {
      profiles: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          providerId: '22222222-2222-4222-8222-222222222222',
          environment: 'local',
          planKey: 'growth',
          commercialStatus: 'active',
          billingAccountRef: 'acct.safe.local',
          billingContactRef: null,
          effectiveFrom: '2026-05-01T00:00:00.000Z',
          effectiveUntil: null,
          safeNotes: 'Safe aggregate notes.',
          createdAt: '2026-05-17T00:00:00.000Z',
          updatedAt: '2026-05-17T00:00:00.000Z',
          endpointUrl: 'https://provider.example.test/mcp?token=raw',
        },
      ],
    };
    const unsafeReportResponse = {
      report: {
        id: '33333333-3333-4333-8333-333333333333',
        providerId: '22222222-2222-4222-8222-222222222222',
        environment: 'local',
        periodStart: '2026-05-01T00:00:00.000Z',
        periodEnd: '2026-05-16T00:00:00.000Z',
        reportKind: 'provider_usage_summary',
        format: 'json',
        generatedAt: '2026-05-16T00:00:00.000Z',
        createdAt: '2026-05-16T00:00:00.000Z',
        generatedByUserId: '99999999-9999-4999-8999-999999999999',
        artifact: {
          containsUserLevelData: false,
          containsRawPayloads: false,
          containsSecrets: false,
          containsPaymentCredentials: false,
          totals: { toolCallCount: 1 },
          rawAuditEvents: [{ userId: 'raw-user-id', token: 'raw-token' }],
        },
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(unsafeProfileResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(unsafeReportResponse),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listAdminCommercialProfiles({ environment: 'local' })).rejects.toMatchObject({
      userMessage: 'Pine Connect could not load admin registry data. Please try again.',
    });
    await expect(
      getAdminCommercialUsageReport('33333333-3333-4333-8333-333333333333'),
    ).rejects.toMatchObject({
      userMessage: 'Pine Connect could not load admin registry data. Please try again.',
    });
  });

  it('rejects unsafe commercial profile values before rendering them in the admin UI', async () => {
    const baseProfile = {
      id: '44444444-4444-4444-8444-444444444444',
      providerId: '22222222-2222-4222-8222-222222222222',
      environment: 'local',
      planKey: 'growth',
      commercialStatus: 'active',
      billingAccountRef: 'acct.safe.local',
      billingContactRef: 'contact.safe.local',
      effectiveFrom: '2026-05-01T00:00:00.000Z',
      effectiveUntil: null,
      safeNotes: 'Safe aggregate notes.',
      createdAt: '2026-05-17T00:00:00.000Z',
      updatedAt: '2026-05-17T00:00:00.000Z',
    };
    const unsafeProfilePatches = [
      { billingAccountRef: '4242424242424242' },
      { billingAccountRef: 'acct.4242-4242-4242-4242.2026' },
      { billingContactRef: 'finance@example.com' },
      { billingContactRef: '+1-415-555-0101' },
      { billingAccountRef: 'finance@upi' },
      { billingAccountRef: 'billing_auth_code_ref' },
      { billingContactRef: 'billing_cookie_ref' },
      { safeNotes: '{"card":"4242424242424242"}' },
      { safeNotes: 'invoice 4242 4242 4242 4242 for 2026' },
      { safeNotes: 'raw user 99999999-9999-4999-8999-999999999999 requested billing help' },
    ];

    for (const patch of unsafeProfilePatches) {
      const fetchMock = vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ profiles: [{ ...baseProfile, ...patch }] }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await expect(listAdminCommercialProfiles({ environment: 'local' })).rejects.toMatchObject({
        userMessage: 'Pine Connect could not load admin registry data. Please try again.',
      });
    }
  });

  it('loads organization policy templates and mutations through safe admin endpoints', async () => {
    const organizationId = '44444444-4444-4444-8444-444444444444';
    const policyResponse = {
      organization: {
        id: organizationId,
        slug: 'acme-quick-commerce',
        displayName: 'Acme Quick Commerce',
        status: 'active',
      },
      environment: 'local',
      policy: {
        id: 'policy-1',
        organizationId,
        environment: 'local',
        status: 'active',
        templateKey: 'balanced_marketplace',
        defaultListingAvailability: 'allow',
        allowedCategorySlugs: [],
        blockedCategorySlugs: [],
        allowedProviderSlugs: [],
        blockedProviderSlugs: [],
        allowedMcpServerRefs: [],
        blockedMcpServerRefs: [],
        allowedRiskClasses: [],
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Balanced organization policy.',
        createdAt: '2026-05-16T00:00:00.000Z',
        updatedAt: '2026-05-16T00:00:00.000Z',
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            templates: [
              {
                key: 'balanced_marketplace',
                name: 'Balanced marketplace',
                summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
                status: 'active',
                defaultListingAvailability: 'allow',
                blockedRiskClasses: ['restricted'],
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(policyResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ...policyResponse, updateSummary: { status: 'updated' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ...policyResponse, updateSummary: { status: 'updated' } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listOrganizationMarketplacePolicyTemplates()).resolves.toMatchObject({
      templates: [{ key: 'balanced_marketplace', blockedRiskClasses: ['restricted'] }],
    });
    await expect(getOrganizationMarketplacePolicy(organizationId)).resolves.toMatchObject({
      organization: { slug: 'acme-quick-commerce' },
      policy: { templateKey: 'balanced_marketplace' },
    });
    await expect(
      updateOrganizationMarketplacePolicy(organizationId, {
        defaultListingAvailability: 'allow',
        blockedRiskClasses: ['restricted'],
        safeSummary: 'Balanced organization policy.',
      }),
    ).resolves.toMatchObject({ updateSummary: { status: 'updated' } });
    await expect(
      applyOrganizationMarketplacePolicyTemplate(organizationId, 'balanced_marketplace'),
    ).resolves.toMatchObject({ updateSummary: { status: 'updated' } });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/admin/organizations/marketplace-policy/templates',
      { credentials: 'include' },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `http://localhost:4000/admin/organizations/${organizationId}/marketplace-policy`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          defaultListingAvailability: 'allow',
          blockedRiskClasses: ['restricted'],
          safeSummary: 'Balanced organization policy.',
        }),
        credentials: 'include',
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `http://localhost:4000/admin/organizations/${organizationId}/marketplace-policy/apply-template`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ templateKey: 'balanced_marketplace' }),
        credentials: 'include',
      },
    );
  });

  it('rejects organization policy API payloads containing unsafe response keys', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              templates: [
                {
                  key: 'balanced_marketplace',
                  name: 'Balanced marketplace',
                  summary: 'Allow approved marketplace entries while blocking restricted runtime risk.',
                  status: 'active',
                  defaultListingAvailability: 'allow',
                  blockedRiskClasses: ['restricted'],
                  providerEndpointUrl: 'https://provider.example.test/mcp?token=raw',
                  rawPolicy: { providerResponse: 'raw provider material' },
                },
              ],
            }),
        }),
      ),
    );

    await expect(listOrganizationMarketplacePolicyTemplates()).rejects.toMatchObject({
      userMessage: 'Pine Connect could not load admin registry data. Please try again.',
    });
  });

  it('reviews, publishes, and unpublishes marketplace listings through safe admin endpoints', async () => {
    const listing = {
      id: 'listing-1',
      providerId: 'provider-1',
      providerSlug: 'swiggy',
      providerDisplayName: 'Swiggy',
      mcpServerId: 'mcp-server-1',
      mcpServerSlug: 'swiggy-food',
      mcpServerDisplayName: 'Swiggy Food',
      status: 'submitted',
      title: 'Swiggy Food Ordering',
      slug: 'swiggy-food-ordering',
      shortDescription: 'Order food from Swiggy.',
      longDescription: 'Safe marketplace description.',
      categorySlugs: ['food'],
      tags: ['orders'],
      targetEnvironments: ['prod'],
      documentationUrl: 'https://docs.swiggy.example/mcp',
      supportUrl: 'https://support.swiggy.example/mcp',
      termsUrl: 'https://docs.swiggy.example/guides?endpoint=%2E%2E%2Fmcp%2Ftools',
      privacyUrl: 'https://api.provider.example/mcp-server/sse',
      logoAssetRef: 'asset:javascript:alert(1)',
      screenshotAssetRefs: [
        'asset:screenshots/order-flow',
        'asset://screenshots/order-flow',
        'asset:screenshots/order?ref=https%3A%2F%2Fmcpserver.provider.example%2Fsse',
        '//assets.swiggy.example/screenshot.png',
        'javascript:alert(1)',
        'asset:javascript:alert(1)',
        'data:image/png;base64,raw',
        'asset:data:image/png;base64,raw',
        'file:///tmp/screenshot.png',
        'asset:file:///tmp/screenshot.png',
        'blob:https://assets.swiggy.example/screenshot.png',
        'mailto:security@swiggy.example',
        'asset:mailto:security@example.test',
        'asset:screenshots/provider-secret',
        'asset:screenshots/order?provider%255Fsecret=raw',
        'asset:screenshots/order?provider_secret=raw%ZZ',
        'asset:screenshots/order?endpoint=%2E%2E%2Fmcp%2Ftools',
      ],
      securityReviewRequired: true,
      createdByUserId: 'developer-1',
      updatedByUserId: null,
      submittedByUserId: 'developer-1',
      reviewedByUserId: null,
      publishedByUserId: null,
      unpublishedByUserId: null,
      reviewSummary: 'Approved for marketplace.',
      changeRequestSummary: null,
      createdAt: '2026-05-16T08:00:00.000Z',
      updatedAt: '2026-05-16T08:00:00.000Z',
      submittedAt: '2026-05-16T08:01:00.000Z',
      reviewedAt: null,
      publishedAt: null,
      unpublishedAt: null,
      endpointUrl: 'https://mcp.swiggy.example/in?token=raw-token',
      rawReviewNotes: 'internal note with secret',
      authConfigRef: 'provider-auth-config:swiggy',
    };
    const safeListing = {
      ...listing,
      id: 'listing-2',
      documentationUrl: 'https://docs.swiggy.example/guides/checkout',
      supportUrl: 'https://docs.swiggy.example/guides/mcp-oauth-flow',
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: 'asset://logos/swiggy-public',
      screenshotAssetRefs: ['asset:screenshots/order-flow', 'asset://screenshots/order-flow'],
    };
    const eligibility = {
      listingId: 'listing-1',
      eligible: false,
      reasons: ['security_admin_required'],
      requiresSecurityAdmin: true,
      activeEndpointEnvironments: ['prod'],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ listings: [listing, safeListing] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ listing, publishEligibility: eligibility }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ listing: { ...listing, status: 'approved' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ listing: { ...listing, status: 'published' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ listing: { ...listing, status: 'unpublished' } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const listResult = await listAdminMarketplaceListings({ status: 'submitted' });
    const detailResult = await getAdminMarketplaceListingDetail('listing-1');
    await expect(
      reviewAdminMarketplaceListing('listing-1', {
        decision: 'approve',
        summary: 'Approved for marketplace.',
      }),
    ).resolves.toMatchObject({ listing: { status: 'approved' } });
    await expect(publishAdminMarketplaceListing('listing-1')).resolves.toMatchObject({
      listing: { status: 'published' },
    });
    await expect(
      unpublishAdminMarketplaceListing('listing-1', { summary: 'Temporarily paused.' }),
    ).resolves.toMatchObject({ listing: { status: 'unpublished' } });

    expect(listResult.listings[0]).toMatchObject({
      title: 'Swiggy Food Ordering',
      status: 'submitted',
      securityReviewRequired: true,
    });
    expect(detailResult.publishEligibility).toMatchObject({
      requiresSecurityAdmin: true,
      reasons: ['security_admin_required'],
    });
    expect(JSON.stringify(listResult)).not.toContain('endpointUrl');
    expect(JSON.stringify(detailResult)).not.toContain('rawReviewNotes');
    expect(JSON.stringify(detailResult)).not.toContain('raw-token');
    expect(JSON.stringify(detailResult)).not.toContain('raw-session');
    expect(JSON.stringify(detailResult)).not.toContain('client_assertion');
    expect(JSON.stringify(detailResult)).not.toContain('accessToken');
    expect(JSON.stringify(detailResult)).not.toContain('access%5Gtoken');
    expect(JSON.stringify(detailResult)).not.toContain('access%255Ftoken');
    expect(JSON.stringify(detailResult)).not.toContain('https://docs.swiggy.example/mcp');
    expect(JSON.stringify(detailResult)).not.toContain('https://support.swiggy.example/mcp');
    expect(JSON.stringify(detailResult)).not.toContain('https://api.swiggy.example/mcp%2Ftools');
    expect(JSON.stringify(detailResult)).not.toContain('endpoint=mcp%2Ftools');
    expect(JSON.stringify(detailResult)).not.toContain('mcp.swiggy.example%2Fin');
    expect(JSON.stringify(detailResult)).not.toContain('mcp-api.provider.example');
    expect(JSON.stringify(detailResult)).not.toContain('api-mcp.provider.example');
    expect(JSON.stringify(detailResult)).not.toContain('access-token.docs.swiggy.example');
    expect(JSON.stringify(detailResult)).not.toContain('authConfigRef');
    expect(JSON.stringify(detailResult)).not.toContain('auth%255Fconfig%255Fref');
    expect(JSON.stringify(detailResult)).not.toContain('mcp-auth-config:checkout');
    expect(JSON.stringify(detailResult)).not.toContain('provider%255Fsecret');
    expect(JSON.stringify(detailResult)).not.toContain('internal.example');
    expect(JSON.stringify(detailResult)).not.toContain('raw-key');
    expect(JSON.stringify(detailResult)).not.toContain('provider-secret');
    expect(JSON.stringify(detailResult)).not.toContain('provider-auth-config');
    expect(JSON.stringify(detailResult)).not.toContain('//assets.swiggy.example');
    expect(JSON.stringify(detailResult)).not.toContain('javascript:alert');
    expect(JSON.stringify(detailResult)).not.toContain('data:image');
    expect(JSON.stringify(detailResult)).not.toContain('file:///tmp');
    expect(JSON.stringify(detailResult)).not.toContain('blob:https://assets.swiggy.example');
    expect(JSON.stringify(detailResult)).not.toContain('mailto:security');
    expect(JSON.stringify(detailResult)).not.toContain('asset:javascript');
    expect(JSON.stringify(detailResult)).not.toContain('asset:data');
    expect(JSON.stringify(detailResult)).not.toContain('asset:file');
    expect(JSON.stringify(detailResult)).not.toContain('asset:mailto');
    expect(listResult.listings[0]).toMatchObject({
      documentationUrl: null,
      supportUrl: null,
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: null,
      screenshotAssetRefs: ['asset:screenshots/order-flow', 'asset://screenshots/order-flow'],
    });
    expect(listResult.listings[1]).toMatchObject({
      documentationUrl: 'https://docs.swiggy.example/guides/checkout',
      supportUrl: 'https://docs.swiggy.example/guides/mcp-oauth-flow',
      logoAssetRef: 'asset://logos/swiggy-public',
      screenshotAssetRefs: ['asset:screenshots/order-flow', 'asset://screenshots/order-flow'],
    });
    expect(detailResult.listing).toMatchObject({
      documentationUrl: null,
      supportUrl: null,
      termsUrl: null,
      privacyUrl: null,
      logoAssetRef: null,
      screenshotAssetRefs: ['asset:screenshots/order-flow', 'asset://screenshots/order-flow'],
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/admin/marketplace-listings?status=submitted',
      { credentials: 'include' },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      'http://localhost:4000/admin/marketplace-listings/listing-1/review',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', summary: 'Approved for marketplace.' }),
        credentials: 'include',
      },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      'http://localhost:4000/admin/marketplace-listings/listing-1/publish',
      { method: 'POST', credentials: 'include' },
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      'http://localhost:4000/admin/marketplace-listings/listing-1/unpublish',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ summary: 'Temporarily paused.' }),
        credentials: 'include',
      },
    );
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
              message:
                'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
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
            message:
              'Pine Connect rejected that review comment because it may contain unsafe material.',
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
    ).rejects.toThrow(
      'Pine Connect rejected that review comment because it may contain unsafe material.',
    );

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
