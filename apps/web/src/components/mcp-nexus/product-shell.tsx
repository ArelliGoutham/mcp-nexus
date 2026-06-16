'use client';

import { Fragment, type ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { MnAvatar, MnChip, MnMobileBottomNav, MnTabs } from './primitives.js';

const THEME_STORAGE_KEY = 'pine-connect-theme';

type McpNexusTheme = 'light' | 'dark';
type ProductShellIconName = 'link' | 'log-out' | 'moon' | 'shield' | 'sun' | 'user';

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
  const shouldRenderTopNavigation = uniqueTopNavigation.length > 0;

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
  }

  return (
    <div className={`mn-product-shell mn-product-shell-${variant}`}>
      <header
        className={
          shouldRenderTopNavigation
            ? 'mn-product-topbar'
            : 'mn-product-topbar mn-product-topbar-no-nav'
        }
        role="banner"
      >
        <h1 className="mn-product-brand-heading">
          <a className="mn-product-brand" href={brandHref}>
            <span className="mn-product-brand-mark" aria-hidden="true">
              <McpNexusBrandIcon />
            </span>
            <span>{brandLabel}</span>
          </a>
        </h1>
        {!shouldRenderTopNavigation ? null : (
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
                    <span className="mn-profile-menu-item-label">
                      <ProductShellIcon name="user" />
                      <span>View profile</span>
                    </span>
                  </a>
                  <a
                    href={profile.securityHref}
                    onClick={() => setProfileMenuOpen(false)}
                    role="menuitem"
                  >
                    <span className="mn-profile-menu-item-label">
                      <ProductShellIcon name="shield" />
                      <span>Security</span>
                    </span>
                  </a>
                  {(profile.extraActions ?? []).map((action) => (
                    <a
                      href={action.href}
                      key={action.href}
                      onClick={() => setProfileMenuOpen(false)}
                      role="menuitem"
                    >
                      <span className="mn-profile-menu-item-label">
                        <ProductShellIcon name="link" />
                        <span>{action.label}</span>
                      </span>
                    </a>
                  ))}
                  <button onClick={handleThemeToggle} role="menuitem" type="button">
                    <span className="mn-profile-menu-item-label">
                      <ProductShellIcon name={theme === 'dark' ? 'sun' : 'moon'} />
                      <span>
                        {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      </span>
                    </span>
                    <span className="mn-theme-switch" aria-hidden="true">
                      <span className="mn-theme-switch-track" />
                    </span>
                  </button>
                  <a href={signOutHref} onClick={() => setProfileMenuOpen(false)} role="menuitem">
                    <span className="mn-profile-menu-item-label">
                      <ProductShellIcon name="log-out" />
                      <span>Sign out</span>
                    </span>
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
                      <span className="mn-product-sidebar-link-helper">{item.disabledReason}</span>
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

function McpNexusBrandIcon() {
  return (
    <svg aria-hidden="true" className="mn-product-brand-icon" viewBox="0 0 24 24" fill="none">
      <path d="M8 4h4v4H8z" />
      <path d="M12 8h4v4h-4z" />
      <path d="M4 8h4v4H4z" />
      <path d="M8 12h4v4H8z" />
      <path d="M16 12h4v4h-4z" />
      <path d="M12 16h4v4h-4z" />
    </svg>
  );
}

function ProductShellIcon({ name }: { readonly name: ProductShellIconName }) {
  if (name === 'user') {
    return (
      <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
        <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5Z" />
      </svg>
    );
  }

  if (name === 'shield') {
    return (
      <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
        <path d="M12 3 5 6v5.1c0 4.3 2.8 8.3 7 9.9 4.2-1.6 7-5.6 7-9.9V6l-7-3Zm3.6 7.1-4.2 4.2-2-2 1.4-1.4.6.6 2.8-2.8 1.4 1.4Z" />
      </svg>
    );
  }

  if (name === 'link') {
    return (
      <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
        <path d="M10.6 13.4a1 1 0 0 1 0-1.4l1.4-1.4a1 1 0 0 1 1.4 1.4L12 13.4a1 1 0 0 1-1.4 0ZM8 17a4 4 0 0 1-2.8-6.8l2.5-2.5 1.4 1.4-2.5 2.5a2 2 0 1 0 2.8 2.8l2.5-2.5 1.4 1.4-2.5 2.5A4 4 0 0 1 8 17Zm8-10a4 4 0 0 1 2.8 6.8l-2.5 2.5-1.4-1.4 2.5-2.5a2 2 0 1 0-2.8-2.8l-2.5 2.5-1.4-1.4 2.5-2.5A4 4 0 0 1 16 7Z" />
      </svg>
    );
  }

  if (name === 'sun') {
    return (
      <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
        <path d="M12 7a5 5 0 1 0 5 5 5 5 0 0 0-5-5Zm0-4 1 2h-2l1-2Zm0 18-1-2h2l-1 2ZM3 12l2-1v2l-2-1Zm18 0-2 1v-2l2 1ZM5.6 4.2l2.1.7-1.4 1.4-.7-2.1Zm12.8 15.6-2.1-.7 1.4-1.4.7 2.1Zm1.4-14.2-.7 2.1-1.4-1.4 2.1-.7ZM4.2 18.4l2.1-.7 1.4 1.4-2.1.7Z" />
      </svg>
    );
  }

  if (name === 'moon') {
    return (
      <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
        <path d="M20 15.4A8 8 0 0 1 8.6 4a8.6 8.6 0 1 0 11.4 11.4Z" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="mn-profile-menu-icon" viewBox="0 0 24 24">
      <path d="M6 21h8v-2H6V5h8V3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2Zm9.6-5.4L19.2 12l-3.6-3.6-1.4 1.4 1.2 1.2H9v2h6.4l-1.2 1.2 1.4 1.4Z" />
    </svg>
  );
}
