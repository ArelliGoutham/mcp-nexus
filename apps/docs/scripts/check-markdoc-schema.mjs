import { tsImport } from 'tsx/esm/api';

const { markdocSchema, validateMarkdocSource } = await tsImport(
  '../src/lib/markdoc-schema.ts',
  import.meta.url,
);

const requiredTags = [
  'callout',
  'tabs',
  'tab',
  'sdk-install',
  'security-note',
  'api-link',
  'release-evidence',
  'audience',
];

for (const tag of requiredTags) {
  if (!markdocSchema.tags?.[tag]) {
    throw new Error(`Missing Markdoc tag schema: ${tag}`);
  }
}

const validFixture = `---
title: Fixture
description: Schema fixture.
section: start
audience: developer
---

{% callout tone="note" %}Static note.{% /callout %}
{% tabs %}
  {% tab label="pnpm" %}Use pnpm for workspace commands.{% /tab %}
{% /tabs %}
{% security-note %}Do not store provider tokens in browser storage.{% /security-note %}
{% sdk-install package="@mcp-nexus/client" manager="pnpm" /%}
{% api-link href="/api-reference" label="API Reference" /%}
{% release-evidence phase="6" status="local" /%}
{% audience type="developer" /%}

\`\`\`bash
echo "<access-token>"
\`\`\`
`;

const validErrors = validateMarkdocSource(validFixture, 'valid-fixture.mdoc');
if (validErrors.length > 0) {
  throw new Error(`Expected valid fixture to pass, got: ${validErrors.join('; ')}`);
}

const unsafeFixtures = [
  ['script tag', '<script>alert("x")</script>'],
  ['event handler', '<button onclick="alert(\\"x\\")">Run</button>'],
  [
    'bad api link',
    `---
title: Bad link
description: Bad link fixture.
section: api
audience: developer
---

{% api-link href="http://localhost:3000/api" label="Bad link" /%}`,
  ],
  [
    'bad frontmatter',
    `---
title:
description: x
section: invalid
audience: developer
---

Missing valid metadata.`,
  ],
];

for (const [name, source] of unsafeFixtures) {
  const errors = validateMarkdocSource(source, `${name}.mdoc`);
  if (errors.length === 0) {
    throw new Error(`Expected unsafe fixture to fail: ${name}`);
  }
}

console.log('Markdoc schema check passed.');
