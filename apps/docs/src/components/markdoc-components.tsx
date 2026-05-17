import Link from 'next/link';
import { headingIdFromChildren } from '../lib/docs-heading-ids';
import type { ReactNode } from 'react';

type ChildrenProps = {
  children?: ReactNode;
};

export type CalloutTone = 'note' | 'tip' | 'warning' | 'danger';

export function Callout({ tone = 'note', children }: ChildrenProps & { tone?: CalloutTone }) {
  return (
    <aside className={`mdoc-callout mdoc-callout-${tone}`} role={tone === 'danger' ? 'alert' : 'note'}>
      {children}
    </aside>
  );
}

export function Tabs({ children }: ChildrenProps) {
  return <div className="mdoc-tabs">{children}</div>;
}

export function Tab({ label, children }: ChildrenProps & { label: string }) {
  return (
    <section className="mdoc-tab" aria-label={label}>
      <p className="mdoc-tab-label">{label}</p>
      {children}
    </section>
  );
}

export function SdkInstall({
  manager,
  package: packageName,
}: {
  manager: 'npm' | 'pnpm' | 'yarn';
  package: string;
}) {
  const command = manager === 'yarn' ? `yarn add ${packageName}` : `${manager} add ${packageName}`;

  return (
    <pre className="mdoc-code">
      <code>{command}</code>
    </pre>
  );
}

export function SecurityNote({ children }: ChildrenProps) {
  return (
    <aside className="mdoc-security-note" role="note">
      <strong>Security note</strong>
      {children}
    </aside>
  );
}

export function ApiLink({ href, label }: { href: string; label: string }) {
  return (
    <Link className="mdoc-api-link" href={href}>
      {label}
    </Link>
  );
}

export function ReleaseEvidence({ phase, status }: { phase: string; status: string }) {
  return (
    <aside className="mdoc-release-evidence" role="note">
      <strong>Phase {phase} evidence</strong>
      <span>{status}</span>
    </aside>
  );
}

export function Audience({ type }: { type: string }) {
  return <span className="mdoc-audience">{type}</span>;
}

export function Fence({ language, children }: ChildrenProps & { language?: string }) {
  return (
    <pre className="mdoc-code" data-language={language}>
      <code>{children}</code>
    </pre>
  );
}

export function Heading({
  level = 2,
  id,
  children,
}: ChildrenProps & { level?: 1 | 2 | 3 | 4 | 5 | 6; id?: string }) {
  const headingId = id ?? headingIdFromChildren(children);
  if (level === 1) return <h1 id={headingId}>{children}</h1>;
  if (level === 3) return <h3 id={headingId}>{children}</h3>;
  if (level === 4) return <h4 id={headingId}>{children}</h4>;
  if (level === 5) return <h5 id={headingId}>{children}</h5>;
  if (level === 6) return <h6 id={headingId}>{children}</h6>;
  return <h2 id={headingId}>{children}</h2>;
}

export function MarkdocLink({ href, children }: ChildrenProps & { href: string }) {
  if (href.startsWith('/')) {
    return <Link href={href}>{children}</Link>;
  }
  return <a href={href}>{children}</a>;
}

export const markdocComponents = {
  Callout,
  Tabs,
  Tab,
  SdkInstall,
  SecurityNote,
  ApiLink,
  ReleaseEvidence,
  Audience,
  Fence,
  Heading,
  Link: MarkdocLink,
};
