# Phase 9 SDK Docs Evidence

Generated: 2026-05-21T00:00:00.000Z

Phase 9 SDK docs source status: pass
SDK publication and production-consumer evidence status: blocked

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
| Consumer TypeScript SDK docs page exists: apps/docs/src/content/sdks/consumer-typescript-sdk.mdoc | pass | apps/docs/src/content/sdks/consumer-typescript-sdk.mdoc contains required Phase 9 SDK docs markers. |
| SDK docs navigation exposes the consumer SDK guide: apps/docs/src/lib/docs-navigation.ts | pass | apps/docs/src/lib/docs-navigation.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/mock-connector-listing.ts | pass | examples/sdk-client/mock-connector-listing.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/mock-permission-check.ts | pass | examples/sdk-client/mock-permission-check.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/mock-tool-call.ts | pass | examples/sdk-client/mock-tool-call.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/mock-error-handling.ts | pass | examples/sdk-client/mock-error-handling.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/mock-support.ts | pass | examples/sdk-client/mock-support.ts contains required Phase 9 SDK docs markers. |
| Consumer SDK examples exist and cover required flows: examples/sdk-client/package.json | pass | examples/sdk-client/package.json contains required Phase 9 SDK docs markers. |
| Consumer SDK source exposes required typed methods and safe errors: packages/sdk-client/src/index.ts | pass | packages/sdk-client/src/index.ts contains required Phase 9 SDK docs markers. |
| SDK paths align with current API routes: apps/api/src/routes/connector-route.ts | pass | apps/api/src/routes/connector-route.ts contains required Phase 9 SDK docs markers. |
| SDK paths align with current API routes: apps/api/src/connections/connector-connection-route.ts | pass | apps/api/src/connections/connector-connection-route.ts contains required Phase 9 SDK docs markers. |
| SDK paths align with current API routes: apps/api/src/connections/connector-permission-route.ts | pass | apps/api/src/connections/connector-permission-route.ts contains required Phase 9 SDK docs markers. |
| SDK paths align with current API routes: apps/api/src/routes/mcp-route.ts | pass | apps/api/src/routes/mcp-route.ts contains required Phase 9 SDK docs markers. |
| SDK paths align with current API routes: apps/api/src/routes/auth-route.ts | pass | apps/api/src/routes/auth-route.ts contains required Phase 9 SDK docs markers. |
| Roadmap defines Slice 76 SDK docs evidence: docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md | pass | docs/superpowers/plans/2026-05-20-phase-9-ai-client-app-distribution-sdk-foundation-roadmap.md contains required Phase 9 SDK docs markers. |
| Phase tracker records Slice 76 SDK docs completion: docs/product/2026-05-05-pine-connect-phase-tracker.md | pass | docs/product/2026-05-05-pine-connect-phase-tracker.md contains required Phase 9 SDK docs markers. |
| Phase 9 SDK docs smoke report is implemented: scripts/smoke/phase-9-sdk-docs-report.mjs | pass | scripts/smoke/phase-9-sdk-docs-report.mjs contains required Phase 9 SDK docs markers. |
| Phase 9 SDK docs smoke report is implemented: scripts/smoke/phase-9-sdk-docs-report.test.mjs | pass | scripts/smoke/phase-9-sdk-docs-report.test.mjs contains required Phase 9 SDK docs markers. |
| Phase 9 SDK docs smoke report is implemented: package.json | pass | package.json contains required Phase 9 SDK docs markers. |

## SDK Documentation Checklist

| Checklist item | Status | Evidence |
| --- | --- | --- |
| installation_boundary | documented | Installation Boundary is covered by the SDK docs source contract. |
| initialization | documented | Initialization is covered by the SDK docs source contract. |
| connector_listing | documented | Connector Listing is covered by the SDK docs source contract. |
| permission_checks | documented | Permission Checks is covered by the SDK docs source contract. |
| tool_calls | documented | Tool Calls is covered by the SDK docs source contract. |
| reconnect_handling | documented | Reconnect Handling is covered by the SDK docs source contract. |
| high_risk_confirmation | documented | High Risk Confirmation is covered by the SDK docs source contract. |
| rate_limit_handling | documented | Rate Limit Handling is covered by the SDK docs source contract. |
| api_reference_handoff | documented | Api Reference Handoff is covered by the SDK docs source contract. |
| safe_evidence | documented | Safe Evidence is covered by the SDK docs source contract. |

## SDK Examples

| Example | Status | Evidence |
| --- | --- | --- |
| mock_connector_listing | source_checked | Connector listing example uses a mock fetch adapter and placeholder credentials. |
| mock_permission_check | source_checked | Permission example checks effective permissions before tool calls. |
| mock_tool_call | source_checked | Tool call example routes through MCP Nexus /mcp with mock transport. |
| mock_error_handling | source_checked | Error example covers reconnect, high-risk confirmation, and rate-limit outcomes. |

## Manual Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
| npm_package_publication | blocked | Blocked until sanitized operator-owned Phase 9 SDK evidence exists. |
| production_sdk_consumer_validation | blocked | Blocked until sanitized operator-owned Phase 9 SDK evidence exists. |

## Manual Publication Boundary

Manual npm package publication and production SDK consumer validation remain blocked until the
operator supplies sanitized pass evidence. Local source checks only prove that docs, examples, SDK
source markers, and API route markers are aligned.

## No-Secrets Boundary

Do not commit live AI-client logs, OAuth callback query details, access credential material,
provider credential material, unsanitized provider summaries, unsanitized prompt text,
unsanitized tool inputs, request bodies, response bodies, screenshots containing secrets,
database locations, Redis locations, private key material, passwords, API keys, or session
identifiers.
