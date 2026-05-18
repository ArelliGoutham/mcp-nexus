'use client';

import { useId, type ReactNode } from 'react';

type AccessStateTone = 'loading' | 'sign-in' | 'denied' | 'error' | 'empty';

export interface McpNexusAccessStateAction {
  readonly href: string;
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
}

export interface McpNexusAccessStateCardProps {
  readonly actions?: readonly McpNexusAccessStateAction[];
  readonly children?: ReactNode;
  readonly description: string;
  readonly detailLabel?: string;
  readonly detailValue?: string;
  readonly eyebrow: string;
  readonly keycloakCredentialNote?: boolean;
  readonly title: string;
  readonly tone: AccessStateTone;
}

export function McpNexusAccessStateCard({
  actions = [],
  children,
  description,
  detailLabel,
  detailValue,
  eyebrow,
  keycloakCredentialNote = false,
  title,
  tone,
}: McpNexusAccessStateCardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={`mn-access-state mn-access-state-${tone}`}
      role="region"
    >
      <div className="mn-access-state-icon" aria-hidden="true">
        <AccessStateIcon tone={tone} />
      </div>
      <div className="mn-access-state-content">
        <p className="mn-eyebrow">{eyebrow}</p>
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
        {keycloakCredentialNote ? (
          <p className="mn-access-state-note">
            Keycloak handles credentials, MFA, and session cookies.
          </p>
        ) : null}
        {detailLabel === undefined || detailValue === undefined ? null : (
          <dl className="mn-access-state-details">
            <div>
              <dt>{detailLabel}</dt>
              <dd>{detailValue}</dd>
            </div>
          </dl>
        )}
        {children}
        {actions.length === 0 ? null : (
          <div className="mn-access-state-actions">
            {actions.map((action) => (
              <a
                className={`mn-button mn-button-${action.variant ?? 'secondary'}`}
                href={action.href}
                key={`${action.href}:${action.label}`}
              >
                <span className="mn-button-label">{action.label}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AccessStateIcon({ tone }: { readonly tone: AccessStateTone }) {
  const pathData = {
    denied: 'M12 21s7-3.5 7-10V5l-7-3-7 3v6c0 6.5 7 10 7 10Zm-2.5-9 1.7 1.7 3.8-4',
    empty: 'M5 5h14v14H5zM8 9h8M8 13h5',
    error: 'M12 9v4m0 4h.01M10.3 3.9 2.5 17.5A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0Z',
    loading: 'M12 3a9 9 0 1 0 9 9',
    'sign-in': 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
  } as const;

  return (
    <svg focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d={pathData[tone]} />
    </svg>
  );
}
