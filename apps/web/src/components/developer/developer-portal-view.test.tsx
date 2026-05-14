import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeveloperApiError,
  type DeveloperSessionResponse,
  getDeveloperSession,
} from '../../lib/developer-api-client.js';
import {
  logoutKeycloakSession,
  logoutSession,
} from '../../lib/connector-api-client.js';
import { DeveloperPortalView } from './developer-portal-view.js';

vi.mock('../../lib/developer-api-client.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    getDeveloperSession: vi.fn(),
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
    vi.mocked(getDeveloperSession).mockResolvedValue(developerSession);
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
    expect(within(checklist).getByText('Pine review')).toBeTruthy();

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

  it('renders route-specific submission and validation zero states', async () => {
    const { rerender } = render(<DeveloperPortalView activeSection="submissions" />);

    expect(await screen.findByRole('heading', { name: 'Submissions' })).toBeTruthy();
    expect(screen.getByText('Provider submission forms arrive in Slice 37.')).toBeTruthy();

    rerender(<DeveloperPortalView activeSection="validation" />);
    expect(await screen.findByRole('heading', { name: 'Validation' })).toBeTruthy();
    expect(screen.getByText('Validation jobs arrive in Slice 39.')).toBeTruthy();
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
    expect(assign).toHaveBeenCalledWith('/auth/pine-connect');

    fireEvent.click(screen.getByRole('button', { name: 'Reset login session' }));
    await waitFor(() => expect(logoutKeycloakSession).toHaveBeenCalled());
    expect(assign).toHaveBeenCalledWith('http://localhost:8080/logout');
  });

  it('renders a sign-in state for unauthenticated developer access', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 401,
        userMessage: 'Sign in to access Pine Connect developer onboarding.',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer sign-in required' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in to developer portal' }).getAttribute('href')).toBe(
      '/auth/pine-connect',
    );
  });

  it('renders a safe denied state for non-developer users', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 403,
        userMessage: 'Your Pine Connect account cannot access developer onboarding.',
        reason: 'provider_developer_role_required',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer access denied' })).toBeTruthy();
    expect(screen.getByText('Your Pine Connect account cannot access developer onboarding.')).toBeTruthy();
  });

  it('renders a safe retry state when developer access cannot be verified', async () => {
    vi.mocked(getDeveloperSession).mockRejectedValueOnce(
      new DeveloperApiError({
        statusCode: 503,
        userMessage: 'Pine Connect could not verify developer access. Try again shortly.',
      }),
    );

    render(<DeveloperPortalView />);

    expect(await screen.findByRole('heading', { name: 'Developer portal unavailable' })).toBeTruthy();
    expect(screen.getByText('Pine Connect could not verify developer access. Try again shortly.')).toBeTruthy();
  });
});
