import routeData from './docs-routes.json';

/** Redirect entry used to preserve legacy Docusaurus route access. */
export type DocsRedirect = {
  source: string;
  destination: string;
  permanent: boolean;
};

/** Central Slice 57 redirect registry, loaded by tests and mirrored into Next config. */
export const docsRedirects = routeData satisfies readonly DocsRedirect[];

/** Returns true when a route is a legacy redirect source. */
export function isLegacyDocsRoute(pathname: string): boolean {
  return docsRedirects.some((redirect) => redirect.source === pathname);
}
