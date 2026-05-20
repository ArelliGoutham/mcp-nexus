# Slice 71 Private Remote MCP Client Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [x]`) syntax for tracking.

**Goal:** Prepare MCP Nexus for private remote MCP client testing before public distribution.

**Architecture:** Slice 71 is a documentation and deterministic evidence slice. It expands the
private remote MCP client setup guide with ChatGPT, Claude Desktop/`mcp-remote`, and generic MCP
client checklists, then adds a smoke report that proves the source guidance exists while keeping
operator-owned private client evidence blocked by default. No live ChatGPT, Claude, or public
directory integration is implemented in this slice.

**Tech Stack:** Next.js/Markdoc docs, Node.js smoke scripts, package scripts, sanitized markdown
evidence, `node:test`, `pnpm --filter @pine-connect/docs check`, and
`docs/engineering/agent-development-process.md`.

---

## Process References

- Product doc:
  `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md`
- Roadmap:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
- Required process: `docs/engineering/agent-development-process.md`
- Existing private setup doc: `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`
- Existing metadata smoke pattern: `scripts/smoke/phase-8-metadata-report.mjs`

## File Ownership

- Modify: `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`
  - Add private ChatGPT connector testing, Claude Desktop/`mcp-remote` testing, generic remote MCP
    client conformance, safe evidence, and public submission boundary sections.
- Create: `scripts/smoke/phase-8-private-remote-client-report.test.mjs`
  - Red/green contract tests for guide markers, evidence groups, package script wiring, generated
    evidence, malformed evidence rejection, and no-secrets rejection.
- Create: `scripts/smoke/phase-8-private-remote-client-report.mjs`
  - Deterministic source/evidence report generator.
- Modify: `package.json`
  - Add `smoke:phase8:private-remote-client`.
- Create: `docs/templates/phase-8-private-remote-client-evidence.md`
  - Generated sanitized evidence output from the smoke script.
- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`
  - Mark Slice 71 complete after verification and record evidence.

## Evidence Identifiers

Source evidence IDs:

```js
[
  'private_chatgpt_connector_testing_guide',
  'claude_desktop_mcp_remote_testing_guide',
  'generic_remote_mcp_client_conformance_checklist',
  'safe_private_client_evidence_template',
  'private_remote_client_smoke_script',
]
```

Private remote client evidence group IDs:

```js
[
  'chatgpt_private_connector_configuration',
  'chatgpt_oauth_redirect_probe',
  'chatgpt_tools_list_probe',
  'claude_mcp_remote_configuration',
  'claude_oauth_callback_probe',
  'claude_tools_list_probe',
  'generic_client_metadata_discovery',
  'generic_client_pkce_authorization',
  'generic_client_tool_call_probe',
]
```

## Task 1: Write Red Smoke Tests

**Files:**

- Create: `scripts/smoke/phase-8-private-remote-client-report.test.mjs`

- [x] **Step 1: Add the failing contract tests**

Create `scripts/smoke/phase-8-private-remote-client-report.test.mjs` with tests that import the
missing report module and assert:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  buildPhase8PrivateRemoteClientReport,
  defaultPhase8PrivateRemoteClientGeneratedAt,
  defaultPhase8PrivateRemoteClientOutputPath,
  phase8PrivateRemoteClientEvidenceGroupIds,
  phase8PrivateRemoteClientSourceEvidenceIds,
  runPhase8PrivateRemoteClientReport,
} from './phase-8-private-remote-client-report.mjs';
```

Required tests:

- exported IDs and defaults match the arrays above.
- `package.json` exposes `smoke:phase8:private-remote-client`.
- default report has source `pass` once source files exist and private remote client evidence
  `blocked`.
- private remote evidence groups are blocked or pending by default.
- sensitive evidence is rejected, including bearer tokens, callback URLs with query strings,
  localhost URLs, raw logs, raw traces, raw metrics, raw provider payloads, raw prompts, raw tool
  arguments, OAuth client secrets, auth codes, cookies, session IDs, `traceparent`, and
  secret-looking keys.
- malformed private remote evidence JSON is rejected.
- generated evidence is written to `docs/templates/phase-8-private-remote-client-evidence.md`.

- [x] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-8-private-remote-client-report.test.mjs
```

Expected: FAIL with module-not-found or missing export because
`scripts/smoke/phase-8-private-remote-client-report.mjs` does not exist yet.

## Task 2: Expand Private Remote Client Docs

**Files:**

- Modify: `apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc`

- [x] **Step 1: Add required guide sections**

Update the existing guide so it includes these exact headings:

- `# Private remote MCP client setup`
- `## Private ChatGPT connector testing`
- `## Claude Desktop and mcp-remote testing`
- `## Generic remote MCP client conformance checklist`
- `## Safe private client evidence`
- `## Private testing versus public submission`
- `## Never share`

The ChatGPT section must cover private connector configuration, MCP resource URL, OAuth discovery,
PKCE authorization, redirect behavior, tool discovery, and the difference between private testing
and public connector listing.

The Claude section must include a local development command shape:

```bash
npx -y mcp-remote https://api.example.com/mcp --transport http-first
```

The generic conformance checklist must include protected-resource metadata, authorization-server
metadata, dynamic client registration, PKCE, scopes, `tools/list`, `tools/call`, fail-closed
challenge behavior, and tool permission filtering.

The safe evidence section must explicitly forbid tokens, cookies, auth codes, callback query
strings, client secrets, provider credentials, raw provider payloads, raw logs, raw traces, raw
metrics, prompts, tool arguments, screenshots containing secrets, database URLs, Redis URLs,
private keys, and session identifiers.

- [x] **Step 2: Run docs checks**

Run:

```bash
pnpm --filter @pine-connect/docs check
```

Expected: PASS.

## Task 3: Implement Private Remote Client Smoke Report

**Files:**

- Create: `scripts/smoke/phase-8-private-remote-client-report.mjs`
- Modify: `package.json`
- Create/update: `docs/templates/phase-8-private-remote-client-evidence.md`

- [x] **Step 1: Add package script**

Modify root `package.json` scripts:

```json
"smoke:phase8:private-remote-client": "node scripts/smoke/phase-8-private-remote-client-report.mjs"
```

- [x] **Step 2: Implement report exports**

Create `scripts/smoke/phase-8-private-remote-client-report.mjs` exporting:

```js
export const phase8PrivateRemoteClientSourceEvidenceIds = [
  'private_chatgpt_connector_testing_guide',
  'claude_desktop_mcp_remote_testing_guide',
  'generic_remote_mcp_client_conformance_checklist',
  'safe_private_client_evidence_template',
  'private_remote_client_smoke_script',
];

export const phase8PrivateRemoteClientEvidenceGroupIds = [
  'chatgpt_private_connector_configuration',
  'chatgpt_oauth_redirect_probe',
  'chatgpt_tools_list_probe',
  'claude_mcp_remote_configuration',
  'claude_oauth_callback_probe',
  'claude_tools_list_probe',
  'generic_client_metadata_discovery',
  'generic_client_pkce_authorization',
  'generic_client_tool_call_probe',
];

export const defaultPhase8PrivateRemoteClientOutputPath =
  'docs/templates/phase-8-private-remote-client-evidence.md';
export const defaultPhase8PrivateRemoteClientGeneratedAt = '2026-05-20T00:00:00.000Z';
```

Implement:

- `buildPhase8PrivateRemoteClientReport`
- `runPhase8PrivateRemoteClientReport`
- `assertNoSensitivePhase8PrivateRemoteClientEvidence`

Reuse `assertNoSensitivePhase8DeploymentEvidence` from
`scripts/smoke/phase-8-deployment-config-report.mjs`, then add private-client-specific rejection
for raw logs, raw metrics, raw traces, raw spans, raw provider payloads, raw prompts, raw tool
arguments, real-looking `traceparent` values, and sensitive evidence keys.

- [x] **Step 3: Generate evidence**

Run:

```bash
pnpm smoke:phase8:private-remote-client
```

Expected:

```text
Phase 8 private remote client source: pass
Phase 8 private remote client evidence: blocked
Wrote docs/templates/phase-8-private-remote-client-evidence.md
```

- [x] **Step 4: Run smoke tests**

Run:

```bash
node --test scripts/smoke/phase-8-private-remote-client-report.test.mjs
```

Expected: PASS.

## Task 4: Final Verification And Roadmap Update

**Files:**

- Modify:
  `docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md`

- [x] **Step 1: Mark Slice 71 complete**

Set Slice 71 status to `Complete`, check off its deliverables, and add evidence bullets for:

- Private ChatGPT connector testing guide.
- Claude Desktop / `mcp-remote` guide.
- Generic remote MCP client conformance checklist.
- Safe evidence template and smoke command.
- Docs checks and smoke test command.

- [x] **Step 2: Run final verification**

Run:

```bash
node --test scripts/smoke/phase-8-private-remote-client-report.test.mjs
pnpm smoke:phase8:private-remote-client
pnpm --filter @pine-connect/docs check
git diff --check
```

Expected: all commands PASS.

- [x] **Step 3: Compliance review**

Report in implementation notes:

```text
Spec compliance: passed
Code quality: passed
Audit eligibility: not applicable because this slice adds read-only client testing docs and evidence scripts.
Audit compliance: not applicable
Observability eligibility: applicable because this slice defines remote MCP client smoke and diagnostic evidence boundaries.
Observability compliance: passed
Security review: passed because evidence rejects secrets and docs forbid raw logs/traces/metrics/provider payloads.
```

- [x] **Step 4: Commit**

Run:

```bash
git add apps/docs/src/content/docs/auth/private-remote-mcp-client-setup.mdoc scripts/smoke/phase-8-private-remote-client-report.mjs scripts/smoke/phase-8-private-remote-client-report.test.mjs docs/templates/phase-8-private-remote-client-evidence.md docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md docs/superpowers/plans/2026-05-20-slice-71-private-remote-mcp-client-readiness.md package.json
git commit -m "docs: add private remote client readiness evidence"
```

Expected: focused Slice 71 commit.

## Self-Review

- Spec coverage: Slice 71 roadmap deliverables map to Tasks 2, 3, and 4.
- Placeholder scan: no unfilled implementation placeholders are allowed.
- Type consistency: smoke script/test export names use `Phase8PrivateRemoteClient` consistently.
- Audit/observability/security: observability is explicitly applicable; audit is not applicable
  because this slice has no runtime mutation behavior.

## Implementation Notes

- Spec compliance: passed.
- Code quality: passed.
- Audit eligibility: not applicable because this slice adds read-only client testing docs and
  evidence scripts.
- Audit compliance: not applicable.
- Observability eligibility: applicable because this slice defines remote MCP client smoke and
  diagnostic evidence boundaries.
- Observability compliance: passed.
- Security review: passed because evidence rejects secrets and docs forbid raw logs, traces,
  metrics, provider payloads, prompts, tool arguments, callback query strings, cookies, auth codes,
  and session identifiers.
- Verification:
  - `node --test scripts/smoke/phase-8-private-remote-client-report.test.mjs`
  - `pnpm smoke:phase8:private-remote-client`
  - `pnpm --filter @pine-connect/docs check`
