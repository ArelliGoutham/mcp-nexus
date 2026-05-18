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
            <span className="mn-product-brand-mark" aria-hidden="true">
              PC
            </span>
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
                  <a href={accountHref} onClick={() => setProfileMenuOpen(false)} role="menuitem">
                    View profile
                  </a>
                  <a
                    href={profile.securityHref}
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    Security
                  </a>
                  {(profile.extraActions ?? []).map((action) => (
                    <a
                      href={action.href}
                      key={action.href}
                      onClick={() => setProfileMenuOpen(false)}
                      role="menuitem"
                    >
                      {action.label}
                    </a>
                  ))}
                  <button onClick={handleThemeToggle} role="menuitem" type="button">
                    {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  </button>
                  <a href={signOutHref} onClick={() => setProfileMenuOpen(false)} role="menuitem">
                    Sign out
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
