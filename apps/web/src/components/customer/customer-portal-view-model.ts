import type {
  ConnectorCatalogItem,
  ConnectorCatalogResponse,
  ConnectorConnectionStatusResponse,
  ConnectorPermissionTool,
} from '../../lib/connector-api-client.js';

export type CustomerConnectorStatus =
  | 'available'
  | 'blocked'
  | 'connected'
  | 'needs_review'
  | 'unavailable';

export interface CustomerConnectorSummary {
  readonly categoryLabel: string;
  readonly description: string;
  readonly displayName: string;
  readonly href: string;
  readonly initials: string;
  readonly permissionHref: string;
  readonly primaryActionHref: string;
  readonly primaryActionLabel: string;
  readonly providerDisplayName: string;
  readonly secondaryMetadata: readonly string[];
  readonly status: CustomerConnectorStatus;
  readonly statusLabel: string;
  readonly toolLabel: string | null;
}

export type CustomerConnectionGroup = 'active' | 'needs_action' | 'disconnected';

export interface CustomerConnectionSummary {
  readonly canDisconnect: boolean;
  readonly canReconnect: boolean;
  readonly connectedAt: string | null;
  readonly connectedAtLabel: string | null;
  readonly displayName: string;
  readonly group: CustomerConnectionGroup;
  readonly href: string;
  readonly initials: string;
  readonly mcpServerSlug: string;
  readonly permissionHref: string;
  readonly providerDisplayName: string;
  readonly providerSlug: string;
  readonly reconnectHref: string;
  readonly statusLabel: string;
  readonly toolLabel: string | null;
}

export interface CustomerConnectionSummaryInput {
  readonly connector: ConnectorCatalogItem;
  readonly status: ConnectorConnectionStatusResponse;
}

export interface CustomerPermissionToolSummary {
  readonly allowed: number;
  readonly defaultsInEffect: number;
  readonly denied: number;
  readonly highRisk: number;
  readonly total: number;
}

export type CustomerPermissionPostureLabel =
  | 'Denied tools present'
  | 'High-risk tools present'
  | 'No review needed'
  | 'Review available tools'
  | 'Review recommended';

export interface CustomerPermissionOverviewSummary {
  readonly defaultsLabel: string;
  readonly deniedLabel: string;
  readonly displayName: string;
  readonly hasTools: boolean;
  readonly highRiskLabel: string;
  readonly initials: string;
  readonly permissionHref: string;
  readonly postureLabel: CustomerPermissionPostureLabel;
  readonly providerDisplayName: string;
  readonly reviewActionLabel: string;
  readonly toolLabel: string | null;
}

const DEFAULT_PERMISSION_SOURCES = new Set([
  'default_allow_after_connection',
  'default_ask_user',
  'default_deny',
]);

export function buildCustomerConnectorSummaries(
  catalog: ConnectorCatalogResponse,
  connectionStatuses: ReadonlyMap<string, ConnectorConnectionStatusResponse>,
): readonly CustomerConnectorSummary[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) =>
      provider.connectors.map((connector) => {
        const key = getConnectorKey(connector.providerSlug, connector.mcpServerSlug);
        const connectionStatus = connectionStatuses.get(key);
        const displayStatus = getCustomerConnectorStatus(connectionStatus);
        const href = getConnectorHref(connector);
        const permissionHref = `${href}/permissions`;
        const connectHref = `${href}/connect`;

        return {
          categoryLabel: getReadableCategoryLabel(connector.categorySlug ?? category.categorySlug),
          description: connector.description ?? 'No description available',
          displayName: connector.mcpServerDisplayName,
          href,
          initials: getConnectorInitials(connector.mcpServerDisplayName),
          permissionHref,
          primaryActionHref: getCustomerConnectorActionHref(
            displayStatus,
            href,
            permissionHref,
            connectHref,
          ),
          primaryActionLabel: getCustomerConnectorActionLabel(
            displayStatus,
            connector.mcpServerDisplayName,
          ),
          providerDisplayName: provider.providerDisplayName,
          secondaryMetadata: [],
          status: displayStatus,
          statusLabel: getCustomerConnectorStatusLabel(displayStatus),
          toolLabel:
            connector.toolCount === undefined ? null : formatToolCount(connector.toolCount),
        };
      }),
    ),
  );
}

export function buildCustomerConnectionSummaries(
  connections: readonly CustomerConnectionSummaryInput[],
): readonly CustomerConnectionSummary[] {
  return connections.map(({ connector, status }) => {
    const href = getConnectorHref(connector);
    const connectedAt = status.connectedAt ?? null;

    return {
      canDisconnect: status.connected === true,
      canReconnect: isReconnectRequiredConnectionStatus(status.status),
      connectedAt,
      connectedAtLabel: formatConnectedAtLabel(connectedAt),
      displayName: connector.mcpServerDisplayName,
      group: getCustomerConnectionGroup(status),
      href,
      initials: getConnectorInitials(connector.mcpServerDisplayName),
      mcpServerSlug: connector.mcpServerSlug,
      permissionHref: `${href}/permissions`,
      providerDisplayName: connector.providerDisplayName,
      providerSlug: connector.providerSlug,
      reconnectHref: `${href}/connect`,
      statusLabel: getCustomerConnectionStatusLabel(status),
      toolLabel: connector.toolCount === undefined ? null : formatToolCount(connector.toolCount),
    };
  });
}

export function groupCustomerConnectionSummaries(
  summaries: readonly CustomerConnectionSummary[],
): {
  readonly active: readonly CustomerConnectionSummary[];
  readonly needsAction: readonly CustomerConnectionSummary[];
  readonly disconnected: readonly CustomerConnectionSummary[];
} {
  return {
    active: summaries.filter((summary) => summary.group === 'active'),
    needsAction: summaries.filter((summary) => summary.group === 'needs_action'),
    disconnected: summaries.filter((summary) => summary.group === 'disconnected'),
  };
}

export function buildCustomerPermissionOverviewSummaries(
  catalog: ConnectorCatalogResponse,
  knownPermissionSummaries: ReadonlyMap<string, CustomerPermissionToolSummary> = new Map(),
): readonly CustomerPermissionOverviewSummary[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) =>
      provider.connectors.map((connector) => {
        const key = getConnectorKey(connector.providerSlug, connector.mcpServerSlug);
        const permissionSummary = knownPermissionSummaries.get(key) ?? null;

        return {
          defaultsLabel: getKnownCountLabel(permissionSummary?.defaultsInEffect, 'default'),
          deniedLabel: getKnownCountLabel(permissionSummary?.denied, 'denied tool'),
          displayName: connector.mcpServerDisplayName,
          hasTools: (connector.toolCount ?? 0) > 0,
          highRiskLabel: getKnownCountLabel(permissionSummary?.highRisk, 'high-risk tool'),
          initials: getConnectorInitials(connector.mcpServerDisplayName),
          permissionHref: `${getConnectorHref(connector)}/permissions`,
          postureLabel: getCustomerPermissionPosture(permissionSummary),
          providerDisplayName: provider.providerDisplayName,
          reviewActionLabel: `Review ${connector.mcpServerDisplayName} permissions`,
          toolLabel:
            connector.toolCount === undefined ? null : formatToolCount(connector.toolCount),
        };
      }),
    ),
  );
}

export function filterCustomerConnectorSummaries(
  summaries: readonly CustomerConnectorSummary[],
  query: string,
  categoryLabel: string,
): readonly CustomerConnectorSummary[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedCategory = categoryLabel.trim().toLowerCase();

  return summaries.filter((summary) => {
    const matchesCategory =
      normalizedCategory === '' ||
      normalizedCategory === 'all' ||
      summary.categoryLabel.toLowerCase() === normalizedCategory;
    const matchesQuery =
      normalizedQuery === '' ||
      [
        summary.categoryLabel,
        summary.description,
        summary.displayName,
        summary.providerDisplayName,
      ].some((value) => value.toLowerCase().includes(normalizedQuery));

    return matchesCategory && matchesQuery;
  });
}

export function getConnectorKey(providerSlug: string, mcpServerSlug: string): string {
  return `${providerSlug}/${mcpServerSlug}`;
}

export function getReadableCategoryLabel(categorySlug: string | null): string {
  const words = categorySlug?.trim().replace(/[_-]+/gu, ' ').replace(/\s+/gu, ' ');

  if (words === undefined || words === '') {
    return 'General';
  }

  return `${words[0]?.toUpperCase() ?? ''}${words.slice(1).toLowerCase()}`;
}

export function getConnectorInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatToolCount(toolCount: number): string {
  return toolCount === 1 ? '1 tool' : `${toolCount} tools`;
}

export function summarizePermissionTools(
  tools: readonly ConnectorPermissionTool[],
): CustomerPermissionToolSummary {
  return {
    allowed: tools.filter((tool) => tool.permission === 'allow').length,
    defaultsInEffect: tools.filter((tool) => DEFAULT_PERMISSION_SOURCES.has(tool.source)).length,
    denied: tools.filter((tool) => tool.permission === 'deny').length,
    highRisk: tools.filter((tool) => tool.riskLevel === 'high').length,
    total: tools.length,
  };
}

export function getCustomerPermissionPosture(
  summary: CustomerPermissionToolSummary | null,
): CustomerPermissionPostureLabel {
  if (summary === null) {
    return 'Review available tools';
  }

  if (summary.denied > 0) {
    return 'Denied tools present';
  }

  if (summary.highRisk > 0) {
    return 'High-risk tools present';
  }

  if (summary.defaultsInEffect > 0) {
    return 'Review recommended';
  }

  return 'No review needed';
}

function getConnectorHref(connector: ConnectorCatalogItem): string {
  return `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`;
}

function getKnownCountLabel(count: number | undefined, singularLabel: string): string {
  if (count === undefined) {
    return 'Known after review';
  }

  if (singularLabel === 'default') {
    return count === 1 ? '1 default' : `${count} defaults`;
  }

  return count === 1 ? `1 ${singularLabel}` : `${count} ${singularLabel}s`;
}

function getCustomerConnectorStatus(
  status: ConnectorConnectionStatusResponse | undefined,
): CustomerConnectorStatus {
  if (status === undefined) {
    return 'available';
  }

  if (status.status === 'policy_blocked' || status.status === 'denied') {
    return 'blocked';
  }

  if (isUnavailableConnectionStatus(status.status)) {
    return 'unavailable';
  }

  if (isReconnectRequiredConnectionStatus(status.status)) {
    return 'needs_review';
  }

  if (status.connected !== true) {
    return 'available';
  }

  return status.status === undefined || status.status === 'active' ? 'connected' : 'needs_review';
}

function getCustomerConnectorStatusLabel(status: CustomerConnectorStatus): string {
  if (status === 'connected') {
    return 'Connected';
  }

  if (status === 'needs_review') {
    return 'Reconnect required';
  }

  if (status === 'blocked') {
    return 'Blocked';
  }

  if (status === 'unavailable') {
    return 'Unavailable';
  }

  return 'Available';
}

function getCustomerConnectorActionHref(
  status: CustomerConnectorStatus,
  href: string,
  permissionHref: string,
  connectHref: string,
): string {
  if (status === 'connected') {
    return permissionHref;
  }

  if (status === 'available' || status === 'needs_review') {
    return connectHref;
  }

  return href;
}

function getCustomerConnectorActionLabel(
  status: CustomerConnectorStatus,
  displayName: string,
): string {
  if (status === 'connected') {
    return `Review ${displayName} permissions`;
  }

  if (status === 'needs_review') {
    return `Reconnect ${displayName}`;
  }

  if (status === 'blocked' || status === 'unavailable') {
    return `View ${displayName}`;
  }

  return `Connect ${displayName}`;
}

function isReconnectRequiredConnectionStatus(status: string | undefined): boolean {
  return (
    status === 'reconnect_required' ||
    status === 'revoked' ||
    status === 'revoked_by_user' ||
    status === 'revoked_by_provider'
  );
}

function isUnavailableConnectionStatus(status: string | undefined): boolean {
  return (
    status === 'disabled' ||
    status === 'disabled_by_admin' ||
    status === 'endpoint_unavailable' ||
    status === 'not_found_or_disabled' ||
    status === 'provider_unavailable' ||
    status === 'unavailable'
  );
}

function getCustomerConnectionGroup(
  status: ConnectorConnectionStatusResponse,
): CustomerConnectionGroup {
  if (isNeedsActionConnectionStatus(status.status)) {
    return 'needs_action';
  }

  if (status.connected === true) {
    return status.status === undefined || status.status === 'active' ? 'active' : 'needs_action';
  }

  return 'disconnected';
}

function getCustomerConnectionStatusLabel(status: ConnectorConnectionStatusResponse): string {
  if (status.status === undefined || status.status === 'active') {
    return status.connected === true ? 'Connected' : 'Not connected';
  }

  if (isReconnectRequiredConnectionStatus(status.status)) {
    return 'Reconnect required';
  }

  if (status.status === 'denied') {
    return 'Access denied';
  }

  if (status.status === 'policy_blocked') {
    return 'Blocked by policy';
  }

  if (isUnavailableConnectionStatus(status.status)) {
    return 'Unavailable';
  }

  return 'Needs review';
}

function isNeedsActionConnectionStatus(status: string | undefined): boolean {
  return (
    isReconnectRequiredConnectionStatus(status) ||
    status === 'denied' ||
    status === 'policy_blocked' ||
    isUnavailableConnectionStatus(status)
  );
}

function formatConnectedAtLabel(connectedAt: string | null): string | null {
  if (connectedAt === null) {
    return null;
  }

  const timestamp = new Date(connectedAt);

  if (Number.isNaN(timestamp.getTime())) {
    return null;
  }

  return `Connected ${new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp)}`;
}
