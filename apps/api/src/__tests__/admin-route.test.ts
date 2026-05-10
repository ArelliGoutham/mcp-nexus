import type { PineRole } from '@pine-connect/auth';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly getAdminProvider?: ApiServiceBundle['registryRepository']['getAdminProvider'];
  } = {},
): ApiLegacyServiceBundle {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession:
        overrides.resolveSession ??
        vi.fn<ApiServiceBundle['authService']['resolveSession']>(({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-10T00:00:00.000Z');
          return Promise.resolve({
            id: '22222222-2222-4222-8222-222222222222',
            userId: '11111111-1111-4111-8111-111111111111',
            sessionBinding: 'test-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              authProvider: 'dev' as const,
              authSubject: 'local-admin@pineconnect.local',
              email: 'local-admin@pineconnect.local',
              displayName: 'Local Admin',
              roles: [...roles],
              status: 'active' as const,
            },
          });
        }),
      logout: vi.fn(),
    },
    registryRepository: {
      upsertCategory: vi.fn(),
      upsertProvider: vi.fn(),
      upsertMcpServer: vi.fn(),
      upsertMcpEndpoint: vi.fn(),
      upsertMcpTool: vi.fn(),
      createAdminProvider: vi.fn(),
      updateAdminProvider: vi.fn(),
      createAdminMcpServer: vi.fn(),
      updateAdminMcpServer: vi.fn(),
      getAdminRegistrySummary: vi.fn(() =>
        Promise.resolve({
          environment: 'local',
          providerCount: 1,
          mcpServerCount: 1,
          endpointCount: 1,
          toolCount: 2,
          disabledObjectCount: 0,
          endpointUrl: 'https://provider.example/mcp?token=raw-token',
          authConfigRef: 'vault/provider-secret',
        }),
      ),
      listAdminProviders: vi.fn(() =>
        Promise.resolve([
          {
            providerSlug: 'pinecommerce',
            providerDisplayName: 'Pine Commerce',
            description: 'Local commerce provider.',
            status: 'active' as const,
            mcpServerCount: 1,
            activeMcpServerCount: 1,
            toolCount: 2,
            endpointEnvironmentCount: 1,
            endpointUrl: 'https://provider.example/mcp?secret=raw-secret',
            authConfigRef: 'vault/provider-secret',
          },
        ]),
      ),
      getAdminProvider:
        overrides.getAdminProvider ??
        vi.fn(() =>
          Promise.resolve({
            id: '33333333-3333-4333-8333-333333333333',
            providerSlug: 'pinecommerce',
            providerDisplayName: 'Pine Commerce',
            description: 'Local commerce provider.',
            status: 'active' as const,
            mcpServerCount: 1,
            activeMcpServerCount: 1,
            toolCount: 2,
            endpointEnvironmentCount: 1,
            endpointUrl: 'https://provider.example/mcp?cookie=raw-cookie',
            authConfigRef: 'vault/provider-secret',
          }),
        ),
      listAdminMcpServers: vi.fn(() =>
        Promise.resolve([
          {
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            mcpServerDisplayName: 'Swiggy Mock',
            description: 'Local no-auth MCP fixture.',
            categorySlug: 'quick_commerce',
            authBoundary: 'mcp_server' as const,
            status: 'active' as const,
            endpointCount: 1,
            activeEndpointCount: 1,
            toolCount: 2,
            highRiskToolCount: 1,
            restrictedToolCount: 0,
            endpointUrl: 'https://provider.example/mcp?code=raw-code&state=raw-state',
            authConfigRef: 'vault/provider-secret',
          },
        ]),
      ),
      listProviderServers: vi.fn(),
      listMcpServerCatalog: vi.fn(),
      getMcpServerWithTools: vi.fn(),
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: {
      write: vi.fn(() => Promise.resolve()),
    },
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
  };
}

function sessionCookieHeader(): string {
  return `${config.session.cookieName}=${signedSessionCookie}`;
}

describe('admin routes', () => {
  it('rejects unauthenticated admin session access with 401', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({ method: 'GET', url: '/admin/session' });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to access admin management.',
    });
    await app.close();
  });

  it('rejects end users from admin registry summary with 403', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ roles: ['end_user'] }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/registry/summary',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'insufficient_admin_role',
      message: 'Your Pine Connect account cannot access admin management.',
    });
    await app.close();
  });

  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to read admin session and registry summary',
    async (role) => {
      const app = await buildApiApp(config, {
        serviceFactory: () => createServices({ roles: [role] }),
      });

      const sessionResponse = await app.inject({
        method: 'GET',
        url: '/admin/session',
        headers: { cookie: sessionCookieHeader() },
      });
      const summaryResponse = await app.inject({
        method: 'GET',
        url: '/admin/registry/summary',
        headers: { cookie: sessionCookieHeader() },
      });

      expect(sessionResponse.statusCode).toBe(200);
      expect(sessionResponse.json()).toEqual({
        authenticated: true,
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'local-admin@pineconnect.local',
          displayName: 'Local Admin',
          roles: [role],
        },
        adminAccess: {
          isAdmin: true,
          canReadRegistry: true,
          canMutateRegistry: role === 'pine_admin',
          canViewSecurity: role === 'pine_admin' || role === 'pine_security_admin',
          role,
        },
      });
      expect(summaryResponse.statusCode).toBe(200);
      expect(summaryResponse.json()).toEqual({
        summary: {
          environment: 'local',
          providerCount: 1,
          mcpServerCount: 1,
          endpointCount: 1,
          toolCount: 2,
          disabledObjectCount: 0,
        },
      });
      expect(summaryResponse.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie/iu);
      await app.close();
    },
  );

  it('returns safe provider list without secrets or auth config refs', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      providers: [
        {
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pine Commerce',
          description: 'Local commerce provider.',
          status: 'active',
          mcpServerCount: 1,
          activeMcpServerCount: 1,
          toolCount: 2,
          endpointEnvironmentCount: 1,
        },
      ],
    });
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie/iu);
    await app.close();
  });

  it('returns 404 for missing admin provider details', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          getAdminProvider: vi.fn(() => Promise.resolve(null)),
        }),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers/missing-provider',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'provider_not_found',
      message: 'Pine Connect could not find that provider.',
    });
    await app.close();
  });

  it('rejects invalid provider slug params before admin registry reads', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });
    const invalidProviderSlug = 'a'.repeat(81);

    const providerResponse = await app.inject({
      method: 'GET',
      url: `/admin/providers/${invalidProviderSlug}`,
      headers: { cookie: sessionCookieHeader() },
    });
    const mcpServerResponse = await app.inject({
      method: 'GET',
      url: `/admin/providers/${invalidProviderSlug}/mcp-servers`,
      headers: { cookie: sessionCookieHeader() },
    });

    expect(providerResponse.statusCode).toBe(400);
    expect(mcpServerResponse.statusCode).toBe(400);
    expect(services.registryRepository.getAdminProvider).not.toHaveBeenCalled();
    expect(services.registryRepository.listAdminMcpServers).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns MCP servers for one provider without endpoint URLs', async () => {
    const app = await buildApiApp(config, { serviceFactory: () => createServices() });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers/pinecommerce/mcp-servers',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      mcpServers: [
        {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          mcpServerDisplayName: 'Swiggy Mock',
          description: 'Local no-auth MCP fixture.',
          categorySlug: 'quick_commerce',
          authBoundary: 'mcp_server',
          status: 'active',
          endpointCount: 1,
          activeEndpointCount: 1,
          toolCount: 2,
          highRiskToolCount: 1,
          restrictedToolCount: 0,
        },
      ],
    });
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie/iu);
    await app.close();
  });
});
