# Slice 57 Markdoc Docs Platform Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Docusaurus docs app with a standalone Next.js and Markdoc authored-docs foundation while preserving old route access through redirects.

**Architecture:** Convert `apps/docs` into a Next.js app that renders static Markdoc pages from a curated content tree, validates frontmatter and custom tags, and uses an MCP Nexus docs shell. Keep generated API reference rendering out of scope except for `/api-reference` placeholder and redirects to support Slice 58.

**Tech Stack:** Next.js 15, React 19, `@markdoc/next.js`, `@markdoc/markdoc`, TypeScript, Vitest where practical, Node smoke scripts, static Markdoc content, MCP Nexus CSS tokens, link checks, no-secret scans.

---

## Required Workflow For Every Task

Each implementation task below includes these required review steps. Do not mark a task complete
until they are done.

- [ ] Spec check: compare the task output against `docs/superpowers/specs/2026-05-18-slice-57-markdoc-docs-platform-migration-design.md`, the Phase 6 roadmap, and `docs/engineering/agent-development-process.md`.
- [ ] TDD/red-green where practical: write the focused failing test or smoke assertion first, run it, confirm the expected failure, implement the smallest coherent change, and rerun it.
- [ ] Audit/observability/security review: state whether audit and observability are applicable; for Slice 57 most tasks should be not audit-eligible but security review is always required for docs content, redirects, and examples.
- [ ] Code quality review: check file boundaries, no Docusaurus leftovers in new runtime, no hardcoded environment-dependent URLs, no runtime code execution in content, and no large catch-all files when a focused module is clearer.
- [ ] Verification: run the exact command listed for the task and record pass/fail evidence in the implementation notes.
- [ ] Commit: make a focused commit when the task passes, unless the user explicitly asks not to commit.

## File Structure

Implementation should create or modify these files. Paths are relative to the repo root.

- Modify: `apps/docs/package.json` to replace Docusaurus scripts/dependencies with Next.js, Markdoc, and docs verification scripts.
- Create: `apps/docs/next.config.mjs` for `withMarkdoc`, `pageExtensions`, and relative-route redirects.
- Remove or stop using: `apps/docs/docusaurus.config.ts` and `apps/docs/sidebars.ts` after redirect/navigation parity is covered.
- Create: `apps/docs/src/app/layout.tsx`, `apps/docs/src/app/page.tsx`, `apps/docs/src/app/docs/[[...slug]]/page.tsx`, `apps/docs/src/app/api-reference/page.tsx`, `apps/docs/src/app/sdks/page.tsx`, `apps/docs/src/app/changelog/page.tsx`.
- Create: `apps/docs/src/components/docs-shell.tsx`, `apps/docs/src/components/docs-toc.tsx`, `apps/docs/src/components/markdoc-components.tsx`.
- Create: `apps/docs/src/content/**/*.mdoc` for migrated authored docs.
- Create: `apps/docs/src/lib/docs-content.ts`, `apps/docs/src/lib/docs-navigation.ts`, `apps/docs/src/lib/docs-routes.ts`, `apps/docs/src/lib/markdoc-schema.ts`, `apps/docs/src/lib/link-check.ts`, `apps/docs/src/lib/no-secrets-scan.ts`.
- Create: `apps/docs/src/styles/docs.css` and reuse or copy the MCP Nexus `--mn-*` token set into docs-owned CSS.
- Create tests: `apps/docs/src/lib/docs-routes.test.ts`, `apps/docs/src/lib/markdoc-schema.test.ts`, `apps/docs/src/lib/link-check.test.ts`, `apps/docs/src/lib/no-secrets-scan.test.ts`, `apps/docs/src/components/docs-shell.test.tsx` if the docs app has an existing test runner after package conversion.
- Create smoke scripts if Vitest is not yet available for docs: `apps/docs/scripts/check-docs-links.mjs`, `apps/docs/scripts/check-docs-secrets.mjs`, `apps/docs/scripts/check-docs-routes.mjs`.
- Keep: `apps/docs/static/openapi/pine-connect-api.json` as an artifact for Slice 58.
- Do not migrate generated ownership: `apps/docs/docs/api-reference/generated/**` should not become authored Markdoc content.

## Docs Inventory Summary

Authored Docusaurus pages to migrate:

- `intro.md`
- `architecture/overview.md`
- `developer-guide/local-setup.md`
- `developer-guide/openapi-docs.md`
- `developer-guide/provider-developer-membership.md`
- `developer-guide/provider-onboarding/*.md`
- `api-reference/overview.md`
- `api-reference/mcp-endpoint.md`
- `marketplace/user-marketplace.md`
- `operations/*.md`
- `validation/*.md`

Generated Docusaurus pages to exclude:

- `api-reference/generated/*.api.mdx`
- `api-reference/generated/*.json`
- `api-reference/generated/sidebar.ts`

## Route Migration Map

Use this map in `apps/docs/src/lib/docs-routes.ts` and `apps/docs/next.config.mjs`. Redirect targets
must be relative.

| Old route | New route |
| --- | --- |
| `/` | `/docs` |
| `/intro` | `/docs` |
| `/architecture/overview` | `/docs/architecture` |
| `/developer-guide/local-setup` | `/docs/start/local-setup` |
| `/developer-guide/openapi-docs` | `/api-reference` |
| `/developer-guide/provider-developer-membership` | `/docs/connectors/provider-developer-membership` |
| `/developer-guide/provider-onboarding/overview` | `/docs/connectors/provider-onboarding` |
| `/developer-guide/provider-onboarding/submission-lifecycle` | `/docs/connectors/submission-lifecycle` |
| `/developer-guide/provider-onboarding/marketplace-listing-workflow` | `/docs/connectors/marketplace-listing-workflow` |
| `/developer-guide/provider-onboarding/mcp-endpoint-requirements` | `/docs/connectors/mcp-endpoint-requirements` |
| `/developer-guide/provider-onboarding/oauth-requirements` | `/docs/auth/oauth-requirements` |
| `/developer-guide/provider-onboarding/tool-metadata-risk` | `/docs/connectors/tool-metadata-risk` |
| `/developer-guide/provider-onboarding/sandbox-validation` | `/docs/connectors/sandbox-validation` |
| `/developer-guide/provider-onboarding/provider-analytics` | `/docs/connectors/provider-analytics` |
| `/developer-guide/provider-onboarding/verification-badges` | `/docs/connectors/verification-badges` |
| `/developer-guide/provider-onboarding/submission-checklist` | `/docs/connectors/submission-checklist` |
| `/api-reference/overview` | `/api-reference` |
| `/api-reference/mcp-endpoint` | `/docs/api/mcp-endpoint` |
| `/api-reference/generated/:path*` | `/api-reference` |
| `/marketplace/user-marketplace` | `/docs/connectors/marketplace` |
| `/operations/overview` | `/docs/admin/operations` |
| `/operations/admin-dashboard` | `/docs/admin/dashboard` |
| `/operations/marketplace-listing-review` | `/docs/admin/marketplace-review` |
| `/operations/organization-marketplace-policy` | `/docs/admin/organization-policy` |
| `/operations/commercial-readiness` | `/docs/admin/commercial-readiness` |
| `/validation/:slug` | `/docs/changelog/:slug` |

### Task 1: Convert Docs Package To Next.js And Markdoc

**Files:**
- Modify: `apps/docs/package.json`
- Create: `apps/docs/next.config.mjs`
- Modify: `apps/docs/tsconfig.json`
- Create: `apps/docs/src/app/layout.tsx`
- Create: `apps/docs/src/app/page.tsx`
- Create: `apps/docs/src/styles/docs.css`

- [ ] **Step 1: Spec check**

  Confirm the platform decision is still standalone `apps/docs` Next.js, not hosted inside
  `apps/web`. Confirm no external hosting or DNS work is being added.

- [ ] **Step 2: Write the failing package/config smoke check**

  Add a smoke test script, or update an existing one, that asserts:

  ```js
  import { readFileSync } from 'node:fs';

  const pkg = JSON.parse(readFileSync('apps/docs/package.json', 'utf8'));
  const config = readFileSync('apps/docs/next.config.mjs', 'utf8');

  if (pkg.scripts.dev !== 'next dev --hostname 0.0.0.0 --port 3002') {
    throw new Error('docs dev script must run Next.js on port 3002');
  }

  for (const dependency of ['next', '@markdoc/next.js', '@markdoc/markdoc', 'react', 'react-dom']) {
    if (!pkg.dependencies?.[dependency]) {
      throw new Error(`apps/docs is missing ${dependency}`);
    }
  }

  for (const forbidden of ['@docusaurus/core', '@docusaurus/preset-classic', 'docusaurus-plugin-openapi-docs']) {
    if (pkg.dependencies?.[forbidden]) {
      throw new Error(`apps/docs still depends on ${forbidden}`);
    }
  }

  if (!config.includes('withMarkdoc') || !config.includes('pageExtensions')) {
    throw new Error('next.config.mjs must configure Markdoc and page extensions');
  }
  ```

- [ ] **Step 3: Run the smoke check and confirm red**

  Run: `node apps/docs/scripts/check-docs-platform.mjs`

  Expected: FAIL because `apps/docs` still uses Docusaurus and has no Next config.

- [ ] **Step 4: Update package scripts and dependencies**

  Set scripts to:

  ```json
  {
    "dev": "next dev --hostname 0.0.0.0 --port 3002",
    "build": "next build",
    "serve": "next start --hostname 0.0.0.0 --port 3002",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "check:routes": "node scripts/check-docs-routes.mjs",
    "check:links": "node scripts/check-docs-links.mjs",
    "check:secrets": "node scripts/check-docs-secrets.mjs"
  }
  ```

  Dependencies should include `next`, `react`, `react-dom`, `@markdoc/next.js`, and
  `@markdoc/markdoc`. Remove Docusaurus runtime dependencies.

- [ ] **Step 5: Add Markdoc Next config**

  Implement `apps/docs/next.config.mjs` with `withMarkdoc`, `pageExtensions`, and redirect support.
  Do not hardcode external origins.

  ```js
  import withMarkdoc from '@markdoc/next.js';

  const withMarkdocConfig = withMarkdoc({
    schemaPath: './src/lib/markdoc-schema.ts',
  });

  /** @type {import('next').NextConfig} */
  const nextConfig = {
    pageExtensions: ['js', 'jsx', 'md', 'mdoc', 'ts', 'tsx'],
    async redirects() {
      return [];
    },
  };

  export default withMarkdocConfig(nextConfig);
  ```

- [ ] **Step 6: Add minimal docs app shell**

  Add `src/app/layout.tsx`, `src/app/page.tsx`, and `src/styles/docs.css` so `next build` has a
  valid app while later tasks add real docs routing.

- [ ] **Step 7: Run focused verification**

  Run:

  ```bash
  node apps/docs/scripts/check-docs-platform.mjs
  pnpm --filter @pine-connect/docs typecheck
  pnpm --filter @pine-connect/docs build
  ```

  Expected: PASS.

- [ ] **Step 8: Audit/observability/security review**

  Audit eligibility: not applicable because this task changes static docs platform wiring only.
  Observability eligibility: not applicable because no request handling or external calls are added.
  Security review must confirm no content execution hooks, no env-dependent URLs, and no secrets.

- [ ] **Step 9: Code quality review**

  Verify the package config is docs-owned, Docusaurus runtime dependencies are gone, and Markdoc
  config is isolated in `apps/docs`.

- [ ] **Step 10: Commit**

  ```bash
  git add apps/docs/package.json apps/docs/next.config.mjs apps/docs/tsconfig.json apps/docs/src apps/docs/scripts/check-docs-platform.mjs
  git commit -m "feat: convert docs app to next markdoc foundation"
  ```

### Task 2: Add Route Registry, Redirects, And Migration Tests

**Files:**
- Create: `apps/docs/src/lib/docs-routes.ts`
- Create: `apps/docs/scripts/check-docs-routes.mjs`
- Modify: `apps/docs/next.config.mjs`

- [ ] **Step 1: Spec check**

  Confirm every route in the design spec migration map is represented and generated API routes point
  only to `/api-reference`.

- [ ] **Step 2: Write failing route coverage check**

  Create `check-docs-routes.mjs` to import or parse the route registry and assert:

  ```js
  const requiredRedirects = new Map([
    ['/', '/docs'],
    ['/intro', '/docs'],
    ['/architecture/overview', '/docs/architecture'],
    ['/developer-guide/openapi-docs', '/api-reference'],
    ['/api-reference/generated/:path*', '/api-reference'],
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
  }
  ```

- [ ] **Step 3: Run route check and confirm red**

  Run: `pnpm --filter @pine-connect/docs check:routes`

  Expected: FAIL because redirects are not implemented.

- [ ] **Step 4: Implement route registry**

  Export:

  ```ts
  export type DocsRedirect = {
    source: string;
    destination: string;
    permanent: boolean;
  };

  export const docsRedirects: readonly DocsRedirect[] = [
    { source: '/', destination: '/docs', permanent: false },
    { source: '/intro', destination: '/docs', permanent: true },
    { source: '/architecture/overview', destination: '/docs/architecture', permanent: true },
    { source: '/developer-guide/local-setup', destination: '/docs/start/local-setup', permanent: true },
    { source: '/developer-guide/openapi-docs', destination: '/api-reference', permanent: false },
    { source: '/api-reference/generated/:path*', destination: '/api-reference', permanent: false },
    { source: '/validation/:slug', destination: '/docs/changelog/:slug', permanent: true }
  ];
  ```

  Include the full map from this plan, not only the abbreviated sample.

- [ ] **Step 5: Wire redirects into Next config**

  Import or mirror the route registry in `next.config.mjs`. If ESM/TypeScript import friction makes
  direct import brittle, keep a generated JSON route map and test that `next.config.mjs` and the JSON
  map stay identical.

- [ ] **Step 6: Run focused verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/docs check:routes
  pnpm --filter @pine-connect/docs typecheck
  ```

  Expected: PASS.

- [ ] **Step 7: Audit/observability/security review**

  Audit eligibility: not applicable. Observability eligibility: not applicable. Security review must
  confirm redirect destinations are relative and no route points to localhost, production hostnames,
  or internal infrastructure.

- [ ] **Step 8: Code quality review**

  Verify route maps are typed, centralized, and not duplicated without tests.

- [ ] **Step 9: Commit**

  ```bash
  git add apps/docs/src/lib/docs-routes.ts apps/docs/scripts/check-docs-routes.mjs apps/docs/next.config.mjs apps/docs/package.json
  git commit -m "feat: add docs route migration redirects"
  ```

### Task 3: Define Markdoc Schema, Safe Tags, And Content Guards

**Files:**
- Create: `apps/docs/src/lib/markdoc-schema.ts`
- Create: `apps/docs/src/components/markdoc-components.tsx`
- Create: `apps/docs/scripts/check-markdoc-schema.mjs`

- [ ] **Step 1: Spec check**

  Confirm schema coverage for callouts, tabs, SDK install blocks, security notes, API links, release
  evidence callouts, audience labels, heading/link/fence behavior, and no runtime execution.

- [ ] **Step 2: Write failing schema check**

  Add a check that renders a fixture containing each supported tag and rejects unsafe content:

  ```mdoc
  ---
  title: Fixture
  description: Schema fixture.
  section: start
  audience: developer
  ---

  {% callout tone="note" %}Static note.{% /callout %}
  {% security-note %}Do not store provider tokens in browser storage.{% /security-note %}
  {% sdk-install package="@mcp-nexus/client" manager="pnpm" /%}
  {% api-link href="/api-reference" label="API Reference" /%}
  {% release-evidence phase="6" status="local" /%}
  {% audience type="developer" /%}
  ```

  Also assert these inputs fail validation:

  ```mdoc
  <script>alert('x')</script>
  <button onclick="alert('x')">Run</button>
  {% api-link href="http://localhost:3000/api" label="Bad link" /%}
  ```

- [ ] **Step 3: Run schema check and confirm red**

  Run: `node apps/docs/scripts/check-markdoc-schema.mjs`

  Expected: FAIL because the schema does not exist yet.

- [ ] **Step 4: Implement Markdoc schema**

  Define schema entries for:

  - `callout`
  - `tabs`
  - `tab`
  - `sdk-install`
  - `security-note`
  - `api-link`
  - `release-evidence`
  - `audience`

  Validate enum attributes. Use render components from `markdoc-components.tsx`. Keep components
  static and deterministic.

- [ ] **Step 5: Implement node guards**

  Add Markdoc validation helpers for:

  - frontmatter required fields and enums,
  - disallowed script/event-handler HTML,
  - disallowed absolute env-dependent internal URLs,
  - code fences rendered as inert `<pre><code>` blocks.

- [ ] **Step 6: Run focused verification**

  Run:

  ```bash
  node apps/docs/scripts/check-markdoc-schema.mjs
  pnpm --filter @pine-connect/docs typecheck
  ```

  Expected: PASS.

- [ ] **Step 7: Audit/observability/security review**

  Audit eligibility: not applicable. Observability eligibility: not applicable. Security review must
  confirm custom tags cannot execute runtime code and unsafe links/scripts fail validation.

- [ ] **Step 8: Code quality review**

  Verify schema logic is separate from React presentation components and exported types are
  documented.

- [ ] **Step 9: Commit**

  ```bash
  git add apps/docs/src/lib/markdoc-schema.ts apps/docs/src/components/markdoc-components.tsx apps/docs/scripts/check-markdoc-schema.mjs
  git commit -m "feat: add safe markdoc schema for docs"
  ```

### Task 4: Migrate Authored Content Into Markdoc IA

**Files:**
- Create: `apps/docs/src/content/docs/**/*.mdoc`
- Create: `apps/docs/src/content/api-reference.mdoc`
- Create: `apps/docs/src/content/sdks.mdoc`
- Create: `apps/docs/src/content/changelog/index.mdoc`
- Create: `apps/docs/src/lib/docs-content.ts`

- [ ] **Step 1: Spec check**

  Confirm generated API reference files are not migrated as authored content. Confirm each authored
  Docusaurus page has one of: migrated page, merged page, archived changelog page, or placeholder
  route.

- [ ] **Step 2: Write failing inventory check**

  Add a content inventory check that asserts all non-generated Docusaurus source routes have a
  migration outcome:

  ```js
  const requiredSources = [
    '/intro',
    '/architecture/overview',
    '/developer-guide/local-setup',
    '/developer-guide/provider-onboarding/overview',
    '/api-reference/mcp-endpoint',
    '/marketplace/user-marketplace',
    '/operations/overview',
    '/validation/phase-5-marketplace-release-gate'
  ];

  for (const sourceRoute of requiredSources) {
    if (!migrationOutcomes.some((entry) => entry.sourceRoute === sourceRoute)) {
      throw new Error(`Missing migration outcome for ${sourceRoute}`);
    }
  }
  ```

- [ ] **Step 3: Run inventory check and confirm red**

  Run: `node apps/docs/scripts/check-docs-content-inventory.mjs`

  Expected: FAIL because Markdoc content does not exist yet.

- [ ] **Step 4: Create content tree**

  Create Markdoc pages under:

  - `src/content/docs/index.mdoc`
  - `src/content/docs/start/local-setup.mdoc`
  - `src/content/docs/architecture.mdoc`
  - `src/content/docs/connectors/*.mdoc`
  - `src/content/docs/auth/oauth-requirements.mdoc`
  - `src/content/docs/admin/*.mdoc`
  - `src/content/docs/api/mcp-endpoint.mdoc`
  - `src/content/docs/changelog/*.mdoc`
  - `src/content/api-reference.mdoc`
  - `src/content/sdks.mdoc`
  - `src/content/changelog/index.mdoc`

- [ ] **Step 5: Migrate authored content intentionally**

  Convert Docusaurus Markdown to Markdoc:

  - Replace Docusaurus/MDX-only syntax with Markdoc tags.
  - Update brand copy to MCP Nexus where the docs are user-facing.
  - Keep legacy Pine Connect references only when describing historical compatibility.
  - Convert generated API docs links to `/api-reference` or `/docs/api/mcp-endpoint`.
  - Remove stale text that claims generated Docusaurus API pages are the canonical reference.
  - Add `sourceRoute` frontmatter to each migrated page.

- [ ] **Step 6: Implement content loader**

  `docs-content.ts` should expose typed helpers:

  - `getAllDocsPages()`
  - `getDocsPageBySlug(slug: readonly string[])`
  - `getDocsHeadings(page)`
  - `getDocsSearchIndex()`

  The loader must read static content at build time and not execute arbitrary content code.

- [ ] **Step 7: Run focused verification**

  Run:

  ```bash
  node apps/docs/scripts/check-docs-content-inventory.mjs
  node apps/docs/scripts/check-markdoc-schema.mjs
  pnpm --filter @pine-connect/docs typecheck
  ```

  Expected: PASS.

- [ ] **Step 8: Audit/observability/security review**

  Audit eligibility: not applicable. Observability eligibility: not applicable. Security review must
  confirm migrated examples contain no provider tokens, API keys, auth codes, cookies, endpoint auth
  refs, database URLs, Redis URLs, or raw provider payloads.

- [ ] **Step 9: Code quality review**

  Verify content loader is build-time/static, migration outcomes are explicit, and generated API
  files remain out of authored content ownership.

- [ ] **Step 10: Commit**

  ```bash
  git add apps/docs/src/content apps/docs/src/lib/docs-content.ts apps/docs/scripts/check-docs-content-inventory.mjs
  git commit -m "docs: migrate authored docs content to markdoc"
  ```

### Task 5: Build MCP Nexus Docs Shell, Navigation, And Pages

**Files:**
- Create: `apps/docs/src/lib/docs-navigation.ts`
- Create: `apps/docs/src/components/docs-shell.tsx`
- Create: `apps/docs/src/components/docs-toc.tsx`
- Modify: `apps/docs/src/app/layout.tsx`
- Modify: `apps/docs/src/app/page.tsx`
- Create: `apps/docs/src/app/docs/[[...slug]]/page.tsx`
- Create: `apps/docs/src/app/api-reference/page.tsx`
- Create: `apps/docs/src/app/sdks/page.tsx`
- Create: `apps/docs/src/app/changelog/page.tsx`
- Modify: `apps/docs/src/styles/docs.css`

- [ ] **Step 1: Spec check**

  Confirm shell anatomy: top nav Docs/API Reference/SDKs/Changelog, left nav Start/Connectors/Auth/
  SDKs/Admin, right TOC, mobile drawer/accordion behavior, and no marketing hero.

- [ ] **Step 2: Write failing shell check**

  Add a render or static smoke check that asserts built page HTML contains:

  - `MCP Nexus`
  - `Docs`
  - `API Reference`
  - `SDKs`
  - `Changelog`
  - `Start`
  - `Connectors`
  - `Auth`
  - `Admin`
  - `On this page`

- [ ] **Step 3: Run shell check and confirm red**

  Run: `node apps/docs/scripts/check-docs-shell.mjs`

  Expected: FAIL because the shell is not implemented.

- [ ] **Step 4: Implement navigation config**

  Define typed nav groups in `docs-navigation.ts` with relative hrefs only.

- [ ] **Step 5: Implement docs shell**

  Build static React components for:

  - top nav,
  - left docs nav,
  - content column,
  - right table of contents,
  - mobile drawer affordance,
  - "On this page" accordion.

  Use CSS-only or minimal React state for the mobile drawer; do not add content execution or external
  runtime dependencies.

- [ ] **Step 6: Implement route pages**

  Wire pages to Markdoc content:

  - `/` redirects or links to `/docs`.
  - `/docs/[[...slug]]` renders authored pages.
  - `/api-reference` renders a Slice 57 placeholder explaining Scalar arrives in Slice 58 and links
    to `/docs/api/mcp-endpoint`.
  - `/sdks` renders only real overview content; no fake language tabs.
  - `/changelog` renders release evidence index.

- [ ] **Step 7: Implement MCP Nexus CSS**

  Add docs-owned token CSS using the `--mn-*` language, compact typography, white/gray surfaces,
  restrained teal/blue accent, code block styling, dark mode, focus states, and mobile breakpoints.

- [ ] **Step 8: Run focused verification**

  Run:

  ```bash
  node apps/docs/scripts/check-docs-shell.mjs
  pnpm --filter @pine-connect/docs typecheck
  pnpm --filter @pine-connect/docs build
  ```

  Expected: PASS.

- [ ] **Step 9: Audit/observability/security review**

  Audit eligibility: not applicable. Observability eligibility: not applicable. Security review must
  confirm shell links are relative or intentionally external and no secret-like placeholders are
  introduced.

- [ ] **Step 10: Code quality review**

  Verify shell components are focused, no card-inside-card layout, no hardcoded host URLs, and no
  Scalar implementation has leaked into Slice 57.

- [ ] **Step 11: Commit**

  ```bash
  git add apps/docs/src/app apps/docs/src/components apps/docs/src/lib/docs-navigation.ts apps/docs/src/styles/docs.css apps/docs/scripts/check-docs-shell.mjs
  git commit -m "feat: add mcp nexus markdoc docs shell"
  ```

### Task 6: Add Link Checks And No-Secret Scans

**Files:**
- Create: `apps/docs/src/lib/link-check.ts`
- Create: `apps/docs/src/lib/no-secrets-scan.ts`
- Create: `apps/docs/scripts/check-docs-links.mjs`
- Create: `apps/docs/scripts/check-docs-secrets.mjs`
- Modify: `apps/docs/package.json`

- [ ] **Step 1: Spec check**

  Confirm checks cover authored Markdoc, redirects, docs config, static docs assets, and examples.
  Generated OpenAPI content may be scanned for obvious secrets but ownership of API reference
  rendering remains Slice 58.

- [ ] **Step 2: Write failing link check fixture**

  Include a local test fixture with:

  ```mdoc
  [Missing page](/docs/does-not-exist)
  [Bad local URL](http://localhost:3002/docs)
  ```

  The check must fail both links.

- [ ] **Step 3: Write failing secrets check fixture**

  Include a local test fixture with:

  ```text
  Authorization: Bearer FAKE_STRIPE_TEST_KEY_raw_secret
  postgres://user:password@localhost:5432/pine
  Cookie: session=raw-cookie
  ```

  The check must fail all three patterns.

- [ ] **Step 4: Run checks and confirm red**

  Run:

  ```bash
  pnpm --filter @pine-connect/docs check:links
  pnpm --filter @pine-connect/docs check:secrets
  ```

  Expected: FAIL against fixtures until the check supports fixture pass/fail modes or fixtures are
  kept under a test-only path excluded from production scans.

- [ ] **Step 5: Implement link checker**

  Check:

  - internal links point to known docs routes or redirect sources,
  - external links use `https://`,
  - no internal link uses hardcoded `localhost`, production docs hosts, or internal API hosts,
  - generated API links point to `/api-reference` during Slice 57.

- [ ] **Step 6: Implement no-secret scanner**

  Scan Markdoc, Markdown, JSON examples, static docs assets, docs config, and route maps for:

  - bearer tokens,
  - API key patterns,
  - auth codes,
  - cookies,
  - client secrets,
  - database URLs,
  - Redis URLs,
  - endpoint auth refs,
  - callback URLs with sensitive query params.

  Allow documented placeholder strings such as `<access-token>`, `<client-id>`, and
  `https://provider.example`.

- [ ] **Step 7: Run focused verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/docs check:links
  pnpm --filter @pine-connect/docs check:secrets
  pnpm --filter @pine-connect/docs typecheck
  ```

  Expected: PASS.

- [ ] **Step 8: Audit/observability/security review**

  Audit eligibility: not applicable. Observability eligibility: not applicable. Security review must
  confirm scanners fail closed for obvious secrets and URL misuse.

- [ ] **Step 9: Code quality review**

  Verify scanners are deterministic, have clear allowlists, and do not require network access.

- [ ] **Step 10: Commit**

  ```bash
  git add apps/docs/src/lib/link-check.ts apps/docs/src/lib/no-secrets-scan.ts apps/docs/scripts/check-docs-links.mjs apps/docs/scripts/check-docs-secrets.mjs apps/docs/package.json
  git commit -m "test: add docs link and secret checks"
  ```

### Task 7: Final Build Verification And Cleanup

**Files:**
- Modify: `apps/docs/package.json`
- Remove if obsolete after migration: `apps/docs/docusaurus.config.ts`, `apps/docs/sidebars.ts`, `apps/docs/src/css/custom.css`, `apps/docs/scripts/clean-generated-openapi-docs.mjs`
- Keep or move intentionally: `apps/docs/static/openapi/pine-connect-api.json`

- [ ] **Step 1: Spec check**

  Confirm all acceptance criteria in the Slice 57 design spec are covered by implemented files,
  tests, redirects, content migration outcomes, and verification evidence.

- [ ] **Step 2: Write final Docusaurus cleanup check**

  Add or extend a smoke check to fail if:

  - `apps/docs/package.json` references Docusaurus,
  - `apps/docs/docusaurus.config.ts` is still used by a script,
  - `apps/docs/sidebars.ts` is still used by a script,
  - generated API `.api.mdx` files are included in docs navigation.

- [ ] **Step 3: Run final cleanup check**

  Run: `node apps/docs/scripts/check-docs-platform.mjs`

  Expected: PASS.

- [ ] **Step 4: Run docs verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/docs check:routes
  pnpm --filter @pine-connect/docs check:links
  pnpm --filter @pine-connect/docs check:secrets
  pnpm --filter @pine-connect/docs typecheck
  pnpm --filter @pine-connect/docs build
  pnpm build:docs
  ```

  Expected: PASS.

- [ ] **Step 5: Run broader verification**

  Run when practical:

  ```bash
  pnpm typecheck
  pnpm lint
  ```

  Expected: PASS. If not practical, document why and what risk remains.

- [ ] **Step 6: Optional local visual smoke**

  Start docs locally:

  ```bash
  pnpm --filter @pine-connect/docs dev
  ```

  Manually or with browser automation check:

  - `/docs`
  - `/docs/connectors/provider-onboarding`
  - `/docs/auth/oauth-requirements`
  - `/docs/admin/operations`
  - `/api-reference`
  - `/sdks`
  - `/changelog`

  Viewports: 390px, 430px, 768px, 1024px, 1440px where available.

- [ ] **Step 7: Audit/observability/security review**

  Report:

  ```text
  Audit eligibility: not applicable because Slice 57 changes static docs rendering only.
  Audit compliance: not applicable.
  Observability eligibility: not applicable because no production request handling, external calls, queues, retries, caches, or security decisions are changed.
  Observability compliance: not applicable.
  Security review: passed after Markdoc validation, no runtime content execution, no-secret scan, relative redirect checks, and link checks.
  ```

- [ ] **Step 8: Code quality review**

  Confirm:

  - No Docusaurus runtime remains.
  - Markdoc schema is centralized and typed.
  - Route map is centralized and tested.
  - Shell, content loader, scanners, and components are separate.
  - Generated API reference remains out of Slice 57 except placeholder/redirects.
  - No env-dependent URLs are hardcoded.

- [ ] **Step 9: Commit**

  ```bash
  git add apps/docs package.json pnpm-lock.yaml
  git commit -m "chore: verify markdoc docs migration"
  ```

## Final Completion Checklist

- [ ] `apps/docs` builds as a Next.js Markdoc docs app.
- [ ] Authored Docusaurus pages have explicit migration outcomes.
- [ ] Old routes redirect to new relative routes.
- [ ] `/api-reference` is a placeholder/redirect target only; Scalar is not implemented.
- [ ] Generated API reference pages are not treated as authored Markdoc content.
- [ ] Markdoc schema includes callouts, tabs, SDK install blocks, security notes, API links, release
  evidence callouts, and audience labels.
- [ ] Markdoc content has no runtime code execution.
- [ ] Link checks pass.
- [ ] No-secret scans pass.
- [ ] Docs build passes.
- [ ] Audit/observability/security review is reported.
- [ ] Code quality review is reported after every task.

