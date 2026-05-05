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
10. Check code quality and architecture boundaries.
11. Run final verification.
12. Commit with a focused message.
13. Report what changed, what was verified, and any residual risk.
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
