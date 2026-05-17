import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { cwd } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseDocsFrontmatter, type DocsFrontmatter } from './markdoc-schema';

const docsRoot = resolveDocsRoot();
const contentRoot = join(docsRoot, 'src/content');

export type MigrationOutcome = {
  sourceRoute: string;
  destination: string;
  outcome: 'migrated' | 'placeholder' | 'merged';
};

export type DocsHeading = {
  id: string;
  depth: number;
  text: string;
};

export type DocsPage = {
  route: string;
  slug: readonly string[];
  sourcePath: string;
  source: string;
  frontmatter: DocsFrontmatter;
  headings: readonly DocsHeading[];
};

export type DocsSearchEntry = {
  route: string;
  title: string;
  description: string;
  headings: readonly string[];
  section: DocsFrontmatter['section'];
  audience: DocsFrontmatter['audience'];
};

export const migrationOutcomes: readonly MigrationOutcome[] = [
  { sourceRoute: '/intro', destination: '/docs', outcome: 'migrated' },
  { sourceRoute: '/architecture/overview', destination: '/docs/architecture', outcome: 'migrated' },
  { sourceRoute: '/developer-guide/local-setup', destination: '/docs/start/local-setup', outcome: 'migrated' },
  {
    sourceRoute: '/developer-guide/openapi-docs',
    destination: '/api-reference',
    outcome: 'placeholder',
  },
  {
    sourceRoute: '/developer-guide/provider-developer-membership',
    destination: '/docs/connectors/provider-developer-membership',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/overview',
    destination: '/docs/connectors/provider-onboarding',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/submission-lifecycle',
    destination: '/docs/connectors/submission-lifecycle',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/marketplace-listing-workflow',
    destination: '/docs/connectors/marketplace-listing-workflow',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/mcp-endpoint-requirements',
    destination: '/docs/connectors/mcp-endpoint-requirements',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/oauth-requirements',
    destination: '/docs/auth/oauth-requirements',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/tool-metadata-risk',
    destination: '/docs/connectors/tool-metadata-risk',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/sandbox-validation',
    destination: '/docs/connectors/sandbox-validation',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/provider-analytics',
    destination: '/docs/connectors/provider-analytics',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/verification-badges',
    destination: '/docs/connectors/verification-badges',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/developer-guide/provider-onboarding/submission-checklist',
    destination: '/docs/connectors/submission-checklist',
    outcome: 'migrated',
  },
  { sourceRoute: '/api-reference/overview', destination: '/api-reference', outcome: 'placeholder' },
  { sourceRoute: '/api-reference/mcp-endpoint', destination: '/docs/api/mcp-endpoint', outcome: 'migrated' },
  { sourceRoute: '/marketplace/user-marketplace', destination: '/docs/connectors/marketplace', outcome: 'migrated' },
  { sourceRoute: '/operations/overview', destination: '/docs/admin/operations', outcome: 'migrated' },
  { sourceRoute: '/operations/admin-dashboard', destination: '/docs/admin/dashboard', outcome: 'migrated' },
  {
    sourceRoute: '/operations/marketplace-listing-review',
    destination: '/docs/admin/marketplace-review',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/operations/organization-marketplace-policy',
    destination: '/docs/admin/organization-policy',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/operations/commercial-readiness',
    destination: '/docs/admin/commercial-readiness',
    outcome: 'migrated',
  },
  { sourceRoute: '/validation/overview', destination: '/docs/changelog/overview', outcome: 'migrated' },
  {
    sourceRoute: '/validation/phase-1-release-gate',
    destination: '/docs/changelog/phase-1-release-gate',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/validation/phase-2-admin-release-gate',
    destination: '/docs/changelog/phase-2-admin-release-gate',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/validation/phase-3-security-release-gate',
    destination: '/docs/changelog/phase-3-security-release-gate',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/validation/phase-4-developer-release-gate',
    destination: '/docs/changelog/phase-4-developer-release-gate',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/validation/phase-4-production-readiness',
    destination: '/docs/changelog/phase-4-production-readiness',
    outcome: 'migrated',
  },
  {
    sourceRoute: '/validation/phase-5-marketplace-release-gate',
    destination: '/docs/changelog/phase-5-marketplace-release-gate',
    outcome: 'migrated',
  },
  { sourceRoute: '/validation/demo-readiness', destination: '/docs/changelog/demo-readiness', outcome: 'migrated' },
  { sourceRoute: '/validation/slice-11b-runbook', destination: '/docs/changelog/slice-11b-runbook', outcome: 'migrated' },
  {
    sourceRoute: '/validation/customer-mcp-oauth-local-evidence',
    destination: '/docs/changelog/customer-mcp-oauth-local-evidence',
    outcome: 'migrated',
  },
];

/** Returns every authored Markdoc page in route order. */
export function getAllDocsPages(): DocsPage[] {
  if (!existsSync(contentRoot)) return [];

  return listMarkdocFiles(contentRoot)
    .map((sourcePath) => loadDocsPage(sourcePath))
    .sort((left, right) => left.route.localeCompare(right.route));
}

/** Finds an authored `/docs/*` page by catch-all route slug. */
export function getDocsPageBySlug(slug: readonly string[] = []): DocsPage | undefined {
  const normalizedSlug = slug.filter(Boolean);
  const route = normalizedSlug.length === 0 ? '/docs' : `/docs/${normalizedSlug.join('/')}`;
  return getAllDocsPages().find((page) => page.route === route);
}

/** Returns the stable heading list used by the page table of contents. */
export function getDocsHeadings(page: DocsPage): readonly DocsHeading[] {
  return page.headings;
}

/** Builds the static search index foundation for authored Markdoc pages. */
export function getDocsSearchIndex(): DocsSearchEntry[] {
  return getAllDocsPages().map((page) => ({
    route: page.route,
    title: page.frontmatter.title,
    description: page.frontmatter.description,
    headings: page.headings.map((heading) => heading.text),
    section: page.frontmatter.section,
    audience: page.frontmatter.audience,
  }));
}

/** Looks up top-level authored pages such as `/api-reference`, `/sdks`, and `/changelog`. */
export function getContentPageByRoute(route: string): DocsPage | undefined {
  return getAllDocsPages().find((page) => page.route === route);
}

function loadDocsPage(sourcePath: string): DocsPage {
  const source = readFileSync(sourcePath, 'utf8');
  const parsed = parseDocsFrontmatter(source);
  if (!parsed.frontmatter) {
    throw new Error(`Missing frontmatter for ${sourcePath}`);
  }

  const frontmatter = parsed.frontmatter as DocsFrontmatter;
  const route = routeFromSourcePath(sourcePath);
  return {
    route,
    slug: route.startsWith('/docs') ? route.replace(/^\/docs\/?/, '').split('/').filter(Boolean) : [],
    sourcePath,
    source,
    frontmatter,
    headings: collectHeadings(parsed.body),
  };
}

function routeFromSourcePath(sourcePath: string): string {
  const relativePath = relative(contentRoot, sourcePath).split(sep).join('/');
  const withoutExtension = relativePath.replace(/\.mdoc$/, '');
  if (withoutExtension === 'docs/index') return '/docs';
  if (withoutExtension.startsWith('docs/')) return `/${withoutExtension.replace(/\/index$/, '')}`;
  return `/${withoutExtension.replace(/\/index$/, '')}`;
}

function collectHeadings(source: string): DocsHeading[] {
  const headings: DocsHeading[] = [];
  for (const match of source.matchAll(/^(#{2,3})\s+(.+)$/gm)) {
    const text = match[2].replace(/[`*_]/g, '').trim();
    headings.push({ id: slugify(text), depth: match[1].length, text });
  }
  return headings;
}

function listMarkdocFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) return listMarkdocFiles(fullPath);
    return statSync(fullPath).isFile() && entry.name.endsWith('.mdoc') ? [fullPath] : [];
  });
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function resolveDocsRoot(): string {
  const sourceRoot = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    cwd(),
    join(cwd(), 'apps/docs'),
    join(sourceRoot, '../..'),
    join(sourceRoot, '../../..'),
  ];
  return candidates.find((candidate) => existsSync(join(candidate, 'src/content'))) ?? join(sourceRoot, '../..');
}
