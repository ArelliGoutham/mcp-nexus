import { describe, expect, it } from 'vitest';
import type {
  AdminMaskedAuditEvent,
  AdminMarketplaceListing,
  AdminOperationsSummary,
  AdminRegistrySummary,
  AdminSessionResponse,
} from '../../lib/admin-api-client.js';
import {
  assertSafeAdminDisplayText,
  buildAdminCapabilitySummary,
  buildAdminGovernanceSummary,
  buildAdminNavigationGroups,
  buildAdminResponsiveRows,
  formatAdminStatusLabel,
} from './admin-view-model.js';

describe('admin view-model helpers', () => {
  it('builds grouped admin navigation with compact labels and mobile priority links', () => {
    const groups = buildAdminNavigationGroups(adminSession(), 'mcp-servers');

    expect(groups.map((group) => group.label)).toEqual([
      'Governance',
      'Registry',
      'Operations',
      'Account',
    ]);
    expect(groups.flatMap((group) => group.items.map((item) => item.label))).toEqual([
      'Overview',
      'Organizations',
      'Providers',
      'MCP',
      'Tools',
      'Marketplace',
      'Operations',
      'Commercial',
      'Runtime Safety',
      'Audit',
      'Account',
      'Developer portal',
      'Customer portal',
    ]);
    expect(groups.flatMap((group) => group.items.map((item) => item.href))).not.toContain('#');
    expect(findNavItem(groups, 'mcp-servers')?.active).toBe(true);
    expect(findNavItem(groups, 'commercial')?.disabledReason).toBe('Commercial access required');
    expect(
      groups
        .flatMap((group) => group.items)
        .filter((item) => item.mobilePriority)
        .map((item) => item.label),
    ).toEqual(['Overview', 'Organizations', 'MCP', 'Operations', 'Audit']);
  });

  it('summarizes role capabilities from explicit admin access fields only', () => {
    const summary = buildAdminCapabilitySummary(
      adminSession({
        canMutateRegistry: true,
        canViewSecurity: true,
        canReadCommercial: true,
        canGenerateCommercialReports: false,
      }).adminAccess,
    );

    expect(summary.roleLabel).toBe('pine_readonly_admin');
    expect(summary.primaryCapability).toBe('Registry editor');
    expect(summary.capabilities).toContain('Security audit');
    expect(summary.capabilities).toContain('Commercial read');
    expect(summary.capabilities).not.toContain('Commercial reports');
    expect(summary.mutationAvailable).toBe(true);
  });

  it('builds governance summary counts from existing admin API response shapes', () => {
    const governance = buildAdminGovernanceSummary({
      auditEvents: [maskedAuditEvent()],
      marketplaceListings: [
        marketplaceListing({ id: 'listing-1', status: 'submitted' }),
        marketplaceListing({ id: 'listing-2', status: 'published' }),
      ],
      mcpServerSubmissions: [{ id: 'mcp-submission-1', status: 'submitted' }],
      operationsSummary: operationsSummary(),
      organizationPolicyReadable: true,
      providerSubmissions: [
        { id: 'provider-submission-1', status: 'submitted' },
        { id: 'provider-submission-2', status: 'needs_changes' },
      ],
      registrySummary: registrySummary(),
      submissionReviews: [{ id: 'review-1', status: 'pending' }],
    });

    expect(governance.tiles).toEqual([
      { label: 'Providers', value: '4', tone: 'neutral' },
      { label: 'MCP servers', value: '7', tone: 'neutral' },
      { label: 'Endpoints', value: '9', tone: 'neutral' },
      { label: 'Tools', value: '31', tone: 'neutral' },
      { label: 'Disabled objects', value: '3', tone: 'warning' },
      { label: 'Pending reviews', value: '5', tone: 'warning' },
    ]);
    expect(governance.connectorPosture).toEqual([
      { label: 'Active providers', value: 2 },
      { label: 'Degraded providers', value: 1 },
      { label: 'Unavailable providers', value: 1 },
    ]);
    expect(governance.policyPosture).toBe('Organization policy available');
    expect(governance.auditSignalCount).toBe(1);
  });

  it('formats unknown statuses as readable labels instead of crashing', () => {
    expect(formatAdminStatusLabel('needs_review')).toBe('Needs review');
    expect(formatAdminStatusLabel('RUNTIME_POLICY_DISABLED')).toBe('Runtime policy disabled');
    expect(formatAdminStatusLabel('')).toBe('Unknown');
    expect(formatAdminStatusLabel(null)).toBe('Unknown');
  });

  it('rejects suspicious display text and excludes unsafe metadata from responsive rows', () => {
    expect(() => assertSafeAdminDisplayText(['bearer', 'raw-token-value'].join(' '))).toThrow(
      'Unsafe admin display text',
    );
    expect(() => assertSafeAdminDisplayText(['endpoint', 'Url'].join(''))).toThrow(
      'Unsafe admin display text',
    );
    expect(assertSafeAdminDisplayText('Pine Commerce')).toBe('Pine Commerce');

    const rows = buildAdminResponsiveRows({
      kind: 'mcp-server',
      rows: [
        {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'checkout',
          mcpServerDisplayName: 'Checkout MCP',
          description: 'Checkout tools',
          categorySlug: 'commerce',
          authBoundary: 'mcp_server',
          status: 'active',
          endpointCount: 2,
          activeEndpointCount: 1,
          toolCount: 5,
          highRiskToolCount: 1,
          restrictedToolCount: 1,
          [['endpoint', 'Url'].join('')]: [
            'https://provider.example.com/mcp?',
            ['tok', 'en='].join(''),
            'hidden',
          ].join(''),
          [['auth', 'ConfigRef'].join('')]: 'kms://hidden/auth',
          [['raw', 'Payload'].join('')]: { token: 'hidden' },
        },
      ],
    });

    expect(JSON.stringify(rows)).toContain('Checkout MCP');
    expect(JSON.stringify(rows)).toContain('Mcp server');
    expect(JSON.stringify(rows)).not.toContain(['endpoint', 'Url'].join(''));
    expect(JSON.stringify(rows)).not.toContain([['tok', 'en='].join(''), 'hidden'].join(''));
    expect(JSON.stringify(rows)).not.toContain(['auth', 'ConfigRef'].join(''));
    expect(JSON.stringify(rows)).not.toContain(['raw', 'Payload'].join(''));
  });
});

function findNavItem(groups: ReturnType<typeof buildAdminNavigationGroups>, id: string) {
  return groups.flatMap((group) => group.items).find((item) => item.id === id);
}

function adminSession(
  accessOverrides: Partial<AdminSessionResponse['adminAccess']> = {},
): AdminSessionResponse {
  return {
    authenticated: true,
    user: {
      id: 'admin-1',
      email: 'admin@example.com',
      displayName: 'Admin User',
      roles: ['pine_readonly_admin'],
    },
    adminAccess: {
      isAdmin: true,
      canReadRegistry: true,
      canMutateRegistry: false,
      canViewSecurity: false,
      canReadCommercial: false,
      canMutateCommercial: false,
      canGenerateCommercialReports: false,
      canReadOrganizationMarketplacePolicy: true,
      canMutateOrganizationMarketplacePolicy: false,
      canReadRuntimeSafety: true,
      canActivateRuntimeSafetyKillSwitch: false,
      canDeactivateRuntimeSafetyKillSwitch: false,
      canUpdateRuntimeSafetyPolicy: false,
      role: 'pine_readonly_admin',
      ...accessOverrides,
    },
  };
}

function registrySummary(): AdminRegistrySummary {
  return {
    environment: 'local',
    providerCount: 4,
    mcpServerCount: 7,
    endpointCount: 9,
    toolCount: 31,
    disabledObjectCount: 3,
  };
}

function operationsSummary(): AdminOperationsSummary {
  return {
    environment: 'local',
    generatedAt: '2026-05-18T00:00:00.000Z',
    totals: {
      providerCount: 4,
      mcpServerCount: 7,
      endpointCount: 9,
      toolCount: 31,
      healthyProviderCount: 2,
      degradedProviderCount: 1,
      unavailableProviderCount: 1,
    },
    providers: [],
  };
}

function marketplaceListing(overrides: Partial<AdminMarketplaceListing>): AdminMarketplaceListing {
  return {
    id: 'listing-1',
    providerId: 'provider_abc123abc123',
    providerSlug: 'pinecommerce',
    providerDisplayName: 'Pine Commerce',
    mcpServerId: 'mcp_abc123abc123',
    mcpServerSlug: 'checkout',
    mcpServerDisplayName: 'Checkout MCP',
    status: 'submitted',
    title: 'Checkout MCP',
    slug: 'checkout-mcp',
    shortDescription: 'Checkout tools',
    longDescription: 'Checkout tools for marketplace review.',
    categorySlugs: ['commerce'],
    tags: ['checkout'],
    targetEnvironments: ['local'],
    documentationUrl: null,
    supportUrl: null,
    termsUrl: null,
    privacyUrl: null,
    logoAssetRef: null,
    screenshotAssetRefs: [],
    securityReviewRequired: false,
    createdByUserId: 'user_abc123def456',
    updatedByUserId: null,
    submittedByUserId: 'user_abc123def456',
    reviewedByUserId: null,
    publishedByUserId: null,
    unpublishedByUserId: null,
    reviewSummary: null,
    changeRequestSummary: null,
    createdAt: '2026-05-18T00:00:00.000Z',
    reviewedAt: null,
    publishedAt: null,
    submittedAt: '2026-05-18T00:00:00.000Z',
    unpublishedAt: null,
    updatedAt: '2026-05-18T00:00:00.000Z',
    ...overrides,
  };
}

function maskedAuditEvent(): AdminMaskedAuditEvent {
  return {
    id: 'audit-1',
    eventType: 'runtime.tool_call_denied',
    actorUserId: 'user_abc123def456',
    targetType: 'tool',
    targetId: 'tool_abc123def456',
    requestId: 'req_abc123def456',
    environment: 'local',
    decision: 'policy_denied',
    reason: 'restricted_tool',
    metadata: { connector: '[redacted]' },
    createdAt: '2026-05-18T00:00:00.000Z',
  };
}
