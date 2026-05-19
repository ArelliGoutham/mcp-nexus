import type { ReactNode } from 'react';

type AccessStateTone = 'loading' | 'sign-in' | 'denied' | 'error' | 'empty' | 'unavailable';

export interface McpNexusAccessStateDetail {
  readonly label: string;
  readonly value: ReactNode;
}

export interface McpNexusAccessStateAction {
  readonly href: string;
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
}

export interface McpNexusAccessStateCardProps {
  readonly actions?: readonly McpNexusAccessStateAction[];
  readonly children?: ReactNode;
  readonly details?: readonly McpNexusAccessStateDetail[];
  readonly description?: ReactNode;
  readonly detailLabel?: string;
  readonly detailValue?: ReactNode;
  readonly eyebrow: string;
  readonly keycloakCredentialNote?: boolean;
  readonly message?: ReactNode;
  readonly statusLabel?: string;
  readonly title: string;
  readonly tone?: AccessStateTone;
}

/** Shared portal state for sign-in, denied, unavailable, and empty workspace states. */
export function McpNexusAccessStateCard({
  actions = [],
  children,
  details = [],
  description,
  detailLabel,
  detailValue,
  eyebrow,
  keycloakCredentialNote = false,
  message,
  statusLabel,
  title,
  tone = 'denied',
}: McpNexusAccessStateCardProps) {
  const normalizedDetails =
    details.length > 0
      ? details
      : detailLabel === undefined || detailValue === undefined
        ? []
        : [{ label: detailLabel, value: detailValue }];
  const normalizedMessage = message ?? description;

  return (
    <section
      aria-label={title}
      className={`mn-access-state-card mn-access-state-card-${tone}`}
      role="region"
    >
      <div className="mn-access-state-icon" aria-hidden="true">
        <AccessStateIcon tone={tone} />
      </div>
      <div className="mn-access-state-content">
        <div className="mn-access-state-kicker">
          <span className="mn-eyebrow">{eyebrow}</span>
          <span className="mn-access-state-pill">{statusLabel ?? getDefaultStatusLabel(tone)}</span>
        </div>
        <h2>{title}</h2>
        {normalizedMessage === undefined ? null : <p>{normalizedMessage}</p>}
        {keycloakCredentialNote ? (
          <p className="mn-access-state-note">
            Keycloak handles credentials, MFA, and session cookies.
          </p>
        ) : null}
        {normalizedDetails.length === 0 ? null : (
          <dl className="mn-access-state-details">
            {normalizedDetails.map((detail) => (
              <div key={detail.label}>
                <dt>{detail.label}</dt>
                <dd>{detail.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {children}
        {actions.length === 0 ? null : (
          <div className="mn-access-state-actions" aria-label={`${title} actions`}>
            {actions.map((action) => (
              <a
                className={`mn-button mn-button-${action.variant ?? 'secondary'}`}
                href={action.href}
                key={`${action.href}:${action.label}`}
              >
                {action.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AccessStateIcon({ tone }: { readonly tone: AccessStateTone }) {
  const pathData: Record<AccessStateTone, string> = {
    denied:
      'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm3.5 13.1-1.4 1.4L12 14.4l-2.1 2.1-1.4-1.4 2.1-2.1-2.1-2.1 1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1Z',
    empty: 'M5 5h14v14H5V5Zm3 4h8v2H8V9Zm0 4h5v2H8v-2Z',
    error:
      'M12 2 1.8 20h20.4L12 2Zm1 15h-2v-2h2v2Zm0-4h-2V8h2v5Z',
    loading: 'M12 2a10 10 0 1 0 10 10h-2a8 8 0 1 1-8-8V2Z',
    'sign-in':
      'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4v-2h4V5h-4V3ZM10 17l5-5-5-5-1.4 1.4 2.6 2.6H3v2h8.2l-2.6 2.6L10 17Z',
    unavailable:
      'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 15h-2v-2h2v2Zm0-4h-2V7h2v6Z',
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={pathData[tone]} />
    </svg>
  );
}

function getDefaultStatusLabel(tone: AccessStateTone): string {
  const labels: Record<AccessStateTone, string> = {
    denied: 'Access denied',
    empty: 'No data',
    error: 'Needs attention',
    loading: 'Checking access',
    'sign-in': 'Sign-in required',
    unavailable: 'Unavailable',
  };

  return labels[tone];
}
