# Swiggy Live Validation Evidence

## Scope

- Target environment:
- Pine Connect API public URL:
- Pine Connect web public URL:
- Swiggy provider slug:
- Swiggy MCP server slug:
- Approved tool wire name:
- Blocked tool wire name:
- Validation date:
- Validation operator:

## Prerequisite Check

- [ ] Swiggy OAuth client ID loaded from approved configuration.
- [ ] Swiggy OAuth client secret loaded from approved secret manager.
- [ ] Pine Connect callback URL allow-listed by Swiggy.
- [ ] Swiggy MCP endpoint active for the target environment.
- [ ] Pine Connect audit enabled.
- [ ] Pine Connect log masking enabled.
- [ ] Emergency provider disable path known to operator.

## Preflight Result

- [ ] `pnpm smoke:swiggy:preflight` completed with `Status: READY`.
- [ ] The preflight output did not include credentials, tokens, auth codes,
      cookies, callback state, deep-link sessions, account identifiers, raw
      provider responses, database URLs, Redis URLs, or ciphertext.

## Validation Result

- [ ] User completed Pine Connect login.
- [ ] User completed Swiggy OAuth.
- [ ] Pine Connect connection status became active.
- [ ] User allowed one low-risk Swiggy tool.
- [ ] Pine Connect exposed the approved Swiggy tool.
- [ ] Approved Swiggy tool call routed successfully.
- [ ] Unapproved Swiggy tool call was blocked before downstream execution.
- [ ] Audit events contain request IDs and safe provider/MCP/tool identifiers.
- [ ] Logs do not contain raw tokens, cookies, auth codes, callback state, or raw provider responses.

## Sanitized Notes

Do not paste credentials, tokens, auth codes, cookies, callback state, deep-link
sessions, account identifiers, raw provider response bodies, database URLs,
Redis URLs, ciphertext, or screenshots containing those values.

Notes:
