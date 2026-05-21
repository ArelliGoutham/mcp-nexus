# Slice 77 Provider SDK Foundation

> **For agentic workers:** Follow `docs/engineering/agent-development-process.md`.
> Use TDD, verify audit/observability/security eligibility after each implementation task, and
> keep provider secrets out of SDK artifacts, examples, logs, reports, and committed files.

**Status:** Complete  
**Phase:** 9 AI Client App Distribution And SDK Foundation  
**Branch:** `codex/slice-77-provider-sdk`  
**Worktree:** `.worktrees/slice-77-provider-sdk`

## Goal

Create a local provider SDK package that helps provider developers describe and validate provider,
MCP server, endpoint, and tool metadata before submitting it to MCP Nexus. The SDK must not replace
server-side developer/admin review. It only produces sanitized metadata artifacts and catches common
submission mistakes locally.

## Scope

- `packages/sdk-provider` package published internally as `@pine-connect/provider`.
- Metadata builders for provider, MCP server, endpoint, and tool inputs.
- Local validation aligned with existing registry/developer submission vocabulary:
  - provider slug and category slug format;
  - MCP server slug and auth boundary;
  - endpoint environment, transport, auth type, auth config reference, and prod no-auth guardrail;
  - endpoint URL policy with no credentials or secret-like query parameters;
  - tool name, description, input schema, risk level, default permission, visibility, permission
    group, scopes, and high-risk confirmation metadata.
- Sanitized provider submission artifact export.
- Unit tests proving invalid metadata fails locally and exported artifacts do not include secrets.

## Out Of Scope

- Runtime hosting for provider MCP servers.
- Uploading submissions to MCP Nexus APIs.
- Public npm publishing.
- Live provider credentials, tokens, or OAuth flows.
- Weakening server-side developer submission validation or admin review.

## Tasks

- [x] Spec check: confirm Phase 9 roadmap, provider submission service, MCP submission service, and
  registry schemas.
- [x] Red test: add provider SDK tests before package implementation.
- [x] Implement package boundary and typed metadata builders.
- [x] Implement local validation and sanitized artifact export.
- [x] Focused tests: `pnpm --filter @pine-connect/provider test`.
- [x] Typecheck, lint, build, and diff hygiene.
- [x] Spec compliance review.
- [x] Audit eligibility review.
- [x] Observability eligibility review.
- [x] Security/no-secrets review.
- [x] Code quality review.
- [ ] Commit, merge to local main, and remove worktree/branch.

## Review Notes

- Audit eligibility: not applicable because this SDK package performs local metadata construction
  only and does not mutate MCP Nexus state.
- Observability eligibility: not applicable because this SDK package has no request handling,
  external calls, queues, retries, database, Redis, or runtime tool-call paths.
- Security review: provider SDK artifacts omit `authSecret`, reject endpoint credentials and
  secret-like query parameters, strip sensitive metadata keys, and remove schema examples/defaults
  before export.
- Code quality review: package remains isolated under `packages/sdk-provider`; exported APIs have
  TSDoc; validation helpers are local, deterministic, and do not weaken server-side review.
