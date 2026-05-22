# Agent Development Process

**Status:** Required for all implementation work  
**Date:** 2026-05-06  
**Applies to:** Coding agents, background workers, subagents, and inline implementation sessions

## Purpose

This document defines how implementation work must be done in Pine Connect. The goal is to prevent rushed coding, large unreviewable files, missed requirements, weak tests, and false completion claims.

All coding agents must follow this process unless the user explicitly overrides it for a specific task.

## Required Superpowers Workflow

Implementation work follows this sequence:

```text
1. Confirm the relevant product, spec, and plan documents.
2. Use Superpowers planning before coding.
3. Use Superpowers TDD for feature or bugfix work.
4. Write the failing test first.
5. Run the test and confirm it fails for the expected reason.
6. Implement the smallest coherent change.
7. Run the test and confirm it passes.
8. Run relevant broader tests.
9. Check spec compliance.
10. Check SDK impact.
11. Check security compliance.
12. Check audit and observability compliance eligibility.
13. Check code quality and architecture boundaries.
14. Run final verification.
15. Commit with a focused message.
16. Report what changed, what was verified, and any residual risk.
```

## TDD Requirements

Every feature or bugfix must prefer test-first development.

Required loop:

```text
Red
  Write a failing test for the behavior.
  Run it.
  Confirm it fails for the expected reason.

Green
  Implement the smallest coherent change.
  Run the focused test.
  Confirm it passes.

Refactor
  Improve structure only after the behavior is protected.
  Run the focused test again.
```

If a task cannot reasonably be tested first, the agent must state why in the implementation notes and add the nearest practical verification.

## Spec Compliance Review

Before claiming a task is complete, the agent must compare the implementation against:

- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`
- The active implementation plan in `docs/superpowers/plans/`

The review must check:

- Required user stories are covered.
- Auth and token boundaries are respected.
- Provider tokens are never exposed to ChatGPT, Claude, browser JavaScript, logs, traces, or audit metadata.
- RBAC and ownership rules are enforced server-side.
- Local testing requirements still work.
- Environment-driven configuration is used instead of hardcoded values.
- Error handling returns safe, user-actionable messages.

## SDK Impact Review

Every code change must include an SDK impact check before completion. This does not mean every
change must edit SDK packages. It means the agent must decide whether the change affects public
contracts consumed by `@pine-connect/*` SDK users.

SDK package paths:

- `packages/sdk-client`
- `packages/sdk-provider`
- `packages/sdk-safety`

A change is SDK-impacting when it affects:

- Public API routes, request/response schemas, auth headers, OAuth flows, connector flows, tool
  permission flows, provider onboarding flows, marketplace flows, or runtime safety decisions.
- Types or contracts exported from application packages that SDKs mirror or document.
- Error shape, pagination, filtering, status values, enum values, risk classifications, or
  permission names exposed to API consumers.
- SDK package metadata, package exports, README files, examples, generated docs, or release
  evidence.
- Behavior documented under `apps/docs/src/content/sdks`.

If SDK-impacting, the agent must verify:

- The affected SDK package API remains compatible or receives a deliberate versioned update.
- SDK exported types and examples match the backend contract.
- SDK docs under `apps/docs/src/content/sdks` are updated when installation, auth, usage, or safety
  behavior changes.
- Package boundaries remain safe: SDKs must not acquire, refresh, persist, vault, or log user,
  provider, npm, database, Redis, or session credentials.
- SDK package security remains safe before any release or readiness claim:
  - Package contents are controlled by explicit `files` allowlists.
  - Tarball inspection confirms no `.env` files, generated outputs, caches, coverage, tests,
    internal-only files, raw provider payloads, raw MCP tool arguments, prompts, database URLs,
    Redis URLs, private keys, cookies, auth codes, access tokens, refresh tokens, npm tokens, or
    session tokens are included.
  - SDK packages do not introduce runtime credential storage, token refresh, token vaulting,
    logging of credentials, or browser exposure of provider credentials.
  - Local automation does not run `npm publish`, `npm login`, `npm token`, or equivalent registry
    mutation commands.
  - Publication evidence remains readiness-only unless a separate operator-owned publication
    record proves real npm publication.
- Relevant SDK checks run, choosing the narrowest useful commands first:

```bash
pnpm --filter @pine-connect/client typecheck
pnpm --filter @pine-connect/provider typecheck
pnpm --filter @pine-connect/sdk-safety typecheck
pnpm smoke:phase11:sdk-pack-dry-run
pnpm smoke:phase11:sdk-install-from-tarball
pnpm smoke:phase11:sdk-publication-release-gate
```

If not SDK-impacting, the agent must state:

```text
SDK impact: not applicable because <reason>.
```

If SDK-impacting, the agent must state:

```text
SDK impact: applicable
SDK compliance: passed
SDK verification: <commands run>
```

If SDK impact is applicable but not checked, the task is not complete.

## Security Compliance Review

Every implementation task must include a security review before completion. This applies even when
the change is not SDK-impacting, audit-eligible, or observability-eligible.

A change is security-impacting when it affects:

- Authentication, authorization, session handling, signup, sign-in, sign-out, OAuth, API keys, MCP
  bearer tokens, or AI-client connection state.
- User, provider, admin, organization, marketplace, tool, permission, role, policy, or audit data.
- Provider token storage, token refresh, reconnect, disconnect, vaulting, KMS, encryption,
  redaction, masking, or credential handling.
- Public API input validation, output serialization, generated schemas, webhooks, callbacks,
  redirects, CORS, cookies, headers, or CSRF boundaries.
- External calls, MCP server routing, tool execution, high-risk confirmation flows, rate limits,
  emergency disables, queues, retries, timeouts, or degraded-mode behavior.
- Logs, traces, metrics, evidence files, screenshots, docs, generated artifacts, package contents,
  fixtures, seed data, or any output that could leak sensitive values.
- Dependencies, build scripts, package scripts, release scripts, Docker images, CI workflows, or
  deployment configuration.

If security-impacting, the agent must verify:

- Authorization and ownership checks are enforced server-side, not only hidden in UI components.
- Inputs are validated through structured schemas or typed boundaries, not ad hoc string handling
  for security-sensitive values.
- Outputs, logs, audit metadata, traces, screenshots, docs, and evidence redact tokens, secrets,
  cookies, authorization codes, passwords, private keys, database URLs, Redis URLs, provider
  payloads, raw prompts, and raw MCP tool arguments.
- Secrets and environment-specific values remain configuration-driven and are not hardcoded.
- New dependencies, scripts, release steps, generated artifacts, and package contents do not
  introduce credential exposure or unexpected execution paths.
- Tests or focused verification cover the security behavior where practical; otherwise the
  implementation notes explain the residual risk.

If not security-impacting, the agent must state:

```text
Security impact: not applicable because <reason>.
```

If security-impacting, the agent must state:

```text
Security impact: applicable
Security compliance: passed
Security verification: <commands or review performed>
```

If security impact is applicable but not checked, the task is not complete.

## Audit And Observability Compliance Review

Every change must include an audit and observability eligibility check. This does not mean every change must add audit events, logs, metrics, or traces. It means the agent must decide whether the change touches behavior that requires them.

### Audit Eligibility

A change is audit-eligible when it affects:

- Authentication, signup, sign-in, sign-out, OAuth consent, or AI-client connection state.
- Provider company, MCP server, endpoint, tool, category, or environment configuration.
- User provider/MCP connections.
- Provider token creation, refresh, rotation, revoke, reconnect, or deletion.
- Tool permission grant, revoke, default permission, or risk classification.
- Runtime tool-call allow/deny decisions.
- Admin actions, security actions, emergency disables, or role-sensitive dashboard mutations.
- Access to masked audit views or security-sensitive operational views.

If audit-eligible, the agent must verify:

- The correct audit event type exists or is added.
- The audit event includes request ID, actor user ID when available, target resource IDs, environment, decision, and reason where applicable.
- Audit metadata is masked and does not include raw provider tokens, refresh tokens, authorization codes, API keys, passwords, session tokens, or unmasked sensitive user data.
- Tests cover the audit event for the changed behavior or the implementation notes explain why a direct test is not practical.

If not audit-eligible, the agent must state:

```text
Audit eligibility: not applicable because <reason>.
```

### Observability Eligibility

A change is observability-eligible when it affects:

- Request handling, MCP tool calls, provider routing, or external provider calls.
- Token refresh or reconnect flow.
- Queue jobs, workers, retries, or scheduled tasks.
- Cache, rate limit, database, or Redis behavior.
- Error handling, timeout behavior, retry behavior, or degraded-mode behavior.
- Security-sensitive allow/deny decisions.
- Performance-sensitive hot paths.

If observability-eligible, the agent must verify:

- Logs include a request ID or correlation ID.
- Logs are structured and redact sensitive fields.
- Errors include safe diagnostic context without secrets.
- Metrics or trace hooks are added when the behavior is long-running, external-call-heavy, or operationally important.
- Timeouts and retry behavior are visible enough to debug production incidents.
- Tests or local verification cover the expected log/audit/metric behavior where practical.

If not observability-eligible, the agent must state:

```text
Observability eligibility: not applicable because <reason>.
```

### Compliance Gate

Before final completion, the agent must report:

```text
SDK impact: applicable/not applicable
SDK compliance: passed/not applicable
Security impact: applicable/not applicable
Security compliance: passed/not applicable
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

If any applicable compliance check is not passed, the task is not complete.

## Code Quality Review

Agents must review their code for:

- SOLID principle violations.
- Business logic inside route handlers.
- Large files that combine unrelated responsibilities.
- Missing ports or interfaces where infrastructure adapters should be replaceable.
- Duplicated validation or type definitions.
- Missing TSDoc on exported functions, classes, interfaces, and cross-module types.
- Missing redaction for sensitive logs.
- Missing request IDs or audit events for sensitive actions.
- Unbounded retries, missing timeouts, or hot-path database overuse.

## Architecture Boundaries

Preferred dependency direction:

```text
route/controller
  -> application service
      -> domain policy/service
          -> repository or external adapter
```

Rules:

- Routes parse input and call services. They do not own business decisions.
- Domain policies decide authorization, permissions, and runtime allow/deny results.
- Repositories own persistence details.
- Adapters own external systems such as Keycloak, Redis, BullMQ, KMS, and external MCP servers.
- Application services depend on interfaces or ports where practical.

## Dashboard RBAC Requirements

Dashboard work must enforce authorization server-side.

Required roles:

```text
end_user
pine_admin
pine_security_admin
pine_readonly_admin
```

Rules:

- `end_user` can manage only their own connections and tool permissions.
- `pine_admin` can manage registry objects.
- `pine_security_admin` can view masked audit/security screens and use emergency controls.
- `pine_readonly_admin` can view admin screens without mutation rights.
- React component hiding is not authorization.
- Every sensitive mutation must be protected by an authorization policy and audited.

## Verification Requirements

Before final response or commit, run the relevant verification commands.

Baseline commands after implementation exists:

```bash
pnpm test
pnpm typecheck
pnpm lint
```

Run narrower focused commands first during TDD, then broader commands before completion.

If a command cannot be run, the agent must state:

- Which command could not run.
- Why it could not run.
- What was run instead.
- What risk remains.

## Completion Report Requirements

Final implementation reports must include:

- Files changed.
- Behavior implemented.
- Tests and checks run.
- Audit eligibility and compliance result.
- Observability eligibility and compliance result.
- Whether the working tree is clean.
- Any residual risk or follow-up.

Agents must not claim completion without fresh verification evidence.

## Commit Requirements

Commits must be focused.

Use messages like:

```text
feat: add registry provider model
test: cover provider token refresh policy
docs: define dashboard RBAC
```

Do not mix unrelated refactors with feature work unless the refactor is required for the feature and covered by tests.
