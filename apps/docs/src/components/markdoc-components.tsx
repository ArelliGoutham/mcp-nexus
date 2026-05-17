import Link from 'next/link';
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
};
