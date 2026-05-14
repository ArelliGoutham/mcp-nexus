import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeveloperApiError,
  getDeveloperApiErrorMessage,
  getDeveloperSession,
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
});
