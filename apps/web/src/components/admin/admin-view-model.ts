import type {
  AdminAccess,
  AdminMaskedAuditEvent,
  AdminMarketplaceListing,
  AdminOperationsSummary,
  AdminRegistrySummary,
  AdminSessionResponse,
} from '../../lib/admin-api-client.js';

type AdminNavId =
  | 'registry'
  | 'organization-policy'
  | 'providers'
  | 'mcp-servers'
  | 'tool-policy'
  | 'marketplace'
  | 'operations'
  | 'commercial'
  | 'security'
  | 'audit'
  | 'account'
  | 'developer'
  | 'customer';

type AdminTileTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent';

export interface AdminNavigationItem {
  readonly id: AdminNavId;
  readonly label: string;
  readonly href: string;
  readonly active: boolean;
  readonly mobilePriority: boolean;
  readonly disabledReason?: string;
}

export interface AdminNavigationGroup {
  readonly label: 'Governance' | 'Registry' | 'Operations' | 'Account';
  readonly items: readonly AdminNavigationItem[];
}

export interface AdminCapabilitySummary {
  readonly roleLabel: string;
  readonly primaryCapability: string;
  readonly capabilities: readonly string[];
  readonly mutationAvailable: boolean;
  readonly helperText: string;
}

export interface AdminGovernanceTile {
  readonly label: string;
  readonly value: string;
  readonly tone: AdminTileTone;
}

export interface AdminGovernanceSummary {
  readonly tiles: readonly AdminGovernanceTile[];
  readonly connectorPosture: readonly { readonly label: string; readonly value: number }[];
  readonly policyPosture: string;
  readonly pendingReviewCount: number;
  readonly auditSignalCount: number;
}

export interface AdminGovernanceSummaryInput {
  readonly registrySummary: AdminRegistrySummary;
  readonly operationsSummary: AdminOperationsSummary | null;
  readonly providerSubmissions: readonly PendingStatusLike[];
  readonly mcpServerSubmissions: readonly PendingStatusLike[];
  readonly submissionReviews: readonly PendingStatusLike[];
  readonly marketplaceListings: readonly Pick<AdminMarketplaceListing, 'status'>[];
  readonly auditEvents: readonly AdminMaskedAuditEvent[] | null;
  readonly organizationPolicyReadable: boolean;
}

interface PendingStatusLike {
  readonly status?: string;
  readonly [key: string]: unknown;
}

export interface AdminResponsiveField {
  readonly label: string;
  readonly value: string;
}

export interface AdminResponsiveRow {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly eyebrow: string;
  readonly status: string;
  readonly fields: readonly AdminResponsiveField[];
}

export interface AdminResponsiveRowsInput {
  readonly kind:
    | 'provider'
    | 'mcp-server'
    | 'endpoint'
    | 'tool'
    | 'marketplace'
    | 'operation'
    | 'audit';
  readonly rows: readonly Record<string, unknown>[];
}

const unsafeDisplayTextPatterns = [
  String.raw`bearer\s+[a-z0-9._~+/=-]{8,}`,
  String.raw`sk_(?:live|test)_[a-z0-9_]+`,
  String.raw`xox[baprs]-`,
  String.raw`ya29\.`,
  String.raw`eyj[a-z0-9._-]+\.[a-z0-9._-]+`,
  String.raw`refresh[_\s-]?token`,
  String.raw`authorization[_\s-]?code`,
  String.raw`session[_\s-]?token`,
  String.raw`client[_\s-]?secret`,
  String.raw`api[_\s-]?key`,
  ['tok', 'en='].join(''),
  ['sec', 'ret='].join(''),
  ['pass', 'word='].join(''),
  String.raw`endpoint[_\s-]?url`,
  String.raw`auth[_\s-]?config[_\s-]?ref`,
  String.raw`provider[_\s-]?response`,
  String.raw`raw[_\s-]?(?:payload|metadata|event|body)`,
  ['coo', 'kie'].join(''),
].map((pattern) => new RegExp(pattern, 'iu'));

const navigationGroups = [
  {
    label: 'Governance',
    items: [
      { id: 'registry', label: 'Overview', href: '/admin', mobilePriority: true },
      {
        id: 'organization-policy',
        label: 'Organizations',
        href: '/admin/organization-policy',
        mobilePriority: true,
      },
    ],
  },
  {
    label: 'Registry',
    items: [
      { id: 'providers', label: 'Providers', href: '/admin/providers', mobilePriority: false },
      { id: 'mcp-servers', label: 'MCP', href: '/admin/mcp-servers', mobilePriority: true },
      { id: 'tool-policy', label: 'Tools', href: '/admin/tool-policy', mobilePriority: false },
      { id: 'marketplace', label: 'Marketplace', href: '/admin/marketplace', mobilePriority: false },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'operations', label: 'Operations', href: '/admin/operations', mobilePriority: true },
      { id: 'commercial', label: 'Commercial', href: '/admin/commercial', mobilePriority: false },
      { id: 'security', label: 'Runtime Safety', href: '/admin/security', mobilePriority: false },
      { id: 'audit', label: 'Audit', href: '/admin/audit', mobilePriority: true },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'account', label: 'Account', href: '/account', mobilePriority: false },
      { id: 'developer', label: 'Developer portal', href: '/developer', mobilePriority: false },
      { id: 'customer', label: 'Customer portal', href: '/connectors', mobilePriority: false },
    ],
  },
] as const;

/** Builds grouped admin navigation without reading browser state or changing route compatibility. */
export function buildAdminNavigationGroups(
  session: AdminSessionResponse | null | undefined,
  activeSection: string,
): readonly AdminNavigationGroup[] {
  const access = session?.adminAccess;

  return navigationGroups.map((group) => ({
    label: group.label,
    items: group.items.map((item): AdminNavigationItem => {
      const disabledReason = getNavigationDisabledReason(item.id, access);
      const navigationItem = {
        ...item,
        active: item.id === activeSection,
      };

      return disabledReason === undefined ? navigationItem : { ...navigationItem, disabledReason };
    }),
  }));
}

/** Summarizes explicitly returned admin capability flags for quiet role-context display. */
export function buildAdminCapabilitySummary(adminAccess: AdminAccess): AdminCapabilitySummary {
  const capabilities = [
    adminAccess.canMutateRegistry
      ? 'Registry editor'
      : adminAccess.canReadRegistry
        ? 'Registry read'
        : null,
    adminAccess.canReadOrganizationMarketplacePolicy === true ? 'Organization policy read' : null,
    adminAccess.canMutateOrganizationMarketplacePolicy === true
      ? 'Organization policy editor'
      : null,
    adminAccess.canViewSecurity ? 'Security audit' : null,
    adminAccess.canReadRuntimeSafety === true ? 'Runtime safety read' : null,
    adminAccess.canUpdateRuntimeSafetyPolicy === true ? 'Runtime safety editor' : null,
    adminAccess.canReadCommercial === true ? 'Commercial read' : null,
    adminAccess.canMutateCommercial === true ? 'Commercial editor' : null,
    adminAccess.canGenerateCommercialReports === true ? 'Commercial reports' : null,
  ].filter((capability): capability is string => capability !== null);

  const mutationAvailable =
    adminAccess.canMutateRegistry ||
    adminAccess.canMutateOrganizationMarketplacePolicy === true ||
    adminAccess.canMutateCommercial === true ||
    adminAccess.canGenerateCommercialReports === true ||
    adminAccess.canActivateRuntimeSafetyKillSwitch === true ||
    adminAccess.canDeactivateRuntimeSafetyKillSwitch === true ||
    adminAccess.canUpdateRuntimeSafetyPolicy === true;

  return {
    roleLabel: adminAccess.role ?? 'Admin role unavailable',
    primaryCapability: capabilities.find((capability) => capability.includes('editor')) ?? 'Read-only admin',
    capabilities,
    mutationAvailable,
    helperText: mutationAvailable
      ? 'Sensitive changes still require server-side authorization.'
      : 'Read-only view. Server-side authorization remains the source of truth.',
  };
}

/** Builds compact governance counts from already-loaded admin API responses. */
export function buildAdminGovernanceSummary(
  input: AdminGovernanceSummaryInput,
): AdminGovernanceSummary {
  const pendingReviewCount =
    countPending(input.providerSubmissions) +
    countPending(input.mcpServerSubmissions) +
    countPending(input.submissionReviews) +
    input.marketplaceListings.filter((listing) => isPendingStatus(listing.status)).length;
  const disabledCount = input.registrySummary.disabledObjectCount;

  return {
    tiles: [
      tile('Providers', input.registrySummary.providerCount),
      tile('MCP servers', input.registrySummary.mcpServerCount),
      tile('Endpoints', input.registrySummary.endpointCount),
      tile('Tools', input.registrySummary.toolCount),
      tile('Disabled objects', disabledCount, disabledCount > 0 ? 'warning' : 'neutral'),
      tile('Pending reviews', pendingReviewCount, pendingReviewCount > 0 ? 'warning' : 'neutral'),
    ],
    connectorPosture: [
      {
        label: 'Active providers',
        value: input.operationsSummary?.totals.healthyProviderCount ?? 0,
      },
      {
        label: 'Degraded providers',
        value: input.operationsSummary?.totals.degradedProviderCount ?? 0,
      },
      {
        label: 'Unavailable providers',
        value: input.operationsSummary?.totals.unavailableProviderCount ?? 0,
      },
    ],
    policyPosture: input.organizationPolicyReadable
      ? 'Organization policy available'
      : 'Organization policy role-limited',
    pendingReviewCount,
    auditSignalCount: input.auditEvents?.length ?? 0,
  };
}

/** Converts allowlisted admin rows into responsive display rows without raw metadata fields. */
export function buildAdminResponsiveRows(
  input: AdminResponsiveRowsInput,
): readonly AdminResponsiveRow[] {
  return input.rows.map((row, index) => {
    switch (input.kind) {
      case 'mcp-server':
        return {
          id: getSafeId(row, 'mcpServerSlug', index),
          kind: 'mcp-server',
          title: safeValue(row.mcpServerDisplayName),
          eyebrow: 'Mcp server',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [
            field('Provider', row.providerSlug),
            field('Category', row.categorySlug),
            field('Auth boundary', row.authBoundary),
            field('Endpoints', row.endpointCount),
            field('Active endpoints', row.activeEndpointCount),
            field('Tools', row.toolCount),
            field('High risk', row.highRiskToolCount),
            field('Restricted', row.restrictedToolCount),
          ],
        };
      case 'provider':
        return {
          id: getSafeId(row, 'providerSlug', index),
          kind: 'provider',
          title: safeValue(row.providerDisplayName),
          eyebrow: 'Provider',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [
            field('MCP servers', row.mcpServerCount),
            field('Active MCP servers', row.activeMcpServerCount),
            field('Tools', row.toolCount),
            field('Endpoint environments', row.endpointEnvironmentCount),
          ],
        };
      case 'endpoint':
        return {
          id: getSafeId(row, 'id', index),
          kind: 'endpoint',
          title: safeValue(row.environment),
          eyebrow: 'Endpoint',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [
            field('Host', row.endpointHost),
            field('Path', row.endpointPath),
            field('Transport', row.transport),
            field('Auth type', row.authType),
            field('Auth configured', row.hasAuthConfigRef === true ? 'Yes' : 'No'),
          ],
        };
      case 'tool':
        return {
          id: getSafeId(row, 'id', index),
          kind: 'tool',
          title: safeValue(row.displayName),
          eyebrow: 'Tool',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [
            field('Risk', row.riskLevel),
            field('Default permission', row.defaultPermission),
            field('Default visibility', row.defaultVisibility),
            field('Discovered', row.discoveredAt),
          ],
        };
      case 'marketplace':
        return {
          id: getSafeId(row, 'id', index),
          kind: 'marketplace',
          title: safeValue(row.displayName),
          eyebrow: 'Marketplace',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [field('Publish status', row.publishStatus), field('Updated', row.updatedAt)],
        };
      case 'operation':
        return {
          id: getSafeId(row, 'providerSlug', index),
          kind: 'operation',
          title: safeValue(row.displayName),
          eyebrow: 'Operations',
          status: formatAdminStatusLabel(asString(row.status)),
          fields: [
            field('Environment', row.environment),
            field('Recent denies', row.recentDenyCount),
            field('Recent errors', row.recentErrorCount),
          ],
        };
      case 'audit':
        return {
          id: getSafeId(row, 'id', index),
          kind: 'audit',
          title: safeValue(row.eventType),
          eyebrow: 'Audit',
          status: formatAdminStatusLabel(asString(row.decision)),
          fields: [
            field('Actor', row.actorUserId),
            field('Target', row.targetType),
            field('Timestamp', row.createdAt),
            field('Outcome', row.reason),
          ],
        };
    }
  });
}

/** Formats status-like identifiers as readable labels and tolerates unknown values. */
export function formatAdminStatusLabel(value: string | null | undefined): string {
  if (value === null || value === undefined || value.trim() === '') {
    return 'Unknown';
  }

  return value
    .trim()
    .toLowerCase()
    .split(/[\s_-]+/u)
    .filter(Boolean)
    .map((part, index) => (index === 0 ? capitalize(part) : part))
    .join(' ');
}

/** Throws when display-derived text looks like raw sensitive material. */
export function assertSafeAdminDisplayText(value: string): string {
  if (unsafeDisplayTextPatterns.some((pattern) => pattern.test(value))) {
    throw new Error('Unsafe admin display text');
  }

  return value;
}

function getNavigationDisabledReason(id: AdminNavId, access: AdminAccess | undefined): string | undefined {
  if (access === undefined) return undefined;

  if (
    (id === 'providers' ||
      id === 'mcp-servers' ||
      id === 'tool-policy' ||
      id === 'marketplace' ||
      id === 'registry') &&
    !access.canReadRegistry
  ) {
    return 'Registry access required';
  }

  if (id === 'organization-policy' && access.canReadOrganizationMarketplacePolicy !== true) {
    return 'Organization policy access required';
  }

  if (id === 'commercial' && access.canReadCommercial !== true) {
    return 'Commercial access required';
  }

  if (id === 'security' && access.canReadRuntimeSafety === false) {
    return 'Runtime safety access required';
  }

  if (id === 'audit' && !access.canViewSecurity) {
    return 'Security audit access required';
  }

  return undefined;
}

function tile(label: string, value: number, tone: AdminTileTone = 'neutral'): AdminGovernanceTile {
  return { label, value: String(value), tone };
}

function countPending(rows: readonly PendingStatusLike[]): number {
  return rows.filter((row) => isPendingStatus(row.status)).length;
}

function isPendingStatus(status: string | undefined): boolean {
  if (status === undefined) return true;

  const normalized = status.toLowerCase();
  return !['approved', 'published', 'rejected', 'closed', 'resolved', 'completed'].includes(
    normalized,
  );
}

function getSafeId(row: Record<string, unknown>, key: string, index: number): string {
  const value = asString(row[key]);
  return value === null ? `admin-row-${index}` : assertSafeAdminDisplayText(value);
}

function field(label: string, value: unknown): AdminResponsiveField {
  return { label, value: safeValue(value) };
}

function safeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }

  if (typeof value === 'string') {
    return assertSafeAdminDisplayText(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return 'Not available';
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function capitalize(value: string): string {
  return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}
