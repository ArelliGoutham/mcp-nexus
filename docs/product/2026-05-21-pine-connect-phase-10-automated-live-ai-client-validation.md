# MCP Nexus Phase 10 Automated Live AI Client Validation

**Status:** Locally complete; hosted AI-client UI and live external validation remain not validated
**Date:** 2026-05-21
**Product:** MCP Nexus
**Phase:** Phase 10 - Automated Live AI Client Validation

## Product Goal

Phase 10 turns the remaining live AI-client validation concern into a repeatable automated
validation suite for every protocol boundary MCP Nexus can control. This is protocol boundary validation,
not hosted AI-client UI certification.

The phase is intentionally precise about evidence. MCP Nexus can automatically validate OAuth
metadata, protected-resource challenges, dynamic client registration, remote MCP initialization,
tool discovery, safe tool calls, negative authorization cases, and sanitized evidence. MCP Nexus
cannot automatically prove hosted ChatGPT or Claude connector UI acceptance without access to
those hosted product surfaces. That boundary is recorded as `hosted_ui_not_validated`, not hidden
or described as passed.

## Scope Model

Phase 10 uses these validation status values:

- `automated_pass`: the check ran locally or against a configured validation target and passed.
- `automated_fail`: the check ran and failed.
- `blocked_missing_config`: the check could not run because required environment configuration was
  absent.
- `local_completion_pass_with_blocked_live_targets`: the release gate found deterministic local
  evidence and no automated failures, while one or more live-target checks remained blocked by
  missing operator configuration.
- `protocol_boundary_pass`: a standards-compatible MCP/OAuth client simulation passed without
  relying on hosted AI-client UI.
- `hosted_ui_not_validated`: hosted ChatGPT, Claude, or public directory UI acceptance was not
  validated by automation and must not be claimed as complete.

## In Scope

- OAuth protected-resource metadata validation.
- Authorization-server metadata validation.
- `WWW-Authenticate` challenge validation for unauthenticated MCP access.
- Dynamic client registration validation where the configured target exposes it, only when the
  operator explicitly enables the mutation guard and supplies a safe loopback redirect URI.
- Token endpoint safety validation for malformed, missing, or rejected credentials.
- Remote MCP client simulation for `initialize`, `tools/list`, and one explicitly named safe tool
  call.
- Negative cases for invalid credentials, missing scopes, denied tools, and unavailable targets.
- Sanitized Markdown and JSON evidence that never includes credentials, callback query strings,
  cookies, provider payloads, raw prompts, raw tool arguments, database URLs, Redis URLs, or private
  keys.

## Out Of Scope

- Claiming hosted ChatGPT connector UI validation passed.
- Claiming hosted Claude UI validation passed.
- Public marketplace or app-directory acceptance.
- Capturing user credentials or automating third-party account login in brittle browser flows.
- Production DNS/TLS rollout evidence unless a configured validation target is explicitly supplied.

## Validation Profiles

Phase 10 uses profile IDs so evidence remains comparable across environments:

- `local_oauth_mcp`: local API, Keycloak, and MCP endpoint validation.
- `private_public_url`: private public URL validation for an operator-supplied deployment.
- `chatgpt_protocol_boundary`: ChatGPT-style MCP/OAuth behavior validated without hosted UI.
- `claude_protocol_boundary`: Claude or `mcp-remote` style behavior validated without hosted UI.

## Evidence Contract

Every report must separate:

- Automated evidence that ran and passed.
- Checks blocked by missing configuration.
- Protocol boundary validation that passed.
- Hosted AI-client UI validation that remains `hosted_ui_not_validated`.

Evidence must be deterministic, safe for source control, and explicit about residual risk.

## Completion Criteria

Phase 10 is locally complete when:

- The validation scope contract and roadmap are documented.
- OAuth/MCP protocol validation harnesses exist and have automated tests.
- Remote MCP client simulation exists and has automated tests.
- A release-gate report aggregates the evidence and rejects sensitive output.
- Hosted ChatGPT and Claude UI acceptance remains explicitly `hosted_ui_not_validated` unless a
  later operator-owned evidence flow is created.
