# Phase 6 Release Gate Visual Checklist

Status: required release-gate artifact for Slice 59
Extends: `docs/design/phase-6-visual-qa-checklist.md`
Evidence artifact: `docs/templates/phase-6-release-gate-evidence.md`

No screenshot or browser evidence may contain secrets, cookies, auth codes, provider payloads,
endpoint auth references, DB/Redis URLs, provider endpoint URLs, raw prompts, raw tool-call
arguments, or real user/customer/org identifiers. Screenshot references must be sanitized local
artifact paths such as `phase6/customer-connectors-375-dark.png`.

## Required Viewports

| Viewport   | Light theme | Dark theme  | Hover/focus states | Evidence slot                   |
| ---------- | ----------- | ----------- | ------------------ | ------------------------------- |
| [ ] 320px  | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-320-safe.png`  |
| [ ] 375px  | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-375-safe.png`  |
| [ ] 430px  | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-430-safe.png`  |
| [ ] 600px  | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-600-safe.png`  |
| [ ] 900px  | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-900-safe.png`  |
| [ ] 1200px | [ ] checked | [ ] checked | [ ] checked        | `phase6/viewport-1200-safe.png` |

## Customer Routes

| Route pattern                                  | Light theme | Dark theme | Mobile | Hover/focus states | Evidence slot                                    |
| ---------------------------------------------- | ----------- | ---------- | ------ | ------------------ | ------------------------------------------------ |
| [ ] `/connectors`                              | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-connectors-375-dark.png`        |
| [ ] `/connected`                               | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-connected-375-dark.png`         |
| [ ] `/permissions`                             | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-permissions-375-dark.png`       |
| [ ] `/connectors/<provider>/<mcp>`             | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-detail-430-light.png`           |
| [ ] `/connectors/<provider>/<mcp>/connect`     | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-connect-430-light.png`          |
| [ ] `/connectors/<provider>/<mcp>/permissions` | [ ]         | [ ]        | [ ]    | [ ]                | `phase6/customer-permission-detail-430-dark.png` |

## Admin Routes

| Admin routes                                 | Light theme | Dark theme | Mobile/tablet | Hover/focus states | Evidence slot                           |
| -------------------------------------------- | ----------- | ---------- | ------------- | ------------------ | --------------------------------------- |
| [ ] `/admin/providers` overview              | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-providers-900-light.png`  |
| [ ] `/admin/operations` operations           | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-operations-900-dark.png`  |
| [ ] `/admin/audit` audit/security            | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-audit-900-dark.png`       |
| [ ] `/admin/security` runtime safety         | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-security-900-light.png`   |
| [ ] `/admin/organization-policy` policies    | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-policy-900-light.png`     |
| [ ] `/admin/marketplace` review queue        | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-marketplace-900-dark.png` |
| [ ] `/admin/commercial` commercial readiness | [ ]         | [ ]        | [ ]           | [ ]                | `phase6/admin-commercial-900-light.png` |

## Profile And Auth

| Surface                                      | Light theme | Dark theme | Mobile | Focus states | Evidence slot                          |
| -------------------------------------------- | ----------- | ---------- | ------ | ------------ | -------------------------------------- |
| [ ] Profile and account route                | [ ]         | [ ]        | [ ]    | [ ]          | `phase6/profile-account-375-light.png` |
| [ ] Auth context and Keycloak handoff screen | [ ]         | [ ]        | [ ]    | [ ]          | `phase6/auth-handoff-375-light.png`    |
| [ ] Local sign-in continuation state         | [ ]         | [ ]        | [ ]    | [ ]          | `phase6/auth-context-safe.png`         |

Keycloak credential entry remains owned by Keycloak. Release-gate evidence may record shell and
handoff rendering only; it must not collect credential values.

## Docs And API Reference

| Surface                        | Light theme | Dark theme | Mobile | Link/redirect state | Evidence slot                               |
| ------------------------------ | ----------- | ---------- | ------ | ------------------- | ------------------------------------------- |
| [ ] Docs home                  | [ ]         | [ ]        | [ ]    | [ ]                 | `phase6/docs-home-375-light.png`            |
| [ ] SDK guide                  | [ ]         | [ ]        | [ ]    | [ ]                 | `phase6/docs-sdk-375-dark.png`              |
| [ ] Redirected legacy docs URL | [ ]         | [ ]        | [ ]    | [ ]                 | `phase6/docs-redirect-safe.png`             |
| [ ] Scalar API reference       | [ ]         | [ ]        | [ ]    | [ ]                 | `phase6/scalar-api-reference-1200-dark.png` |

## Mobile Agent-Entry Connector Approval

| Flow                                      | 320px | 375px | 430px | Dark theme | Evidence slot                                         |
| ----------------------------------------- | ----- | ----- | ----- | ---------- | ----------------------------------------------------- |
| [ ] mobile agent-entry connector approval | [ ]   | [ ]   | [ ]   | [ ]        | `phase6/mobile-agent-entry-375-dark.png`              |
| [ ] mobile permission confirmation        | [ ]   | [ ]   | [ ]   | [ ]        | `phase6/mobile-permission-confirmation-375-light.png` |

## Accessibility And Dark/Mobile QA

| Requirement                                                                             | Evidence state | Artifact slot                          |
| --------------------------------------------------------------------------------------- | -------------- | -------------------------------------- |
| [ ] keyboard navigation reaches primary actions, tabs, drawers, dropdowns, and docs nav | [ ]            | `phase6/a11y-keyboard-safe.md`         |
| [ ] visible focus rings are present in light and dark themes                            | [ ]            | `phase6/a11y-focus-safe.md`            |
| [ ] icon-only controls have accessible names                                            | [ ]            | `phase6/a11y-icon-names-safe.md`       |
| [ ] contrast is checked for text, muted text, chips, disabled states, and focus rings   | [ ]            | `phase6/a11y-contrast-safe.md`         |
| [ ] mobile touch targets are usable at required widths                                  | [ ]            | `phase6/a11y-touch-targets-safe.md`    |
| [ ] no hover-only mobile disclosure is required to complete flows                       | [ ]            | `phase6/a11y-hover-disclosure-safe.md` |
| [ ] dark-mode hover rows remain readable                                                | [ ]            | `phase6/dark-hover-rows-safe.md`       |
| [ ] icon alignment, chip/dot centering, status indicators, and avatars are centered     | [ ]            | `phase6/alignment-safe.md`             |
| [ ] code/API panels remain readable in dark mode                                        | [ ]            | `phase6/code-panels-dark-safe.md`      |
| [ ] dropdowns and drawers avoid clipping and preserve focus                             | [ ]            | `phase6/drawers-dropdowns-safe.md`     |
| [ ] no horizontal scroll appears at 320px, 375px, 430px, 600px, 900px, or 1200px        | [ ]            | `phase6/no-horizontal-scroll-safe.md`  |

## Release Gate Notes

- Evidence can be generated by browser automation only when local services are already available.
- If local services are unavailable, attach sanitized manual evidence through the release-gate JSON
  inputs instead of starting production services.
- Use route patterns and sanitized filenames only. Do not include real endpoint URLs, query strings,
  credential references, raw provider data, or real customer/provider identifiers.
