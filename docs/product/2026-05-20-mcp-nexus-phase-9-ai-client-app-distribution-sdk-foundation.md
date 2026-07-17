# MCP Nexus Phase 9 AI Client App Distribution And SDK Foundation

**Status:** Planned; starts after Phase 8 local completion  
**Date:** 2026-05-20  
**Product:** MCP Nexus  
**Phase:** Phase 9 - AI Client App Distribution And SDK Foundation

## Product Goal

Phase 9 makes MCP Nexus easier to adopt from AI clients and developer applications after the
production deployment contract from Phase 8 is locally complete.

The phase should prepare MCP Nexus for private and workspace AI-client distribution, especially
ChatGPT/OpenAI Apps SDK and MCP Apps-compatible clients, while creating the first production-minded
SDK foundations for applications and providers. The work must keep the gateway, OAuth, permission,
vault, masking, audit, and runtime policy boundaries intact.

Manual validation is intentionally deferred. Phase 9 should use automated conformance checks,
mock-client harnesses, no-secrets evidence, docs checks, and generated release evidence so the
product can continue moving until operator/user manual testing is scheduled.

## Dependency On Phase 8

Phase 9 should not start implementation until Phase 8 Slice 72 is locally complete.

Required Phase 8 inputs:

- Public OAuth and MCP metadata routes are standards-compatible by source-level checks.
- Production config fails closed for unsafe deployment values.
- `/health` and `/ready` expose safe liveness/readiness behavior.
- Deployment, observability, promotion, rollback, and private remote MCP testing docs exist.
- Phase 8 final evidence clearly separates automated local readiness from operator-owned live
  production evidence.

## Product Boundary

In scope:

- ChatGPT/OpenAI Apps SDK distribution readiness for private and workspace usage.
- MCP Apps-compatible metadata and UI-extension planning, without implementing provider-owned UI
  apps yet.
- AI-client distribution profile model for private, workspace, public-review, and generic MCP
  client targets.
- Consumer TypeScript SDK foundation for listing connectors/tools, checking permissions, calling
  approved tools, and handling typed errors.
- Provider SDK foundation for local provider metadata validation and submission preparation.
- Developer docs, examples, and smoke reports for SDK and app-distribution flows.
- Automated conformance harnesses that run without live AI-client accounts or production secrets.
- Release gate evidence that keeps manual/live AI-client validation blocked by default.

Out of scope:

- Public app-directory submission to ChatGPT, Claude, or any third-party marketplace.
- Payment routing, x402 execution, settlement, revenue share, or Stripe Instant Checkout.
- Provider-owned embedded UI app hosting, CSP enforcement, and UI approval workflows.
- Replacing Keycloak or collecting credentials inside MCP Nexus.
- Live customer beta onboarding.
- Claiming ChatGPT, Claude, or production validation has passed without operator/user evidence.

## Design Principles

### MCP Gateway Remains The Source Of Truth

SDKs and AI-client app profiles must call through MCP Nexus. They must not bypass connection state,
permission checks, runtime safety, token vault boundaries, masking, rate limits, high-risk
confirmation, or audit.

### Access Tokens Are Supplied, Not Captured

SDK consumers provide access tokens from their host application or OAuth flow. The SDK must never
own username/password login, Keycloak credential capture, refresh-token persistence, provider
tokens, or production secrets.

### AI Client Compatibility Is Profile-Driven

MCP Nexus should model target AI-client expectations as distribution profiles. A profile can define
the expected public URL shape, auth mode, metadata checks, scope strategy, app metadata, submission
status, test evidence, and manual validation status.

## Distribution Profile Vocabulary

Phase 9 uses explicit distribution profile IDs so automated checks, SDK docs, operator evidence,
and later public submission work speak the same language.

- `generic_remote_mcp`: portable MCP remote-server compatibility that does not assume ChatGPT,
  Claude, or another proprietary app surface.
- `chatgpt_private`: private ChatGPT/OpenAI Apps SDK validation path for controlled local or
  workspace testing.
- `chatgpt_workspace`: ChatGPT/OpenAI Apps SDK workspace distribution readiness after private
  validation.
- `chatgpt_public_review`: ChatGPT/OpenAI public review readiness. This remains blocked in Phase 9
  until live private/workspace evidence and support readiness exist.
- `claude_style_remote`: Claude Desktop or `mcp-remote`-style remote MCP client readiness.

Distribution profiles use these status IDs:

- `not_started`: the profile contract has not been prepared.
- `automated_ready`: local source, docs, and smoke evidence are ready without live manual testing.
- `manual_validation_blocked`: live validation is required but intentionally blocked until
  operator-owned evidence is supplied.
- `manual_validation_passed`: sanitized operator evidence proves the live validation step passed.
- `public_submission_blocked`: public directory/app review remains blocked and out of local
  completion scope.

Phase 9 must distinguish portable MCP behavior from ChatGPT/OpenAI-specific Apps SDK behavior. The
portable MCP path remains the gateway baseline, while ChatGPT/OpenAI-specific Apps SDK behavior is
treated as profile-specific readiness and not as a replacement for the MCP Nexus gateway contract.
Public submission remains blocked until a later phase or an explicit operator/user approval.

## App Readiness Contract

ChatGPT/OpenAI Apps SDK readiness is a distribution profile, not a runtime replacement. The
`generic_remote_mcp` profile proves portable MCP gateway behavior. ChatGPT/OpenAI Apps SDK readiness
adds app metadata and client-specific review fields while still routing every tool discovery and
tool call through MCP Nexus.

### Portable MCP versus ChatGPT/OpenAI Apps SDK

| Area | Portable MCP | ChatGPT/OpenAI Apps SDK |
| --- | --- | --- |
| Runtime source of truth | MCP Nexus gateway, OAuth, permissions, masking, audit, and runtime safety. | MCP Nexus gateway remains source of truth; app-specific metadata is layered on top. |
| UI/component behavior | No client-specific component requirement. | App/component behavior is profile-specific and requires manual validation. |
| Public submission | Not implied by local readiness. | Public review remains blocked until a later explicit release gate. |
| Provider UI | Not hosted by MCP Nexus in Phase 9. | provider-owned embedded UI apps remain out of scope. |
| Checkout/payment | Provider-owned approved handoff only. | payment execution remains out of scope. |

### App metadata checklist

Every private or workspace app-readiness review must describe app name, app description, privacy
policy, terms of service, support contact, MCP resource URL, OAuth authorization URL, OAuth token
URL, dynamic client registration, scopes, tool discovery, and safe evidence. These values must be
environment-driven and sanitized. Evidence must not include live tokens, cookies, authorization
codes, callback query strings, provider credentials, raw provider payloads, raw prompts, raw tool
arguments, request bodies, response bodies, database URLs, Redis URLs, private keys, passwords, or
API keys.

### Automated Evidence First

Every Phase 9 slice must be verifiable without the user manually opening ChatGPT, Claude, or a live
production deployment. Manual validation can be added later as operator evidence, but automated
evidence must be strong enough to keep development moving responsibly.

### Public Submission Waits

Private and workspace readiness come before public app-directory submission. Public submission
should be a later phase only after live private testing, user acceptance, support readiness, and
production operations are proven.

## Reference Context

- OpenAI Apps SDK overview: https://developers.openai.com/apps-sdk
- OpenAI Apps SDK quickstart: https://developers.openai.com/apps-sdk/quickstart
- OpenAI MCP Apps compatibility in ChatGPT:
  https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt
- OpenAI Apps SDK reference: https://developers.openai.com/apps-sdk/reference
- MCP Apps overview: https://modelcontextprotocol.io/extensions/apps/overview
- MCP Apps extension documentation: https://apps.extensions.modelcontextprotocol.io
- MCP Apps examples and starter templates: https://github.com/modelcontextprotocol/extension-apps

## Core Product Stories

### Prepare For ChatGPT/OpenAI Apps SDK Distribution

As a product owner, I want MCP Nexus to have a documented ChatGPT/OpenAI Apps SDK readiness path, so
that private or workspace distribution can be evaluated without changing the gateway contract.

Acceptance criteria:

- Docs distinguish portable MCP behavior from ChatGPT/OpenAI-specific Apps SDK behavior.
- App-distribution readiness includes auth, metadata, scopes, privacy, support, and no-secrets
  evidence.
- Public submission remains blocked until live private/workspace validation is supplied.
- The plan does not require provider-owned embedded UI apps or payment execution.

### Provide A Consumer SDK Foundation

As an application developer, I want a typed SDK that calls MCP Nexus safely, so that I can list
connectors, check permissions, and call approved tools without hand-coding every HTTP/MCP request.

Acceptance criteria:

- SDK accepts a caller-supplied access token and base URL.
- SDK exposes typed methods for connector/tool listing, permission state, and tool calls.
- SDK returns typed outcomes for permission denied, provider reconnect required, confirmation
  required, rate limited, unauthenticated, and unavailable responses.
- SDK never logs access tokens, provider credentials, tool arguments, raw provider payloads, or
  cookies.

### Provide A Provider SDK Foundation

As a provider developer, I want local helpers that describe and validate provider MCP metadata, so
that provider submissions are safer before they reach MCP Nexus review.

Acceptance criteria:

- Provider SDK can define provider, MCP server, endpoint, tool metadata, risk class, and permission
  group inputs locally.
- Provider SDK validation mirrors server-side submission expectations where practical.
- Provider SDK can produce a sanitized submission artifact suitable for docs or developer portal
  upload.
- Provider SDK does not host arbitrary production provider runtime code inside MCP Nexus.

### Prove Compatibility Without Manual Testing

As a release owner, I want automated conformance reports for app distribution and SDK flows, so that
development can continue while manual AI-client testing is deferred.

Acceptance criteria:

- Smoke reports validate app-distribution profiles, SDK examples, generated API contracts, and
  no-secrets requirements.
- Evidence templates keep live ChatGPT, Claude, production, DNS, TLS, and customer beta evidence
  blocked by default.
- The Phase 9 release gate cannot pass if generated examples contain token-like values, callback
  query strings, provider secrets, raw prompts, or raw tool arguments.

## Completion Criteria

Phase 9 can be called locally complete when:

- ChatGPT/OpenAI Apps SDK and MCP Apps readiness docs and profile checks exist.
- Consumer TypeScript SDK foundation builds, typechecks, and passes focused tests.
- Provider SDK foundation builds, typechecks, and passes focused validation tests.
- SDK docs and examples are generated or checked without unsafe values.
- Automated app-distribution and SDK conformance reports exist.
- Phase 9 release evidence clearly marks live/manual AI-client validation, public submission,
  production rollout, payments, and provider-owned embedded UI apps as deferred.

## Residual Operator-Owned Work

The following remains intentionally outside Phase 9 local completion:

- Live private ChatGPT app connection.
- Live Claude-style remote MCP connection.
- Production DNS/TLS and cloud deployment sign-off.
- Manual product acceptance and visual QA.
- Real customer beta onboarding.
- Public app-directory submission.
- Payment and commerce compliance review.
