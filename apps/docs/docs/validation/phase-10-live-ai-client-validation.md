---
title: Phase 10 Live AI Client Validation
hide_title: true
---

<section className="pc-doc-hero">
  <p className="pc-eyebrow">Validation runbook</p>
  <h1>Phase 10 live AI client validation</h1>
  <p>Validate MCP Nexus at the OAuth and remote MCP protocol boundary without claiming hosted AI-client UI acceptance.</p>
</section>

## Scope

Phase 10 validates the parts MCP Nexus can automate:

- OAuth protected-resource metadata.
- Authorization server metadata.
- Bearer challenge behavior for unauthenticated MCP requests.
- Dynamic client registration, guarded so validation cannot mutate a live authorization server by accident.
- Token endpoint safety for malformed requests.
- Remote MCP `initialize`, `tools/list`, and one explicitly named safe `tools/call`.
- Missing credential and missing scope behavior.
- Sanitized evidence output.

Hosted ChatGPT and Claude UI acceptance is recorded as `hosted_ui_not_validated`.

## Commands

```bash
pnpm smoke:phase10:validation-contract
pnpm smoke:phase10:oauth-protocol
pnpm smoke:phase10:remote-mcp-client
pnpm smoke:phase10:release-gate
```

## Optional live target configuration

The protocol checks are blocked by default until a target is supplied:

```bash
PHASE10_VALIDATION_BASE_URL=https://api.example.com pnpm smoke:phase10:oauth-protocol
PHASE10_REMOTE_MCP_URL=https://api.example.com/mcp PHASE10_REMOTE_MCP_BEARER_TOKEN=<redacted> pnpm smoke:phase10:remote-mcp-client
```

When a target is not configured, the status is `blocked_missing_config`. That is acceptable for
local completion because this phase is designed to avoid manual hosted UI validation.

Dynamic client registration is mutation-capable. Run it only against a dedicated validation target:

```bash
PHASE10_VALIDATION_BASE_URL=https://api.example.com \
PHASE10_ALLOW_DCR_MUTATION=true \
PHASE10_VALIDATION_REDIRECT_URI=http://127.0.0.1:11206/oauth/callback \
pnpm smoke:phase10:oauth-protocol
```

Remote MCP tool-call probing is blocked unless `PHASE10_REMOTE_MCP_SAFE_TOOL_NAME` names the safe
tool to call. The harness never defaults to the first advertised tool.

The aggregate release gate may report `local_completion_pass_with_blocked_live_targets`. That means
local deterministic evidence passed and live targets were not configured; it is not a hosted
ChatGPT or Claude validation pass.

## Evidence rules

Never paste credentials, callback query strings, cookies, provider payloads, prompt contents,
tool-call inputs, database URLs, Redis URLs, or private keys into evidence. Reports reject
sensitive-looking output before writing release artifacts.
