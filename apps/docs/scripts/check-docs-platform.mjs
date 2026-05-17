import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const packageJson = JSON.parse(readFileSync(join(docsRoot, 'package.json'), 'utf8'));
const configPath = join(docsRoot, 'next.config.mjs');
const config = existsSync(configPath) ? readFileSync(configPath, 'utf8') : '';
const obsoleteFiles = [
  'docusaurus.config.ts',
  'sidebars.ts',
  'src/css/custom.css',
  'scripts/clean-generated-openapi-docs.mjs',
];

const expectedScripts = {
  dev: 'next dev --hostname 0.0.0.0 --port 3002',
  build: 'next build',
  serve: 'next start --hostname 0.0.0.0 --port 3002',
  typecheck: 'tsc -p tsconfig.json --noEmit',
  'check:routes': 'node scripts/check-docs-routes.mjs',
  'check:links': 'node scripts/check-docs-links.mjs',
  'check:secrets': 'node scripts/check-docs-secrets.mjs',
};

for (const [name, command] of Object.entries(expectedScripts)) {
  if (packageJson.scripts?.[name] !== command) {
    throw new Error(`docs ${name} script must be "${command}"`);
  }
}

for (const dependency of ['next', '@markdoc/next.js', '@markdoc/markdoc', 'react', 'react-dom']) {
  if (!packageJson.dependencies?.[dependency]) {
    throw new Error(`apps/docs is missing ${dependency}`);
  }
}

for (const forbidden of [
  '@docusaurus/core',
  '@docusaurus/preset-classic',
  '@docusaurus/theme-common',
  '@mdx-js/react',
  'docusaurus-plugin-openapi-docs',
  'docusaurus-plugin-sass',
  'docusaurus-theme-openapi-docs',
]) {
  if (packageJson.dependencies?.[forbidden] || packageJson.devDependencies?.[forbidden]) {
    throw new Error(`apps/docs still depends on ${forbidden}`);
  }
}

if (!config.includes('withMarkdoc') || !config.includes('pageExtensions')) {
  throw new Error('next.config.mjs must configure Markdoc and page extensions');
}

const packageText = JSON.stringify(packageJson);
for (const forbiddenText of ['docusaurus start', 'docusaurus build', 'docusaurus.config.ts']) {
  if (packageText.includes(forbiddenText)) {
    throw new Error(`apps/docs package still references ${forbiddenText}`);
  }
}

for (const obsoleteFile of obsoleteFiles) {
  if (existsSync(join(docsRoot, obsoleteFile))) {
    throw new Error(`obsolete Docusaurus file still exists: ${obsoleteFile}`);
  }
}

console.log('Docs platform check passed.');
