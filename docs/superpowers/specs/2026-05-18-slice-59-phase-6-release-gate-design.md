# Slice 59 Phase 6 Release Gate Design

## Context

Phase 6 replaces Pine Connect's product and documentation surfaces with the MCP Nexus UI/UX
direction, Markdoc-authored docs, and Scalar-backed OpenAPI reference rendering. Slices 53 through
58 own the design system, product shell, customer UI, admin UI, docs migration, and API reference.
Slice 59 is the release gate that proves those surfaces are safe to ship without changing backend
authorization, RBAC, masking, audit, runtime policy, provider review, high-risk confirmation, or
Keycloak credential ownership.

This slice must follow `docs/engineering/agent-development-process.md`. Implementation must use
subagent-driven or executing-plans workflow, test-first development, spec compliance checks,
audit/observability/security review, code quality review, and final verification before completion.

## Goals

- Add a deterministic Phase 6 release-gate evidence command and Node smoke report.
- Generate a sanitized Markdown evidence artifact covering UI, docs, API reference, accessibility,
  links, no-secret scans, route rendering, dark/mobile QA, and release notes.
- Add a tracked visual checklist artifact for customer, admin, docs, auth, profile, and mobile
  agent-entry surfaces across required viewports and theme states.
- Prove Markdoc-authored docs build or, if Slice 57 is not merged yet in the execution worktree,
  block the docs migration gate with sanitized evidence.
- Prove Scalar/OpenAPI reference rendering or, if Slice 58 is not merged yet in the execution
  worktree, block the API-reference gate with sanitized evidence.
- Keep local product route rendering checks deterministic and non-production. Route checks may use
  committed source markers by default and optional/manual sanitized evidence when local services are
  down.
- Add release notes describing the Docusaurus replacement, new docs URLs, API reference behavior,
  redirects, and operator-owned rollout boundary.

## Non-Goals

- Do not deploy production services, update DNS, purge caches, or promote the docs domain.
- Do not start or depend on production services.
- Do not require live provider MCPs, live OAuth providers, live Keycloak realms, external Redis, or
  production databases.
- Do not store tokens, cookies, auth codes, provider payloads, endpoint auth references, database
  URLs, Redis URLs, provider endpoint URLs, raw prompts, raw tool-call arguments, customer IDs,
  tenant IDs, account IDs, or unmasked provider/customer identifiers in evidence.
- Do not loosen authorization, admin RBAC, audit, masking, provider-review, or high-risk
  confirmation behavior.
- Do not replace Slices 57 or 58 implementation work. Slice 59 verifies those slices when present
  and blocks their release evidence when absent.

## Release Gate Model

Slice 59 uses source-derived local evidence plus optional sanitized operator/manual evidence. The
default command must not require running production services. It may inspect committed files,
package scripts, built artifacts, known docs routes, known product routes, and release notes.

The release report has one top-level status:

- `phase6ReleaseStatus`: `pass`, `blocked`, or `unsafe`.

It also has these independent evidence groups:

- `phase6_design_system_contract`
- `product_shell_auth_profile_contract`
- `customer_surface_route_rendering`
- `admin_surface_route_rendering`
- `docs_markdoc_build`
- `scalar_openapi_reference_render`
- `docs_redirects_and_links`
- `visual_checklist_artifact`
- `accessibility_evidence`
- `dark_mobile_visual_qa`
- `no_secret_scan`
- `release_notes`
- `command_evidence`

Status resolution:

- `unsafe` when any evidence input or rendered artifact contains sensitive-looking keys or values.
- `blocked` when required groups are missing, unexpected groups are supplied, or required groups
  remain `pending` or `blocked`.
- `pass` only when every required group is present and `pass`.

The CLI exits non-zero when `phase6ReleaseStatus` is `blocked` or `unsafe`. It prints only a generic
safe error message on unsafe input.

## Evidence Inputs

The command should derive default local evidence from committed files and marker checks, then accept
optional sanitized JSON for evidence that cannot be produced in a headless local run.

Environment inputs:

- `PHASE6_RELEASE_GATE_GENERATED_AT`: optional deterministic timestamp override.
- `PHASE6_RELEASE_GATE_MANUAL_EVIDENCE_JSON`: optional sanitized manual evidence JSON.
- `PHASE6_RELEASE_GATE_ROUTE_EVIDENCE_JSON`: optional sanitized route-render evidence JSON.
- `PHASE6_RELEASE_GATE_ACCESSIBILITY_EVIDENCE_JSON`: optional sanitized accessibility evidence JSON.
- `PHASE6_RELEASE_GATE_VISUAL_EVIDENCE_JSON`: optional sanitized dark/mobile/visual evidence JSON.

Manual evidence JSON must be arrays of objects with:

- `id`: required stable identifier from the allowed evidence IDs.
- `label`: required human-readable label.
- `status`: `pass`, `blocked`, `unsafe`, or `pending`.
- `evidence`: required short sanitized statement.
- `checks`: optional array with `id`, `label`, `status`, and `evidence`.

Unknown evidence IDs must not be accepted as pass conditions.

## Required Commands

The implementation should expose:

```bash
pnpm smoke:phase6:release-gate
```

Focused verification commands for the slice:

```bash
node --test scripts/smoke/phase-6-release-gate-report.test.mjs
pnpm smoke:phase6:release-gate
pnpm smoke:phase6:design-system
pnpm smoke:phase6:shell-auth-theme
pnpm lint
pnpm typecheck
pnpm test
git diff --check
```

Docs and API reference verification commands should be included in command evidence when the
corresponding package scripts exist:

```bash
pnpm build:docs
pnpm docs:openapi
```

If Slice 57 replaces Docusaurus with a new Markdoc app script name, the release-gate implementation
should assert and document that script name. If no Markdoc build script exists, the Markdoc evidence
group must be `blocked`, not silently skipped.

If Slice 58 adds a Scalar render/check script name, the release-gate implementation should assert
and document that script name. If no Scalar render/check script exists, the Scalar evidence group
must be `blocked`, not silently skipped.

## Artifact

Default output:

```text
docs/templates/phase-6-release-gate-evidence.md
```

The artifact contains:

- generated timestamp
- `phase6ReleaseStatus`
- evidence group summary table
- command evidence table
- visual checklist artifact path and status
- route render evidence table
- docs/Markdoc build evidence
- Scalar/OpenAPI render evidence
- docs redirect and link-check evidence
- accessibility evidence
- dark/mobile QA evidence
- no-secret scan evidence
- release notes path and status
- release boundaries
- sensitive evidence prohibition

All evidence text must be short summaries, never raw command output.

## Visual Checklist Artifact

Default tracked checklist path:

```text
docs/design/phase-6-release-gate-visual-checklist.md
```

The checklist extends `docs/design/phase-6-visual-qa-checklist.md` and must include checkbox rows
for:

- required viewports: 320, 375, 430, 600, 900, and 1200 px
- light theme
- dark theme
- hover/focus states where browser automation can exercise them
- customer routes: `/connectors`, `/connected`, `/permissions`,
  `/connectors/<provider>/<mcp>`, `/connectors/<provider>/<mcp>/connect`,
  `/connectors/<provider>/<mcp>/permissions`
- admin routes introduced by Slice 56
- profile/account route introduced by Slice 54
- auth-context and Keycloak handoff screens from Slice 54, without collecting credential values
- docs home, SDK guide, redirected legacy docs URL, and Scalar API reference route from Slices 57
  and 58
- mobile agent-entry connector approval flow
- screenshot/evidence references that are sanitized filenames or local artifact paths only

The checklist must state that screenshots and browser evidence cannot contain secrets, cookies,
auth codes, provider payloads, endpoint auth references, DB/Redis URLs, or real user/customer/org
identifiers.

## Route Render Checks

Route checks must not require production services. The default release report can pass source-level
route existence checks for committed route registrations and component markers. Browser/manual
route-render evidence is accepted only through sanitized optional JSON or generated local evidence.

If local services are running, an implementation may record sanitized route evidence such as:

- route path pattern
- HTTP status class such as `2xx` or `redirected`
- viewport label
- theme label
- sanitized screenshot artifact filename
- safe note such as `rendered without horizontal scroll`

If local services are down, route evidence should be `blocked` or `pending` with a safe statement
such as `Local web service was not running; operator must attach sanitized manual route evidence`.
The command must not start production services to satisfy this group.

## Link Checks

The release gate must verify:

- old Docusaurus docs URLs either redirect or have replacements after Slice 57
- internal Markdoc links resolve
- release-gate docs link to the evidence artifact and release notes
- Scalar/OpenAPI links resolve locally when the docs/API reference app is available
- no docs link evidence includes endpoint URLs with query strings or auth references

Preferred implementation: a deterministic local Markdown/Markdoc link scanner using repository
files and route maps. A browser crawler may be an optional supplement, not a required production
dependency.

## No-Secret Scan

The release report must reject sensitive-looking keys and values recursively before writing
Markdown. It must also run or document a no-secret scan over:

- `docs/templates/phase-6-release-gate-evidence.md`
- `docs/design/phase-6-release-gate-visual-checklist.md`
- release notes
- Markdoc docs content
- Scalar/OpenAPI artifact
- screenshot manifest or screenshot file names where applicable

Sensitive keys include:

- token, access token, refresh token, provider token
- auth code, authorization code, callback state, authorization header
- cookie, session, password, API key, client secret, private key
- credential reference, endpoint auth reference, endpoint URL
- database URL, Redis URL
- provider payload, provider response body, raw prompt, raw tool-call arguments
- user ID, customer ID, tenant ID, account ID, organization ID
- payment credential, card number

Sensitive values include:

- bearer/basic authorization values
- database or Redis connection URLs
- URLs containing query strings where the URL is not an approved docs route
- common credential assignments such as `client_secret=`, `access_token=`, `refresh_token=`,
  `password=`, `api_key=`, `session=`, `state=`, or `code=`
- provider response/raw prompt/raw tool-call argument phrases
- card-like digit sequences
- common public/private key prefixes

Unsafe evidence must produce only a generic safe error message. The unsafe value must never be
echoed to stdout, stderr, logs, Markdown, or test snapshots.

## Accessibility Evidence

The gate must include evidence for:

- keyboard navigation through customer, admin, docs, profile, and auth handoff screens
- visible focus rings on buttons, links, tabs, menus, forms, drawers, and icon buttons
- accessible names for icon-only controls
- text contrast, muted text contrast, chip contrast, disabled contrast, and focus-ring contrast
- touch target review for mobile customer authorization and docs/API reference routes
- no hover-only disclosure on mobile

Automated accessibility checks may be source-derived or browser-derived. Manual evidence is allowed
when browser automation is unavailable, but it must use sanitized JSON and must remain blocked until
the required surfaces are covered.

## Dark And Mobile QA

Dark/mobile evidence must cover:

- no light-gray hover rows in dark mode
- centered icons, chip dots, status indicators, and avatar initials
- readable code panels and API reference panels in dark mode
- dropdowns and drawers with visible focus state and no clipped controls
- mobile layouts with no horizontal scroll at required widths
- customer authorization primary actions at least 44px tall where directly actionable
- docs and Scalar reference usable on mobile

## Release Notes

Default release notes path:

```text
docs/release-notes/phase-6-ui-docs-modernization.md
```

Release notes must explain:

- MCP Nexus UI refresh scope
- Docusaurus replacement by Markdoc-authored docs
- new docs URL structure and important redirects
- Scalar-backed API reference behavior
- unchanged backend authorization, RBAC, audit, masking, provider-review, high-risk confirmation,
  and Keycloak credential ownership
- operator-owned production rollout boundary for hosting, DNS, cache, and domain promotion

Release notes must not include secrets, raw endpoint references, provider payloads, real tenant or
customer identifiers, or production infrastructure values.

## Audit And Observability Eligibility

Audit eligibility: not applicable for runtime audit-event creation because Slice 59 is an offline
release-gate evidence generator, docs/checklist artifact, and release notes. The gate must verify
that Phase 6 did not weaken existing audit-sensitive product behavior.

Observability eligibility: applicable because this is a release-gate command that CI/operators use
to diagnose release readiness. It must emit deterministic statuses, safe evidence group names,
generic unsafe-evidence errors, and enough sanitized blocked-state context to identify missing
evidence without exposing sensitive material.

Security/masking eligibility: applicable. All evidence inputs, command output, generated Markdown,
manual JSON, route evidence, visual evidence, accessibility evidence, release notes, and link-scan
results must be sanitized before persistence.

## Completion Criteria

- `pnpm smoke:phase6:release-gate` exists and writes
  `docs/templates/phase-6-release-gate-evidence.md`.
- The smoke report has test coverage for status resolution, required evidence IDs, optional manual
  evidence, missing Markdoc/Scalar gates, unsafe evidence rejection, package script exposure, visual
  checklist presence, and release notes presence.
- The visual checklist artifact exists and covers all required viewports, themes, surfaces, and
  sensitive-evidence rules.
- Route render checks are present and do not require production services.
- Markdoc build evidence is pass only when the Markdoc build command exists and succeeds or blocked
  when absent.
- Scalar/OpenAPI render evidence is pass only when the render/check command exists and succeeds or
  blocked when absent.
- Link-check and no-secret scan evidence is generated or safely blocked with instructions.
- Accessibility and dark/mobile QA evidence is generated or safely blocked with instructions.
- Release notes exist and document docs migration, redirects, Scalar API reference, unchanged
  security boundaries, and operator-owned rollout.
- Final verification runs focused smoke tests, release-gate command, Phase 6 contract smokes, lint,
  typecheck, tests, and `git diff --check`.
