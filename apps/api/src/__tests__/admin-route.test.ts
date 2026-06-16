/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/unbound-method -- This route suite asserts directly on Vitest asymmetric matchers and mock methods. */
import type { PineRole } from '@pine-connect/auth';
import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import type { AdminRuntimeSafetyRepository } from '../admin/admin-runtime-safety-service.js';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';

type TestAuditEventReader = {
  readonly listAuditEvents: ReturnType<
    typeof vi.fn<NonNullable<ApiServiceBundle['auditEventReader']>['listAuditEvents']>
  >;
  readonly getOperationsSummary: ReturnType<
    typeof vi.fn<NonNullable<ApiServiceBundle['auditEventReader']>['getOperationsSummary']>
  >;
  readonly listUserAuditEventsForSar: ReturnType<
    typeof vi.fn<NonNullable<ApiServiceBundle['auditEventReader']>['listUserAuditEventsForSar']>
  >;
};

type TestRuntimeSafetyRepository = {
  readonly listRuntimeSafetyControls: ReturnType<
    typeof vi.fn<AdminRuntimeSafetyRepository['listRuntimeSafetyControls']>
  >;
  readonly activateKillSwitch: ReturnType<
    typeof vi.fn<AdminRuntimeSafetyRepository['activateKillSwitch']>
  >;
  readonly deactivateKillSwitch: ReturnType<
    typeof vi.fn<AdminRuntimeSafetyRepository['deactivateKillSwitch']>
  >;
  readonly upsertRateLimitPolicy: ReturnType<
    typeof vi.fn<AdminRuntimeSafetyRepository['upsertRateLimitPolicy']>
  >;
};

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly resolveSession?: ApiServiceBundle['authService']['resolveSession'];
    readonly createAdminProvider?: ApiServiceBundle['registryRepository']['createAdminProvider'];
    readonly updateAdminProvider?: ApiServiceBundle['registryRepository']['updateAdminProvider'];
    readonly updateAdminProviderStatus?: ApiServiceBundle['registryRepository']['updateAdminProviderStatus'];
    readonly createAdminMcpServer?: ApiServiceBundle['registryRepository']['createAdminMcpServer'];
    readonly updateAdminMcpServer?: ApiServiceBundle['registryRepository']['updateAdminMcpServer'];
    readonly updateAdminMcpServerStatus?: ApiServiceBundle['registryRepository']['updateAdminMcpServerStatus'];
    readonly listAdminMcpEndpoints?: ApiServiceBundle['registryRepository']['listAdminMcpEndpoints'];
    readonly getAdminMcpEndpoint?: ApiServiceBundle['registryRepository']['getAdminMcpEndpoint'];
    readonly createAdminMcpEndpoint?: ApiServiceBundle['registryRepository']['createAdminMcpEndpoint'];
    readonly updateAdminMcpEndpoint?: ApiServiceBundle['registryRepository']['updateAdminMcpEndpoint'];
    readonly updateAdminMcpEndpointStatus?: ApiServiceBundle['registryRepository']['updateAdminMcpEndpointStatus'];
    readonly recordDiscoveredMcpTools?: ApiServiceBundle['registryRepository']['recordDiscoveredMcpTools'];
    readonly listAdminMcpTools?: ApiServiceBundle['registryRepository']['listAdminMcpTools'];
    readonly updateAdminMcpTool?: ApiServiceBundle['registryRepository']['updateAdminMcpTool'];
    readonly updateAdminMcpToolStatus?: ApiServiceBundle['registryRepository']['updateAdminMcpToolStatus'];
    readonly getMcpServerWithTools?: ApiServiceBundle['registryRepository']['getMcpServerWithTools'];
    readonly providerMcpClient?: ApiServiceBundle['providerMcpClient'];
    readonly getAdminProvider?: ApiServiceBundle['registryRepository']['getAdminProvider'];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
    readonly auditEventReader?: TestAuditEventReader;
    readonly runtimeSafetyRepository?: TestRuntimeSafetyRepository;
  } = {},
): ApiLegacyServiceBundle & {
  readonly auditEventReader: TestAuditEventReader;
  readonly runtimeSafetyRepository: TestRuntimeSafetyRepository;
} {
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
      createAdminProvider:
        overrides.createAdminProvider ??
        vi.fn(() =>
          Promise.resolve({
            id: 'provider-id',
            slug: 'zomato',
            displayName: 'Zomato',
            description: 'Food delivery MCP services.',
            status: 'draft' as const,
          }),
        ),
      updateAdminProvider:
        overrides.updateAdminProvider ??
        vi.fn(() =>
          Promise.resolve({
            id: 'provider-id',
            slug: 'zomato',
            displayName: 'Zomato Platform',
            description: 'Food delivery and dining MCP services.',
            status: 'active' as const,
          }),
        ),
      updateAdminProviderStatus:
        overrides.updateAdminProviderStatus ??
        vi.fn(() =>
          Promise.resolve({
            id: '33333333-3333-4333-8333-333333333333',
            providerSlug: 'pinecommerce',
            providerDisplayName: 'Pine Commerce',
            description: 'Local commerce provider.',
            status: 'disabled' as const,
            previousStatus: 'active' as const,
            newStatus: 'disabled' as const,
          }),
        ),
      createAdminMcpServer:
        overrides.createAdminMcpServer ??
        vi.fn(() =>
          Promise.resolve({
            id: 'mcp-server-id',
            providerId: 'provider-id',
            categoryId: 'category-id',
            slug: 'instamart',
            displayName: 'Instamart MCP',
            description: 'Quick commerce MCP server.',
            authBoundary: 'provider' as const,
            status: 'draft' as const,
            endpointUrl: 'https://provider.example/mcp?token=raw-token',
            authConfigRef: 'vault/provider-secret',
          }),
        ),
      updateAdminMcpServer:
        overrides.updateAdminMcpServer ??
        vi.fn(() =>
          Promise.resolve({
            id: 'mcp-server-id',
            providerId: 'provider-id',
            categoryId: null,
            slug: 'instamart',
            displayName: 'Instamart MCP',
            description: 'Quick commerce MCP server.',
            authBoundary: 'mcp_server' as const,
            status: 'active' as const,
            endpointUrl: 'https://provider.example/mcp?token=raw-token',
            authConfigRef: 'vault/provider-secret',
          }),
        ),
      updateAdminMcpServerStatus:
        overrides.updateAdminMcpServerStatus ??
        vi.fn(() =>
          Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            mcpServerDisplayName: 'Swiggy Mock',
            description: 'Local no-auth MCP fixture.',
            categorySlug: 'quick_commerce',
            authBoundary: 'mcp_server' as const,
            status: 'disabled' as const,
            previousStatus: 'active' as const,
            newStatus: 'disabled' as const,
          }),
        ),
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
      listAdminMcpEndpoints:
        overrides.listAdminMcpEndpoints ??
        vi.fn(() =>
          Promise.resolve([
            {
              id: '44444444-4444-4444-8444-444444444444',
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'swiggy-mock',
              environment: 'local' as const,
              endpointHost: 'provider.example',
              endpointPath: '/mcp',
              transport: 'streamable_http' as const,
              authType: 'oauth2' as const,
              hasAuthConfigRef: true,
              status: 'active' as const,
              endpointUrl: 'https://provider.example/mcp?token=raw-token',
              authConfigRef: 'provider-auth-config:pinecommerce',
            },
          ]),
        ),
      getAdminMcpEndpoint:
        overrides.getAdminMcpEndpoint ??
        vi.fn(() =>
          Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'local' as const,
            endpointHost: 'provider.example',
            endpointPath: '/mcp',
            transport: 'streamable_http' as const,
            authType: 'oauth2' as const,
            hasAuthConfigRef: true,
            status: 'active' as const,
          }),
        ),
      createAdminMcpEndpoint:
        overrides.createAdminMcpEndpoint ??
        vi.fn(() =>
          Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            mcpServerId: 'mcp-server-id',
            environment: 'uat' as const,
            endpointUrl: 'https://provider.example/mcp?secret=raw-secret',
            transport: 'streamable_http' as const,
            authType: 'oauth2' as const,
            authConfigRef: 'provider-auth-config:pinecommerce',
            status: 'draft' as const,
          }),
        ),
      updateAdminMcpEndpoint:
        overrides.updateAdminMcpEndpoint ??
        vi.fn(() =>
          Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            mcpServerId: 'mcp-server-id',
            environment: 'uat' as const,
            endpointUrl: 'https://provider.example/mcp?code=raw-code&state=raw-state',
            transport: 'streamable_http' as const,
            authType: 'oauth2' as const,
            authConfigRef: 'provider-auth-config:pinecommerce',
            status: 'active' as const,
          }),
        ),
      updateAdminMcpEndpointStatus:
        overrides.updateAdminMcpEndpointStatus ??
        vi.fn(() =>
          Promise.resolve({
            id: '44444444-4444-4444-8444-444444444444',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'local' as const,
            endpointHost: 'provider.example',
            endpointPath: '/mcp',
            transport: 'streamable_http' as const,
            authType: 'oauth2' as const,
            hasAuthConfigRef: true,
            status: 'disabled' as const,
            previousStatus: 'active' as const,
            newStatus: 'disabled' as const,
          }),
        ),
      recordDiscoveredMcpTools:
        overrides.recordDiscoveredMcpTools ??
        vi.fn<ApiServiceBundle['registryRepository']['recordDiscoveredMcpTools']>(
          (providerSlug, mcpServerSlug, tools, discoveredAt) =>
            Promise.resolve(
              tools.map((tool, index) => ({
                id: `55555555-5555-4555-8555-55555555555${index}`,
                providerSlug,
                mcpServerSlug,
                name: tool.name,
                wireName: tool.wireName,
                displayName: tool.displayName,
                description: tool.description,
                inputSchema: tool.inputSchema,
                outputSchema: tool.outputSchema,
                requiredScopes: tool.requiredScopes,
                riskLevel: 'medium' as const,
                defaultPermission: 'ask_user' as const,
                defaultVisibility: 'hidden' as const,
                status: 'draft' as const,
                discoveredAt,
              })),
            ),
        ),
      listAdminMcpTools:
        overrides.listAdminMcpTools ??
        vi.fn(() =>
          Promise.resolve([
            {
              id: '55555555-5555-4555-8555-555555555555',
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'swiggy-mock',
              name: 'search_products',
              wireName: 'pinecommerce_swiggy_mock__search_products',
              displayName: 'Search Products',
              description: 'Search local products.',
              inputSchema: { type: 'object' },
              outputSchema: { type: 'object' },
              requiredScopes: ['products.read'],
              riskLevel: 'medium' as const,
              defaultPermission: 'ask_user' as const,
              defaultVisibility: 'hidden' as const,
              status: 'draft' as const,
              discoveredAt: new Date('2026-05-10T12:00:00.000Z'),
              endpointUrl: 'https://provider.example/mcp?token=raw-token',
              authConfigRef: 'provider-auth-config:pinecommerce',
            },
          ]),
        ),
      updateAdminMcpTool:
        overrides.updateAdminMcpTool ??
        vi.fn(() =>
          Promise.resolve({
            id: '55555555-5555-4555-8555-555555555555',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            name: 'search_products',
            wireName: 'pinecommerce_swiggy_mock__search_products',
            displayName: 'Reviewed Search',
            description: 'Reviewed search local products.',
            inputSchema: { type: 'object' },
            outputSchema: { type: 'object' },
            requiredScopes: ['products.read'],
            riskLevel: 'low' as const,
            defaultPermission: 'allow_after_connection' as const,
            defaultVisibility: 'visible' as const,
            status: 'active' as const,
            discoveredAt: new Date('2026-05-10T12:00:00.000Z'),
            endpointUrl: 'https://provider.example/mcp?token=raw-token',
            authConfigRef: 'provider-auth-config:pinecommerce',
          }),
        ),
      updateAdminMcpToolStatus:
        overrides.updateAdminMcpToolStatus ??
        vi.fn(() =>
          Promise.resolve({
            id: '55555555-5555-4555-8555-555555555555',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            wireName: 'pinecommerce_swiggy_mock__search_products',
            displayName: 'Search Products',
            riskLevel: 'medium' as const,
            defaultPermission: 'ask_user' as const,
            defaultVisibility: 'visible' as const,
            status: 'disabled' as const,
            previousStatus: 'active' as const,
            newStatus: 'disabled' as const,
          }),
        ),
      listProviderServers: vi.fn(),
      listMcpServerCatalog: vi.fn(),
      getMcpServerWithTools:
        overrides.getMcpServerWithTools ??
        vi.fn(() =>
          Promise.resolve({
            provider: {
              id: 'provider-id',
              slug: 'pinecommerce',
              displayName: 'Pine Commerce',
              description: null,
              status: 'active' as const,
            },
            server: {
              id: 'mcp-server-id',
              providerId: 'provider-id',
              categoryId: null,
              slug: 'swiggy-mock',
              displayName: 'Swiggy Mock',
              description: null,
              authBoundary: 'mcp_server' as const,
              status: 'active' as const,
            },
            categorySlug: null,
            endpoints: [
              {
                id: '44444444-4444-4444-8444-444444444444',
                mcpServerId: 'mcp-server-id',
                environment: 'local' as const,
                endpointUrl: 'http://localhost:8787/mcp?token=raw-token',
                transport: 'streamable_http' as const,
                authType: 'none' as const,
                authConfigRef: null,
                status: 'active' as const,
              },
            ],
            tools: [],
          }),
        ),
    },
    deepLinkService: {
      create: vi.fn(),
      consume: vi.fn(),
    },
    auditWriter: overrides.auditWriter ?? {
      write: vi.fn(() => Promise.resolve()),
    },
    auditEventReader:
      overrides.auditEventReader ??
      ({
        listAuditEvents: vi.fn(() =>
          Promise.resolve({
            events: [
              {
                id: 'event_abc123def456',
                eventType: 'runtime.tool_call_denied',
                actorUserId: 'user_abc123def456',
                targetType: 'provider',
                targetId: 'target_abc123def456',
                requestId: 'request-1',
                environment: 'local',
                decision: 'deny',
                reason: 'policy_denied',
                metadata: {
                  providerSlug: 'pinecommerce',
                  redacted_1: '[redacted]',
                  nested: {
                    redacted_0: '[redacted]',
                  },
                },
                createdAt: '2026-05-10T12:00:00.000Z',
              },
            ],
            limit: 50,
          }),
        ),
        getOperationsSummary: vi.fn(() =>
          Promise.resolve({
            environment: 'local',
            generatedAt: '2026-05-10T12:05:00.000Z',
            totals: {
              providerCount: 2,
              mcpServerCount: 2,
              endpointCount: 2,
              toolCount: 4,
              healthyProviderCount: 1,
              degradedProviderCount: 1,
              unavailableProviderCount: 0,
            },
            providers: [
              {
                providerId: 'provider_abc123def456',
                providerSlug: 'pinecommerce',
                displayName: 'Pine Commerce',
                environment: 'local',
                status: 'degraded',
                enabled: true,
                mcpServerCount: 1,
                endpointCount: 1,
                toolCount: 2,
                recentDenyCount: 1,
                recentErrorCount: 0,
                lastSignal: {
                  eventType: 'runtime.tool_call_denied',
                  decision: 'deny',
                  reason: 'policy_denied',
                  createdAt: '2026-05-10T12:00:00.000Z',
                },
              },
              {
                providerId: 'provider_def456abc123',
                providerSlug: 'shopmock',
                displayName: 'Shop Mock',
                environment: 'local',
                status: 'healthy',
                enabled: true,
                mcpServerCount: 1,
                endpointCount: 1,
                toolCount: 2,
                recentDenyCount: 0,
                recentErrorCount: 0,
                lastSignal: null,
              },
            ],
          }),
        ),
        listUserAuditEventsForSar: vi.fn(() =>
          Promise.resolve({ events: [], total: 0 }),
        ),
      } satisfies TestAuditEventReader),
    runtimeSafetyRepository:
      overrides.runtimeSafetyRepository ??
      ({
        listRuntimeSafetyControls: vi.fn(() =>
          Promise.resolve({
            killSwitches: [
              {
                id: 'ks_provider_local',
                scope: 'provider' as const,
                environment: 'local' as const,
                providerSlug: 'pinecommerce',
                mcpServerSlug: null,
                endpointId: null,
                toolWireName: null,
                active: true,
                reason: 'raw operator reason with token=raw-token',
                createdByUserId: 'user_security_admin',
                createdAt: new Date('2026-05-11T10:00:00.000Z'),
                endpointUrl: 'https://provider.example/mcp?token=raw-token',
                authConfigRef: 'vault/provider-secret',
              },
            ],
            rateLimitPolicies: [
              {
                id: 'rlp_tool_local',
                environment: 'local' as const,
                riskClass: 'high' as const,
                scopeKind: 'user_provider_mcp_tool' as const,
                providerSlug: 'pinecommerce',
                mcpServerSlug: 'swiggy-mock',
                endpointId: null,
                toolWireName: 'swiggy_mock__create_order',
                limit: 5,
                windowSeconds: 60,
                active: true,
                createdAt: new Date('2026-05-11T09:00:00.000Z'),
                updatedAt: new Date('2026-05-11T09:30:00.000Z'),
                rawToolPayload: { token: 'raw-token' },
              },
            ],
          }),
        ),
        activateKillSwitch: vi.fn((input) =>
          Promise.resolve({
            id: `ks_${input.scope}`,
            scope: input.scope,
            environment: input.environment,
            providerSlug: input.providerSlug,
            mcpServerSlug: input.mcpServerSlug ?? null,
            endpointId: input.endpointId ?? null,
            toolWireName: input.toolWireName ?? null,
            active: true,
            reason: input.reason,
            createdByUserId: input.createdByUserId,
            createdAt: new Date('2026-05-11T10:30:00.000Z'),
            endpointUrl: 'https://provider.example/mcp?secret=raw-secret',
            authConfigRef: 'vault/provider-secret',
            ...(input.riskClass === undefined ? {} : { riskClass: input.riskClass }),
          }),
        ),
        deactivateKillSwitch: vi.fn((id, input) =>
          Promise.resolve({
            id,
            scope: 'provider' as const,
            environment: input.environment,
            providerSlug: 'pinecommerce',
            mcpServerSlug: null,
            endpointId: null,
            toolWireName: null,
            active: false,
            reason: 'stored reason with raw-secret',
            deactivatedByUserId: input.deactivatedByUserId,
            createdAt: new Date('2026-05-11T10:00:00.000Z'),
            deactivatedAt: new Date('2026-05-11T11:00:00.000Z'),
          }),
        ),
        upsertRateLimitPolicy: vi.fn((input) =>
          Promise.resolve({
            id: input.policyId ?? 'rlp_upserted',
            environment: input.environment,
            riskClass: input.riskClass,
            scopeKind: input.scopeKind,
            providerSlug: input.providerSlug ?? null,
            mcpServerSlug: input.mcpServerSlug ?? null,
            endpointId: input.endpointId ?? null,
            toolWireName: input.toolWireName ?? null,
            limit: input.limit,
            windowSeconds: input.windowSeconds,
            active: input.active,
            createdAt: new Date('2026-05-11T09:00:00.000Z'),
            updatedAt: new Date('2026-05-11T11:30:00.000Z'),
          }),
        ),
      } satisfies TestRuntimeSafetyRepository),
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    providerMcpClient: overrides.providerMcpClient ?? {
      listTools: vi.fn(() =>
        Promise.resolve({
          ok: true as const,
          tools: [
            {
              name: 'search_products',
              title: 'Search Products',
              description: 'Search local products.',
              inputSchema: { type: 'object', examples: ['Bearer raw-token'] },
              outputSchema: { type: 'object' },
            },
          ],
        }),
      ),
      callTool: vi.fn(),
    },
  };
}

function sessionCookieHeader(): string {
  return `${config.session.cookieName}=${signedSessionCookie}`;
}

function createLogCaptureStream() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });

  return {
    stream,
    output: () => chunks.join(''),
  };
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

  it.each(['pine_security_admin', 'pine_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'returns safe runtime safety summaries to %s',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/runtime-safety?providerSlug=pinecommerce&active=true',
        headers: { cookie: sessionCookieHeader() },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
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
      });
      expect(response.body).not.toMatch(
        /raw-token|raw-secret|endpointUrl|authConfigRef|vault|operator reason|rawToolPayload/iu,
      );
      expect(services.runtimeSafetyRepository.listRuntimeSafetyControls).toHaveBeenCalledWith({
        environment: 'local',
        providerSlug: 'pinecommerce',
        active: true,
      });
      await app.close();
    },
  );

  it.each(['end_user', 'pine_readonly_admin'] satisfies PineRole[])(
    'denies %s from activating runtime safety kill switches',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: '/admin/runtime-safety/kill-switches',
        headers: { cookie: sessionCookieHeader() },
        payload: {
          scope: 'provider',
          providerSlug: 'pinecommerce',
          reason: 'Disable during incident.',
        },
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ error: 'insufficient_admin_role' });
      expect(services.runtimeSafetyRepository.activateKillSwitch).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it.each([
    [
      'provider',
      {
        scope: 'provider',
        providerSlug: 'pinecommerce',
        reason: 'Provider incident response.',
      },
    ],
    [
      'mcp_server',
      {
        scope: 'mcp_server',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        reason: 'MCP server incident response.',
      },
    ],
    [
      'endpoint',
      {
        scope: 'endpoint',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: 'endpoint_local',
        reason: 'Endpoint incident response.',
      },
    ],
    [
      'tool',
      {
        scope: 'tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        toolWireName: 'swiggy_mock__create_order',
        reason: 'Tool incident response.',
        riskClass: 'high',
      },
    ],
  ] as const)('accepts %s kill-switch scope for pine_security_admin', async (_label, payload) => {
    const services = createServices({ roles: ['pine_security_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/runtime-safety/kill-switches',
      headers: { cookie: sessionCookieHeader() },
      payload,
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      killSwitch: {
        id: `ks_${payload.scope}`,
        scope: payload.scope,
        environment: 'local',
        providerSlug: 'pinecommerce',
        active: true,
      },
    });
    expect(response.body).not.toMatch(/raw-secret|endpointUrl|authConfigRef|vault/iu);
    expect(services.runtimeSafetyRepository.activateKillSwitch).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('requires mutation capability to deactivate runtime safety kill switches', async () => {
    const readonlyServices = createServices({ roles: ['pine_readonly_admin'] });
    const readonlyApp = await buildApiApp(config, { serviceFactory: () => readonlyServices });

    const deniedResponse = await readonlyApp.inject({
      method: 'POST',
      url: '/admin/runtime-safety/kill-switches/ks_provider_local/deactivate',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(deniedResponse.statusCode).toBe(403);
    expect(readonlyServices.runtimeSafetyRepository.deactivateKillSwitch).not.toHaveBeenCalled();
    await readonlyApp.close();

    const securityServices = createServices({ roles: ['pine_security_admin'] });
    const securityApp = await buildApiApp(config, { serviceFactory: () => securityServices });

    const allowedResponse = await securityApp.inject({
      method: 'POST',
      url: '/admin/runtime-safety/kill-switches/ks_provider_local/deactivate',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(allowedResponse.statusCode).toBe(200);
    expect(allowedResponse.json()).toMatchObject({
      killSwitch: {
        id: 'ks_provider_local',
        active: false,
        deactivatedAt: '2026-05-11T11:00:00.000Z',
      },
    });
    expect(securityServices.runtimeSafetyRepository.deactivateKillSwitch).toHaveBeenCalledWith(
      'ks_provider_local',
      {
        environment: 'local',
        deactivatedByUserId: '11111111-1111-4111-8111-111111111111',
      },
    );
    await securityApp.close();
  });

  it('returns safe 400 for invalid runtime safety payloads without echoing secret reason text', async () => {
    const services = createServices({ roles: ['pine_security_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/runtime-safety/kill-switches',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        scope: 'tool',
        providerSlug: 'pinecommerce',
        reason: 'contains secret Bearer raw-token and database postgres://user:pass@db/pine',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_runtime_safety_input',
      message: 'Pine Connect could not validate that runtime safety request.',
    });
    expect(response.body).not.toMatch(/raw-token|postgres:\/\/|Bearer|database/iu);
    expect(services.runtimeSafetyRepository.activateKillSwitch).not.toHaveBeenCalled();
    await app.close();
  });

  it('allows pine_security_admin to upsert safe rate-limit policies', async () => {
    const services = createServices({ roles: ['pine_security_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/runtime-safety/rate-limit-policies',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        riskClass: 'high',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        toolWireName: 'swiggy_mock__create_order',
        limit: 3,
        windowSeconds: 60,
        active: true,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      rateLimitPolicy: {
        id: 'rlp_upserted',
        environment: 'local',
        riskClass: 'high',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        endpointId: null,
        toolWireName: 'swiggy_mock__create_order',
        limit: 3,
        windowSeconds: 60,
        active: true,
        createdAt: '2026-05-11T09:00:00.000Z',
        updatedAt: '2026-05-11T11:30:00.000Z',
      },
    });
    expect(response.body).not.toMatch(/endpointUrl|authConfigRef|raw-token|raw-secret|vault/iu);
    await app.close();
  });

  it('returns 404 when a supplied rate-limit policy ID is not mutable in this environment', async () => {
    const services = createServices({ roles: ['pine_security_admin'] });
    services.runtimeSafetyRepository.upsertRateLimitPolicy.mockResolvedValueOnce(null);
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/runtime-safety/rate-limit-policies',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        policyId: 'rlp_prod_only',
        riskClass: 'high',
        scopeKind: 'user_provider',
        providerSlug: 'pinecommerce',
        limit: 3,
        windowSeconds: 60,
        active: true,
      },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'runtime_safety_control_not_found',
      message: 'Pine Connect could not find that runtime safety control.',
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

  it('returns organization marketplace policy capabilities to organization admins', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ roles: ['organization_admin'] }),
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
        roles: ['organization_admin'],
      },
      adminAccess: {
        isAdmin: true,
        canReadRegistry: false,
        canMutateRegistry: false,
        canViewSecurity: false,
        canReadRuntimeSafety: false,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: true,
        canReadCommercial: false,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'organization_admin',
      },
    });
    expect(summaryResponse.statusCode).toBe(403);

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
          canReadRuntimeSafety: true,
          canActivateRuntimeSafetyKillSwitch:
            role === 'pine_admin' || role === 'pine_security_admin',
          canDeactivateRuntimeSafetyKillSwitch: role === 'pine_security_admin',
          canUpdateRuntimeSafetyPolicy: role === 'pine_security_admin',
          canReadOrganizationMarketplacePolicy: true,
          canMutateOrganizationMarketplacePolicy: false,
          canReadCommercial: role === 'pine_admin' || role === 'pine_readonly_admin',
          canMutateCommercial: false,
          canGenerateCommercialReports: false,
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

  it.each(['pine_admin', 'pine_security_admin'] satisfies PineRole[])(
    'allows %s to read masked admin audit events',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/audit-events?environment=local&decision=deny&limit=25',
        headers: { cookie: sessionCookieHeader() },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        events: [
          {
            id: 'event_abc123def456',
            eventType: 'runtime.tool_call_denied',
            actorUserId: 'user_abc123def456',
            targetType: 'provider',
            targetId: 'target_abc123def456',
            requestId: 'request-1',
            environment: 'local',
            decision: 'deny',
            reason: 'policy_denied',
            metadata: {
              providerSlug: 'pinecommerce',
              redacted_1: '[redacted]',
              nested: {
                redacted_0: '[redacted]',
              },
            },
            createdAt: '2026-05-10T12:00:00.000Z',
          },
        ],
        limit: 50,
      });
      expect(services.auditEventReader.listAuditEvents).toHaveBeenCalledWith({
        environment: 'local',
        decision: 'deny',
        limit: 25,
      });
      await app.close();
    },
  );

  it('blocks pine_readonly_admin from reading admin audit events', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/audit-events',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      error: 'insufficient_admin_role',
      message: 'Your Pine Connect account cannot view admin security events.',
    });
    expect(services.auditEventReader.listAuditEvents).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns admin audit events without unsafe secret or provider response details', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/audit-events',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).not.toMatch(
      /token|secret|cookie|code|state|endpointUrl|https:\/\/provider\.example|provider response body|raw-token|raw-secret|raw-cookie|raw-code|raw-state/iu,
    );
    await app.close();
  });

  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to read operations summary with safe health and error summaries',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/operations/summary',
        headers: { cookie: sessionCookieHeader() },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        environment: 'local',
        generatedAt: '2026-05-10T12:05:00.000Z',
        totals: {
          providerCount: 2,
          mcpServerCount: 2,
          endpointCount: 2,
          toolCount: 4,
          healthyProviderCount: 1,
          degradedProviderCount: 1,
          unavailableProviderCount: 0,
        },
        providers: [
          {
            providerId: 'provider_abc123def456',
            providerSlug: 'pinecommerce',
            displayName: 'Pine Commerce',
            environment: 'local',
            status: 'degraded',
            enabled: true,
            mcpServerCount: 1,
            endpointCount: 1,
            toolCount: 2,
            recentDenyCount: 1,
            recentErrorCount: 0,
            lastSignal: {
              eventType: 'runtime.tool_call_denied',
              decision: 'deny',
              reason: 'policy_denied',
              createdAt: '2026-05-10T12:00:00.000Z',
            },
          },
          {
            providerId: 'provider_def456abc123',
            providerSlug: 'shopmock',
            displayName: 'Shop Mock',
            environment: 'local',
            status: 'healthy',
            enabled: true,
            mcpServerCount: 1,
            endpointCount: 1,
            toolCount: 2,
            recentDenyCount: 0,
            recentErrorCount: 0,
            lastSignal: null,
          },
        ],
      });
      expect(services.auditEventReader.getOperationsSummary).toHaveBeenCalledWith('local');
      expect(response.body).not.toMatch(
        /token|secret|cookie|code|state|endpointUrl|provider response body|raw-token|raw-secret/iu,
      );
      await app.close();
    },
  );

  it('returns safe validation response for invalid audit event filters', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/audit-events?environment=prod-secret-provider&token=raw-token&decision=deny',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_audit_event_filter',
      message: 'Pine Connect could not validate that audit event request.',
    });
    expect(response.body).not.toMatch(/prod-secret-provider|raw-token|environment|token/iu);
    expect(services.auditEventReader.listAuditEvents).not.toHaveBeenCalled();
    await app.close();
  });

  it.each(['not-a-date', '0', '2026-02-30T00:00:00.000Z'])(
    'returns safe validation response for invalid audit date filter %s',
    async (createdAfter) => {
      const services = createServices();
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'GET',
        url: `/admin/audit-events?createdAfter=${encodeURIComponent(createdAfter)}`,
        headers: { cookie: sessionCookieHeader() },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({
        error: 'invalid_audit_event_filter',
        message: 'Pine Connect could not validate that audit event request.',
      });
      expect(response.body).not.toContain(createdAfter);
      expect(services.auditEventReader.listAuditEvents).not.toHaveBeenCalled();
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

  it.each(['pine_admin', 'pine_security_admin', 'pine_readonly_admin'] satisfies PineRole[])(
    'allows %s to read admin MCP tools without unsafe fields',
    async (role) => {
      const app = await buildApiApp(config, {
        serviceFactory: () => createServices({ roles: [role] }),
      });

      const response = await app.inject({
        method: 'GET',
        url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/tools',
        headers: { cookie: sessionCookieHeader() },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        tools: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            name: 'search_products',
            wireName: 'pinecommerce_swiggy_mock__search_products',
            displayName: 'Search Products',
            description: 'Search local products.',
            inputSchema: { type: 'object' },
            outputSchema: { type: 'object' },
            requiredScopes: ['products.read'],
            riskLevel: 'medium',
            defaultPermission: 'ask_user',
            defaultVisibility: 'hidden',
            status: 'draft',
            discoveredAt: '2026-05-10T12:00:00.000Z',
          },
        ],
      });
      expect(response.body).not.toMatch(
        /authConfigRef|endpointUrl|token|secret|cookie|code|state/iu,
      );
      await app.close();
    },
  );

  it('blocks end users from reading admin MCP tools', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/tools',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(403);
    expect(services.registryRepository.listAdminMcpTools).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns 404 when listing admin MCP tools for a missing provider server', async () => {
    const services = createServices({
      getMcpServerWithTools: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers/pinecommerce/mcp-servers/missing-server/tools',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'mcp_server_not_found',
      message: 'Pine Connect could not find that MCP server.',
    });
    expect(services.registryRepository.listAdminMcpTools).not.toHaveBeenCalled();
    await app.close();
  });

  it('allows pine_admin to discover tools and returns safe persisted metadata', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/tools/discover',
      headers: { cookie: sessionCookieHeader() },
      payload: { environment: 'local' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      tools: [
        {
          id: '55555555-5555-4555-8555-555555555550',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          name: 'search_products',
          wireName: 'pinecommerce_swiggy_mock__search_products',
          displayName: 'Search Products',
          description: 'Search local products.',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          requiredScopes: [],
          riskLevel: 'medium',
          defaultPermission: 'ask_user',
          defaultVisibility: 'hidden',
          status: 'draft',
          discoveredAt: expect.any(String),
        },
      ],
    });
    expect(response.body).not.toMatch(
      /authConfigRef|endpointUrl|Bearer raw-token|secret|cookie|code|state|examples/iu,
    );
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_tools_discovered',
        metadata: expect.objectContaining({
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          endpointEnvironment: 'local',
          status: 'success',
        }),
      }),
    );
    await app.close();
  });

  it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
    'blocks %s from discovering tools',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/tools/discover',
        headers: { cookie: sessionCookieHeader() },
        payload: { environment: 'local' },
      });

      expect(response.statusCode).toBe(403);
      expect(services.registryRepository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('maps discovery failures to safe responses without raw provider data', async () => {
    const services = createServices({
      providerMcpClient: {
        listTools: vi.fn(() =>
          Promise.resolve({
            ok: false as const,
            error: {
              code: 'provider_http_error' as const,
              message: 'Provider failed with raw-token provider body.',
              status: 502,
              retryable: true,
              attempts: 1,
            },
          }),
        ),
        callTool: vi.fn(),
      },
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/tools/discover',
      headers: { cookie: sessionCookieHeader() },
      payload: { environment: 'local' },
    });

    expect(response.statusCode).toBe(424);
    expect(response.json()).toEqual({
      error: 'provider_http_error',
      message: 'Provider MCP tool discovery failed.',
      retryable: true,
    });
    expect(response.body).not.toMatch(
      /raw-token|provider body|authConfigRef|endpointUrl|cookie|code|state|schema/iu,
    );
    await app.close();
  });

  it('allows pine_admin to update tool review metadata and returns safe fields only', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/tools/55555555-5555-4555-8555-555555555555',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        displayName: 'Reviewed Search',
        description: 'Reviewed search local products.',
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
        defaultVisibility: 'visible',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      tool: {
        id: '55555555-5555-4555-8555-555555555555',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        name: 'search_products',
        wireName: 'pinecommerce_swiggy_mock__search_products',
        displayName: 'Reviewed Search',
        description: 'Reviewed search local products.',
        inputSchema: { type: 'object' },
        outputSchema: { type: 'object' },
        requiredScopes: ['products.read'],
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
        defaultVisibility: 'visible',
        status: 'active',
        discoveredAt: '2026-05-10T12:00:00.000Z',
      },
    });
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    await app.close();
  });

  it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
    'blocks %s from updating tool review metadata',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'PATCH',
        url: '/admin/tools/55555555-5555-4555-8555-555555555555',
        headers: { cookie: sessionCookieHeader() },
        payload: {
          displayName: 'Blocked Search',
          description: null,
          riskLevel: 'low',
          defaultPermission: 'ask_user',
          defaultVisibility: 'hidden',
          status: 'draft',
        },
      });

      expect(response.statusCode).toBe(403);
      expect(services.registryRepository.updateAdminMcpTool).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('allows pine_admin to update provider, MCP server, endpoint, and tool status safely', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const providerResponse = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });
    const serverResponse = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });
    const endpointResponse = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/local/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });
    const toolResponse = await app.inject({
      method: 'PATCH',
      url: '/admin/tools/55555555-5555-4555-8555-555555555555/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });

    expect(providerResponse.statusCode).toBe(200);
    expect(serverResponse.statusCode).toBe(200);
    expect(endpointResponse.statusCode).toBe(200);
    expect(toolResponse.statusCode).toBe(200);
    expect(providerResponse.json()).toEqual({
      provider: {
        id: '33333333-3333-4333-8333-333333333333',
        providerSlug: 'pinecommerce',
        providerDisplayName: 'Pine Commerce',
        description: 'Local commerce provider.',
        status: 'disabled',
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(serverResponse.json()).toEqual({
      mcpServer: {
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        mcpServerDisplayName: 'Swiggy Mock',
        description: 'Local no-auth MCP fixture.',
        categorySlug: 'quick_commerce',
        authBoundary: 'mcp_server',
        status: 'disabled',
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(endpointResponse.json()).toEqual({
      endpoint: {
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'local',
        endpointHost: 'provider.example',
        endpointPath: '/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        hasAuthConfigRef: true,
        status: 'disabled',
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(toolResponse.json()).toEqual({
      tool: {
        id: '55555555-5555-4555-8555-555555555555',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        wireName: 'pinecommerce_swiggy_mock__search_products',
        displayName: 'Search Products',
        riskLevel: 'medium',
        defaultPermission: 'ask_user',
        defaultVisibility: 'visible',
        status: 'disabled',
        previousStatus: 'active',
        newStatus: 'disabled',
      },
    });
    expect(services.registryRepository.updateAdminProviderStatus).toHaveBeenCalledWith(
      'pinecommerce',
      'disabled',
    );
    expect(services.registryRepository.updateAdminMcpServerStatus).toHaveBeenCalledWith(
      'pinecommerce',
      'swiggy-mock',
      'disabled',
    );
    expect(services.registryRepository.updateAdminMcpEndpointStatus).toHaveBeenCalledWith(
      'pinecommerce',
      'swiggy-mock',
      'local',
      'disabled',
    );
    expect(services.registryRepository.updateAdminMcpToolStatus).toHaveBeenCalledWith(
      '55555555-5555-4555-8555-555555555555',
      'disabled',
    );
    expect(
      `${providerResponse.body}${serverResponse.body}${endpointResponse.body}${toolResponse.body}`,
    ).not.toMatch(/"endpointUrl"|"authConfigRef"|raw-token|raw-secret|cookie|code|state/iu);
    expect(JSON.stringify(vi.mocked(services.auditWriter.write).mock.calls)).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|cookie|code|state/iu,
    );
    await app.close();
  });

  it.each([
    ['/admin/providers/pinecommerce/status', 'updateAdminProviderStatus'],
    ['/admin/providers/pinecommerce/mcp-servers/swiggy-mock/status', 'updateAdminMcpServerStatus'],
    [
      '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/local/status',
      'updateAdminMcpEndpointStatus',
    ],
    ['/admin/tools/55555555-5555-4555-8555-555555555555/status', 'updateAdminMcpToolStatus'],
  ] as const)('returns 400 for invalid status on %s', async (url, methodName) => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url,
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'paused' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_registry_mutation_input',
      message: 'Pine Connect could not validate that registry mutation request.',
    });
    expect(services.registryRepository[methodName]).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it.each([
    [
      '/admin/providers/missing-provider/status',
      'updateAdminProviderStatus',
      { error: 'provider_not_found', message: 'Pine Connect could not find that provider.' },
    ],
    [
      '/admin/providers/pinecommerce/mcp-servers/missing-server/status',
      'updateAdminMcpServerStatus',
      {
        error: 'mcp_server_not_found',
        message: 'Pine Connect could not find that MCP server.',
      },
    ],
    [
      '/admin/tools/77777777-7777-4777-8777-777777777777/status',
      'updateAdminMcpToolStatus',
      { error: 'mcp_tool_not_found', message: 'Pine Connect could not find that MCP tool.' },
    ],
  ] as const)(
    'returns 404 without audit when status target is missing on %s',
    async (url, methodName, body) => {
      const services = createServices({
        [methodName]: vi.fn(() => Promise.resolve(null)),
      });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'PATCH',
        url,
        headers: { cookie: sessionCookieHeader() },
        payload: { status: 'disabled' },
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual(body);
      expect(services.auditWriter.write).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('returns 404 before mutation when endpoint status preflight target is missing', async () => {
    const getAdminMcpEndpoint = vi.fn<
      ApiServiceBundle['registryRepository']['getAdminMcpEndpoint']
    >(() => Promise.resolve(null));
    const updateAdminMcpEndpointStatus = vi.fn<
      ApiServiceBundle['registryRepository']['updateAdminMcpEndpointStatus']
    >(() => Promise.resolve(null));
    const writeAuditEvent = vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
      Promise.resolve(),
    );
    const services = createServices({
      getAdminMcpEndpoint,
      updateAdminMcpEndpointStatus,
      auditWriter: { write: writeAuditEvent },
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/prod/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'mcp_endpoint_not_found',
      message: 'Pine Connect could not find that MCP endpoint.',
    });
    expect(getAdminMcpEndpoint).toHaveBeenCalledWith('pinecommerce', 'swiggy-mock', 'prod');
    expect(updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(writeAuditEvent).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns safe validation denial when endpoint status update hits prod no-auth guardrail', async () => {
    const logs = createLogCaptureStream();
    const getAdminMcpEndpoint = vi.fn<
      ApiServiceBundle['registryRepository']['getAdminMcpEndpoint']
    >(() =>
      Promise.resolve({
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'prod' as const,
        endpointHost: 'prod.provider.example',
        endpointPath: '/mcp',
        transport: 'streamable_http' as const,
        authType: 'none' as const,
        hasAuthConfigRef: false,
        status: 'draft' as const,
      }),
    );
    const updateAdminMcpEndpointStatus = vi.fn<
      ApiServiceBundle['registryRepository']['updateAdminMcpEndpointStatus']
    >(() => Promise.resolve(null));
    const writeAuditEvent = vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
      Promise.resolve(),
    );
    const services = createServices({
      getAdminMcpEndpoint,
      updateAdminMcpEndpointStatus,
      auditWriter: { write: writeAuditEvent },
    });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      {
        serviceFactory: () => services,
        loggerStream: logs.stream,
      },
    );

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/prod/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'active' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_registry_mutation_input',
      message: 'Pine Connect could not validate that registry mutation request.',
    });
    expect(response.body).not.toMatch(
      /No-auth MCP endpoints|prod\.provider\.example|endpointUrl|authConfigRef|token|secret|cookie|code|state|vault/iu,
    );
    expect(logs.output()).not.toMatch(
      /No-auth MCP endpoints|prod\.provider\.example|endpointUrl|authConfigRef|token|secret|cookie|code|state|vault/iu,
    );
    expect(updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
    expect(writeAuditEvent).not.toHaveBeenCalled();
    await app.close();
  });

  it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
    'blocks %s from status-only registry mutations before repository calls',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const responses = await Promise.all([
        app.inject({
          method: 'PATCH',
          url: '/admin/providers/pinecommerce/status',
          headers: { cookie: sessionCookieHeader() },
          payload: { status: 'disabled' },
        }),
        app.inject({
          method: 'PATCH',
          url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/status',
          headers: { cookie: sessionCookieHeader() },
          payload: { status: 'disabled' },
        }),
        app.inject({
          method: 'PATCH',
          url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/local/status',
          headers: { cookie: sessionCookieHeader() },
          payload: { status: 'disabled' },
        }),
        app.inject({
          method: 'PATCH',
          url: '/admin/tools/55555555-5555-4555-8555-555555555555/status',
          headers: { cookie: sessionCookieHeader() },
          payload: { status: 'disabled' },
        }),
      ]);

      expect(responses.map((response) => response.statusCode)).toEqual([403, 403, 403, 403]);
      expect(services.registryRepository.updateAdminProviderStatus).not.toHaveBeenCalled();
      expect(services.registryRepository.updateAdminMcpServerStatus).not.toHaveBeenCalled();
      expect(services.registryRepository.updateAdminMcpEndpointStatus).not.toHaveBeenCalled();
      expect(services.registryRepository.updateAdminMcpToolStatus).not.toHaveBeenCalled();
      expect(services.auditWriter.write).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('logs safe status mutation denials with request and role context', async () => {
    const logs = createLogCaptureStream();
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      {
        serviceFactory: () => services,
        loggerStream: logs.stream,
      },
    );

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/status',
      headers: { cookie: sessionCookieHeader() },
      payload: { status: 'disabled' },
    });

    const logRecords = logs
      .output()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const denialLog = logRecords.find(
      (record) => record.reason === 'admin_registry_mutation_denied',
    );

    expect(response.statusCode).toBe(403);
    expect(denialLog).toEqual(
      expect.objectContaining({
        actorUserId: '11111111-1111-4111-8111-111111111111',
        reason: 'admin_registry_mutation_denied',
        role: 'pine_readonly_admin',
        roles: ['pine_readonly_admin'],
        requestId: expect.any(String),
      }),
    );
    expect(logs.output()).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    expect(services.registryRepository.updateAdminProviderStatus).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('blocks unauthenticated status-only registry mutations before repository calls', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/status',
      payload: { status: 'disabled' },
    });

    expect(response.statusCode).toBe(401);
    expect(services.registryRepository.updateAdminProviderStatus).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('allows pine_admin to create a provider and writes a safe audit event', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'zomato',
        displayName: 'Zomato',
        description: 'Food delivery MCP services.',
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      provider: {
        id: 'provider-id',
        providerSlug: 'zomato',
        providerDisplayName: 'Zomato',
        description: 'Food delivery MCP services.',
        status: 'draft',
      },
    });
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.provider_created',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        decision: 'allow',
        metadata: expect.objectContaining({
          providerSlug: 'zomato',
          changedFields: ['slug', 'displayName', 'description', 'status'],
          newStatus: 'draft',
        }),
      }),
    );
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    expect(JSON.stringify(vi.mocked(services.auditWriter.write).mock.calls)).not.toMatch(
      /authConfigRef|endpointUrl|token|secret|cookie|code|state/iu,
    );
    await app.close();
  });

  it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
    'blocks %s from creating providers',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const response = await app.inject({
        method: 'POST',
        url: '/admin/providers',
        headers: { cookie: sessionCookieHeader() },
        payload: {
          slug: 'blocked-provider',
          displayName: 'Blocked Provider',
          description: null,
          status: 'draft',
        },
      });

      expect(response.statusCode).toBe(403);
      expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
      expect(services.auditWriter.write).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('logs safe registry mutation denials with request and role context', async () => {
    const logs = createLogCaptureStream();
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(
      createApiTestConfig({ logging: { enabled: true, level: 'warn' } }),
      {
        serviceFactory: () => services,
        loggerStream: logs.stream,
      },
    );

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'blocked-provider',
        displayName: 'Blocked Provider',
        description: null,
        status: 'draft',
      },
    });

    const logRecords = logs
      .output()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const denialLog = logRecords.find(
      (record) => record.reason === 'admin_registry_mutation_denied',
    );

    expect(response.statusCode).toBe(403);
    expect(denialLog).toEqual(
      expect.objectContaining({
        actorUserId: '11111111-1111-4111-8111-111111111111',
        reason: 'admin_registry_mutation_denied',
        role: 'pine_readonly_admin',
        roles: ['pine_readonly_admin'],
        requestId: expect.any(String),
      }),
    );
    expect(logs.output()).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('blocks unauthenticated provider creation before repository calls', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      payload: {
        slug: 'blocked-provider',
        displayName: 'Blocked Provider',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(401);
    expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('allows pine_admin to create an MCP server under a provider', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/swiggy/mcp-servers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'instamart',
        displayName: 'Instamart MCP',
        description: 'Quick commerce MCP server.',
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      mcpServer: {
        id: 'mcp-server-id',
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        mcpServerDisplayName: 'Instamart MCP',
        description: 'Quick commerce MCP server.',
        categorySlug: 'quick_commerce',
        authBoundary: 'provider',
        status: 'draft',
      },
    });
    expect(services.registryRepository.createAdminMcpServer).toHaveBeenCalledWith({
      providerSlug: 'swiggy',
      slug: 'instamart',
      displayName: 'Instamart MCP',
      description: 'Quick commerce MCP server.',
      categorySlug: 'quick_commerce',
      authBoundary: 'provider',
      status: 'draft',
    });
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    await app.close();
  });

  it('returns 404 without success audit when provider update target is missing', async () => {
    const services = createServices({
      updateAdminProvider: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/missing-provider',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        displayName: 'Missing Provider',
        description: null,
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'provider_not_found',
      message: 'Pine Connect could not find that provider.',
    });
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('maps MCP server auth-boundary conflicts to safe 409 responses', async () => {
    const services = createServices({
      updateAdminMcpServer: vi.fn(() =>
        Promise.reject(
          new Error(
            'MCP server auth boundary conflicts with existing endpoint auth config refs: swiggy/instamart',
          ),
        ),
      ),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/swiggy/mcp-servers/instamart',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        displayName: 'Instamart MCP',
        description: null,
        categorySlug: null,
        authBoundary: 'mcp_server',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: 'registry_mutation_conflict',
      message:
        'Pine Connect could not apply that registry mutation because it conflicts with existing registry records.',
    });
    expect(response.body).not.toMatch(/authConfigRef|endpointUrl|token|secret|cookie|code|state/iu);
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('maps duplicate provider creation to 409', async () => {
    const services = createServices({
      createAdminProvider: vi.fn(() =>
        Promise.reject(new Error('Provider already exists: zomato')),
      ),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'zomato',
        displayName: 'Zomato',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: 'registry_object_already_exists',
      message: 'Pine Connect already has a registry object with that slug.',
    });
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('does not map unrelated already-exists failures to duplicate registry conflicts', async () => {
    const services = createServices({
      auditWriter: {
        write: vi.fn(() => Promise.reject(new Error('Audit sink already exists: outage'))),
      },
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'zomato',
        displayName: 'Zomato',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).not.toEqual({
      error: 'registry_object_already_exists',
      message: 'Pine Connect already has a registry object with that slug.',
    });
    await app.close();
  });

  it('returns 400 for invalid provider creation body before repository calls', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'Invalid Provider Slug',
        displayName: 'Invalid Provider',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_registry_mutation_input',
      message: 'Pine Connect could not validate that registry mutation request.',
    });
    expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns documented 400 body when Fastify schema validation rejects mutation input', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        slug: 'zomato',
        description: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_registry_mutation_input',
      message: 'Pine Connect could not validate that registry mutation request.',
    });
    expect(services.registryRepository.createAdminProvider).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns safe MCP endpoint summaries for one provider server', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
      headers: { cookie: sessionCookieHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      endpoints: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          environment: 'local',
          endpointHost: 'provider.example',
          endpointPath: '/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          hasAuthConfigRef: true,
          status: 'active',
        },
      ],
    });
    expect(services.registryRepository.listAdminMcpEndpoints).toHaveBeenCalledWith(
      'pinecommerce',
      'swiggy-mock',
    );
    expect(response.body).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|raw-code|raw-state|vault/iu,
    );
    await app.close();
  });

  it('allows pine_admin to create an MCP endpoint and returns a safe summary', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        environment: 'uat',
        endpointUrl: 'https://provider.example/mcp?secret=raw-secret',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      endpoint: {
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'uat',
        endpointHost: 'provider.example',
        endpointPath: '/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        hasAuthConfigRef: true,
        status: 'draft',
      },
    });
    expect(services.registryRepository.createAdminMcpEndpoint).toHaveBeenCalledWith({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      environment: 'uat',
      endpointUrl: 'https://provider.example/mcp?secret=raw-secret',
      transport: 'streamable_http',
      authType: 'oauth2',
      authConfigRef: 'provider-auth-config:pinecommerce',
      status: 'draft',
    });
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_endpoint_created',
        targetType: 'mcp_endpoint',
        metadata: expect.objectContaining({
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          endpointEnvironment: 'uat',
          endpointHost: 'provider.example',
          endpointPath: '/mcp',
          hasAuthConfigRef: true,
          newStatus: 'draft',
        }),
      }),
    );
    expect(response.body).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|raw-code|raw-state|vault/iu,
    );
    expect(JSON.stringify(vi.mocked(services.auditWriter.write).mock.calls)).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|raw-code|raw-state|vault/iu,
    );
    await app.close();
  });

  it('allows pine_admin to update an MCP endpoint and returns a safe summary', async () => {
    const services = createServices({
      listAdminMcpEndpoints: vi.fn(() =>
        Promise.resolve([
          {
            id: '44444444-4444-4444-8444-444444444444',
            providerSlug: 'pinecommerce',
            mcpServerSlug: 'swiggy-mock',
            environment: 'uat' as const,
            endpointHost: 'provider.example',
            endpointPath: '/old',
            transport: 'streamable_http' as const,
            authType: 'oauth2' as const,
            hasAuthConfigRef: true,
            status: 'draft' as const,
          },
        ]),
      ),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/uat',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        endpointUrl: 'https://provider.example/mcp?code=raw-code&state=raw-state',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      endpoint: {
        id: '44444444-4444-4444-8444-444444444444',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
        environment: 'uat',
        endpointHost: 'provider.example',
        endpointPath: '/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        hasAuthConfigRef: true,
        status: 'active',
      },
    });
    expect(services.registryRepository.updateAdminMcpEndpoint).toHaveBeenCalledWith(
      'pinecommerce',
      'swiggy-mock',
      'uat',
      {
        endpointUrl: 'https://provider.example/mcp?code=raw-code&state=raw-state',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'active',
      },
    );
    expect(services.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_endpoint_updated',
        metadata: expect.objectContaining({
          previousStatus: 'draft',
          newStatus: 'active',
        }),
      }),
    );
    expect(response.body).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|raw-code|raw-state|vault/iu,
    );
    await app.close();
  });

  it.each(['pine_readonly_admin', 'pine_security_admin', 'end_user'] satisfies PineRole[])(
    'blocks %s from mutating MCP endpoints before repository calls',
    async (role) => {
      const services = createServices({ roles: [role] });
      const app = await buildApiApp(config, { serviceFactory: () => services });

      const createResponse = await app.inject({
        method: 'POST',
        url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
        headers: { cookie: sessionCookieHeader() },
        payload: {
          environment: 'uat',
          endpointUrl: 'https://provider.example/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:pinecommerce',
          status: 'draft',
        },
      });
      const updateResponse = await app.inject({
        method: 'PATCH',
        url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/uat',
        headers: { cookie: sessionCookieHeader() },
        payload: {
          endpointUrl: 'https://provider.example/mcp',
          transport: 'streamable_http',
          authType: 'oauth2',
          authConfigRef: 'provider-auth-config:pinecommerce',
          status: 'active',
        },
      });

      expect(createResponse.statusCode).toBe(403);
      expect(updateResponse.statusCode).toBe(403);
      expect(services.registryRepository.createAdminMcpEndpoint).not.toHaveBeenCalled();
      expect(services.registryRepository.updateAdminMcpEndpoint).not.toHaveBeenCalled();
      expect(services.auditWriter.write).not.toHaveBeenCalled();
      await app.close();
    },
  );

  it('rejects prod no-auth MCP endpoint creation before repository calls', async () => {
    const services = createServices();
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        environment: 'prod',
        endpointUrl: 'https://provider.example/mcp',
        transport: 'streamable_http',
        authType: 'none',
        authConfigRef: null,
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_registry_mutation_input',
      message: 'Pine Connect could not validate that registry mutation request.',
    });
    expect(services.registryRepository.createAdminMcpEndpoint).not.toHaveBeenCalled();
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('maps duplicate MCP endpoint creation to 409', async () => {
    const services = createServices({
      createAdminMcpEndpoint: vi.fn(() =>
        Promise.reject(new Error('MCP endpoint already exists: pinecommerce/swiggy-mock/uat')),
      ),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        environment: 'uat',
        endpointUrl: 'https://provider.example/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: 'registry_object_already_exists',
      message: 'Pine Connect already has a registry object with that slug.',
    });
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('returns 404 without success audit when MCP endpoint update target is missing', async () => {
    const services = createServices({
      updateAdminMcpEndpoint: vi.fn(() => Promise.resolve(null)),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'PATCH',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints/uat',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        endpointUrl: 'https://provider.example/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'active',
      },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: 'mcp_endpoint_not_found',
      message: 'Pine Connect could not find that MCP endpoint.',
    });
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });

  it('maps MCP endpoint auth-boundary conflicts to safe 409 responses', async () => {
    const services = createServices({
      createAdminMcpEndpoint: vi.fn(() =>
        Promise.reject(
          new Error(
            'Endpoint auth config ref does not match auth boundary: pinecommerce/swiggy-mock',
          ),
        ),
      ),
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: '/admin/providers/pinecommerce/mcp-servers/swiggy-mock/endpoints',
      headers: { cookie: sessionCookieHeader() },
      payload: {
        environment: 'uat',
        endpointUrl: 'https://provider.example/mcp',
        transport: 'streamable_http',
        authType: 'oauth2',
        authConfigRef: 'provider-auth-config:pinecommerce',
        status: 'draft',
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: 'registry_mutation_conflict',
      message:
        'Pine Connect could not apply that registry mutation because it conflicts with existing registry records.',
    });
    expect(response.body).not.toMatch(
      /"endpointUrl"|"authConfigRef"|raw-token|raw-secret|raw-code|raw-state|vault/iu,
    );
    expect(services.auditWriter.write).not.toHaveBeenCalled();
    await app.close();
  });
});
