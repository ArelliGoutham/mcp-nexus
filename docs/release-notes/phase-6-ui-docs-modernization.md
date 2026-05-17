# Phase 6 UI And Docs Modernization Release Notes

## Summary

Phase 6 introduces the MCP Nexus UI refresh across product surfaces and prepares the documentation
platform migration for release-gate validation. The release remains blocked until
`docs/templates/phase-6-release-gate-evidence.md` reports `phase6ReleaseStatus: pass`.

## What Changed

- Product shell, customer connector screens, admin governance screens, account/profile surfaces,
  and auth handoff states move to the MCP Nexus visual system.
- The release gate records route-render, visual, accessibility, dark-mode, mobile, link, command,
  and no-secret evidence with sanitized summaries only.
- Local browser evidence can be supplied manually when local services are unavailable.

## Docs Migration

Markdoc-authored docs replace Docusaurus as the Phase 6 documentation direction. The new docs URL
structure is expected to keep stable authored pages for home, guides, validation, SDK guidance, and
API reference entry points while redirecting legacy documentation paths to their replacements.
The new docs URL structure must be validated before release.

## API Reference

The API reference moves to a Scalar-backed API reference rendered from the generated OpenAPI
artifact. Test-request behavior remains disabled or gated by Slice 58 evidence, and generated
OpenAPI remains the source artifact for endpoint documentation.

## Redirects

Legacy Docusaurus validation, guide, and generated API-reference routes must redirect or map to
replacement docs routes before Phase 6 can ship. Redirect and link evidence is recorded in the
release-gate artifact without raw endpoint URLs or query-string examples.

## Security Boundaries Unchanged

backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, and Keycloak
credential ownership remain unchanged by this UI and docs modernization. The release gate does not
loosen runtime policy, provider approval, endpoint review, token handling, or admin authorization.
backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, and Keycloak credential ownership remain unchanged.

## Operator Rollout

Production hosting, DNS, cache invalidation, docs domain promotion, and release communications are
an operator-owned production rollout. Slice 59 records local and sanitized evidence only; it does
not deploy production infrastructure or start long-running services.

## Validation Evidence

Primary evidence lives at `docs/templates/phase-6-release-gate-evidence.md`. Visual QA tracking
lives at `docs/design/phase-6-release-gate-visual-checklist.md`. Evidence statements must remain
short, sanitized summaries and must not include credential material, raw provider data, or real
customer, tenant, account, or organization identifiers.
