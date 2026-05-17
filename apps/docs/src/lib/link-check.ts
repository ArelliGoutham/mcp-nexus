import { docsRedirects } from './docs-routes';
import { docsNavigation, topNavigationItems } from './docs-navigation';
import { getAllDocsPages } from './docs-content';

const environmentDependentOriginPattern =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|[^/]*(?:pine-connect|mcp-nexus|internal|corp|local)[^/]*)/i;

export type LinkCheckError = string;

/** Checks all authored docs links and navigation hrefs against known Slice 57 routes. */
export function checkDocsLinks(): LinkCheckError[] {
  const pages = getAllDocsPages();
  const knownRoutes = new Set<string>([
    ...pages.map((page) => page.route),
    ...docsRedirects.map((redirect) => redirect.source),
    ...docsRedirects.map((redirect) => redirect.destination),
  ]);
  const errors: LinkCheckError[] = [];

  for (const page of pages) {
    errors.push(...checkLinksInSource(page.source, page.sourcePath, knownRoutes));
  }

  for (const item of [...topNavigationItems, ...docsNavigation.flatMap((group) => group.items)]) {
    if (!item.href.startsWith('/')) {
      errors.push(`Navigation href must be relative: ${item.href}`);
    }
    if (!knownRoutes.has(item.href)) {
      errors.push(`Navigation href does not point to a known route: ${item.href}`);
    }
  }

  return errors;
}

/** Checks Markdown and Markdoc tag links in one source string. */
export function checkLinksInSource(
  source: string,
  sourcePath: string,
  knownRoutes = defaultKnownRoutes(),
): LinkCheckError[] {
  const errors: LinkCheckError[] = [];
  const links = [
    ...[...source.matchAll(/\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((match) => match[1]),
    ...[...source.matchAll(/\{%\s*api-link\s+[^%]*href="([^"]+)"/g)].map((match) => match[1]),
  ];

  for (const href of links) {
    if (href.startsWith('#') || href.startsWith('mailto:')) continue;
    if (environmentDependentOriginPattern.test(href)) {
      errors.push(`${sourcePath}: link uses hardcoded environment-dependent origin: ${href}`);
      continue;
    }
    if (/^http:\/\//i.test(href)) {
      errors.push(`${sourcePath}: external links must use https: ${href}`);
      continue;
    }
    if (/^https:\/\//i.test(href)) continue;
    if (!href.startsWith('/')) {
      errors.push(`${sourcePath}: internal link must be root-relative: ${href}`);
      continue;
    }

    const [pathname] = href.split('#');
    if (pathname.startsWith('/api-reference/generated/')) {
      errors.push(`${sourcePath}: generated API links must point to /api-reference during Slice 57.`);
      continue;
    }
    if (!knownRoutes.has(pathname)) {
      errors.push(`${sourcePath}: unknown internal link ${pathname}`);
    }
  }

  return errors;
}

function defaultKnownRoutes(): Set<string> {
  return new Set(['/docs', '/api-reference', '/sdks', '/changelog']);
}
