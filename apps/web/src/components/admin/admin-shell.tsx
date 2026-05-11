import type { ReactNode } from 'react';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';

interface AdminShellProps {
  readonly children: ReactNode;
  readonly currentUser?: AdminSessionResponse['user'];
  readonly role?: string | null;
}

const adminNavigationLinks = [
  { label: 'Registry', href: '/admin#registry' },
  { label: 'Providers', href: '/admin#providers' },
  { label: 'MCP Servers', href: '/admin#mcp-servers' },
  { label: 'Tool Policy', href: '/admin#tool-policy' },
  { label: 'Operations', href: '/admin#operations' },
  { label: 'Audit', href: '/admin#audit' },
] as const;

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
          {adminNavigationLinks.map((link, index) => (
            <a className={index === 0 ? 'active' : undefined} href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="pc-top-actions" aria-label="Admin session tools">
          {role === undefined ? null : <span className="pc-badge pc-badge-accent">{role}</span>}
          {currentUser?.email === undefined ? null : (
            <a className="auth-secondary-action" href="/account">
              {currentUser.email}
            </a>
          )}
        </div>
      </header>
      <main className="pc-app-body">
        <aside className="pc-sidebar sidebar" aria-label="Admin management">
          <nav className="pc-sidebar-panel" aria-label="Admin management links">
            <span className="pc-sidebar-title">Management</span>
            <a className="pc-sidebar-link active" href="/admin#registry">
              Dashboard
            </a>
            <a className="pc-sidebar-link" href="/admin#providers">
              Providers
            </a>
            <a className="pc-sidebar-link" href="/admin#mcp-servers">
              MCP Servers
            </a>
            <a className="pc-sidebar-link" href="/admin#tool-policy">
              Discovered tools
            </a>
            <a className="pc-sidebar-link" href="/admin#operations">
              Operations
            </a>
            <a className="pc-sidebar-link" href="/admin#audit">
              Audit log
            </a>
            <a className="pc-sidebar-link" href="/account" aria-label="Admin account">
              Account
            </a>
            <a className="pc-sidebar-link" href="/connectors" aria-label="Customer portal">
              Customer portal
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
