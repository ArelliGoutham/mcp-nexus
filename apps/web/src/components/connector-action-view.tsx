'use client';

import { useEffect, useRef, useState } from 'react';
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

type ConnectorActionScope = {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly sessionToken?: string | undefined;
};

function getConnectorActionScopeKey(scope: ConnectorActionScope): string {
  return JSON.stringify([
    scope.action,
    scope.providerSlug,
    scope.mcpServerSlug,
    scope.sessionToken ?? null,
  ]);
}

function connectorDetailsMatchRoute(
  details: ConnectorDetailResponse,
  providerSlug: string,
  mcpServerSlug: string,
): boolean {
  return (
    details.connector.providerSlug === providerSlug &&
    details.connector.mcpServerSlug === mcpServerSlug
  );
}

export function ConnectorActionView(props: {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly sessionToken?: string | undefined;
}) {
  const currentScopeKey = getConnectorActionScopeKey(props);
  const currentScopeKeyRef = useRef(currentScopeKey);
  const currentRequestIdRef = useRef(0);
  const [routeStateScopeKey, setRouteStateScopeKey] = useState(currentScopeKey);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [result, setResult] = useState<ConsumeDeepLinkResponse | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectorConnectionStatusResponse | null>(null);
  const [connectDetails, setConnectDetails] = useState<ConnectorDetailResponse | null>(null);
  const [permissionDetails, setPermissionDetails] = useState<ConnectorDetailResponse | null>(null);
  const [permissions, setPermissions] = useState<ConnectorPermissionsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCompletingConnection, setIsCompletingConnection] = useState(false);

  currentScopeKeyRef.current = currentScopeKey;

  useEffect(() => {
    const requestId = currentRequestIdRef.current + 1;
    currentRequestIdRef.current = requestId;
    let cancelled = false;
    const isCurrentRequest = () =>
      !cancelled &&
      currentRequestIdRef.current === requestId &&
      currentScopeKeyRef.current === currentScopeKey;

    setRouteStateScopeKey(currentScopeKey);
    setResult(null);
    setConnectionStatus(null);
    setConnectDetails(null);
    setPermissionDetails(null);
    setPermissions(null);
    setErrorMessage(null);
    setIsCompletingConnection(false);

    void getSession()
      .then((nextSession) => {
        if (!isCurrentRequest()) return;
        setSession(nextSession);
        if (!nextSession.authenticated) {
          return;
        }

        if (!props.sessionToken) {
          if (props.action === 'connect_connector') {
            void getConnectorDetails(props.providerSlug, props.mcpServerSlug)
              .then((details) => {
                if (isCurrentRequest()) setConnectDetails(details);
              })
              .catch((error: unknown) => {
                if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
              });
          }

          if (props.action === 'manage_permissions') {
            void loadPermissionReview(props.providerSlug, props.mcpServerSlug)
              .then(({ details, permissions: nextPermissions }) => {
                if (!isCurrentRequest()) return;
                setPermissionDetails(details);
                setPermissions(nextPermissions);
              })
              .catch((error: unknown) => {
                if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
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
              if (!isCurrentRequest()) return;
              setResult(nextResult);
              if (props.action === 'connect_connector' && nextResult.valid) {
                void getConnectorDetails(props.providerSlug, props.mcpServerSlug)
                  .then((details) => {
                    if (isCurrentRequest()) setConnectDetails(details);
                  })
                  .catch((error: unknown) => {
                    if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
                  });
              }
              if (props.action === 'manage_permissions' && nextResult.valid) {
                void loadPermissionReview(props.providerSlug, props.mcpServerSlug)
                  .then(({ details, permissions: nextPermissions }) => {
                    if (!isCurrentRequest()) return;
                    setPermissionDetails(details);
                    setPermissions(nextPermissions);
                  })
                  .catch((error: unknown) => {
                    if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
                  });
              }
            })
            .catch((error: unknown) => {
              if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
            });
        }
      })
      .catch((error: unknown) => {
        if (isCurrentRequest()) setErrorMessage(getConnectorApiErrorMessage(error));
      });

    return () => {
      cancelled = true;
    };
  }, [currentScopeKey, props.action, props.providerSlug, props.mcpServerSlug, props.sessionToken]);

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

  async function handleCompleteConnectorConnection(): Promise<void> {
    const currentConnectDetails = connectDetails;
    if (
      currentConnectDetails === null ||
      connectionStatus !== null ||
      routeStateScopeKey !== currentScopeKey ||
      !connectorDetailsMatchRoute(currentConnectDetails, props.providerSlug, props.mcpServerSlug)
    ) {
      return;
    }

    const requestId = currentRequestIdRef.current;
    const expectedScopeKey = currentScopeKey;
    const isCurrentCompletionRequest = () =>
      currentRequestIdRef.current === requestId && currentScopeKeyRef.current === expectedScopeKey;
    const providerSlug = props.providerSlug;
    const mcpServerSlug = props.mcpServerSlug;
    setErrorMessage(null);
    setIsCompletingConnection(true);

    try {
      if (currentConnectDetails.connector.authType === 'none') {
        const nextConnectionStatus = await completeLocalConnection(providerSlug, mcpServerSlug);
        if (!isCurrentCompletionRequest()) return;
        setConnectionStatus(nextConnectionStatus);
        return;
      }

      if (currentConnectDetails.connector.authType === 'oauth2') {
        const oauth = await startConnectorOAuth(providerSlug, mcpServerSlug);
        if (!isCurrentCompletionRequest()) return;
        window.location.assign(oauth.authorizationUrl);
        return;
      }

      throw new Error('Unsupported connector auth type.');
    } catch (error) {
      if (!isCurrentCompletionRequest()) return;
      setErrorMessage(getConnectorApiErrorMessage(error));
    } finally {
      if (isCurrentCompletionRequest()) {
        setIsCompletingConnection(false);
      }
    }
  }

  const isRouteStateCurrent = routeStateScopeKey === currentScopeKey;
  const scopedResult = isRouteStateCurrent ? result : null;
  const scopedConnectionStatus = isRouteStateCurrent ? connectionStatus : null;
  const scopedConnectDetails =
    isRouteStateCurrent &&
    connectDetails !== null &&
    connectorDetailsMatchRoute(connectDetails, props.providerSlug, props.mcpServerSlug)
      ? connectDetails
      : null;
  const scopedPermissionDetails =
    isRouteStateCurrent &&
    permissionDetails !== null &&
    connectorDetailsMatchRoute(permissionDetails, props.providerSlug, props.mcpServerSlug)
      ? permissionDetails
      : null;
  const scopedPermissions =
    isRouteStateCurrent &&
    permissions !== null &&
    permissions.providerSlug === props.providerSlug &&
    permissions.mcpServerSlug === props.mcpServerSlug
      ? permissions
      : null;
  const scopedErrorMessage = isRouteStateCurrent ? errorMessage : null;
  const scopedIsCompletingConnection = isRouteStateCurrent ? isCompletingConnection : false;
  const title = props.action === 'connect_connector' ? 'Connect connector' : 'Manage permissions';
  const statusMessage =
    scopedErrorMessage ??
    getConsumeStatusMessage(
      scopedResult,
      props.sessionToken,
      props.action,
      scopedConnectionStatus,
      scopedPermissionDetails,
      scopedPermissions,
      scopedConnectDetails,
      scopedIsCompletingConnection,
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

  if (session === null && scopedErrorMessage === null) {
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
      {props.action === 'connect_connector' ? (
        <ConnectActionReview
          connectionStatus={scopedConnectionStatus}
          details={scopedConnectDetails}
          mcpServerSlug={props.mcpServerSlug}
          providerSlug={props.providerSlug}
          result={scopedResult}
          statusMessage={statusMessage}
          isCompleting={scopedIsCompletingConnection}
          onContinue={() => void handleCompleteConnectorConnection()}
        />
      ) : props.action === 'manage_permissions' && scopedPermissionDetails !== null ? (
        <header className="pc-detail-hero">
          <p className="eyebrow">{scopedPermissionDetails.connector.providerDisplayName}</p>
          <h2>Review {scopedPermissionDetails.connector.mcpServerDisplayName} permissions</h2>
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
      {props.action === 'manage_permissions' ? (
        <section className="pc-action-panel">
          <ActionStatusPanel statusMessage={statusMessage} />
          {scopedPermissions !== null && scopedPermissionDetails !== null ? (
            <PermissionReview
              details={scopedPermissionDetails}
              permissions={scopedPermissions}
              onPermissionChange={handlePermissionChange}
            />
          ) : null}
        </section>
      ) : null}
      <a
        className="auth-secondary-action"
        href={`/connectors/${props.providerSlug}/${props.mcpServerSlug}`}
      >
        Back to connector
      </a>
    </UserPortalShell>
  );
}

function ConnectActionReview(props: {
  readonly connectionStatus: ConnectorConnectionStatusResponse | null;
  readonly details: ConnectorDetailResponse | null;
  readonly mcpServerSlug: string;
  readonly providerSlug: string;
  readonly result: ConsumeDeepLinkResponse | null;
  readonly statusMessage: string;
  readonly isCompleting: boolean;
  readonly onContinue: () => void;
}) {
  const connectorName = props.details?.connector.mcpServerDisplayName ?? props.mcpServerSlug;
  const providerName = props.details?.connector.providerDisplayName ?? props.providerSlug;
  const authType = props.details?.connector.authType;
  const clientName = getSafeClientName(props.result);
  const canContinue =
    props.details !== null && props.connectionStatus === null && props.result?.valid !== false;
  const continueLabel = authType === 'oauth2' ? 'Continue to provider' : 'Complete connection';

  return (
    <>
      <header className="pc-agent-entry-hero">
        <p className="eyebrow">{providerName}</p>
        <h2>Approve connector access</h2>
        <p>
          {clientName === null
            ? 'This AI client is asking to connect this connector to MCP Nexus.'
            : `This AI client is asking to connect ${connectorName} to MCP Nexus.`}
        </p>
      </header>
      <section className="pc-action-panel pc-agent-entry-panel" aria-label="Connector access review">
        <ActionStatusPanel statusMessage={props.statusMessage} />
        <div className="pc-agent-entry-grid">
          <section className="pc-agent-entry-card">
            <span>AI client</span>
            <strong>{clientName ?? 'Requesting AI client'}</strong>
          </section>
          <section className="pc-agent-entry-card">
            <span>Connector</span>
            <strong>{connectorName}</strong>
          </section>
          <section className="pc-agent-entry-card">
            <span>Provider</span>
            <strong>{providerName}</strong>
          </section>
          <section className="pc-agent-entry-card">
            <span>Requested action</span>
            <strong>Connect connector</strong>
          </section>
        </div>
        <section className="pc-agent-entry-section" aria-labelledby="permission-intent-heading">
          <h3 id="permission-intent-heading">Permission intent</h3>
          <ul className="pc-agent-entry-list">
            <li>Read tool list and metadata.</li>
            <li>Call approved tools.</li>
            <li>High-risk actions require confirmation.</li>
          </ul>
        </section>
        {authType === 'oauth2' ? (
          <section className="pc-agent-entry-section pc-agent-entry-note">
            <h3>Provider login required</h3>
            <p>
              You are leaving MCP Nexus to authorize with {providerName}. MCP Nexus will connect
              this connector after the provider authorization succeeds.
            </p>
          </section>
        ) : null}
        {authType === 'none' ? (
          <section className="pc-agent-entry-section pc-agent-entry-note">
            <h3>Local connector</h3>
            <p>
              This connector completes inside MCP Nexus without sending you to a provider login.
            </p>
          </section>
        ) : null}
        {canContinue ? (
          <div className="connector-actions" aria-label="Connector approval actions">
            <button
              className="auth-primary-action"
              type="button"
              disabled={props.isCompleting}
              onClick={props.onContinue}
            >
              {props.isCompleting ? 'Completing connection' : continueLabel}
            </button>
          </div>
        ) : null}
      </section>
    </>
  );
}

function ActionStatusPanel(props: { readonly statusMessage: string }) {
  return (
    <section className="status-panel">
      <span>Status</span>
      <strong>{props.statusMessage}</strong>
    </section>
  );
}

function getSafeClientName(result: ConsumeDeepLinkResponse | null): string | null {
  if (result === null) return null;

  const fields = result as ConsumeDeepLinkResponse & {
    readonly aiClientName?: unknown;
    readonly clientDisplayName?: unknown;
    readonly clientName?: unknown;
  };
  const value = fields.clientName ?? fields.aiClientName ?? fields.clientDisplayName;

  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > 80) return null;
  if (containsSensitiveText(trimmed)) return null;

  return trimmed;
}

function containsSensitiveText(value: string): boolean {
  return /token|secret|cookie|state|code|key|password|authorization/iu.test(value);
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
  connectDetails: ConnectorDetailResponse | null,
  isCompletingConnection: boolean,
): string {
  if (action === 'connect_connector' && connectionStatus !== null) {
    return connectionStatus.connected ? 'Connected' : 'Reconnect required';
  }

  if (action === 'connect_connector' && isCompletingConnection) {
    return 'Completing connection';
  }

  if (action === 'manage_permissions' && permissions !== null && permissionDetails !== null) {
    return 'Permissions loaded';
  }

  if (action === 'connect_connector' && connectDetails !== null && result?.valid !== false) {
    return 'Ready for review';
  }

  if (result === null) {
    if (action === 'connect_connector' && !sessionToken) {
      return 'Loading connector';
    }

    return getPendingMessage(sessionToken);
  }

  if (result.valid) {
    return action === 'connect_connector' ? 'Loading connector' : 'Loading permissions';
  }

  return missingLinkMessage;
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
