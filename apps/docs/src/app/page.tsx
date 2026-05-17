import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="docs-minimal">
      <p className="docs-eyebrow">MCP Nexus</p>
      <h1>Docs platform migration</h1>
      <p>
        The Slice 57 Next.js and Markdoc foundation is active. Authored documentation routes are
        added in the next migration tasks.
      </p>
      <Link href="/docs">Open docs</Link>
    </main>
  );
}
