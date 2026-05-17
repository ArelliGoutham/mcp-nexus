import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const docsRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const shellPath = join(docsRoot, 'src/components/docs-shell.tsx');
const tocPath = join(docsRoot, 'src/components/docs-toc.tsx');
const navigationPath = join(docsRoot, 'src/lib/docs-navigation.ts');
const cssPath = join(docsRoot, 'src/styles/docs.css');

for (const filePath of [shellPath, navigationPath]) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing docs shell file: ${filePath}`);
  }
}

const { docsNavigation, topNavigationItems } = await tsImport('../src/lib/docs-navigation.ts', import.meta.url);
const source = `${readFileSync(shellPath, 'utf8')}\n${readFileSync(tocPath, 'utf8')}\n${readFileSync(
  navigationPath,
  'utf8',
)}\n${readFileSync(cssPath, 'utf8')}`;
const requiredLabels = [
  'MCP Nexus',
  'Docs',
  'API Reference',
  'SDKs',
  'Changelog',
  'Start',
  'Connectors',
  'Auth',
  'Admin',
  'On this page',
];

for (const label of requiredLabels) {
  if (!source.includes(label)) {
    throw new Error(`Docs shell is missing required label: ${label}`);
  }
}

if (!topNavigationItems.some((item) => item.href === '/docs')) {
  throw new Error('Top navigation must include /docs.');
}

for (const group of docsNavigation) {
  for (const item of group.items) {
    if (!item.href.startsWith('/')) {
      throw new Error(`Navigation href must be relative: ${item.href}`);
    }
  }
}

if (!source.includes('details') || !source.includes('summary')) {
  throw new Error('Mobile On this page accordion must use static details/summary markup.');
}

console.log('Docs shell check passed.');
