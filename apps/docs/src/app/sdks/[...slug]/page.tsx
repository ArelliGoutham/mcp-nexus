import { notFound } from 'next/navigation';
import { DocsShell } from '../../../components/docs-shell';
import { MarkdocRenderer } from '../../../components/markdoc-renderer';
import { getAllDocsPages, getContentPageByRoute } from '../../../lib/docs-content';

export function generateStaticParams() {
  return getAllDocsPages()
    .filter((page) => page.route.startsWith('/sdks/'))
    .map((page) => ({ slug: page.route.replace('/sdks/', '').split('/') }));
}

export default async function SdkGuidePage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = getContentPageByRoute(`/sdks/${slug.join('/')}`);
  if (!page) notFound();

  return (
    <DocsShell headings={page.headings}>
      <MarkdocRenderer page={page} />
    </DocsShell>
  );
}
