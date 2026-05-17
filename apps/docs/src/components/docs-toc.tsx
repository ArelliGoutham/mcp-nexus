import type { DocsHeading } from '../lib/docs-content';

export function DocsToc({ headings }: { headings: readonly DocsHeading[] }) {
  if (headings.length === 0) {
    return (
      <nav className="docs-toc" aria-label="On this page">
        <p>On this page</p>
        <span className="docs-toc-empty">Overview</span>
      </nav>
    );
  }

  return (
    <nav className="docs-toc" aria-label="On this page">
      <p>On this page</p>
      {headings.map((heading) => (
        <a key={heading.id} className={`docs-toc-depth-${heading.depth}`} href={`#${heading.id}`}>
          {heading.text}
        </a>
      ))}
    </nav>
  );
}

export function MobileDocsToc({ headings }: { headings: readonly DocsHeading[] }) {
  return (
    <details className="docs-mobile-toc">
      <summary>On this page</summary>
      <DocsToc headings={headings} />
    </details>
  );
}
