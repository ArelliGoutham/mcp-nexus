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
  type ConnectorPermissionTool,
  type ConnectorPermissionsResponse,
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
            void getConnectorPermissions(props.providerSlug, props.mcpServerSlug)
              .then((nextPermissions) => {
                if (!cancelled) setPermissions(nextPermissions);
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
                void getConnectorPermissions(props.providerSlug, props.mcpServerSlug)
                  .then((nextPermissions) => {
                    if (!cancelled) setPermissions(nextPermissions);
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
          <h2>Connect Pine Connect</h2>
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
      <header className="workspace-header">
        <p className="eyebrow">
          {props.providerSlug}/{props.mcpServerSlug}
        </p>
        <h2>{title}</h2>
      </header>
      <section className="pc-action-panel">
        <section className="status-panel">
          <span>Status</span>
          <strong>{statusMessage}</strong>
        </section>
        {props.action === 'manage_permissions' && permissions !== null ? (
          <section className="tool-table" aria-label="Tool permissions">
            <h3>Tools</h3>
            {permissions.tools.map((tool) => (
              <article className="tool-row pc-permission-row" key={tool.toolId}>
                <strong>{tool.displayName}</strong>
                <span>
                  {tool.permission} - {tool.source}
                </span>
                <small>
                  {tool.riskLevel} - {tool.defaultPermission}
                </small>
                <div className="connector-actions">
                  <button
                    className="auth-secondary-action"
                    type="button"
                    onClick={() => void handlePermissionChange(tool, 'allow')}
                  >
                    Allow {tool.displayName}
                  </button>
                  <button
                    className="auth-secondary-action"
                    type="button"
                    onClick={() => void handlePermissionChange(tool, 'deny')}
                  >
                    Deny {tool.displayName}
                  </button>
                  <button
                    className="auth-secondary-action"
                    type="button"
                    onClick={() => void handlePermissionChange(tool, null)}
                  >
                    Revoke {tool.displayName}
                  </button>
                </div>
              </article>
            ))}
          </section>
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
  permissions: ConnectorPermissionsResponse | null,
): string {
  if (action === 'connect_connector' && connectionStatus !== null) {
    return connectionStatus.connected ? 'Connected' : 'Reconnect required';
  }

  if (action === 'manage_permissions' && permissions !== null) {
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
