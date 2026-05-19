import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';

globalThis.React = React;

const { getAllDocsPages, getDocsHeadings } = await tsImport('../src/lib/docs-content.ts', import.meta.url);
const { MarkdocRenderer } = await tsImport('../src/components/markdoc-renderer.tsx', import.meta.url);

const page = getAllDocsPages().find((entry) => entry.route === '/docs/connectors/provider-onboarding');
if (!page) {
  throw new Error('Missing representative docs page: /docs/connectors/provider-onboarding');
}

const heading = getDocsHeadings(page).find((entry) => entry.id === 'access-boundary');
if (!heading) {
  throw new Error('Representative TOC heading is missing: access-boundary');
}

const html = renderToStaticMarkup(React.createElement(MarkdocRenderer, { page }));
if (html.includes('id="$undefined"')) {
  throw new Error('Rendered docs headings must not contain id="$undefined".');
}

if (!html.includes(`id="${heading.id}"`)) {
  throw new Error(`Rendered docs content is missing TOC anchor target: ${heading.id}`);
}

for (const candidatePage of getAllDocsPages()) {
  const candidateHtml = renderToStaticMarkup(React.createElement(MarkdocRenderer, { page: candidatePage }));
  if (/<p>(?:(?!<\/p>).)*<(?:aside|section|div)\b/su.test(candidateHtml)) {
    throw new Error(
      `Rendered docs page ${candidatePage.route} nests a block Markdoc component inside a paragraph.`,
    );
  }

  const ids = [...candidateHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length > 0) {
    throw new Error(
      `Rendered docs page ${candidatePage.route} has duplicate heading IDs: ${duplicateIds.join(', ')}`,
    );
  }
}

console.log(`Docs heading anchor check passed for #${heading.id}.`);
