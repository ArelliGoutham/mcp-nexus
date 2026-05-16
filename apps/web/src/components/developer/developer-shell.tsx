/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from 'react';
import type { DeveloperSessionUser } from '../../lib/developer-api-client.js';

const developerNavigationLinks = [
  { key: 'overview', label: 'Overview', href: '/developer' },
  { key: 'providers', label: 'Providers', href: '/developer/providers' },
  { key: 'submissions', label: 'Submissions', href: '/developer/submissions' },
  { key: 'validation', label: 'Validation', href: '/developer/validation' },
  { key: 'analytics', label: 'Analytics', href: '/developer/analytics' },
  { key: 'marketplace', label: 'Marketplace', href: '/developer/marketplace' },
  { key: 'account', label: 'Account', href: '/developer/account' },
] as const;

export type DeveloperSection = (typeof developerNavigationLinks)[number]['key'];

interface DeveloperShellProps {
  readonly activeSection?: DeveloperSection;
  readonly currentUser?: DeveloperSessionUser | undefined;
  readonly children: ReactNode;
}

/** Full-page Pine Connect developer portal shell. */
export function DeveloperShell({
  activeSection = 'overview',
  currentUser,
  children,
}: DeveloperShellProps) {
  const userLabel = currentUser?.email ?? currentUser?.displayName ?? 'Developer account';
  const canViewAdmin = currentUser?.roles.some(isPineAdminRole) ?? false;

  return (
    <div className="pc-app-shell pc-app-shell-full-bleed pc-developer-shell">
      <header className="pc-topbar" role="banner">
        <h1 className="pc-brand-heading">
          <a className="pc-brand" href="/developer">
            <span className="pc-brand-mark" aria-hidden="true">
              PC
            </span>
            <span>Pine Connect Developer</span>
          </a>
        </h1>
        <nav className="pc-topnav" aria-label="Developer sections">
          {developerNavigationLinks.map((link) => (
            <a
              className={link.key === activeSection ? 'active' : undefined}
              href={link.href}
              key={link.href}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="pc-top-actions" aria-label="Developer session tools">
          <span className="pc-search-pill">Provider workspace</span>
          <a className="auth-secondary-action" href="/developer/account">
            {userLabel}
          </a>
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Developer workspace">
          <nav className="pc-sidebar-panel" aria-label="Developer workspace links">
            <span className="pc-sidebar-title">Developer workspace</span>
            {developerNavigationLinks.map((link) => (
              <a
                className={link.key === activeSection ? 'pc-sidebar-link active' : 'pc-sidebar-link'}
                href={link.href}
                key={link.href}
              >
                {link.label}
              </a>
            ))}
            <a
              className="pc-sidebar-link"
              href="/connectors"
              aria-label="Developer customer portal"
            >
              Customer portal
            </a>
            {canViewAdmin ? (
              <a
                className="pc-sidebar-link"
                href="/admin"
                aria-label="Developer admin dashboard"
              >
                Admin dashboard
              </a>
            ) : null}
          </nav>
        </aside>
        <section className="pc-workspace workspace" aria-label="Developer onboarding workspace">
          {children}
        </section>
      </main>
    </div>
  );
}

function isPineAdminRole(role: string): boolean {
  return role === 'pine_admin' || role === 'pine_security_admin' || role === 'pine_readonly_admin';
}
