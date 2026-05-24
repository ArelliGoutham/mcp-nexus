export type DocsNavItem = {
  label: string;
  href: string;
};

export type DocsNavGroup = {
  label: string;
  items: readonly DocsNavItem[];
};

export const topNavigationItems: readonly DocsNavItem[] = [
  { label: 'Docs', href: '/docs' },
  { label: 'API Reference', href: '/api-reference' },
  { label: 'SDKs', href: '/sdks' },
  { label: 'Changelog', href: '/changelog' },
];

export const docsNavigation: readonly DocsNavGroup[] = [
  {
    label: 'Start',
    items: [
      { label: 'Overview', href: '/docs' },
      { label: 'Local setup', href: '/docs/start/local-setup' },
      { label: 'Architecture', href: '/docs/architecture' },
    ],
  },
  {
    label: 'Connectors',
    items: [
      { label: 'Provider onboarding', href: '/docs/connectors/provider-onboarding' },
      { label: 'Provider developer membership', href: '/docs/connectors/provider-developer-membership' },
      { label: 'Submission lifecycle', href: '/docs/connectors/submission-lifecycle' },
      { label: 'Marketplace workflow', href: '/docs/connectors/marketplace-listing-workflow' },
      { label: 'MCP endpoint requirements', href: '/docs/connectors/mcp-endpoint-requirements' },
      { label: 'Tool metadata risk', href: '/docs/connectors/tool-metadata-risk' },
      { label: 'Sandbox validation', href: '/docs/connectors/sandbox-validation' },
      { label: 'Provider analytics', href: '/docs/connectors/provider-analytics' },
      { label: 'Verification badges', href: '/docs/connectors/verification-badges' },
      { label: 'Submission checklist', href: '/docs/connectors/submission-checklist' },
      { label: 'Marketplace', href: '/docs/connectors/marketplace' },
    ],
  },
  {
    label: 'Auth',
    items: [
      { label: 'OAuth requirements', href: '/docs/auth/oauth-requirements' },
      { label: 'Private remote MCP setup', href: '/docs/auth/private-remote-mcp-client-setup' },
      { label: 'ChatGPT Apps readiness', href: '/docs/auth/chatgpt-apps-readiness' },
      { label: 'ChatGPT connector readiness', href: '/docs/ai-client-distribution/chatgpt-connector-readiness' },
      { label: 'ChatGPT public-review handoff', href: '/docs/ai-client-distribution/chatgpt-public-review-handoff' },
      { label: 'Claude remote MCP readiness', href: '/docs/ai-client-distribution/claude-remote-mcp-readiness' },
      { label: 'Claude Desktop mcp-remote readiness', href: '/docs/ai-client-distribution/claude-desktop-mcp-remote-readiness' },
      { label: 'Remote MCP conformance', href: '/docs/ai-client-distribution/remote-mcp-conformance' },
      { label: 'MCP Apps compatibility', href: '/docs/auth/mcp-apps-compatibility' },
    ],
  },
  {
    label: 'SDKs',
    items: [
      { label: 'SDK overview', href: '/sdks' },
      { label: 'Installation handoff', href: '/sdks/installation' },
      { label: 'Consumer TypeScript SDK', href: '/sdks/consumer-typescript-sdk' },
      { label: 'Provider TypeScript SDK', href: '/sdks/provider-typescript-sdk' },
      { label: 'SDK safety helpers', href: '/sdks/sdk-safety' },
      { label: 'Auth and tokens', href: '/sdks/auth' },
      { label: 'Connectors', href: '/sdks/connectors' },
      { label: 'Permissions', href: '/sdks/permissions' },
      { label: 'Tool calls', href: '/sdks/tool-calls' },
      { label: 'Reconnect and errors', href: '/sdks/reconnect-and-errors' },
      { label: 'Security and observability', href: '/sdks/security' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { label: 'Operations', href: '/docs/admin/operations' },
      { label: 'Deployment readiness', href: '/docs/admin/deployment-readiness' },
      { label: 'Observability and incidents', href: '/docs/admin/observability-and-incidents' },
      { label: 'Release promotion', href: '/docs/admin/release-promotion' },
      { label: 'Dashboard', href: '/docs/admin/dashboard' },
      { label: 'Marketplace review', href: '/docs/admin/marketplace-review' },
      { label: 'Organization policy', href: '/docs/admin/organization-policy' },
      { label: 'Commercial readiness', href: '/docs/admin/commercial-readiness' },
    ],
  },
];
