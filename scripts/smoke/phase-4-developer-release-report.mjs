import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const requiredPhase4DeveloperReleaseEvidenceIds = [
  'developer_identity_membership',
  'developer_portal_boundary',
  'provider_submission',
  'mcp_server_endpoint_submission',
  'endpoint_validation',
  'tool_preview_handoff',
  'review_approval_control',
  'provider_docs_sandbox',
  'audit_masking',
  'docs_openapi',
];

export const defaultPhase4DeveloperCommandChecks = [
  {
    id: 'phase4_developer_release',
    label: 'pnpm smoke:phase4:developer-release',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'docs_build',
    label: 'pnpm --filter @mcp-nexus/docs build',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
];

export const defaultPhase4DeveloperReleaseOutputPath =
  'docs/templates/phase-4-developer-release-evidence.md';

export const defaultPhase4DeveloperReleaseGeneratedAt = '2026-05-15T00:00:00.000Z';

export const safePhase4DeveloperReleaseErrorMessage =
  'Phase 4 developer release validation failed. Check sanitized local evidence.';

export const defaultPhase4DeveloperSourceManifest = [
  {
    id: 'developer_identity_membership',
    label: 'Developer identity and provider membership evidence',
    paths: [
      'packages/auth/src/developer-authorization-policy.ts',
      'packages/auth/src/__tests__/developer-authorization-policy.test.ts',
      'packages/db/src/__tests__/developer-membership-repository.test.ts',
      'apps/api/src/__tests__/developer-session-route.test.ts',
      'apps/api/src/developer/developer-session-service.ts',
    ],
    markers: ['provider_developer', 'active_provider_membership', 'membership'],
  },
  {
    id: 'developer_portal_boundary',
    label: 'Developer portal boundary evidence',
    paths: [
      'apps/web/src/components/developer/developer-shell.tsx',
      'apps/web/src/components/developer/developer-shell.test.tsx',
      'apps/web/src/app/developer/developer-routes.test.tsx',
      'apps/web/src/components/developer/developer-portal-view.test.tsx',
    ],
    markers: ['developer', 'admin', 'customer'],
  },
  {
    id: 'provider_submission',
    label: 'Provider submission workflow evidence',
    paths: [
      'apps/api/src/developer/provider-submission-service.ts',
      'apps/api/src/__tests__/developer-provider-submission-route.test.ts',
      'apps/api/src/__tests__/admin-provider-submission-route.test.ts',
      'packages/db/src/__tests__/provider-submission-repository.test.ts',
    ],
    markers: ['provider-submissions', 'draft', 'review'],
  },
  {
    id: 'mcp_server_endpoint_submission',
    label: 'MCP server and endpoint submission evidence',
    paths: [
      'apps/api/src/developer/mcp-server-submission-service.ts',
      'apps/api/src/__tests__/developer-mcp-server-submission-route.test.ts',
      'apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts',
      'packages/db/src/__tests__/mcp-server-submission-repository.test.ts',
    ],
    markers: ['mcp-server-submissions', 'endpoint', 'production'],
  },
  {
    id: 'endpoint_validation',
    label: 'Endpoint validation job evidence',
    paths: [
      'apps/api/src/developer/mcp-endpoint-validation-service.ts',
      'apps/api/src/developer/mcp-endpoint-validation-worker.ts',
      'apps/api/src/developer/mcp-endpoint-validation-queue.ts',
      'apps/api/src/__tests__/developer-mcp-endpoint-validation-route.test.ts',
      'apps/api/src/__tests__/mcp-endpoint-validation-worker.test.ts',
      'packages/db/src/__tests__/mcp-endpoint-validation-repository.test.ts',
    ],
    markers: ['validation', 'tools/list', 'initialize'],
  },
  {
    id: 'tool_preview_handoff',
    label: 'Tool preview and review handoff evidence',
    paths: [
      'apps/api/src/developer/mcp-tool-preview-service.ts',
      'apps/api/src/developer/mcp-tool-preview-sanitizer.ts',
      'apps/api/src/developer/__tests__/mcp-tool-preview-sanitizer.test.ts',
      'apps/api/src/__tests__/developer-mcp-tool-preview-route.test.ts',
      'apps/api/src/__tests__/admin-mcp-tool-preview-route.test.ts',
      'apps/api/src/admin/admin-mcp-tool-preview-import-service.ts',
      'packages/db/src/__tests__/mcp-tool-preview-repository.test.ts',
    ],
    markers: ['tool-preview', 'masked', 'import'],
  },
  {
    id: 'review_approval_control',
    label: 'MCP Nexus review and approval control evidence',
    paths: [
      'apps/api/src/admin/admin-provider-submission-review-service.ts',
      'apps/api/src/admin/admin-mcp-server-submission-review-service.ts',
      'apps/api/src/__tests__/admin-provider-submission-route.test.ts',
      'apps/api/src/__tests__/admin-mcp-server-submission-route.test.ts',
      'docs/superpowers/plans/2026-05-11-phase-4-implementation-roadmap.md',
    ],
    markers: ['approve', 'changes_requested', 'security'],
  },
  {
    id: 'provider_docs_sandbox',
    label: 'Provider documentation and sandbox evidence',
    paths: [
      'apps/docs/src/content/docs/connectors/provider-onboarding.mdoc',
      'apps/docs/src/content/docs/connectors/sandbox-validation.mdoc',
      'apps/docs/src/content/docs/connectors/submission-checklist.mdoc',
      'docs/superpowers/plans/2026-05-15-slice-42-provider-documentation-and-sandbox-guide.md',
    ],
    markers: ['provider onboarding', 'sandbox', 'production no-auth'],
  },
  {
    id: 'audit_masking',
    label: 'Audit and masking evidence',
    paths: [
      'packages/audit/src/audit-schemas.ts',
      'packages/audit/src/audit-read-schemas.ts',
      'packages/audit/src/sensitive-metadata.ts',
      'packages/audit/src/__tests__/audit-schemas.test.ts',
      'packages/router/src/__tests__/masking.test.ts',
      'apps/api/src/developer/mcp-tool-preview-sanitizer.ts',
    ],
    markers: ['sensitive', 'masked', 'audit'],
  },
  {
    id: 'docs_openapi',
    label: 'Docs and OpenAPI evidence',
    paths: [
      'apps/docs/static/openapi/mcp-nexus-api.json',
      'apps/docs/src/lib/docs-routes.json',
      'apps/docs/src/content/docs/changelog/overview.mdoc',
      'apps/docs/src/content/docs/changelog/phase-4-developer-release-gate.mdoc',
      'apps/docs/src/content/docs/connectors/provider-onboarding.mdoc',
      'apps/docs/src/content/docs/connectors/sandbox-validation.mdoc',
      'docs/product/2026-05-05-mcp-nexus-phase-tracker.md',
    ],
    markers: ['openapi', 'developer', 'validation'],
  },
];

const allowedStatuses = new Set(['pass', 'blocked', 'unsafe', 'pending']);
const groupStatuses = new Set(['pass', 'blocked', 'unsafe']);
const sensitiveKeyPattern =
  /^(?:token|access[-_]?token|refresh[-_]?token|provider[-_]?token|client[-_]?secret|secret|cookie|password|authorization|authorization[-_]?code|auth[-_]?code|callback[-_]?state|session|session[-_]?id|api[-_]?key|database[-_]?url|redis[-_]?url|private[-_]?key|credential|credential[-_]?ref|raw[-_]?provider[-_]?response|provider[-_]?response[-_]?body)$/iu;
const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|basic\s+[A-Za-z0-9+/=]+|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|client_secret=|refresh_token=|access_token=|provider_token=|api_key=|password=|session=|state=|code=|authorization:\s*bearer|provider response body|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*)/iu;

/**
 * Builds a deterministic, sanitized Phase 4 developer release-gate report.
 */
export function buildPhase4DeveloperReleaseReport({
  now = () => new Date(),
  evidenceGroups,
  commandChecks = defaultPhase4DeveloperCommandChecks,
} = {}) {
  const normalizedGroups = normalizeEvidenceGroups(evidenceGroups ?? []);
  const normalizedCommandChecks = normalizeChecks(commandChecks ?? [], {
    checkType: 'Phase 4 command check',
    allowed: allowedStatuses,
  });
  const requiredSet = new Set(requiredPhase4DeveloperReleaseEvidenceIds);
  const groupIds = new Set(normalizedGroups.map((group) => group.id));
  const missingRequiredGroups = requiredPhase4DeveloperReleaseEvidenceIds.filter(
    (id) => !groupIds.has(id),
  );
  const unexpectedGroups = normalizedGroups
    .map((group) => group.id)
    .filter((id) => !requiredSet.has(id));

  assertNoSensitivePhase4DeveloperReleaseEvidence({
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const generatedAt = now().toISOString();
  const groupsComplete =
    missingRequiredGroups.length === 0 &&
    unexpectedGroups.length === 0 &&
    normalizedGroups.every((group) => group.status === 'pass');
  const commandStatus = normalizedCommandChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : normalizedCommandChecks.some((check) => check.status === 'blocked')
      ? 'blocked'
      : normalizedCommandChecks.some((check) => check.status === 'unsafe')
        ? 'unsafe'
        : 'pending';
  const status = groupsComplete ? 'pass' : 'blocked';
  const markdown = renderMarkdown({
    generatedAt,
    status,
    commandStatus,
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const report = {
    generatedAt,
    status,
    commandStatus,
    evidenceGroups: normalizedGroups,
    commandChecks: normalizedCommandChecks,
    missingRequiredGroups,
    unexpectedGroups,
    markdown,
  };

  assertNoSensitivePhase4DeveloperReleaseEvidence(report);
  return report;
}

/**
 * Throws when Phase 4 release evidence contains sensitive material.
 */
export function assertNoSensitivePhase4DeveloperReleaseEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) {
      return;
    }

    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current)) {
        throw new Error(safePhase4DeveloperReleaseErrorMessage);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') {
      return;
    }

    if (typeof current !== 'object') {
      throw new Error(safePhase4DeveloperReleaseErrorMessage);
    }

    if (seen.has(current)) {
      return;
    }
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) {
        visit(entry);
      }
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (sensitiveKeyPattern.test(key)) {
        throw new Error(safePhase4DeveloperReleaseErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

/**
 * Formats CLI errors without echoing any unsafe value that triggered validation.
 */
export function formatSafePhase4DeveloperReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (sensitiveValuePattern.test(message) || sensitiveKeyPattern.test(message)) {
    return safePhase4DeveloperReleaseErrorMessage;
  }

  return message;
}

/**
 * Runs the local Phase 4 developer release-gate report and writes sanitized Markdown.
 */
export async function runPhase4DeveloperReleaseReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase4DeveloperReleaseOutputPath,
  commandChecks = defaultPhase4DeveloperCommandChecks,
  sourceManifest = defaultPhase4DeveloperSourceManifest,
  now = () =>
    new Date(
      process.env.PHASE4_DEVELOPER_RELEASE_GENERATED_AT ??
        defaultPhase4DeveloperReleaseGeneratedAt,
    ),
} = {}) {
  const evidenceGroups = await buildEvidenceGroupsFromSourceManifest({
    fileSystem,
    sourceRoot,
    sourceManifest,
  });
  const report = buildPhase4DeveloperReleaseReport({
    now,
    evidenceGroups,
    commandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 4 developer release evidence written to ${outputPath}`);
  return report;
}

async function buildEvidenceGroupsFromSourceManifest({
  fileSystem,
  sourceRoot,
  sourceManifest,
}) {
  const seenIds = new Set();
  const groups = [];

  for (const entry of sourceManifest) {
    const id = normalizeRequiredString(entry?.id, 'source manifest id');
    const label = normalizeRequiredString(entry?.label, `${id} label`);
    const paths = normalizeStringArray(entry?.paths, `${id} paths`);
    const markers = normalizeStringArray(entry?.markers, `${id} markers`);

    if (seenIds.has(id)) {
      throw new Error(`Duplicate source manifest group: ${id}`);
    }
    seenIds.add(id);

    const fileChecks = [];
    const markerChecks = [];
    const combinedSource = [];

    for (const relativePath of paths) {
      const resolvedPath = path.resolve(sourceRoot, relativePath);
      try {
        const content = await fileSystem.readFile(resolvedPath, 'utf8');
        combinedSource.push(String(content).toLocaleLowerCase());
        fileChecks.push({
          id: `${id}_${slugForId(relativePath)}_file`,
          label: `${relativePath} exists`,
          status: 'pass',
          evidence: `${relativePath} source artifact present`,
        });
      } catch {
        fileChecks.push({
          id: `${id}_${slugForId(relativePath)}_file`,
          label: `${relativePath} exists`,
          status: 'blocked',
          evidence: `${relativePath} source artifact missing`,
        });
      }
    }

    const combinedText = combinedSource.join('\n');

    for (const marker of markers) {
      const markerFound = combinedText.includes(marker.toLocaleLowerCase());
      markerChecks.push({
        id: `${id}_${slugForId(marker)}_marker`,
        label: `${id} marker ${marker}`,
        status: markerFound ? 'pass' : 'blocked',
        evidence: markerFound
          ? `${id} marker present: ${marker}`
          : `${id} marker missing: ${marker}`,
      });
    }

    const checks = [...fileChecks, ...markerChecks];
    groups.push({
      id,
      label,
      status: checks.every((check) => check.status === 'pass') ? 'pass' : 'blocked',
      evidence: `${paths.length} source artifact(s) checked; markers required: ${markers.join(
        ', ',
      )}`,
      checks,
    });
  }

  return groups;
}

function normalizeEvidenceGroups(evidenceGroups) {
  if (!Array.isArray(evidenceGroups)) {
    throw new Error('Phase 4 evidence groups must be an array.');
  }

  const seen = new Set();
  return evidenceGroups.map((group) => {
    const id = normalizeRequiredString(group?.id, 'evidence group id');

    if (seen.has(id)) {
      throw new Error(`Duplicate evidence group: ${id}`);
    }
    seen.add(id);

    const status = normalizeStatus(group?.status, groupStatuses, `evidence group ${id}`);
    const checks = normalizeChecks(group?.checks ?? [], {
      checkType: `evidence group ${id} check`,
      allowed: groupStatuses,
    });

    return {
      id,
      label: normalizeRequiredString(group?.label, `evidence group ${id} label`),
      status,
      evidence: normalizeRequiredString(group?.evidence, `evidence group ${id} evidence`),
      checks,
    };
  });
}

function normalizeChecks(checks, { checkType, allowed }) {
  if (!Array.isArray(checks)) {
    throw new Error(`${checkType} entries must be an array.`);
  }

  const seen = new Set();
  return checks.map((check) => {
    const id = normalizeRequiredString(check?.id, `${checkType} id`);

    if (seen.has(id)) {
      throw new Error(`Duplicate ${checkType} id: ${id}`);
    }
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

function normalizeStatus(value, allowed, fieldName) {
  const status = normalizeRequiredString(value, `${fieldName} status`);

  if (!allowed.has(status)) {
    throw new Error(`${fieldName} status must be one of ${[...allowed].join(', ')}.`);
  }

  return status;
}

function renderMarkdown({
  generatedAt,
  status,
  commandStatus,
  evidenceGroups,
  commandChecks,
  missingRequiredGroups,
  unexpectedGroups,
}) {
  const lines = [
    '# Phase 4 Developer Release Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Phase 4 developer release status: ${status}`,
    `Phase 4 command evidence status: ${commandStatus}`,
    '',
  ];

  if (missingRequiredGroups.length > 0) {
    lines.push(`Missing required evidence groups: ${missingRequiredGroups.join(', ')}`, '');
  }

  if (unexpectedGroups.length > 0) {
    lines.push(`Unexpected evidence groups: ${unexpectedGroups.join(', ')}`, '');
  }

  lines.push(
    '## Required Evidence Groups',
    '',
    '| Group | Status | Evidence |',
    '| --- | --- | --- |',
  );

  for (const group of evidenceGroups) {
    lines.push(
      `| ${escapeMarkdownTableCell(group.id)} | ${escapeMarkdownTableCell(
        group.status,
      )} | ${escapeMarkdownTableCell(group.evidence)} |`,
    );
  }

  lines.push('', '## Group Check Details', '');

  for (const group of evidenceGroups) {
    lines.push(`### ${group.label}`, '');

    if (group.checks.length === 0) {
      lines.push('- No child checks were supplied.', '');
      continue;
    }

    for (const check of group.checks) {
      lines.push(`- ${check.status}: ${check.label} - ${check.evidence}`);
    }

    lines.push('');
  }

  lines.push(
    '## Command Evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
  );

  for (const check of commandChecks) {
    lines.push(
      `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
        check.status,
      )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    );
  }

  lines.push(
    '',
    '## Evidence Boundary',
    '',
    'This report is generated from committed Phase 4 source, tests, docs, generated OpenAPI output, and local smoke-report boundaries. It does not require live provider credentials, running services, or production infrastructure.',
    '',
    'The gate proves local and lower-environment readiness for controlled external developer onboarding. External provider developers still cannot approve provider submissions, promote production endpoints, enable runtime tools, or bypass MCP Nexus admin/security review.',
    '',
    'Live provider validation, production allow-listing, managed secret storage, SIEM or PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    'Do not include provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments in this evidence file.',
    '',
  );

  return lines.join('\n');
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\|/gu, '\\|').replace(/\r?\n/gu, '<br>');
}

function slugForId(value) {
  return String(value)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .slice(0, 80);
}

const isCli =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  runPhase4DeveloperReleaseReport()
    .then((report) => {
      if (report.status !== 'pass') {
        console.error(
          'Phase 4 developer release status is blocked. Check sanitized evidence artifact.',
        );
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase4DeveloperReleaseError(error));
      process.exitCode = 1;
    });
}
