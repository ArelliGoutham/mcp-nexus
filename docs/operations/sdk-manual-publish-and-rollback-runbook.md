# SDK Manual Publish And Rollback Runbook

**Status:** Ready for operator review
**Phase:** Phase 12 - SDK Publishing Operator Handoff
**Scope:** Human-operated first publication and bad-release response for Pine Connect SDK packages

## Purpose

This runbook defines the manual first-publication procedure, post-publication verification, sanitized
operator evidence, and rollback choices for:

- `@pine-connect/client`
- `@pine-connect/provider`
- `@pine-connect/sdk-safety`

Actual npm publication remains operator-owned. Codex, local smoke scripts, CI readiness checks, and
repository automation must not run publish, login, token, deprecate, unpublish, public-registry view,
or public-registry install commands. The commands in this runbook are human/operator-owned examples
only.

## Preconditions

Before a human operator publishes any package, the release owner and security reviewer must confirm:

- Slice 90 npm organization access requirements are approved.
- Slice 91 trusted publishing/provenance readiness is approved, or an approved token fallback is
  recorded without the token value.
- Slice 92 release-candidate evidence reports `release_candidate_ready`.
- SDK package versions match the approved release candidate.
- No SDK tarball or publication evidence contains credentials, session material, raw provider
  payloads, raw prompts, or raw MCP tool arguments.
- A rollback owner is assigned and available.

## Pre-Publish Checks

Run these local readiness commands before manual publication. These commands do not publish packages
or mutate registry state.

```bash
pnpm smoke:phase11:sdk-publication-release-gate
pnpm smoke:phase12:sdk-release-candidate
pnpm --filter @pine-connect/client typecheck
pnpm --filter @pine-connect/provider typecheck
pnpm --filter @pine-connect/sdk-safety typecheck
```

The operator must stop before publication if any command fails, if package versions differ from the
approved release candidate, or if the no-secrets review is blocked.

## Manual Publish Commands

The following commands are operator-only examples. They must be run only by the approved human
operator from the listed package directory after the release owner and security reviewer approve the
release. Codex, local smoke scripts, CI readiness checks, and repository automation must not run
these commands.

From `packages/sdk-client/`:

```bash
npm publish --access public --provenance
```

From `packages/sdk-provider/`:

```bash
npm publish --access public --provenance
```

From `packages/sdk-safety/`:

```bash
npm publish --access public --provenance
```

Publish one package at a time. After each package, record sanitized evidence before continuing to the
next package. Do not paste npm token values, one-time passwords, cookies, session output, shell
history, npm auth configuration, or private registry configuration into evidence.

## Post-Publish Verification

The approved human operator must verify public registry visibility for each package:

```bash
npm view @pine-connect/client version
npm view @pine-connect/provider version
npm view @pine-connect/sdk-safety version
```

Then verify public installation in a clean temporary consumer project. Run from a temporary directory
outside the repository:

```bash
mkdir pine-connect-sdk-public-install-check
cd pine-connect-sdk-public-install-check
npm init -y
npm install @pine-connect/client @pine-connect/provider @pine-connect/sdk-safety
```

Add a minimal import/typecheck smoke in the temporary consumer project:

```bash
npm install --save-dev typescript
cat > index.ts <<'TYPESCRIPT'
import { PineConnectClient } from '@pine-connect/client';
import { defineProviderConnector } from '@pine-connect/provider';
import { redactDiagnosticValue } from '@pine-connect/sdk-safety';

void PineConnectClient;
void defineProviderConnector;
void redactDiagnosticValue;
TYPESCRIPT
npx tsc --noEmit --moduleResolution node --module commonjs --target es2022 index.ts
```

Record only sanitized results: package name, version, source commit, publish operator role, publish
timestamp, provenance status, npm view status, public install status, import/typecheck status, and
rollback decision. Do not commit temporary consumer projects, npm caches, lockfiles from the
temporary check, registry session output, or full terminal transcripts.

## Rollback Decision Tree

For normal defects, prefer a forward patch release:

- Fix the defect in the repository.
- Run the full SDK release-candidate and package typecheck gates again.
- Publish a new patch version through the same operator-owned procedure.
- Record sanitized evidence for the replacement version and the rollback decision.

For harmful versions that should not be installed, use npm deprecation with a safe message:

```bash
npm deprecate @pine-connect/client@<bad-version> "Do not use this version. Upgrade to <fixed-version>."
npm deprecate @pine-connect/provider@<bad-version> "Do not use this version. Upgrade to <fixed-version>."
npm deprecate @pine-connect/sdk-safety@<bad-version> "Do not use this version. Upgrade to <fixed-version>."
```

Deprecation messages must not include vulnerability details, secrets, customer data, provider
payloads, raw prompts, raw MCP tool arguments, incident ticket contents, or internal investigation
notes.

Unpublish is a last resort. Use it only when npm policy allows it, the release owner approves it,
and the security reviewer confirms that the risk of leaving the version available is greater than
the ecosystem disruption caused by removal. Record the policy basis and approval as sanitized
evidence. Do not include unpublish command output in committed artifacts.

If a token was involved in publication or rollback, revoke the leaked or used token immediately,
rotate any dependent credentials, and record only sanitized revocation status. Never record the token
value, token prefix, npm auth config, OTP, recovery code, cookie, session output, authorization
header, private key, password, database URL, Redis URL, or shell history.

## Sanitized Evidence

Use `docs/templates/phase-12-sdk-operator-publication-evidence.md` for operator publication
evidence. Store completed evidence only in the approved release evidence location for the release;
do not paste secrets or full terminal transcripts into committed docs.

Evidence must include:

- package name;
- version;
- source commit;
- publish operator role;
- publish timestamp;
- provenance status;
- npm view status;
- public install status;
- import/typecheck status;
- rollback decision;
- no-secrets review result.

Evidence must not include npm tokens, OTPs, cookies, session output, npm auth config, recovery
codes, auth headers, private keys, passwords, database URLs, Redis URLs, raw prompts, tool args,
provider payloads, customer data, or private registry configuration.

## Security, SDK, Audit, And Observability Review

Security impact is applicable because this runbook defines npm publication, rollback, token fallback,
and evidence-handling boundaries. Compliance depends on keeping all registry mutation commands
human/operator-owned and excluding secrets from evidence.

SDK impact is applicable because this runbook governs the first public release procedure for
`@pine-connect/client`, `@pine-connect/provider`, and `@pine-connect/sdk-safety`. It changes release
documentation only and does not change SDK runtime APIs, package contents, or generated API docs.

Audit eligibility is not applicable to runtime product audit events because this runbook does not
change application authentication, authorization, admin mutations, provider token lifecycle, or
runtime tool-call decisions.

Observability eligibility is applicable as release-operational evidence. The runbook requires
deterministic publish, npm view, public install, rollback, and no-secrets statuses so operators can
debug release incidents without exposing secrets.
