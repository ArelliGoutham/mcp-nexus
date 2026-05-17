'use client';

import { useEffect, useState } from 'react';
import {
  completeLocalConnection,
  consumeDeepLink,
  getConnectorApiErrorMessage,
  getConnectorDetails,
  getConnectorPermissions,
  getSession,
  revokeConnectorToolPermission,
  setConnectorToolPermission,
  startConnectorOAuth,
  type ConnectorConnectionStatusResponse,
  type ConnectorDetailResponse,
  type ConnectorPermissionTool,
  type ConnectorPermissionsResponse,
  type ConnectorTool,
  type ConnectorToolPermission,
  type ConsumeDeepLinkResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

const missingLinkMessage =
  'Start the connector action again from your AI client or Pine Connect dashboard.';

export function ConnectorActionView(props: {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly sessionToken?: string | undefined;
}) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [result, setResult] = useState<ConsumeDeepLinkResponse | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectorConnectionStatusResponse | null>(null);
  const [permissionDetails, setPermissionDetails] = useState<ConnectorDetailResponse | null>(null);
  const [permissions, setPermissions] = useState<ConnectorPermissionsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (!nextSession.authenticated) {
          return;
        }

        if (!props.sessionToken) {
          if (props.action === 'connect_connector') {
            void completeConnectorConnection(props.providerSlug, props.mcpServerSlug)
              .then((nextConnectionStatus) => {
                if (!cancelled && nextConnectionStatus !== null) {
                  setConnectionStatus(nextConnectionStatus);
                }
              })
              .catch((error: unknown) => {
                if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
              });
          }

          if (props.action === 'manage_permissions') {
            void loadPermissionReview(props.providerSlug, props.mcpServerSlug)
              .then(({ details, permissions: nextPermissions }) => {
                if (cancelled) return;
                setPermissionDetails(details);
                setPermissions(nextPermissions);
              })
              .catch((error: unknown) => {
                if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
              });
          }

          return;
        }

        if (props.sessionToken) {
          void consumeDeepLink({
            action: props.action,
            mcpServerSlug: props.mcpServerSlug,
            providerSlug: props.providerSlug,
            session: props.sessionToken,
          })
            .then((nextResult) => {
              if (cancelled) return;
              setResult(nextResult);
              if (props.action === 'connect_connector' && nextResult.valid) {
                void completeConnectorConnection(props.providerSlug, props.mcpServerSlug)
                  .then((nextConnectionStatus) => {
                    if (!cancelled && nextConnectionStatus !== null) {
                      setConnectionStatus(nextConnectionStatus);
                    }
                  })
                  .catch((error: unknown) => {
                    if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
                  });
              }
              if (props.action === 'manage_permissions' && nextResult.valid) {
                void loadPermissionReview(props.providerSlug, props.mcpServerSlug)
                  .then(({ details, permissions: nextPermissions }) => {
                    if (cancelled) return;
                    setPermissionDetails(details);
                    setPermissions(nextPermissions);
                  })
                  .catch((error: unknown) => {
                    if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
                  });
              }
            })
            .catch((error: unknown) => {
              if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
            });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
      });

    return () => {
      cancelled = true;
    };
  }, [props.action, props.providerSlug, props.mcpServerSlug, props.sessionToken]);

  async function loadPermissionReview(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<{
    readonly details: ConnectorDetailResponse;
    readonly permissions: ConnectorPermissionsResponse;
  }> {
    const [details, nextPermissions] = await Promise.all([
      getConnectorDetails(providerSlug, mcpServerSlug),
      getConnectorPermissions(providerSlug, mcpServerSlug),
    ]);

    return { details, permissions: nextPermissions };
  }

  async function completeConnectorConnection(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<ConnectorConnectionStatusResponse | null> {
    const details = await getConnectorDetails(providerSlug, mcpServerSlug);

    if (details.connector.authType === 'none') {
      return completeLocalConnection(providerSlug, mcpServerSlug);
    }

    if (details.connector.authType === 'oauth2') {
      const oauth = await startConnectorOAuth(providerSlug, mcpServerSlug);
      window.location.assign(oauth.authorizationUrl);
      return null;
    }

    throw new Error('Unsupported connector auth type.');
  }

  const title = props.action === 'connect_connector' ? 'Connect connector' : 'Manage permissions';
  const statusMessage =
    errorMessage ??
    getConsumeStatusMessage(
      result,
      props.sessionToken,
      props.action,
      connectionStatus,
      permissionDetails,
      permissions,
    );

  async function handlePermissionChange(
    tool: ConnectorPermissionTool,
    permission: ConnectorToolPermission | null,
  ): Promise<void> {
    setErrorMessage(null);
    try {
      const nextTool =
        permission === null
          ? await revokeConnectorToolPermission(
              props.providerSlug,
              props.mcpServerSlug,
              tool.toolId,
            )
          : await setConnectorToolPermission(
              props.providerSlug,
              props.mcpServerSlug,
              tool.toolId,
              permission,
            );
      setPermissions((currentPermissions) =>
        currentPermissions === null
          ? currentPermissions
          : {
              ...currentPermissions,
              tools: currentPermissions.tools.map((currentTool) =>
                currentTool.toolId === nextTool.toolId
                  ? {
                      ...currentTool,
                      permission: nextTool.permission,
                      source: nextTool.source,
                    }
                  : currentTool,
              ),
            },
      );
    } catch (error) {
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  if (session === null && errorMessage === null) {
    return (
      <UserPortalShell>
        <p className="muted">Loading action</p>
      </UserPortalShell>
    );
  }

  if (session !== null && !session.authenticated) {
    return (
      <UserPortalShell currentUser={session.user}>
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect MCP Nexus</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in or create account
        </a>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell
      activeSection={props.action === 'manage_permissions' ? 'permissions' : 'connectors'}
      currentUser={session?.user}
    >
      {props.action === 'manage_permissions' && permissionDetails !== null ? (
        <header className="pc-detail-hero">
          <p className="eyebrow">{permissionDetails.connector.providerDisplayName}</p>
          <h2>Review {permissionDetails.connector.mcpServerDisplayName} permissions</h2>
          <p>
            Tool permission changes apply immediately. Use defaults to return a tool to the
            connector policy.
          </p>
        </header>
      ) : (
        <header className="workspace-header">
          <p className="eyebrow">
            {props.providerSlug}/{props.mcpServerSlug}
          </p>
          <h2>{title}</h2>
        </header>
      )}
      <section className="pc-action-panel">
        <section className="status-panel">
          <span>Status</span>
          <strong>{statusMessage}</strong>
        </section>
        {props.action === 'manage_permissions' &&
        permissions !== null &&
        permissionDetails !== null ? (
          <PermissionReview
            details={permissionDetails}
            permissions={permissions}
            onPermissionChange={handlePermissionChange}
          />
        ) : null}
      </section>
      <a
        className="auth-secondary-action"
        href={`/connectors/${props.providerSlug}/${props.mcpServerSlug}`}
      >
        Back to connector
      </a>
    </UserPortalShell>
  );
}

function getPendingMessage(sessionToken: string | undefined): string {
  if (!sessionToken) {
    return missingLinkMessage;
  }

  return 'Validating Pine Connect link';
}

function getConsumeStatusMessage(
  result: ConsumeDeepLinkResponse | null,
  sessionToken: string | undefined,
  action: 'connect_connector' | 'manage_permissions',
  connectionStatus: ConnectorConnectionStatusResponse | null,
  permissionDetails: ConnectorDetailResponse | null,
  permissions: ConnectorPermissionsResponse | null,
): string {
  if (action === 'connect_connector' && connectionStatus !== null) {
    return connectionStatus.connected ? 'Connected' : 'Reconnect required';
  }

  if (action === 'manage_permissions' && permissions !== null && permissionDetails !== null) {
    return 'Permissions loaded';
  }

  if (result === null) {
    return getPendingMessage(sessionToken);
  }

  if (result.valid) {
    return action === 'connect_connector' ? 'Completing connection' : 'Loading permissions';
  }

  return getConnectorApiErrorMessage(null);
}

function PermissionReview(props: {
  readonly details: ConnectorDetailResponse;
  readonly permissions: ConnectorPermissionsResponse;
  readonly onPermissionChange: (
    tool: ConnectorPermissionTool,
    permission: ConnectorToolPermission | null,
  ) => Promise<void>;
}) {
  const toolDetailsByKey = new Map<string, ConnectorTool>();

  for (const tool of props.details.tools) {
    toolDetailsByKey.set(tool.wireName, tool);
    toolDetailsByKey.set(tool.name, tool);
  }

  const groups = groupPermissionTools(props.permissions.tools);

  return (
    <section className="pc-permission-review" aria-label="Tool permissions">
      <div className="section-head">
        <div>
          <h3>Tool permissions</h3>
          <p>Changes apply immediately after each action.</p>
        </div>
      </div>
      {groups.map((group) => (
        <section className="pc-permission-group" key={group.groupLabel}>
          <h4>{group.groupLabel}</h4>
          <div className="pc-permission-group-list">
            {group.tools.map((tool) => {
              const matchingTool = toolDetailsByKey.get(tool.wireName) ?? toolDetailsByKey.get(tool.name);

              return (
                <article className="pc-permission-row" key={tool.toolId}>
                  <div className="pc-permission-row-main">
                    <strong>{tool.displayName}</strong>
                    <span>{matchingTool?.description ?? getToolDescriptionFallback(tool)}</span>
                  </div>
                  <div className="pc-permission-row-metadata">
                    <span className={getRiskBadgeClassName(tool.riskLevel)}>
                      {getRiskLabel(tool.riskLevel)}
                    </span>
                    <span className="pc-badge">
                      Effective permission: {getEffectivePermissionLabel(tool.permission)}
                    </span>
                    <span className="pc-badge">Source: {getPermissionSourceLabel(tool.source)}</span>
                    <span className="pc-badge">
                      Default: {getPermissionLabel(tool.defaultPermission)}
                    </span>
                  </div>
                  <div className="connector-actions">
                    <button
                      className="auth-secondary-action"
                      type="button"
                      onClick={() => void props.onPermissionChange(tool, 'allow')}
                    >
                      Allow {tool.displayName}
                    </button>
                    <button
                      className="auth-secondary-action"
                      type="button"
                      onClick={() => void props.onPermissionChange(tool, 'deny')}
                    >
                      Deny {tool.displayName}
                    </button>
                    <button
                      className="auth-secondary-action"
                      type="button"
                      onClick={() => void props.onPermissionChange(tool, null)}
                    >
                      Use default {tool.displayName}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </section>
  );
}

function groupPermissionTools(tools: readonly ConnectorPermissionTool[]): readonly {
  readonly groupLabel: string;
  readonly tools: readonly ConnectorPermissionTool[];
}[] {
  const groups = new Map<string, ConnectorPermissionTool[]>();

  for (const tool of tools) {
    const groupLabel = `${getRiskLabel(tool.riskLevel)} / Default ${getPermissionLabel(
      tool.defaultPermission,
    ).toLowerCase()}`;
    groups.set(groupLabel, [...(groups.get(groupLabel) ?? []), tool]);
  }

  return Array.from(groups.entries()).map(([groupLabel, groupedTools]) => ({
    groupLabel,
    tools: groupedTools,
  }));
}

function getToolDescriptionFallback(tool: ConnectorPermissionTool): string {
  return `Controls whether AI clients can use ${tool.displayName}.`;
}

function getRiskBadgeClassName(riskLevel: string): string {
  const normalizedRisk = riskLevel.trim().toLowerCase();

  if (normalizedRisk === 'high') return 'pc-badge pc-badge-warning';
  if (normalizedRisk === 'low') return 'pc-badge pc-badge-success';

  return 'pc-badge';
}

function getRiskLabel(riskLevel: string): string {
  const normalizedRisk = riskLevel.trim().toLowerCase();

  if (normalizedRisk === 'high') return 'High risk';
  if (normalizedRisk === 'medium') return 'Medium risk';
  if (normalizedRisk === 'low') return 'Low risk';

  return 'Risk not classified';
}

function getEffectivePermissionLabel(permission: ConnectorToolPermission): string {
  if (permission === 'allow') return 'Allowed';

  return 'Denied';
}

function getPermissionLabel(permission: string): string {
  const normalizedPermission = permission.trim().toLowerCase();

  if (normalizedPermission === 'allow') return 'Allowed';
  if (normalizedPermission === 'deny') return 'Deny';
  if (normalizedPermission === 'ask_user') return 'Ask first';
  if (normalizedPermission === 'ask') return 'Ask first';

  return 'Review required';
}

function getPermissionSourceLabel(source: string): string {
  if (source.startsWith('explicit_')) {
    return 'Your setting';
  }

  if (source.startsWith('default_')) {
    return 'Connector default';
  }

  if (source.includes('policy')) {
    return 'Pine Connect policy';
  }

  return 'Connector rule';
}
