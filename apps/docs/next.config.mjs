import { readFileSync } from 'node:fs';
import withMarkdoc from '@markdoc/next.js';

const docsRedirects = JSON.parse(
  readFileSync(new URL('./src/lib/docs-routes.json', import.meta.url), 'utf8'),
);

const withMarkdocConfig = withMarkdoc({
  schemaPath: './src/lib/markdoc-schema.ts',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: new URL('../..', import.meta.url).pathname,
  pageExtensions: ['js', 'jsx', 'md', 'mdoc', 'ts', 'tsx'],
  async redirects() {
    return docsRedirects;
  },
};

export default withMarkdocConfig(nextConfig);
