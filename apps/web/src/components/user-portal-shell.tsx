/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from 'react';

export function UserPortalShell({ children }: { readonly children: ReactNode }) {
  return (
    <div className="pc-app-shell app-shell">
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
          <a className="active" href="/connectors">
            Connectors
          </a>
          <a href="/connectors" aria-label="Customer permissions">
            Permissions
          </a>
          <a href="/connectors">Activity</a>
          <a href="/auth/pine-connect" aria-label="Customer account">
            Account
          </a>
        </nav>
        <div className="pc-top-actions" aria-label="Customer session tools">
          <span className="pc-search-pill">Search connectors</span>
          <a className="auth-secondary-action" href="/auth/pine-connect">
            Local user
          </a>
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Customer workspace">
          <nav className="pc-sidebar-panel" aria-label="Workspace">
            <span className="pc-sidebar-title">Workspace</span>
            <a
              className="pc-sidebar-link active"
              href="/connectors"
              aria-label="Workspace connector catalog"
              data-label="Connectors"
            />
            <a
              className="pc-sidebar-link"
              href="/connectors"
              aria-label="Workspace connected connectors"
              data-label="Connected"
            />
            <a
              className="pc-sidebar-link"
              href="/connectors"
              aria-label="Workspace permissions"
              data-label="Permissions"
            />
            <a
              className="pc-sidebar-link"
              href="/auth/pine-connect"
              aria-label="Workspace account"
              data-label="Account"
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
