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
    body: 'Sign in with an MCP Nexus admin account to view registry management.',
  },
  denied: {
    eyebrow: 'Admin portal',
    heading: 'Admin access denied',
    body: 'Your MCP Nexus account cannot access admin management.',
  },
  error: {
    eyebrow: 'Admin portal',
    heading: 'Admin registry unavailable',
    body: 'MCP Nexus could not load admin registry data. Please try again.',
  },
} as const;

const toneByKind = {
  denied: 'denied',
  error: 'error',
  loading: 'loading',
  'sign-in': 'sign-in',
} as const;

/** Renders safe loading, sign-in, denied, and unavailable states for admin pages. */
export function AdminAccessState({
  activeSection = 'registry',
  kind,
  message,
}: AdminAccessStateProps) {
  const copy = stateCopy[kind];
  const actions =
    kind === 'sign-in'
      ? [{ href: '/auth/mcp-nexus', label: 'Sign in to admin', variant: 'primary' as const }]
      : kind === 'denied'
        ? [{ href: '/connectors', label: 'Open customer portal', variant: 'secondary' as const }]
        : kind === 'error'
          ? [{ href: '/admin', label: 'Retry admin dashboard', variant: 'secondary' as const }]
          : [];
  const detail =
    kind === 'denied'
      ? { label: 'Required access', value: 'Admin role' }
      : kind === 'loading'
        ? { label: 'Status', value: 'Checking session' }
        : undefined;
  const detailProps =
    detail === undefined ? {} : { detailLabel: detail.label, detailValue: detail.value };

  if (kind === 'denied') {
    return (
      <AdminShell activeSection={activeSection}>
        <McpNexusAccessStateCard
          actions={[
            { href: '/account', label: 'Switch account', variant: 'primary' },
            { href: '/connectors', label: 'Open customer portal' },
          ]}
          details={[
            {
              label: 'Required access',
              value: 'MCP Nexus admin, security admin, or read-only admin role',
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
      <McpNexusAccessStateCard
        actions={actions}
        description={message ?? copy.body}
        {...detailProps}
        eyebrow={copy.eyebrow}
        keycloakCredentialNote={kind === 'sign-in'}
        title={copy.heading}
        tone={toneByKind[kind]}
      />
    </AdminShell>
  );
}
