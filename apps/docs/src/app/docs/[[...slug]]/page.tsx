import { notFound } from 'next/navigation';
import { DocsShell } from '../../../components/docs-shell';
import { MarkdocRenderer } from '../../../components/markdoc-renderer';
import { getAllDocsPages, getDocsPageBySlug } from '../../../lib/docs-content';

export function generateStaticParams() {
  return getAllDocsPages()
    .filter((page) => page.route.startsWith('/docs'))
    .map((page) => ({ slug: page.slug }));
}

export default async function DocsPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const page = getDocsPageBySlug(slug ?? []);
  if (!page) notFound();

  return (
    <DocsShell headings={page.headings}>
      <MarkdocRenderer page={page} />
    </DocsShell>
  );
}
