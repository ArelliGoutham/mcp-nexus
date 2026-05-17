/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/unbound-method -- Route tests assert directly on JSON payloads and Vitest mock call state on service object methods. */
import type { PineRole } from '@pine-connect/auth';
import type { StoredMcpToolPreviewRun } from '@pine-connect/db';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const signedSessionCookie = 'signed-session-cookie-value';
const adminUserId = '11111111-1111-4111-8111-111111111111';
const submissionId = '22222222-2222-4222-8222-222222222222';
const endpointSubmissionId = '33333333-3333-4333-8333-333333333333';
const previewRunId = '44444444-4444-4444-8444-444444444444';
const previewItemId = '55555555-5555-4555-8555-555555555555';

interface AdminMcpToolPreviewImportTarget {
  readonly previewRun: StoredMcpToolPreviewRun;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

type PreviewRepository = ApiServiceBundle['mcpToolPreviewRepository'] & {
  readonly findImportTargetForAdminRun: ReturnType<
    typeof vi.fn<(previewRunId: string) => Promise<AdminMcpToolPreviewImportTarget | null>>
  >;
};

function createServices(
  overrides: {
    readonly roles?: readonly PineRole[];
    readonly previewRun?: StoredMcpToolPreviewRun;
    readonly previewRepository?: Partial<PreviewRepository>;
    readonly recordDiscoveredMcpTools?: ApiServiceBundle['registryRepository']['recordDiscoveredMcpTools'];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
  } = {},
): ApiLegacyServiceBundle & {
  readonly mcpToolPreviewRepository: PreviewRepository;
} {
  const roles = overrides.roles ?? (['pine_admin'] satisfies PineRole[]);
  const previewRun = overrides.previewRun ?? completedPreviewRun;
  const previewRepository = createPreviewRepository(previewRun, overrides.previewRepository);
  const recordDiscoveredMcpTools =
    overrides.recordDiscoveredMcpTools ??
    vi.fn<ApiServiceBundle['registryRepository']['recordDiscoveredMcpTools']>(
      (providerSlug, mcpServerSlug, tools, discoveredAt) =>
        Promise.resolve(
          tools.map((tool, index) => ({
            id: `66666666-6666-4666-8666-66666666666${index}`,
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
    );

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn<ApiServiceBundle['authService']['resolveSession']>(
        ({ sessionCookieValue }) => {
          if (sessionCookieValue !== signedSessionCookie) {
            throw new Error('Invalid Pine Connect session');
          }

          const now = new Date('2026-05-15T00:00:00.000Z');
          return Promise.resolve({
            id: '77777777-7777-4777-8777-777777777777',
            userId: adminUserId,
            sessionBinding: 'test-session-binding',
            roles: [...roles],
            createdAt: now,
            expiresAt: now,
            revokedAt: null,
            user: {
              id: adminUserId,
              authProvider: 'dev',
              authSubject: 'local-admin@pineconnect.local',
              email: 'local-admin@pineconnect.local',
              displayName: 'Local Admin',
              roles: [...roles],
              status: 'active',
            },
          });
        },
      ),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(recordDiscoveredMcpTools),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter:
      overrides.auditWriter ??
      ({
        write: vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
          Promise.resolve(undefined),
        ),
      } satisfies ApiServiceBundle['auditWriter']),
    mcpOAuthService: {
      registerClient: vi.fn(),
      createAuthorizationCode: vi.fn(),
      exchangeAuthorizationCode: vi.fn(),
      verifyAccessToken: vi.fn(),
    },
    mcpToolPreviewRepository: previewRepository,
  };
}

function createPreviewRepository(
  previewRun: StoredMcpToolPreviewRun,
  overrides: Partial<PreviewRepository> = {},
): PreviewRepository {
  return {
    createRun: vi.fn(),
    completeRunWithItems: vi.fn(),
    listForDeveloperSubmission: vi.fn(),
    listForAdminSubmission: vi.fn(() => Promise.resolve([previewRun])),
    upsertSuggestionForDeveloper: vi.fn(),
    markImported: vi.fn<PreviewRepository['markImported']>(() =>
      Promise.resolve({
        ...previewRun,
        status: 'imported',
        importedAt: new Date('2026-05-15T00:05:00.000Z'),
        importedByUserId: adminUserId,
      }),
    ),
    findBackendTargetByEndpointSubmissionId: vi.fn(),
    findImportTargetForAdminRun: vi.fn(() =>
      Promise.resolve({
        previewRun,
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy-mock',
      }),
    ),
    ...overrides,
  };
}

function createRegistryRepository(
  recordDiscoveredMcpTools: ApiServiceBundle['registryRepository']['recordDiscoveredMcpTools'],
): ApiServiceBundle['registryRepository'] {
  const fn = vi.fn();
  return {
    upsertCategory: fn,
    upsertProvider: fn,
    upsertMcpServer: fn,
    upsertMcpEndpoint: fn,
    upsertMcpTool: fn,
    createAdminProvider: fn,
    updateAdminProvider: fn,
    updateAdminProviderStatus: fn,
    createAdminMcpServer: fn,
    updateAdminMcpServer: fn,
    updateAdminMcpServerStatus: fn,
    getAdminRegistrySummary: fn,
    listAdminProviders: fn,
    getAdminProvider: fn,
    listAdminMcpServers: fn,
    listAdminMcpEndpoints: fn,
    getAdminMcpEndpoint: fn,
    createAdminMcpEndpoint: fn,
    updateAdminMcpEndpoint: fn,
    updateAdminMcpEndpointStatus: fn,
    listProviderServers: fn,
    getMcpServerWithTools: fn,
    listMcpServerCatalog: fn,
    recordDiscoveredMcpTools,
    listAdminMcpTools: fn,
    updateAdminMcpTool: fn,
    updateAdminMcpToolStatus: fn,
  };
}

describe('admin MCP tool preview routes', () => {
  it('allows readonly admins to list safe preview evidence and developer suggestions', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/mcp-server-submissions/${submissionId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      previewRuns: [toPreviewRunJson(completedPreviewRun, { includeDeveloperNotes: false })],
    });
    expect(services.mcpToolPreviewRepository.listForAdminSubmission).toHaveBeenCalledWith(
      submissionId,
    );
    expect(response.body).not.toMatch(
      /endpointUrl|authConfigRef|raw-token|secret|cookie|oauth-client-secret/iu,
    );
    await app.close();
  });

  it('blocks non-admin users from listing preview evidence', async () => {
    const services = createServices({ roles: ['end_user'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'GET',
      url: `/admin/mcp-server-submissions/${submissionId}/tool-previews`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(services.mcpToolPreviewRepository.listForAdminSubmission).not.toHaveBeenCalled();
    await app.close();
  });

  it('imports clean preview items into draft hidden ask-user tool review records', async () => {
    const auditWriter = {
      write: vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
        Promise.resolve(undefined),
      ),
    };
    const services = createServices({ auditWriter });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/tool-preview-runs/${previewRunId}/import`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(200);
    expect(services.registryRepository.recordDiscoveredMcpTools).toHaveBeenCalledWith(
      'pinecommerce',
      'swiggy-mock',
      [
        {
          name: 'search.products',
          wireName: 'pinecommerce_swiggy_mock__search_products',
          displayName: 'Provider Suggested Search',
          description: 'Provider suggested description.',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          outputSchema: { type: 'object' },
          requiredScopes: [],
        },
      ],
      expect.any(Date),
    );
    expect(response.json()).toMatchObject({
      previewRun: {
        id: previewRunId,
        status: 'imported',
        importedByUserId: adminUserId,
      },
      tools: [
        {
          riskLevel: 'medium',
          defaultPermission: 'ask_user',
          defaultVisibility: 'hidden',
          status: 'draft',
        },
      ],
    });
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /raw-token|developer note|endpointUrl|authConfigRef|secret|cookie/iu,
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_tool_preview_imported',
        targetType: 'mcp_tool_preview_run',
        targetId: previewRunId,
        metadata: expect.objectContaining({
          previewRunId,
          serverSubmissionId: submissionId,
          previewItemCount: 1,
          importedToolCount: 1,
        }),
      }),
    );
    await app.close();
  });

  it('denies import when a preview run contains rejected preview items', async () => {
    const auditWriter = {
      write: vi.fn<ApiServiceBundle['auditWriter']['write']>(() =>
        Promise.resolve(undefined),
      ),
    };
    const services = createServices({
      auditWriter,
      previewRun: {
        ...completedPreviewRun,
        items: [
          {
            ...completedPreviewRun.items[0],
            maskingStatus: 'rejected',
            safeWarnings: ['schema_rejected'],
          },
        ],
      },
    });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/tool-preview-runs/${previewRunId}/import`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      reason: 'preview_contains_rejected_items',
    });
    expect(services.registryRepository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
    expect(services.mcpToolPreviewRepository.markImported).not.toHaveBeenCalled();
    expect(JSON.stringify(auditWriter.write.mock.calls)).not.toMatch(
      /raw-token|developer note|endpointUrl|authConfigRef|secret|cookie/iu,
    );
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.mcp_tool_preview_import_denied',
        decision: 'deny',
        reason: 'preview_contains_rejected_items',
      }),
    );
    await app.close();
  });

  it('requires registry mutation access before importing previews', async () => {
    const services = createServices({ roles: ['pine_readonly_admin'] });
    const app = await buildApiApp(config, { serviceFactory: () => services });

    const response = await app.inject({
      method: 'POST',
      url: `/admin/tool-preview-runs/${previewRunId}/import`,
      cookies: { pine_connect_session: signedSessionCookie },
    });

    expect(response.statusCode).toBe(403);
    expect(services.registryRepository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
    await app.close();
  });

  it('requires security-visible admin access for high-risk or restricted suggestions', async () => {
    const { AdminMcpToolPreviewImportService } = await import(
      '../admin/admin-mcp-tool-preview-import-service.js'
    );
    const services = createServices({
      previewRun: {
        ...completedPreviewRun,
        items: [
          {
            ...completedPreviewRun.items[0],
            suggestion: {
              ...completedPreviewRun.items[0].suggestion,
              suggestedRiskLevel: 'restricted',
            },
          },
        ],
      },
    });
    const service = new AdminMcpToolPreviewImportService({
      config,
      previewRepository: services.mcpToolPreviewRepository,
      registryRepository: services.registryRepository,
      auditWriter: services.auditWriter,
      now: () => new Date('2026-05-15T00:10:00.000Z'),
    });

    const result = await service.importPreviewRun({
      requestId: 'request-id',
      actor: {
        id: adminUserId,
        email: 'local-admin@pineconnect.local',
        displayName: 'Local Admin',
        roles: ['pine_admin'],
      },
      adminAccess: {
        isAdmin: true,
        canReadRegistry: true,
        canMutateRegistry: true,
        canViewSecurity: false,
        canReadRuntimeSafety: true,
        canActivateRuntimeSafetyKillSwitch: false,
        canDeactivateRuntimeSafetyKillSwitch: false,
        canUpdateRuntimeSafetyPolicy: false,
        canReadOrganizationMarketplacePolicy: true,
        canMutateOrganizationMarketplacePolicy: false,
        canReadCommercial: true,
        canMutateCommercial: false,
        canGenerateCommercialReports: false,
        role: 'pine_admin',
      },
      previewRunId,
    });

    expect(result).toEqual({
      status: 'denied',
      reason: 'security_admin_required_for_high_risk_preview_import',
    });
    expect(services.registryRepository.recordDiscoveredMcpTools).not.toHaveBeenCalled();
  });
});

const completedPreviewRun = {
  id: previewRunId,
  serverSubmissionId: submissionId,
  endpointSubmissionId,
  validationRunId: '88888888-8888-4888-8888-888888888888',
  providerId: '99999999-9999-4999-8999-999999999999',
  requestedByUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  requestId: 'preview-request-id',
  status: 'completed',
  environment: 'local',
  safeFailureCode: null,
  safeFailureMessage: null,
  toolCount: 1,
  createdAt: new Date('2026-05-15T00:00:00.000Z'),
  updatedAt: new Date('2026-05-15T00:01:00.000Z'),
  completedAt: new Date('2026-05-15T00:01:00.000Z'),
  importedAt: null,
  importedByUserId: null,
  items: [
    {
      id: previewItemId,
      previewRunId,
      nativeName: 'search.products',
      wireName: 'pinecommerce_swiggy_mock__search_products',
      displayName: 'Search Products',
      description: 'Search products safely.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      outputSchema: { type: 'object' },
      schemaFingerprint: 'schema_fingerprint_1',
      maskingStatus: 'clean',
      safeWarnings: [],
      createdAt: new Date('2026-05-15T00:00:30.000Z'),
      updatedAt: new Date('2026-05-15T00:00:30.000Z'),
      suggestion: {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        previewItemId,
        suggestedDisplayName: 'Provider Suggested Search',
        suggestedDescription: 'Provider suggested description.',
        suggestedCategorySlug: 'commerce',
        suggestedRiskLevel: 'medium',
        suggestedDefaultPermission: 'allow_after_connection',
        developerNotes: 'developer note with raw-token that must stay out of audit',
        updatedByUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        createdAt: new Date('2026-05-15T00:02:00.000Z'),
        updatedAt: new Date('2026-05-15T00:02:00.000Z'),
      },
    },
  ],
} as const satisfies StoredMcpToolPreviewRun;

function toPreviewRunJson(
  run: StoredMcpToolPreviewRun,
  options: { readonly includeDeveloperNotes?: boolean } = {},
) {
  return {
    ...run,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    completedAt: run.completedAt?.toISOString() ?? null,
    importedAt: run.importedAt?.toISOString() ?? null,
    items: run.items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      suggestion: item.suggestion
        ? {
            ...item.suggestion,
            developerNotes:
              options.includeDeveloperNotes === false ? null : item.suggestion.developerNotes,
            createdAt: item.suggestion.createdAt.toISOString(),
            updatedAt: item.suggestion.updatedAt.toISOString(),
          }
        : null,
    })),
  };
}
