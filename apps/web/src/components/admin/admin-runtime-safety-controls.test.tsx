import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRuntimeSafetyControls } from './admin-runtime-safety-controls.js';

const originalFetch = globalThis.fetch;

interface MockRuntimeSafetyFetchOptions {
  readonly canActivateKillSwitch?: boolean;
  readonly canDeactivateKillSwitch?: boolean;
  readonly canUpdatePolicy?: boolean;
  readonly controlsFailure?: {
    readonly status: number;
    readonly message: string;
    readonly token?: string;
  };
  readonly controlsFailureAfterInitialLoad?: {
    readonly status: number;
    readonly message: string;
  };
  readonly unsafeControls?: boolean;
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('AdminRuntimeSafetyControls', () => {
  it('shows active kill switches and scoped disable controls to security admins', async () => {
    const calls = mockRuntimeSafetyFetch({
      canActivateKillSwitch: true,
      canDeactivateKillSwitch: true,
      canUpdatePolicy: true,
    });

    render(<AdminRuntimeSafetyControls />);

    expect(await screen.findByRole('heading', { name: 'Runtime safety' })).toBeTruthy();
    expect(screen.getByText('Security controls')).toBeTruthy();

    const killSwitchRegion = screen.getByRole('region', { name: 'Active kill switches' });
    expect(within(killSwitchRegion).getByText('provider')).toBeTruthy();
    expect(within(killSwitchRegion).getByText('mcp_server')).toBeTruthy();
    expect(within(killSwitchRegion).getByText('endpoint')).toBeTruthy();
    expect(within(killSwitchRegion).getByText('tool')).toBeTruthy();
    expect(within(killSwitchRegion).getAllByText('pinecommerce').length).toBeGreaterThan(0);
    expect(within(killSwitchRegion).getAllByText('swiggy-mock').length).toBeGreaterThan(0);
    expect(within(killSwitchRegion).getByText('endpoint_local')).toBeTruthy();
    expect(within(killSwitchRegion).getByText('swiggy_mock__create_order')).toBeTruthy();

    expect(
      screen.getByRole('button', {
        name: 'Deactivate provider kill switch pinecommerce',
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole('button', {
        name: 'Deactivate tool kill switch pinecommerce swiggy-mock swiggy_mock__create_order',
      }),
    ).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Activate kill switch' })).toBeEnabled();

    const policyTable = screen.getByRole('table', { name: 'Rate-limit policies' });
    expect(within(policyTable).getByText('Environment')).toBeTruthy();
    expect(within(policyTable).getByText('Risk class')).toBeTruthy();
    expect(within(policyTable).getByText('Scope')).toBeTruthy();
    expect(within(policyTable).getByText('Limit')).toBeTruthy();
    expect(within(policyTable).getByText('Window')).toBeTruthy();
    expect(within(policyTable).getByText('local')).toBeTruthy();
    expect(within(policyTable).getByText('high')).toBeTruthy();
    expect(within(policyTable).getByText('user_provider_mcp_tool')).toBeTruthy();
    expect(within(policyTable).getByText('5')).toBeTruthy();
    expect(within(policyTable).getByText('60s')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Deactivate provider kill switch pinecommerce',
      }),
    );

    await waitFor(() => {
      expect(calls).toContain(
        'POST http://localhost:4000/admin/runtime-safety/kill-switches/ks_provider_local/deactivate',
      );
    });
  });

  it('disables mutation controls for readonly admins', async () => {
    mockRuntimeSafetyFetch({
      canActivateKillSwitch: false,
      canDeactivateKillSwitch: false,
      canUpdatePolicy: false,
    });

    render(<AdminRuntimeSafetyControls />);

    expect(await screen.findByRole('heading', { name: 'Runtime safety' })).toBeTruthy();
    expect(screen.getByText('Read-only')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Activate kill switch' })).toBeDisabled();
    expect(
      screen.getByRole('button', {
        name: 'Deactivate provider kill switch pinecommerce',
      }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save rate-limit policy' })).toBeDisabled();
  });

  it('shows activation-only admins as capable while scoped controls stay disabled', async () => {
    mockRuntimeSafetyFetch({
      canActivateKillSwitch: true,
      canDeactivateKillSwitch: false,
      canUpdatePolicy: false,
    });

    render(<AdminRuntimeSafetyControls />);

    expect(await screen.findByRole('heading', { name: 'Runtime safety' })).toBeTruthy();
    const capabilityState = screen.getByLabelText('Runtime safety capability state');
    expect(within(capabilityState).getByText('Security controls')).toBeTruthy();
    expect(within(capabilityState).queryByText('Read-only')).toBeNull();
    expect(screen.getByRole('button', { name: 'Activate kill switch' })).toBeEnabled();
    expect(
      screen.getByRole('button', {
        name: 'Deactivate provider kill switch pinecommerce',
      }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save rate-limit policy' })).toBeDisabled();
  });

  it('does not show mutation success when refresh fails after activation', async () => {
    mockRuntimeSafetyFetch({
      canActivateKillSwitch: true,
      canDeactivateKillSwitch: true,
      canUpdatePolicy: true,
      controlsFailureAfterInitialLoad: {
        status: 503,
        message: 'Runtime safety controls could not refresh.',
      },
    });

    render(<AdminRuntimeSafetyControls />);

    expect(await screen.findByRole('heading', { name: 'Runtime safety' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Provider', { selector: 'input[required]' }), {
      target: { value: 'pinecommerce' },
    });
    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: 'Disable provider while investigating an incident.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Activate kill switch' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Pine Connect could not load admin registry data. Please try again.',
    );
    expect(screen.queryByText('Kill switch activated.')).toBeNull();
  });

  it('shows safe API error messages', async () => {
    mockRuntimeSafetyFetch({
      canActivateKillSwitch: true,
      canDeactivateKillSwitch: true,
      canUpdatePolicy: true,
      controlsFailure: {
        status: 403,
        message: 'Your Pine Connect account cannot access runtime safety controls.',
        token: 'Bearer raw-runtime-safety-token',
      },
    });

    render(<AdminRuntimeSafetyControls />);

    expect(
      await screen.findByText('Your Pine Connect account cannot access runtime safety controls.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('raw-runtime-safety-token');
  });

  it('does not render endpoint URLs, token-like values, auth refs, or raw provider payloads', async () => {
    mockRuntimeSafetyFetch({
      canActivateKillSwitch: true,
      canDeactivateKillSwitch: true,
      canUpdatePolicy: true,
      unsafeControls: true,
    });

    render(<AdminRuntimeSafetyControls />);

    expect(
      await screen.findByText('Pine Connect could not load admin registry data. Please try again.'),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('https://mcp.example.test/run?token=raw');
    expect(document.body.textContent).not.toContain('Bearer raw-runtime-safety-token');
    expect(document.body.textContent).not.toContain('vault://provider-auth/raw');
    expect(document.body.textContent).not.toContain('rawProviderPayload');
  });
});

function mockRuntimeSafetyFetch({
  canActivateKillSwitch = true,
  canDeactivateKillSwitch = true,
  canUpdatePolicy = true,
  controlsFailure,
  controlsFailureAfterInitialLoad,
  unsafeControls = false,
}: MockRuntimeSafetyFetchOptions) {
  const calls: string[] = [];
  let runtimeSafetyGetCount = 0;

  globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = getRequestUrl(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);

    if (url.endsWith('/admin/session')) {
      return Promise.resolve(
        Response.json({
          authenticated: true,
          user: {
            id: 'admin-user-id',
            email: 'security-admin@pineconnect.local',
            roles: canDeactivateKillSwitch ? ['pine_security_admin'] : ['pine_readonly_admin'],
          },
          adminAccess: {
            isAdmin: true,
            canReadRegistry: true,
            canMutateRegistry: canUpdatePolicy,
            canViewSecurity: true,
            canReadRuntimeSafety: true,
            canActivateRuntimeSafetyKillSwitch: canActivateKillSwitch,
            canDeactivateRuntimeSafetyKillSwitch: canDeactivateKillSwitch,
            canUpdateRuntimeSafetyPolicy: canUpdatePolicy,
            role: canDeactivateKillSwitch ? 'pine_security_admin' : 'pine_readonly_admin',
          },
        }),
      );
    }

    if (url.endsWith('/admin/runtime-safety') && method === 'GET') {
      runtimeSafetyGetCount += 1;

      if (controlsFailure !== undefined) {
        return Promise.resolve(
          Response.json(
            {
              error: 'runtime_safety_access_denied',
              message: controlsFailure.message,
              token: controlsFailure.token,
            },
            { status: controlsFailure.status },
          ),
        );
      }

      if (controlsFailureAfterInitialLoad !== undefined && runtimeSafetyGetCount > 1) {
        return Promise.resolve(
          Response.json(
            {
              error: 'runtime_safety_refresh_failed',
              message: controlsFailureAfterInitialLoad.message,
            },
            { status: controlsFailureAfterInitialLoad.status },
          ),
        );
      }

      return Promise.resolve(Response.json(createRuntimeSafetyControls(unsafeControls)));
    }

    if (url.endsWith('/admin/runtime-safety/kill-switches/ks_provider_local/deactivate')) {
      return Promise.resolve(
        Response.json({
          killSwitch: {
            id: 'ks_provider_local',
            scope: 'provider',
            environment: 'local',
            providerSlug: 'pinecommerce',
            mcpServerSlug: null,
            endpointId: null,
            toolWireName: null,
            active: false,
            createdAt: '2026-05-11T10:00:00.000Z',
            deactivatedAt: '2026-05-11T11:00:00.000Z',
          },
        }),
      );
    }

    if (url.endsWith('/admin/runtime-safety/kill-switches') && method === 'POST') {
      return Promise.resolve(
        Response.json(
          {
            killSwitch: {
              id: 'ks_created',
              scope: 'provider',
              environment: 'local',
              providerSlug: 'pinecommerce',
              mcpServerSlug: null,
              endpointId: null,
              toolWireName: null,
              active: true,
              createdAt: '2026-05-11T12:00:00.000Z',
              deactivatedAt: null,
            },
          },
          { status: 201 },
        ),
      );
    }

    if (url.endsWith('/admin/runtime-safety/rate-limit-policies') && method === 'POST') {
      return Promise.resolve(
        Response.json({
          rateLimitPolicy: {
            id: 'rlp_tool_local',
            environment: 'local',
            riskClass: 'high',
            scopeKind: 'user_provider_mcp_tool',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            endpointId: null,
            toolWireName: 'swiggy_mock__create_order',
            limit: 5,
            windowSeconds: 60,
            active: true,
            createdAt: '2026-05-11T09:00:00.000Z',
            updatedAt: '2026-05-11T09:30:00.000Z',
          },
        }),
      );
    }

    return Promise.resolve(Response.json({ error: 'not_found' }, { status: 404 }));
  });

  return calls;
}

function createRuntimeSafetyControls(unsafeControls: boolean) {
  return {
    killSwitches: [
      {
        id: 'ks_provider_local',
        scope: 'provider',
        environment: 'local',
        providerSlug: 'pinecommerce',
        mcpServerSlug: null,
        endpointId: null,
        toolWireName: null,
        active: true,
        createdAt: '2026-05-11T10:00:00.000Z',
        deactivatedAt: null,
      },
      {
        id: 'ks_server_local',
        scope: 'mcp_server',
        environment: 'local',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: null,
        toolWireName: null,
        active: true,
      },
      {
        id: 'ks_endpoint_local',
        scope: 'endpoint',
        environment: 'local',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: 'endpoint_local',
        toolWireName: null,
        active: true,
      },
      {
        id: 'ks_tool_local',
        scope: 'tool',
        environment: 'local',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: null,
        toolWireName: 'swiggy_mock__create_order',
        active: true,
      },
    ],
    rateLimitPolicies: [
      {
        id: 'rlp_tool_local',
        environment: 'local',
        riskClass: 'high',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: null,
        toolWireName: 'swiggy_mock__create_order',
        limit: 5,
        windowSeconds: 60,
        active: true,
        createdAt: '2026-05-11T09:00:00.000Z',
        updatedAt: '2026-05-11T09:30:00.000Z',
      },
    ],
    ...(unsafeControls
      ? {
          endpointUrl: 'https://mcp.example.test/run?token=raw',
          authConfigRef: 'vault://provider-auth/raw',
          rawProviderPayload: {
            authorization: 'Bearer raw-runtime-safety-token',
          },
        }
      : {}),
  };
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}
