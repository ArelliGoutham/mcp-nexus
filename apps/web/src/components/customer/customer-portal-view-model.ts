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
  readonly connectedAt: string | null;
  readonly displayName: string;
  readonly group: CustomerConnectionGroup;
  readonly href: string;
  readonly initials: string;
  readonly permissionHref: string;
  readonly providerDisplayName: string;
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

    return {
      connectedAt: status.connectedAt ?? null,
      displayName: connector.mcpServerDisplayName,
      group: getCustomerConnectionGroup(status),
      href,
      initials: getConnectorInitials(connector.mcpServerDisplayName),
      permissionHref: `${href}/permissions`,
      providerDisplayName: connector.providerDisplayName,
      reconnectHref: `${href}/connect`,
      statusLabel: getCustomerConnectionStatusLabel(status),
      toolLabel: connector.toolCount === undefined ? null : formatToolCount(connector.toolCount),
    };
  });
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

function getConnectorHref(connector: ConnectorCatalogItem): string {
  return `/connectors/${connector.providerSlug}/${connector.mcpServerSlug}`;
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
  if (status.connected !== true) {
    return 'disconnected';
  }

  return status.status === undefined || status.status === 'active' ? 'active' : 'needs_action';
}

function getCustomerConnectionStatusLabel(status: ConnectorConnectionStatusResponse): string {
  if (status.connected !== true) {
    return 'Disconnected';
  }

  if (status.status === undefined || status.status === 'active') {
    return 'Connected';
  }

  if (status.status === 'revoked') {
    return 'Reconnect required';
  }

  if (status.status === 'denied') {
    return 'Access denied';
  }

  if (status.status === 'policy_blocked') {
    return 'Blocked by policy';
  }

  return 'Needs review';
}
