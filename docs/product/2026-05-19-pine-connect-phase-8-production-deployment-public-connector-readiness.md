# MCP Nexus Phase 8 Production Deployment And Public Connector Readiness

**Status:** Draft for product, platform, security, and release alignment  
**Date:** 2026-05-19  
**Product:** MCP Nexus  
**Phase:** Phase 8 - Production Deployment And Public Connector Readiness

## Product Goal

Phase 8 makes MCP Nexus deployable as a production-grade remote MCP gateway and OAuth resource
server. The product should be ready for controlled private connector testing from ChatGPT,
Claude-style MCP clients, and enterprise AI clients without changing application code between
local, staging, and production.

Earlier phases built the secure gateway, registry management, production security controls,
provider onboarding, marketplace governance, UI modernization, and release evidence foundation.
Phase 8 turns those capabilities into an environment-driven deployment contract: public HTTPS
metadata, fail-closed production config, health/readiness checks, release promotion evidence,
observability routing, and remote MCP client compatibility checks.

## Product Boundary

In scope:

- Environment-specific deployment contract for `local`, `dev`, `uat`, and `prod`.
- Public base URL, OAuth issuer, OAuth resource, token endpoint, authorization endpoint, and MCP
  endpoint validation.
- Production fail-fast configuration checks for local-only defaults, no-auth modes, insecure URLs,
  memory-only stores, fake KMS, non-durable audit sinks, and missing observability routing.
- Runtime health and readiness endpoints that expose safe status only.
- Docker/runtime deployment configuration docs and smoke commands.
- CI/CD release gate scripts that prove config, metadata, OpenAPI docs, no-secrets scans, and
  smoke evidence are ready before promotion.
- Private remote MCP client readiness for ChatGPT/Claude-style clients using standards-compliant
  OAuth and MCP metadata.
- Operator-owned production rollout evidence templates for DNS, TLS, secrets manager,
  Keycloak/identity provider, managed Postgres, managed Redis, logs, metrics, traces, and rollback.

Out of scope:

- Choosing or provisioning a specific cloud provider.
- Public app marketplace submission to ChatGPT, Claude, or any third-party directory.
- Payment routing, x402 execution, settlement, or revenue share.
- Provider-owned embedded UI apps.
- Replacing Keycloak as the identity provider.
- Rewriting existing gateway, registry, marketplace, or runtime safety domain behavior.
- Completing Phase 7 manual visual QA; that remains operator-owned and deferred until product
  acceptance is scheduled.

## Design Principles

### Same Code, Environment-Only Promotion

The same committed MCP Nexus build must run in local, staging, and production. Environment-specific
behavior must come from configuration, secret managers, infrastructure, and database state rather
than code branches or hardcoded deployment values.

Examples:

- Public URLs are read from environment variables.
- Identity provider issuer and client credentials are configured per environment.
- KMS provider and key IDs are configured per environment.
- Runtime safety, rate-limit, audit, and confirmation stores are configured per environment.
- Provider OAuth client secrets are supplied through secret-managed configuration, not source code.

### Production Fails Closed

Production startup and release gates must deny unsafe configuration before traffic reaches users or
AI clients.

Production must reject:

- `AUTH_MODE=dev`.
- `ALLOW_NO_AUTH_MCP=true`.
- `API_PUBLIC_URL`, `APP_BASE_URL`, `MCP_PUBLIC_URL`, or OAuth metadata that uses `localhost`,
  loopback IPs, private test domains, or non-HTTPS public URLs.
- Fake or local KMS providers.
- Memory-only rate-limit, confirmation, audit, validation, or runtime safety stores.
- Missing durable audit sink or fail-closed audit policy for security-critical events.
- Missing observability routing for logs, metrics, and alert sinks.
- Test provider endpoints promoted into production without explicit allow-list evidence.

### Public Metadata Is A Contract

Remote MCP clients discover and authenticate through public metadata. The public metadata must be
stable, standards-compatible, and reachable from outside the developer machine.

The deployment contract includes:

- `/.well-known/oauth-protected-resource`.
- `/.well-known/oauth-authorization-server`.
- `/oauth/register`.
- `/oauth/authorize`.
- `/oauth/token`.
- `/mcp`.
- `WWW-Authenticate` challenge on unauthenticated MCP requests.

Every metadata response must use the configured public HTTPS origin and resource URL. It must never
leak localhost URLs, internal container hostnames, bearer tokens, auth codes, cookies, callback
state, provider credentials, or raw provider evidence.

### Readiness Is Stronger Than Liveness

`/health` should answer whether the process is alive. `/ready` should answer whether the deployment
can safely receive production traffic.

Readiness must safely verify:

- Configuration contract passed.
- Database is reachable and migrations are current enough for the API.
- Redis is reachable when configured as required for rate limits, sessions, validation jobs, or
  confirmations.
- Identity provider discovery is reachable when `AUTH_MODE=keycloak`.
- OAuth and MCP public metadata is internally consistent.
- Durable audit and alert sinks are configured for production.

Readiness responses must be safe summaries. They must not expose raw URLs with credentials,
database URLs, Redis URLs, Keycloak client secrets, token values, provider auth refs, or internal
stack traces.

### Operator Evidence Is Sanitized

Production rollout requires human/operator evidence, but that evidence must be safe to commit.

Allowed evidence:

- Environment names.
- Pass/blocked status.
- Sanitized summaries.
- Public domain labels without query strings.
- Command names.
- Timestamped release decision summaries.

Forbidden evidence:

- Tokens, cookies, auth codes, callback query strings, passwords, API keys, provider secrets,
  database URLs with credentials, Redis URLs with credentials, private keys, raw provider payloads,
  screenshots containing secrets, and raw logs.

## Deployment Personas

### Platform Operator

Owns infrastructure configuration, secrets manager wiring, managed database/Redis, DNS, TLS,
runtime replicas, container deployment, rollout, rollback, and production smoke evidence.

### Security Admin

Owns fail-closed production policy, KMS, durable audit, alerting, production no-auth blocks,
emergency kill switches, access control, and release sign-off for security controls.

### Developer Experience Owner

Owns public docs, SDK installation examples, private remote MCP client setup guidance, OpenAPI
metadata, and connector-readiness instructions.

### Product Owner

Owns release readiness, Phase 7 visual QA acceptance when scheduled, public connector positioning,
and third-party client testing scope.

### Enterprise Customer Admin

Configures organization-level access controls, connects MCP Nexus to approved AI clients, and
validates that only approved connectors and tools are exposed.

## Core Product Stories

### Validate Production Config Before Startup

As a platform operator, I want production startup to fail before binding the API port when critical
configuration is unsafe, so that misconfigured deployments cannot accidentally expose local or test
behavior.

Acceptance criteria:

- Config validation distinguishes local/dev convenience from uat/prod requirements.
- Production rejects localhost, loopback, and non-HTTPS public URLs.
- Production rejects local/fake KMS, memory stores, no-auth MCP, dev auth, and disabled durable
  audit controls.
- Validation errors are structured, safe, and reference variable names without echoing secret
  values.
- Tests cover every production-only rejection and lower-environment allowance.

### Serve Correct Public OAuth And MCP Metadata

As an AI client, I want MCP Nexus to publish standards-compatible OAuth and MCP metadata, so that I
can authenticate without manual endpoint discovery.

Acceptance criteria:

- Protected resource metadata advertises the configured public MCP resource.
- Authorization server metadata advertises the configured public authorization and token endpoints.
- Unauthenticated `/mcp` requests return a `WWW-Authenticate` challenge using the configured public
  protected-resource metadata URL.
- Dynamic client registration, PKCE authorization, and token exchange continue to work with public
  HTTPS URLs.
- Metadata smoke tests fail if localhost, loopback, internal Docker hostnames, or non-HTTPS public
  URLs appear in production evidence.

### Prove Deployment Readiness

As a release owner, I want a deterministic readiness report, so that staging and production
promotion decisions are repeatable.

Acceptance criteria:

- `pnpm smoke:phase8:deployment-config` validates source-level deployment contract expectations.
- `pnpm smoke:phase8:metadata` validates OAuth/MCP metadata behavior without requiring live secrets.
- `pnpm smoke:phase8:release-readiness` produces a sanitized evidence document.
- Operator-owned evidence groups remain blocked by default until explicitly supplied.
- Evidence generation rejects secrets, callback URLs with query strings, private URLs, and raw
  provider payloads.

### Support Private Remote MCP Client Testing

As a developer or enterprise tester, I want clear private setup guidance for ChatGPT/Claude-style
remote MCP clients, so that MCP Nexus can be tested before public directory submission.

Acceptance criteria:

- Docs explain the MCP resource URL, OAuth flow, protected-resource challenge, scopes, and expected
  redirect behavior.
- Docs separate private testing from public marketplace submission.
- Docs state which steps happen in the AI client and which happen in MCP Nexus.
- Docs never include live tokens, auth codes, callback URLs with query strings, cookies, provider
  credentials, or production secrets.

### Operate With Observable Production Signals

As an on-call operator, I want production logs, metrics, traces, readiness failures, and alert
routes documented and validated, so that incidents can be diagnosed without exposing secrets.

Acceptance criteria:

- Request IDs or correlation IDs are present in API/MCP error paths.
- Safe readiness failure reasons are visible.
- Log, metric, trace, audit, and alert sink configuration is documented.
- Production readiness blocks when required observability routing is absent.
- Runbooks describe rollback, emergency disable, and metadata discovery troubleshooting.

## Phase 8 Slice Map

### Slice 66: Production Deployment Configuration And Environment Contract

Build the strict deployment config model, fail-fast validation, environment matrix docs, and
source-derived deployment config smoke evidence.

### Slice 67: Public OAuth And MCP Metadata Conformance

Harden public metadata generation, protected-resource challenge behavior, OAuth discovery,
resource/audience checks, and metadata conformance smoke tests for remote MCP clients.

### Slice 68: Runtime Health, Readiness, And Deployment Artifacts

Add safe `/ready` behavior, deployment artifact docs, container/runtime checks, migration readiness,
Redis/KMS/Keycloak readiness adapters where practical, and deployment smoke evidence.

### Slice 69: Managed Observability And Incident Runbooks

Document and validate production log/metric/trace/alert sink requirements, safe diagnostic context,
runbooks for OAuth/MCP connection failures, and emergency rollback/disable workflows.

### Slice 70: CI/CD Promotion Gates And Release Evidence

Create CI-friendly promotion checks for config, tests, OpenAPI, docs, no-secrets scans, metadata,
readiness, evidence generation, and release artifact integrity.

### Slice 71: Private Remote MCP Client Readiness

Add private testing guidance, smoke evidence templates, and compatibility checks for ChatGPT,
Claude-style `mcp-remote`, and generic remote MCP clients without depending on public app directory
approval.

### Slice 72: Phase 8 Production Readiness Closure

Create final Phase 8 release evidence, operator-owned production evidence inputs, blocked-by-default
production approval, and tracker updates.

## Phase 8 Completion Criteria

Phase 8 can be called locally complete when:

- Production deployment config fails closed for unsafe production values.
- Public OAuth/MCP metadata is generated from public HTTPS config and passes source-level smoke
  checks.
- Safe `/health` and `/ready` behavior is available and documented.
- Production deployment, observability, rollback, and private remote MCP client runbooks exist.
- CI/promotion scripts can generate sanitized evidence.
- Production rollout evidence remains blocked by default until operator-owned infrastructure,
  secrets manager, DNS, TLS, managed storage, observability, and manual Phase 7 product QA evidence
  are supplied.

## Residual Operator-Owned Work

The following work is intentionally outside local implementation:

- Cloud provider account setup.
- Managed Postgres/Redis/KMS/SIEM provisioning.
- DNS and TLS certificate changes.
- Keycloak production realm/client provisioning.
- Production secrets manager population.
- Live ChatGPT/Claude private connector execution.
- Public app directory submission.
- Phase 7 manual visual QA acceptance.
- Live provider/SWIGGY validation and third-party allow-list updates.
