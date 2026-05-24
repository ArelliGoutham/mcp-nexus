# AI Client Connector Distribution Operator Handoff

**Status:** Ready for operator use
**Phase:** Phase 14 - AI Client Connector Distribution Readiness
**Scope:** ChatGPT, Claude, Claude Desktop or `mcp-remote`, and generic remote MCP connector
metadata handoff only

## Purpose

This runbook explains the operator-owned steps required to turn the source-owned Phase 14 connector
metadata bundle into private validation evidence, workspace validation evidence, and later
public-review evidence.

The repository can generate source-level readiness evidence. It does not provision public
infrastructure, mutate DNS, complete AI-client UI validation, or submit MCP Nexus for public
distribution. The boundary is: manual validation remains operator-owned.

No public distribution is claimed.

## Target Profiles

The connector metadata bundle covers these Phase 14 profiles:

- `chatgpt_private_connector`
- `chatgpt_workspace_connector`
- `chatgpt_public_review`
- `claude_remote_mcp`
- `claude_desktop_mcp_remote`
- `generic_remote_mcp`

Each profile starts from the same safe metadata fields: app name, display label, descriptions,
support contact, privacy policy URL, terms of service URL, MCP resource URL, OAuth authorization
URL, OAuth token URL, dynamic client registration support, requested scopes, tool discovery,
permission and high-risk confirmation behavior, data handling, audit and observability summary,
security review summary, and manual validation evidence requirements.

## Public URL

The operator must provide a public HTTPS MCP resource URL before private or workspace AI-client
testing. The URL must route to MCP Nexus and must be derived from the deployment environment, not
hardcoded in source files.

Sanitized evidence may include:

- profile ID;
- environment name;
- host alias or redacted public route;
- HTTP method and path category;
- validation timestamp;
- request ID or deployment ID with sensitive segments removed;
- pass or blocked status with a short reason.

Do not attach full URLs that contain query strings, user identifiers, credentials, session
fragments, or provider-specific payloads.

## DNS/TLS

DNS and TLS validation are operator-owned. Confirm that the public route resolves to the expected
deployment target and presents a valid certificate for the operator-approved host.

Sanitized evidence may include:

- DNS record type and redacted target category;
- certificate issuer category;
- certificate validity window summary;
- TLS protocol family;
- pass or blocked status.

Do not attach private certificate material, private keys, raw certificate dumps, shell history,
cloud console session details, cookies, or command output that includes account identifiers.

## OAuth Callback

OAuth callback registration must be performed in the relevant AI-client or OAuth administration
surface by an operator. Record only whether the callback route is configured and whether the
authorization round trip completed in the client.

Sanitized evidence may include:

- profile ID;
- callback path category;
- dynamic client registration expectation;
- PKCE confirmation;
- pass or blocked status;
- redacted request ID.

Do not attach callback URLs with query strings, authorization codes, callback state, tokens,
session IDs, cookies, provider credentials, or raw callback request and response bodies.

## Support, Privacy, And Terms

Before private validation, the operator must identify the support contact, privacy policy URL, and
terms of service URL that should appear in the connector metadata bundle for the selected profile.

Sanitized evidence may include:

- approved support channel alias;
- privacy policy host alias;
- terms of service host alias;
- reviewer role or approved alias;
- pass or blocked status.

Do not attach personal inbox credentials, private ticket links, unpublished legal drafts, cookies,
or account console output.

## Private Validation

Private validation covers controlled tests for `chatgpt_private_connector`, `claude_remote_mcp`,
`claude_desktop_mcp_remote`, and `generic_remote_mcp`.

The operator should confirm:

- the AI client can start OAuth against MCP Nexus;
- the callback completes without storing callback query evidence;
- the client can initialize MCP;
- `tools/list` returns the expected safe tool summary;
- an approved low-risk tool call succeeds through MCP Nexus;
- a denied path returns a safe, user-actionable error.

Only sanitized summaries should be attached. Do not attach raw provider payloads, raw prompts, raw
MCP tool arguments, screenshots with sensitive values, bearer values, cookies, database URLs, Redis
URLs, API keys, private keys, passwords, or provider credentials.

## Workspace Validation

Workspace validation covers `chatgpt_workspace_connector` and any managed AI-client workspace flow
used before public review.

The operator should confirm:

- workspace installation controls are approved by the workspace owner;
- the connector is visible only to the intended workspace audience;
- OAuth and MCP validation still pass in the workspace context;
- permission review and high-risk confirmation behavior remain enforced by MCP Nexus;
- workspace removal or disablement is understood before wider rollout.

Workspace evidence must remain a sanitized summary. Do not attach workspace membership exports,
user lists, raw audit logs, raw traces, cookies, or session output.

## Public-Review Readiness

Public-review readiness is blocked until private validation and workspace validation have sanitized
pass evidence. The `chatgpt_public_review` profile remains `public_submission_blocked` by default.

Before any public review action, the operator must confirm:

- public URL, DNS/TLS, OAuth callback, support, privacy, and terms evidence passed;
- private and workspace validation evidence passed where applicable;
- security reviewer approved the no-secrets boundary;
- release owner approved the public-review handoff;
- no source-level report claims public distribution.

Repository automation must not submit MCP Nexus to OpenAI, Anthropic, Claude, ChatGPT, or any app
directory.

## Evidence Attachment

Attach evidence by providing sanitized summaries to the Phase 14 evidence template or release
handoff record. Use the manual evidence groups:

- `public_url`
- `dns_tls`
- `oauth_callback`
- `support_privacy_terms`
- `private_validation`
- `workspace_validation`
- `public_review_readiness`
- `evidence_attachment`

Each entry should include an evidence group ID, `pass`, `pending`, or `blocked` status, and a short
sanitized summary. The smoke script rejects secret-looking evidence before it writes the Markdown
template.

## No-Secrets Boundary

Never attach tokens, cookies, OAuth callback query URLs or query parameters, authorization codes,
callback state, provider credentials, raw provider payloads, raw prompts, raw MCP tool arguments,
JWTs, API keys, database URLs, Redis URLs, private keys, passwords, client secrets, set-cookie
values, account console dumps, or screenshots that contain sensitive values.

Use this command to regenerate the source-owned evidence template:

```bash
pnpm smoke:phase14:connector-metadata
```
