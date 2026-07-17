# mcp-nexus → MCP Nexus Rebranding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every occurrence of the "mcp-nexus" brand (all casing/format variants) with "MCP Nexus" across the entire codebase without breaking functionality.

**Architecture:** Bulk text replacement in a strict order (longest/most-specific patterns first to prevent cascading re-matches), followed by filesystem renames, a residual scan, and lock-file regeneration. The dist/ and build/ directories are skipped — they are derived artifacts. The `.docusaurus/` cache is also skipped.

**Tech Stack:** Node.js ≥22, pnpm ≥10, TypeScript, Perl (for in-place cross-platform sed), ripgrep (rg)

---

## File Map

**Modified by text-replacement (all source files, ~1018 files):**
- Every `*.ts`, `*.tsx`, `*.js`, `*.mjs`, `*.json`, `*.md`, `*.yaml`, `*.yml`, `*.sh`, `*.env*` under the repo root (excluding `node_modules/`, `.git/`, `pnpm-lock.yaml`, `**/dist/**`, `**/.docusaurus/**`, `**/build/**`, `**/*.d.ts`)

**Files/directories renamed by Task 5:**
- `infra/keycloak/mcp-nexus-realm.json` → `infra/keycloak/mcp-nexus-realm.json`
- `infra/keycloak/themes/mcp-nexus/` → `infra/keycloak/themes/mcp-nexus/`
- `apps/web/src/app/auth/mcp-nexus/` → `apps/web/src/app/auth/mcp-nexus/`
- `apps/docs/docs/api-reference/generated/mcp-nexus-api.info.mdx` → `mcp-nexus-api.info.mdx`
- `apps/docs/docs/api-reference/generated/authorize-mcp-client-access-to-mcp-nexus.*` → `authorize-mcp-client-access-to-mcp-nexus.*`
- `apps/docs/docs/api-reference/generated/logout-mcp-nexus-*.*` → `logout-mcp-nexus-*.*`
- `apps/docs/docs/api-reference/generated/read-mcp-nexus-*.*` → `read-mcp-nexus-*.*`
- `apps/docs/docs/api-reference/generated/start-mcp-nexus-*.*` → `start-mcp-nexus-*.*`
- `apps/docs/src/app/openapi/mcp-nexus-api.json` → `mcp-nexus-api.json`
- `apps/docs/static/openapi/mcp-nexus-api.json` → `mcp-nexus-api.json`
- `docs/design/mcp-nexus-design-system.md` → `mcp-nexus-design-system.md`
- `docs/product/2026-05-05-mcp-nexus-phase-tracker.md` → `2026-05-05-mcp-nexus-phase-tracker.md`
- `docs/product/2026-05-05-mcp-nexus-product.md` → `2026-05-05-mcp-nexus-product.md`
- `docs/product/2026-05-10-mcp-nexus-phase-2-management-dashboard.md` → `2026-05-10-mcp-nexus-phase-2-management-dashboard.md`
- `docs/product/2026-05-11-mcp-nexus-phase-3-production-security-compliance.md` → `2026-05-11-mcp-nexus-phase-3-production-security-compliance.md`
- `docs/product/2026-05-14-mcp-nexus-future-implementation-ideas.md` → `2026-05-14-mcp-nexus-future-implementation-ideas.md`
- `docs/product/2026-05-15-mcp-nexus-phase-5-marketplace-commercialization.md` → `2026-05-15-mcp-nexus-phase-5-marketplace-commercialization.md`
- `docs/product/2026-05-19-mcp-nexus-phase-8-production-deployment-public-connector-readiness.md` → `2026-05-19-mcp-nexus-phase-8-production-deployment-public-connector-readiness.md`
- `docs/product/2026-05-20-mcp-nexus-phase-9-ai-client-app-distribution-sdk-foundation.md` → `2026-05-20-mcp-nexus-phase-9-ai-client-app-distribution-sdk-foundation.md`
- `docs/product/2026-05-21-mcp-nexus-phase-10-automated-live-ai-client-validation.md` → `2026-05-21-mcp-nexus-phase-10-automated-live-ai-client-validation.md`
- `docs/product/2026-05-22-mcp-nexus-phase-11-sdk-package-publication-readiness.md` → `2026-05-22-mcp-nexus-phase-11-sdk-package-publication-readiness.md`
- `docs/product/2026-05-22-mcp-nexus-phase-12-sdk-publishing-operator-handoff.md` → `2026-05-22-mcp-nexus-phase-12-sdk-publishing-operator-handoff.md`
- `docs/product/2026-05-22-mcp-nexus-phase-13-playground-service.md` → `2026-05-22-mcp-nexus-phase-13-playground-service.md`
- `docs/superpowers/plans/2026-05-06-slice-3-mcp-nexus-auth-local-dev-auth.md` → `2026-05-06-slice-3-mcp-nexus-auth-local-dev-auth.md`
- `docs/superpowers/specs/2026-05-15-mcp-nexus-ui-ux-redesign-direction-design.md` → `2026-05-15-mcp-nexus-ui-ux-redesign-direction-design.md`

---

## Task 1: Baseline Verification

**Files:** None modified — read-only check.

- [ ] **Step 1: Confirm working tree is clean (or stash any unfinished work)**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git status --short
```

Expected: clean working tree (or no files that overlap with what we're about to change). If there are uncommitted edits, stash them:
```bash
git stash push -m "pre-rebranding stash"
```

- [ ] **Step 2: Count current mcp-nexus occurrences to establish baseline**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "nexus.connect|Pine.Connect|MCPNexus|mcpnexus" \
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

Replace `MCP Nexus`, `MCPNexus`, and `mcpnexus` (display names and PascalCase identifiers). These are done first because they are the most-specific multi-word/compound forms.

**Files:** All source files matching the exclusion list above.

- [ ] **Step 1: Replace `MCP Nexus` → `MCP Nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "MCP Nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/MCP Nexus/MCP Nexus/g'
```

Expected: no output (silent success). Errors would print to stderr.

- [ ] **Step 2: Verify replacement for `MCP Nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "MCP Nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 3: Replace `MCPNexus` → `MCPNexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "MCPNexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/MCPNexus/MCPNexus/g'
```

- [ ] **Step 4: Verify replacement for `MCPNexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "MCPNexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 5: Replace `mcpnexus` → `mcpnexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "mcpnexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/mcpnexus/mcpnexus/g'
```

- [ ] **Step 6: Verify `mcpnexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "mcpnexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 7: Commit display-name replacements**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git add -A
git commit -m "refactor: replace MCP Nexus / MCPNexus / mcpnexus with MCP Nexus variants

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 3: Replace Technical Identifier Variants

Replace kebab-case (`mcp-nexus`), snake_case (`mcp_nexus`), uppercase env var prefix (`MCP_NEXUS`), and standalone env var (`MCP_NEXUS_ENV`).

**Files:** All source files (same exclusion list).

- [ ] **Step 1: Replace `mcp-nexus` → `mcp-nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "mcp-nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/mcp-nexus/mcp-nexus/g'
```

- [ ] **Step 2: Verify `mcp-nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "mcp-nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 3: Replace `mcp_nexus` → `mcp_nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "mcp_nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/mcp_nexus/mcp_nexus/g'
```

- [ ] **Step 4: Verify `mcp_nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "mcp_nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 5: Replace `MCP_NEXUS` → `MCP_NEXUS`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "MCP_NEXUS" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/MCP_NEXUS/MCP_NEXUS/g'
```

- [ ] **Step 6: Verify `MCP_NEXUS`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "MCP_NEXUS" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 7: Replace `MCP_NEXUS_ENV` → `MCP_NEXUS_ENV`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "MCP_NEXUS_ENV" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/MCP_NEXUS_ENV/MCP_NEXUS_ENV/g'
```

- [ ] **Step 8: Verify `MCP_NEXUS_ENV`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "MCP_NEXUS_ENV" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  -l 2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 9: Commit technical identifier replacements**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git add -A
git commit -m "refactor: replace mcp-nexus / mcp_nexus / MCP_NEXUS / MCP_NEXUS_ENV technical identifiers

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 4: Replace Credential and Edge-Case Variants

Replace `POSTGRES_USER: nexus`, `POSTGRES_PASSWORD: pinedev`, `pg_isready -U nexus`, and the single lowercase `mcp nexus` occurrence.

**Files:** `docker-compose.yml` primarily; residual scan across all source files.

- [ ] **Step 1: Replace `POSTGRES_USER: nexus` → `POSTGRES_USER: nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
perl -pi -e 's/POSTGRES_USER: nexus/POSTGRES_USER: nexus/g' docker-compose.yml
```

- [ ] **Step 2: Replace `POSTGRES_PASSWORD: pinedev` → `POSTGRES_PASSWORD: nexusdev`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
perl -pi -e 's/POSTGRES_PASSWORD: pinedev/POSTGRES_PASSWORD: nexusdev/g' docker-compose.yml
```

- [ ] **Step 3: Replace `pg_isready -U nexus` → `pg_isready -U nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
perl -pi -e 's/pg_isready -U nexus/pg_isready -U nexus/g' docker-compose.yml
```

Also run across any other files that might reference it:

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "pg_isready -U nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" \
  | xargs perl -pi -e 's/pg_isready -U nexus/pg_isready -U nexus/g'
```

- [ ] **Step 4: Replace `mcp nexus` (lowercase) → `mcp nexus`**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg -l "mcp nexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  | xargs perl -pi -e 's/mcp nexus/mcp nexus/g'
```

- [ ] **Step 5: Also update the .env.example file** (DATABASE_URL user if present)

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
# Update any remaining standalone nexus in .env.example that isn't a compound match
grep "nexus" .env.example || echo "No remaining nexus in .env.example"
```

If any remain, fix manually (edit .env.example with the correct replacement).

- [ ] **Step 6: Verify no more credential nexus references**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "\bpine\b" docker-compose.yml .env.example 2>/dev/null
```

Expected: no output

- [ ] **Step 7: Commit credential and edge-case replacements**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git add -A
git commit -m "refactor: replace nexus DB credentials and edge-case nexus references

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 5: Rename Files and Directories

Rename every file and directory whose name contains `mcp-nexus` or `mcp_nexus`. Text content inside those files is already updated by Tasks 2–4. This task only changes filesystem paths.

**Skip:** `apps/docs/build/`, `apps/docs/.docusaurus/` (build artifacts — will be regenerated)

- [ ] **Step 1: Rename all `mcp-nexus` files using git mv (dry run first)**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
# Preview what will be renamed
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*mcp-nexus*" -o -name "*mcp_nexus*" \) \
  | sort
```

Expected: list of ~30-40 files/directories (matches the File Map above)

- [ ] **Step 2: Rename files (not directories) with `mcp-nexus` in their name**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  -name "*mcp-nexus*" \
  -type f \
  | sort \
  | while read f; do
      newf=$(echo "$f" | sed 's/mcp-nexus/mcp-nexus/g')
      git mv "$f" "$newf"
      echo "Renamed: $f → $newf"
    done
```

- [ ] **Step 3: Rename files with `mcp_nexus` in their name**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  -name "*mcp_nexus*" \
  -type f \
  | sort \
  | while read f; do
      newf=$(echo "$f" | sed 's/mcp_nexus/mcp_nexus/g')
      git mv "$f" "$newf"
      echo "Renamed: $f → $newf"
    done
```

- [ ] **Step 4: Rename directories (deepest first to avoid parent-move errors)**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*mcp-nexus*" -o -name "*mcp_nexus*" \) \
  -type d \
  | sort -r \
  | while read d; do
      newd=$(echo "$d" | sed 's/mcp-nexus/mcp-nexus/g; s/mcp_nexus/mcp_nexus/g')
      git mv "$d" "$newd"
      echo "Renamed dir: $d → $newd"
    done
```

- [ ] **Step 5: Verify no more mcp-nexus filenames remain**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
find . \
  -not -path '*/node_modules/*' \
  -not -path '*/.git/*' \
  -not -path '*/dist/*' \
  -not -path '*/build/*' \
  -not -path '*/.docusaurus/*' \
  \( -name "*mcp-nexus*" -o -name "*mcp_nexus*" \) \
  2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 6: Commit file renames**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git add -A
git commit -m "refactor: rename all mcp-nexus files and directories to mcp-nexus

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 6: Residual Pine Scan

Scan for any remaining standalone or partial `nexus` references that the primary passes didn't catch.

- [ ] **Step 1: Scan for remaining `nexus` word in source files**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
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
- If it is an unrelated word that happens to spell "nexus" (e.g. "pipeline", "pineapple") → leave it alone
- If it is a comment referencing the old name historically → replace with MCP Nexus

Example fix pattern (replace `\bpine\b` in a specific file):
```bash
perl -pi -e 's/\bpine\b/nexus/g' <file-path>
```

- [ ] **Step 3: Scan for any remaining `Pine` (title-case) references**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "\bPine\b" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  2>/dev/null
```

Expected: zero output (or unrelated words like "pipeline").

- [ ] **Step 4: Commit any residual fixes (only if Step 2 had changes)**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git diff --quiet || git add -A && git commit -m "refactor: fix residual nexus references from scan

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 7: Regenerate pnpm Lock File

The package names changed (`@mcp-nexus/*` → `@mcp-nexus/*`). The lock file must be regenerated.

- [ ] **Step 1: Delete the stale lock file**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rm pnpm-lock.yaml
```

- [ ] **Step 2: Run pnpm install to regenerate**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
pnpm install
```

Expected: installs successfully, generates a new `pnpm-lock.yaml`. If there are resolution errors, they likely indicate a package.json `name` field wasn't updated — check the error, find the file, and fix the mismatch.

- [ ] **Step 3: Commit regenerated lock file**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git add pnpm-lock.yaml
git commit -m "chore: regenerate pnpm-lock.yaml after mcp-nexus package rename

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Task 8: Final Verification

Confirm the build toolchain and type checker are happy with all the renamed packages and identifiers.

- [ ] **Step 1: Run typecheck**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
pnpm typecheck
```

Expected: zero errors. If there are errors, they will indicate files where a rename was missed or an import path is broken. Fix those files, then re-run.

Common error patterns and fixes:
- `Cannot find module '@mcp-nexus/db'` → that package's `name` in `package.json` wasn't updated — find it with `rg "@mcp-nexus" packages/ apps/ --include="package.json"` and fix
- `Property 'pineX' does not exist` → a TypeScript interface or type wasn't renamed — find with `rg "pineX" -g "*.ts"` and fix

- [ ] **Step 2: Run lint**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
pnpm lint
```

Expected: zero errors. If there are lint errors unrelated to the rename, note them but don't fix them (out of scope).

- [ ] **Step 3: Confirm zero mcp-nexus occurrences**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
rg "nexus.connect|Pine.Connect|MCPNexus|mcpnexus" \
  --no-ignore-vcs \
  -g "!node_modules" -g "!.git" -g "!pnpm-lock.yaml" \
  -g "!**/dist/**" -g "!**/.docusaurus/**" -g "!**/build/**" -g "!**/*.d.ts" \
  2>/dev/null | wc -l
```

Expected: `0`

- [ ] **Step 4: Commit any fixes from typecheck/lint**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
git diff --quiet || git add -A && git commit -m "fix: address typecheck/lint issues after MCP Nexus rename

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

- [ ] **Step 5: Final summary tag**

```bash
cd /Users/arelligoutham/Desktop/mcp-nexus
echo "✅ Rebranding complete — zero mcp-nexus references remain in source."
git log --oneline -8
```
