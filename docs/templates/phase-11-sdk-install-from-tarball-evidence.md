# Phase 11 SDK Install-From-Tarball Evidence

This committed file is a stable evidence template and baseline for Slice 87 SDK
install-from-tarball conformance. Runtime evidence is generated into ignored
`.tmp/phase-11-sdk-install-from-tarball-evidence.md` by default so the report can record the current
source commit, local tarball paths, temp consumer checks, and runtime import checks without
committing generated artifacts.

## Placeholders

- Generated: `<generated_at>`
- Status: `<status>`
- Generated-local source commit: `<source_commit>`
- Tarball output directory: `<ignored_outputs_tarball_directory>`
- Consumer directory: `<sanitized_temp_consumer_directory>`
- Package tarballs: `<package_tarball_summaries>`
- Consumer install command: `<npm_install_ignore_scripts_no_audit_package_lock_false>`
- Typecheck command: `<consumer_typecheck_command>`
- Runtime command: `<consumer_runtime_import_check_command>`
- Workspace symlink check: `<workspace_symlink_check_result>`
- Dependency boundary check: `<dependency_boundary_check_result>`
- Actual npm publication: `not performed`
- npm token handling: `not used`
- Tarball commit policy: `no generated tarballs are committed`
