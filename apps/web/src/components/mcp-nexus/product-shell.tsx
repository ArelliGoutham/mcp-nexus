'use client';

import { Fragment, type ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { MnAvatar, MnChip, MnMobileBottomNav, MnTabs } from './primitives.js';

const THEME_STORAGE_KEY = 'pine-connect-theme';

type McpNexusTheme = 'light' | 'dark';

export interface McpNexusNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly ariaLabel?: string;
  readonly dataLabel?: string;
  readonly disabledReason?: string;
  readonly groupLabel?: string;
  readonly icon?: ReactNode;
}

export interface McpNexusProfileAction {
  readonly label: string;
  readonly href: string;
}

export interface McpNexusProfile {
  readonly displayName?: string;
  readonly email?: string;
  readonly roleLabel?: string | null;
  readonly roles?: readonly string[];
  readonly accountHref?: string;
  readonly securityHref: string;
  readonly signOutHref?: string;
  readonly extraActions?: readonly McpNexusProfileAction[];
}

export interface McpNexusProductShellProps {
  readonly activeId: string;
  readonly brandHref: string;
  readonly brandLabel: string;
  readonly children: ReactNode;
  readonly mobileNavigation: readonly McpNexusNavItem[];
  readonly mobileNavigationLabel: string;
  readonly navigation: readonly McpNexusNavItem[];
  readonly profile?: McpNexusProfile;
  readonly sidebarNavigation: readonly McpNexusNavItem[];
  readonly sidebarNavigationLabel: string;
  readonly sidebarTitle: string;
  readonly topActions?: ReactNode;
  readonly topNavigationLabel: string;
  readonly variant?: 'admin' | 'customer' | 'developer';
  readonly workspaceLabel: string;
}

export function McpNexusThemeScript() {
  const script = `
try {
  var theme = window.localStorage.getItem('${THEME_STORAGE_KEY}');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  document.documentElement.dataset.theme = theme;
} catch (_) {}
`;

  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

export function McpNexusProductShell({
  activeId,
  brandHref,
  brandLabel,
  children,
  mobileNavigation,
  mobileNavigationLabel,
  navigation,
  profile,
  sidebarNavigation,
  sidebarNavigationLabel,
  sidebarTitle,
  topActions,
  topNavigationLabel,
  variant = 'customer',
  workspaceLabel,
}: McpNexusProductShellProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<McpNexusTheme>('light');
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const profileName = profile?.displayName ?? profile?.email ?? 'Account';
  const profileEmail = profile?.email ?? profile?.displayName ?? 'Not signed in';
  const accountHref = profile?.accountHref ?? '/account';
  const signOutHref = profile?.signOutHref ?? accountHref;
  const sidebarNavigationIds = new Set(sidebarNavigation.map((item) => item.id));
  const sidebarNavigationHrefs = new Set(sidebarNavigation.map((item) => item.href));
  const uniqueTopNavigation = navigation.filter(
    (item) => !sidebarNavigationIds.has(item.id) && !sidebarNavigationHrefs.has(item.href),
  );

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const nextTheme = resolveInitialTheme(storedTheme);

    applyTheme(nextTheme);
    setTheme(nextTheme);
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;

    function handlePointerDown(event: MouseEvent): void {
      if (
        profileMenuRef.current !== null &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  function handleThemeToggle(): void {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    applyTheme(nextTheme);
    setTheme(nextTheme);
    setProfileMenuOpen(false);
  }

  return (
    <div className={`mn-product-shell mn-product-shell-${variant}`}>
      <header className="mn-product-topbar" role="banner">
        <h1 className="mn-product-brand-heading">
          <a className="mn-product-brand" href={brandHref}>
            <McpNexusBrandIcon />
            <span>{brandLabel}</span>
          </a>
        </h1>
        {uniqueTopNavigation.length === 0 ? null : (
          <MnTabs
            activeId={activeId}
            ariaLabel={topNavigationLabel}
            items={uniqueTopNavigation.map((item) => ({
              href: item.href,
              icon: item.icon,
              id: item.id,
              label: item.label,
            }))}
          />
        )}
        <div className="mn-product-top-actions" aria-label={`${brandLabel} session tools`}>
          {topActions}
          {profile === undefined ? null : (
            <div className="mn-profile" ref={profileMenuRef}>
              <button
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label={`Open profile menu for ${profileName}`}
                className="mn-profile-button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                type="button"
              >
                <MnAvatar name={profileName} size="sm" />
                <span className="mn-profile-button-label">{profileName}</span>
              </button>
              {profileMenuOpen ? (
                <div aria-label="Profile actions" className="mn-profile-menu" role="menu">
                  <div className="mn-profile-menu-header">
                    <MnAvatar name={profileName} />
                    <div>
                      <strong>{profileName}</strong>
                      <span>{profileEmail}</span>
                    </div>
                  </div>
                  {profile.roleLabel === undefined || profile.roleLabel === null ? null : (
                    <MnChip tone="accent">{profile.roleLabel}</MnChip>
                  )}
                  <a
                    className="mn-profile-menu-item"
                    href={accountHref}
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <ProfileMenuIcon path="profile" />
                    <span className="mn-profile-menu-item-label">View profile</span>
                  </a>
                  <a
                    className="mn-profile-menu-item"
                    href={profile.securityHref}
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <ProfileMenuIcon path="security" />
                    <span className="mn-profile-menu-item-label">Security</span>
                  </a>
                  {(profile.extraActions ?? []).map((action) => (
                    <a
                      className="mn-profile-menu-item"
                      href={action.href}
                      key={action.href}
                      onClick={() => setProfileMenuOpen(false)}
                      role="menuitem"
                    >
                      <ProfileMenuIcon path="link" />
                      <span className="mn-profile-menu-item-label">{action.label}</span>
                    </a>
                  ))}
                  <button
                    className="mn-profile-menu-item"
                    onClick={handleThemeToggle}
                    role="menuitem"
                    type="button"
                  >
                    <span className="mn-profile-menu-item-label">
                      {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                    </span>
                    <span className="mn-theme-switch" aria-hidden="true">
                      <span
                        className={
                          theme === 'dark'
                            ? 'mn-theme-switch-thumb mn-theme-switch-thumb-on'
                            : 'mn-theme-switch-thumb'
                        }
                      />
                    </span>
                  </button>
                  <a
                    className="mn-profile-menu-item"
                    href={signOutHref}
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <ProfileMenuIcon path="signout" />
                    <span className="mn-profile-menu-item-label">Sign out</span>
                  </a>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </header>
      <main className="mn-product-body">
        <aside className="mn-product-sidebar" aria-label={sidebarNavigationLabel}>
          <nav className="mn-product-sidebar-panel" aria-label={sidebarNavigationLabel}>
            <span className="mn-product-sidebar-title">{sidebarTitle}</span>
            {sidebarNavigation.map((item, index) => {
              const previousItem = sidebarNavigation[index - 1];
              const showGroupLabel =
                item.groupLabel !== undefined && item.groupLabel !== previousItem?.groupLabel;

              return (
                <Fragment key={item.id}>
                  {showGroupLabel ? (
                    <span className="mn-product-sidebar-group-label">{item.groupLabel}</span>
                  ) : null}
                  <a
                    aria-current={item.id === activeId ? 'page' : undefined}
                    aria-label={item.ariaLabel}
                    className={
                      item.id === activeId
                        ? 'mn-product-sidebar-link mn-product-sidebar-link-active'
                        : 'mn-product-sidebar-link'
                    }
                    data-label={item.dataLabel ?? item.label}
                    href={item.href}
                  >
                    <span>{item.label}</span>
                    {item.disabledReason === undefined ? null : (
                      <span className="mn-product-sidebar-link-helper">
                        {item.disabledReason}
                      </span>
                    )}
                  </a>
                </Fragment>
              );
            })}
          </nav>
        </aside>
        <section className="mn-product-workspace" aria-label={workspaceLabel}>
          {children}
        </section>
      </main>
      <MnMobileBottomNav
        activeId={activeId}
        ariaLabel={mobileNavigationLabel}
        items={mobileNavigation.map((item) => ({
          href: item.href,
          icon: item.icon,
          id: item.id,
          label: item.label,
        }))}
      />
    </div>
  );
}

function applyTheme(theme: McpNexusTheme): void {
  document.documentElement.dataset.theme = theme;
}

function McpNexusBrandIcon() {
  return (
    <span className="mn-product-brand-mark" aria-hidden="true">
      <svg
        className="mn-product-brand-icon"
        focusable="false"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="5" y="3" width="6" height="6" rx="1.2" />
        <rect x="13" y="3" width="6" height="6" rx="1.2" />
        <rect x="9" y="9" width="6" height="6" rx="1.2" />
        <rect x="5" y="15" width="6" height="6" rx="1.2" />
        <rect x="13" y="15" width="6" height="6" rx="1.2" />
      </svg>
    </span>
  );
}

function ProfileMenuIcon({ path }: { readonly path: 'link' | 'profile' | 'security' | 'signout' }) {
  const pathData = {
    link: 'M8.5 12.5 6 15a3 3 0 0 1-4.2-4.2l3-3A3 3 0 0 1 9 7.7M7 13.3a3 3 0 0 0 4.2-.1l3-3A3 3 0 0 0 10 6l-2.5 2.5',
    profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
    security: 'M12 21s7-3.5 7-10V5l-7-3-7 3v6c0 6.5 7 10 7 10Zm-2.5-9 1.7 1.7 3.8-4',
    signout: 'M10 17l5-5-5-5M15 12H3M21 3v18h-8',
  } as const;

  return (
    <span className="mn-profile-menu-icon" aria-hidden="true">
      <svg focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <path d={pathData[path]} />
      </svg>
    </span>
  );
}

function resolveInitialTheme(storedTheme: string | null): McpNexusTheme {
  if (storedTheme === 'light' || storedTheme === 'dark') {
    return storedTheme;
  }

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }

  return 'light';
}
