import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const phase8DeploymentConfigSourceEvidenceIds = [
  'production_url_validation_markers',
  'production_rejection_tests',
  'env_example_production_placeholder_checklist',
  'phase8_product_readiness_doc',
  'phase8_roadmap_doc',
];

export const phase8DeploymentConfigProductionEvidenceGroupIds = [
  'production_public_urls',
  'production_identity_provider',
  'production_secrets_manager',
  'production_database_redis',
  'production_kms_audit_alerts',
  'production_observability',
  'production_rollout_rollback',
];

export const defaultPhase8DeploymentConfigOutputPath =
  'docs/templates/phase-8-deployment-config-evidence.md';
export const defaultPhase8DeploymentConfigGeneratedAt = '2026-05-19T00:00:00.000Z';
export const safePhase8DeploymentConfigEvidenceErrorMessage =
  'Found sensitive Phase 8 deployment evidence. Provide sanitized summaries only.';

const phase8SourceManifest = [
  {
    id: 'production_url_validation_markers',
    label: 'Production URL validation markers exist in config schema',
    paths: [
      {
        path: 'packages/config/src/config-schema.ts',
        markers: [
          'must use a public production hostname',
          'must use https in production',
          'MCP_PUBLIC_URL must end with /mcp in production',
          'must not use local or container-only hosts in prod',
          'PROVIDER_OAUTH_CONFIGS_JSON URLs must use public production hostnames',
        ],
      },
    ],
  },
  {
    id: 'production_rejection_tests',
    label: 'Production rejection tests exist in config schema tests',
    paths: [
      {
        path: 'packages/config/src/__tests__/config-schema.test.ts',
        markers: [
          'accepts safe production deployment configuration',
          'accepts safe UAT deployment public URLs with lower-environment adapters',
          'rejects unsafe production config: $name',
          'rejects unsafe UAT public URL config: $name',
          'rejects private provider OAuth runtime URLs in production',
          'keeps local dev-auth and local public URLs available for local development',
        ],
      },
    ],
  },
  {
    id: 'env_example_production_placeholder_checklist',
    label: '.env.example includes production placeholder/checklist guidance',
    paths: [
      {
        path: '.env.example',
        markers: [
          'Production operator checklist:',
          'MCP_NEXUS_ENV=prod',
          'NODE_ENV=production',
          'AUTH_MODE=keycloak',
          'API_PUBLIC_URL=https://<api-host>',
          'APP_BASE_URL=https://<app-host>',
          'MCP_PUBLIC_URL=https://<api-host>/mcp',
          'DATABASE_URL and REDIS_URL must use managed non-local hosts.',
          'TOKEN_ENCRYPTION_MODE=kms',
          'TOKEN_ENCRYPTION_KMS_PROVIDER=<aws|gcp|azure>',
          'TOKEN_ENCRYPTION_KMS_KEY_ID=<secret-manager-reference-or-key-alias>',
          'PROVIDER_OAUTH_CONFIGS_JSON must use HTTPS public provider URLs and managed client secrets.',
          'RUNTIME_SAFETY_POLICY_SOURCE=database',
          'RUNTIME_SAFETY_COUNTER_ADAPTER=redis',
          'HIGH_RISK_CONFIRMATION_STORE=redis',
          'MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER=bullmq',
          'IMMUTABLE_AUDIT_SINK=file',
          'IMMUTABLE_AUDIT_FAIL_CLOSED=true',
          'ALERT_SINK=file',
          'Production must use configured file paths or deployment-provided immutable/alert adapters.',
        ],
      },
    ],
  },
  {
    id: 'phase8_product_readiness_doc',
    label: 'Phase 8 product deployment readiness document exists',
    paths: [
      {
        path: 'docs/product/2026-05-19-mcp-nexus-phase-8-production-deployment-public-connector-readiness.md',
        markers: ['Phase 8 Production Deployment And Public Connector Readiness'],
      },
    ],
  },
  {
    id: 'phase8_roadmap_doc',
    label: 'Phase 8 roadmap document exists',
    paths: [
      {
        path: 'docs/superpowers/plans/2026-05-19-phase-8-production-deployment-public-connector-readiness-roadmap.md',
        markers: ['Slice 66: Production Deployment Configuration And Environment Contract'],
      },
    ],
  },
];

const productionEvidenceStatusPattern = /^(?:pass|pending|blocked)$/u;
const sensitiveValuePattern =
  /(?:bearer\s+[A-Za-z0-9._~+/=-]{12,}|basic\s+[A-Za-z0-9+/=]{12,}|authorization:\s*(?:bearer|basic)|(?:access_token|refresh_token|auth_code|authorization_code|authCode|authorizationCode|code|token|password|session|client_secret|api_key)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}|https?:\/\/[^\s"'<>|`]*\?[^\s"'<>|`]*|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|(?:\d[ -]?){13,19})/iu;
const sensitiveInlineLabelPattern =
  /(?:access[_-]?token|accessToken|refresh[_-]?token|refreshToken|auth[_-]?code|authCode|authorization[_-]?code|authorizationCode|client[_-]?secret|clientSecret|api[_-]?key|apiKey|database[_-]?url|databaseUrl|redis[_-]?url|redisUrl|private[_-]?key|privateKey|secret[_-]?key|secretKey|password|session|secret|token)\s*[:=]/iu;
const localUrlPattern =
  /https?:\/\/(?:[^/?#\s"'<>|`@]+@)?(?:localhost|localhost\.localdomain|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|host\.docker\.internal|docker\.for\.mac\.localhost|docker\.for\.win\.localhost|kubernetes\.docker\.internal|[A-Za-z0-9.-]+\.local)(?::\d+)?(?:[/?#\s"'<>|`]|$)/iu;
const evidenceUrlPattern = /https?:\/\/[^\s"'<>|`]+/giu;
const sensitiveNormalizedKeys = new Set([
  'accesstoken',
  'apikey',
  'authorization',
  'authorizationcode',
  'authcode',
  'callbackurl',
  'clientsecret',
  'databaseurl',
  'password',
  'privatekey',
  'redisurl',
  'refreshtoken',
  'secret',
  'secretkey',
  'session',
  'token',
]);

/**
 * Builds a deterministic, source-derived Phase 8 deployment config report.
 */
export async function buildPhase8DeploymentConfigReport({
  rootDir = process.cwd(),
  productionEvidenceJson,
  now = () => new Date(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const productionEvidence = normalizeProductionEvidenceGroups(productionEvidenceJson);
  const productionEvidenceStatus =
    productionEvidence.every((group) => group.status === 'pass') ? 'pass' : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderPhase8DeploymentConfigMarkdown({
    generatedAt,
    sourceChecks,
    sourceStatus,
    productionEvidence,
    productionEvidenceStatus,
  });

  return {
    generatedAt,
    markdown,
    productionEvidenceGroups: productionEvidence,
    productionEvidenceStatus,
    sourceChecks,
    sourceStatus,
  };
}

/**
 * Writes the Phase 8 deployment config evidence template and returns the report.
 */
export async function runPhase8DeploymentConfigReport({
  now = () => new Date(),
  outputPath = defaultPhase8DeploymentConfigOutputPath,
  productionEvidenceJson = process.env.PHASE8_PRODUCTION_DEPLOYMENT_EVIDENCE_JSON,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase8DeploymentConfigReport({
    now,
    productionEvidenceJson,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

async function collectSourceChecks(rootDir) {
  const checks = [];

  for (const group of phase8SourceManifest) {
    for (const entry of group.paths) {
      const filePath = path.join(rootDir, entry.path);
      const content = await readOptionalFile(filePath);

      if (content === null) {
        checks.push({
          id: `${group.id}:${entry.path}`,
          label: `${group.label}: ${entry.path}`,
          status: 'blocked',
          evidence: `Missing required file ${entry.path}.`,
        });
        continue;
      }

      const missingMarkers = entry.markers.filter((marker) => !content.includes(marker));
      checks.push({
        id: `${group.id}:${entry.path}`,
        label: `${group.label}: ${entry.path}`,
        status: missingMarkers.length === 0 ? 'pass' : 'blocked',
        evidence:
          missingMarkers.length === 0
            ? `${entry.path} contains required markers: ${entry.markers.join(', ')}.`
            : `${entry.path} is missing markers: ${missingMarkers.join(', ')}.`,
      });
    }
  }

  return checks;
}

function normalizeProductionEvidenceGroups(productionEvidenceJson) {
  const parsedEntries = parseEvidenceJson(productionEvidenceJson);
  const problems = [];
  const providedById = new Map();

  for (const entry of parsedEntries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('Production evidence entries must be objects.');
      continue;
    }

    assertNoSensitivePhase8DeploymentEvidence(entry);
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const status =
      typeof entry.status === 'string' && productionEvidenceStatusPattern.test(entry.status.trim())
        ? entry.status.trim()
        : null;
    const evidence = typeof entry.evidence === 'string' ? entry.evidence.trim() : '';

    if (!phase8DeploymentConfigProductionEvidenceGroupIds.includes(id)) {
      problems.push(`Unknown production evidence group ${id || '(missing id)'}.`);
      continue;
    }

    if (providedById.has(id)) {
      problems.push(`Duplicate production evidence group ${id}.`);
      continue;
    }

    if (status === null) {
      problems.push(`Unknown production evidence status for ${id}.`);
      continue;
    }

    if (evidence.length === 0) {
      problems.push(`Missing sanitized evidence summary for ${id}.`);
      continue;
    }

    providedById.set(id, {
      id,
      label: humanizeEvidenceGroupId(id),
      status,
      evidence,
    });
  }

  const groups = phase8DeploymentConfigProductionEvidenceGroupIds.map((id) => {
    const provided = providedById.get(id);
    if (provided) return provided;
    return {
      id,
      label: humanizeEvidenceGroupId(id),
      status: 'pending',
      evidence: 'Pending operator-supplied sanitized production rollout evidence.',
    };
  });

  if (problems.length > 0) {
    groups.push({
      id: 'production_evidence_input',
      label: 'Production evidence input validation',
      status: 'blocked',
      evidence: problems.join(' '),
    });
  }

  assertNoSensitivePhase8DeploymentEvidence(groups);
  return groups;
}

function parseEvidenceJson(productionEvidenceJson) {
  if (typeof productionEvidenceJson !== 'string' || productionEvidenceJson.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(productionEvidenceJson);
    if (!Array.isArray(parsed)) {
      throw new Error('Phase 8 production evidence JSON must be an array.');
    }
    return parsed;
  } catch {
    throw new Error('Phase 8 production evidence JSON must be valid JSON.');
  }
}

export function assertNoSensitivePhase8DeploymentEvidence(value) {
  const seen = new Set();

  function scanString(valueToScan) {
    if (
      isSensitiveEvidenceKey(valueToScan) ||
      sensitiveValuePattern.test(valueToScan) ||
      sensitiveInlineLabelPattern.test(valueToScan) ||
      localUrlPattern.test(valueToScan) ||
      containsUnsafePhase8DeploymentUrl(valueToScan)
    ) {
      throw new Error(safePhase8DeploymentConfigEvidenceErrorMessage);
    }
  }

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      scanString(current);
      const decoded = decodeEvidenceText(current);
      if (decoded !== current) {
        scanString(decoded);
      }
      return;
    }

    if (typeof current === 'number' || typeof current === 'boolean') return;
    if (typeof current !== 'object') {
      throw new Error(safePhase8DeploymentConfigEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (isSensitiveEvidenceKey(key) || isSensitiveEvidenceKey(decodeEvidenceText(key))) {
        throw new Error(safePhase8DeploymentConfigEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function isSensitiveEvidenceKey(key) {
  return sensitiveNormalizedKeys.has(key.replace(/[_-]/gu, '').toLowerCase());
}

function decodeEvidenceText(value) {
  let decoded = value;
  for (let decodeCount = 0; decodeCount < 2; decodeCount += 1) {
    try {
      const nextDecoded = decodeURIComponent(decoded);
      if (nextDecoded === decoded) {
        return decoded;
      }
      decoded = nextDecoded;
    } catch {
      return decoded;
    }
  }

  return decoded;
}

function containsUnsafePhase8DeploymentUrl(value) {
  evidenceUrlPattern.lastIndex = 0;
  for (const match of value.matchAll(evidenceUrlPattern)) {
    const rawUrl = match[0]?.replace(/[),.;]+$/u, '');
    if (!rawUrl) continue;

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error(safePhase8DeploymentConfigEvidenceErrorMessage);
    }

    if (parsed.protocol !== 'https:' || parsed.search !== '' || parsed.hash !== '') {
      return true;
    }

    if (parsed.username !== '' || parsed.password !== '') {
      return true;
    }

    if (!isEvidenceUrlPublicProductionHostname(parsed.hostname)) {
      return true;
    }
  }

  return false;
}

function isEvidenceUrlPublicProductionHostname(hostname) {
  const isIpv6Literal = hostname.startsWith('[') && hostname.endsWith(']');
  const normalized = normalizeEvidenceHostname(hostname);
  if (normalized === null) {
    return false;
  }

  if (
    normalized === 'localhost' ||
    normalized === 'localhost.localdomain' ||
    normalized === '0.0.0.0' ||
    normalized === '::' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.test') ||
    normalized.endsWith('.invalid') ||
    normalized === 'host.docker.internal' ||
    normalized === 'docker.for.mac.localhost' ||
    normalized === 'docker.for.win.localhost' ||
    normalized === 'kubernetes.docker.internal'
  ) {
    return false;
  }

  const ipv4Octets = parseEvidenceIpv4Octets(normalized);
  if (ipv4Octets !== null) {
    return !isNonPublicEvidenceIpv4Address(ipv4Octets);
  }

  const mappedIpv4Octets = parseEvidenceIpv4MappedIpv6Octets(normalized);
  if (mappedIpv4Octets !== null) {
    return !isNonPublicEvidenceIpv4Address(mappedIpv4Octets);
  }

  const compatibleIpv4Octets = parseEvidenceIpv4CompatibleIpv6Octets(normalized);
  if (compatibleIpv4Octets !== null) {
    return !isNonPublicEvidenceIpv4Address(compatibleIpv4Octets);
  }

  if (isIpv6Literal) {
    return !isNonPublicEvidenceIpv6Literal(normalized);
  }

  if (!isValidEvidenceDnsHostname(normalized)) {
    return false;
  }

  return true;
}

function normalizeEvidenceHostname(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  const withoutTrailingRoot = normalized.endsWith('.') ? normalized.slice(0, -1) : normalized;

  if (
    withoutTrailingRoot.length === 0 ||
    withoutTrailingRoot.startsWith('.') ||
    withoutTrailingRoot.endsWith('.') ||
    withoutTrailingRoot.includes('..')
  ) {
    return null;
  }

  return withoutTrailingRoot;
}

function isValidEvidenceDnsHostname(hostname) {
  if (!hostname.includes('.') || hostname.length > 253) {
    return false;
  }

  return hostname
    .split('.')
    .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label));
}

function parseEvidenceIpv4Octets(hostname) {
  const segments = hostname.split('.');
  if (segments.length !== 4) {
    return null;
  }

  const octets = segments.map((segment) => Number(segment));
  if (
    octets.some(
      (octet, index) =>
        !Number.isInteger(octet) ||
        octet < 0 ||
        octet > 255 ||
        String(octet) !== segments[index],
    )
  ) {
    return null;
  }

  return octets;
}

function isNonPublicEvidenceIpv4Address(octets) {
  const [first, second, third] = octets;
  return (
    first === 10 ||
    first === 127 ||
    first === 0 ||
    first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 0 && third === 0) ||
    (first === 192 && second === 0 && third === 2) ||
    (first === 192 && second === 88 && third === 99) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    (first === 169 && second === 254)
  );
}

function parseEvidenceIpv4MappedIpv6Octets(hostname) {
  const mappedPrefix = '::ffff:';
  if (!hostname.startsWith(mappedPrefix)) {
    return null;
  }

  const suffix = hostname.slice(mappedPrefix.length);
  const dottedOctets = parseEvidenceIpv4Octets(suffix);
  if (dottedOctets !== null) {
    return dottedOctets;
  }

  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const [highRaw, lowRaw] = hextets;
  if (highRaw === undefined || lowRaw === undefined) {
    return null;
  }

  const high = parseEvidenceIpv6Hextet(highRaw);
  const low = parseEvidenceIpv6Hextet(lowRaw);
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
}

function parseEvidenceIpv4CompatibleIpv6Octets(hostname) {
  const compatiblePrefix = '::';
  if (!hostname.startsWith(compatiblePrefix)) {
    return null;
  }

  const suffix = hostname.slice(compatiblePrefix.length);
  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const [highRaw, lowRaw] = hextets;
  if (highRaw === undefined || lowRaw === undefined) {
    return null;
  }

  const high = parseEvidenceIpv6Hextet(highRaw);
  const low = parseEvidenceIpv6Hextet(lowRaw);
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
}

function parseEvidenceIpv6Hextet(value) {
  if (!/^[0-9a-f]{1,4}$/iu.test(value)) {
    return null;
  }

  return Number.parseInt(value, 16);
}

function isNonPublicEvidenceIpv6Literal(hostname) {
  if (!hostname.includes(':')) {
    return false;
  }

  const embeddedIpv4Octets = parseEvidenceEmbeddedIpv4Suffix(hostname);
  if (
    embeddedIpv4Octets !== null &&
    isNonPublicEvidenceIpv4Address(embeddedIpv4Octets)
  ) {
    return true;
  }

  if (
    hostname === '::' ||
    hostname === '::1' ||
    hostname.startsWith('::') ||
    hostname.startsWith('64:ff9b:')
  ) {
    return true;
  }

  const firstHextet = Number.parseInt(hostname.split(':', 1)[0] ?? '', 16);
  if (!Number.isInteger(firstHextet)) {
    return false;
  }

  const secondHextet = Number.parseInt(hostname.split(':', 2)[1] ?? '', 16);
  return (
    (firstHextet & 0xfe00) === 0xfc00 ||
    (firstHextet & 0xffc0) === 0xfe80 ||
    (firstHextet & 0xffc0) === 0xfec0 ||
    hostname.startsWith('100::') ||
    (firstHextet === 0x2001 && secondHextet === 0x0000) ||
    (firstHextet === 0x2001 && secondHextet === 0x0002) ||
    (firstHextet === 0x2001 && secondHextet === 0x0db8) ||
    firstHextet === 0x2002 ||
    (firstHextet & 0xff00) === 0xff00
  );
}

function parseEvidenceEmbeddedIpv4Suffix(hostname) {
  const lastSegment = hostname.slice(hostname.lastIndexOf(':') + 1);
  if (!lastSegment.includes('.')) {
    return null;
  }

  return parseEvidenceIpv4Octets(lastSegment);
}

function humanizeEvidenceGroupId(id) {
  return id
    .split('_')
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(' ');
}

function renderPhase8DeploymentConfigMarkdown({
  generatedAt,
  sourceChecks,
  sourceStatus,
  productionEvidence,
  productionEvidenceStatus,
}) {
  const sourceRows = phase8DeploymentConfigSourceEvidenceIds.map((id) => {
    const groupChecks = sourceChecks.filter((check) => check.id.startsWith(`${id}:`));
    const status = groupChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
    const evidence =
      groupChecks.length === 0
        ? 'No source checks were registered.'
        : `${groupChecks.filter((check) => check.status === 'pass').length}/${groupChecks.length} source checks passed.`;

    return `| ${id} | ${status} | ${evidence} |`;
  });
  const sourceCheckRows = sourceChecks.map(
    (check) =>
      `| ${escapeMarkdownTableCell(check.label)} | ${check.status} | ${escapeMarkdownTableCell(check.evidence)} |`,
  );
  const productionRows = productionEvidence.map(
    (group) =>
      `| ${group.id} | ${group.status} | ${escapeMarkdownTableCell(group.evidence)} |`,
  );

  return `# Phase 8 Deployment Config Evidence

Generated: ${generatedAt}

Phase 8 deployment config source status: ${sourceStatus}
Production rollout evidence status: ${productionEvidenceStatus}

## Source Contract Summary

| Evidence group | Status | Evidence |
| --- | --- | --- |
${sourceRows.join('\n')}

## Source Contract Checks

| Check | Status | Evidence |
| --- | --- | --- |
${sourceCheckRows.join('\n')}

## Production Rollout Evidence Groups

| Evidence group | Status | Evidence |
| --- | --- | --- |
${productionRows.join('\n')}

## No-Secrets Boundary

No production secrets or credential-like values may be committed. Do not include tokens, auth
codes, callback query strings, database/Redis URLs, passwords, private keys, session identifiers,
or card-like values in this template.
`;
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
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
  const report = await runPhase8DeploymentConfigReport({
    now: () => new Date(defaultPhase8DeploymentConfigGeneratedAt),
  });

  console.log(`Phase 8 deployment config source: ${report.sourceStatus}`);
  console.log(`Phase 8 deployment production evidence: ${report.productionEvidenceStatus}`);
  console.log(`Wrote ${defaultPhase8DeploymentConfigOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
