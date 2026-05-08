# Slice 11 Documentation, OpenAPI, And End-To-End Validation Design

**Status:** Draft for review  
**Date:** 2026-05-08  
**Phase:** Phase 1 - Controlled Secure Gateway MVP  
**Depends on:** Slice 9 router/policy/audit/masking, inserted Slice 10 Keycloak callback persistence

## Goal

Finish Phase 1 with a documentation-first validation path. Before running final local and Swiggy end-to-end testing, Pine Connect should have a Docusaurus documentation portal and generated OpenAPI contract so the test flow is repeatable, reviewable, and useful for future developer/admin onboarding.

## Slice Split

### Slice 11A: Documentation Portal And Generated OpenAPI Foundation

Goal: Add Pine Connect documentation as a first-class app and make the API reference generated from Fastify route schemas.

Included:

- `apps/docs` Docusaurus site.
- Docs-first information architecture for product, architecture, local development, operations, validation, and API reference.
- Fastify route-level schemas for documented HTTP endpoints.
- `@fastify/swagger` in dynamic OpenAPI mode as the API contract generator.
- A deterministic OpenAPI artifact, for example `apps/docs/static/openapi/pine-connect-api.json` or an equivalent generated file path.
- Docusaurus API reference page that renders or links the generated OpenAPI artifact.
- Root scripts for docs development, docs build, and OpenAPI generation.
- Documentation runbook for keeping route schemas, generated OAS, and Docusaurus pages in sync.

Excluded:

- Public marketing site polish.
- Documentation versioning.
- Internationalization.
- Algolia search.
- Public/private docs access control.
- Full admin dashboard documentation beyond current Phase 1 behavior.
- Swiggy validation execution.

### Slice 11B: Local MCP And Swiggy End-To-End Validation

Goal: Execute final Phase 1 validation using the 11A docs and OpenAPI contract as the runbook.

Included:

- Local no-auth MCP fixture call validation.
- Local no-auth MCP production-block validation.
- Live Swiggy MCP registration and configuration documentation.
- Swiggy auth configuration and token-flow validation where the target environment allows it.
- Approved Swiggy tool call through Pine Connect.
- Blocked Swiggy tool call before the downstream provider.
- UAT checklist.
- Production readiness checklist.
- Updates to docs based on real validation results.

Excluded:

- Broad marketplace onboarding.
- Production KMS implementation if still outside the current Phase 1 scope.
- Self-serve external developer portal.

## OpenAPI Direction

Use route schemas as the source of truth.

```text
Fastify route schemas
  -> @fastify/swagger dynamic OpenAPI generation
  -> committed or generated OpenAPI JSON artifact
  -> Docusaurus API reference
```

This avoids hand-maintaining endpoint docs separately from runtime validation. For hot or important API paths, Fastify schemas can continue to support request/response validation while also feeding the OpenAPI contract.

Route docs should cover:

- `GET /health`
- `GET /auth/session`
- `POST /auth/dev/continue`
- `GET /auth/keycloak/start`
- `GET /auth/keycloak/callback`
- `POST /auth/logout`
- `GET /.well-known/oauth-protected-resource`
- `GET /.well-known/oauth-authorization-server`
- `POST /oauth/register`
- `GET /oauth/authorize`
- `POST /oauth/token`
- connector catalog/detail routes
- connector deep-link routes
- connector connection routes
- connector permission routes
- `POST /mcp`

The `/mcp` endpoint should be documented as an MCP JSON-RPC endpoint, not as normal REST. Its OpenAPI entry should describe authentication, request content type, response content type, and safety constraints. Detailed MCP tool contracts remain in MCP tool metadata and dedicated docs pages.

## Documentation Information Architecture

`apps/docs` should organize content around how Pine Connect is used and operated:

```text
Introduction
  What Pine Connect is
  Phase 1 status
  Product boundaries

Architecture
  System overview
  Auth and MCP OAuth
  Registry model
  Connections, vault, and permissions
  Router, policy, audit, and masking

Developer Guide
  Local setup
  Environment variables
  Local dev-auth
  Keycloak testing
  MCP OAuth testing
  Adding a provider MCP

API Reference
  Generated OpenAPI reference
  MCP endpoint notes
  Auth and token safety notes

Operations Guide
  Migrations
  Logging
  Audit
  Data masking
  Environment separation

Validation
  Local no-auth MCP E2E
  Swiggy E2E
  UAT checklist
  Production readiness checklist
```

Existing Markdown under `docs/` remains the source for engineering process, product decisions, specs, and plans. Docusaurus pages should link to or adapt those docs, not silently replace them.

## Security And Audit Rules

- OpenAPI examples must never include real tokens, auth codes, cookies, callback state, deep-link session values, ciphertext, database URLs, Redis URLs, Keycloak client secrets, provider client secrets, or Swiggy credentials.
- Auth callback and token exchange docs must show safe summaries, not raw sensitive URLs.
- Route schemas must not expose internal-only implementation fields.
- Generated docs must distinguish local-only endpoints from production-supported endpoints.
- Docs must keep the existing audit and observability compliance process: each implementation change checks whether audit or observability changes are eligible and whether they are complete.

## Testing And Verification

Slice 11A should verify:

- Docusaurus dev server starts.
- Docusaurus production build succeeds.
- OpenAPI generation succeeds from Fastify route schemas.
- Generated OAS contains documented route groups.
- Sensitive example values are not present in generated docs.
- Existing API tests continue to pass.

Slice 11B should verify:

- Local no-auth MCP can be registered and called in local/dev.
- Local no-auth MCP is blocked in prod configuration.
- Swiggy tools can be discovered or imported for the target environment.
- User can connect Swiggy auth where credentials and callback allow-lists are available.
- User can grant Swiggy tool permissions.
- ChatGPT or an equivalent MCP client can call an approved Swiggy tool through Pine Connect.
- Pine Connect blocks an unapproved Swiggy tool before the downstream provider call.
- Audit events and logs remain masked.

## References

- Docusaurus documentation: `https://docusaurus.io/docs`
- Docusaurus docs organization: `https://docusaurus.io/docs/docs-introduction`
- Docusaurus plugin model: `https://docusaurus.io/docs/using-plugins`
- Fastify Swagger/OpenAPI generator: `https://github.com/fastify/fastify-swagger`
- Agent development process: `docs/engineering/agent-development-process.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Phase 1 roadmap: `docs/superpowers/plans/2026-05-06-phase-1-implementation-roadmap.md`
