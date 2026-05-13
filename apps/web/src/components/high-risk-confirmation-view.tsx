'use client';

import { useEffect, useRef, useState } from 'react';
import {
  approveHighRiskConfirmationSession,
  denyHighRiskConfirmationSession,
  getConnectorApiErrorMessage,
  getHighRiskConfirmationSession,
  getSession,
  type HighRiskConfirmationSession,
  type SessionResponse,
} from '../lib/connector-api-client.js';
import { UserPortalShell } from './user-portal-shell.js';

const signInMessage = 'Sign in to Pine Connect to manage high-risk confirmations.';

const statusMessages: Record<HighRiskConfirmationSession['status'], string> = {
  approved:
    'That confirmation request was already approved. Use the token from the original approval response.',
  consumed:
    'That confirmation token was already used. Start the tool call again if another retry is needed.',
  denied: 'That confirmation request was denied. Retry the tool call only if you intended to deny it.',
  expired:
    'That confirmation request expired. Start the tool call again to create a new confirmation.',
  pending: 'Review this high-risk tool request before retrying it from your MCP client.',
};

type SessionScopedValue<T> = {
  readonly sessionId: string;
  readonly value: T;
};

/** Customer-facing confirmation workflow for one high-risk tool call session. */
export function HighRiskConfirmationView(props: { readonly sessionId: string }) {
  const activeSessionIdRef = useRef(props.sessionId);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [confirmationState, setConfirmationState] =
    useState<SessionScopedValue<HighRiskConfirmationSession> | null>(null);
  const [confirmationTokenState, setConfirmationTokenState] =
    useState<SessionScopedValue<string> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  activeSessionIdRef.current = props.sessionId;
  const confirmation =
    confirmationState?.sessionId === props.sessionId ? confirmationState.value : null;
  const confirmationToken =
    confirmationTokenState?.sessionId === props.sessionId ? confirmationTokenState.value : null;

  useEffect(() => {
    let cancelled = false;
    const requestedSessionId = props.sessionId;
    setConfirmationState(null);
    setConfirmationTokenState(null);
    setErrorMessage(null);
    setIsMutating(false);

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (!nextSession.authenticated) {
          return;
        }

        void getHighRiskConfirmationSession(props.sessionId)
          .then((response) => {
            if (!cancelled && activeSessionIdRef.current === requestedSessionId) {
              setConfirmationState({ sessionId: requestedSessionId, value: response.session });
            }
          })
          .catch((error: unknown) => {
            if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
          });
      })
      .catch((error: unknown) => {
        if (!cancelled) setErrorMessage(getConnectorApiErrorMessage(error));
      });

    return () => {
      cancelled = true;
    };
  }, [props.sessionId]);

  async function handleApprove(): Promise<void> {
    const actionSessionId = props.sessionId;
    setErrorMessage(null);
    setIsMutating(true);
    try {
      const response = await approveHighRiskConfirmationSession(actionSessionId);
      if (activeSessionIdRef.current !== actionSessionId) return;
      setConfirmationState({ sessionId: actionSessionId, value: response.session });
      setConfirmationTokenState({ sessionId: actionSessionId, value: response.confirmationToken });
    } catch (error) {
      if (activeSessionIdRef.current === actionSessionId) {
        setErrorMessage(getConnectorApiErrorMessage(error));
      }
    } finally {
      if (activeSessionIdRef.current === actionSessionId) {
        setIsMutating(false);
      }
    }
  }

  async function handleDeny(): Promise<void> {
    const actionSessionId = props.sessionId;
    setErrorMessage(null);
    setIsMutating(true);
    try {
      const response = await denyHighRiskConfirmationSession(actionSessionId);
      if (activeSessionIdRef.current !== actionSessionId) return;
      setConfirmationState({ sessionId: actionSessionId, value: response.session });
      setConfirmationTokenState(null);
    } catch (error) {
      if (activeSessionIdRef.current === actionSessionId) {
        setErrorMessage(getConnectorApiErrorMessage(error));
      }
    } finally {
      if (activeSessionIdRef.current === actionSessionId) {
        setIsMutating(false);
      }
    }
  }

  if (session === null && errorMessage === null) {
    return (
      <UserPortalShell>
        <p className="muted">Loading confirmation</p>
      </UserPortalShell>
    );
  }

  if ((session !== null && !session.authenticated) || errorMessage === signInMessage) {
    return (
      <UserPortalShell currentUser={session?.user}>
        <header className="workspace-header">
          <p className="eyebrow">High-risk confirmation</p>
          <h2>Sign in to continue</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in or create account
        </a>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell activeSection="connectors" currentUser={session?.user}>
      <header className="workspace-header">
        <p className="eyebrow">High-risk confirmation</p>
        <h2>Review tool request</h2>
      </header>
      <section className="pc-action-panel">
        {confirmation === null ? (
          <section className="status-panel">
            <span>Status</span>
            <strong>{errorMessage ?? 'Loading confirmation details'}</strong>
          </section>
        ) : (
          <>
            <section className="status-panel">
              <span>Status</span>
              <strong>{errorMessage ?? statusMessages[confirmation.status]}</strong>
            </section>
            <dl className="pc-confirmation-details" aria-label="Confirmation details">
              <div>
                <dt>Provider</dt>
                <dd>{confirmation.providerSlug}</dd>
              </div>
              <div>
                <dt>MCP server</dt>
                <dd>{confirmation.mcpServerSlug}</dd>
              </div>
              <div>
                <dt>Tool</dt>
                <dd>{confirmation.toolWireName}</dd>
              </div>
              <div>
                <dt>Risk</dt>
                <dd>{confirmation.riskLevel}</dd>
              </div>
              <div>
                <dt>Intent digest</dt>
                <dd>{confirmation.intentDigest}</dd>
              </div>
              <div>
                <dt>Expires</dt>
                <dd>{confirmation.expiresAt}</dd>
              </div>
            </dl>
            {confirmation.status === 'pending' ? (
              <div className="auth-actions">
                <button
                  className="auth-primary-action"
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleApprove()}
                >
                  Approve request
                </button>
                <button
                  className="auth-secondary-action"
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleDeny()}
                >
                  Deny request
                </button>
              </div>
            ) : null}
          </>
        )}
        {confirmationToken !== null ? (
          <section className="status-panel" aria-label="One-time retry token">
            <span>One-time retry token</span>
            <strong className="pc-token-value">{confirmationToken}</strong>
            <p className="muted">Use this token once when retrying the tool call manually.</p>
          </section>
        ) : null}
      </section>
    </UserPortalShell>
  );
}
