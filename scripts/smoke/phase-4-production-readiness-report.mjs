import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const requiredPhase4ProductionReadinessEvidenceIds = [
  'live_provider_validation',
  'production_allow_listing',
  'credential_provisioning',
  'managed_observability_routing',
  'rollout_rollback_evidence',
];

export const defaultPhase4ProductionReadinessOutputPath =
  'docs/templates/phase-4-production-readiness-evidence.md';

export const defaultPhase4ProductionReadinessGeneratedAt = '2026-05-15T00:00:00.000Z';

export const safePhase4ProductionReadinessErrorMessage =
  'Phase 4 production readiness validation failed. Check sanitized operator evidence.';

const statusValues = new Set(['pass', 'blocked', 'pending', 'unsafe']);
const sensitiveKeyPattern =
  /^(?:token|access[-_]?token|refresh[-_]?token|provider[-_]?token|client[-_]?secret|secret|cookie|password|authorization|authorization[-_]?code|auth[-_]?code|callback[-_]?state|session|session[-_]?id|api[-_]?key|database[-_]?url|redis[-_]?url|private[-_]?key|credential|credential[-_]?ref|endpoint[-_]?url|raw[-_]?provider[-_]?response|provider[-_]?response[-_]?body|raw[-_]?prompt|raw[-_]?tool[-_]?call[-_]?arguments)$/iu;
const sensitiveValuePattern =
  /\b(?:bearer\s+[A-Za-z0-9._~+/=-]+|basic\s+[A-Za-z0-9+/=]+|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|client_secret=|refresh_token=|access_token=|provider_token=|api_key=|password=|session=|state=|code=|authorization:\s*(?:bearer|basic)|provider response body|raw provider response|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*)/iu;

export function buildPhase4ProductionReadinessReport({
  now = () => new Date(),
  evidenceGroups,
} = {}) {
  const normalizedGroups = normalizeEvidenceGroups(
    evidenceGroups ?? defaultPendingEvidenceGroups(),
  );
  const requiredSet = new Set(requiredPhase4ProductionReadinessEvidenceIds);
  const groupIds = new Set(normalizedGroups.map((group) => group.id));
  const missingRequiredGroups = requiredPhase4ProductionReadinessEvidenceIds.filter(
    (id) => !groupIds.has(id),
  );
  const unexpectedGroups = normalizedGroups
    .map((group) => group.id)
    .filter((id) => !requiredSet.has(id));

  assertNoSensitivePhase4ProductionReadinessEvidence({
    evidenceGroups: normalizedGroups,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const generatedAt = now().toISOString();
  const status =
    missingRequiredGroups.length === 0 &&
    unexpectedGroups.length === 0 &&
    normalizedGroups.length === requiredPhase4ProductionReadinessEvidenceIds.length &&
    normalizedGroups.every((group) => group.status === 'pass')
      ? 'pass'
      : 'blocked';
  const markdown = renderMarkdown({
    generatedAt,
    status,
    evidenceGroups: normalizedGroups,
    missingRequiredGroups,
    unexpectedGroups,
  });

  const report = {
    generatedAt,
    status,
    evidenceGroups: normalizedGroups,
    missingRequiredGroups,
    unexpectedGroups,
    markdown,
  };

  assertNoSensitivePhase4ProductionReadinessEvidence(report);
  return report;
}

export function assertNoSensitivePhase4ProductionReadinessEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) {
      return;
    }

    if (typeof current === 'string') {
      if (sensitiveValuePattern.test(current)) {
        throw new Error(safePhase4ProductionReadinessErrorMessage);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') {
      return;
    }

    if (typeof current !== 'object') {
      throw new Error(safePhase4ProductionReadinessErrorMessage);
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
        throw new Error(safePhase4ProductionReadinessErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

export function formatSafePhase4ProductionReadinessError(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (sensitiveValuePattern.test(message) || sensitiveKeyPattern.test(message)) {
    return safePhase4ProductionReadinessErrorMessage;
  }

  return message;
}

export async function runPhase4ProductionReadinessReport({
  fileSystem = fs,
  logger = console,
  sourceRoot = process.cwd(),
  outputPath = defaultPhase4ProductionReadinessOutputPath,
  evidenceJson = process.env.PHASE4_PRODUCTION_READINESS_EVIDENCE_JSON,
  now = () =>
    new Date(
      process.env.PHASE4_PRODUCTION_READINESS_GENERATED_AT ??
        defaultPhase4ProductionReadinessGeneratedAt,
    ),
} = {}) {
  const evidenceGroups =
    evidenceJson === undefined || evidenceJson.trim() === ''
      ? undefined
      : parseEvidenceJson(evidenceJson);
  const report = buildPhase4ProductionReadinessReport({
    now,
    evidenceGroups,
  });
  const resolvedOutputPath = path.resolve(sourceRoot, outputPath);

  await fileSystem.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fileSystem.writeFile(resolvedOutputPath, report.markdown);
  logger.log(`Phase 4 production readiness evidence written to ${outputPath}`);
  return report;
}

function parseEvidenceJson(evidenceJson) {
  assertNoSensitivePhase4ProductionReadinessEvidence(evidenceJson);

  try {
    const parsed = JSON.parse(evidenceJson);
    assertNoSensitivePhase4ProductionReadinessEvidence(parsed);
    return parsed;
  } catch (error) {
    throw new Error(formatSafePhase4ProductionReadinessError(error));
  }
}

function defaultPendingEvidenceGroups() {
  return [
    {
      id: 'live_provider_validation',
      label: 'Live third-party provider validation',
      evidence:
        'Operator has not supplied sanitized live provider validation evidence for the target environment.',
      checks: [
        {
          id: 'live_provider_endpoint_validation',
          label: 'Approved provider endpoint validation',
          evidence:
            'Pending sanitized evidence that target-environment provider MCP initialize and tools/list validation completed.',
        },
        {
          id: 'live_provider_oauth_boundary',
          label: 'Provider OAuth challenge and callback validation',
          evidence:
            'Pending sanitized evidence that provider OAuth challenge and callback behavior were validated without exposing credentials.',
        },
      ],
    },
    {
      id: 'production_allow_listing',
      label: 'Production allow-listing',
      evidence:
        'Operator has not supplied sanitized allow-list evidence for provider origins, callback URLs, MCP endpoints, and AI-client redirects.',
      checks: [
        {
          id: 'provider_origin_allow_list',
          label: 'Provider origin and MCP endpoint allow-list',
          evidence:
            'Pending sanitized approval reference for provider origin and MCP endpoint allow-listing.',
        },
        {
          id: 'oauth_redirect_allow_list',
          label: 'OAuth callback and AI-client redirect allow-list',
          evidence:
            'Pending sanitized approval reference for Pine Connect callback and AI-client redirect allow-listing.',
        },
      ],
    },
    {
      id: 'credential_provisioning',
      label: 'Production credential provisioning',
      evidence:
        'Operator has not supplied sanitized provisioning evidence for provider OAuth, vault/KMS, rotation, revoke, and reconnect procedures.',
      checks: [
        {
          id: 'provider_oauth_provisioning',
          label: 'Provider OAuth provisioning',
          evidence:
            'Pending sanitized evidence that provider OAuth client setup is complete in the target environment.',
        },
        {
          id: 'vault_rotation_revoke',
          label: 'Vault, rotation, revoke, and reconnect procedure',
          evidence:
            'Pending sanitized evidence that token storage, rotation, revoke, and reconnect procedures were reviewed.',
        },
      ],
    },
    {
      id: 'managed_observability_routing',
      label: 'Managed observability routing',
      evidence:
        'Operator has not supplied sanitized evidence for production logs, metrics, audit sinks, alert routing, request IDs, masking, and escalation.',
      checks: [
        {
          id: 'logs_metrics_audit_sinks',
          label: 'Logs, metrics, and audit sinks',
          evidence:
            'Pending sanitized evidence that logs, metrics, and audit sinks are configured with masking and request IDs.',
        },
        {
          id: 'alert_escalation_routing',
          label: 'Alert escalation routing',
          evidence:
            'Pending sanitized evidence that security and runtime alerts route to the owned escalation path.',
        },
      ],
    },
    {
      id: 'rollout_rollback_evidence',
      label: 'Production rollout and rollback evidence',
      evidence:
        'Operator has not supplied sanitized rollout, staged enablement, smoke validation, rollback, and communication evidence.',
      checks: [
        {
          id: 'staged_rollout_approval',
          label: 'Staged rollout approval',
          evidence:
            'Pending sanitized approval reference for staged rollout and production enablement.',
        },
        {
          id: 'rollback_customer_support',
          label: 'Rollback, customer, and support readiness',
          evidence:
            'Pending sanitized evidence that rollback criteria, support ownership, and communication paths were reviewed.',
        },
      ],
    },
  ].map((group) => ({
    ...group,
    status: 'pending',
    checks: group.checks.map((check) => ({
      ...check,
      status: 'pending',
    })),
  }));
}

function normalizeEvidenceGroups(evidenceGroups) {
  if (!Array.isArray(evidenceGroups)) {
    throw new Error('Phase 4 production readiness evidence groups must be an array.');
  }

  const seen = new Set();
  return evidenceGroups.map((group) => {
    const id = normalizeRequiredString(group?.id, 'evidence group id');

    if (seen.has(id)) {
      throw new Error(`Duplicate evidence group: ${id}`);
    }
    seen.add(id);

    const checks = normalizeChecks(group?.checks ?? [], `evidence group ${id}`);

    return {
      id,
      label: normalizeRequiredString(group?.label, `evidence group ${id} label`),
      status: normalizeStatus(group?.status, `evidence group ${id}`),
      evidence: normalizeRequiredString(group?.evidence, `evidence group ${id} evidence`),
      checks,
    };
  });
}

function normalizeChecks(checks, checkType) {
  if (!Array.isArray(checks)) {
    throw new Error(`${checkType} checks must be an array.`);
  }

  const seen = new Set();
  return checks.map((check) => {
    const id = normalizeRequiredString(check?.id, `${checkType} check id`);

    if (seen.has(id)) {
      throw new Error(`Duplicate ${checkType} check id: ${id}`);
    }
    seen.add(id);

    return {
      id,
      label: normalizeRequiredString(check?.label, `${checkType} check ${id} label`),
      status: normalizeStatus(check?.status, `${checkType} check ${id}`),
      evidence: normalizeRequiredString(check?.evidence, `${checkType} check ${id} evidence`),
    };
  });
}

function normalizeRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${fieldName} must be a non-empty string.`);
  }

  return value.trim();
}

function normalizeStatus(value, fieldName) {
  const status = normalizeRequiredString(value, `${fieldName} status`);

  if (!statusValues.has(status)) {
    throw new Error(`${fieldName} status must be one of ${[...statusValues].join(', ')}.`);
  }

  return status;
}

function renderMarkdown({ generatedAt, status, evidenceGroups, missingRequiredGroups, unexpectedGroups }) {
  const lines = [
    '# Phase 4 Production Readiness Evidence',
    '',
    `Generated at: ${generatedAt}`,
    `Phase 4 production readiness status: ${status}`,
    '',
  ];

  if (missingRequiredGroups.length > 0) {
    lines.push(`Missing required evidence groups: ${missingRequiredGroups.join(', ')}`, '');
  }

  if (unexpectedGroups.length > 0) {
    lines.push(`Unexpected evidence groups: ${unexpectedGroups.join(', ')}`, '');
  }

  lines.push(
    '## Required Operator-Owned Evidence Groups',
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

  lines.push('', '## Check Details', '');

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
    '## Production Readiness Boundary',
    '',
    'This report is an operator-owned production evidence artifact for Phase 4 production readiness. The default local run is blocked because real production readiness requires approved target-environment evidence.',
    '',
    'A pass report proves that operators supplied sanitized evidence for live provider validation, production allow-listing, credential provisioning, managed observability routing, and rollout or rollback readiness.',
    '',
    'It does not store or prove raw credentials, provider response bodies, endpoint URLs with query strings, private infrastructure values, or production secrets in git.',
    '',
    '## Sensitive Evidence Prohibition',
    '',
    'Do not include provider access credentials, refresh credentials, auth codes, callback state, identity token values, authorization header values, cookies, sessions, API keys, client secrets, passwords, private keys, credential references, database URLs, Redis URLs, endpoint URLs with query strings, provider response bodies, raw prompts, or raw tool-call arguments in this evidence file.',
    '',
  );

  return lines.join('\n');
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\|/gu, '\\|').replace(/\r?\n/gu, '<br>');
}

const isCli =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  runPhase4ProductionReadinessReport()
    .then((report) => {
      if (report.status !== 'pass') {
        console.error(
          'Phase 4 production readiness status is blocked. Check sanitized operator evidence artifact.',
        );
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(formatSafePhase4ProductionReadinessError(error));
      process.exitCode = 1;
    });
}
