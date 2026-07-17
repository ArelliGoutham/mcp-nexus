# Phase 16 Security Observability Hardening Design

**Date:** 2026-05-31
**Product:** MCP Nexus
**Phase:** Phase 16 - Security Observability Hardening
**Status:** Approved for implementation
**Scope:** External-review hardening for provider endpoint safety, HTTP guardrails, CI contract, and local observability retention

## Design Summary

Phase 16 closes the concrete external-review gaps that are valuable now without jumping into
production Kubernetes or Grafana Cloud work. The implementation keeps Phase 15 local Compose as the
development runtime and hardens the API/router behavior around it.

The main risks addressed are provider endpoint SSRF/redirect abuse, unbounded HTTP request bodies,
missing HTTP-level rate limiting, no checked-in CI workflow, and unbounded local observability data
growth.

## Goals

- Block provider MCP calls to loopback, private, link-local, multicast, and reserved network
  addresses outside the local environment.
- Reject provider endpoint URLs that contain credentials or unsafe schemes.
- Disable provider-call HTTP redirects so a public URL cannot redirect into private infrastructure.
- Keep local fixture support by allowing private provider endpoints only when the API factory runs
  with `MCP_NEXUS_ENV=local`.
- Add explicit API body-size and in-memory HTTP rate-limit configuration.
- Keep `/health` exempt from rate limiting so Compose and blackbox liveness checks remain stable.
- Add a repository CI workflow that runs test, typecheck, lint, and Compose syntax validation.
- Add source-level smoke coverage that verifies the CI workflow contract.
- Add local Prometheus and Loki retention limits for the Phase 15 development stack.
- Document where retained local logs, audit files, alerts, and metrics live.

## Non-Goals

- Do not add Kubernetes manifests, Helm charts, or Grafana Cloud routing in this phase.
- Do not add production distributed rate limiting; the rate limiter is an API-process development and
  baseline safety guard.
- Do not add app metrics or OpenTelemetry spans in this phase.
- Do not change the audit event schema or storage repository in this phase.
- Do not remove local developer fixture support for loopback MCP endpoints.

## Runtime Behavior

Provider MCP HTTP calls should validate endpoint URLs before any outbound `fetch`.

Production and non-local environments reject:

- non-HTTP(S) protocols;
- URLs with username or password fields;
- hostnames that are `localhost` or `.localhost`;
- IP literals in private, loopback, link-local, multicast, unspecified, carrier-grade NAT, or
  documentation/reserved ranges;
- hostnames that resolve to blocked addresses when the production API factory supplies DNS
  resolution.

Local environments can allow private endpoint URLs for development fixtures. Redirects remain
disabled in every environment.

The API should read HTTP guardrails from config:

```dotenv
HTTP_BODY_LIMIT_BYTES=1048576
HTTP_RATE_LIMIT_ENABLED=true
HTTP_RATE_LIMIT_MAX_REQUESTS=600
HTTP_RATE_LIMIT_WINDOW_SECONDS=60
```

The rate limiter should return a safe `429` response and `retry-after` header when the request count
for an IP exceeds the configured window. `/health` stays exempt.

## Local Observability Retention

The local Compose observability stack should keep the development signal bounded:

- Prometheus TSDB retention: 3 days.
- Loki log retention: 72 hours.
- Audit and alert JSONL files remain in `.local/observability/audit/` until the developer resets the
  runtime with `pnpm docker:reset`.

The Phase 15 smoke report should verify these source contracts so future changes do not silently
remove retention.

## Verification

- Router unit tests cover rejected private endpoints, local fixture allow-listing, DNS resolution
  rejection, and redirect blocking.
- API/config tests cover HTTP config parsing, body limit behavior, health exemption, and `429`
  rate-limit behavior.
- Smoke tests cover CI workflow contents and local observability retention markers.
- Final verification runs targeted tests plus `pnpm test`, `pnpm typecheck`, `pnpm lint`, and
  `docker compose config --quiet`.
