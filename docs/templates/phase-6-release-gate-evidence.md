# Phase 6 Release Gate Evidence

Generated at: 2026-05-18T00:00:00.000Z
phase6ReleaseStatus: pass
Command evidence status: pass

## Evidence Group Summary

| Group | Status | Evidence |
| --- | --- | --- |
| phase6_design_system_contract | pass | 4 source artifact(s) and 3 marker(s) verified. |
| product_shell_auth_profile_contract | pass | 5 source artifact(s) and 3 marker(s) verified. |
| customer_surface_route_rendering | pass | 5 source artifact(s) and 3 marker(s) verified. |
| admin_surface_route_rendering | pass | 6 source artifact(s) and 3 marker(s) verified. |
| docs_markdoc_build | pass | 5 source artifact(s) and 3 marker(s) verified. |
| scalar_openapi_reference_render | pass | 4 source artifact(s) and 3 marker(s) verified. |
| docs_redirects_and_links | pass | 7 source artifact(s) and 7 marker(s) verified. |
| visual_checklist_artifact | pass | docs/design/phase-6-release-gate-visual-checklist.md contains required release-gate markers. |
| release_notes | pass | docs/release-notes/phase-6-ui-docs-modernization.md contains required release-gate markers. |
| no_secret_scan | pass | Evidence artifacts, visual checklist, release notes, Markdoc/docs content, OpenAPI artifacts, and screenshot names are scanned for unsafe values. |
| accessibility_evidence | pass | Keyboard navigation, visible focus, icon-only accessible names, contrast, mobile touch targets, and mobile disclosure behavior were reviewed with sanitized local evidence. |
| dark_mobile_visual_qa | pass | Dark rows, icon alignment, chips, code panels, drawers, horizontal scroll, mobile authorization actions, and docs/API usability were reviewed with sanitized local evidence. |
| command_evidence | pass | All release-gate commands completed with sanitized command summaries. |

## Command Evidence

| Command | Status | Evidence |
| --- | --- | --- |
| node --test scripts/smoke/phase-6-release-gate-report.test.mjs | pass | phase6_release_gate_tests completed with sanitized local command evidence. |
| pnpm smoke:phase6:release-gate | pass | phase6_release_gate completed with sanitized local command evidence. |
| pnpm smoke:phase6:design-system | pass | phase6_design_system completed with sanitized local command evidence. |
| pnpm smoke:phase6:shell-auth-theme | pass | phase6_shell_auth_theme completed with sanitized local command evidence. |
| pnpm build:docs | pass | build_docs completed with sanitized local command evidence. |
| pnpm docs:openapi | pass | docs_openapi completed with sanitized local command evidence. |
| pnpm lint | pass | pnpm_lint completed with sanitized local command evidence. |
| pnpm typecheck | pass | pnpm_typecheck completed with sanitized local command evidence. |
| pnpm test | pass | pnpm_test completed with sanitized local command evidence. |
| git diff --check | pass | git_diff_check completed with sanitized local command evidence. |

## Visual Checklist

| Artifact | Status | Evidence |
| --- | --- | --- |
| docs/design/phase-6-release-gate-visual-checklist.md | pass | docs/design/phase-6-release-gate-visual-checklist.md contains required release-gate markers. |

## Route Render Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| customer_surface_route_rendering | pass | 5 source artifact(s) and 3 marker(s) verified. |
| admin_surface_route_rendering | pass | 6 source artifact(s) and 3 marker(s) verified. |
| product_shell_auth_profile_contract | pass | 5 source artifact(s) and 3 marker(s) verified. |

## Docs And Markdoc Build Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| docs_markdoc_build | pass | 5 source artifact(s) and 3 marker(s) verified. |
| docs_redirects_and_links | pass | 7 source artifact(s) and 7 marker(s) verified. |

## Scalar And OpenAPI Render Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| scalar_openapi_reference_render | pass | 4 source artifact(s) and 3 marker(s) verified. |

## Accessibility Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| accessibility_evidence | pass | Keyboard navigation, visible focus, icon-only accessible names, contrast, mobile touch targets, and mobile disclosure behavior were reviewed with sanitized local evidence. |

## Dark And Mobile QA Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| dark_mobile_visual_qa | pass | Dark rows, icon alignment, chips, code panels, drawers, horizontal scroll, mobile authorization actions, and docs/API usability were reviewed with sanitized local evidence. |

## No-Secret Scan Evidence

| Group | Status | Evidence |
| --- | --- | --- |
| no_secret_scan | pass | Evidence artifacts, visual checklist, release notes, Markdoc/docs content, OpenAPI artifacts, and screenshot names are scanned for unsafe values. |

## Release Notes

| Group | Status | Evidence |
| --- | --- | --- |
| release_notes | pass | docs/release-notes/phase-6-ui-docs-modernization.md contains required release-gate markers. |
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

- pass: apps/docs/next.config.mjs exists - apps/docs/next.config.mjs source artifact present
- pass: apps/docs/src/app/page.tsx exists - apps/docs/src/app/page.tsx source artifact present
- pass: apps/docs/src/content/docs/index.mdoc exists - apps/docs/src/content/docs/index.mdoc source artifact present
- pass: apps/docs/src/components/markdoc-renderer.tsx exists - apps/docs/src/components/markdoc-renderer.tsx source artifact present
- pass: apps/docs/package.json exists - apps/docs/package.json source artifact present
- pass: docs_markdoc_build marker withMarkdoc - docs_markdoc_build marker present: withMarkdoc
- pass: docs_markdoc_build marker @markdoc/next.js - docs_markdoc_build marker present: @markdoc/next.js
- pass: docs_markdoc_build marker build - docs_markdoc_build marker present: build
- pass: pnpm build:docs script - Docs build script is present.

### Scalar OpenAPI reference render

- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json source artifact present
- pass: apps/docs/src/app/api-reference/page.tsx exists - apps/docs/src/app/api-reference/page.tsx source artifact present
- pass: apps/docs/src/components/api-reference/scalar-api-reference.tsx exists - apps/docs/src/components/api-reference/scalar-api-reference.tsx source artifact present
- pass: apps/docs/src/lib/api-reference/scalar-config.ts exists - apps/docs/src/lib/api-reference/scalar-config.ts source artifact present
- pass: scalar_openapi_reference_render marker Scalar - scalar_openapi_reference_render marker present: Scalar
- pass: scalar_openapi_reference_render marker openapi - scalar_openapi_reference_render marker present: openapi
- pass: scalar_openapi_reference_render marker tryIt - scalar_openapi_reference_render marker present: tryIt
- pass: pnpm docs:openapi script - OpenAPI docs script is present.

### Docs redirects and link checks

- pass: apps/docs/next.config.mjs exists - apps/docs/next.config.mjs source artifact present
- pass: apps/docs/src/lib/docs-routes.json exists - apps/docs/src/lib/docs-routes.json source artifact present
- pass: apps/docs/src/content/docs/index.mdoc exists - apps/docs/src/content/docs/index.mdoc source artifact present
- pass: apps/docs/src/components/docs-shell.tsx exists - apps/docs/src/components/docs-shell.tsx source artifact present
- pass: apps/docs/package.json exists - apps/docs/package.json source artifact present
- pass: apps/docs/scripts/check-docs-routes.mjs exists - apps/docs/scripts/check-docs-routes.mjs source artifact present
- pass: apps/docs/scripts/check-docs-links.mjs exists - apps/docs/scripts/check-docs-links.mjs source artifact present
- pass: docs_redirects_and_links marker redirects - docs_redirects_and_links marker present: redirects
- pass: docs_redirects_and_links marker /docs - docs_redirects_and_links marker present: /docs
- pass: docs_redirects_and_links marker /api-reference - docs_redirects_and_links marker present: /api-reference
- pass: docs_redirects_and_links marker check:routes - docs_redirects_and_links marker present: check:routes
- pass: docs_redirects_and_links marker check:links - docs_redirects_and_links marker present: check:links
- pass: docs_redirects_and_links apps/docs/scripts/check-docs-routes.mjs marker Missing redirect - docs_redirects_and_links apps/docs/scripts/check-docs-routes.mjs marker present: Missing redirect
- pass: docs_redirects_and_links apps/docs/scripts/check-docs-links.mjs marker missing internal page - docs_redirects_and_links apps/docs/scripts/check-docs-links.mjs marker present: missing internal page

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

### Phase 6 UI and docs modernization release notes

- pass: docs/release-notes/phase-6-ui-docs-modernization.md exists - docs/release-notes/phase-6-ui-docs-modernization.md artifact present
- pass: release_notes marker Summary - release_notes marker present: Summary
- pass: release_notes marker What Changed - release_notes marker present: What Changed
- pass: release_notes marker Docs Migration - release_notes marker present: Docs Migration
- pass: release_notes marker API Reference - release_notes marker present: API Reference
- pass: release_notes marker Redirects - release_notes marker present: Redirects
- pass: release_notes marker Security Boundaries Unchanged - release_notes marker present: Security Boundaries Unchanged
- pass: release_notes marker Operator Rollout - release_notes marker present: Operator Rollout
- pass: release_notes marker Validation Evidence - release_notes marker present: Validation Evidence
- pass: release_notes marker MCP Nexus UI refresh - release_notes marker present: MCP Nexus UI refresh
- pass: release_notes marker Markdoc-authored docs replace Docusaurus - release_notes marker present: Markdoc-authored docs replace Docusaurus
- pass: release_notes marker Scalar-backed API reference - release_notes marker present: Scalar-backed API reference
- pass: release_notes marker operator-owned production rollout - release_notes marker present: operator-owned production rollout

### No-secret scan evidence

- pass: docs/templates/phase-6-release-gate-evidence.md exists - docs/templates/phase-6-release-gate-evidence.md scanned with no unsafe values
- pass: docs/design/phase-6-release-gate-visual-checklist.md exists - docs/design/phase-6-release-gate-visual-checklist.md scanned with no unsafe values
- pass: docs/release-notes/phase-6-ui-docs-modernization.md exists - docs/release-notes/phase-6-ui-docs-modernization.md scanned with no unsafe values
- pass: apps/docs/src/content exists - apps/docs/src/content recursively scanned 40 file(s) with no unsafe values
- pass: apps/docs/src exists - apps/docs/src recursively scanned 67 file(s) with no unsafe values
- pass: apps/docs/static/openapi/pine-connect-api.json exists - apps/docs/static/openapi/pine-connect-api.json scanned with no unsafe values

### Accessibility evidence

- pass: Keyboard navigation - Keyboard navigation was reviewed without recording sensitive user data.
- pass: Visible focus - Visible focus was reviewed without recording sensitive user data.
- pass: Accessible names - Accessible names was reviewed without recording sensitive user data.
- pass: Contrast - Contrast was reviewed without recording sensitive user data.
- pass: Touch targets - Touch targets was reviewed without recording sensitive user data.
- pass: Mobile disclosure behavior - Mobile disclosure behavior was reviewed without recording sensitive user data.

### Dark and mobile visual QA

- pass: Dark rows - Dark rows was reviewed without recording sensitive user data.
- pass: Icon alignment - Icon alignment was reviewed without recording sensitive user data.
- pass: Chips and code panels - Chips and code panels was reviewed without recording sensitive user data.
- pass: Drawers - Drawers was reviewed without recording sensitive user data.
- pass: No horizontal scroll - No horizontal scroll was reviewed without recording sensitive user data.
- pass: Mobile authorization actions - Mobile authorization actions was reviewed without recording sensitive user data.
- pass: Docs and API usability - Docs and API usability was reviewed without recording sensitive user data.

### Required command evidence

- pass: node --test scripts/smoke/phase-6-release-gate-report.test.mjs - phase6_release_gate_tests completed with sanitized local command evidence.
- pass: pnpm smoke:phase6:release-gate - phase6_release_gate completed with sanitized local command evidence.
- pass: pnpm smoke:phase6:design-system - phase6_design_system completed with sanitized local command evidence.
- pass: pnpm smoke:phase6:shell-auth-theme - phase6_shell_auth_theme completed with sanitized local command evidence.
- pass: pnpm build:docs - build_docs completed with sanitized local command evidence.
- pass: pnpm docs:openapi - docs_openapi completed with sanitized local command evidence.
- pass: pnpm lint - pnpm_lint completed with sanitized local command evidence.
- pass: pnpm typecheck - pnpm_typecheck completed with sanitized local command evidence.
- pass: pnpm test - pnpm_test completed with sanitized local command evidence.
- pass: git diff --check - git_diff_check completed with sanitized local command evidence.

## Release Boundaries

This report is generated from committed Phase 6 UI, docs, API-reference, route, accessibility, visual QA, link, no-secret, release-note, and command evidence plus optional sanitized operator evidence.

A passing Phase 6 release status means every required evidence group is present and pass. Blocked Markdoc, Scalar, route, accessibility, visual, link, command, or release-note evidence blocks the release.

This gate does not deploy production services, update DNS, purge caches, promote the docs domain, call live provider MCPs, call OAuth providers, start Keycloak, start Redis, connect to production databases, or change backend authorization behavior.

Backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, runtime policy, and Keycloak credential ownership remain unchanged by this release gate.

## Sensitive Evidence Prohibition

Do not include provider access credentials, refresh credentials, authorization codes, callback state, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, endpoint auth references, database URLs, Redis URLs, endpoint URLs with query strings, provider payloads, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, tenant identifiers, account identifiers, organization identifiers, payment credentials, card numbers, or real provider/customer/org identifiers in this evidence file.
