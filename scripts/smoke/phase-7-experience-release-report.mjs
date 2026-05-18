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
          'Implemented locally through Slice 64',
          'Slice 61: MCP Nexus Visual Parity And Design Token Correction',
          '- [x] Phase 7 smoke command',
          '- [x] Local automated and manual visual QA evidence exists without secrets.',
        ],
      },
      {
        path: 'docs/superpowers/plans/2026-05-18-slice-64-phase-7-release-gate-visual-evidence.md',
        markers: ['Implemented', '- [x] Red:', '- [x] Final verification:'],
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
];

const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|(?:access_token|refresh_token|provider_token|client_secret|api_key|password|session|state|code)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:\d[ -]?){13,19})/iu;

/**
 * Builds a deterministic Phase 7 product-experience release report from committed source files.
 */
export async function buildPhase7ExperienceReleaseReport({
  now = () => new Date(),
  sourceRootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(sourceRootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const secretChecks = await collectSecretChecks(normalizedRootDir);
  const allChecks = [...sourceChecks, ...secretChecks];
  const failedCheckIds = allChecks.filter((check) => check.status !== 'pass').map((check) => check.id);
  const status = failedCheckIds.length === 0 ? 'pass' : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase7ExperienceReleaseMarkdown({
    checks: allChecks,
    generatedAt,
    status,
  });

  return {
    checks: allChecks,
    failedCheckIds,
    generatedAt,
    markdown,
    status,
  };
}

/**
 * Writes the Phase 7 release evidence template and returns the generated report.
 */
export async function runPhase7ExperienceReleaseReport({
  now = () => new Date(),
  outputPath = defaultPhase7ExperienceReleaseOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase7ExperienceReleaseReport({ now, sourceRootDir });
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

function renderPhase7ExperienceReleaseMarkdown({ checks, generatedAt, status }) {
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

  return `# Phase 7 Experience Release Evidence

Generated: ${generatedAt}

Automated source gate status: ${status}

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
| Customer connectors | /connectors | Pending | Pending | Left navigation owns route links; top navigation has only global actions; hero, buttons, cards, and hover states match MCP Nexus. |
| Customer account | /account | Pending | Pending | Account identity, role, session, reset, logout, and theme controls render without duplicate route navigation. |
| Customer permissions | /permissions | Pending | Pending | Permissions view uses MCP Nexus cards, readable empty states, and no token or provider secret copy. |
| Authorization context | /auth/pine-connect | Pending | Pending | Auth-context card uses MCP Nexus primitives, makes Keycloak credential ownership clear, and contains no pasted callback codes. |
| Admin overview | /admin | Pending | Pending | Admin side navigation owns admin route links; access denied and authorized states use the shared actionable pattern. |
| Admin registry | /admin/providers | Pending | Pending | Registry panels, chips, buttons, status controls, and metadata text remain readable in light and dark themes. |
| Admin audit | /admin/audit | Pending | Pending | Audit metadata is masked, compact, wrapped, and does not expose raw secrets or third-party payloads. |
| Admin safety | /admin/security | Pending | Pending | Runtime safety and security controls use the MCP Nexus shell without duplicated top route navigation. |
| Developer overview | /developer | Pending | Pending | Developer shell uses MCP Nexus logo, side navigation, account menu, and access-state card. |
| Developer submissions | /developer/submissions | Pending | Pending | Submission pages either render authorized workflow content or shared access-state guidance. |
| Developer account | /developer/account | Pending | Pending | Developer profile and account actions follow the shared portal pattern. |
| Docs overview | /docs | Pending | Pending | Docs shell has MCP Nexus dark theme, visible left hover, API reference rail, search, and action buttons. |
| API reference | /api-reference | Pending | Pending | API reference remains reachable from docs navigation and does not expose real tokens. |
| SDK docs | /sdks | Pending | Pending | SDK examples use placeholders only and keep secrets out of snippets. |

## Accessibility Checklist

- [ ] Keyboard focus is visible on navigation, buttons, menus, forms, and cards.
- [ ] Side navigation and main content expose clear landmarks and labels.
- [ ] Mobile navigation exposes the same primary tasks without duplicate desktop route lists.
- [ ] Text, icon, chip, and button contrast is readable in dark and light themes.
- [ ] Access denied, sign-in-required, empty, loading, and error states have clear next actions.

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
  console.log(`Wrote ${defaultPhase7ExperienceReleaseOutputPath}`);

  if (report.status !== 'pass') {
    console.error(`Blocked checks: ${report.failedCheckIds.join(', ')}`);
    process.exitCode = 1;
  }
}
