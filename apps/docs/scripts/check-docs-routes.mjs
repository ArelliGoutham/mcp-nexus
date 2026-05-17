import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const routeMapPath = join(docsRoot, 'src/lib/docs-routes.json');
const nextConfig = readFileSync(join(docsRoot, 'next.config.mjs'), 'utf8');

if (!existsSync(routeMapPath)) {
  throw new Error('Missing docs route registry JSON.');
}

const redirects = JSON.parse(readFileSync(routeMapPath, 'utf8'));

const requiredRedirects = new Map([
  ['/', '/docs'],
  ['/intro', '/docs'],
  ['/architecture/overview', '/docs/architecture'],
  ['/developer-guide/local-setup', '/docs/start/local-setup'],
  ['/developer-guide/openapi-docs', '/api-reference'],
  ['/developer-guide/provider-developer-membership', '/docs/connectors/provider-developer-membership'],
  ['/developer-guide/provider-onboarding/overview', '/docs/connectors/provider-onboarding'],
  ['/developer-guide/provider-onboarding/submission-lifecycle', '/docs/connectors/submission-lifecycle'],
  [
    '/developer-guide/provider-onboarding/marketplace-listing-workflow',
    '/docs/connectors/marketplace-listing-workflow',
  ],
  [
    '/developer-guide/provider-onboarding/mcp-endpoint-requirements',
    '/docs/connectors/mcp-endpoint-requirements',
  ],
  ['/developer-guide/provider-onboarding/oauth-requirements', '/docs/auth/oauth-requirements'],
  ['/developer-guide/provider-onboarding/tool-metadata-risk', '/docs/connectors/tool-metadata-risk'],
  ['/developer-guide/provider-onboarding/sandbox-validation', '/docs/connectors/sandbox-validation'],
  ['/developer-guide/provider-onboarding/provider-analytics', '/docs/connectors/provider-analytics'],
  ['/developer-guide/provider-onboarding/verification-badges', '/docs/connectors/verification-badges'],
  ['/developer-guide/provider-onboarding/submission-checklist', '/docs/connectors/submission-checklist'],
  ['/api-reference/overview', '/api-reference'],
  ['/api-reference/mcp-endpoint', '/docs/api/mcp-endpoint'],
  ['/api-reference/generated/:path*', '/api-reference'],
  ['/marketplace/user-marketplace', '/docs/connectors/marketplace'],
  ['/operations/overview', '/docs/admin/operations'],
  ['/operations/admin-dashboard', '/docs/admin/dashboard'],
  ['/operations/marketplace-listing-review', '/docs/admin/marketplace-review'],
  ['/operations/organization-marketplace-policy', '/docs/admin/organization-policy'],
  ['/operations/commercial-readiness', '/docs/admin/commercial-readiness'],
  ['/validation/:slug', '/docs/changelog/:slug'],
]);

for (const [source, destination] of requiredRedirects) {
  const redirect = redirects.find((entry) => entry.source === source);
  if (!redirect) throw new Error(`Missing redirect for ${source}`);
  if (redirect.destination !== destination) {
    throw new Error(`Redirect ${source} points to ${redirect.destination}, expected ${destination}`);
  }
  if (/^https?:\/\//.test(redirect.destination)) {
    throw new Error(`Redirect ${source} must use a relative destination`);
  }
  if (typeof redirect.permanent !== 'boolean') {
    throw new Error(`Redirect ${source} must declare permanent as a boolean`);
  }
}

for (const redirect of redirects) {
  if (!redirect.source?.startsWith('/') || !redirect.destination?.startsWith('/')) {
    throw new Error(`Redirect ${redirect.source} must use absolute relative paths`);
  }
  if (/^https?:\/\//.test(redirect.source) || /^https?:\/\//.test(redirect.destination)) {
    throw new Error(`Redirect ${redirect.source} must not use an external origin`);
  }
}

if (!nextConfig.includes('docs-routes.json')) {
  throw new Error('next.config.mjs must load redirects from the centralized route registry');
}

console.log(`Docs route check passed for ${redirects.length} redirects.`);
