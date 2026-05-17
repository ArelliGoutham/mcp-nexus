import type { ReactNode } from 'react';
import {
  McpNexusProductShell,
  type McpNexusNavItem,
} from '../mcp-nexus/product-shell.js';
import { MnChip } from '../mcp-nexus/primitives.js';
import type { AdminSessionResponse } from '../../lib/admin-api-client.js';
import { buildAdminNavigationGroups } from './admin-view-model.js';

interface AdminShellProps {
  readonly adminAccess?: AdminSessionResponse['adminAccess'];
  readonly children: ReactNode;
  readonly currentUser?: AdminSessionResponse['user'];
  readonly role?: string | null;
  readonly activeSection?: AdminSection;
}

export type AdminSection =
  | 'registry'
  | 'providers'
  | 'mcp-servers'
  | 'tool-policy'
  | 'organization-policy'
  | 'marketplace'
  | 'commercial'
  | 'operations'
  | 'security'
  | 'audit';

/** Full-page Pine Connect admin portal shell shared by admin access and registry views. */
export function AdminShell({
  activeSection = 'registry',
  adminAccess,
  children,
  currentUser,
  role,
}: AdminShellProps) {
  const session =
    adminAccess === undefined
      ? null
      : {
          authenticated: true as const,
          user: currentUser ?? { roles: [] },
          adminAccess,
        };
  const navigationGroups = buildAdminNavigationGroups(session, activeSection);
  const navigationItems = navigationGroups.flatMap((group) => group.items);
  const topNavigation: readonly McpNexusNavItem[] = navigationItems
    .filter((item) => item.id !== 'account' && item.id !== 'developer' && item.id !== 'customer')
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: item.href,
    }));
  const sidebarNavigation: readonly McpNexusNavItem[] = navigationGroups.flatMap((group) =>
    group.items.map((item) => ({
      id: item.id,
      label: item.label,
      href: item.href,
      groupLabel: group.label,
      ...(item.disabledReason === undefined ? {} : { disabledReason: item.disabledReason }),
      ...(item.id === 'account' ? { ariaLabel: 'Admin account' } : {}),
      ...(item.id === 'developer' ? { ariaLabel: 'Developer portal' } : {}),
      ...(item.id === 'customer' ? { ariaLabel: 'Customer portal' } : {}),
    })),
  );
  const mobileNavigation: readonly McpNexusNavItem[] = navigationItems
    .filter((item) => item.mobilePriority)
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: item.href,
    }));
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
      sidebarTitle="MCP Nexus Admin"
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
