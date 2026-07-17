---
title: Phase 5 Marketplace Release Gate
description: Run the Phase 5 marketplace release gate and review sanitized local and operator-owned production evidence.
---

# Phase 5 Marketplace Release Gate

`pnpm smoke:phase5:marketplace-release` packages Phase 5 marketplace and commercialization readiness evidence from committed source, tests, docs, generated OpenAPI output, and optional sanitized operator evidence.

The local release gate can pass while production rollout remains blocked by default. Production marketplace exposure is a separate operator-owned decision that requires sanitized evidence from approved deployment, observability, provider, policy, and release systems.

## Run The Gate

```bash
pnpm smoke:phase5:marketplace-release
```

The command writes:

```text
docs/templates/phase-5-marketplace-release-evidence.md
```

A default local run should write the artifact, report `localReleaseStatus` as `pass`, and report `productionRolloutStatus` as `blocked` until every production rollout evidence group is supplied safely.

## Local Evidence Groups

| Group | Meaning |
| --- | --- |
| `marketplace_listing_review` | MCP Nexus admin marketplace listing review, approval, publish, and unpublish controls are represented in source, tests, docs, and OpenAPI output. |
| `user_marketplace_discovery` | End-user marketplace browse and detail views expose only approved, policy-eligible, safe listing data. |
| `provider_analytics` | Provider-facing aggregate analytics avoid raw user, organization, and runtime payload exposure. |
| `verification_badges` | Verification badge grant, revoke, history, and developer-visible badge status paths stay MCP Nexus admin controlled. |
| `organization_policy_enforcement` | Code-owned organization marketplace policy templates and runtime policy decisions are covered. |
| `commercial_usage_reporting` | Safe commercial provider profiles and aggregate usage reports are present without payment execution or settlement logic. |
| `audit_observability_masking` | Audit, observability, and masking boundaries are represented for Phase 5 marketplace workflows. |
| `docs_openapi` | Docusaurus pages and generated OpenAPI artifacts expose the marketplace and commercialization surface. |

## Production Rollout Evidence Groups

Operators can provide sanitized production evidence with:

```bash
PHASE5_MARKETPLACE_RELEASE_PRODUCTION_EVIDENCE_JSON='[...]' pnpm smoke:phase5:marketplace-release
```

The JSON must include every required production group with `pass` status. Missing, pending, blocked, unsafe, or unexpected groups keep production rollout blocked.

| Group | Meaning |
| --- | --- |
| `production_marketplace_approval` | Production marketplace launch approval is recorded in the approved release system. |
| `production_policy_validation` | Target-environment organization marketplace policies were reviewed and validated outside git. |
| `production_provider_commercial_approval` | Provider commercial approval, terms, billing readiness, and support ownership were reviewed without storing sensitive commercial data. |
| `production_observability_routing` | Production logs, metrics, audit routing, alerts, request IDs, masking, and escalation ownership are configured in managed observability systems. |
| `production_rollout_rollback` | Staged rollout, smoke validation, rollback criteria, communication paths, and ownership are recorded. |

## Result States

| State | Meaning |
| --- | --- |
| `pass` | Every required evidence group for that status field is present and passing. |
| `blocked` | Required evidence is missing, pending, blocked, failing, or unexpected. A default production rollout status is blocked. |
| `unsafe` | Evidence contains sensitive-looking material and the command refuses to render or write unsafe output. |
| `pending` | Production evidence has not been supplied yet. |

`localReleaseStatus` and `productionRolloutStatus` are independent. The command exits non-zero only when local release evidence is blocked or unsafe; production rollout can remain blocked while local Phase 5 evidence is complete.

## Operator-Owned Production Boundary

Codex and local CI can collect only source-derived local evidence. Operators own production approval, target-environment policy validation, provider commercial approval, managed observability routing, staged rollout, rollback, customer communication, and support readiness.

The Phase 5 release gate does not approve public marketplace launch automatically. It does not add payment gateway routing, x402 execution, settlement, revenue-share logic, or production self-approval. Production exposure still requires approved operator evidence and release ownership.

## Sensitive Evidence Boundary

This is the sensitive evidence boundary: never paste provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, tenant identifiers, account identifiers, payment credentials, card numbers, or raw payloads into:

- git,
- Docusaurus docs,
- release-gate artifacts,
- screenshots,
- tickets,
- chat messages,
- log excerpts.

Use sanitized evidence references such as release ticket IDs, evidence bundle names, environment labels, checklist names, and pass/fail summaries. The release-gate command fails closed when it detects sensitive-looking keys or values.
