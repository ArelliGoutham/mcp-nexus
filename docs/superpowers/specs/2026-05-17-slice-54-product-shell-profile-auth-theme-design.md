# Slice 54 Product Shell, Profile, Auth Theme, And Navigation Design

> **For agentic workers:** Follow `docs/engineering/agent-development-process.md`.

## Goal

Move the product chrome and visible website brand to MCP Nexus before replacing customer and admin
page content. This slice creates a shared product shell, profile/account treatment, theme
persistence, and local Keycloak theme assets without changing backend authorization behavior.

## User Outcomes

- Users see MCP Nexus as the visible customer, admin, developer, auth, and page metadata brand.
- Users see one coherent MCP Nexus shell across customer and admin routes.
- Users can open a profile menu from the shell and reach account, security, theme, and logout flows.
- Users on mobile get a compact bottom navigation instead of a squeezed desktop sidebar.
- Users see account identity, roles, provider/session context, security actions, and theme preference
  on the account page.
- Keycloak login screens visually match MCP Nexus while Keycloak continues to own all credential
  collection and validation.

## Non-Negotiable Security Boundaries

- Pine Connect web pages must not render password, OTP, MFA, reset-password, or required-action
  credential fields. Those remain inside Keycloak.
- Profile dropdowns and account pages must not expose session cookies, access tokens, refresh
  tokens, auth codes, client secrets, endpoint auth references, API keys, raw provider payloads, or
  raw Keycloak tokens.
- Logout actions must keep using existing `/auth/logout` and `/auth/keycloak/logout` API contracts.
- Theme persistence must store only the string `light` or `dark` in browser storage.
- Keycloak theme assets may be mounted through Docker config, but they must not contain credentials
  or local user passwords.

## UX Requirements

- Use MCP Nexus `--mn-*` tokens and primitives for new shell/profile/auth styling.
- Preserve existing route URLs and backend API calls.
- Top navigation must be keyboard reachable and expose `aria-current` on the active section.
- Profile dropdown must be keyboard accessible, close when a user selects an action, and expose
  clear labels for account, security, theme, and sign out.
- Mobile bottom navigation must expose the primary customer/admin sections and avoid horizontal
  squeezed desktop navigation.
- Sidebar chrome must stay sticky on desktop and disappear behind mobile navigation on smaller
  screens.
- Auth context screen must summarize the requesting client and scopes without showing unsafe query
  values.
- Visible website labels should use MCP Nexus. Backend package names, route names, cookies, existing
  env vars, and API contracts stay unchanged.

## Implementation Boundaries

In scope:

- Shared MCP Nexus product shell component.
- Customer shell migration to the shared shell.
- Admin shell migration to the shared shell.
- Account/profile page redesign using safe session data.
- Pine Connect auth landing screen restyle using MCP Nexus tokens.
- Local Keycloak theme assets and Docker mount.
- Tests and smoke contracts for shell/profile/theme behavior.

Out of scope:

- Customer connector content redesign.
- Admin governance content redesign.
- Backend auth/session contract changes.
- Keycloak realm user/password changes.
- Docs platform migration.

## Acceptance Criteria

- The new shell uses `mn-` classes/tokens for new chrome and does not introduce new `pc-` chrome.
- Customer and admin shells expose profile actions and mobile bottom nav.
- Account page displays identity, roles, auth provider, session status, organization/workspace,
  security actions, and theme preference without sensitive values.
- Auth page uses MCP Nexus auth-context styling while preserving existing sanitized URL behavior.
- Visible app chrome, auth headings, and metadata use MCP Nexus branding.
- Local Keycloak theme files exist and are mounted/configured by Docker Compose.
- Focused tests cover shell navigation, profile menu, account safety, auth context, and Keycloak
  theme contract.
