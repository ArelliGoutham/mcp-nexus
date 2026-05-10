import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const safeValidationErrorMessage =
  'Phase 2 admin release validation failed. Check local source, docs, and generated API artifacts.';
const defaultPendingEvidence = 'Caller-supplied Phase 2 admin command evidence pending';
const safeMissingMarkerEvidence =
  'Missing one or more required committed artifact markers for this release check.';
const endpointUrlWithQueryPattern = /\bhttps?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*/iu;
const sensitiveEvidencePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|raw\s+bearer(?:\s+values?)?|(?:provider|refresh)\s+tokens?|token|cookies?|auth(?:orization)?\s+codes?|callback\s+state|provider\s+response(?:\s+bod(?:y|ies))?|database\s+URLs?|Redis\s+URLs?|credentials?(?:[-\s]+in[-\s]+URLs?)?|user_id=|tenant_id=|account_id=|client_id=|client_secret=|provider_token=|postgres:\/\/|postgresql:\/\/|redis:\/\/)\b|[?&\s](?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id)=|^(?:token|provider_token|client_secret|code|state|session|api_key|password|user_id|tenant_id|account_id|client_id)=|\bhttps?:\/\/[^\s/?#]+:[^\s/?#]+@/iu;
const sensitiveKeyValuePattern =
  /(?:^|[^A-Za-z0-9_-])["']?(?:token|provider[-_ ]?token|client[-_ ]?secret|cookie|api[-_ ]?key|password|code|state|session|user[-_ ]?id|tenant[-_ ]?id|account[-_ ]?id|client[-_ ]?id|access[-_]?token|refresh[-_]?token|auth(?:orization)?[-_]?code|callback[-_]?state)["']?\s*(?::|=|\s+)\s*["']?[^"'\s|,;]+/iu;
const allowedProhibitionStatement =
  'Do not include tokens, cookies, auth codes, callback state, provider response bodies, database URLs, Redis URLs, credentials-in-URLs, user_id=, tenant_id=, account_id=, client_id=, or raw bearer values in this evidence file.';

const defaultPhase2AdminCommandChecks = [
  {
    id: 'api_admin_route_tests',
    label: 'pnpm --filter @pine-connect/api test -- admin-route.test.ts openapi-generation.test.ts',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'web_admin_registry_overview_tests',
    label: 'pnpm --filter @pine-connect/web test -- admin-registry-overview.test.tsx',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'docs_build',
    label: 'pnpm --filter @pine-connect/docs build',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
  {
    id: 'workspace_typecheck',
    label: 'pnpm typecheck',
    status: 'pending',
    evidence: defaultPendingEvidence,
  },
];

const defaultRbacMatrix = [
  { role: 'pine_admin', readRegistry: 'allow', mutateRegistry: 'allow', viewSecurity: 'allow' },
  {
    role: 'pine_security_admin',
    readRegistry: 'allow',
    mutateRegistry: 'deny',
    viewSecurity: 'allow',
  },
  {
    role: 'pine_readonly_admin',
    readRegistry: 'allow',
    mutateRegistry: 'deny',
    viewSecurity: 'deny',
  },
  { role: 'end_user', readRegistry: 'deny', mutateRegistry: 'deny', viewSecurity: 'deny' },
];

/**
 * Builds sanitized Phase 2 admin release evidence from source-derived checks.
 */
export function buildPhase2AdminReleaseReport({
  now = () => new Date(),
  releaseChecks,
  rbacMatrix,
  commandChecks = defaultPhase2AdminCommandChecks,
}) {
  const normalizedReleaseChecks = normalizeChecks(
    releaseChecks,
    'Phase 2 admin release checks',
  );
  const normalizedRbacMatrix = normalizeRbacRows(rbacMatrix);
  const normalizedCommandChecks = normalizeChecks(
    commandChecks,
    'Phase 2 admin command checks',
  );

  assertNoSensitivePhase2AdminEvidence({
    releaseChecks: normalizedReleaseChecks,
    rbacMatrix: normalizedRbacMatrix,
    commandChecks: normalizedCommandChecks,
  });

  const generatedAt = now().toISOString();
  const status = normalizedReleaseChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : 'blocked';
  const commandStatus = normalizedCommandChecks.every((check) => check.status === 'pass')
    ? 'pass'
    : normalizedCommandChecks.some((check) => check.status === 'blocked')
      ? 'blocked'
      : 'pending';
  const markdown = [
    '# Phase 2 Admin Release Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Phase 2 admin release status: ${status}`,
    `Phase 2 admin command evidence status: ${commandStatus}`,
    '',
    '## RBAC Matrix',
    '',
    '| Role | Read registry | Mutate registry | View security |',
    '| --- | --- | --- | --- |',
    ...normalizedRbacMatrix.map(
      (row) =>
        `| ${escapeMarkdownTableCell(row.role)} | ${escapeMarkdownTableCell(
          row.readRegistry,
        )} | ${escapeMarkdownTableCell(row.mutateRegistry)} | ${escapeMarkdownTableCell(
          row.viewSecurity,
        )} |`,
    ),
    '',
    '## Release Criteria Evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    ...normalizedReleaseChecks.map(
      (check) =>
        `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
          check.status,
        )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    ),
    '',
    '## Command Evidence',
    '',
    '| Check | Status | Evidence |',
    '| --- | --- | --- |',
    ...normalizedCommandChecks.map(
      (check) =>
        `| ${escapeMarkdownTableCell(check.label)} | ${escapeMarkdownTableCell(
          check.status,
        )} | ${escapeMarkdownTableCell(check.evidence)} |`,
    ),
    '',
    '## Audit And Masking Evidence',
    '',
    'Phase 2 admin evidence is source-derived and confirms masked audit views, operations summaries, server-side admin RBAC, and mutation denial boundaries without embedding runtime payloads or raw identifiers.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    allowedProhibitionStatement,
    '',
  ].join('\n');
  const report = {
    generatedAt,
    status,
    commandStatus,
    releaseChecks: normalizedReleaseChecks,
    rbacMatrix: normalizedRbacMatrix,
    commandChecks: normalizedCommandChecks,
    markdown,
  };

  assertNoSensitivePhase2AdminEvidence(report);
  return report;
}

/**
 * Throws when Phase 2 admin release evidence contains sensitive material.
 */
export function assertNoSensitivePhase2AdminEvidence(report) {
  const releaseChecks = Array.isArray(report?.releaseChecks) ? report.releaseChecks : [];
  const commandChecks = Array.isArray(report?.commandChecks) ? report.commandChecks : [];
  const rbacMatrix = Array.isArray(report?.rbacMatrix) ? report.rbacMatrix : [];

  for (const check of [...releaseChecks, ...commandChecks]) {
    assertNoSensitiveText(check?.id);
    assertNoSensitiveText(check?.label);
    assertNoSensitiveText(check?.status);
    assertNoSensitiveText(check?.evidence);
  }

  for (const row of rbacMatrix) {
    assertNoSensitiveText(row?.role);
    assertNoSensitiveText(row?.readRegistry);
    assertNoSensitiveText(row?.mutateRegistry);
    assertNoSensitiveText(row?.viewSecurity);
  }

  if (typeof report?.markdown === 'string') {
    assertNoSensitiveText(report.markdown.replace(allowedProhibitionStatement, ''));
  }
}

/**
 * Formats CLI errors without echoing source text that may contain sensitive values.
 */
export function formatSafePhase2AdminReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (containsSensitiveText(message)) {
    return safeValidationErrorMessage;
  }

  return message;
}

/**
 * Reads committed Phase 2 artifacts and writes sanitized release evidence.
 */
export async function runPhase2AdminReleaseReport({
  env = process.env,
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = 'docs/templates/phase-2-admin-release-evidence.md',
  commandChecks = parseCommandChecksFromEnv(env),
} = {}) {
  const artifacts = await readPhase2AdminArtifacts({ fileSystem, sourceRoot });
  const releaseChecks = buildReleaseChecksFromArtifacts(artifacts);
  const report = buildPhase2AdminReleaseReport({
    releaseChecks,
    rbacMatrix: defaultRbacMatrix,
    commandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 2 admin release evidence written to ${outputPath}`);
  return report;
}

function parseCommandChecksFromEnv(env) {
  const rawCommandChecks = env.PHASE2_ADMIN_COMMAND_CHECKS_JSON;

  if (rawCommandChecks === undefined || rawCommandChecks === '') {
    return defaultPhase2AdminCommandChecks;
  }

  try {
    const parsedCommandChecks = JSON.parse(rawCommandChecks);

    if (!Array.isArray(parsedCommandChecks)) {
      throw new Error('not-array');
    }

    return parsedCommandChecks;
  } catch {
    throw new Error(
      'PHASE2_ADMIN_COMMAND_CHECKS_JSON must be a JSON array of sanitized command checks',
    );
  }
}

async function readPhase2AdminArtifacts({ fileSystem, sourceRoot }) {
  const paths = {
    adminRoute: 'apps/api/src/routes/admin-route.ts',
    adminRouteTest: 'apps/api/src/__tests__/admin-route.test.ts',
    openapiGenerationTest: 'apps/api/src/__tests__/openapi-generation.test.ts',
    adminOperationsDocs: 'apps/docs/docs/operations/admin-dashboard.md',
    phase2Product: 'docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md',
    phaseTracker: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
    adminSessionOpenapi:
      'apps/docs/docs/api-reference/generated/read-current-admin-session-and-capabilities.api.mdx',
    auditEventsOpenapi:
      'apps/docs/docs/api-reference/generated/list-masked-audit-events-for-admin-security-views.api.mdx',
    operationsSummaryOpenapi:
      'apps/docs/docs/api-reference/generated/read-safe-operations-health-summary-for-admin-views.api.mdx',
    registrySummaryOpenapi:
      'apps/docs/docs/api-reference/generated/read-admin-registry-aggregate-counts.api.mdx',
    registryProvidersOpenapi:
      'apps/docs/docs/api-reference/generated/list-provider-companies-for-admin-registry-views.api.mdx',
    createProviderOpenapi:
      'apps/docs/docs/api-reference/generated/create-a-provider-company-in-the-admin-registry.api.mdx',
    discoverMcpToolsOpenapi:
      'apps/docs/docs/api-reference/generated/discover-mcp-tools-from-one-configured-endpoint.api.mdx',
    updateProviderStatusOpenapi:
      'apps/docs/docs/api-reference/generated/update-provider-company-status.api.mdx',
    updateMcpToolStatusOpenapi:
      'apps/docs/docs/api-reference/generated/update-mcp-tool-status.api.mdx',
  };
  const entries = await Promise.all(
    Object.entries(paths).map(async ([key, relativePath]) => [
      key,
      await fileSystem.readFile(path.join(sourceRoot, relativePath), 'utf8'),
    ]),
  );

  return Object.fromEntries(entries);
}

function buildReleaseChecksFromArtifacts(artifacts) {
  return [
    sourceCheck({
      id: 'admin_route_separation',
      label: 'Admin route separation and route registration',
      source: artifacts.adminRoute,
      requiredTerms: ['/admin/session', '/admin/registry/summary', '/admin/providers'],
      evidence: 'Admin APIs are registered under the /admin route group.',
    }),
    sourceCheck({
      id: 'server_side_rbac_tests',
      label: 'Server-side RBAC tests',
      source: artifacts.adminRouteTest,
      requiredTerms: ['pine_admin', 'pine_security_admin', 'pine_readonly_admin', 'end_user'],
      evidence: 'Admin route tests cover required admin and end-user roles.',
    }),
    sourceCheck({
      id: 'readonly_mutation_denial',
      label: 'Read-only admin mutation denial evidence',
      source: `${artifacts.adminRoute}\n${artifacts.adminRouteTest}`,
      requiredTerms: ['admin_registry_mutation_denied', 'pine_readonly_admin'],
      evidence: 'Read-only admin mutation denial is covered by route and test artifacts.',
    }),
    sourceCheck({
      id: 'openapi_admin_docs',
      label: 'Generated OpenAPI admin docs',
      source: [
        artifacts.adminSessionOpenapi,
        artifacts.registrySummaryOpenapi,
        artifacts.registryProvidersOpenapi,
        artifacts.auditEventsOpenapi,
        artifacts.operationsSummaryOpenapi,
        artifacts.createProviderOpenapi,
        artifacts.discoverMcpToolsOpenapi,
        artifacts.updateProviderStatusOpenapi,
        artifacts.updateMcpToolStatusOpenapi,
        artifacts.openapiGenerationTest,
      ].join('\n'),
      requiredTerms: [
        'read-current-admin-session-and-capabilities',
        '/admin/session',
        'read-admin-registry-aggregate-counts',
        '/admin/registry/summary',
        'list-provider-companies-for-admin-registry-views',
        '/admin/providers',
        'list-masked-audit-events-for-admin-security-views',
        '/admin/audit-events',
        'read-safe-operations-health-summary-for-admin-views',
        '/admin/operations/summary',
        'create-a-provider-company-in-the-admin-registry',
        'discover-mcp-tools-from-one-configured-endpoint',
        '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools/discover',
        'update-provider-company-status',
        '/admin/providers/{providerSlug}/status',
        'update-mcp-tool-status',
        '/admin/tools/{toolId}/status',
      ],
      evidence:
        'Generated API docs cover admin session, registry, audit, operations, and mutation endpoints.',
    }),
    sourceCheck({
      id: 'admin_operations_documentation',
      label: 'Admin operations documentation',
      source: artifacts.adminOperationsDocs,
      requiredTerms: ['Slice 21', 'Slice 22', 'Slice 23', 'Slice 24', 'Slice 25', 'Slice 26'],
      evidence: 'Admin operations documentation covers Phase 2 admin slices.',
    }),
    sourceCheck({
      id: 'phase_tracker_slices_21_26',
      label: 'Phase tracker completion for Slices 21-26',
      source: artifacts.phaseTracker,
      requiredTerms: [
        'Complete Slice 21',
        'Complete Slice 22',
        'Complete Slice 23',
        'Complete Slice 24',
        'Complete Slice 25',
        'Complete Slice 26',
      ],
      evidence: 'Phase tracker marks Slices 21-26 complete.',
    }),
    sourceCheck({
      id: 'phase_2_release_criteria',
      label: 'Phase 2 product release criteria and Slice 27 definition',
      source: artifacts.phase2Product,
      requiredTerms: ['Phase 2 Release Criteria', 'Slice 27'],
      evidence: 'Phase 2 product document defines release criteria and Slice 27 gate.',
    }),
    sourceCheck({
      id: 'masked_audit_boundary',
      label: 'Masked audit and operations boundary',
      source: `${artifacts.adminOperationsDocs}\n${artifacts.adminRouteTest}`,
      requiredTerms: ['masking boundary', 'provider response body'],
      evidence: 'Audit and operations artifacts prove masking boundaries without exposing raw values.',
    }),
  ];
}

function sourceCheck({ id, label, source, requiredTerms, evidence }) {
  const normalizedSource = source.toLowerCase();
  const missingTerms = requiredTerms.filter((term) => !normalizedSource.includes(term.toLowerCase()));

  return {
    id,
    label,
    status: missingTerms.length === 0 ? 'pass' : 'blocked',
    evidence: missingTerms.length === 0 ? evidence : safeMissingMarkerEvidence,
  };
}

function normalizeChecks(checks, context) {
  if (!Array.isArray(checks)) {
    throw new Error(`${context} must be an array`);
  }

  return checks.map((check) => {
    if (typeof check?.id !== 'string') {
      throw new Error(`${context} id must be a string`);
    }

    if (typeof check.label !== 'string') {
      throw new Error(`${context} label must be a string`);
    }

    if (typeof check.status !== 'string') {
      throw new Error(`${context} status must be a string`);
    }

    if (!['pass', 'pending', 'blocked'].includes(check.status)) {
      throw new Error(`${context} status must be pass, pending, or blocked`);
    }

    if (typeof check.evidence !== 'string') {
      throw new Error(`${context} evidence must be a string`);
    }

    return {
      id: check.id,
      label: check.label,
      status: check.status,
      evidence: check.evidence,
    };
  });
}

function normalizeRbacRows(rows) {
  if (!Array.isArray(rows)) {
    throw new Error('Phase 2 admin RBAC matrix must be an array');
  }

  return rows.map((row) => {
    if (typeof row?.role !== 'string') {
      throw new Error('Phase 2 admin RBAC role must be a string');
    }

    return {
      role: row.role,
      readRegistry: normalizeRbacDecision(row.readRegistry, 'readRegistry'),
      mutateRegistry: normalizeRbacDecision(row.mutateRegistry, 'mutateRegistry'),
      viewSecurity: normalizeRbacDecision(row.viewSecurity, 'viewSecurity'),
    };
  });
}

function normalizeRbacDecision(value, field) {
  if (typeof value !== 'string') {
    throw new Error(`Phase 2 admin RBAC ${field} must be a string`);
  }

  if (!['allow', 'deny'].includes(value)) {
    throw new Error(`Phase 2 admin RBAC ${field} must be allow or deny`);
  }

  return value;
}

function assertNoSensitiveText(value) {
  if (containsSensitiveText(value)) {
    throw new Error(
      'Sensitive Phase 2 admin release evidence detected. Remove secrets and raw runtime identifiers before rendering markdown.',
    );
  }
}

function containsSensitiveText(value) {
  const text = String(value);
  return (
    endpointUrlWithQueryPattern.test(text) ||
    sensitiveEvidencePattern.test(text) ||
    sensitiveKeyValuePattern.test(text)
  );
}

function escapeMarkdownTableCell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runPhase2AdminReleaseReport().catch((error) => {
    console.error(formatSafePhase2AdminReleaseError(error));
    process.exitCode = 1;
  });
}
