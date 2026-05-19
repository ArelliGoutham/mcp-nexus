import type { ReactNode } from 'react';

export interface McpNexusAccessStateDetail {
  readonly label: string;
  readonly value: ReactNode;
}

export interface McpNexusAccessStateAction {
  readonly href: string;
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
}

interface McpNexusAccessStateCardProps {
  readonly actions?: readonly McpNexusAccessStateAction[];
  readonly details?: readonly McpNexusAccessStateDetail[];
  readonly eyebrow: string;
  readonly message: ReactNode;
  readonly statusLabel?: string;
  readonly title: string;
  readonly tone?: 'denied' | 'unavailable';
}

/** Shared portal state for authenticated users who cannot access a surface. */
export function McpNexusAccessStateCard({
  actions = [],
  details = [],
  eyebrow,
  message,
  statusLabel = 'Access denied',
  title,
  tone = 'denied',
}: McpNexusAccessStateCardProps) {
  return (
    <section className={`mn-access-state-card mn-access-state-card-${tone}`} aria-label={title}>
      <div className="mn-access-state-icon" aria-hidden="true">
        <AccessStateIcon tone={tone} />
      </div>
      <div className="mn-access-state-content">
        <div className="mn-access-state-kicker">
          <span className="mn-eyebrow">{eyebrow}</span>
          <span className="mn-access-state-pill">{statusLabel}</span>
        </div>
        <h2>{title}</h2>
        <p>{message}</p>
        {details.length === 0 ? null : (
          <dl className="mn-access-state-details">
            {details.map((detail) => (
              <div key={detail.label}>
                <dt>{detail.label}</dt>
                <dd>{detail.value}</dd>
              </div>
            ))}
          </dl>
        )}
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

function AccessStateIcon({ tone }: { readonly tone: 'denied' | 'unavailable' }) {
  if (tone === 'unavailable') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 15h-2v-2h2v2Zm0-4h-2V7h2v6Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm3.5 13.1-1.4 1.4L12 14.4l-2.1 2.1-1.4-1.4 2.1-2.1-2.1-2.1 1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1Z" />
    </svg>
  );
}
