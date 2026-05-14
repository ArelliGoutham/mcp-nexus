import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listAdminProviderSubmissions,
  reviewAdminProviderSubmission,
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
});
