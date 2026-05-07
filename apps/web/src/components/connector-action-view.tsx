'use client';

import { useEffect, useState } from 'react';
import {
  consumeDeepLink,
  getConnectorDetails,
  getSession,
  type ConnectorDetailResponse,
  type ConsumeDeepLinkResponse,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

const missingLinkMessage =
  'Start the connector action again from your AI client or Pine Connect dashboard.';
const safeConsumeErrorMessage =
  'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.';

export function ConnectorActionView(props: {
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly sessionToken?: string | undefined;
}) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [result, setResult] = useState<ConsumeDeepLinkResponse | null>(null);
  const [details, setDetails] = useState<ConnectorDetailResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated && props.sessionToken) {
          void consumeDeepLink({
            action: props.action,
            mcpServerSlug: props.mcpServerSlug,
            providerSlug: props.providerSlug,
            session: props.sessionToken,
          })
            .then((nextResult) => {
              if (cancelled) return;
              setResult(nextResult);
              if (props.action === 'manage_permissions' && nextResult.valid) {
                void getConnectorDetails(props.providerSlug, props.mcpServerSlug)
                  .then((nextDetails) => {
                    if (!cancelled) setDetails(nextDetails);
                  })
                  .catch(() => {
                    if (!cancelled) setErrorMessage('Tool permissions are temporarily unavailable.');
                  });
              }
            })
            .catch(() => {
              if (!cancelled) setErrorMessage(safeConsumeErrorMessage);
            });
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMessage('Unable to verify your Pine Connect session. Sign in again.');
      });

    return () => {
      cancelled = true;
    };
  }, [props.action, props.providerSlug, props.mcpServerSlug, props.sessionToken]);

  const title = props.action === 'connect_connector' ? 'Connect connector' : 'Manage permissions';
  const statusMessage = errorMessage ?? result?.message ?? getPendingMessage(props.sessionToken);

  if (session === null && errorMessage === null) {
    return (
      <UserPortalShell>
        <p className="muted">Loading action</p>
      </UserPortalShell>
    );
  }

  if (session !== null && !session.authenticated) {
    return (
      <UserPortalShell>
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
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">
          {props.providerSlug}/{props.mcpServerSlug}
        </p>
        <h2>{title}</h2>
      </header>
      <section className="status-panel">
        <span>Status</span>
        <strong>{statusMessage}</strong>
      </section>
      {props.action === 'manage_permissions' && details !== null ? (
        <section className="tool-table" aria-label="Visible tools">
          <h3>Tools</h3>
          {details.tools.map((tool) => (
            <article className="tool-row" key={tool.wireName}>
              <strong>{tool.displayName}</strong>
              <span>{tool.description ?? tool.name}</span>
              <small>
                {tool.riskLevel} - {tool.defaultPermission}
              </small>
            </article>
          ))}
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

function getPendingMessage(sessionToken: string | undefined): string {
  if (!sessionToken) {
    return missingLinkMessage;
  }

  return 'Validating Pine Connect link';
}
