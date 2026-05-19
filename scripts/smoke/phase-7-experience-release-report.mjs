import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const phase7ExperienceReleaseEvidenceIds = [
  'customer_portal_navigation',
  'admin_portal_navigation',
  'developer_portal_navigation',
  'auth_account_access_states',
  'docs_shell_parity',
  'visual_evidence_template',
  'phase7_roadmap_status',
  'no_secrets_boundary',
];

export const defaultPhase7ExperienceReleaseOutputPath =
  'docs/templates/phase-7-experience-release-evidence.md';

export const defaultPhase7ExperienceReleaseGeneratedAt = '2026-05-18T00:00:00.000Z';

const phase7SourceManifest = [
  {
    id: 'customer_portal_navigation',
    label: 'Customer portal navigation ownership',
    paths: [
      {
        path: 'apps/web/src/components/user-portal-shell.tsx',
        markers: ['McpNexusProductShell', 'sidebarNavigation', 'Developer Portal', 'Admin Dashboard'],
      },
      {
        path: 'apps/web/src/components/mcp-nexus/product-shell.tsx',
        markers: [
          'uniqueTopNavigation',
          'sidebarNavigationIds',
          'sidebarNavigationHrefs',
          'Switch to light theme',
          'Switch to dark theme',
          'McpNexusBrandIcon',
        ],
      },
    ],
  },
  {
    id: 'admin_portal_navigation',
    label: 'Admin portal route and side navigation ownership',
    paths: [
      {
        path: 'apps/web/src/components/admin/admin-shell.tsx',
        markers: ['MCP Nexus Admin', 'buildAdminNavigationGroups', 'Customer portal'],
      },
      {
        path: 'apps/web/src/app/admin/page.tsx',
        markers: ['AdminRegistryOverview'],
      },
      {
        path: 'apps/web/src/app/admin/audit/page.tsx',
        markers: ['AdminRegistryOverview', 'activeSection="audit"'],
      },
      {
        path: 'apps/web/src/app/admin/security/page.tsx',
        markers: ['AdminRuntimeSafetyControls'],
      },
    ],
  },
  {
    id: 'developer_portal_navigation',
    label: 'Developer portal route and side navigation ownership',
    paths: [
      {
        path: 'apps/web/src/components/developer/developer-shell.tsx',
        markers: ['MCP Nexus Developer', 'McpNexusProductShell', 'Customer portal'],
      },
      {
        path: 'apps/web/src/app/developer/page.tsx',
        markers: ['DeveloperPortalView'],
      },
      {
        path: 'apps/web/src/app/developer/submissions/page.tsx',
        markers: ['DeveloperPortalView'],
      },
      {
        path: 'apps/web/src/app/developer/account/page.tsx',
        markers: ['DeveloperPortalView'],
      },
    ],
  },
  {
    id: 'auth_account_access_states',
    label: 'Auth context, account, and access-state copy',
    paths: [
      {
        path: 'apps/web/src/components/mcp-nexus/access-state-card.tsx',
        markers: ['role="region"', 'mn-access-state-actions', 'Keycloak handles credentials, MFA, and session cookies.'],
      },
      {
        path: 'apps/web/src/app/auth/pine-connect/page.tsx',
        markers: ['Connect MCP Nexus', 'mcp:tools.read', 'Keycloak'],
      },
      {
        path: 'apps/web/src/components/connector-catalog-view.tsx',
        markers: ['AccessStateCard', 'Sign in or create account'],
      },
    ],
  },
  {
    id: 'docs_shell_parity',
    label: 'Docs shell parity with MCP Nexus prototype',
    paths: [
      {
        path: 'apps/docs/src/components/docs-shell.tsx',
        markers: ['docs-brand-icon', 'Search connectors', 'Copy install', 'Try API', 'On this page'],
      },
      {
        path: 'apps/docs/src/styles/docs.css',
        markers: ['--mn-bg: #090f1d', '.docs-right-rail', '.docs-action-primary', '.docs-nav-group a:hover'],
      },
    ],
  },
  {
    id: 'visual_evidence_template',
    label: 'Manual visual evidence template',
    paths: [
      {
        path: defaultPhase7ExperienceReleaseOutputPath,
        markers: [
          'Manual Visual QA Matrix',
          'Desktop',
          'Mobile',
          '/auth/pine-connect',
          '/admin',
          '/developer',
          '/docs',
          'No screenshot or browser evidence may contain secrets',
        ],
      },
    ],
  },
  {
    id: 'phase7_roadmap_status',
    label: 'Phase 7 roadmap and slice status',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md',
        markers: [
          'Implemented locally through Slice 65',
          'Slice 61: MCP Nexus Visual Parity And Design Token Correction',
          'Slice 65: Phase 7 Visual QA Release Closeout',
          '- [x] Phase 7 smoke command',
          'strict manual visual/accessibility evidence mode',
        ],
      },
      {
        path: 'docs/superpowers/plans/2026-05-18-slice-64-phase-7-release-gate-visual-evidence.md',
        markers: ['Implemented', '- [x] Red:', '- [x] Final verification:'],
      },
      {
        path: 'docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md',
        markers: [
          'Make Phase 7 release evidence explicitly capture sanitized manual visual QA and accessibility results',
          'PHASE7_REQUIRE_MANUAL_EVIDENCE=true',
          'No-secrets review',
        ],
      },
    ],
  },
  {
    id: 'no_secrets_boundary',
    label: 'No-secrets release evidence boundary',
    paths: [
      {
        path: defaultPhase7ExperienceReleaseOutputPath,
        markers: [
          'tokens, cookies, auth codes, API keys, provider secrets',
          'raw third-party payloads',
          'unmasked PII',
        ],
      },
    ],
  },
];

const secretScanPaths = [
  defaultPhase7ExperienceReleaseOutputPath,
  'docs/superpowers/plans/2026-05-18-phase-7-product-experience-release-hardening-roadmap.md',
  'docs/superpowers/plans/2026-05-18-slice-64-phase-7-release-gate-visual-evidence.md',
  'docs/superpowers/plans/2026-05-19-slice-65-phase-7-visual-qa-release-closeout.md',
];

const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|(?:access_token|refresh_token|provider_token|client_secret|api_key|password|session|state|code)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:\d[ -]?){13,19})/iu;

const manualVisualQaRows = [
  {
    expectedEvidence:
      'Left navigation owns route links; top navigation has only global actions; hero, buttons, cards, and hover states match MCP Nexus.',
    route: '/connectors',
    surface: 'Customer connectors',
  },
  {
    expectedEvidence:
      'Account identity, role, session, reset, logout, and theme controls render without duplicate route navigation.',
    route: '/account',
    surface: 'Customer account',
  },
  {
    expectedEvidence:
      'Permissions view uses MCP Nexus cards, readable empty states, and no token or provider secret copy.',
    route: '/permissions',
    surface: 'Customer permissions',
  },
  {
    expectedEvidence:
      'Auth-context card uses MCP Nexus primitives, makes Keycloak credential ownership clear, and contains no pasted callback codes.',
    route: '/auth/pine-connect',
    surface: 'Authorization context',
  },
  {
    expectedEvidence:
      'Admin side navigation owns admin route links; access denied and authorized states use the shared actionable pattern.',
    route: '/admin',
    surface: 'Admin overview',
  },
  {
    expectedEvidence:
      'Registry panels, chips, buttons, status controls, and metadata text remain readable in light and dark themes.',
    route: '/admin/providers',
    surface: 'Admin registry',
  },
  {
    expectedEvidence:
      'Audit metadata is masked, compact, wrapped, and does not expose raw secrets or third-party payloads.',
    route: '/admin/audit',
    surface: 'Admin audit',
  },
  {
    expectedEvidence:
      'Runtime safety and security controls use the MCP Nexus shell without duplicated top route navigation.',
    route: '/admin/security',
    surface: 'Admin safety',
  },
  {
    expectedEvidence:
      'Developer shell uses MCP Nexus logo, side navigation, account menu, and access-state card.',
    route: '/developer',
    surface: 'Developer overview',
  },
  {
    expectedEvidence:
      'Submission pages either render authorized workflow content or shared access-state guidance.',
    route: '/developer/submissions',
    surface: 'Developer submissions',
  },
  {
    expectedEvidence: 'Developer profile and account actions follow the shared portal pattern.',
    route: '/developer/account',
    surface: 'Developer account',
  },
  {
    expectedEvidence:
      'Docs shell has MCP Nexus dark theme, visible left hover, API reference rail, search, and action buttons.',
    route: '/docs',
    surface: 'Docs overview',
  },
  {
    expectedEvidence: 'API reference remains reachable from docs navigation and does not expose real tokens.',
    route: '/api-reference',
    surface: 'API reference',
  },
  {
    expectedEvidence: 'SDK examples use placeholders only and keep secrets out of snippets.',
    route: '/sdks',
    surface: 'SDK docs',
  },
];

const accessibilityQaChecks = [
  {
    id: 'keyboard_focus',
    label: 'Keyboard focus is visible on navigation, buttons, menus, forms, and cards.',
  },
  {
    id: 'landmarks_labels',
    label: 'Side navigation and main content expose clear landmarks and labels.',
  },
  {
    id: 'mobile_navigation',
    label: 'Mobile navigation exposes the same primary tasks without duplicate desktop route lists.',
  },
  {
    id: 'contrast',
    label: 'Text, icon, chip, and button contrast is readable in dark and light themes.',
  },
  {
    id: 'actionable_states',
    label: 'Access denied, sign-in-required, empty, loading, and error states have clear next actions.',
  },
];

/**
 * Builds a deterministic Phase 7 product-experience release report from committed source files.
 */
export async function buildPhase7ExperienceReleaseReport({
  accessibilityEvidenceJson,
  now = () => new Date(),
  requireManualEvidence = false,
  sourceRootDir = process.cwd(),
  visualEvidenceJson,
} = {}) {
  const normalizedRootDir = normalizeRootDir(sourceRootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const secretChecks = await collectSecretChecks(normalizedRootDir);
  const manualVisualQa = collectManualVisualQaEvidence(visualEvidenceJson);
  const accessibilityQa = collectAccessibilityQaEvidence(accessibilityEvidenceJson);
  const allChecks = [...sourceChecks, ...secretChecks];
  const failedCheckIds = allChecks.filter((check) => check.status !== 'pass').map((check) => check.id);
  const status = failedCheckIds.length === 0 ? 'pass' : 'blocked';
  const failedStrictCheckIds = [];

  if (requireManualEvidence && manualVisualQa.status !== 'pass') {
    failedStrictCheckIds.push('manual_visual_qa');
  }

  if (requireManualEvidence && accessibilityQa.status !== 'pass') {
    failedStrictCheckIds.push('accessibility_qa');
  }

  const strictReleaseGateStatus =
    failedStrictCheckIds.length > 0 ? 'blocked' : requireManualEvidence ? 'pass' : 'not_required';
  const generatedAt = now().toISOString();
  const markdown = renderPhase7ExperienceReleaseMarkdown({
    accessibilityQa,
    checks: allChecks,
    generatedAt,
    manualVisualQa,
    status,
    strictReleaseGateStatus,
  });

  return {
    accessibilityQaStatus: accessibilityQa.status,
    checks: allChecks,
    failedCheckIds,
    failedStrictCheckIds,
    generatedAt,
    manualVisualQaStatus: manualVisualQa.status,
    markdown,
    status,
    strictReleaseGateStatus,
  };
}

/**
 * Writes the Phase 7 release evidence template and returns the generated report.
 */
export async function runPhase7ExperienceReleaseReport({
  accessibilityEvidenceJson = process.env.PHASE7_ACCESSIBILITY_EVIDENCE_JSON,
  now = () => new Date(),
  outputPath = defaultPhase7ExperienceReleaseOutputPath,
  requireManualEvidence = process.env.PHASE7_REQUIRE_MANUAL_EVIDENCE === 'true',
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
  visualEvidenceJson = process.env.PHASE7_VISUAL_QA_EVIDENCE_JSON,
} = {}) {
  const report = await buildPhase7ExperienceReleaseReport({
    accessibilityEvidenceJson,
    now,
    requireManualEvidence,
    sourceRootDir,
    visualEvidenceJson,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase7SourceManifest) {
    for (const entry of group.paths) {
      const filePath = path.join(rootDir, entry.path);
      const content = await readOptionalFile(filePath);

      if (content === null) {
        checks.push({
          id: `${group.id}:${entry.path}`,
          evidence: `Missing required file ${entry.path}.`,
          label: `${group.label}: ${entry.path}`,
          status: 'blocked',
        });
        continue;
      }

      const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
      checks.push({
        id: `${group.id}:${entry.path}`,
        evidence:
          missingMarkers.length === 0
            ? `${entry.path} contains required markers: ${entry.markers.join(', ')}.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
        label: `${group.label}: ${entry.path}`,
        status: missingMarkers.length === 0 ? 'pass' : 'blocked',
      });
    }
  }

  return checks;
}

async function collectSecretChecks(rootDir) {
  const checks = [];

  for (const relativePath of secretScanPaths) {
    const filePath = path.join(rootDir, relativePath);
    const content = await readOptionalFile(filePath);

    if (content === null) {
      checks.push({
        id: `no_secrets:${relativePath}`,
        evidence: `Missing file ${relativePath}; no-secrets boundary cannot be verified.`,
        label: `No-secrets scan: ${relativePath}`,
        status: 'blocked',
      });
      continue;
    }

    const unsafeMatch = content.match(sensitiveValuePattern);
    checks.push({
      id: `no_secrets:${relativePath}`,
      evidence:
        unsafeMatch === null
          ? `${relativePath} contains no token-like secret values or query-string callback evidence.`
          : `${relativePath} contains a sensitive-looking value near "${unsafeMatch[0]}".`,
      label: `No-secrets scan: ${relativePath}`,
      status: unsafeMatch === null ? 'pass' : 'blocked',
    });
  }

  return checks;
}

function collectManualVisualQaEvidence(evidenceJson) {
  const parsed = parseEvidenceJson({ evidenceJson, label: 'manual visual QA evidence' });
  const rowByRoute = new Map(manualVisualQaRows.map((row) => [row.route, row]));
  const seenRoutes = new Set();
  const problems = [...parsed.problems];
  const evidenceByRoute = new Map();

  for (const entry of parsed.entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Manual visual QA evidence entries must be objects.');
      continue;
    }

    const route = typeof entry.route === 'string' ? entry.route.trim() : '';
    const surface = typeof entry.surface === 'string' ? entry.surface.trim() : '';
    const knownRow = rowByRoute.get(route);

    if (!knownRow || knownRow.surface !== surface) {
      problems.push(`Unknown manual visual QA route ${surface || '(missing surface)'} ${route || '(missing route)'}.`);
      continue;
    }

    if (seenRoutes.has(route)) {
      problems.push(`Duplicate manual visual QA evidence for ${surface} ${route}.`);
      continue;
    }

    seenRoutes.add(route);
    const desktop = normalizeEvidenceStatus(entry.desktop);
    const mobile = normalizeEvidenceStatus(entry.mobile);
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';
    const entryProblems = [];

    if (desktop === null) {
      entryProblems.push(`Unknown desktop status for ${surface} ${route}.`);
    }

    if (mobile === null) {
      entryProblems.push(`Unknown mobile status for ${surface} ${route}.`);
    }

    if (evidence.length === 0) {
      entryProblems.push(`Missing sanitized evidence text for ${surface} ${route}.`);
    }

    for (const [field, value] of Object.entries(entry)) {
      const unsafeEvidence = findSensitiveValue(value);

      if (unsafeEvidence !== null) {
        entryProblems.push(
          `${surface} ${route} ${field} contains a sensitive-looking value near "${unsafeEvidence}".`,
        );
      }
    }

    evidenceByRoute.set(route, {
      desktop: entryProblems.length === 0 ? (desktop ?? 'blocked') : 'blocked',
      evidence:
        entryProblems.length === 0
          ? evidence
          : `${entryProblems.join(' ')} Expected evidence: ${knownRow.expectedEvidence}`,
      mobile: entryProblems.length === 0 ? (mobile ?? 'blocked') : 'blocked',
    });
  }

  const rows = manualVisualQaRows.map((row) => {
    const evidence = evidenceByRoute.get(row.route);

    if (!evidence) {
      return {
        ...row,
        desktop: 'pending',
        evidence: row.expectedEvidence,
        mobile: 'pending',
      };
    }

    return {
      ...row,
      desktop: evidence.desktop,
      evidence: evidence.evidence,
      mobile: evidence.mobile,
    };
  });

  const hasBlockedProblem =
    problems.length > 0 || rows.some((row) => row.desktop === 'blocked' || row.mobile === 'blocked');
  const hasPendingEvidence = rows.some((row) => row.desktop !== 'pass' || row.mobile !== 'pass');
  const status = hasBlockedProblem ? 'blocked' : hasPendingEvidence ? 'pending' : 'pass';

  return {
    problems,
    rows,
    status,
  };
}

function collectAccessibilityQaEvidence(evidenceJson) {
  const parsed = parseEvidenceJson({ evidenceJson, label: 'accessibility QA evidence' });
  const checkById = new Map(accessibilityQaChecks.map((check) => [check.id, check]));
  const seenIds = new Set();
  const evidenceById = new Map();
  const problems = [...parsed.problems];

  for (const entry of parsed.entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Accessibility QA evidence entries must be objects.');
      continue;
    }

    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const knownCheck = checkById.get(id);

    if (!knownCheck) {
      problems.push(`Unknown accessibility QA check ${id || '(missing id)'}.`);
      continue;
    }

    if (seenIds.has(id)) {
      problems.push(`Duplicate accessibility QA evidence for ${id}.`);
      continue;
    }

    seenIds.add(id);
    const normalizedStatus = normalizeEvidenceStatus(entry.status);
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';
    const entryProblems = [];

    if (normalizedStatus === null) {
      entryProblems.push(`Unknown accessibility status for ${id}.`);
    }

    if (evidence.length === 0) {
      entryProblems.push(`Missing sanitized accessibility evidence for ${id}.`);
    }

    for (const [field, value] of Object.entries(entry)) {
      const unsafeEvidence = findSensitiveValue(value);

      if (unsafeEvidence !== null) {
        entryProblems.push(`${id} ${field} contains a sensitive-looking value near "${unsafeEvidence}".`);
      }
    }

    evidenceById.set(id, {
      evidence: entryProblems.length === 0 ? evidence : entryProblems.join(' '),
      status: entryProblems.length === 0 ? (normalizedStatus ?? 'blocked') : 'blocked',
    });
  }

  const checks = accessibilityQaChecks.map((check) => {
    const evidence = evidenceById.get(check.id);

    if (!evidence) {
      return {
        ...check,
        evidence: 'Pending sanitized accessibility evidence.',
        status: 'pending',
      };
    }

    return {
      ...check,
      evidence: evidence.evidence,
      status: evidence.status,
    };
  });

  const hasBlockedProblem = problems.length > 0 || checks.some((check) => check.status === 'blocked');
  const hasPendingEvidence = checks.some((check) => check.status !== 'pass');
  const status = hasBlockedProblem ? 'blocked' : hasPendingEvidence ? 'pending' : 'pass';

  return {
    checks,
    problems,
    status,
  };
}

function parseEvidenceJson({ evidenceJson, label }) {
  if (typeof evidenceJson !== 'string' || evidenceJson.trim().length === 0) {
    return {
      entries: [],
      problems: [],
    };
  }

  try {
    const parsed = JSON.parse(evidenceJson);

    if (!Array.isArray(parsed)) {
      return {
        entries: [],
        problems: [`${label} must be a JSON array.`],
      };
    }

    return {
      entries: parsed,
      problems: [],
    };
  } catch (error) {
    return {
      entries: [],
      problems: [
        `${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}.`,
      ],
    };
  }
}

function normalizeEvidenceStatus(status) {
  if (typeof status !== 'string') {
    return null;
  }

  const normalized = status.trim().toLowerCase();
  return normalized === 'pass' || normalized === 'pending' || normalized === 'blocked' ? normalized : null;
}

function findSensitiveValue(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = value.match(sensitiveValuePattern);
  return match ? match[0] : null;
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
}

function escapeMarkdownLine(value) {
  return String(value).replace(/\r?\n/gu, ' ').trim();
}

function renderPhase7ExperienceReleaseMarkdown({
  accessibilityQa,
  checks,
  generatedAt,
  manualVisualQa,
  status,
  strictReleaseGateStatus,
}) {
  const groupedRows = phase7ExperienceReleaseEvidenceIds.map((id) => {
    const groupChecks = checks.filter((check) => check.id.startsWith(`${id}:`));
    const groupStatus = groupChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
    const evidence =
      groupChecks.length === 0
        ? 'No source checks were registered for this group.'
        : `${groupChecks.filter((check) => check.status === 'pass').length}/${groupChecks.length} source checks passed.`;

    return `| ${id} | ${groupStatus} | ${evidence} |`;
  });
  const secretRows = checks
    .filter((check) => check.id.startsWith('no_secrets:'))
    .map((check) => `| ${check.label} | ${check.status} | ${check.evidence} |`);
  const visualQaRows = manualVisualQa.rows.map(
    (row) =>
      `| ${escapeMarkdownTableCell(row.surface)} | ${escapeMarkdownTableCell(row.route)} | ${row.desktop} | ${row.mobile} | ${escapeMarkdownTableCell(row.evidence)} |`,
  );
  const visualQaProblemRows = manualVisualQa.problems.map(
    (problem) => `| Manual visual QA input | blocked | ${escapeMarkdownTableCell(problem)} |`,
  );
  const accessibilityRows = accessibilityQa.checks.map((check) => {
    const marker = check.status === 'pass' ? 'x' : ' ';
    const evidence = check.status === 'pending' ? '' : ` Evidence: ${escapeMarkdownLine(check.evidence)}`;

    return `- [${marker}] ${check.label}${evidence}`;
  });
  const accessibilityProblemRows = accessibilityQa.problems.map(
    (problem) => `| Accessibility QA input | blocked | ${escapeMarkdownTableCell(problem)} |`,
  );

  return `# Phase 7 Experience Release Evidence

Generated: ${generatedAt}

Automated source gate status: ${status}
Manual visual QA status: ${manualVisualQa.status}
Accessibility QA status: ${accessibilityQa.status}
Strict release gate status: ${strictReleaseGateStatus}

## Automated Source Gate

| Evidence group | Status | Evidence |
| --- | --- | --- |
${groupedRows.join('\n')}

## No-Secrets Source Gate

No screenshot or browser evidence may contain secrets. Do not paste tokens, cookies, auth codes, API keys, provider secrets, raw third-party payloads, unmasked PII, authorization callback query strings, session identifiers, or provider credentials into this file.

| Check | Status | Evidence |
| --- | --- | --- |
${secretRows.join('\n')}

## Manual Visual QA Matrix

Capture sanitized screenshots only after verifying the browser URL has no auth callback query string and developer tools do not show sensitive headers or payloads.

| Surface | Route | Desktop | Mobile | Expected evidence |
| --- | --- | --- | --- | --- |
${visualQaRows.join('\n')}
${visualQaProblemRows.length > 0 ? `\n### Manual Visual QA Input Problems\n\n| Check | Status | Evidence |\n| --- | --- | --- |\n${visualQaProblemRows.join('\n')}\n` : ''}

## Accessibility Checklist

${accessibilityRows.join('\n')}
${accessibilityProblemRows.length > 0 ? `\n### Accessibility QA Input Problems\n\n| Check | Status | Evidence |\n| --- | --- | --- |\n${accessibilityProblemRows.join('\n')}\n` : ''}

## Residual Boundary

- Live third-party provider validation remains operator-owned and is outside this local Phase 7 release gate.
- Production deployment approval, managed observability routing, and rollout/rollback approval remain operator-owned.
- The template records visual readiness evidence only; it is not a place for credentials, tokens, callback URLs, raw provider payloads, or secret-bearing logs.
`;
}

function normalizeRootDir(rootDir) {
  return path.resolve(typeof rootDir === 'string' ? rootDir : fileURLToPath(rootDir));
}

async function readOptionalFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const report = await runPhase7ExperienceReleaseReport({
    now: () => new Date(defaultPhase7ExperienceReleaseGeneratedAt),
  });

  console.log(`Phase 7 experience release evidence: ${report.status}`);
  console.log(`Phase 7 manual visual QA evidence: ${report.manualVisualQaStatus}`);
  console.log(`Phase 7 accessibility QA evidence: ${report.accessibilityQaStatus}`);
  console.log(`Phase 7 strict release gate: ${report.strictReleaseGateStatus}`);
  console.log(`Wrote ${defaultPhase7ExperienceReleaseOutputPath}`);

  if (report.status !== 'pass') {
    console.error(`Blocked checks: ${report.failedCheckIds.join(', ')}`);
    process.exitCode = 1;
  }

  if (report.strictReleaseGateStatus === 'blocked') {
    console.error(`Blocked strict checks: ${report.failedStrictCheckIds.join(', ')}`);
    process.exitCode = 1;
  }
}
