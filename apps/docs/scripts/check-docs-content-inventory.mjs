import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { tsImport } from 'tsx/esm/api';

const docsRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const { getAllDocsPages, migrationOutcomes } = await tsImport(
  '../src/lib/docs-content.ts',
  import.meta.url,
);
const { validateMarkdocSource } = await tsImport('../src/lib/markdoc-schema.ts', import.meta.url);

const requiredSources = [
  '/intro',
  '/architecture/overview',
  '/developer-guide/local-setup',
  '/developer-guide/provider-developer-membership',
  '/developer-guide/provider-onboarding/overview',
  '/developer-guide/provider-onboarding/submission-lifecycle',
  '/developer-guide/provider-onboarding/marketplace-listing-workflow',
  '/developer-guide/provider-onboarding/mcp-endpoint-requirements',
  '/developer-guide/provider-onboarding/oauth-requirements',
  '/developer-guide/provider-onboarding/tool-metadata-risk',
  '/developer-guide/provider-onboarding/sandbox-validation',
  '/developer-guide/provider-onboarding/provider-analytics',
  '/developer-guide/provider-onboarding/verification-badges',
  '/developer-guide/provider-onboarding/submission-checklist',
  '/developer-guide/openapi-docs',
  '/api-reference/overview',
  '/api-reference/mcp-endpoint',
  '/marketplace/user-marketplace',
  '/operations/overview',
  '/operations/admin-dashboard',
  '/operations/marketplace-listing-review',
  '/operations/organization-marketplace-policy',
  '/operations/commercial-readiness',
  '/validation/overview',
  '/validation/phase-1-release-gate',
  '/validation/phase-2-admin-release-gate',
  '/validation/phase-3-security-release-gate',
  '/validation/phase-4-developer-release-gate',
  '/validation/phase-4-production-readiness',
  '/validation/phase-5-marketplace-release-gate',
  '/validation/demo-readiness',
  '/validation/slice-11b-runbook',
  '/validation/customer-mcp-oauth-local-evidence',
];

for (const sourceRoute of requiredSources) {
  if (!migrationOutcomes.some((entry) => entry.sourceRoute === sourceRoute)) {
    throw new Error(`Missing migration outcome for ${sourceRoute}`);
  }
}

for (const outcome of migrationOutcomes) {
  if (outcome.sourceRoute.startsWith('/api-reference/generated')) {
    throw new Error('Generated API reference pages must not be authored migration outcomes.');
  }
  if (!['migrated', 'placeholder', 'merged'].includes(outcome.outcome)) {
    throw new Error(`Invalid migration outcome for ${outcome.sourceRoute}`);
  }
}

const pages = getAllDocsPages();
if (pages.length < 32) {
  throw new Error(`Expected at least 32 authored pages, found ${pages.length}`);
}

for (const page of pages) {
  if (page.sourcePath.includes('/generated/')) {
    throw new Error(`Generated API page migrated as authored content: ${page.sourcePath}`);
  }
  const source = readFileSync(page.sourcePath, 'utf8');
  const errors = validateMarkdocSource(source, relative(docsRoot, page.sourcePath));
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
}

const generatedContent = listFiles(join(docsRoot, 'src/content')).filter((filePath) =>
  filePath.includes('/generated/'),
);
if (generatedContent.length > 0) {
  throw new Error(`Generated API content must stay out of authored Markdoc: ${generatedContent[0]}`);
}

console.log(`Docs content inventory check passed for ${pages.length} pages.`);

function listFiles(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(fullPath);
    return statSync(fullPath).isFile() ? [fullPath] : [];
  });
}
