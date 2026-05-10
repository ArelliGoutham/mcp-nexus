---
title: Phase 1 Release Gate
---

Phase 1 can be called locally validated when all local checks below pass.
Live Swiggy validation remains a separate approved-environment gate.

## Codex-Owned Local Checks

- API health responds on the configured local API URL.
- Customer portal connectors page responds on the configured local web URL.
- MCP OAuth authorization metadata responds.
- MCP protected resource metadata responds.
- Local MCP fixture route validates approved and denied tool calls.
- Production no-auth guards pass through config and router tests.
- Docs typecheck and production docs build pass.
- Evidence output contains no auth codes, OAuth state, cookies, MCP tokens, provider tokens, provider response bodies, ciphertext, database URLs, Redis URLs, or sensitive screenshots.

## User-Owned Live Swiggy Checks

- Swiggy OAuth credentials are available only through the approved environment.
- Swiggy callback allow-list includes the Pine Connect provider callback URL.
- Swiggy OTP/provider challenge is completed by the operator.
- One approved low-risk Swiggy tool call succeeds through Pine Connect.
- One unapproved Swiggy tool call is blocked before provider execution.
- Sanitized evidence is captured without callback URLs, auth codes, callback state, cookies, provider data, tenant/user identifiers, account identifiers, tokens, secrets, or screenshots that expose sensitive runtime details.

## Commands

```bash
set -a; . ./.env; set +a; pnpm smoke:phase1:local-evidence
set -a; . ./.env; set +a; pnpm smoke:local
pnpm --filter @pine-connect/config test -- src/__tests__/config-schema.test.ts
pnpm --filter @pine-connect/router test -- src/__tests__/runtime-policy-service.test.ts
pnpm --filter @pine-connect/docs typecheck && pnpm --filter @pine-connect/docs build
# User/operator-owned: requires approved Swiggy credentials, provider challenge completion, and callback allow-list readiness.
set -a; . ./.env; set +a; pnpm smoke:swiggy:preflight
```

The local evidence command records HTTP checks directly. Command evidence rows default to `pending`;
after running the remaining local commands, regenerate the evidence with
`PHASE1_LOCAL_COMMAND_CHECKS_JSON` set to sanitized pass/fail rows. Only include short summaries such
as `Pine Connect local E2E smoke passed`, never raw command output, URLs with query parameters,
tokens, IDs, cookies, provider payloads, or screenshots.

## Status Rule

- **Local demo-ready:** all Codex-owned local checks pass.
- **Swiggy live-ready:** `pnpm smoke:swiggy:preflight` passes and the operator has approved Swiggy credentials and callback allow-list confirmation.
- **Phase 1 fully complete:** local demo-ready plus sanitized live Swiggy allow/deny evidence.
