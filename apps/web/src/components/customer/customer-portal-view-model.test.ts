import { describe, expect, it } from 'vitest';
import type {
  ConnectorCatalogResponse,
  ConnectorConnectionStatusResponse,
  ConnectorPermissionTool,
} from '../../lib/connector-api-client.js';
import {
  buildCustomerPermissionOverviewSummaries,
  buildCustomerConnectionSummaries,
  buildCustomerConnectorSummaries,
  filterCustomerConnectorSummaries,
  formatToolCount,
  getCustomerPermissionPosture,
  getReadableCategoryLabel,
  summarizePermissionTools,
} from './customer-portal-view-model.js';

const catalog: ConnectorCatalogResponse = {
  categories: [
    {
      categorySlug: 'quick_commerce',
      providers: [
        {
          providerDisplayName: 'Swiggy',
          providerSlug: 'swiggy',
          connectors: [
            {
              authBoundary: 'provider_oauth',
              authType: 'oauth2',
              categorySlug: 'quick_commerce',
              description: 'Order groceries and restaurant food.',
              mcpServerDisplayName: 'Food MCP',
              mcpServerSlug: 'food',
              providerDisplayName: 'Swiggy',
              providerSlug: 'swiggy',
              toolCount: 34,
              transport: 'streamable_http',
            },
          ],
        },
      ],
    },
    {
      categorySlug: 'local_testing',
      providers: [
        {
          providerDisplayName: 'Local Test Provider',
          providerSlug: 'local_test',
          connectors: [
            {
              authBoundary: 'mcp_server',
              authType: 'none',
              categorySlug: 'local_testing',
              description: 'Local request routing validation.',
              mcpServerDisplayName: 'Local Echo MCP',
              mcpServerSlug: 'echo',
              providerDisplayName: 'Local Test Provider',
              providerSlug: 'local_test',
              toolCount: 1,
              transport: 'streamable_http',
            },
          ],
        },
      ],
    },
  ],
};

const activeStatus: ConnectorConnectionStatusResponse = {
  connected: true,
  status: 'active',
  connectedAt: '2026-05-07T12:00:00.000Z',
};

const needsActionStatus: ConnectorConnectionStatusResponse = {
  connected: true,
  status: 'revoked',
};

const permissionTools: readonly ConnectorPermissionTool[] = [
  {
    defaultPermission: 'allow',
    displayName: 'Search products',
    name: 'search_products',
    permission: 'allow',
    riskLevel: 'low',
    source: 'user',
    toolId: 'tool_1',
    wireName: 'swiggy__search_products',
  },
  {
    defaultPermission: 'deny',
    displayName: 'Place order',
    name: 'checkout',
    permission: 'deny',
    riskLevel: 'high',
    source: 'default_deny',
    toolId: 'tool_2',
    wireName: 'swiggy__checkout',
  },
  {
    defaultPermission: 'allow',
    displayName: 'Read cart',
    name: 'read_cart',
    permission: 'allow',
    riskLevel: 'low',
    source: 'default_allow_after_connection',
    toolId: 'tool_3',
    wireName: 'swiggy__read_cart',
  },
  {
    defaultPermission: 'deny',
    displayName: 'Cancel order',
    name: 'cancel_order',
    permission: 'deny',
    riskLevel: 'medium',
    source: 'default_ask_user',
    toolId: 'tool_4',
    wireName: 'swiggy__cancel_order',
  },
];

describe('customer portal view model', () => {
  it('creates compact connector summaries without raw auth boundary as primary copy', () => {
    const summaries = buildCustomerConnectorSummaries(catalog, new Map());

    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toMatchObject({
      categoryLabel: 'Quick commerce',
      displayName: 'Food MCP',
      href: '/connectors/swiggy/food',
      permissionHref: '/connectors/swiggy/food/permissions',
      primaryActionHref: '/connectors/swiggy/food/connect',
      primaryActionLabel: 'Connect Food MCP',
      providerDisplayName: 'Swiggy',
      statusLabel: 'Available',
      toolLabel: '34 tools',
    });
    expect(summaries[0]?.secondaryMetadata).toEqual([]);
    expect(summaries[0]?.secondaryMetadata).not.toContain('provider_oauth');
  });

  it('formats category slugs and tool counts for customer labels', () => {
    expect(getReadableCategoryLabel('local_testing')).toBe('Local testing');
    expect(getReadableCategoryLabel(null)).toBe('General');
    expect(formatToolCount(1)).toBe('1 tool');
    expect(formatToolCount(2)).toBe('2 tools');
  });

  it('omits tool labels when the catalog does not include a tool count', () => {
    const catalogWithoutToolCount: ConnectorCatalogResponse = {
      categories: [
        {
          categorySlug: 'finance',
          providers: [
            {
              providerDisplayName: 'Plaid',
              providerSlug: 'plaid',
              connectors: [
                {
                  authBoundary: 'provider_oauth',
                  authType: 'oauth2',
                  categorySlug: 'finance',
                  description: 'Connect account data.',
                  mcpServerDisplayName: 'Finance MCP',
                  mcpServerSlug: 'finance',
                  providerDisplayName: 'Plaid',
                  providerSlug: 'plaid',
                  transport: 'streamable_http',
                },
              ],
            },
          ],
        },
      ],
    };

    const summaries = buildCustomerConnectorSummaries(catalogWithoutToolCount, new Map());

    expect(summaries[0]?.toolLabel).toBeNull();
  });

  it('marks connected connectors with permission review as the primary action', () => {
    const summaries = buildCustomerConnectorSummaries(
      catalog,
      new Map([['swiggy/food', activeStatus]]),
    );

    expect(summaries[0]).toMatchObject({
      primaryActionHref: '/connectors/swiggy/food/permissions',
      primaryActionLabel: 'Review Food MCP permissions',
      status: 'connected',
      statusLabel: 'Connected',
    });
  });

  it('maps non-active catalog connection states to safe statuses and actions', () => {
    const summaries = buildCustomerConnectorSummaries(
      catalog,
      new Map([
        [
          'swiggy/food',
          {
            connected: false,
            status: 'reconnect_required',
          },
        ],
        [
          'local_test/echo',
          {
            connected: false,
            status: 'unavailable',
          },
        ],
      ]),
    );

    expect(summaries[0]).toMatchObject({
      primaryActionHref: '/connectors/swiggy/food/connect',
      primaryActionLabel: 'Reconnect Food MCP',
      status: 'needs_review',
      statusLabel: 'Reconnect required',
    });
    expect(summaries[1]).toMatchObject({
      primaryActionHref: '/connectors/local_test/echo',
      primaryActionLabel: 'View Local Echo MCP',
      status: 'unavailable',
      statusLabel: 'Unavailable',
    });
  });

  it('maps denied and policy-blocked catalog connection states to blocked actions', () => {
    const summaries = buildCustomerConnectorSummaries(
      catalog,
      new Map([
        [
          'swiggy/food',
          {
            connected: false,
            status: 'policy_blocked',
          },
        ],
      ]),
    );

    expect(summaries[0]).toMatchObject({
      primaryActionHref: '/connectors/swiggy/food',
      primaryActionLabel: 'View Food MCP',
      status: 'blocked',
      statusLabel: 'Blocked',
    });
  });

  it('filters connector summaries by query and category label', () => {
    const summaries = buildCustomerConnectorSummaries(catalog, new Map());

    expect(filterCustomerConnectorSummaries(summaries, 'groceries', 'All')).toHaveLength(1);
    expect(filterCustomerConnectorSummaries(summaries, '', 'Local testing')).toHaveLength(1);
    expect(filterCustomerConnectorSummaries(summaries, 'missing', 'All')).toHaveLength(0);
  });

  it('groups connection summaries into active and needs-action states', () => {
    const connector = catalog.categories[0]?.providers[0]?.connectors[0];
    const localConnector = catalog.categories[1]?.providers[0]?.connectors[0];

    expect(connector).toBeDefined();
    expect(localConnector).toBeDefined();

    const summaries = buildCustomerConnectionSummaries([
      { connector: connector!, status: activeStatus },
      { connector: localConnector!, status: needsActionStatus },
    ]);

    expect(summaries[0]).toMatchObject({
      group: 'active',
      statusLabel: 'Connected',
    });
    expect(summaries[1]).toMatchObject({
      group: 'needs_action',
      statusLabel: 'Reconnect required',
    });
  });

  it('derives readable connected page groups and labels from known lifecycle states', () => {
    const connector = catalog.categories[0]?.providers[0]?.connectors[0];

    expect(connector).toBeDefined();

    const summaries = buildCustomerConnectionSummaries([
      { connector: connector!, status: activeStatus },
      { connector: connector!, status: { connected: false, status: 'reconnect_required' } },
      { connector: connector!, status: { connected: false, status: 'revoked' } },
      { connector: connector!, status: { connected: false, status: 'denied' } },
      { connector: connector!, status: { connected: false, status: 'policy_blocked' } },
      { connector: connector!, status: { connected: false, status: 'unavailable' } },
      { connector: connector!, status: { connected: false } },
    ]);

    expect(summaries.map((summary) => summary.group)).toEqual([
      'active',
      'needs_action',
      'needs_action',
      'needs_action',
      'needs_action',
      'needs_action',
      'disconnected',
    ]);
    expect(summaries.map((summary) => summary.statusLabel)).toEqual([
      'Connected',
      'Reconnect required',
      'Reconnect required',
      'Access denied',
      'Blocked by policy',
      'Unavailable',
      'Not connected',
    ]);
    expect(summaries[0]).toMatchObject({
      connectedAtLabel: 'Connected May 7, 2026, 12:00 PM',
      canDisconnect: true,
      canReconnect: false,
      reconnectHref: '/connectors/swiggy/food/connect',
      toolLabel: '34 tools',
    });
    expect(summaries[1]).toMatchObject({
      canDisconnect: false,
      canReconnect: true,
      connectedAtLabel: null,
    });
    expect(summaries[2]).toMatchObject({
      canReconnect: true,
    });
    expect(summaries[3]).toMatchObject({
      canReconnect: false,
    });
    expect(summaries[4]).toMatchObject({
      canReconnect: false,
    });
    expect(summaries[5]).toMatchObject({
      canReconnect: false,
    });
  });

  it('summarizes permission tools without exposing tool identifiers as labels', () => {
    expect(summarizePermissionTools(permissionTools)).toEqual({
      allowed: 2,
      defaultsInEffect: 3,
      denied: 2,
      highRisk: 1,
      total: 4,
    });
  });

  it('labels permission posture from known permission counts in customer language', () => {
    expect(
      getCustomerPermissionPosture({
        allowed: 2,
        defaultsInEffect: 0,
        denied: 0,
        highRisk: 0,
        total: 2,
      }),
    ).toBe('No review needed');
    expect(
      getCustomerPermissionPosture({
        allowed: 1,
        defaultsInEffect: 1,
        denied: 0,
        highRisk: 0,
        total: 2,
      }),
    ).toBe('Review recommended');
    expect(
      getCustomerPermissionPosture({
        allowed: 1,
        defaultsInEffect: 0,
        denied: 1,
        highRisk: 0,
        total: 2,
      }),
    ).toBe('Denied tools present');
    expect(
      getCustomerPermissionPosture({
        allowed: 1,
        defaultsInEffect: 0,
        denied: 0,
        highRisk: 1,
        total: 2,
      }),
    ).toBe('High-risk tools present');
    expect(getCustomerPermissionPosture(null)).toBe('Review available tools');
  });

  it('builds permission overview summaries from catalog data without raw internal strings', () => {
    const summaries = buildCustomerPermissionOverviewSummaries(catalog);

    expect(summaries[0]).toMatchObject({
      displayName: 'Food MCP',
      permissionHref: '/connectors/swiggy/food/permissions',
      providerDisplayName: 'Swiggy',
      reviewActionLabel: 'Review Food MCP permissions',
      postureLabel: 'Review available tools',
      toolLabel: '34 tools',
    });
    expect(JSON.stringify(summaries)).not.toMatch(/provider_oauth|mcp_server|streamable_http/i);
  });
});
