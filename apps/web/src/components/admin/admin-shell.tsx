import type { ReactNode } from 'react';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';

interface AdminShellProps {
  readonly children: ReactNode;
  readonly currentUser?: AdminSessionResponse['user'];
  readonly role?: string | null;
}

/** Full-page Pine Connect admin portal shell shared by admin access and registry views. */
export function AdminShell({ children, currentUser, role }: AdminShellProps) {
  return (
    <div className="pc-app-shell pc-app-shell-full-bleed pc-admin-shell">
      <header className="pc-topbar" role="banner">
        <h1 className="pc-brand-heading">
          <a className="pc-brand" href="/admin">
            <span className="pc-brand-mark" aria-hidden="true">
              PC
            </span>
            <span>Pine Connect Admin</span>
          </a>
        </h1>
        <nav className="pc-topnav" aria-label="Admin sections">
          <a className="active" href="/admin">
            Registry
          </a>
          <a href="/admin">Providers</a>
          <a href="/admin">MCP Servers</a>
          <a href="/admin">Tool Policy</a>
          <a href="/admin">Operations</a>
          <a href="/admin">Audit</a>
        </nav>
        <div className="pc-top-actions" aria-label="Admin session tools">
          {role === undefined ? null : <span className="pc-badge pc-badge-accent">{role}</span>}
          {currentUser?.email === undefined ? null : (
            <span className="auth-secondary-action">{currentUser.email}</span>
          )}
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Admin management">
          <nav className="pc-sidebar-panel" aria-label="Admin management links">
            <span className="pc-sidebar-title">Management</span>
            <a className="pc-sidebar-link active" href="/admin">
              Dashboard
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Providers
            </a>
            <a className="pc-sidebar-link" href="/admin">
              MCP Servers
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Discovered tools
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Operations
            </a>
            <a className="pc-sidebar-link" href="/admin">
              Audit log
            </a>
          </nav>
        </aside>
        <section className="pc-workspace workspace" aria-label="Admin registry workspace">
          {children}
        </section>
      </main>
    </div>
  );
}
