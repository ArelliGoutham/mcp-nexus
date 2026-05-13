---
title: Phase 3 Security Release Gate
description: Run the local Phase 3 security release gate and review sanitized production-security evidence.
---

# Phase 3 Security Release Gate

`pnpm smoke:phase3:security-release` is the local release gate for Phase 3 production security and compliance controls.

The command verifies source-derived evidence for KMS-shaped token encryption, token lifecycle hardening, production no-auth guardrails, runtime rate limits and kill switches, immutable audit receipts, alerting, high-risk tool confirmation, masking, docs, and OpenAPI coverage.

## Run The Gate

```bash
pnpm smoke:phase3:security-release
```

The command writes:

```text
docs/templates/phase-3-security-release-evidence.md
```

## Result States

| State | Meaning |
| --- | --- |
| `pass` | All required local Phase 3 evidence groups passed and the artifact was written. |
| `blocked` | One or more required evidence groups are missing or failing. Review the sanitized group names in the artifact. |
| `unsafe` | The sanitizer found sensitive content and refused to render or write unsafe evidence. |

## Automated Local Evidence

The release gate is local and deterministic. It does not require Docker, Postgres, Redis, Keycloak, a browser, live Swiggy credentials, or a running API server.

It checks committed source, tests, docs, generated OpenAPI output, and existing Phase 3 smoke-report boundaries.

## Operator-Owned Evidence

Live Swiggy/provider validation, managed cloud KMS configuration, object-lock storage, SIEM/PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.

The local release gate proves Pine Connect's code and docs are ready for those deployment-specific controls.

## Sensitive Evidence Boundary

Never paste provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, KMS plaintext, KMS key material, ciphertext payloads, database URLs, Redis URLs, provider payloads, raw prompts, or raw tool-call arguments into the release-gate artifact.

The release-gate command fails closed when it detects sensitive-looking keys or values.
