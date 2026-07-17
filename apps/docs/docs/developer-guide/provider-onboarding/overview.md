---
id: overview
title: Provider onboarding
sidebar_label: Overview
---

# Provider onboarding

MCP Nexus Phase 4 is controlled provider onboarding, not a public
marketplace. External provider teams can prepare integration metadata and run
lower-environment checks, but MCP Nexus keeps production registry changes,
production endpoint approval, and final tool decisions under MCP Nexus admin and
security admin control.

## Access boundary

A provider developer must have the `provider_developer` role plus an active
membership for the provider they are working on. The role alone is not enough:
MCP Nexus checks active provider membership before showing provider-owned
submissions, validation history, tool previews, or review feedback.

Provider developers can:

- submit provider and MCP server metadata for owned providers.
- run validation against submitted lower-environment endpoints.
- preview discovered tools for review and advisory metadata.
- read safe MCP Nexus review feedback returned to the developer workflow.

Provider developers cannot self-approve, enable production endpoints, enable
tools for customers, mutate registry records directly, view internal reviewer
notes, or access MCP Nexus admin dashboards. MCP Nexus admins and security admins retain
production approval, security-sensitive overrides, final tool classification,
and default permission decisions.

## Secret handling

Do not submit secrets in text fields, screenshots, docs, tickets, or review
comments. This includes provider tokens, refresh tokens, authorization codes,
API keys, passwords, cookies, OAuth client secrets, callback state, session
identifiers, raw auth metadata, endpoint credentials, and raw provider response
bodies.

Use safe provider names, environment names, submission IDs, validation run IDs,
and sanitized failure codes when discussing an integration with MCP Nexus.

## Next pages

- [Provider developer identity](/developer-guide/provider-developer-membership)
  explains the role and active-membership requirement.
- [Submission lifecycle](/developer-guide/provider-onboarding/submission-lifecycle)
  explains draft, review, approval, and change-request boundaries.
- [Sandbox validation](/developer-guide/provider-onboarding/sandbox-validation)
  explains safe local and lower-environment validation evidence.
- [Provider analytics](/developer-guide/provider-onboarding/provider-analytics)
  explains provider-owned aggregate usage, denial, latency, and validation
  health reporting.
- [Verification badges](/developer-guide/provider-onboarding/verification-badges)
  explains MCP Nexus-reviewed marketplace trust signals, safe evidence summaries,
  role requirements, and lower-environment scope.
- [API reference](/api-reference/overview) links to generated developer,
  validation, and review route documentation.
