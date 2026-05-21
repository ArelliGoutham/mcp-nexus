# Slice 75: Consumer TypeScript SDK Foundation

**Status:** In progress  
**Phase:** Phase 9 - AI Client App Distribution And SDK Foundation  
**Date:** 2026-05-21  
**Process:** Follow `docs/engineering/agent-development-process.md`

## Goal

Create a production-grade internal TypeScript client SDK package for consumers that need to call MCP Nexus APIs without copying browser-only connector helpers.

## Scope

- Add workspace package `@pine-connect/client` under `packages/sdk-client`.
- Provide `McpNexusClient` with environment-driven `baseUrl`, caller-supplied access token, optional `fetch`, timeout, and request ID propagation.
- Provide typed methods for:
  - connector catalog listing
  - connected connector listing
  - permission state lookup
  - approved MCP tool calls through `/mcp`
  - current session/profile lookup
- Provide typed SDK outcomes for unauthenticated, forbidden, permission denied, provider reconnect required, high-risk confirmation required, rate limited, unavailable, and unknown safe errors.
- Ensure error serialization and debug surfaces never expose bearer tokens, cookies, auth codes, callback queries, or raw tool arguments.

## TDD Plan

1. Write SDK tests with mock fetch before implementation:
   - bearer token appears only in `Authorization`
   - request ID is sent and reflected in typed errors
   - timeout aborts fetch without leaking request body or token
   - HTTP status/body errors map to safe error codes
   - MCP tool call serializes the JSON-RPC body but never includes raw arguments in thrown errors
   - connected connector listing composes catalog and connection status calls safely
2. Run tests and confirm red.
3. Implement client, types, errors, and package wiring.
4. Run focused package tests, typecheck, lint, build.
5. Run spec, audit/observability/security/code quality review.

## Non-Goals

- Public npm publishing.
- Browser session cookie helpers.
- OAuth token acquisition.
- Provider SDK metadata helpers.
- Docs/examples, which are Slice 76.

## Audit And Observability Eligibility

- Audit eligibility: not directly applicable because this SDK is a client library and does not persist or mutate server state by itself.
- Observability eligibility: applicable because the SDK propagates request IDs and normalizes operational errors. Verification must prove request IDs are outbound and safe errors preserve response request IDs without secrets.

## Acceptance Criteria

- `@pine-connect/client` builds as a workspace package.
- Unit tests cover auth header confinement, typed errors, request IDs, timeout, tool call safety, and connected connector composition.
- Public exports include TSDoc on classes, functions, interfaces, and cross-module types.
- No hardcoded deployment origin or live-looking token appears in package source or tests.
