/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from 'react';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';

interface AdminShellProps {
  readonly children: ReactNode;
  readonly currentUser?: AdminSessionResponse['user'];
  readonly role?: string | null;
  readonly activeSection?: AdminSection;
}

const adminNavigationLinks = [
  { key: 'registry', label: 'Registry', href: '/admin' },
  { key: 'providers', label: 'Providers', href: '/admin/providers' },
  { key: 'mcp-servers', label: 'MCP Servers', href: '/admin/mcp-servers' },
  { key: 'tool-policy', label: 'Tool Policy', href: '/admin/tool-policy' },
  { key: 'organization-policy', label: 'Organization Policy', href: '/admin/organization-policy' },
  { key: 'marketplace', label: 'Marketplace', href: '/admin/marketplace' },
  { key: 'commercial', label: 'Commercial', href: '/admin/commercial' },
  { key: 'operations', label: 'Operations', href: '/admin/operations' },
  { key: 'security', label: 'Security', href: '/admin/security' },
  { key: 'audit', label: 'Audit', href: '/admin/audit' },
] as const;

export type AdminSection = (typeof adminNavigationLinks)[number]['key'];

/** Full-page Pine Connect admin portal shell shared by admin access and registry views. */
export function AdminShell({
  activeSection = 'registry',
  children,
  currentUser,
  role,
}: AdminShellProps) {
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
          {adminNavigationLinks.map((link) => (
            <a
              className={link.key === activeSection ? 'active' : undefined}
              href={link.href}
              key={link.href}
            >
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
            {adminNavigationLinks.map((link) => (
              <a
                className={link.key === activeSection ? 'pc-sidebar-link active' : 'pc-sidebar-link'}
                href={link.href}
                key={link.href}
              >
                {link.key === 'registry' ? 'Dashboard' : link.label}
              </a>
            ))}
            <a className="pc-sidebar-link" href="/account" aria-label="Admin account">
              Account
            </a>
            <a className="pc-sidebar-link" href="/developer" aria-label="Developer portal">
              Developer portal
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
