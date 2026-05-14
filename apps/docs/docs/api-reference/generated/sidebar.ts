import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

const sidebar: SidebarsConfig = {
  apisidebar: [
    {
      type: "doc",
      id: "api-reference/generated/pine-connect-api",
    },
    {
      type: "category",
      label: "Health",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/read-api-health",
          label: "Read API health",
          className: "api-method get",
        },
      ],
    },
    {
      type: "category",
      label: "Auth",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/start-pine-connect-browser-authorization",
          label: "Start Pine Connect browser authorization",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/continue-as-local-development-user",
          label: "Continue as local development user",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/start-keycloak-sign-in-or-registration",
          label: "Start Keycloak sign-in or registration",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/complete-keycloak-callback",
          label: "Complete Keycloak callback",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-pine-connect-browser-session",
          label: "Read Pine Connect browser session",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/logout-pine-connect-browser-session",
          label: "Logout Pine Connect browser session",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/logout-pine-connect-and-keycloak-browser-sessions",
          label: "Logout Pine Connect and Keycloak browser sessions",
          className: "api-method post",
        },
      ],
    },
    {
      type: "category",
      label: "OAuth",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/read-mcp-o-auth-protected-resource-metadata",
          label: "Read MCP OAuth protected resource metadata",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-mcp-o-auth-authorization-server-metadata",
          label: "Read MCP OAuth authorization server metadata",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-pine-connect-o-auth-jwks",
          label: "Read Pine Connect OAuth JWKS",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/register-a-public-mcp-o-auth-client",
          label: "Register a public MCP OAuth client",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/authorize-mcp-client-access-to-pine-connect",
          label: "Authorize MCP client access to Pine Connect",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/exchange-mcp-o-auth-authorization-code-for-access-token",
          label: "Exchange MCP OAuth authorization code for access token",
          className: "api-method post",
        },
      ],
    },
    {
      type: "category",
      label: "Connectors",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/list-connector-catalog-for-the-authenticated-end-user",
          label: "List connector catalog for the authenticated end user",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-connector-details-and-tools",
          label: "Read connector details and tools",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/consume-a-connector-management-deep-link",
          label: "Consume a connector management deep link",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-connector-connection-status",
          label: "Read connector connection status",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/complete-a-local-development-connector-connection",
          label: "Complete a local development connector connection",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/disconnect-a-connector",
          label: "Disconnect a connector",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/start-external-provider-o-auth-for-a-connector",
          label: "Start external provider OAuth for a connector",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-connector-tool-permissions",
          label: "List connector tool permissions",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/set-a-connector-tool-permission",
          label: "Set a connector tool permission",
          className: "api-method put",
        },
        {
          type: "doc",
          id: "api-reference/generated/revoke-an-explicit-connector-tool-permission",
          label: "Revoke an explicit connector tool permission",
          className: "api-method delete",
        },
      ],
    },
    {
      type: "category",
      label: "MCP",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/handle-mcp-json-rpc-over-http",
          label: "Handle MCP JSON-RPC over HTTP",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/reject-mcp-get-requests",
          label: "Reject MCP GET requests",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/reject-mcp-delete-requests",
          label: "Reject MCP DELETE requests",
          className: "api-method delete",
        },
      ],
    },
    {
      type: "category",
      label: "Admin",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/read-current-admin-session-and-capabilities",
          label: "Read current admin session and capabilities",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-admin-registry-aggregate-counts",
          label: "Read admin registry aggregate counts",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-provider-developer-memberships-for-admin-management",
          label: "List provider developer memberships for admin management",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/create-a-provider-developer-membership",
          label: "Create a provider developer membership",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-provider-submissions-for-admin-review",
          label: "List provider submissions for admin review",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/review-a-submitted-provider-profile-draft",
          label: "Review a submitted provider profile draft",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-a-provider-developer-membership",
          label: "Update a provider developer membership",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-masked-audit-events-for-admin-security-views",
          label: "List masked audit events for admin security views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-safe-operations-health-summary-for-admin-views",
          label: "Read safe operations health summary for admin views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-safe-runtime-safety-controls-for-admin-views",
          label: "Read safe runtime safety controls for admin views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/activate-an-emergency-runtime-kill-switch",
          label: "Activate an emergency runtime kill switch",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/deactivate-an-emergency-runtime-kill-switch",
          label: "Deactivate an emergency runtime kill switch",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/upsert-a-runtime-rate-limit-policy",
          label: "Upsert a runtime rate-limit policy",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-provider-companies-for-admin-registry-views",
          label: "List provider companies for admin registry views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/create-a-provider-company-in-the-admin-registry",
          label: "Create a provider company in the admin registry",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/read-one-provider-company-for-admin-registry-views",
          label: "Read one provider company for admin registry views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-a-provider-company-in-the-admin-registry",
          label: "Update a provider company in the admin registry",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-provider-company-status",
          label: "Update provider company status",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-mcp-servers-under-one-provider-for-admin-registry-views",
          label: "List MCP servers under one provider for admin registry views",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/create-an-mcp-server-under-a-provider-in-the-admin-registry",
          label: "Create an MCP server under a provider in the admin registry",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-an-mcp-server-in-the-admin-registry",
          label: "Update an MCP server in the admin registry",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-mcp-server-status",
          label: "Update MCP server status",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-safe-mcp-endpoint-summaries-for-one-provider-mcp-server",
          label: "List safe MCP endpoint summaries for one provider MCP server",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/create-an-mcp-endpoint-under-a-provider-mcp-server",
          label: "Create an MCP endpoint under a provider MCP server",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-an-mcp-endpoint-under-a-provider-mcp-server",
          label: "Update an MCP endpoint under a provider MCP server",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-mcp-endpoint-status",
          label: "Update MCP endpoint status",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-safe-mcp-tool-summaries-for-one-provider-mcp-server",
          label: "List safe MCP tool summaries for one provider MCP server",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/discover-mcp-tools-from-one-configured-endpoint",
          label: "Discover MCP tools from one configured endpoint",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-reviewed-mcp-tool-metadata",
          label: "Update reviewed MCP tool metadata",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-mcp-tool-status",
          label: "Update MCP tool status",
          className: "api-method patch",
        },
      ],
    },
    {
      type: "category",
      label: "Developer",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/read-current-developer-session-and-provider-memberships",
          label: "Read current developer session and provider memberships",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/list-developer-owned-provider-submissions",
          label: "List developer-owned provider submissions",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/create-a-provider-submission-draft",
          label: "Create a provider submission draft",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/update-a-developer-owned-provider-submission-draft",
          label: "Update a developer-owned provider submission draft",
          className: "api-method patch",
        },
        {
          type: "doc",
          id: "api-reference/generated/submit-a-developer-owned-provider-submission-for-pine-review",
          label: "Submit a developer-owned provider submission for Pine review",
          className: "api-method post",
        },
      ],
    },
    {
      type: "category",
      label: "Provider OAuth",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/handle-external-provider-o-auth-callback",
          label: "Handle external provider OAuth callback",
          className: "api-method get",
        },
      ],
    },
    {
      type: "category",
      label: "Confirmations",
      items: [
        {
          type: "doc",
          id: "api-reference/generated/read-a-high-risk-confirmation-session",
          label: "Read a high-risk confirmation session",
          className: "api-method get",
        },
        {
          type: "doc",
          id: "api-reference/generated/approve-a-high-risk-confirmation-session",
          label: "Approve a high-risk confirmation session",
          className: "api-method post",
        },
        {
          type: "doc",
          id: "api-reference/generated/deny-a-high-risk-confirmation-session",
          label: "Deny a high-risk confirmation session",
          className: "api-method post",
        },
      ],
    },
  ],
};

export default sidebar.apisidebar;
