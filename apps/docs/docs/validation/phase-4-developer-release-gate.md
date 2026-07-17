---
title: Phase 4 Developer Release Gate
description: Run the local Phase 4 external developer onboarding release gate and review sanitized evidence.
---

# Phase 4 Developer Release Gate

`pnpm smoke:phase4:developer-release` is the local release gate for Phase 4 controlled external developer onboarding.

The command verifies source-derived evidence for developer identity and provider membership, developer portal boundaries, provider submissions, MCP server and endpoint submissions, endpoint validation, tool preview and review handoff, MCP Nexus approval control, provider onboarding docs, audit masking, and OpenAPI coverage.

## Run The Gate

```bash
pnpm smoke:phase4:developer-release
```

The command writes:

```text
docs/templates/phase-4-developer-release-evidence.md
```

## Result States

| State | Meaning |
| --- | --- |
| `pass` | All required local Phase 4 evidence groups passed and the artifact was written. |
| `blocked` | One or more required evidence groups are missing or failing. Review the sanitized group names in the artifact. |
| `unsafe` | The sanitizer found sensitive content and refused to render or write unsafe evidence. |

## Automated Local Evidence

The release gate is local and deterministic. It does not require Docker, Postgres, Redis, Keycloak, a browser, live provider credentials, or a running API server.

It checks committed source, tests, docs, generated OpenAPI output, and existing Phase 4 onboarding boundaries.

## Operator-Owned Evidence

Live provider validation, production allow-listing, managed secret storage, SIEM or PagerDuty routing, customer-facing rollout decisions, and production credential provisioning remain operator-owned deployment evidence.

The local release gate proves MCP Nexus's code and docs are ready for lower-environment controlled onboarding. External provider developers still cannot self-approve production exposure, promote production endpoints, enable runtime tools, or bypass MCP Nexus admin/security review.

Use [Phase 4 Production Readiness](/validation/phase-4-production-readiness) to package that operator-owned production evidence without storing secrets or target-environment details in git.

## Sensitive Evidence Boundary

Never paste provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments into the release-gate artifact.

The release-gate command fails closed when it detects sensitive-looking keys or values.
