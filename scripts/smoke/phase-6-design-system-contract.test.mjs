import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const requiredTokenNames = [
  '--mn-bg',
  '--mn-surface',
  '--mn-text',
  '--mn-text-muted',
  '--mn-border',
  '--mn-accent',
  '--mn-focus',
  '--mn-shadow-sm',
  '--mn-font-sans',
  '--mn-space-4',
  '--mn-radius-md',
  '--mn-motion-fast',
  '--mn-z-drawer',
];

const requiredPrimitiveExports = [
  'MnButton',
  'MnIconButton',
  'MnAvatar',
  'MnChip',
  'MnTabs',
  'MnPanel',
  'MnField',
  'MnTable',
  'MnToast',
  'MnDrawer',
  'MnMobileBottomNav',
];

async function read(path) {
  return fs.readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

test('MCP Nexus token CSS defines required semantic tokens and dark mode', async () => {
  const css = await read('apps/web/src/styles/mcp-nexus-tokens.css');

  for (const tokenName of requiredTokenNames) {
    assert.match(css, new RegExp(`${tokenName}\\s*:`, 'u'));
  }

  assert.match(css, /\[data-theme=['"]dark['"]\]/u);
  assert.doesNotMatch(css, /#d0f255|#c2e84a|--pc-accent/u);
});

test('MCP Nexus primitive CSS uses only the new token namespace for new classes', async () => {
  const css = await read('apps/web/src/styles/mcp-nexus-primitives.css');

  assert.match(css, /\.mn-button/u);
  assert.match(css, /\.mn-chip/u);
  assert.match(css, /\.mn-mobile-bottom-nav/u);
  assert.match(css, /var\(--mn-/u);
  assert.doesNotMatch(css, /var\(--pc-/u);
});

test('MCP Nexus primitive exports are present', async () => {
  const source = await read('apps/web/src/components/mcp-nexus/primitives.tsx');
  const index = await read('apps/web/src/components/mcp-nexus/index.ts');

  for (const exportName of requiredPrimitiveExports) {
    assert.match(source, new RegExp(`export function ${exportName}\\b`, 'u'));
  }

  assert.match(index, /export \* from '\.\/primitives\.js';/u);
});

test('globals imports token and primitive CSS before legacy styles can consume them', async () => {
  const globals = await read('apps/web/src/app/globals.css');

  assert.match(globals, /@import '\.\.\/styles\/mcp-nexus-tokens\.css';/u);
  assert.match(globals, /@import '\.\.\/styles\/mcp-nexus-primitives\.css';/u);
});

test('Phase 6 visual QA checklist covers required states', async () => {
  const checklist = await read('docs/design/phase-6-visual-qa-checklist.md');

  assert.match(checklist, /mcp-nexus-design-prototype\.html/u);
  assert.match(checklist, /320/u);
  assert.match(checklist, /430/u);
  assert.match(checklist, /1200/u);
  assert.match(checklist, /Light theme/u);
  assert.match(checklist, /Dark theme/u);
  assert.match(checklist, /Focus visibility/u);
  assert.match(checklist, /No-secrets/u);
});

test('package.json exposes the Phase 6 design system smoke script', async () => {
  const packageJson = JSON.parse(await read('package.json'));

  assert.equal(
    packageJson.scripts['smoke:phase6:design-system'],
    'node scripts/smoke/phase-6-design-system-contract.test.mjs',
  );
});
