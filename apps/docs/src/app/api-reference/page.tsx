import { notFound } from 'next/navigation';
import { DocsShell } from '../../components/docs-shell';
import { MarkdocRenderer } from '../../components/markdoc-renderer';
import { getContentPageByRoute } from '../../lib/docs-content';

export default function ApiReferencePage() {
  const page = getContentPageByRoute('/api-reference');
  if (!page) notFound();

  return (
    <DocsShell headings={page.headings}>
      <MarkdocRenderer page={page} />
    </DocsShell>
  );
}
