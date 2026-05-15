# Slice 44: Phase 4 Production Readiness Closure Design

## Status

Draft for implementation.

## Context

Phase 4 controlled external developer onboarding is locally complete through Slice 43. The remaining Phase 4 work is not normal feature implementation. It is operator-owned production evidence:

- live third-party provider validation,
- production allow-listing,
- production credential provisioning,
- managed observability routing,
- final production rollout and rollback evidence.

Slice 43 deliberately keeps those items outside the deterministic local release gate. Slice 44 closes the gap by making the operator-owned residuals explicit, sanitized, repeatable, and release-gated before Phase 5 starts.

## Goals

- Add a production-readiness evidence command for Phase 4 residual work.
- Keep the command deterministic and runnable without real credentials.
- Fail closed unless every required production-readiness evidence group is supplied and passing.
- Reject secrets, endpoint URLs with query strings, raw provider responses, tokens, cookies, auth codes, callback state, private keys, database URLs, Redis URLs, and similar unsafe evidence before writing an artifact.
- Add Docusaurus guidance that explains how operators complete the evidence without leaking secrets.
- Update the Phase 4 roadmap and product tracker so Phase 4 is locally complete and production rollout is explicitly operator-gated.

## Non-Goals

- Do not perform live Swiggy or third-party provider validation.
- Do not add production credentials, callback URLs, provider secrets, endpoint URLs with query strings, or allow-list values to the repository.
- Do not integrate with a real SIEM, PagerDuty account, cloud KMS account, provider portal, or production deployment environment.
- Do not turn Phase 4 into a public marketplace or allow providers to self-approve production exposure.

## Evidence Model

The new command is `pnpm smoke:phase4:production-readiness`.

It writes `docs/templates/phase-4-production-readiness-evidence.md`.

The command has five required evidence groups:

1. `live_provider_validation`
   - proves at least one approved provider endpoint was validated in the target environment using sanitized evidence.
2. `production_allow_listing`
   - proves provider callback URLs, MCP endpoint origins, and AI-client redirect URLs were reviewed and allow-listed outside the repository.
3. `credential_provisioning`
   - proves provider OAuth credentials, vault/KMS configuration, rotation, revoke, and reconnect procedures were provisioned without exposing secret material.
4. `managed_observability_routing`
   - proves logs, metrics, audit sinks, alert routing, request IDs, masking, and escalation routes are configured in the target environment.
5. `rollout_rollback_evidence`
   - proves production rollout approval, staged enablement, smoke validation, rollback criteria, and customer/support communication are recorded.

By default, every group is `pending`, so the command writes a blocked template and exits non-zero. Operators may pass sanitized evidence with `PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON`. The command exits zero only when every required group is present and `pass`.

## Input Contract

`PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON` must be a JSON array:

```json
[
  {
    "id": "live_provider_validation",
    "label": "Live provider validation",
    "status": "pass",
    "evidence": "Approved provider validation completed in target environment with sanitized evidence reference",
    "checks": [
      {
        "id": "provider_mcp_connection",
        "label": "Provider MCP connection",
        "status": "pass",
        "evidence": "Target environment connection and tools/list validation passed; raw response retained only in approved operator evidence store"
      }
    ]
  }
]
```

Allowed statuses are:

- `pass`
- `blocked`
- `pending`
- `unsafe`

The release status is `pass` only when all required groups exist and every required group is `pass`. Any missing, unexpected, `pending`, `blocked`, or `unsafe` group produces a blocked report.

## Sensitive Evidence Boundary

The sanitizer rejects unsafe keys and values anywhere in the input, output, or error path. This includes:

- access tokens,
- refresh tokens,
- provider tokens,
- authorization headers,
- auth codes,
- callback state,
- cookies,
- session identifiers,
- API keys,
- passwords,
- private keys,
- client secrets,
- credential references,
- database URLs,
- Redis URLs,
- endpoint URLs with query strings,
- raw provider response bodies,
- raw prompts,
- raw tool-call arguments.

The artifact may contain safe external references such as ticket numbers, evidence bundle names, environment labels, and pass/fail summaries.

## Documentation

Docusaurus gets a Phase 4 production-readiness page under Validation. It must explain:

- when to run the command,
- why default output is blocked,
- how to provide sanitized operator evidence,
- what each evidence group means,
- what must never be pasted into docs, tickets, screenshots, or git,
- how this differs from the local Slice 43 developer release gate.

The Validation overview and sidebar link to this page.

## Tracker Updates

The Phase 4 roadmap and product phase tracker must say:

- Slice 44 closes local documentation and evidence packaging for Phase 4 production residuals,
- actual live provider execution and production environment changes remain operator-owned,
- Phase 5 can start after Slice 44 because residuals are explicit, gated, and not hidden as unfinished code work.

## Audit And Observability

This slice does not add runtime APIs or mutate production state, so no new runtime audit event is required.

The slice is still observability-relevant because it defines operator evidence for managed observability routing. The report must include an explicit evidence group for logs, metrics, alert routing, audit sinks, request IDs, masking, and escalation ownership.

## Verification

Required verification:

- focused node tests for the new production-readiness report,
- `pnpm smoke:phase4:production-readiness` default blocked behavior,
- `PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON=<safe passing JSON> pnpm smoke:phase4:production-readiness` passing behavior,
- `pnpm --filter @pine-connect/docs build`,
- `pnpm typecheck`,
- `pnpm lint`.

Full `pnpm test` should pass before completion unless the execution window is explicitly constrained.
