import Markdoc from '@markdoc/markdoc';
import React from 'react';
import type { DocsPage } from '../lib/docs-content';
import { markdocSchema } from '../lib/markdoc-schema';
import { markdocComponents } from './markdoc-components';

type ReactRendererOptions = NonNullable<Parameters<typeof Markdoc.renderers.react>[2]>;

export function MarkdocRenderer({ page }: { page: DocsPage }) {
  const ast = Markdoc.parse(page.source);
  const content = Markdoc.transform(ast, markdocSchema as unknown as Parameters<typeof Markdoc.transform>[1]);

  return (
    <>
      {Markdoc.renderers.react(content, React, {
        components: markdocComponents as unknown as ReactRendererOptions['components'],
      })}
    </>
  );
}
