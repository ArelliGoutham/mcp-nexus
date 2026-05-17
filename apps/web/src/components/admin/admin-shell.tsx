import type { ReactNode } from 'react';
import {
  McpNexusProductShell,
  type McpNexusNavItem,
} from '../mcp-nexus/product-shell.js';
import { MnChip } from '../mcp-nexus/primitives.js';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';

interface AdminShellProps {
  readonly children: ReactNode;
  readonly currentUser?: AdminSessionResponse['user'];
  readonly role?: string | null;
  readonly activeSection?: AdminSection;
}

const adminNavigationLinks = [
  { id: 'registry', label: 'Registry', href: '/admin', sidebarLabel: 'Dashboard' },
  { id: 'providers', label: 'Providers', href: '/admin/providers' },
  { id: 'mcp-servers', label: 'MCP Servers', href: '/admin/mcp-servers' },
  { id: 'tool-policy', label: 'Tool Policy', href: '/admin/tool-policy' },
  {
    id: 'organization-policy',
    label: 'Organization Policy',
    href: '/admin/organization-policy',
  },
  { id: 'marketplace', label: 'Marketplace', href: '/admin/marketplace' },
  { id: 'commercial', label: 'Commercial', href: '/admin/commercial' },
  { id: 'operations', label: 'Operations', href: '/admin/operations' },
  { id: 'security', label: 'Security', href: '/admin/security' },
  { id: 'audit', label: 'Audit', href: '/admin/audit' },
] as const;

export type AdminSection = (typeof adminNavigationLinks)[number]['id'];

const topNavigation: readonly McpNexusNavItem[] = adminNavigationLinks.map((link) => ({
  id: link.id,
  label: link.label,
  href: link.href,
}));

const sidebarNavigation: readonly McpNexusNavItem[] = [
  ...adminNavigationLinks.map((link) => ({
    id: link.id,
    label: 'sidebarLabel' in link ? link.sidebarLabel : link.label,
    href: link.href,
  })),
  { id: 'account', label: 'Account', href: '/account', ariaLabel: 'Admin account' },
  { id: 'developer', label: 'Developer portal', href: '/developer', ariaLabel: 'Developer portal' },
  { id: 'customer', label: 'Customer portal', href: '/connectors', ariaLabel: 'Customer portal' },
];

const mobileNavigation: readonly McpNexusNavItem[] = [
  { id: 'registry', label: 'Dashboard', href: '/admin' },
  { id: 'providers', label: 'Providers', href: '/admin/providers' },
  { id: 'mcp-servers', label: 'MCP Servers', href: '/admin/mcp-servers' },
  { id: 'operations', label: 'Operations', href: '/admin/operations' },
  { id: 'audit', label: 'Audit', href: '/admin/audit' },
];

/** Full-page Pine Connect admin portal shell shared by admin access and registry views. */
export function AdminShell({
  activeSection = 'registry',
  children,
  currentUser,
  role,
}: AdminShellProps) {
  const displayName = currentUser?.displayName ?? currentUser?.email ?? 'Admin account';
  const profile = {
    displayName,
    ...(currentUser?.email === undefined ? {} : { email: currentUser.email }),
    ...(role === undefined || role === null ? {} : { roleLabel: role }),
    ...(currentUser?.roles === undefined ? {} : { roles: currentUser.roles }),
    securityHref: '/admin/security',
    signOutHref: '/account',
    extraActions: [{ label: 'Customer portal', href: '/connectors' }],
  };

  return (
    <McpNexusProductShell
      activeId={activeSection}
      brandHref="/admin"
      brandLabel="MCP Nexus Admin"
      mobileNavigation={mobileNavigation}
      mobileNavigationLabel="Admin mobile navigation"
      navigation={topNavigation}
      profile={profile}
      sidebarNavigation={sidebarNavigation}
      sidebarNavigationLabel="Admin management links"
      sidebarTitle="Management"
      topActions={
        <>
          {role === undefined || role === null ? null : <MnChip tone="accent">{role}</MnChip>}
          {currentUser?.email === undefined ? null : <MnChip>{currentUser.email}</MnChip>}
        </>
      }
      topNavigationLabel="Admin sections"
      variant="admin"
      workspaceLabel="Admin registry workspace"
    >
      {children}
    </McpNexusProductShell>
  );
}
