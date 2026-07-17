---
title: Phase 4 Production Readiness
description: Close Phase 4 operator-owned production rollout evidence without exposing provider or infrastructure secrets.
---

# Phase 4 Production Readiness

`pnpm smoke:phase4:production-readiness` is the operator-owned production readiness gate for Phase 4 controlled external developer onboarding.

The default local run is intentionally blocked. Phase 4 code can be locally complete while production rollout remains gated on evidence that must be collected in approved deployment systems, provider portals, secret-management systems, observability platforms, and release records.

## Run The Gate

```bash
pnpm smoke:phase4:production-readiness
```

The command writes:

```text
docs/templates/phase-4-production-readiness-evidence.md
```

Without operator evidence, the command exits non-zero and writes a blocked template. This is expected.

## Passing With Sanitized Operator Evidence

Operators can provide sanitized evidence using:

```bash
PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON='[...]' pnpm smoke:phase4:production-readiness
```

The JSON must be an array of evidence groups. Each required group must be present and `pass`.

```json
[
  {
    "id": "live_provider_validation",
    "label": "Live provider validation",
    "status": "pass",
    "evidence": "Approved target-environment provider validation completed; raw runtime details retained only in the approved operator evidence store",
    "checks": [
      {
        "id": "provider_mcp_connection",
        "label": "Provider MCP connection",
        "status": "pass",
        "evidence": "MCP initialize and tools/list validation passed with sanitized evidence reference"
      }
    ]
  }
]
```

## Required Evidence Groups

| Group | Meaning |
| --- | --- |
| `live_provider_validation` | Approved provider endpoint validation completed in the target environment. |
| `production_allow_listing` | Provider origins, MCP endpoint origins, callback URLs, and AI-client redirect URLs were reviewed and allow-listed outside git. |
| `credential_provisioning` | Provider OAuth setup, vault/KMS behavior, token rotation, token revoke, and reconnect procedures were provisioned and reviewed without exposing secret material. |
| `managed_observability_routing` | Logs, metrics, audit sinks, alert routing, request IDs, masking, and escalation ownership are configured in managed production observability systems. |
| `rollout_rollback_evidence` | Production rollout approval, staged enablement, smoke validation, rollback criteria, customer/support ownership, and communication paths are recorded. |

## Result States

| State | Meaning |
| --- | --- |
| `pass` | Every required operator-owned evidence group is present and passing. |
| `blocked` | One or more required groups are missing, pending, blocked, unsafe, or unexpected. |
| `unsafe` | Evidence contains sensitive-looking material and the command refuses to write unsafe output. |
| `pending` | Evidence has not been supplied yet. |

## Sensitive Evidence Boundary

Never paste provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization headers, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments into:

- git,
- Docusaurus docs,
- release-gate artifacts,
- screenshots,
- tickets,
- chat messages,
- log excerpts.

Use sanitized references such as approval ticket IDs, evidence bundle names, environment labels, checklist names, and pass/fail summaries.

## Relationship To The Developer Release Gate

[Phase 4 Developer Release Gate](/validation/phase-4-developer-release-gate) proves local and lower-environment readiness from committed source, tests, docs, generated OpenAPI output, and local smoke-report boundaries.

This production-readiness gate closes the remaining operator-owned rollout boundary. It does not make external provider developers self-approving. Production exposure still requires MCP Nexus admin/security approval, approved provider evidence, configured observability, and rollback ownership.
