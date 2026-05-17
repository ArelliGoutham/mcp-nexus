import { tsImport } from 'tsx/esm/api';

const { checkDocsLinks, checkLinksInSource } = await tsImport('../src/lib/link-check.ts', import.meta.url);

const fixtureErrors = checkLinksInSource(
  `---
title: Fixture
description: Bad links fixture.
section: start
audience: developer
---

[Missing page](/docs/does-not-exist)
[Bad local URL](http://localhost:3002/docs)
`,
  'bad-links.fixture.mdoc',
);

if (!fixtureErrors.some((error) => error.includes('/docs/does-not-exist'))) {
  throw new Error('Link checker fixture did not catch missing internal page.');
}
if (!fixtureErrors.some((error) => error.includes('localhost'))) {
  throw new Error('Link checker fixture did not catch hardcoded local URL.');
}

const errors = checkDocsLinks();
if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}

console.log('Docs link check passed.');
