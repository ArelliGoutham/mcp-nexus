# Slice 54 Product Shell, Profile, Auth Theme, And Navigation Implementation Plan

> **For agentic workers:** REQUIRED PROCESS: Follow `docs/engineering/agent-development-process.md`.
> Use `superpowers:executing-plans` or `superpowers:subagent-driven-development`. Every task must
> end with spec compliance, code/content quality, security/masking, audit eligibility,
> observability eligibility, and focused verification before moving to the next task.

## Goal

Implement the MCP Nexus visible website brand, shell, profile/account, auth-context, and local
Keycloak theme foundation for Phase 6 without replacing individual customer/admin screen content.

## Reference Documents

- `docs/engineering/agent-development-process.md`
- `docs/design/mcp-nexus-interface-design-system.md`
- `docs/design/mcp-nexus-design-prototype.html`
- `docs/design/phase-6-visual-qa-checklist.md`
- `docs/superpowers/specs/2026-05-17-slice-54-product-shell-profile-auth-theme-design.md`
- `docs/superpowers/plans/2026-05-17-phase-6-ui-ux-docs-modernization-roadmap.md`

## File Map

- Create `apps/web/src/components/mcp-nexus/product-shell.tsx`
- Modify `apps/web/src/components/mcp-nexus/index.ts`
- Modify `apps/web/src/components/user-portal-shell.tsx`
- Modify `apps/web/src/components/admin/admin-shell.tsx`
- Modify `apps/web/src/components/developer/developer-shell.tsx`
- Modify `apps/web/src/components/account-view.tsx`
- Modify `apps/web/src/app/auth/pine-connect/page.tsx`
- Modify `apps/web/src/app/layout.tsx`
- Modify `apps/web/src/styles/mcp-nexus-primitives.css`
- Create `scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs`
- Modify `package.json`
- Create `infra/keycloak/themes/pine-connect/login/theme.properties`
- Create `infra/keycloak/themes/pine-connect/login/resources/css/login.css`
- Modify `docker-compose.yml`
- Modify `infra/keycloak/pine-connect-realm.json`
- Modify focused component tests under `apps/web/src/components/**` and
  `apps/web/src/app/auth/pine-connect/page.test.tsx`

## Task 1: Static Contract And Failing Tests

- [x] Add a smoke contract for slice 54 shell/theme files and Docker/realm wiring.
- [x] Add or update focused React tests for:
  - customer shell profile menu and mobile nav,
  - admin shell profile menu and mobile nav,
  - account page safe profile/security/preference sections,
  - auth page MCP Nexus context styling.
- [x] Run the focused tests and confirm they fail for missing implementation.
- [x] Task review gate.

## Task 2: Shared MCP Nexus Product Shell

- [x] Add a client-side product shell using MCP Nexus primitives and tokens.
- [x] Implement light/dark theme persistence using only `pine-connect-theme=light|dark`.
- [x] Implement profile dropdown with view profile, security, theme toggle, and logout links/actions.
- [x] Add responsive shell CSS and mobile bottom nav styling.
- [x] Migrate customer and admin shells to the shared shell without changing route URLs.
- [x] Rebrand visible customer/admin/developer/auth chrome and page metadata to MCP Nexus without
  renaming backend API contracts.
- [x] Run focused shell tests.
- [x] Task review gate.

## Task 3: Account/Profile Page And Auth Context

- [x] Redesign account page sections for identity, organization/workspace, auth provider, sessions,
  security, preferences, and safe actions.
- [x] Preserve existing logout and reset-login-session API behavior.
- [x] Redesign `/auth/pine-connect` to use MCP Nexus auth-context styling while preserving all
  existing sanitization and form/link field names.
- [x] Run focused account/auth tests.
- [x] Task review gate.

## Task 4: Keycloak Theme Assets

- [x] Add local Keycloak theme properties and CSS under `infra/keycloak/themes/pine-connect`.
- [x] Keep Keycloak default templates in charge of credential, MFA, reset-password,
  registration, and required-action forms.
- [x] Mount theme files in Docker Compose and set local default theme configuration.
- [x] Set the local realm login theme to `pine-connect`.
- [x] Run static smoke contract.
- [x] Task review gate.

## Task 5: Final Verification, Merge, And Service Restart

- [x] Run focused web tests and smoke scripts.
- [x] Run `pnpm --filter @pine-connect/web typecheck`.
- [x] Run `pnpm --filter @pine-connect/web lint`.
- [x] Run no-secret grep over changed shell/theme files.
- [x] Update roadmap/tracker statuses.
- [ ] Commit, merge into local `main`, clear worktree/branch.
- [ ] Restart API, web, docs, and Docker dependencies from `main`.
- [ ] Verify API health, customer UI, admin UI, docs, and Docker dependency status.

## Review Log

Task 1:

```text
Spec compliance: complete. Added failing shell/profile/account/auth-theme contracts before implementation.
Code/content quality: complete. Tests target route contracts and accessibility labels.
Security/masking: complete. Static contract checks theme files avoid credential-shaped values.
Audit eligibility: not applicable to static shell/theme contracts.
Observability eligibility: not applicable to static shell/theme contracts.
Focused verification: initial React and smoke tests failed before implementation, then passed after implementation.
```

Task 2:

```text
Spec compliance: complete. Customer/admin shell migrated to MCP Nexus product shell, top nav,
mobile nav, profile menu, and theme persistence; visible website chrome is MCP Nexus.
Code/content quality: complete. Shared typed shell keeps route URLs data-driven and avoids page
content rewrites.
Security/masking: complete. Profile menu renders only display name, email, roles, and safe links.
Audit eligibility: not applicable; no backend state changes.
Observability eligibility: not applicable; UI-only shell.
Focused verification: focused shell tests passed.
```

Task 3:

```text
Spec compliance: complete. Account page now has identity, organization, auth provider, sessions,
security, and preferences. Auth context page uses MCP Nexus styling and preserved form/link fields.
Code/content quality: complete. Existing logout and Keycloak reset calls are unchanged.
Security/masking: complete. Account/auth tests assert no session material or unsafe OAuth values.
Audit eligibility: existing logout/reset backend paths retain existing audit behavior.
Observability eligibility: no new runtime instrumentation required for UI restyle.
Focused verification: account/auth focused tests passed.
```

Task 4:

```text
Spec compliance: complete. Keycloak theme CSS/properties are mounted and selected by Docker/realm.
Code/content quality: complete. CSS uses MCP Nexus tokens; default Keycloak templates keep credential ownership.
Security/masking: complete. No Pine Connect web page captures password/MFA/reset fields.
Audit eligibility: not applicable; local auth theme only.
Observability eligibility: not applicable; theme asset only.
Focused verification: `pnpm smoke:phase6:shell-auth-theme` passed.
```

Task 5:

```text
Spec compliance: implementation verified; merge/restart steps pending in local main.
Code/content quality: `pnpm --filter @pine-connect/web test`, typecheck, and lint passed.
Security/masking: no-secret grep over changed shell/theme files passed.
Audit eligibility: UI-only changes preserve existing backend audit surfaces.
Observability eligibility: no runtime observability changes needed.
Focused verification: Phase 6 design-system and shell/auth-theme smokes passed.
```
