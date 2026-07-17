# Phase 15 Local Compose Observability Design

**Date:** 2026-05-31
**Product:** MCP Nexus
**Phase:** Phase 15 - Local Compose Observability
**Status:** Approved for implementation planning
**Scope:** Local Docker Compose runtime, service visibility, and Grafana/Loki/Prometheus/Tempo development observability

## Design Summary

Phase 15 makes the local MCP Nexus runtime visible and diagnosable through Docker Compose. The
API and web app move into local Compose alongside Postgres, Redis, Keycloak, and a local Grafana
stack. Developers should be able to answer "what is running, on which port, and where are the
logs?" with `docker compose ps`, `docker compose logs`, and Grafana.

The Phase 15 implementation should prioritize local development observability. It should not claim
production parity, Kubernetes readiness, or Grafana Cloud routing. Production observability remains
operator-owned and is covered by earlier managed-observability evidence docs.

## Goals

- Run API and web in Docker Compose with stable local ports.
- Keep Postgres, Redis, and Keycloak in the same Compose runtime.
- Add a local Grafana stack with Loki, Prometheus, Tempo, Alloy, and a service probe path.
- Route API/web/container stdout logs into Loki.
- Route local immutable audit JSONL and alert JSONL into Loki.
- Expose Grafana dashboards and datasources without manual clicking.
- Preserve local developer auth as the default browser path.
- Provide deterministic smoke/contract tests for the Compose and observability configuration.
- Document one local command path for starting, stopping, inspecting, and resetting the runtime.

## Non-Goals

- Do not add Kubernetes manifests, Helm charts, Grafana Cloud credentials, or cloud-specific
  collectors.
- Do not add a new production deployment adapter.
- Do not add application `/metrics` counters or OpenTelemetry spans in Phase 15.
- Do not claim Tempo contains API traces until app instrumentation exists.
- Do not commit real tokens, cookies, callback query strings, provider payloads, prompts, tool
  arguments, database URLs with real credentials, or raw operational captures.
- Do not make Keycloak browser login the default path inside the containerized runtime. Local
  dev-auth remains the default because the existing Keycloak issuer contract has one URL and Docker
  browser login needs separate internal and external hostname handling.

## Local Runtime Shape

The full local runtime should be available through Compose.

| Service             | Host URL or port                | Purpose                                                    |
| ------------------- | ------------------------------- | ---------------------------------------------------------- |
| `api`               | `http://localhost:4000`         | Fastify API and MCP gateway                                |
| `web`               | `http://localhost:3000`         | Next.js customer/admin/developer app                       |
| `postgres`          | `localhost:5432`                | Local system of record                                     |
| `redis`             | `localhost:6379`                | Local runtime cache and short-lived state                  |
| `keycloak`          | `http://localhost:8080`         | Local realm container, available but not default auth mode |
| `grafana`           | `http://localhost:3001`         | Local dashboards                                           |
| `loki`              | `http://localhost:3100`         | Local log storage                                          |
| `prometheus`        | `http://localhost:9090`         | Local metrics and service probe storage                    |
| `tempo`             | Compose network only by default | Local trace backend readiness                              |
| `alloy`             | Compose network only by default | Local log collector                                        |
| `blackbox-exporter` | Compose network only by default | HTTP service health probes for Prometheus                  |

The API should listen on `0.0.0.0` inside the container and remain reachable from the host on
`localhost:4000`. The web app should remain reachable from the host on `localhost:3000`. Browser
URLs should keep using `localhost` because the browser runs on the host, not inside the Docker
network.

## Compose Command Contract

The repository should expose clear commands:

```bash
pnpm docker:up
pnpm docker:down
pnpm docker:logs
pnpm docker:ps
pnpm docker:reset
```

`pnpm docker:up` should start the full local runtime, including API, web, dependencies, and
observability. Add a separate explicit dependency-only command for focused package work:

```bash
pnpm docker:infra:up
```

The docs must stop treating `pnpm dev:api` and `pnpm dev:web` as the primary local runtime path.
Those commands can remain for focused package development, but the documented default should be
Compose.

## API And Web Containers

The API and web services should run from the repository source with local development commands:

- API command: `pnpm dev:api`
- Web command: `pnpm dev:web`

The implementation should use the official `node:22-bookworm-slim` image with Corepack and
persistent named volumes for `node_modules` and the pnpm store. This avoids a production image build
requirement while still making services visible in Docker. The containers should use bind-mounted
source so code changes can be picked up by the development servers.

The API service must override local host-only settings for container networking:

```dotenv
MCP_NEXUS_ENV=local
API_HOST=0.0.0.0
API_PORT=4000
API_PUBLIC_URL=http://localhost:4000
APP_BASE_URL=http://localhost:3000
MCP_PUBLIC_URL=http://localhost:4000/mcp
DATABASE_URL=postgres://MCP Nexus:pinedev@postgres:5432/mcp_nexus
REDIS_URL=redis://redis:6379
AUTH_MODE=dev
NEXT_PUBLIC_AUTH_MODE=dev
LOGGING_ENABLED=true
AUDIT_ENABLED=true
IMMUTABLE_AUDIT_SINK=file
IMMUTABLE_AUDIT_FAIL_CLOSED=false
IMMUTABLE_AUDIT_FILE_PATH=/var/log/mcp-nexus/immutable-audit.jsonl
ALERT_SINK=file
ALERT_FILE_PATH=/var/log/mcp-nexus/alerts.jsonl
```

The web service must use:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_AUTH_MODE=dev
```

The local Keycloak service should remain available for explicit Keycloak-mode testing, but Phase 15
should not try to solve the single-issuer internal/external hostname problem. A later slice can add
a dedicated Keycloak browser-login profile if needed.

## Database Initialization

Compose should include deterministic one-shot services for:

- database migrations;
- registry seed data.

The API should not race the database schema. It should depend on the migration service completing
successfully, and it should depend on the registry seed completing successfully. The registry seed
is idempotent and should be part of normal local startup because the customer and admin UIs are much
more useful with the local fixture records present.

The one-shot services should run with the same container-safe `DATABASE_URL` as the API.

## Observability Signal Flow

Local observability should use existing safe signals first.

```text
api/web/container stdout
  -> Docker logging
  -> Alloy Docker log source
  -> Loki
  -> Grafana logs dashboard

api immutable audit file
  -> /var/log/mcp-nexus/immutable-audit.jsonl
  -> Alloy file source
  -> Loki
  -> Grafana audit dashboard

api alert file
  -> /var/log/mcp-nexus/alerts.jsonl
  -> Alloy file source
  -> Loki
  -> Grafana alert dashboard

service health endpoints
  -> blackbox exporter
  -> Prometheus
  -> Grafana service health dashboard

future app traces
  -> OpenTelemetry exporter
  -> Tempo
  -> Grafana traces view
```

Prometheus and Tempo are included to keep the local stack shape close to the intended observability
direction. Phase 15 should not fake API metrics or traces. Dashboards must label app metrics and
traces as future instrumentation when no real data source exists yet.

## Grafana Provisioning

Grafana should start with provisioned datasources:

- Loki;
- Prometheus;
- Tempo.

Grafana should also include local dashboards for:

- service health from Prometheus blackbox probes;
- API and web logs from Loki;
- audit events from immutable audit JSONL;
- security alerts from alert JSONL.

Dashboards should use stable service labels such as `service`, `component`, and `environment`.
They must not require user IDs, provider account IDs, tenant IDs, callback URLs, tokens, raw tool
arguments, prompts, or provider payloads as labels.

## Log And Evidence Storage

Runtime-generated local evidence should live outside tracked source files:

```text
.local/observability/
  audit/
    immutable-audit.jsonl
    alerts.jsonl
```

The implementation should add `.local/` to `.gitignore`. Grafana provisioning, Prometheus config,
Tempo config, Loki config, Alloy config, and dashboard JSON files are source-owned and should live
under `infra/observability/`.

The local audit and alert files are developer evidence only. They are not production retention,
immutability, or compliance storage.

## Service Health

Compose health checks should cover:

- API `/health`;
- web root route;
- Postgres readiness;
- Redis ping;
- Keycloak realm readiness at `/realms/mcp-nexus`;
- Grafana HTTP readiness;
- Loki readiness;
- Prometheus readiness.

Prometheus blackbox probes should independently check these Compose-network URLs:

- `http://api:4000/health`;
- `http://web:3000`;
- `http://grafana:3000/api/health`;
- `http://loki:3100/ready`;
- `http://prometheus:9090/-/ready`;
- `http://keycloak:8080/realms/mcp-nexus`.

Grafana should make those probe results visible as up/down panels.

## Security And Masking

Phase 15 is observability-eligible and security-sensitive because it routes logs and audit
evidence into local tooling.

Allowed local observability content:

- timestamp;
- service name;
- route family;
- status or decision;
- safe reason code;
- request or correlation ID;
- environment;
- duration;
- safe component labels.

Forbidden content:

- access tokens;
- refresh tokens;
- bearer tokens;
- cookies;
- authorization codes;
- callback query strings;
- API keys;
- client secrets;
- passwords;
- private keys;
- database URLs with real credentials;
- Redis URLs with real credentials;
- provider tokens;
- raw provider payloads;
- raw request bodies;
- raw response bodies;
- prompts;
- raw MCP tool arguments;
- stack traces that include secrets.

All smoke output, dashboard examples, docs, and committed configuration must use synthetic local
values only.

## Testing Strategy

The implementation plan should use TDD. Start with failing contract tests or smoke tests that
inspect source-owned config and docs before writing the Compose and observability files.

Required test coverage:

- `docker-compose.yml` defines API and web services with fixed ports.
- API service uses container-safe database and Redis hostnames.
- API service enables stdout logging, audit, immutable audit file sink, and alert file sink.
- API service writes audit and alert files under `/var/log/mcp-nexus`.
- Compose defines Grafana, Loki, Prometheus, Tempo, Alloy, and blackbox exporter services.
- Grafana provisioning defines Loki, Prometheus, and Tempo datasources.
- Alloy config collects Docker logs and tails immutable audit and alert JSONL files.
- Prometheus config includes blackbox service probes.
- Local runtime docs list the fixed URLs and Docker inspection commands.
- Git ignore rules exclude `.local/`.
- Sanitizer tests reject secrets and raw observability captures in smoke evidence.

Focused verification should include:

```bash
node --test scripts/smoke/local-compose-observability-report.test.mjs
pnpm smoke:local:compose-observability
```

Broader verification before implementation completion should include:

```bash
pnpm test
pnpm typecheck
```

If Docker is available in the execution environment, also verify:

```bash
pnpm docker:up
docker compose ps
curl http://localhost:4000/health
curl http://localhost:3000
curl http://localhost:3001/api/health
pnpm docker:down
```

If Docker is unavailable, the implementation must still pass source-level smoke tests and document
that live container verification was not run.

## Documentation Impact

Update local development docs to make Compose the default runtime:

- service URLs;
- startup command;
- shutdown command;
- status command;
- logs command;
- reset command;
- where audit and alert JSONL files are written;
- where to open Grafana;
- which datasources and dashboards are expected;
- why Keycloak mode is not the default containerized browser auth path.

The admin observability docs may link to the local Compose runbook but should keep production
managed observability guidance separate.

## Future Work

After Phase 15 is complete, separate follow-up slices can add:

- API Prometheus metrics at `/metrics`;
- OpenTelemetry spans for API, MCP runtime, vault, database, Redis, provider calls, and audit
  writes;
- Keycloak browser-login support inside containerized local runtime;
- local cAdvisor or container resource metrics if service health is not enough;
- Kubernetes and Grafana Cloud deployment adapters.
