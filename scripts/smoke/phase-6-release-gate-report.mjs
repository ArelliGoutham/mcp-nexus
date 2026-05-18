import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const requiredPhase6ReleaseEvidenceIds = [
  'phase6_design_system_contract',
  'product_shell_auth_profile_contract',
  'customer_surface_route_rendering',
  'admin_surface_route_rendering',
  'docs_markdoc_build',
  'scalar_openapi_reference_render',
  'docs_redirects_and_links',
  'visual_checklist_artifact',
  'accessibility_evidence',
  'dark_mobile_visual_qa',
  'no_secret_scan',
  'release_notes',
  'command_evidence',
];

export const defaultPhase6ReleaseOutputPath = 'docs/templates/phase-6-release-gate-evidence.md';
export const defaultPhase6ReleaseGeneratedAt = '2026-05-18T00:00:00.000Z';
export const safePhase6ReleaseErrorMessage =
  'Phase 6 release gate validation failed. Check sanitized release evidence.';

export const defaultPhase6CommandChecks = [
  commandCheck(
    'phase6_release_gate_tests',
    'node --test scripts/smoke/phase-6-release-gate-report.test.mjs',
  ),
  commandCheck('phase6_release_gate', 'pnpm smoke:phase6:release-gate'),
  commandCheck('phase6_design_system', 'pnpm smoke:phase6:design-system'),
  commandCheck('phase6_shell_auth_theme', 'pnpm smoke:phase6:shell-auth-theme'),
  commandCheck('build_docs', 'pnpm build:docs'),
  commandCheck('docs_openapi', 'pnpm docs:openapi'),
  commandCheck('pnpm_lint', 'pnpm lint'),
  commandCheck('pnpm_typecheck', 'pnpm typecheck'),
  commandCheck('pnpm_test', 'pnpm test'),
  commandCheck('git_diff_check', 'git diff --check'),
];

export const defaultPhase6SourceManifest = [
  {
    id: 'phase6_design_system_contract',
    label: 'Phase 6 design system contract',
    paths: [
      'scripts/smoke/phase-6-design-system-contract.test.mjs',
      'docs/design/mcp-nexus-interface-design-system.md',
      'apps/web/src/styles/mcp-nexus-tokens.css',
      'apps/web/src/styles/mcp-nexus-primitives.css',
    ],
    markers: ['MCP Nexus', 'tokens', 'primitives'],
  },
  {
    id: 'product_shell_auth_profile_contract',
    label: 'Product shell, auth, profile, and Keycloak handoff contract',
    paths: [
      'scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs',
      'docs/superpowers/plans/2026-05-17-slice-54-product-shell-profile-auth-theme.md',
      'apps/web/src/components/account-view.tsx',
      'apps/web/src/app/auth/pine-connect/page.tsx',
      'infra/keycloak/themes/pine-connect/login/theme.properties',
    ],
    markers: ['profile', 'account', 'Keycloak'],
  },
  {
    id: 'customer_surface_route_rendering',
    label: 'Customer surface route rendering',
    paths: [
      'apps/web/src/app/connectors/page.tsx',
      'apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/page.tsx',
      'apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/connect/page.tsx',
      'apps/web/src/app/connectors/[providerSlug]/[mcpServerSlug]/permissions/page.tsx',
      'apps/web/src/components/connected-connectors-view.tsx',
    ],
    markers: ['/connectors', 'permissions', 'connected'],
  },
  {
    id: 'admin_surface_route_rendering',
    label: 'Admin surface route rendering',
    paths: [
      'apps/web/src/app/admin/providers/page.tsx',
      'apps/web/src/app/admin/audit/page.tsx',
      'apps/web/src/app/admin/operations/page.tsx',
      'apps/web/src/app/admin/security/page.tsx',
      'apps/web/src/components/admin/admin-registry-overview.tsx',
      'docs/superpowers/plans/2026-05-18-slice-56-admin-ui-redesign.md',
    ],
    markers: ['admin', 'audit', 'operations'],
  },
  {
    id: 'docs_markdoc_build',
    label: 'Markdoc docs build',
    paths: [
      'apps/docs/next.config.mjs',
      'apps/docs/src/app/page.tsx',
      'apps/docs/src/content/docs/index.mdoc',
      'apps/docs/src/components/markdoc-renderer.tsx',
      'apps/docs/package.json',
    ],
    markers: ['withMarkdoc', '@markdoc/next.js', 'build'],
  },
  {
    id: 'scalar_openapi_reference_render',
    label: 'Scalar OpenAPI reference render',
    paths: [
      'apps/docs/static/openapi/pine-connect-api.json',
      'apps/docs/src/app/api-reference/page.tsx',
      'apps/docs/src/components/api-reference/scalar-api-reference.tsx',
      'apps/docs/src/lib/api-reference/scalar-config.ts',
    ],
    markers: ['Scalar', 'openapi', 'tryIt'],
  },
	  {
	    id: 'docs_redirects_and_links',
	    label: 'Docs redirects and link checks',
    paths: [
      'apps/docs/next.config.mjs',
      'apps/docs/src/lib/docs-routes.json',
      'apps/docs/src/content/docs/index.mdoc',
      'apps/docs/src/components/docs-shell.tsx',
      'apps/docs/package.json',
      'apps/docs/scripts/check-docs-routes.mjs',
      'apps/docs/scripts/check-docs-links.mjs',
    ],
	    markers: [
	      'redirects',
	      '/docs',
	      '/api-reference',
	      'check:routes',
	      'check:links',
	    ],
	    pathMarkers: {
	      'apps/docs/scripts/check-docs-routes.mjs': ['Missing redirect'],
	      'apps/docs/scripts/check-docs-links.mjs': ['missing internal page'],
	    },
	  },
  {
    id: 'release_notes',
    label: 'Phase 6 UI and docs modernization release notes',
    paths: ['docs/release-notes/phase-6-ui-docs-modernization.md'],
    markers: ['Markdoc-authored docs replace Docusaurus', 'Scalar-backed API reference'],
  },
];

const evidenceStatuses = new Set(['pass', 'blocked', 'unsafe', 'pending']);
const releaseStatuses = new Set(['pass', 'blocked', 'unsafe']);
const manualEvidenceEnvNames = [
  'PHASE6_RELEASE_GATE_MANUAL_EVIDENCE_JSON',
  'PHASE6_RELEASE_GATE_ROUTE_EVIDENCE_JSON',
  'PHASE6_RELEASE_GATE_ACCESSIBILITY_EVIDENCE_JSON',
  'PHASE6_RELEASE_GATE_VISUAL_EVIDENCE_JSON',
];
const strictGeneratedEvidenceGroupIds = new Set(['visual_checklist_artifact', 'release_notes']);
const sourceRequiredEvidenceGroupIds = new Set([
	  ...defaultPhase6SourceManifest.map((entry) => entry.id),
	  'no_secret_scan',
]);
const protectedGeneratedEvidenceGroupIds = new Set([
  ...sourceRequiredEvidenceGroupIds,
  ...strictGeneratedEvidenceGroupIds,
]);
const requiredManualEvidenceChecks = new Map([
  [
    'accessibility_evidence',
    [
      ['accessibility_keyboard_navigation', 'Keyboard navigation'],
      ['accessibility_visible_focus', 'Visible focus'],
      ['accessibility_accessible_names', 'Accessible names'],
      ['accessibility_contrast', 'Contrast'],
      ['accessibility_touch_targets', 'Touch targets'],
      ['accessibility_mobile_disclosure', 'Mobile disclosure behavior'],
    ],
  ],
  [
    'dark_mobile_visual_qa',
    [
      ['visual_dark_rows', 'Dark rows'],
      ['visual_icon_alignment', 'Icon alignment'],
      ['visual_chips_and_code_panels', 'Chips and code panels'],
      ['visual_drawers', 'Drawers'],
      ['visual_no_horizontal_scroll', 'No horizontal scroll'],
      ['visual_mobile_authorization_actions', 'Mobile authorization actions'],
      ['visual_docs_api_usability', 'Docs and API usability'],
    ],
  ],
]);
const sensitiveKeyPattern =
  /^(?:token|access[-_]?token|refresh[-_]?token|provider[-_]?token|auth[-_]?code|authorization[-_]?code|callback[-_]?state|authorization[-_]?header|cookie|session|password|api[-_]?key|client[-_]?secret|private[-_]?key|credential[-_]?reference|credential[-_]?ref|endpoint[-_]?auth[-_]?reference|endpoint[-_]?auth[-_]?ref|endpoint[-_]?url|database[-_]?url|redis[-_]?url|provider[-_]?payload|provider[-_]?response[-_]?body|raw[-_]?prompt|raw[-_]?tool(?:[-_]?call)?[-_]?arguments?|user[-_]?id|customer[-_]?id|tenant[-_]?id|account[-_]?id|organization[-_]?id|payment[-_]?credential|card[-_]?number)$/iu;
const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|basic\s+[A-Za-z0-9+/=]+|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|(?:client_secret|refresh_token|access_token|provider_token|api_key|password|session|state|code)\s*[:=]|authorization:\s*(?:bearer|basic)|provider payload\s*[:=]|provider response body\s*[:=]|raw prompt\s*[:=]|raw tool(?:-call)? arguments?\s*[:=]|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|-----BEGIN (?:RSA |EC |OPENSSH |)?PRIVATE KEY-----|(?:\d[ -]?){13,19})/iu;
const sensitiveFileValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]{20,}|basic\s+[A-Za-z0-9+/=]{16,}|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|(?:client_secret|refresh_token|access_token|provider_token|api_key|password|session)\s*=\s*["']?[^\s"']{8,}|(?:^|[\s,{])(?:state|code)\s*[:=]\s*["']?(?=[A-Za-z0-9._~+/=-]{12,})(?=[A-Za-z0-9._~+/=-]*[\d._~+/=-])[A-Za-z0-9._~+/=-]+|authorization:\s*(?:bearer|basic)|provider payload\s*[:=]|provider response body\s*[:=]|raw prompt\s*[:=]|raw tool(?:-call)? arguments?\s*[:=]|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|-----BEGIN (?:RSA |EC |OPENSSH |)?PRIVATE KEY-----|(?:\d[ -]?){13,19})/iu;
const sensitiveStructuredAssignmentPattern =
  /["']?(?:client[-_]?secret|clientSecret|refresh[-_]?token|refreshToken|access[-_]?token|accessToken|provider[-_]?token|providerToken|api[-_]?key|apiKey|password|session|auth[-_]?code|authCode|authorization[-_]?code|authorizationCode|callback[-_]?state|callbackState)["']?\s*[:=]\s*(?:"[^"\r\n]{8,}"|'[^'\r\n]{8,}'|[A-Za-z0-9._~+/=-]{8,})/iu;

/**
 * Builds a deterministic, sanitized Phase 6 release-gate report.
 */
export function buildPhase6ReleaseGateReport({
  now = () => new Date(),
  evidenceGroups,
  commandChecks = defaultPhase6CommandChecks,
} = {}) {
  const evidenceGroupsWithCommandStatus = normalizeEvidenceGroups(evidenceGroups ?? [], {
    groupType: 'Phase 6 release evidence group',
    allowed: evidenceStatuses,
  });
  const normalizedCommandChecks = ensureRequiredCommandChecks(
    normalizeChecks(commandChecks ?? [], {
      checkType: 'Phase 6 command check',
      allowed: evidenceStatuses,
    }),
  );
  const commandStatus = resolveCheckStatus(normalizedCommandChecks);
  const normalizedEvidenceGroups = evidenceGroupsWithCommandStatus.map((group) =>
    group.id === 'command_evidence'
      ? {
          ...group,
          status: commandStatus,
          evidence:
            normalizedCommandChecks.length === 0
              ? 'No command evidence was supplied.'
              : group.evidence,
          checks: normalizedCommandChecks,
        }
      : group,
  );
  const requiredSet = new Set(requiredPhase6ReleaseEvidenceIds);
  const groupIds = new Set(normalizedEvidenceGroups.map((group) => group.id));
  const missingRequiredEvidenceGroups = requiredPhase6ReleaseEvidenceIds.filter(
    (id) => !groupIds.has(id),
  );
  const unexpectedEvidenceGroups = normalizedEvidenceGroups
    .map((group) => group.id)
    .filter((id) => !requiredSet.has(id));

  assertNoSensitivePhase6ReleaseEvidence({
    evidenceGroups: normalizedEvidenceGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredEvidenceGroups,
    unexpectedEvidenceGroups,
  });

  const generatedAt = now().toISOString();
  const groupStatus = resolveGroupStatus({
    evidenceGroups: normalizedEvidenceGroups,
    missingRequiredGroups: missingRequiredEvidenceGroups,
    unexpectedGroups: unexpectedEvidenceGroups,
  });
  const phase6ReleaseStatus =
    groupStatus === 'unsafe' || commandStatus === 'unsafe'
      ? 'unsafe'
      : groupStatus === 'pass' && commandStatus === 'pass'
        ? 'pass'
        : 'blocked';
  const evidenceGroupsById = Object.fromEntries(
    normalizedEvidenceGroups.map((group) => [group.id, group]),
  );
  const markdown = renderMarkdown({
    generatedAt,
    phase6ReleaseStatus,
    commandStatus,
    evidenceGroups: normalizedEvidenceGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredEvidenceGroups,
    unexpectedEvidenceGroups,
  });
  const report = {
    generatedAt,
    phase6ReleaseStatus,
    commandStatus,
    evidenceGroups: normalizedEvidenceGroups,
    evidenceGroupsById,
    commandChecks: normalizedCommandChecks,
    missingRequiredEvidenceGroups,
    unexpectedEvidenceGroups,
    markdown,
  };

  assertNoSensitivePhase6ReleaseEvidence(report);
  return report;
}

/**
 * Throws when Phase 6 release evidence contains sensitive-looking material.
 */
export function assertNoSensitivePhase6ReleaseEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;
    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current) || sensitiveStructuredAssignmentPattern.test(current)) {
        throw new Error(safePhase6ReleaseErrorMessage);
      }
      return;
    }
    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') throw new Error(safePhase6ReleaseErrorMessage);
    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (sensitiveKeyPattern.test(key)) {
        throw new Error(safePhase6ReleaseErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function assertNoSensitivePhase6FileContent(value) {
  if (typeof value !== 'string') throw new Error(safePhase6ReleaseErrorMessage);
  if (sensitiveFileValuePattern.test(value) || sensitiveStructuredAssignmentPattern.test(value)) {
    throw new Error(safePhase6ReleaseErrorMessage);
  }
}

/**
 * Formats CLI errors without echoing unsafe operator evidence.
 */
export function formatSafePhase6ReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (
    sensitiveValuePattern.test(message) ||
    sensitiveStructuredAssignmentPattern.test(message) ||
    sensitiveKeyPattern.test(message)
  ) {
    return safePhase6ReleaseErrorMessage;
  }
  return message;
}

/**
 * Runs the Phase 6 release-gate report and writes sanitized Markdown.
 */
export async function runPhase6ReleaseGateReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase6ReleaseOutputPath,
  commandChecks,
  sourceManifest = defaultPhase6SourceManifest,
  manualEvidenceJson = process.env.PHASE6_RELEASE_GATE_MANUAL_EVIDENCE_JSON,
  routeEvidenceJson = process.env.PHASE6_RELEASE_GATE_ROUTE_EVIDENCE_JSON,
  accessibilityEvidenceJson = process.env.PHASE6_RELEASE_GATE_ACCESSIBILITY_EVIDENCE_JSON,
  visualEvidenceJson = process.env.PHASE6_RELEASE_GATE_VISUAL_EVIDENCE_JSON,
  now = () =>
    new Date(process.env.PHASE6_RELEASE_GATE_GENERATED_AT ?? defaultPhase6ReleaseGeneratedAt),
} = {}) {
  const packageScripts = await readPackageScripts({ fileSystem, sourceRoot });
  const sourceGroups = (
    await buildEvidenceGroupsFromSourceManifest({
      fileSystem,
      sourceRoot,
      sourceManifest,
      packageScripts,
    })
  ).filter((group) => !strictGeneratedEvidenceGroupIds.has(group.id));
  const checklistGroup = await buildChecklistEvidenceGroup({ fileSystem, sourceRoot });
  const releaseNotesGroup = await buildReleaseNotesEvidenceGroup({ fileSystem, sourceRoot });
  const noSecretGroup = await buildNoSecretScanEvidenceGroup({ fileSystem, sourceRoot });
  const defaultAccessibilityGroup = buildManualEvidenceRequiredGroup(
    'accessibility_evidence',
    'Accessibility evidence',
    'Accessibility evidence requires sanitized manual or automated evidence for keyboard navigation, focus, names, contrast, touch targets, and mobile disclosure.',
  );
  const defaultDarkMobileGroup = buildManualEvidenceRequiredGroup(
    'dark_mobile_visual_qa',
    'Dark and mobile visual QA',
    'Dark and mobile visual QA requires sanitized manual or automated evidence for dark rows, icon alignment, code panels, drawers, and horizontal scroll.',
  );
  const defaultCommandEvidenceGroup = buildCommandEvidenceGroup(
    commandChecks ?? buildDefaultCommandChecks(packageScripts),
  );
	  const optionalGroups = completeManualEvidenceRequirements([
	    ...parseEvidenceJsonArray(manualEvidenceJson, manualEvidenceEnvNames[0]),
	    ...parseEvidenceJsonArray(routeEvidenceJson, manualEvidenceEnvNames[1]),
	    ...parseEvidenceJsonArray(accessibilityEvidenceJson, manualEvidenceEnvNames[2]),
	    ...parseEvidenceJsonArray(visualEvidenceJson, manualEvidenceEnvNames[3]),
	  ]);
  const evidenceGroups = mergeEvidenceGroups([
    ...sourceGroups,
    checklistGroup,
    releaseNotesGroup,
    noSecretGroup,
    defaultAccessibilityGroup,
    defaultDarkMobileGroup,
    defaultCommandEvidenceGroup,
    ...optionalGroups,
  ]);
  const mergedCommandEvidenceGroup = evidenceGroups.find(
    (group) => group.id === 'command_evidence',
  );
  const effectiveCommandChecks =
    commandChecks ?? mergedCommandEvidenceGroup?.checks ?? defaultCommandEvidenceGroup.checks;
  const report = buildPhase6ReleaseGateReport({
    now,
    evidenceGroups,
    commandChecks: effectiveCommandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 6 release gate evidence written to ${outputPath}`);
  return report;
}

function commandCheck(id, label) {
  return {
    id,
    label,
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  };
}

function buildDefaultCommandChecks(packageScripts) {
  return defaultPhase6CommandChecks.map((check) => {
    if (check.id === 'build_docs' && !packageScripts.has('build:docs')) {
      return {
        ...check,
        status: 'blocked',
        evidence: 'Docs build script is absent; Slice 57 Markdoc build evidence is blocked.',
      };
    }
    if (check.id === 'docs_openapi' && !packageScripts.has('docs:openapi')) {
      return {
        ...check,
        status: 'blocked',
        evidence: 'OpenAPI docs script is absent; Slice 58 API reference evidence is blocked.',
      };
    }
    return check;
  });
}

function buildManualEvidenceRequiredGroup(id, label, evidence) {
  return {
    id,
    label,
    status: 'blocked',
    evidence,
    checks: [
      {
        id: `${id}_sanitized_manual_or_automated_evidence`,
        label: `${label} sanitized evidence`,
        status: 'blocked',
        evidence,
      },
    ],
  };
}

function ensureRequiredCommandChecks(checks) {
  const checksById = new Map(checks.map((check) => [check.id, check]));
  const completedChecks = defaultPhase6CommandChecks.map((defaultCheck) => {
    const providedCheck = checksById.get(defaultCheck.id);
    if (providedCheck) return providedCheck;
    return {
      ...defaultCheck,
      status: 'blocked',
      evidence: `Required command evidence for ${defaultCheck.label} was not supplied.`,
    };
  });
  const defaultIds = new Set(defaultPhase6CommandChecks.map((check) => check.id));
  const extraChecks = checks.filter((check) => !defaultIds.has(check.id));

  return [...completedChecks, ...extraChecks];
}

async function readPackageScripts({ fileSystem, sourceRoot }) {
  try {
    const packageJson = JSON.parse(
      await fileSystem.readFile(path.resolve(sourceRoot, 'package.json'), 'utf8'),
    );
    return new Map(Object.entries(packageJson.scripts ?? {}));
  } catch {
    return new Map();
  }
}

async function buildEvidenceGroupsFromSourceManifest({
  fileSystem,
  sourceRoot,
  sourceManifest,
  packageScripts,
}) {
  const groups = [];
  const seenIds = new Set();

  for (const entry of sourceManifest) {
    const id = normalizeRequiredString(entry?.id, 'source manifest id');
    if (seenIds.has(id)) throw new Error(`Duplicate source manifest group: ${id}`);
    seenIds.add(id);

    const label = normalizeRequiredString(entry?.label, `${id} label`);
    const paths = normalizeStringArray(entry?.paths, `${id} paths`);
    const markers = normalizeStringArray(entry?.markers, `${id} markers`);
    const pathMarkers = normalizePathMarkerMap(entry?.pathMarkers ?? {}, `${id} path markers`);
    const combinedSource = [];
    const sourceByPath = new Map();
    const checks = [];

    for (const relativePath of paths) {
      try {
        const content = await fileSystem.readFile(path.resolve(sourceRoot, relativePath), 'utf8');
        combinedSource.push(content.toLocaleLowerCase());
        sourceByPath.set(relativePath, content.toLocaleLowerCase());
        checks.push(passCheck(id, relativePath, `${relativePath} source artifact present`));
      } catch {
        checks.push(blockedCheck(id, relativePath, `${relativePath} source artifact missing`));
      }
    }

    const combinedText = combinedSource.join('\n');
    for (const marker of markers) {
      const found = combinedText.includes(marker.toLocaleLowerCase());
      checks.push({
        id: `${id}_${slugForId(marker)}_marker`,
        label: `${id} marker ${marker}`,
        status: found ? 'pass' : 'blocked',
        evidence: found ? `${id} marker present: ${marker}` : `${id} marker missing: ${marker}`,
      });
    }
    for (const [relativePath, requiredMarkers] of pathMarkers) {
      const sourceText = sourceByPath.get(relativePath) ?? '';
      for (const marker of requiredMarkers) {
        const found = sourceText.includes(marker.toLocaleLowerCase());
        checks.push({
          id: `${id}_${slugForId(relativePath)}_${slugForId(marker)}_path_marker`,
          label: `${id} ${relativePath} marker ${marker}`,
          status: found ? 'pass' : 'blocked',
          evidence: found
            ? `${id} ${relativePath} marker present: ${marker}`
            : `${id} ${relativePath} marker missing: ${marker}`,
        });
      }
    }

    applyPackageScriptChecks({ id, checks, packageScripts });
    groups.push({
      id,
      label,
      status: checks.every((check) => check.status === 'pass') ? 'pass' : 'blocked',
      evidence: sourceGroupEvidence({
        id,
	        pass: checks.every((check) => check.status === 'pass'),
	        pathCount: paths.length,
	        markerCount:
	          markers.length +
	          [...pathMarkers.values()].reduce((total, requiredMarkers) => total + requiredMarkers.length, 0),
	      }),
      checks,
    });
  }

  return groups;
}

function sourceGroupEvidence({ id, pass, pathCount, markerCount }) {
  if (pass) {
    return `${pathCount} source artifact(s) and ${markerCount} marker(s) verified.`;
  }
  if (id === 'docs_markdoc_build') {
    return 'Slice 57 Markdoc source artifacts are not present or command evidence is blocked.';
  }
  if (id === 'scalar_openapi_reference_render') {
    return 'Slice 58 Scalar source artifacts are not present or command evidence is blocked.';
  }
  if (id === 'docs_redirects_and_links') {
    return 'Docs redirect and link source evidence is missing or blocked.';
  }
  return `${pathCount} source artifact(s) checked; blocked items require sanitized evidence.`;
}

function applyPackageScriptChecks({ id, checks, packageScripts }) {
  if (id === 'docs_markdoc_build') {
    const buildScript = packageScripts.get('build:docs');
    checks.push({
      id: 'docs_markdoc_build_script',
      label: 'pnpm build:docs script',
      status: buildScript?.includes('@pine-connect/docs') === true ? 'pass' : 'blocked',
      evidence:
        buildScript?.includes('@pine-connect/docs') === true
          ? 'Docs build script is present.'
          : 'Docs build script is missing or not tied to the docs package.',
    });
  }
  if (id === 'scalar_openapi_reference_render') {
    const openApiScript = packageScripts.get('docs:openapi');
    checks.push({
      id: 'scalar_openapi_script',
      label: 'pnpm docs:openapi script',
      status: openApiScript?.includes('openapi') === true ? 'pass' : 'blocked',
      evidence:
        openApiScript?.includes('openapi') === true
          ? 'OpenAPI docs script is present.'
          : 'OpenAPI docs script is missing.',
    });
  }
}

async function buildChecklistEvidenceGroup({ fileSystem, sourceRoot }) {
  return buildRequiredContentGroup({
    fileSystem,
    sourceRoot,
    id: 'visual_checklist_artifact',
    label: 'Phase 6 release-gate visual checklist artifact',
    relativePath: 'docs/design/phase-6-release-gate-visual-checklist.md',
    requiredMarkers: [
      '320px',
      '375px',
      '430px',
      '600px',
      '900px',
      '1200px',
      'Light theme',
      'Dark theme',
      '/connectors/<provider>/<mcp>/permissions',
      'Admin routes',
      'Profile and account',
      'Auth context and Keycloak handoff',
      'Docs home',
      'SDK guide',
      'Scalar API reference',
      'mobile agent-entry connector approval',
      'No screenshot or browser evidence may contain secrets',
      '| [ ]',
    ],
  });
}

async function buildReleaseNotesEvidenceGroup({ fileSystem, sourceRoot }) {
  return buildRequiredContentGroup({
    fileSystem,
    sourceRoot,
    id: 'release_notes',
    label: 'Phase 6 UI and docs modernization release notes',
    relativePath: 'docs/release-notes/phase-6-ui-docs-modernization.md',
    requiredMarkers: [
      'Summary',
      'What Changed',
      'Docs Migration',
      'API Reference',
      'Redirects',
      'Security Boundaries Unchanged',
      'Operator Rollout',
      'Validation Evidence',
      'MCP Nexus UI refresh',
      'Markdoc-authored docs replace Docusaurus',
      'Scalar-backed API reference',
      'operator-owned production rollout',
    ],
  });
}

async function buildRequiredContentGroup({
  fileSystem,
  sourceRoot,
  id,
  label,
  relativePath,
  requiredMarkers,
}) {
  const checks = [];
  let content = '';
  try {
    content = await fileSystem.readFile(path.resolve(sourceRoot, relativePath), 'utf8');
    assertNoSensitivePhase6ReleaseEvidence(content);
    checks.push(passCheck(id, relativePath, `${relativePath} artifact present`));
  } catch {
    checks.push(blockedCheck(id, relativePath, `${relativePath} artifact missing`));
  }

  for (const marker of requiredMarkers) {
    const found = content.includes(marker);
    checks.push({
      id: `${id}_${slugForId(marker)}_marker`,
      label: `${id} marker ${marker}`,
      status: found ? 'pass' : 'blocked',
      evidence: found ? `${id} marker present: ${marker}` : `${id} marker missing: ${marker}`,
    });
  }

  return {
    id,
    label,
    status: checks.every((check) => check.status === 'pass') ? 'pass' : 'blocked',
    evidence: checks.every((check) => check.status === 'pass')
      ? `${relativePath} contains required release-gate markers.`
      : `${relativePath} is missing required release-gate markers.`,
    checks,
  };
}

async function buildNoSecretScanEvidenceGroup({ fileSystem, sourceRoot }) {
  const scanPaths = [
    defaultPhase6ReleaseOutputPath,
    'docs/design/phase-6-release-gate-visual-checklist.md',
    'docs/release-notes/phase-6-ui-docs-modernization.md',
    'apps/docs/src/content',
    'apps/docs/src',
    'apps/docs/static/openapi/pine-connect-api.json',
  ];
  const checks = [];

  for (const relativePath of scanPaths) {
    try {
      const stat = await maybeStat(fileSystem, path.resolve(sourceRoot, relativePath));
      if (stat?.isDirectory?.() === true) {
        const scannedFileCount = await assertNoSensitivePhase6Directory({
          fileSystem,
          sourceRoot,
          relativePath,
        });
        checks.push(
          passCheck(
            'no_secret_scan',
            relativePath,
            `${relativePath} recursively scanned ${scannedFileCount} file(s) with no unsafe values`,
          ),
        );
        continue;
      }
      const content = await fileSystem.readFile(path.resolve(sourceRoot, relativePath), 'utf8');
      assertNoSensitivePhase6FileContent(content);
      checks.push(
        passCheck('no_secret_scan', relativePath, `${relativePath} scanned with no unsafe values`),
      );
    } catch (error) {
      if (error instanceof Error && error.message === safePhase6ReleaseErrorMessage) {
        checks.push({
          id: `no_secret_scan_${slugForId(relativePath)}`,
          label: `${relativePath} no-secret scan`,
          status: 'blocked',
          evidence: `${relativePath} requires sanitized operator review before release.`,
        });
      } else {
        checks.push({
          id: `no_secret_scan_${slugForId(relativePath)}`,
          label: `${relativePath} no-secret scan`,
          status: 'pending',
          evidence: `${relativePath} not present in this worktree or generated after this run.`,
        });
      }
    }
  }

  return {
    id: 'no_secret_scan',
    label: 'No-secret scan evidence',
    status: checks.some((check) => check.status === 'blocked')
      ? 'blocked'
      : checks.some((check) => check.status !== 'pass')
        ? 'pending'
        : 'pass',
    evidence:
      'Evidence artifacts, visual checklist, release notes, Markdoc/docs content, OpenAPI artifacts, and screenshot names are scanned for unsafe values.',
    checks,
  };
}

async function assertNoSensitivePhase6Directory({ fileSystem, sourceRoot, relativePath }) {
  if (typeof fileSystem.readdir !== 'function') {
    throw new Error('Directory scanning is not available.');
  }

  const absolutePath = path.resolve(sourceRoot, relativePath);
  const entries = await fileSystem.readdir(absolutePath, { withFileTypes: true });
  let scannedFileCount = 0;

  for (const entry of entries) {
    const entryName = typeof entry === 'string' ? entry : entry.name;
    if (entryName.startsWith('.')) continue;

    const childRelativePath = path.posix.join(relativePath, entryName);
    const childAbsolutePath = path.resolve(sourceRoot, childRelativePath);
    const childIsDirectory =
      typeof entry === 'string'
        ? (await maybeStat(fileSystem, childAbsolutePath))?.isDirectory?.() === true
        : entry.isDirectory();

    if (childIsDirectory) {
      scannedFileCount += await assertNoSensitivePhase6Directory({
        fileSystem,
        sourceRoot,
        relativePath: childRelativePath,
      });
      continue;
    }

    const content = await fileSystem.readFile(childAbsolutePath, 'utf8');
    assertNoSensitivePhase6FileContent(content);
    scannedFileCount += 1;
  }

  return scannedFileCount;
}

async function maybeStat(fileSystem, filePath) {
  if (typeof fileSystem.stat !== 'function') return null;
  try {
    return await fileSystem.stat(filePath);
  } catch {
    return null;
  }
}

function buildCommandEvidenceGroup(commandChecks) {
  const checks = normalizeChecks(commandChecks, {
    checkType: 'Phase 6 command evidence check',
    allowed: evidenceStatuses,
  });
  return {
    id: 'command_evidence',
    label: 'Required command evidence',
    status: resolveCheckStatus(checks),
    evidence:
      checks.length === 0
        ? 'No command evidence was supplied.'
        : `${checks.length} release-gate command check(s) recorded with sanitized summaries.`,
    checks,
  };
}

function parseEvidenceJsonArray(evidenceJson, envName) {
  if (evidenceJson === undefined || evidenceJson.trim() === '') return [];
  assertNoSensitivePhase6ReleaseEvidence(evidenceJson);
  try {
    const parsed = JSON.parse(evidenceJson);
    assertNoSensitivePhase6ReleaseEvidence(parsed);
    if (!Array.isArray(parsed)) {
      throw new Error(`${envName} must be an array of evidence groups.`);
    }
    return normalizeEvidenceGroups(parsed, {
      groupType: envName,
      allowed: evidenceStatuses,
    });
  } catch (error) {
    throw new Error(formatSafePhase6ReleaseError(error));
	  }
	}

function completeManualEvidenceRequirements(groups) {
  return groups.map((group) => {
    const requiredChecks = requiredManualEvidenceChecks.get(group.id);
    if (!requiredChecks) return group;

    const checksById = new Map(group.checks.map((check) => [check.id, check]));
    const required = requiredChecks.map(([id, label]) => {
      const provided = checksById.get(id);
      if (provided) return provided;
      return {
        id,
        label,
        status: 'blocked',
        evidence: `${label} requires explicit sanitized evidence.`,
      };
    });
    const requiredIds = new Set(requiredChecks.map(([id]) => id));
    const extra = group.checks.filter((check) => !requiredIds.has(check.id));
    const checks = [...required, ...extra];
    const requiredStatus = required.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
    const status =
      group.status === 'unsafe' || checks.some((check) => check.status === 'unsafe')
        ? 'unsafe'
        : group.status === 'pass' && requiredStatus === 'pass'
          ? 'pass'
          : 'blocked';

    return {
      ...group,
      status,
      checks,
    };
  });
}

function mergeEvidenceGroups(groups) {
  const merged = new Map();
  for (const group of groups) {
    if (!requiredPhase6ReleaseEvidenceIds.includes(group.id)) {
      merged.set(group.id, group);
      continue;
    }
    const existing = merged.get(group.id);
	    if (existing && protectedGeneratedEvidenceGroupIds.has(group.id)) {
	      if (statusSeverityRank(group.status) > statusSeverityRank(existing.status)) {
	        merged.set(group.id, group);
	      }
      continue;
    }
    if (!existing || statusRank(group.status) >= statusRank(existing.status)) {
      merged.set(group.id, group);
    }
  }
  return [...merged.values()];
}

function statusRank(status) {
  return { unsafe: 4, pass: 3, blocked: 2, pending: 1 }[status] ?? 0;
}

function statusSeverityRank(status) {
  return { unsafe: 4, blocked: 3, pending: 2, pass: 1 }[status] ?? 0;
}

function passCheck(groupId, label, evidence) {
  return {
    id: `${groupId}_${slugForId(label)}_file`,
    label: `${label} exists`,
    status: 'pass',
    evidence,
  };
}

function blockedCheck(groupId, label, evidence) {
  return {
    id: `${groupId}_${slugForId(label)}_file`,
    label: `${label} exists`,
    status: 'blocked',
    evidence,
  };
}

function normalizeEvidenceGroups(evidenceGroups, { groupType, allowed }) {
  if (!Array.isArray(evidenceGroups)) {
    throw new Error(`${groupType} entries must be an array.`);
  }
  const seen = new Set();
  return evidenceGroups.map((group) => {
    const id = normalizeRequiredString(group?.id, `${groupType} id`);
    if (seen.has(id)) throw new Error(`Duplicate ${groupType} id: ${id}`);
    seen.add(id);
    return {
      id,
      label: normalizeRequiredString(group?.label, `${groupType} ${id} label`),
      status: normalizeStatus(group?.status, allowed, `${groupType} ${id}`),
      evidence: normalizeRequiredString(group?.evidence, `${groupType} ${id} evidence`),
      checks: normalizeChecks(group?.checks ?? [], {
        checkType: `${groupType} ${id} check`,
        allowed,
      }),
    };
  });
}

function normalizeChecks(checks, { checkType, allowed }) {
  if (!Array.isArray(checks)) throw new Error(`${checkType} entries must be an array.`);
  const seen = new Set();
  return checks.map((check) => {
    const id = normalizeRequiredString(check?.id, `${checkType} id`);
    if (seen.has(id)) throw new Error(`Duplicate ${checkType} id: ${id}`);
    seen.add(id);
    return {
      id,
      label: normalizeRequiredString(check?.label, `${checkType} ${id} label`),
      status: normalizeStatus(check?.status, allowed, `${checkType} ${id}`),
      evidence: normalizeRequiredString(check?.evidence, `${checkType} ${id} evidence`),
    };
  });
}

function normalizeRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }
  return value.trim();
}

function normalizeStringArray(value, fieldName) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty string array.`);
  }
  return value.map((entry, index) =>
    normalizeRequiredString(entry, `${fieldName} entry ${index + 1}`),
	  );
	}

function normalizePathMarkerMap(value, fieldName) {
  if (value === undefined || value === null) return new Map();
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${fieldName} must be an object.`);
  }
  return new Map(
    Object.entries(value).map(([relativePath, markers]) => [
      normalizeRequiredString(relativePath, `${fieldName} path`),
      normalizeStringArray(markers, `${fieldName} ${relativePath}`),
    ]),
  );
}

function normalizeStatus(value, allowed, fieldName) {
  const status = normalizeRequiredString(value, `${fieldName} status`);
  if (!allowed.has(status)) {
    throw new Error(`${fieldName} status must be one of ${[...allowed].join(', ')}.`);
  }
  return status;
}

function resolveGroupStatus({ evidenceGroups, missingRequiredGroups, unexpectedGroups }) {
  if (evidenceGroups.some((group) => group.status === 'unsafe')) return 'unsafe';
  if (
    missingRequiredGroups.length > 0 ||
    unexpectedGroups.length > 0 ||
    evidenceGroups.some((group) => group.status !== 'pass')
  ) {
    return 'blocked';
  }
  return 'pass';
}

function resolveCheckStatus(commandChecks) {
  if (commandChecks.length === 0) return 'blocked';
  if (commandChecks.every((check) => check.status === 'pass')) {
    return 'pass';
  }
  if (commandChecks.some((check) => check.status === 'unsafe')) return 'unsafe';
  if (commandChecks.some((check) => check.status === 'blocked')) return 'blocked';
  return 'pending';
}

function renderMarkdown({
  generatedAt,
  phase6ReleaseStatus,
  commandStatus,
  evidenceGroups,
  commandChecks,
  missingRequiredEvidenceGroups,
  unexpectedEvidenceGroups,
}) {
  const lines = [
    '# Phase 6 Release Gate Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `phase6ReleaseStatus: ${phase6ReleaseStatus}`,
    `Command evidence status: ${commandStatus}`,
    '',
  ];

  if (missingRequiredEvidenceGroups.length > 0) {
    lines.push(`Missing required evidence groups: ${missingRequiredEvidenceGroups.join(', ')}`, '');
  }
  if (unexpectedEvidenceGroups.length > 0) {
    lines.push(`Unexpected evidence groups: ${unexpectedEvidenceGroups.join(', ')}`, '');
  }

  lines.push(
    '## Evidence Group Summary',
    '',
    '| Group | Status | Evidence |',
    '| --- | --- | --- |',
  );
  for (const group of evidenceGroups) {
    lines.push(
      `| ${escapeMarkdownTableCell(group.id)} | ${escapeMarkdownTableCell(group.status)} | ${escapeMarkdownTableCell(group.evidence)} |`,
    );
  }

  lines.push(
    '',
    '## Command Evidence',
    '',
    '| Command | Status | Evidence |',
    '| --- | --- | --- |',
  );
  for (const check of commandChecks) {
    lines.push(
      `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(check.status)} | ${escapeMarkdownTableCell(check.evidence)} |`,
    );
  }

  lines.push(
    '',
    '## Visual Checklist',
    '',
    '| Artifact | Status | Evidence |',
    '| --- | --- | --- |',
  );
  const visual = evidenceGroups.find((group) => group.id === 'visual_checklist_artifact');
  lines.push(
    `| docs/design/phase-6-release-gate-visual-checklist.md | ${escapeMarkdownTableCell(visual?.status ?? 'blocked')} | ${escapeMarkdownTableCell(visual?.evidence ?? 'Visual checklist artifact missing.')} |`,
  );

  appendGroupSection(lines, 'Route Render Evidence', evidenceGroups, [
    'customer_surface_route_rendering',
    'admin_surface_route_rendering',
    'product_shell_auth_profile_contract',
  ]);
  appendGroupSection(lines, 'Docs And Markdoc Build Evidence', evidenceGroups, [
    'docs_markdoc_build',
    'docs_redirects_and_links',
  ]);
  appendGroupSection(lines, 'Scalar And OpenAPI Render Evidence', evidenceGroups, [
    'scalar_openapi_reference_render',
  ]);
  appendGroupSection(lines, 'Accessibility Evidence', evidenceGroups, ['accessibility_evidence']);
  appendGroupSection(lines, 'Dark And Mobile QA Evidence', evidenceGroups, [
    'dark_mobile_visual_qa',
  ]);
  appendGroupSection(lines, 'No-Secret Scan Evidence', evidenceGroups, ['no_secret_scan']);
  appendGroupSection(lines, 'Release Notes', evidenceGroups, ['release_notes']);

  lines.push('## Evidence Details', '');
  for (const group of evidenceGroups) {
    lines.push(`### ${escapeMarkdownText(group.label)}`, '');
    if (group.checks.length === 0) {
      lines.push('- No child checks were supplied.', '');
      continue;
    }
    for (const check of group.checks) {
      lines.push(
        `- ${check.status}: ${escapeMarkdownText(check.label)} - ${escapeMarkdownText(check.evidence)}`,
      );
    }
    lines.push('');
  }

  lines.push(
    '## Release Boundaries',
    '',
    'This report is generated from committed Phase 6 UI, docs, API-reference, route, accessibility, visual QA, link, no-secret, release-note, and command evidence plus optional sanitized operator evidence.',
    '',
    'A passing Phase 6 release status means every required evidence group is present and pass. Blocked Markdoc, Scalar, route, accessibility, visual, link, command, or release-note evidence blocks the release.',
    '',
    'This gate does not deploy production services, update DNS, purge caches, promote the docs domain, call live provider MCPs, call OAuth providers, start Keycloak, start Redis, connect to production databases, or change backend authorization behavior.',
    '',
    'Backend authorization, RBAC, audit, masking, provider review, high-risk confirmation, runtime policy, and Keycloak credential ownership remain unchanged by this release gate.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    'Do not include provider access credentials, refresh credentials, authorization codes, callback state, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, endpoint auth references, database URLs, Redis URLs, endpoint URLs with query strings, provider payloads, provider response bodies, raw prompts, raw tool-call arguments, user identifiers, customer identifiers, tenant identifiers, account identifiers, organization identifiers, payment credentials, card numbers, or real provider/customer/org identifiers in this evidence file.',
    '',
  );

  return lines.join('\n');
}

function appendGroupSection(lines, title, evidenceGroups, ids) {
  lines.push('', `## ${title}`, '', '| Group | Status | Evidence |', '| --- | --- | --- |');
  for (const id of ids) {
    const group = evidenceGroups.find((entry) => entry.id === id);
    lines.push(
      `| ${escapeMarkdownTableCell(id)} | ${escapeMarkdownTableCell(group?.status ?? 'blocked')} | ${escapeMarkdownTableCell(group?.evidence ?? `${id} evidence missing.`)} |`,
    );
  }
}

function escapeMarkdownTableCell(value) {
  return normalizeMarkdownLineBreaks(String(value)).replace(/\|/gu, '\\|');
}

function escapeMarkdownText(value) {
  return normalizeMarkdownLineBreaks(String(value));
}

function normalizeMarkdownLineBreaks(value) {
  return value.replace(/\r\n|\r|\n/gu, '<br>');
}

function slugForId(value) {
  return String(value)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .slice(0, 80);
}

const isCli =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  runPhase6ReleaseGateReport()
    .then((report) => {
      if (
        !releaseStatuses.has(report.phase6ReleaseStatus) ||
        report.phase6ReleaseStatus !== 'pass'
      ) {
        console.error('Phase 6 release gate status is blocked. Check sanitized evidence artifact.');
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase6ReleaseError(error));
      process.exitCode = 1;
    });
}
