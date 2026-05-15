---
id: oauth-requirements
title: OAuth requirements
sidebar_label: OAuth requirements
---

# OAuth requirements

OAuth in provider onboarding has two separate meanings. Keep Pine Connect OAuth
and provider OAuth separate when designing an MCP integration, registering
callbacks, and sharing review evidence.

## Pine Connect OAuth and provider OAuth

Pine Connect OAuth authenticates an AI client to Pine Connect. It protects the
Pine Connect MCP gateway, exposes Pine Connect OAuth metadata, and lets an MCP
client request Pine Connect-scoped access before invoking tools through the
gateway.

Provider OAuth is different. Provider OAuth is used only when Pine Connect needs
provider-granted access for a user or provider connection. The provider owns the
provider authorization server, consent rules, scopes, revocation behavior, and
production approval for callback registration. Pine Connect stores and uses the
approved provider connection through masked server-side flows; provider tokens
are never exposed to ChatGPT, Claude, browser JavaScript, docs, tickets, or
review comments.

Do not use Pine Connect OAuth as a substitute for provider authorization. Do not
use provider OAuth to authenticate MCP clients to Pine Connect.

## Provider auth boundaries

Choose the provider auth boundary that matches the provider policy and the MCP
server deployment model:

| Boundary | Use when | Notes |
| --- | --- | --- |
| `provider` | One provider-level auth configuration can be shared across MCP servers for the same provider. | Use the provider boundary only when the provider policy allows shared authorization, scopes, and lifecycle management across those MCP servers. |
| `mcp_server` | Auth must be isolated to one submitted MCP server. | Use the mcp_server boundary when scopes, consent, revocation, credentials, or security review differ by MCP server. |

The selected boundary controls how Pine Connect reviews auth metadata and which
MCP server submissions can use the approved provider OAuth configuration. It
does not let provider developers bypass Pine admin or security admin review.

## OAuth metadata expectations

When an MCP endpoint challenges Pine Connect for OAuth, it should present
protected resource metadata that Pine Connect can validate. The metadata should
identify the protected resource and the authorization servers that are valid for
that resource. Do not include raw tokens, secrets, callback state values, or
private credential material in developer-visible metadata fields.

Where the provider authorization server supports discovery, expose
authorization server metadata for the relevant environment. Pine Connect expects
the metadata to describe supported authorization and token endpoints, issuer
identity, supported grant behavior, and signing keys or key discovery according
to the provider's OAuth implementation. Keep sandbox metadata separate from
production metadata.

OAuth metadata is operational configuration, not support evidence. If Pine asks
for help debugging discovery, share only safe identifiers such as environment,
submission ID, endpoint submission ID, validation run ID, safe failure code, and
timestamp. Do not export raw OAuth logs or token-bearing traces.

## Callback URL registration

Register callback URLs per environment with the provider authorization server.
Do not copy sandbox callback registration into production, or production
callback registration into sandbox, without provider approval for that
environment.

Use only these callback examples in provider onboarding discussions:

```text
https://pine-connect.example.test/provider/oauth/callback
https://sandbox.pine-connect.example.test/provider/oauth/callback
```

Production, sandbox, and local registrations must be reviewed as separate
provider OAuth configuration. The callback URL, redirect URI allow-list, scopes,
and consent wording should match the environment being validated.

## Never share

Never paste these into docs, tickets, screenshots, review comments, metadata
fields, validation evidence, logs, or traces:

- access tokens.
- refresh tokens.
- authorization codes.
- cookies.
- passwords.
- OTPs.
- API keys.
- OAuth client secrets.
- raw auth metadata values.
- callback state values.

If a value could authorize a user, identify a session, complete an OAuth
exchange, refresh a connection, or reveal private provider configuration, treat
it as secret and keep it out of submitted text.

## Generated API reference

Generated OAuth pages are linked only where the corresponding generated MDX
file exists in this repository.

Pine Connect OAuth and MCP OAuth metadata:

- [`GET /auth/pine-connect/authorize`](/api-reference/generated/start-pine-connect-browser-authorization)
- [`GET /oauth/authorize`](/api-reference/generated/authorize-mcp-client-access-to-pine-connect)
- [`POST /oauth/token`](/api-reference/generated/exchange-mcp-o-auth-authorization-code-for-access-token)
- [`GET /oauth/jwks`](/api-reference/generated/read-pine-connect-o-auth-jwks)
- [`POST /oauth/register`](/api-reference/generated/register-a-public-mcp-o-auth-client)
- [`GET /.well-known/oauth-protected-resource`](/api-reference/generated/read-mcp-o-auth-protected-resource-metadata)
- [`GET /.well-known/oauth-authorization-server`](/api-reference/generated/read-mcp-o-auth-authorization-server-metadata)

Provider OAuth connection flow:

- [`POST /connectors/:providerSlug/:mcpServerSlug/connection/oauth/start`](/api-reference/generated/start-external-provider-o-auth-for-a-connector)
- [`GET /provider-oauth/callback`](/api-reference/generated/handle-external-provider-o-auth-callback)
