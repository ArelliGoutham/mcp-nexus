import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeveloperApiError,
  type DeveloperSessionResponse,
  createMcpServerSubmissionDraft,
  createProviderSubmissionDraft,
  getDeveloperSession,
  listMcpServerSubmissions,
  listProviderSubmissions,
  submitMcpServerSubmissionDraft,
  submitProviderSubmissionDraft,
  updateMcpServerSubmissionDraft,
  updateProviderSubmissionDraft,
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
    createMcpServerSubmissionDraft: vi.fn(),
    createProviderSubmissionDraft: vi.fn(),
    getDeveloperSession: vi.fn(),
    listMcpServerSubmissions: vi.fn(),
    listProviderSubmissions: vi.fn(),
    submitMcpServerSubmissionDraft: vi.fn(),
    submitProviderSubmissionDraft: vi.fn(),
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
      ],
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
    render(<DeveloperPortalView activeSection="validation" />);

    expect(await screen.findByRole('heading', { name: 'Validation' })).toBeTruthy();
    expect(screen.getByText('Validation jobs arrive in Slice 39.')).toBeTruthy();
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
    expect(within(draftCard).getByRole('button', { name: 'Submit for Pine review' })).toBeTruthy();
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
    expect(within(mcpCard).getByRole('button', { name: 'Edit MCP submission' })).toBeTruthy();
    expect(within(mcpCard).getByRole('button', { name: 'Submit MCP for Pine review' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.swiggy.example/food');
    expect(document.body.textContent).not.toContain('provider-auth-config:swiggy');
    expect(document.body.textContent).not.toContain('oauth-secret');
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

    fireEvent.click(within(mcpCard).getByRole('button', { name: 'Submit MCP for Pine review' }));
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

    fireEvent.click(within(draftCard).getByRole('button', { name: 'Submit for Pine review' }));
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
