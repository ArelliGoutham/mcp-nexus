# pine-connect → MCP Nexus Rebranding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every occurrence of the "pine-connect" brand (all casing/format variants) with "MCP Nexus" across the entire codebase without breaking functionality.

**Architecture:** Bulk text replacement in a strict order (longest/most-specific patterns first to prevent cascading re-matches), followed by filesystem renames, a residual scan, and lock-file regeneration. The dist/ and build/ directories are skipped — they are derived artifacts. The `.docusaurus/` cache is also skipped.

**Tech Stack:** Node.js ≥22, pnpm ≥10, TypeScript, Perl (for in-place cross-platform sed), ripgrep (rg)

---

## File Map

**Modified by text-replacement (all source files, ~1018 files):**
- Every `*.ts`, `*.tsx`, `*.js`, `*.mjs`, `*.json`, `*.md`, `*.yaml`, `*.yml`, `*.sh`, `*.env*` under the repo root (excluding `node_modules/`, `.git/`, `pnpm-lock.yaml`, `**/dist/**`, `**/.docusaurus/**`, `**/build/**`, `**/*.d.ts`)

**Files/directories renamed by Task 5:**
- `infra/keycloak/pine-connect-realm.json` → `infra/keycloak/mcp-nexus-realm.json`
- `infra/keycloak/themes/pine-connect/` → `infra/keycloak/themes/mcp-nexus/`
- `apps/web/src/app/auth/pine-connect/` → `apps/web/src/app/auth/mcp-nexus/`
- `apps/docs/docs/api-reference/generated/pine-connect-api.info.mdx` → `mcp-nexus-api.info.mdx`
- `apps/docs/docs/api-reference/generated/authorize-mcp-client-access-to-pine-connect.*` → `authorize-mcp-client-access-to-mcp-nexus.*`
- `apps/docs/docs/api-reference/generated/logout-pine-connect-*.*` → `logout-mcp-nexus-*.*`
- `apps/docs/docs/api-reference/generated/read-pine-connect-*.*` → `read-mcp-nexus-*.*`
- `apps/docs/docs/api-reference/generated/start-pine-connect-*.*` → `start-mcp-nexus-*.*`
- `apps/docs/src/app/openapi/pine-connect-api.json` → `mcp-nexus-api.json`
- `apps/docs/static/openapi/pine-connect-api.json` → `mcp-nexus-api.json`
- `docs/design/pine-connect-design-system.md` → `mcp-nexus-design-system.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md` → `2026-05-05-mcp-nexus-phase-tracker.md`
- `docs/product/2026-05-05-pine-connect-product.md` → `2026-05-05-mcp-nexus-product.md`
- `docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md` → `2026-05-10-mcp-nexus-phase-2-management-dashboard.md`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md` → `2026-05-11-mcp-nexus-phase-3-production-security-compliance.md`
- `docs/product/2026-05-14-pine-connect-future-implementation-ideas.md` → `2026-05-14-mcp-nexus-future-implementation-ideas.md`
- `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md` → `2026-05-15-mcp-nexus-phase-5-marketplace-commercialization.md`
- `docs/product/2026-05-19-pine-connect-phase-8-production-deployment-public-connector-readiness.md` → `2026-05-19-mcp-nexus-phase-8-production-deployment-public-connector-readiness.md`
- `docs/product/2026-05-20-pine-connect-phase-9-ai-client-app-distribution-sdk-foundation.md` → `2026-05-20-mcp-nexus-phase-9-ai-client-app-distribution-sdk-foundation.md`
- `docs/product/2026-05-21-pine-connect-phase-10-automated-live-ai-client-validation.md` → `2026-05-21-mcp-nexus-phase-10-automated-live-ai-client-validation.md`
- `docs/product/2026-05-22-pine-connect-phase-11-sdk-package-publication-readiness.md` → `2026-05-22-mcp-nexus-phase-11-sdk-package-publication-readiness.md`
- `docs/product/2026-05-22-pine-connect-phase-12-sdk-publishing-operator-handoff.md` → `2026-05-22-mcp-nexus-phase-12-sdk-publishing-operator-handoff.md`
- `docs/product/2026-05-22-pine-connect-phase-13-playground-service.md` → `2026-05-22-mcp-nexus-phase-13-playground-service.md`
- `docs/superpowers/plans/2026-05-06-slice-3-pine-connect-auth-local-dev-auth.md` → `2026-05-06-slice-3-mcp-nexus-auth-local-dev-auth.md`
- `docs/superpowers/specs/2026-05-15-pine-connect-ui-ux-redesign-direction-design.md` → `2026-05-15-mcp-nexus-ui-ux-redesign-direction-design.md`

---

## Task 1: Baseline Verification

**Files:** None modified — read-only check.

- [ ] **Step 1: Confirm working tree is clean (or stash any unfinished work)**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git status --short
```

Expected: clean working tree (or no files that overlap with what we're about to change). If there are uncommitted edits, stash them:
```bash
git stash push -m "pre-rebranding stash"
```

- [ ] **Step 2: Count current pine-connect occurrences to establish baseline**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "pine.connect|Pine.Connect|PineConnect|pineconnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -c 2>/dev/null | awk -F: '{sum += $NF} END {print "Baseline occurrences:", sum}'
```

Expected output: ~7338 (approximately — note the exact number for reference)

- [ ] **Step 3: Verify pnpm and node are available**

```bash
node --version && pnpm --version
```

Expected: node v22.x.x, pnpm 10.x.x

---

## Task 2: Replace Display-Name Variants

Replace `Pine Connect`, `PineConnect`, and `pineconnect` (display names and PascalCase identifiers). These are done first because they are the most-specific multi-word/compound forms.

**Files:** All source files matching the exclusion list above.

- [ ] **Step 1: Replace `Pine Connect` → `MCP Nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "Pine Connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/Pine Connect/MCP Nexus/g'
```

Expected: no output (silent success). Errors would print to stderr.

- [ ] **Step 2: Verify replacement for `Pine Connect`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "Pine Connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 3: Replace `PineConnect` → `MCPNexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "PineConnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/PineConnect/MCPNexus/g'
```

- [ ] **Step 4: Verify replacement for `PineConnect`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "PineConnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 5: Replace `pineconnect` → `mcpnexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "pineconnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/pineconnect/mcpnexus/g'
```

- [ ] **Step 6: Verify `pineconnect`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "pineconnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 7: Commit display-name replacements**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add -A
git commit -m "refactor: replace Pine Connect / PineConnect / pineconnect with MCP Nexus variants

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 3: Replace Technical Identifier Variants

Replace kebab-case (`pine-connect`), snake_case (`pine_connect`), uppercase env var prefix (`PINE_CONNECT`), and standalone env var (`PINE_ENV`).

**Files:** All source files (same exclusion list).

- [ ] **Step 1: Replace `pine-connect` → `mcp-nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "pine-connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/pine-connect/mcp-nexus/g'
```

- [ ] **Step 2: Verify `pine-connect`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "pine-connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 3: Replace `pine_connect` → `mcp_nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "pine_connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/pine_connect/mcp_nexus/g'
```

- [ ] **Step 4: Verify `pine_connect`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "pine_connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 5: Replace `PINE_CONNECT` → `MCP_NEXUS`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "PINE_CONNECT" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/PINE_CONNECT/MCP_NEXUS/g'
```

- [ ] **Step 6: Verify `PINE_CONNECT`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "PINE_CONNECT" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 7: Replace `PINE_ENV` → `MCP_NEXUS_ENV`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "PINE_ENV" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/PINE_ENV/MCP_NEXUS_ENV/g'
```

- [ ] **Step 8: Verify `PINE_ENV`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "PINE_ENV" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 9: Commit technical identifier replacements**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add -A
git commit -m "refactor: replace pine-connect / pine_connect / PINE_CONNECT / PINE_ENV technical identifiers

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 4: Replace Credential and Edge-Case Variants

Replace `POSTGRES_USER: pine`, `POSTGRES_PASSWORD: pinedev`, `pg_isready -U pine`, and the single lowercase `pine connect` occurrence.

**Files:** `docker-compose.yml` primarily; residual scan across all source files.

- [ ] **Step 1: Replace `POSTGRES_USER: pine` → `POSTGRES_USER: nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
perl -pi -e 's/POSTGRES_USER: pine/POSTGRES_USER: nexus/g' docker-compose.yml
```

- [ ] **Step 2: Replace `POSTGRES_PASSWORD: pinedev` → `POSTGRES_PASSWORD: nexusdev`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
perl -pi -e 's/POSTGRES_PASSWORD: pinedev/POSTGRES_PASSWORD: nexusdev/g' docker-compose.yml
```

- [ ] **Step 3: Replace `pg_isready -U pine` → `pg_isready -U nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
perl -pi -e 's/pg_isready -U pine/pg_isready -U nexus/g' docker-compose.yml
```

Also run across any other files that might reference it:

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "pg_isready -U pine" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" \
  | xargs perl -pi -e 's/pg_isready -U pine/pg_isready -U nexus/g'
```

- [ ] **Step 4: Replace `pine connect` (lowercase) → `mcp nexus`**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -l "pine connect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/pine connect/mcp nexus/g'
```

- [ ] **Step 5: Also update the .env.example file** (DATABASE_URL user if present)

```bash
cd /Users/arelligoutham/Desktop/pine-connect
# Update any remaining standalone pine in .env.example that isn't a compound match
grep "pine" .env.example || echo "No remaining pine in .env.example"
```

If any remain, fix manually (edit .env.example with the correct replacement).

- [ ] **Step 6: Verify no more credential pine references**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "\bpine\b" docker-compose.yml .env.example 2>/dev/null
```

Expected: no output

- [ ] **Step 7: Commit credential and edge-case replacements**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add -A
git commit -m "refactor: replace pine DB credentials and edge-case pine references

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 5: Rename Files and Directories

Rename every file and directory whose name contains `pine-connect` or `pine_connect`. Text content inside those files is already updated by Tasks 2–4. This task only changes filesystem paths.

**Skip:** `apps/docs/build/`, `apps/docs/.docusaurus/` (build artifacts — will be regenerated)

- [ ] **Step 1: Rename all `pine-connect` files using git mv (dry run first)**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
# Preview what will be renamed
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*pine-connect*" -o -name "*pine_connect*" \) \
  | sort
```

Expected: list of ~30-40 files/directories (matches the File Map above)

- [ ] **Step 2: Rename files (not directories) with `pine-connect` in their name**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  -name "*pine-connect*" \
  -type f \
  | sort \
  | while read f; do
      newf=$(echo "$f" | sed 's/pine-connect/mcp-nexus/g')
      git mv "$f" "$newf"
      echo "Renamed: $f → $newf"
    done
```

- [ ] **Step 3: Rename files with `pine_connect` in their name**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  -name "*pine_connect*" \
  -type f \
  | sort \
  | while read f; do
      newf=$(echo "$f" | sed 's/pine_connect/mcp_nexus/g')
      git mv "$f" "$newf"
      echo "Renamed: $f → $newf"
    done
```

- [ ] **Step 4: Rename directories (deepest first to avoid parent-move errors)**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*pine-connect*" -o -name "*pine_connect*" \) \
  -type d \
  | sort -r \
  | while read d; do
      newd=$(echo "$d" | sed 's/pine-connect/mcp-nexus/g; s/pine_connect/mcp_nexus/g')
      git mv "$d" "$newd"
      echo "Renamed dir: $d → $newd"
    done
```

- [ ] **Step 5: Verify no more pine-connect filenames remain**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*pine-connect*" -o -name "*pine_connect*" \) \
  2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 6: Commit file renames**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add -A
git commit -m "refactor: rename all pine-connect files and directories to mcp-nexus

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 6: Residual Pine Scan

Scan for any remaining standalone or partial `pine` references that the primary passes didn't catch.

- [ ] **Step 1: Scan for remaining `pine` word in source files**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg -i "\bpine\b" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  2>/dev/null
```

Expected: zero output. If there are results, review each match.

- [ ] **Step 2: Categorize and fix any remaining matches**

For each remaining match, determine context:
- If it is a branding reference → replace with the appropriate MCP Nexus variant
- If it is an unrelated word that happens to spell "pine" (e.g. "pipeline", "pineapple") → leave it alone
- If it is a comment referencing the old name historically → replace with MCP Nexus

Example fix pattern (replace `\bpine\b` in a specific file):
```bash
perl -pi -e 's/\bpine\b/nexus/g' <file-path>
```

- [ ] **Step 3: Scan for any remaining `Pine` (title-case) references**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "\bPine\b" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  2>/dev/null
```

Expected: zero output (or unrelated words like "pipeline").

- [ ] **Step 4: Commit any residual fixes (only if Step 2 had changes)**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git diff --quiet || git add -A && git commit -m "refactor: fix residual pine references from scan

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 7: Regenerate pnpm Lock File

The package names changed (`@pine-connect/*` → `@mcp-nexus/*`). The lock file must be regenerated.

- [ ] **Step 1: Delete the stale lock file**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rm pnpm-lock.yaml
```

- [ ] **Step 2: Run pnpm install to regenerate**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm install
```

Expected: installs successfully, generates a new `pnpm-lock.yaml`. If there are resolution errors, they likely indicate a package.json `name` field wasn't updated — check the error, find the file, and fix the mismatch.

- [ ] **Step 3: Commit regenerated lock file**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add pnpm-lock.yaml
git commit -m "chore: regenerate pnpm-lock.yaml after mcp-nexus package rename

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 8: Final Verification

Confirm the build toolchain and type checker are happy with all the renamed packages and identifiers.

- [ ] **Step 1: Run typecheck**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm typecheck
```

Expected: zero errors. If there are errors, they will indicate files where a rename was missed or an import path is broken. Fix those files, then re-run.

Common error patterns and fixes:
- `Cannot find module '@pine-connect/db'` → that package's `name` in `package.json` wasn't updated — find it with `rg "@pine-connect" packages/ apps/ --include="package.json"` and fix
- `Property 'pineX' does not exist` → a TypeScript interface or type wasn't renamed — find with `rg "pineX" -g "*.ts"` and fix

- [ ] **Step 2: Run lint**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm lint
```

Expected: zero errors. If there are lint errors unrelated to the rename, note them but don't fix them (out of scope).

- [ ] **Step 3: Confirm zero pine-connect occurrences**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
rg "pine.connect|Pine.Connect|PineConnect|pineconnect" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 4: Commit any fixes from typecheck/lint**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git diff --quiet || git add -A && git commit -m "fix: address typecheck/lint issues after MCP Nexus rename

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

- [ ] **Step 5: Final summary tag**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
echo "✅ Rebranding complete — zero pine-connect references remain in source."
git log --oneline -8
```
