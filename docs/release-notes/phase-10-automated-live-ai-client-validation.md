# Phase 10 Automated Live AI Client Validation

## Automated evidence

Phase 10 adds automated validation for the live AI-client protocol boundary:

- Validation scope contract evidence.
- OAuth protected-resource and authorization server metadata evidence.
- MCP `WWW-Authenticate` challenge evidence.
- Dynamic client registration and token endpoint safety evidence.
- Remote MCP client simulation evidence for `initialize`, `tools/list`, and one safe tool-call path.
- Release-gate evidence that rejects sensitive output.

## Hosted UI boundary

Hosted ChatGPT and Claude UI acceptance remains `hosted_ui_not_validated`. The Phase 10 release gate
does not claim public directory acceptance, hosted connector acceptance, or production rollout
validation.

## Operational note

Live target checks are optional and environment-driven. When no target is supplied, reports use
`blocked_missing_config` and remain safe for local completion.

The release gate now fails on child automated failures and reports
`local_completion_pass_with_blocked_live_targets` when live targets are intentionally unconfigured.
Dynamic client registration requires `PHASE10_ALLOW_DCR_MUTATION=true` plus a safe loopback
`PHASE10_VALIDATION_REDIRECT_URI`, and remote MCP safe tool calls require an explicit
`PHASE10_REMOTE_MCP_SAFE_TOOL_NAME`.
