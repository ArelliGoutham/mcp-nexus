import type { ReactNode } from 'react';
import {
  McpNexusProductShell,
  type McpNexusNavItem,
} from './mcp-nexus/product-shell.js';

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

const topNavigation: readonly McpNexusNavItem[] = [
  { id: 'connectors', label: 'Connectors', href: '/connectors' },
  { id: 'marketplace', label: 'Marketplace', href: '/marketplace' },
  { id: 'permissions', label: 'Permissions', href: '/permissions' },
  { id: 'activity', label: 'Activity', href: '/activity' },
  { id: 'account', label: 'Account', href: '/account' },
];

const sidebarNavigation: readonly McpNexusNavItem[] = [
  {
    id: 'connectors',
    label: 'Connectors',
    href: '/connectors',
    ariaLabel: 'Workspace connector catalog',
  },
  {
    id: 'connected',
    label: 'Connected',
    href: '/connected',
    ariaLabel: 'Workspace connected connectors',
  },
  {
    id: 'marketplace',
    label: 'Marketplace',
    href: '/marketplace',
    ariaLabel: 'Workspace Marketplace',
  },
  {
    id: 'permissions',
    label: 'Permissions',
    href: '/permissions',
    ariaLabel: 'Workspace permissions',
  },
  {
    id: 'activity',
    label: 'Activity',
    href: '/activity',
    ariaLabel: 'Workspace activity',
  },
  {
    id: 'account',
    label: 'Account',
    href: '/account',
    ariaLabel: 'Workspace account',
  },
  {
    id: 'developer',
    label: 'Developer Portal',
    href: '/developer',
    ariaLabel: 'Workspace developer portal',
  },
  {
    id: 'admin',
    label: 'Admin Dashboard',
    href: '/admin',
    ariaLabel: 'Workspace admin dashboard',
  },
];

const mobileNavigation: readonly McpNexusNavItem[] = [
  { id: 'connectors', label: 'Connectors', href: '/connectors' },
  { id: 'marketplace', label: 'Marketplace', href: '/marketplace' },
  { id: 'permissions', label: 'Permissions', href: '/permissions' },
  { id: 'activity', label: 'Activity', href: '/activity' },
  { id: 'account', label: 'Account', href: '/account' },
];

/**
 * Shared full-bleed shell for customer-facing Pine Connect portal routes.
 */
export function UserPortalShell({
  activeSection = 'connectors',
  currentUser,
  children,
}: UserPortalShellProps) {
  const displayName = currentUser?.displayName ?? currentUser?.email ?? 'Account';
  const profile = {
    displayName,
    ...(currentUser?.email === undefined ? {} : { email: currentUser.email }),
    ...(currentUser?.roles === undefined ? {} : { roles: currentUser.roles }),
    securityHref: '/account#security',
    signOutHref: '/account',
  };

  return (
    <McpNexusProductShell
      activeId={activeSection}
      brandHref="/connectors"
      brandLabel="MCP Nexus"
      mobileNavigation={mobileNavigation}
      mobileNavigationLabel="Customer mobile navigation"
      navigation={topNavigation}
      profile={profile}
      sidebarNavigation={sidebarNavigation}
      sidebarNavigationLabel="Workspace"
      sidebarTitle="Workspace"
      topNavigationLabel="Customer sections"
      variant="customer"
      workspaceLabel="Connector workspace"
    >
      {children}
    </McpNexusProductShell>
  );
}
