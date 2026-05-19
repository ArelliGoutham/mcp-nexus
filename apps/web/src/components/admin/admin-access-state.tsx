import { McpNexusAccessStateCard } from '../mcp-nexus/access-state-card.js';
import { AdminShell, type AdminSection } from './admin-shell.js';

interface AdminAccessStateProps {
  readonly kind: 'loading' | 'sign-in' | 'denied' | 'error';
  readonly message?: string | undefined;
  readonly activeSection?: AdminSection;
}

const stateCopy = {
  loading: {
    eyebrow: 'Admin portal',
    heading: 'Loading admin registry',
    body: 'Checking your admin session and registry access.',
  },
  'sign-in': {
    eyebrow: 'Admin portal',
    heading: 'Admin sign-in required',
    body: 'Sign in with a Pine Connect admin account to view registry management.',
  },
  denied: {
    eyebrow: 'Admin portal',
    heading: 'Admin access denied',
    body: 'Your Pine Connect account cannot access admin management.',
  },
  error: {
    eyebrow: 'Admin portal',
    heading: 'Admin registry unavailable',
    body: 'Pine Connect could not load admin registry data. Please try again.',
  },
} as const;

/** Renders safe loading, sign-in, denied, and unavailable states for admin pages. */
export function AdminAccessState({
  activeSection = 'registry',
  kind,
  message,
}: AdminAccessStateProps) {
  const copy = stateCopy[kind];

  if (kind === 'denied') {
    return (
      <AdminShell activeSection={activeSection}>
        <McpNexusAccessStateCard
          actions={[
            { href: '/account', label: 'Switch account', variant: 'primary' },
            { href: '/connectors', label: 'Customer portal' },
          ]}
          details={[
            {
              label: 'Required access',
              value: 'Pine admin, security admin, or read-only admin role',
            },
            { label: 'Current surface', value: 'Admin management' },
          ]}
          eyebrow={copy.eyebrow}
          message={message ?? copy.body}
          title={copy.heading}
        />
      </AdminShell>
    );
  }

  return (
    <AdminShell activeSection={activeSection}>
      <header className="workspace-header">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h2>{copy.heading}</h2>
      </header>
      <p className="muted">{message ?? copy.body}</p>
      {kind === 'sign-in' ? (
        <a className="auth-primary-action pc-action-fit" href="/auth/pine-connect">
          Sign in to admin
        </a>
      ) : null}
    </AdminShell>
  );
}
