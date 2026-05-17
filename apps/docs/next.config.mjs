import withMarkdoc from '@markdoc/next.js';

const withMarkdocConfig = withMarkdoc({
  schemaPath: './src/lib/markdoc-schema.ts',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: new URL('../..', import.meta.url).pathname,
  pageExtensions: ['js', 'jsx', 'md', 'mdoc', 'ts', 'tsx'],
  async redirects() {
    return [];
  },
};

export default withMarkdocConfig(nextConfig);
