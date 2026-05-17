# Phase 6 Release Gate Evidence

Generated at: 2026-05-18T00:00:00.000Z
phase6ReleaseStatus: blocked
Command evidence status: pending

## Evidence Group Summary

| Group                               | Status  | Evidence                                                                                                                                                              |
| ----------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| phase6_design_system_contract       | pass    | 4 source artifact(s) and 3 marker(s) verified.                                                                                                                        |
| product_shell_auth_profile_contract | pass    | 5 source artifact(s) and 3 marker(s) verified.                                                                                                                        |
| customer_surface_route_rendering    | pass    | 5 source artifact(s) and 3 marker(s) verified.                                                                                                                        |
| admin_surface_route_rendering       | pass    | 6 source artifact(s) and 3 marker(s) verified.                                                                                                                        |
| docs_markdoc_build                  | blocked | Slice 57 Markdoc source artifacts are not present or command evidence is blocked.                                                                                     |
| scalar_openapi_reference_render     | blocked | Slice 58 Scalar source artifacts are not present or command evidence is blocked.                                                                                      |
| docs_redirects_and_links            | blocked | Docs redirect and link source evidence is missing or blocked.                                                                                                         |
| visual_checklist_artifact           | pass    | docs/design/phase-6-release-gate-visual-checklist.md contains required release-gate markers.                                                                          |
| accessibility_evidence              | pass    | 1 source artifact(s) and 4 marker(s) verified.                                                                                                                        |
| dark_mobile_visual_qa               | pass    | 1 source artifact(s) and 3 marker(s) verified.                                                                                                                        |
| release_notes                       | pass    | 1 source artifact(s) and 2 marker(s) verified.                                                                                                                        |
| no_secret_scan                      | blocked | Evidence artifacts, visual checklist, release notes, Markdoc/docs content, OpenAPI artifacts, and screenshot names are scanned or queued for sanitized scan evidence. |
| command_evidence                    | pending | 10 release-gate command check(s) recorded with sanitized summaries.                                                                                                   |

## Command Evidence

| Command                                                        | Status  | Evidence                                                                        |
| -------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------- |
| node --test scripts/smoke/phase-6-release-gate-report.test.mjs | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase6:release-gate                                 | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase6:design-system                                | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm smoke:phase6:shell-auth-theme                             | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm build:docs                                                | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm docs:openapi                                              | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm lint                                                      | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm typecheck                                                 | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| pnpm test                                                      | pending | Operator has not supplied sanitized command evidence for this release gate run. |
| git diff --check                                               | pending | Operator has not supplied sanitized command evidence for this release gate run. |

## Visual Checklist

| Artifact                                             | Status | Evidence                                                                                     |
| ---------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| docs/design/phase-6-release-gate-visual-checklist.md | pass   | docs/design/phase-6-release-gate-visual-checklist.md contains required release-gate markers. |

## Route Render Evidence

| Group                               | Status | Evidence                                       |
| ----------------------------------- | ------ | ---------------------------------------------- |
| customer_surface_route_rendering    | pass   | 5 source artifact(s) and 3 marker(s) verified. |
| admin_surface_route_rendering       | pass   | 6 source artifact(s) and 3 marker(s) verified. |
| product_shell_auth_profile_contract | pass   | 5 source artifact(s) and 3 marker(s) verified. |

## Docs And Markdoc Build Evidence

| Group                    | Status  | Evidence                                                                          |
| ------------------------ | ------- | --------------------------------------------------------------------------------- |
| docs_markdoc_build       | blocked | Slice 57 Markdoc source artifacts are not present or command evidence is blocked. |
| docs_redirects_and_links | blocked | Docs redirect and link source evidence is missing or blocked.                     |

## Scalar And OpenAPI Render Evidence

| Group                           | Status  | Evidence                                                                         |
| ------------------------------- | ------- | -------------------------------------------------------------------------------- |
| scalar_openapi_reference_render | blocked | Slice 58 Scalar source artifacts are not present or command evidence is blocked. |

## Accessibility Evidence

| Group                  | Status | Evidence                                       |
| ---------------------- | ------ | ---------------------------------------------- |
| accessibility_evidence | pass   | 1 source artifact(s) and 4 marker(s) verified. |

## Dark And Mobile QA Evidence

| Group                 | Status | Evidence                                       |
| --------------------- | ------ | ---------------------------------------------- |
| dark_mobile_visual_qa | pass   | 1 source artifact(s) and 3 marker(s) verified. |

## No-Secret Scan Evidence

| Group          | Status  | Evidence                                                                                                                                                              |
| -------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| no_secret_scan | blocked | Evidence artifacts, visual checklist, release notes, Markdoc/docs content, OpenAPI artifacts, and screenshot names are scanned or queued for sanitized scan evidence. |

## Release Notes

| Group         | Status | Evidence                                       |
| ------------- | ------ | ---------------------------------------------- |
| release_notes | pass   | 1 source artifact(s) and 2 marker(s) verified. |

## Evidence Details

### Phase 6 design system contract

- pass: scripts/smoke/phase-6-design-system-contract.test.mjs exists - scripts/smoke/phase-6-design-system-contract.test.mjs source artifact present
- pass: docs/design/mcp-nexus-interface-design-system.md exists - docs/design/mcp-nexus-interface-design-system.md source artifact present
- pass: apps/web/src/styles/mcp-nexus-tokens.css exists - apps/web/src/styles/mcp-nexus-tokens.css source artifact present
- pass: apps/web/src/styles/mcp-nexus-primitives.css exists - apps/web/src/styles/mcp-nexus-primitives.css source artifact present
- pass: phase6_design_system_contract marker MCP Nexus - phase6_design_system_contract marker present: MCP Nexus
- pass: phase6_design_system_contract marker tokens - phase6_design_system_contract marker present: tokens
- pass: phase6_design_system_contract marker primitives - phase6_design_system_contract marker present: primitives

### Product shell, auth, profile, and Keycloak handoff contract

- pass: scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs exists - scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs source artifact present
- pass: docs/superpowers/plans/2026-05-17-slice-54-product-shell-profile-auth-theme.md exists - docs/superpowers/plans/2026-05-17-slice-54-product-shell-profile-auth-theme.md source artifact present
- pass: apps/web/src/components/account-view.tsx exists - apps/web/src/components/account-view.tsx source artifact present
- pass: apps/web/src/app/auth/pine-connect/page.tsx exists - apps/web/src/app/auth/pine-connect/page.tsx source artifact present
- pass: infra/keycloak/themes/pine-connect/login/theme.properties exists - infra/keycloak/themes/pine-connect/login/theme.properties source artifact present
- pass: product_shell_auth_profile_contract marker profile - product_shell_auth_profile_contract marker present: profile
- pass: product_shell_auth_profile_contract marker account - product_shell_auth_profile_contract marker present: account
- pass: product_shell_auth_profile_contract marker Keycloak - product_shell_auth_profile_contract marker present: Keycloak

### Customer surface route rendering

- pass: apps/web/src/app/connectors/page.tsx exists - apps/web/src/app/connectors/page.tsx source artifact present
- pass: apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx exists - apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx source artifact present
- pass: apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx exists - apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx source artifact present
- pass: apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx exists - apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx source artifact present
- pass: apps/web/src/components/connected-connectors-view.tsx exists - apps/web/src/components/connected-connectors-view.tsx source artifact present
- pass: customer_surface_route_rendering marker /connectors - customer_surface_route_rendering marker present: /connectors
- pass: customer_surface_route_rendering marker permissions - customer_surface_route_rendering marker present: permissions
- pass: customer_surface_route_rendering marker connected - customer_surface_route_rendering marker present: connected

### Admin surface route rendering

- pass: apps/web/src/app/admin/providers/page.tsx exists - apps/web/src/app/admin/providers/page.tsx source artifact present
- pass: apps/web/src/app/admin/audit/page.tsx exists - apps/web/src/app/admin/audit/page.tsx source artifact present
- pass: apps/web/src/app/admin/operations/page.tsx exists - apps/web/src/app/admin/operations/page.tsx source artifact present
- pass: apps/web/src/app/admin/security/page.tsx exists - apps/web/src/app/admin/security/page.tsx source artifact present
- pass: apps/web/src/components/admin/admin-registry-overview.tsx exists - apps/web/src/components/admin/admin-registry-overview.tsx source artifact present
- pass: docs/superpowers/plans/2026-05-18-slice-56-admin-ui-redesign.md exists - docs/superpowers/plans/2026-05-18-slice-56-admin-ui-redesign.md source artifact present
- pass: admin_surface_route_rendering marker admin - admin_surface_route_rendering marker present: admin
- pass: admin_surface_route_rendering marker audit - admin_surface_route_rendering marker present: audit
- pass: admin_surface_route_rendering marker operations - admin_surface_route_rendering marker present: operations

### Markdoc docs build

- blocked: apps/docs/next.config.mjs exists - apps/docs/next.config.mjs source artifact missing
- blocked: apps/docs/src/app/page.md exists - apps/docs/src/app/page.md source artifact missing
- pass: apps/docs/package.json exists - apps/docs/package.json source artifact present
- blocked: docs_markdoc_build marker withMarkdoc - docs_markdoc_build marker missing: withMarkdoc
- blocked: docs_markdoc_build marker @markdoc/next.js - docs_markdoc_build marker missing: @markdoc/next.js
- pass: docs_markdoc_build marker build - docs_markdoc_build marker present: build
- pass: pnpm build:docs script - Docs build script is present.

### Scalar OpenAPI reference render

- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json source artifact present
- blocked: apps/docs/src/app/api-reference/page.tsx exists - apps/docs/src/app/api-reference/page.tsx source artifact missing
- blocked: apps/docs/src/components/api-reference/scalar-api-reference.tsx exists - apps/docs/src/components/api-reference/scalar-api-reference.tsx source artifact missing
- blocked: apps/docs/src/lib/api-reference/scalar-config.ts exists - apps/docs/src/lib/api-reference/scalar-config.ts source artifact missing
- blocked: scalar_openapi_reference_render marker Scalar - scalar_openapi_reference_render marker missing: Scalar
- pass: scalar_openapi_reference_render marker openapi - scalar_openapi_reference_render marker present: openapi
- blocked: scalar_openapi_reference_render marker tryIt - scalar_openapi_reference_render marker missing: tryIt
- pass: pnpm docs:openapi script - OpenAPI docs script is present.

### Docs redirects and link checks

- blocked: apps/docs/next.config.mjs exists - apps/docs/next.config.mjs source artifact missing
- pass: apps/docs/package.json exists - apps/docs/package.json source artifact present
- blocked: docs_redirects_and_links marker redirects - docs_redirects_and_links marker missing: redirects
- pass: docs_redirects_and_links marker /docs - docs_redirects_and_links marker present: /docs
- blocked: docs_redirects_and_links marker /api-reference - docs_redirects_and_links marker missing: /api-reference

### Phase 6 release-gate visual checklist artifact

- pass: docs/design/phase-6-release-gate-visual-checklist.md exists - docs/design/phase-6-release-gate-visual-checklist.md artifact present
- pass: visual_checklist_artifact marker 320px - visual_checklist_artifact marker present: 320px
- pass: visual_checklist_artifact marker 375px - visual_checklist_artifact marker present: 375px
- pass: visual_checklist_artifact marker 430px - visual_checklist_artifact marker present: 430px
- pass: visual_checklist_artifact marker 600px - visual_checklist_artifact marker present: 600px
- pass: visual_checklist_artifact marker 900px - visual_checklist_artifact marker present: 900px
- pass: visual_checklist_artifact marker 1200px - visual_checklist_artifact marker present: 1200px
- pass: visual_checklist_artifact marker Light theme - visual_checklist_artifact marker present: Light theme
- pass: visual_checklist_artifact marker Dark theme - visual_checklist_artifact marker present: Dark theme
- pass: visual_checklist_artifact marker /connectors/<provider>/<mcp>/permissions - visual_checklist_artifact marker present: /connectors/<provider>/<mcp>/permissions
- pass: visual_checklist_artifact marker Admin routes - visual_checklist_artifact marker present: Admin routes
- pass: visual_checklist_artifact marker Profile and account - visual_checklist_artifact marker present: Profile and account
- pass: visual_checklist_artifact marker Auth context and Keycloak handoff - visual_checklist_artifact marker present: Auth context and Keycloak handoff
- pass: visual_checklist_artifact marker Docs home - visual_checklist_artifact marker present: Docs home
- pass: visual_checklist_artifact marker SDK guide - visual_checklist_artifact marker present: SDK guide
- pass: visual_checklist_artifact marker Scalar API reference - visual_checklist_artifact marker present: Scalar API reference
- pass: visual_checklist_artifact marker mobile agent-entry connector approval - visual_checklist_artifact marker present: mobile agent-entry connector approval
- pass: visual_checklist_artifact marker No screenshot or browser evidence may contain secrets - visual_checklist_artifact marker present: No screenshot or browser evidence may contain secrets
- pass: visual_checklist_artifact marker | [ ] - visual_checklist_artifact marker present: | [ ]

### Accessibility evidence

- pass: docs/design/phase-6-release-gate-visual-checklist.md exists - docs/design/phase-6-release-gate-visual-checklist.md source artifact present
- pass: accessibility_evidence marker keyboard navigation - accessibility_evidence marker present: keyboard navigation
- pass: accessibility_evidence marker visible focus - accessibility_evidence marker present: visible focus
- pass: accessibility_evidence marker accessible names - accessibility_evidence marker present: accessible names
- pass: accessibility_evidence marker contrast - accessibility_evidence marker present: contrast

### Dark and mobile visual QA

- pass: docs/design/phase-6-release-gate-visual-checklist.md exists - docs/design/phase-6-release-gate-visual-checklist.md source artifact present
- pass: dark_mobile_visual_qa marker dark-mode hover rows - dark_mobile_visual_qa marker present: dark-mode hover rows
- pass: dark_mobile_visual_qa marker no horizontal scroll - dark_mobile_visual_qa marker present: no horizontal scroll
- pass: dark_mobile_visual_qa marker mobile agent-entry - dark_mobile_visual_qa marker present: mobile agent-entry

### Phase 6 UI and docs modernization release notes

- pass: docs/release-notes/phase-6-ui-docs-modernization.md exists - docs/release-notes/phase-6-ui-docs-modernization.md source artifact present
- pass: release_notes marker Markdoc-authored docs replace Docusaurus - release_notes marker present: Markdoc-authored docs replace Docusaurus
- pass: release_notes marker Scalar-backed API reference - release_notes marker present: Scalar-backed API reference

### No-secret scan evidence

- pass: docs/templates/phase-6-release-gate-evidence.md exists - docs/templates/phase-6-release-gate-evidence.md scanned with no unsafe values
- pass: docs/design/phase-6-release-gate-visual-checklist.md exists - docs/design/phase-6-release-gate-visual-checklist.md scanned with no unsafe values
- pass: docs/release-notes/phase-6-ui-docs-modernization.md exists - docs/release-notes/phase-6-ui-docs-modernization.md scanned with no unsafe values
- pending: apps/docs/content no-secret scan - apps/docs/content not present in this worktree or generated after this run.
- pending: apps/docs/src scan scope - apps/docs/src directory scan requires operator command evidence.
- blocked: apps/docs/static/openapi/pine-connect-api.json no-secret scan - apps/docs/static/openapi/pine-connect-api.json requires sanitized operator review before release.

### Required command evidence

- pending: node --test scripts/smoke/phase-6-release-gate-report.test.mjs - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm smoke:phase6:release-gate - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm smoke:phase6:design-system - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm smoke:phase6:shell-auth-theme - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm build:docs - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm docs:openapi - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm lint - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm typecheck - Operator has not supplied sanitized command evidence for this release gate run.
- pending: pnpm test - Operator has not supplied sanitized command evidence for this release gate run.
- pending: git diff --check - Operator has not supplied sanitized command evidence for this release gate run.

## Release Boundaries

This report is generated from committed Phase 6 UI, docs, API-reference, route, accessibility, visual QA, link, no-secret, release-note, and command evidence plus optional sanitized operator evidence.

A passing Phase 6 release status means every required evidence group is present and pass. Blocked Markdoc, Scalar, route, accessibility, visual, link, command, or release-note evidence blocks the release.

This gate does not deploy production services, update DNS, purge caches, promote the docs domain, call live provider MCPs, call OAuth providers, start Keycloak, start Redis, connect to production databases, or change backend authorization behavior.

Backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, runtime policy, and Keycloak credential ownership remain unchanged by this release gate.

## Sensitive Evidence Prohibition

Do not include provider access credentials, refresh credentials, authorization codes, callback state, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, endpoint auth references, database URLs, Redis URLs, endpoint URLs with query strings, provider payloads, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, tenant identifiers, account identifiers, organization identifiers, payment credentials, card numbers, or real provider/customer/org identifiers in this evidence file.
