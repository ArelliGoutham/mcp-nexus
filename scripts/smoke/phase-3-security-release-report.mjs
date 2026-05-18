import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const requiredPhase3SecurityEvidenceIds = [
  'kms_vault',
  'token_lifecycle',
  'production_guardrails',
  'runtime_safety',
  'immutable_audit',
  'alerting',
  'high_risk_confirmation',
  'masking',
  'docs_openapi',
];

export const defaultPhase3SecurityCommandChecks = [
  {
    id: 'phase3_guardrails',
    label: 'pnpm smoke:phase3:guardrails',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_runtime_safety',
    label: 'pnpm smoke:phase3:runtime-safety',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_audit_alerting',
    label: 'pnpm smoke:phase3:audit-alerting',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'phase3_high_risk_confirmation',
    label: 'pnpm smoke:phase3:high-risk-confirmation',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
  {
    id: 'docs_build',
    label: 'pnpm --filter @pine-connect/docs build',
    status: 'pending',
    evidence: 'Operator has not supplied sanitized command evidence for this release gate run.',
  },
];

export const defaultPhase3SecurityReleaseOutputPath =
  'docs/templates/phase-3-security-release-evidence.md';

export const safePhase3SecurityReleaseErrorMessage =
  'Phase 3 security release validation failed. Check sanitized local evidence.';

export const defaultPhase3SecuritySourceManifest = [
  {
    id: 'kms_vault',
    label: 'KMS vault encryption evidence',
    paths: [
      'packages/vault/src/fake-kms-token-cipher.ts',
      'packages/vault/src/vault-token-service.ts',
      'packages/config/src/config-schema.ts',
      'packages/config/src/__tests__/config-schema.test.ts',
      'docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md',
    ],
    markers: ['kms', 'key', 'vault', 'production'],
  },
  {
    id: 'token_lifecycle',
    label: 'Provider token lifecycle evidence',
    paths: [
      'apps/api/src/provider-oauth/provider-token-refresh-service.ts',
      'apps/api/src/provider-oauth/provider-token-revoke-service.ts',
      'packages/vault/src/vault-token-service.ts',
      'apps/api/src/__tests__/provider-token-refresh-service.test.ts',
      'apps/api/src/__tests__/provider-token-revoke-service.test.ts',
      'packages/vault/src/__tests__/vault-token-service.test.ts',
    ],
    markers: ['refresh', 'revoke', 'disconnect', 'reconnect'],
  },
  {
    id: 'production_guardrails',
    label: 'Production no-auth guardrail evidence',
    paths: [
      'scripts/smoke/phase-3-production-guardrails-report.mjs',
      'scripts/smoke/phase-3-production-guardrails-report.test.mjs',
      'docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md',
    ],
    markers: ['production', 'no-auth', 'guardrail'],
  },
  {
    id: 'runtime_safety',
    label: 'Rate limit and kill switch evidence',
    paths: [
      'scripts/smoke/phase-3-runtime-safety-report.mjs',
      'scripts/smoke/phase-3-runtime-safety-report.test.mjs',
      'packages/security/src/runtime-safety-policy-service.ts',
      'packages/router/src/runtime-router-service.ts',
    ],
    markers: ['rate', 'kill', 'deny'],
  },
  {
    id: 'immutable_audit',
    label: 'Immutable audit evidence',
    paths: [
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.test.mjs',
      'packages/audit/src/immutable-audit-sink.ts',
      'packages/audit/src/__tests__/immutable-audit-sink.test.ts',
    ],
    markers: ['hash', 'chain', 'immutable'],
  },
  {
    id: 'alerting',
    label: 'Security alerting evidence',
    paths: [
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.test.mjs',
      'packages/audit/src/alert-sink.ts',
      'packages/audit/src/__tests__/alert-sink.test.ts',
    ],
    markers: ['alert', 'security', 'sink'],
  },
  {
    id: 'high_risk_confirmation',
    label: 'High-risk tool confirmation evidence',
    paths: [
      'scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
      'scripts/smoke/phase-3-high-risk-confirmation-report.test.mjs',
      'packages/security/src/high-risk-confirmation-service.ts',
      'apps/web/src/components/high-risk-confirmation-view.tsx',
    ],
    markers: ['confirmation', 'high', 'risk'],
  },
  {
    id: 'masking',
    label: 'Masking and sensitive evidence rejection',
    paths: [
      'scripts/smoke/phase-2-admin-release-report.mjs',
      'scripts/smoke/phase-3-production-guardrails-report.mjs',
      'scripts/smoke/phase-3-runtime-safety-report.mjs',
      'scripts/smoke/phase-3-audit-alerting-report.mjs',
      'scripts/smoke/phase-3-high-risk-confirmation-report.mjs',
    ],
    markers: ['sensitive', 'masked', 'token'],
  },
  {
    id: 'docs_openapi',
    label: 'Docs and OpenAPI evidence',
    paths: [
      'apps/docs/static/openapi/pine-connect-api.json',
      'apps/docs/src/lib/docs-routes.json',
      'apps/docs/src/content/docs/changelog/overview.mdoc',
      'apps/docs/src/content/docs/changelog/phase-3-security-release-gate.mdoc',
      'docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md',
    ],
    markers: ['openapi', 'validation', 'phase'],
  },
];

const allowedStatuses = new Set(['pass', 'blocked', 'unsafe', 'pending']);
const groupStatuses = new Set(['pass', 'blocked', 'unsafe']);
const sensitiveKeyPattern =
  /^(?:token|access[-_]?token|refresh[-_]?token|provider[-_]?token|client[-_]?secret|secret|cookie|password|authorization[-_]?code|auth[-_]?code|callback[-_]?state|session|api[-_]?key|database[-_]?url|redis[-_]?url|kms[-_]?plaintext|kms[-_]?key[-_]?material|ciphertext|credential[-_]?ref|confirmation[-_]?hash|vault[-_]?record[-_]?id|tenant[-_]?id|account[-_]?id|user[-_]?id|client[-_]?id)$/iu;
const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|client_secret=|refresh_token=|access_token=|provider_token=|api_key=|password=|session=|state=|code=|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*)/iu;

/**
 * Builds a deterministic, sanitized Phase 3 release-gate report.
 */
export function buildPhase3SecurityReleaseReport({
  now = () => new Date(),
  evidenceGroups,
  commandChecks = defaultPhase3SecurityCommandChecks,
} = {}) {
  const normalizedGroups = normalizeEvidenceGroups(evidenceGroups ?? []);
  const normalizedCommandChecks = normalizeChecks(commandChecks ?? [], {
    checkType: 'Phase 3 command check',
    allowed: allowedStatuses,
  });
  const requiredSet = new Set(requiredPhase3SecurityEvidenceIds);
  const groupIds = new Set(normalizedGroups.map((group) => group.id));
  const missingRequiredGroups = requiredPhase3SecurityEvidenceIds.filter((id) => !groupIds.has(id));
  const unexpectedGroups = normalizedGroups
    .map((group) => group.id)
    .filter((id) => !requiredSet.has(id));

  assertNoSensitivePhase3SecurityReleaseEvidence({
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

  assertNoSensitivePhase3SecurityReleaseEvidence(report);
  return report;
}

/**
 * Throws when Phase 3 release evidence contains sensitive material.
 */
export function assertNoSensitivePhase3SecurityReleaseEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) {
      return;
    }

    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current)) {
        throw new Error(safePhase3SecurityReleaseErrorMessage);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') {
      return;
    }

    if (typeof current !== 'object') {
      throw new Error(safePhase3SecurityReleaseErrorMessage);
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
        throw new Error(safePhase3SecurityReleaseErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

/**
 * Formats CLI errors without echoing any unsafe value that triggered validation.
 */
export function formatSafePhase3SecurityReleaseError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (sensitiveValuePattern.test(message) || sensitiveKeyPattern.test(message)) {
    return safePhase3SecurityReleaseErrorMessage;
  }

  return message;
}

/**
 * Runs the local Phase 3 release-gate report and writes sanitized Markdown.
 */
export async function runPhase3SecurityReleaseReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase3SecurityReleaseOutputPath,
  commandChecks = defaultPhase3SecurityCommandChecks,
  sourceManifest = defaultPhase3SecuritySourceManifest,
  now = () => new Date(),
} = {}) {
  const evidenceGroups = await buildEvidenceGroupsFromSourceManifest({
    fileSystem,
    sourceRoot,
    sourceManifest,
  });
  const report = buildPhase3SecurityReleaseReport({
    now,
    evidenceGroups,
    commandChecks,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 3 security release evidence written to ${outputPath}`);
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
    throw new Error('Phase 3 evidence groups must be an array.');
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
    '# Phase 3 Security Release Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Phase 3 security release status: ${status}`,
    `Phase 3 command evidence status: ${commandStatus}`,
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
    'This report is generated from committed source, tests, docs, generated OpenAPI output, and local smoke-report boundaries. It does not require live provider credentials, running services, or production infrastructure.',
    '',
    'Live provider validation, managed cloud KMS configuration, object-lock storage, SIEM or PagerDuty routing, and production credential provisioning remain operator-owned deployment evidence.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    'Do not include provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, KMS plaintext, KMS key material, ciphertext payloads, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments in this evidence file.',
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
  runPhase3SecurityReleaseReport()
    .then((report) => {
      if (report.status !== 'pass') {
        console.error('Phase 3 security release status is blocked. Check sanitized evidence artifact.');
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase3SecurityReleaseError(error));
      process.exitCode = 1;
    });
}
