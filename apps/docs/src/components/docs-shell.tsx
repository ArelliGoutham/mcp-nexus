import Link from 'next/link';
import type { ReactNode } from 'react';
import { docsNavigation, topNavigationItems } from '../lib/docs-navigation';
import type { DocsHeading } from '../lib/docs-content';
import { DocsToc, MobileDocsToc } from './docs-toc';

export function DocsShell({
  children,
  headings,
}: {
  children: ReactNode;
  headings: readonly DocsHeading[];
}) {
  return (
    <div className="docs-app">
      <header className="docs-topbar">
        <Link className="docs-brand" href="/docs">
          <DocsBrandIcon />
          <span>MCP Nexus</span>
        </Link>
        <nav className="docs-topnav" aria-label="Primary documentation navigation">
          {topNavigationItems.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
        <details className="docs-mobile-menu">
          <summary>Menu</summary>
          <nav aria-label="Mobile documentation navigation">
            {topNavigationItems.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
        </details>
        <form className="docs-search" role="search">
          <label className="docs-sr-only" htmlFor="docs-search-input">
            Search connectors
          </label>
          <input id="docs-search-input" placeholder="Search connectors" type="search" />
        </form>
        <div className="docs-top-actions" aria-label="Documentation actions">
          <button className="docs-action-button docs-action-secondary" type="button">
            <span aria-hidden="true">▣</span>
            Copy install
          </button>
          <Link className="docs-action-button docs-action-primary" href="/api-reference">
            Try API
          </Link>
        </div>
      </header>

      <section className="docs-page-header" aria-labelledby="docs-page-title">
        <p className="docs-eyebrow">Docs and SDKs</p>
        <div>
          <h1 id="docs-page-title">Build secure connector access</h1>
          <p>Task-based docs with an integrated API reference panel.</p>
        </div>
        <div className="docs-page-actions" aria-label="Documentation quick actions">
          <Link href="/docs/start/local-setup">Copy install</Link>
          <Link href="/api-reference">Try API</Link>
        </div>
      </section>

      <div className="docs-shell">
        <aside className="docs-nav" aria-label="Documentation sections">
          {docsNavigation.map((group) => (
            <section key={group.label} className="docs-nav-group">
              <p>{group.label}</p>
              {group.items.map((item) => (
                <Link className="doc-link" key={item.href} href={item.href}>
                  {item.label}
                </Link>
              ))}
            </section>
          ))}
        </aside>
        <main className="doc-content docs-main">
          <MobileDocsToc headings={headings} />
          <article className="docs-article">{children}</article>
        </main>
        <aside className="api-panel docs-right-rail" aria-label="On this page">
          <DocsToc headings={headings} />
        </aside>
      </div>
    </div>
  );
}

function DocsBrandIcon() {
  return (
    <span className="docs-brand-mark" aria-hidden="true">
      <svg
        className="docs-brand-icon"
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
