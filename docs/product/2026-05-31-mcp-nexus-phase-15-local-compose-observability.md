# MCP Nexus Phase 15 Local Compose Observability

**Phase:** Phase 15 - Local Compose Observability
**Date:** 2026-05-31
**Status:** Planned local development evidence

## Goal

Phase 15 makes Docker Compose the default local runtime for MCP Nexus
development evidence. A developer should be able to start the containerized API,
web portal, local data stores, one-shot migration and seed jobs, and the local
observability stack with one command, then inspect fixed URLs and sanitized
local evidence without assembling separate terminals for the default path.

## Scope

- Containerized API and web runtime for local development, providing a
  containerized API and web path for local evidence.
- PostgreSQL and Redis dependencies managed by local Compose.
- One-shot migration and seed jobs for deterministic startup state.
- Grafana, Loki, Prometheus, Tempo, Alloy, and blackbox exporter for local
  observability.
- Docker stdout logs routed to Loki for development inspection.
- Local audit and alert JSONL evidence routed into the local observability path.
- Fixed local URLs for API, web, and Grafana.
- Local smoke evidence for service probes, dashboards, and connector runtime
  behavior.

## Non-Goals

- Phase 15 is local-only development evidence.
- Phase 15 does not claim production parity with managed observability,
  production retention, production access controls, or on-call routing.
- Phase 15 does not replace production deployment, production telemetry, or
  operator-owned public validation evidence.

## Success Criteria

- `pnpm docker:up` starts the default local Compose runtime.
- The API is available at `http://localhost:4000`.
- The web portal is available at `http://localhost:3000`.
- Grafana is available at `http://localhost:3001`.
- Grafana has local datasources for Loki, Prometheus, and Tempo, with
  dashboards for Loki logs, Prometheus service probes, audit evidence, and alert
  evidence.
- Local audit evidence is written to
  `.local/observability/audit/immutable-audit.jsonl`.
- Local alert evidence is written to `.local/observability/audit/alerts.jsonl`.
- The Phase 15 local smoke command,
  `pnpm smoke:phase15:local-compose-observability`, passes and produces the
  expected sanitized local report.
