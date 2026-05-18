import type { ReactNode } from 'react';
import { McpNexusProductShell, type McpNexusNavItem } from '../mcp-nexus/product-shell.js';
import { MnChip } from '../mcp-nexus/primitives.js';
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

const topNavigation: readonly McpNexusNavItem[] = developerNavigationLinks.map((link) => ({
  id: link.key,
  label: link.label,
  href: link.href,
}));

const baseSidebarNavigation: readonly McpNexusNavItem[] = developerNavigationLinks.map((link) => ({
  id: link.key,
  label: link.label,
  href: link.href,
  groupLabel: link.key === 'overview' ? 'Portal' : 'Workspace',
}));

const mobileNavigation: readonly McpNexusNavItem[] = developerNavigationLinks
  .filter((link) => link.key !== 'analytics' && link.key !== 'marketplace')
  .map((link) => ({
    id: link.key,
    label: link.label,
    href: link.href,
  }));

interface DeveloperShellProps {
  readonly activeSection?: DeveloperSection;
  readonly currentUser?: DeveloperSessionUser | undefined;
  readonly children: ReactNode;
}

/** Full-page MCP Nexus developer portal shell. */
export function DeveloperShell({
  activeSection = 'overview',
  currentUser,
  children,
}: DeveloperShellProps) {
  const displayName = currentUser?.displayName ?? currentUser?.email ?? 'Developer account';
  const canViewAdmin = currentUser?.roles.some(isPineAdminRole) ?? false;
  const sidebarNavigation: readonly McpNexusNavItem[] = [
    ...baseSidebarNavigation,
    {
      id: 'customer',
      label: 'Customer portal',
      href: '/connectors',
      ariaLabel: 'Developer customer portal',
      groupLabel: 'Switch',
    },
    ...(canViewAdmin
      ? [
          {
            id: 'admin',
            label: 'Admin dashboard',
            href: '/admin',
            ariaLabel: 'Developer admin dashboard',
            groupLabel: 'Switch',
          },
        ]
      : []),
  ];
  const profile = {
    displayName,
    ...(currentUser?.email === undefined ? {} : { email: currentUser.email }),
    ...(currentUser?.roles === undefined ? {} : { roles: currentUser.roles }),
    securityHref: '/developer/account#security',
    signOutHref: '/account',
    extraActions: [
      { label: 'Customer portal', href: '/connectors' },
      ...(canViewAdmin ? [{ label: 'Admin dashboard', href: '/admin' }] : []),
    ],
  };

  return (
    <McpNexusProductShell
      activeId={activeSection}
      brandHref="/developer"
      brandLabel="MCP Nexus Developer"
      mobileNavigation={mobileNavigation}
      mobileNavigationLabel="Developer mobile navigation"
      navigation={topNavigation}
      profile={profile}
      sidebarNavigation={sidebarNavigation}
      sidebarNavigationLabel="Developer workspace links"
      sidebarTitle="MCP Nexus Developer"
      topActions={<MnChip>Provider workspace</MnChip>}
      topNavigationLabel="Developer sections"
      variant="developer"
      workspaceLabel="Developer onboarding workspace"
    >
      {children}
    </McpNexusProductShell>
  );
}

function isPineAdminRole(role: string): boolean {
  return role === 'pine_admin' || role === 'pine_security_admin' || role === 'pine_readonly_admin';
}
