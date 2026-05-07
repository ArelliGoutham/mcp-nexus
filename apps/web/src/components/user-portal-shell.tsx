/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from 'react';

export function UserPortalShell({ children }: { readonly children: ReactNode }) {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <h1>Pine Connect</h1>
        <nav>
          <a href="/connectors">Connectors</a>
          <a href="/auth/pine-connect">Account</a>
        </nav>
      </aside>
      <section className="workspace" aria-label="Connector workspace">
        {children}
      </section>
    </main>
  );
}
