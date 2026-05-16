/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from 'react';

type UserPortalSection =
  | 'connectors'
  | 'connected'
  | 'marketplace'
  | 'permissions'
  | 'activity'
  | 'account';

interface UserPortalShellProps {
  readonly activeSection?: UserPortalSection;
  readonly currentUser?:
    | {
        readonly email?: string;
        readonly displayName?: string;
        readonly roles?: readonly string[];
      }
    | undefined;
  readonly children: ReactNode;
}

/**
 * Shared full-bleed shell for customer-facing Pine Connect portal routes.
 */
export function UserPortalShell({
  activeSection = 'connectors',
  currentUser,
  children,
}: UserPortalShellProps) {
  const userLabel = currentUser?.email ?? currentUser?.displayName ?? 'Account';

  return (
    <div className="pc-app-shell pc-app-shell-full-bleed app-shell">
      <header className="pc-topbar" role="banner">
        <h1 className="pc-brand-heading">
          <a className="pc-brand" href="/connectors">
            <span className="pc-brand-mark" aria-hidden="true">
              PC
            </span>
            <span>Pine Connect</span>
          </a>
        </h1>
        <nav className="pc-topnav" aria-label="Customer sections">
          <a className={activeSection === 'connectors' ? 'active' : undefined} href="/connectors">
            Connectors
          </a>
          <a className={activeSection === 'marketplace' ? 'active' : undefined} href="/marketplace">
            Marketplace
          </a>
          <a className={activeSection === 'permissions' ? 'active' : undefined} href="/permissions">
            Permissions
          </a>
          <a className={activeSection === 'activity' ? 'active' : undefined} href="/activity">
            Activity
          </a>
          <a className={activeSection === 'account' ? 'active' : undefined} href="/account">
            Account
          </a>
        </nav>
        <div className="pc-top-actions" aria-label="Customer session tools">
          <span className="pc-search-pill">Search connectors</span>
          <a className="auth-secondary-action" href="/account">
            {userLabel}
          </a>
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Customer workspace">
          <nav className="pc-sidebar-panel" aria-label="Workspace">
            <span className="pc-sidebar-title">Workspace</span>
            <a
              className={
                activeSection === 'connectors' ? 'pc-sidebar-link active' : 'pc-sidebar-link'
              }
              href="/connectors"
              aria-label="Workspace connector catalog"
              data-label="Connectors"
            />
            <a
              className={
                activeSection === 'connected' ? 'pc-sidebar-link active' : 'pc-sidebar-link'
              }
              href="/connected"
              aria-label="Workspace connected connectors"
              data-label="Connected"
            />
            <a
              className={
                activeSection === 'marketplace' ? 'pc-sidebar-link active' : 'pc-sidebar-link'
              }
              href="/marketplace"
              aria-label="Workspace Marketplace"
              data-label="Marketplace"
            />
            <a
              className={
                activeSection === 'permissions' ? 'pc-sidebar-link active' : 'pc-sidebar-link'
              }
              href="/permissions"
              aria-label="Workspace permissions"
              data-label="Permissions"
            />
            <a
              className={activeSection === 'account' ? 'pc-sidebar-link active' : 'pc-sidebar-link'}
              href="/account"
              aria-label="Workspace account"
              data-label="Account"
            />
            <a
              className="pc-sidebar-link"
              href="/developer"
              aria-label="Workspace developer portal"
              data-label="Developer Portal"
            />
            <a
              className="pc-sidebar-link"
              href="/admin"
              aria-label="Workspace admin dashboard"
              data-label="Admin Dashboard"
            />
          </nav>
        </aside>
        <section className="pc-workspace workspace" aria-label="Connector workspace">
          {children}
        </section>
      </main>
    </div>
  );
}
