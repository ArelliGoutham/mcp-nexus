# Slice 57 Markdoc Docs Platform Migration Design

**Status:** Ready for implementation planning
**Date:** 2026-05-18
**Owner:** Slice 57 docs platform worker
**Surface:** Docs platform and authored documentation foundation
**Roadmap:** `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`
**Design source of truth:** `docs/design/mcp-nexus-interface-design-system.md`

## Goal

Replace the Docusaurus implementation in `apps/docs` with a production-grade Next.js and Markdoc
foundation for authored MCP Nexus documentation, while preserving important old docs URLs through
redirects and leaving generated API reference rendering to Slice 58.

## Non-Goals

- Do not implement Scalar or own generated API reference rendering in Slice 57.
- Do not promise production hosting, DNS, CDN, cache, or external domain rollout.
- Do not change product app, API app, authentication, RBAC, audit, runtime policy, masking, or
  provider token behavior.
- Do not publish SDK packages or generate SDK references.
- Do not introduce hardcoded environment-dependent origins such as production docs domains, API
  hosts, localhost-only links, or internal infrastructure URLs.
- Do not allow runtime JavaScript execution inside documentation content.

## Platform Decision

`apps/docs` should become a standalone Next.js docs app with Markdoc rendering. Do not host the
docs renderer inside `apps/web` for Slice 57.

Reasons:

- `apps/docs` already owns docs scripts, OpenAPI artifacts, static assets, and docs deployment
  boundaries.
- Keeping docs separate avoids coupling product UI routing, auth middleware, and user session logic
  to public documentation pages.
- Next.js aligns with the existing workspace and allows the docs app to reuse the MCP Nexus CSS token
  language without importing product routes.
- The migration can preserve the current `pnpm dev:docs`, `pnpm build:docs`, and package filter
  ergonomics while removing Docusaurus-specific assumptions.

## Current Docs Inventory

Current implementation:

- Package: `apps/docs/package.json`
- Framework: Docusaurus 3.10.1 with `docusaurus-plugin-openapi-docs`
- Docs config: `apps/docs/docusaurus.config.ts`
- Sidebar config: `apps/docs/sidebars.ts`
- Custom CSS: `apps/docs/src/css/custom.css`
- Generated OpenAPI artifact: `apps/docs/static/openapi/pine-connect-api.json`
- Generated API docs directory: `apps/docs/docs/api-reference/generated`

Authored pages currently in scope for migration:

- `/` from `apps/docs/docs/intro.md`
- `/architecture/overview`
- `/developer-guide/local-setup`
- `/developer-guide/openapi-docs`
- `/developer-guide/provider-developer-membership`
- `/developer-guide/provider-onboarding/overview`
- `/developer-guide/provider-onboarding/submission-lifecycle`
- `/developer-guide/provider-onboarding/marketplace-listing-workflow`
- `/developer-guide/provider-onboarding/mcp-endpoint-requirements`
- `/developer-guide/provider-onboarding/oauth-requirements`
- `/developer-guide/provider-onboarding/tool-metadata-risk`
- `/developer-guide/provider-onboarding/sandbox-validation`
- `/developer-guide/provider-onboarding/provider-analytics`
- `/developer-guide/provider-onboarding/verification-badges`
- `/developer-guide/provider-onboarding/submission-checklist`
- `/api-reference/overview`
- `/api-reference/mcp-endpoint`
- `/marketplace/user-marketplace`
- `/operations/overview`
- `/operations/admin-dashboard`
- `/operations/marketplace-listing-review`
- `/operations/organization-marketplace-policy`
- `/operations/commercial-readiness`
- `/validation/overview`
- `/validation/phase-1-release-gate`
- `/validation/phase-2-admin-release-gate`
- `/validation/phase-3-security-release-gate`
- `/validation/phase-4-developer-release-gate`
- `/validation/phase-4-production-readiness`
- `/validation/phase-5-marketplace-release-gate`
- `/validation/demo-readiness`
- `/validation/slice-11b-runbook`
- `/validation/customer-mcp-oauth-local-evidence`

Generated API reference currently out of scope for migration:

- `apps/docs/docs/api-reference/generated/*.api.mdx`
- `apps/docs/docs/api-reference/generated/*.json`
- `apps/docs/docs/api-reference/generated/sidebar.ts`

Slice 57 may remove Docusaurus-generated pages from the new navigation and add redirects or a
temporary placeholder pointing users to `/api-reference` until Slice 58 delivers Scalar.

## Route Migration Map

The new Markdoc information architecture should use concise MCP Nexus docs routes. Existing
Docusaurus routes must redirect to these routes.

| Old route | New route | Slice 57 behavior |
| --- | --- | --- |
| `/` | `/docs` | Redirect `/` to `/docs` or render the docs start page at both routes. |
| `/intro` | `/docs` | Redirect. |
| `/architecture/overview` | `/docs/architecture` | Migrated Markdoc page. |
| `/developer-guide/local-setup` | `/docs/start/local-setup` | Migrated Markdoc page. |
| `/developer-guide/openapi-docs` | `/api-reference` | Placeholder/redirect only; Scalar detail is Slice 58. |
| `/developer-guide/provider-developer-membership` | `/docs/connectors/provider-developer-membership` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/overview` | `/docs/connectors/provider-onboarding` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/submission-lifecycle` | `/docs/connectors/submission-lifecycle` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/marketplace-listing-workflow` | `/docs/connectors/marketplace-listing-workflow` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/mcp-endpoint-requirements` | `/docs/connectors/mcp-endpoint-requirements` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/oauth-requirements` | `/docs/auth/oauth-requirements` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/tool-metadata-risk` | `/docs/connectors/tool-metadata-risk` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/sandbox-validation` | `/docs/connectors/sandbox-validation` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/provider-analytics` | `/docs/connectors/provider-analytics` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/verification-badges` | `/docs/connectors/verification-badges` | Migrated Markdoc page. |
| `/developer-guide/provider-onboarding/submission-checklist` | `/docs/connectors/submission-checklist` | Migrated Markdoc page. |
| `/api-reference/overview` | `/api-reference` | Placeholder page; full reference is Slice 58. |
| `/api-reference/mcp-endpoint` | `/docs/api/mcp-endpoint` | Migrated authored overview, with links to `/api-reference`. |
| `/api-reference/generated/:slug*` | `/api-reference` | Redirect to Scalar placeholder. |
| `/marketplace/user-marketplace` | `/docs/connectors/marketplace` | Migrated Markdoc page. |
| `/operations/overview` | `/docs/admin/operations` | Migrated Markdoc page. |
| `/operations/admin-dashboard` | `/docs/admin/dashboard` | Migrated Markdoc page. |
| `/operations/marketplace-listing-review` | `/docs/admin/marketplace-review` | Migrated Markdoc page. |
| `/operations/organization-marketplace-policy` | `/docs/admin/organization-policy` | Migrated Markdoc page. |
| `/operations/commercial-readiness` | `/docs/admin/commercial-readiness` | Migrated Markdoc page. |
| `/validation/:slug` | `/docs/changelog/:slug` | Migrated release evidence/archive pages. |

New top-level routes:

- `/docs` for authored docs start.
- `/docs/start/local-setup`
- `/docs/architecture`
- `/docs/connectors/*`
- `/docs/auth/oauth-requirements`
- `/docs/admin/*`
- `/docs/api/mcp-endpoint`
- `/docs/changelog/*`
- `/api-reference` placeholder owned by Slice 57, upgraded by Slice 58.
- `/sdks` placeholder/overview for future SDK docs, without fake language tabs.
- `/changelog` index over migrated validation/release evidence pages.

## Markdoc Content Model

Authored content should use `.mdoc` files with frontmatter. Frontmatter must be validated and
limited to safe static metadata:

```yaml
---
title: Local setup
description: Run MCP Nexus locally for development.
section: start
audience: developer
status: current
---
```

Required frontmatter:

- `title`: non-empty string.
- `description`: non-empty string under 180 characters.
- `section`: one of `start`, `architecture`, `connectors`, `auth`, `admin`, `api`, `sdk`,
  `changelog`.
- `audience`: one of `customer`, `developer`, `admin`, `security`, `operator`, `all`.

Optional frontmatter:

- `status`: one of `current`, `preview`, `archive`.
- `sourceRoute`: old Docusaurus route for auditability.
- `updated`: ISO date for intentionally maintained pages.

Markdoc files must not contain:

- MDX imports or JSX.
- `<script>` tags.
- Inline event handlers such as `onclick`.
- `eval`, `Function`, or dynamic code execution examples outside inert code fences.
- Secret-looking example values.
- Absolute environment-dependent URLs unless they are documented external references.

## Markdoc Tags And Schema

Slice 57 should define a small, stable schema foundation:

- `callout`: tones `note`, `tip`, `warning`, `danger`; renders accessible static aside content.
- `tabs`: static language/content tabs for authored examples; no dynamic code execution.
- `tab`: child of `tabs`.
- `sdk-install`: package manager install block for real supported commands only.
- `security-note`: stronger security callout for token, OAuth, masking, audit, and RBAC guidance.
- `api-link`: internal link to `/api-reference` or `/docs/api/*`; no generated endpoint ownership.
- `release-evidence`: release-gate evidence callout for migrated validation pages.
- `audience`: inline or block label for customer, developer, admin, security, operator, or all.

Custom nodes:

- `heading`: collect headings for table of contents and enforce stable IDs.
- `link`: validate internal links and disallow hardcoded local/prod origins in authored content.
- `fence`: render code blocks with MCP Nexus code styling and no execution.

Partials:

- Reusable security wording for no secrets in examples.
- Reusable local development note that uses relative routes or config names, not hardcoded hosts.
- Reusable API reference placeholder message until Slice 58.

## Docs Shell

The docs shell must follow the MCP Nexus design direction:

- Product name: `MCP Nexus`.
- Top nav: Docs, API Reference, SDKs, Changelog.
- Left nav: Start, Connectors, Auth, SDKs, Admin.
- Right column: table of contents for Slice 57; Scalar/API panels are Slice 58.
- Mobile: top nav with menu/search affordance, drawer navigation, and an "On this page" accordion.
- Typography, color, spacing, border, focus, code, dark mode, and hover states should reuse the
  approved `--mn-*` token language from Slice 53.
- The docs landing page must be a real documentation entry point, not a marketing hero.

Search can be a lightweight static index foundation in Slice 57. It should index authored Markdoc
metadata and headings at build time. Full API reference metadata search can wait for Slice 58.

## Redirects

Redirects must be implemented in app configuration, not hardcoded into content pages. Redirect
targets should be relative routes. Generated API reference routes should redirect to `/api-reference`
until Scalar is implemented.

Required redirect properties:

- Preserve important old Docusaurus URLs.
- Avoid environment-specific origins.
- Use permanent redirects only for deliberate route replacements.
- Keep temporary API reference placeholders reversible for Slice 58.

## Security And Content Safety

The migration must preserve documentation safety:

- No runtime code execution in content.
- No raw provider tokens, refresh tokens, authorization codes, API keys, cookies, client secrets,
  passwords, endpoint auth refs, or database/Redis URLs in examples.
- No production hostnames, internal endpoint URLs, callback URLs with query parameters, or local-only
  origins in authored links unless explicitly documented as configurable placeholders.
- Generated OpenAPI JSON remains an artifact for Slice 58, but Slice 57 checks that docs build and
  scans authored content/examples/static docs assets for obvious secrets.
- External links should be intentional and use Markdown/Markdoc links, not HTML event handlers.

## Testing And Verification

Implementation must follow `docs/engineering/agent-development-process.md`.

Required checks:

- Focused tests for route inventory and redirect mapping.
- Focused tests for Markdoc schema validation and unsafe content rejection.
- Focused tests for docs navigation, headings, table of contents, and shell rendering.
- Link check for authored docs and redirects.
- No-secrets scan over migrated authored content, snippets, static docs assets, and docs config.
- `pnpm --filter @pine-connect/docs typecheck`
- `pnpm --filter @pine-connect/docs build`
- `pnpm build:docs`
- Relevant root checks when practical: `pnpm typecheck`, `pnpm lint`, and any focused Phase 6 docs
  smoke added by the implementation.

## Acceptance Criteria

- `apps/docs` no longer depends on Docusaurus for future docs rendering.
- Authored docs render through Markdoc in a Next.js docs app.
- Existing authored Docusaurus docs have an explicit inventory and migration outcome.
- Old Docusaurus routes have redirect coverage.
- Generated API reference ownership stays out of Slice 57 except placeholder/redirect behavior.
- Docs shell follows MCP Nexus navigation, typography, dark mode, and mobile structure.
- Markdoc schemas cover callouts, tabs, SDK install blocks, security notes, API links, changelog or
  release evidence callouts, and audience labels.
- Content cannot execute runtime code.
- Docs examples and config pass no-secret scanning.
- Internal links and redirects are checked.
- No env-dependent URLs are hardcoded where config or relative routes should be used.

