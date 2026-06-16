import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoSensitivePhase8DeploymentEvidence } from './phase-8-deployment-config-report.mjs';

export const phase15LocalComposeObservabilitySourceIds = [
  'compose_runtime_services',
  'compose_observability_services',
  'observability_collector_configs',
  'grafana_provisioning',
  'local_runtime_docs',
  'local_observability_retention',
  'phase15_product_tracking',
];

export const defaultPhase15LocalComposeObservabilityOutputPath =
  'docs/templates/phase-15-local-compose-observability-evidence.md';
export const defaultPhase15LocalComposeObservabilityGeneratedAt = '2026-05-31T00:00:00.000Z';
export const safePhase15LocalComposeObservabilityEvidenceErrorMessage =
  'Found sensitive Phase 15 local compose observability evidence. Provide sanitized summaries only.';

const phase15SourceManifest = [
  {
    id: 'compose_runtime_services',
    label: 'Compose runtime services',
    paths: [
      {
        path: 'docker-compose.yml',
        markers: [
          'api:',
          'web:',
          'name: pine-connect-local',
          'workspace-install:',
          'db-migrate:',
          'db-seed:',
          'node:22-bookworm-slim',
          'pnpm dev:api',
          'pnpm dev:web',
          '127.0.0.1:4000:4000',
          '127.0.0.1:3000:3000',
          'API_HOST: 0.0.0.0',
          'NEXT_PUBLIC_APP_BASE_URL: http://localhost:3000',
          'GET /realms/pine-connect HTTP/1.1',
          'DATABASE_URL: postgres://pine:pinedev@postgres:5432/pine_connect',
          'REDIS_URL: redis://redis:6379',
          'IMMUTABLE_AUDIT_FILE_PATH: /var/log/mcp-nexus/immutable-audit.jsonl',
          'ALERT_FILE_PATH: /var/log/mcp-nexus/alerts.jsonl',
          './.local/observability/audit:/var/log/mcp-nexus',
        ],
      },
      {
        path: 'package.json',
        markers: ['docker:up', 'docker:infra:up', 'docker:logs', 'docker:ps', 'docker:reset'],
      },
      {
        path: '.gitignore',
        markers: ['.local/'],
      },
    ],
  },
  {
    id: 'compose_observability_services',
    label: 'Compose observability services',
    paths: [
      {
        path: 'docker-compose.yml',
        markers: [
          'grafana:',
          'loki:',
          'prometheus:',
          'tempo:',
          'alloy:',
          'blackbox-exporter:',
          'grafana/grafana:12.0.2',
          'grafana/loki:3.5.1',
          'grafana/tempo:2.8.1',
          'grafana/alloy:v1.9.1',
          'prom/prometheus:v3.4.1',
          'prom/blackbox-exporter:v0.26.0',
          '127.0.0.1:3001:3000',
          '127.0.0.1:3100:3100',
          '127.0.0.1:9090:9090',
          'GF_AUTH_ANONYMOUS_ORG_ROLE: Viewer',
          './infra/observability/grafana/provisioning:/etc/grafana/provisioning:ro',
          './infra/observability/alloy/config.alloy:/etc/alloy/config.alloy:ro',
          '/var/run/docker.sock:/var/run/docker.sock:ro',
          './.local/observability/audit:/var/log/mcp-nexus:ro',
        ],
      },
    ],
  },
  {
    id: 'observability_collector_configs',
    label: 'Observability collector configs',
    paths: [
      {
        path: 'infra/observability/alloy/config.alloy',
        markers: [
          'discovery.docker "local"',
          'discovery.relabel "pine_connect_compose"',
          'pine-connect-local',
          'loki.source.docker "containers"',
          'loki.source.file "audit_files"',
          '/var/log/mcp-nexus/immutable-audit.jsonl',
          '/var/log/mcp-nexus/alerts.jsonl',
          'loki.write "local"',
          'http://loki:3100/loki/api/v1/push',
        ],
      },
      {
        path: 'infra/observability/prometheus/prometheus.yml',
        markers: [
          'job_name: blackbox-http',
          'http://api:4000/health',
          'http://web:3000',
          'http://grafana:3000/api/health',
          'http://loki:3100/ready',
          'http://prometheus:9090/-/ready',
          'http://keycloak:8080/realms/pine-connect',
        ],
      },
      {
        path: 'infra/observability/prometheus/blackbox.yml',
        markers: ['http_2xx:', 'prober: http', 'follow_redirects: true'],
      },
      {
        path: 'infra/observability/loki/loki-config.yml',
        markers: ['auth_enabled: false', 'schema: v13', 'object_store: filesystem'],
      },
      {
        path: 'infra/observability/tempo/tempo.yml',
        markers: ['http_listen_port: 3200', 'otlp:', 'backend: local'],
      },
    ],
  },
  {
    id: 'grafana_provisioning',
    label: 'Grafana provisioning',
    paths: [
      {
        path: 'infra/observability/grafana/provisioning/datasources/datasources.yml',
        markers: [
          'name: Loki',
          'type: loki',
          'url: http://loki:3100',
          'name: Prometheus',
          'type: prometheus',
          'url: http://prometheus:9090',
          'name: Tempo',
          'type: tempo',
          'url: http://tempo:3200',
        ],
      },
      {
        path: 'infra/observability/grafana/provisioning/dashboards/dashboards.yml',
        markers: ['/var/lib/grafana/dashboards', 'local-service-health', 'local-logs-audit-alerts'],
      },
      {
        path: 'infra/observability/grafana/dashboards/local-service-health.json',
        markers: [
          'Phase 15 Local Service Health',
          'Prometheus',
          'probe_success',
          'http://api:4000/health',
        ],
      },
      {
        path: 'infra/observability/grafana/dashboards/local-logs-audit-alerts.json',
        markers: [
          'Phase 15 Local Logs Audit Alerts',
          'Loki',
          'immutable_audit',
          'security_alerts',
          '{environment=\\"local\\"',
        ],
      },
    ],
  },
  {
    id: 'local_runtime_docs',
    label: 'Local runtime docs',
    paths: [
      {
        path: 'docs/development/local-runtime.md',
        markers: [
          'Phase 15 Local Compose Runtime',
          'pnpm docker:up',
          'pnpm docker:ps',
          'pnpm docker:logs',
          'pnpm docker:reset',
          'http://localhost:4000',
          'http://localhost:3000',
          'http://localhost:3001',
          'http://localhost:3100',
          'http://localhost:9090',
          'http://localhost:8080',
          '.local/observability/audit/immutable-audit.jsonl',
          '.local/observability/audit/alerts.jsonl',
          'Observability images are pinned',
          'read-only so it can discover Compose containers for log collection',
          'Keycloak mode is available but not the default containerized browser auth path',
        ],
      },
      {
        path: 'docs/development/mcp-local-testing.md',
        markers: [
          'pnpm docker:up',
          'starts PostgreSQL, Redis, Keycloak, migration and seed jobs',
          'pnpm docker:infra:up',
          'Use host API/web processes only when you intentionally need a debugger',
        ],
      },
      {
        path: 'docs/development/auth-local-testing.md',
        markers: [
          'The default Compose runtime starts the API and web apps in containers',
          'Keycloak browser testing',
          'pnpm docker:infra:up',
          'containerized API/web services do not also bind ports `4000` and `3000`',
        ],
      },
      {
        path: 'apps/docs/src/content/docs/admin/observability-and-incidents.mdoc',
        markers: [
          'Local Compose observability',
          'docs/development/local-runtime.md',
          'Grafana at `http://localhost:3001`',
        ],
      },
    ],
  },
  {
    id: 'phase15_product_tracking',
    label: 'Phase 15 product tracking',
    paths: [
      {
        path: 'docs/product/2026-05-31-mcp-nexus-phase-15-local-compose-observability.md',
        markers: [
          'MCP Nexus Phase 15 Local Compose Observability',
          'Phase 15 - Local Compose Observability',
          'containerized API and web',
          'Grafana, Loki, Prometheus, Tempo, Alloy',
          'does not claim production parity',
        ],
      },
      {
        path: 'docs/product/2026-05-05-pine-connect-phase-tracker.md',
        markers: [
          'Phase 15: Local Compose Observability',
          'containerized local API and web runtime',
          'Grafana, Loki, Prometheus, Tempo, and Alloy',
          'Phase 15 local smoke report passes',
        ],
      },
    ],
  },
  {
    id: 'local_observability_retention',
    label: 'Local observability retention',
    paths: [
      {
        path: 'docker-compose.yml',
        markers: ['--storage.tsdb.retention.time=3d'],
      },
      {
        path: 'infra/observability/loki/loki-config.yml',
        markers: [
          'retention_period: 72h',
          'retention_enabled: true',
          'working_directory: /loki/compactor',
          'delete_request_store: filesystem',
        ],
      },
      {
        path: 'docs/development/local-runtime.md',
        markers: [
          'Prometheus keeps local metrics for 3 days',
          'Loki keeps local logs for 72 hours',
          'local observability retention is intentionally short',
        ],
      },
    ],
  },
];

const phase15SensitiveValuePattern =
  /(?:raw\s+(?:logs?|traces?|spans?|metrics?|payloads?|provider\s+(?:payload|response)|prompts?|(?:mcp\s+)?tool\s+(?:args?|arguments?)|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))|traceparent\s*[:=]\s*00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2})/iu;

const phase15SensitiveNormalizedKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'callbackquery',
  'clientsecret',
  'databaseurl',
  'privatekey',
  'providerpayload',
  'providerresponse',
  'rawlogs',
  'rawargs',
  'rawmetrics',
  'rawmcpresponse',
  'rawmcptoolargs',
  'rawmcptoolarguments',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawprompt',
  'rawprompts',
  'rawpayload',
  'rawpayloads',
  'rawrequest',
  'rawrequestbodies',
  'rawrequestbody',
  'rawrequests',
  'rawresponse',
  'rawresponsebodies',
  'rawresponsebody',
  'rawresponses',
  'rawspans',
  'rawtoolargs',
  'rawtoolarguments',
  'rawtraces',
  'redisurl',
  'session',
  'toolargs',
  'toolarguments',
  'traceparent',
  'upstreampayload',
  'upstreamresponse',
]);

export async function buildPhase15LocalComposeObservabilityReport({
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);

  const generatedAt = now().toISOString();
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const markdown = renderPhase15LocalComposeObservabilityMarkdown({
    generatedAt,
    sourceChecks,
    sourceStatus,
  });

  assertNoSensitivePhase15LocalComposeObservabilityEvidence(markdown);

  return {
    generatedAt,
    markdown,
    sourceChecks,
    sourceStatus,
  };
}

export async function runPhase15LocalComposeObservabilityReport({
  now = () => new Date(),
  outputPath = defaultPhase15LocalComposeObservabilityOutputPath,
  rootDir = process.cwd(),
  sourceRootDir = rootDir,
} = {}) {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now,
    rootDir: sourceRootDir,
  });
  const outputFile = path.join(normalizeRootDir(rootDir), outputPath);

  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, report.markdown);

  return report;
}

export function assertNoSensitivePhase15LocalComposeObservabilityEvidence(value) {
  try {
    assertNoSensitivePhase8DeploymentEvidence(value);
    assertNoPhase15SpecificSensitiveEvidence(value);
  } catch {
    throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
  }
}

async function collectSourceChecks(rootDir) {
  return Promise.all(
    phase15SourceManifest.map(async (source) => {
      const problems = [];

      for (const fileCheck of source.paths) {
        const content = await readOptionalFile(path.join(rootDir, fileCheck.path));

        if (content === null) {
          problems.push(`${fileCheck.path} is missing.`);
          continue;
        }

        for (const [markerIndex, marker] of fileCheck.markers.entries()) {
          if (!content.includes(marker)) {
            problems.push(`${fileCheck.path} is missing required marker ${markerIndex + 1}.`);
          }
        }
      }

      return {
        evidence:
          problems.length === 0
            ? `${source.label} source markers are present.`
            : problems.join(' '),
        id: source.id,
        status: problems.length === 0 ? 'pass' : 'blocked',
      };
    }),
  );
}

function assertNoPhase15SpecificSensitiveEvidence(value) {
  const seen = new Set();

  function scanString(valueToScan) {
    if (
      isPhase15SensitiveEvidenceKey(valueToScan) ||
      phase15SensitiveValuePattern.test(valueToScan)
    ) {
      throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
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
      throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
    }

    if (seen.has(current)) return;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const entry of current) visit(entry);
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      if (
        isPhase15SensitiveEvidenceKey(key) ||
        isPhase15SensitiveEvidenceKey(decodeEvidenceText(key))
      ) {
        throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
      }
      visit(entry);
    }
  }

  visit(value);
}

function isPhase15SensitiveEvidenceKey(key) {
  return phase15SensitiveNormalizedKeys.has(String(key).replace(/[_-]/gu, '').toLowerCase());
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

function renderPhase15LocalComposeObservabilityMarkdown({
  generatedAt,
  sourceChecks,
  sourceStatus,
}) {
  const idColumnWidth = Math.max('id'.length, ...sourceChecks.map((check) => check.id.length));
  const statusColumnWidth = Math.max(
    'status'.length,
    ...sourceChecks.map((check) => check.status.length),
  );
  const evidenceColumnWidth = Math.max(
    'evidence'.length,
    ...sourceChecks.map((check) => escapeMarkdownTableCell(check.evidence).length),
  );
  const sourceRows = sourceChecks.map(
    (check) =>
      `| ${padTableCell(check.id, idColumnWidth)} | ${padTableCell(
        check.status,
        statusColumnWidth,
      )} | ${padTableCell(escapeMarkdownTableCell(check.evidence), evidenceColumnWidth)} |`,
  );
  const tableHeader = `| ${padTableCell('id', idColumnWidth)} | ${padTableCell(
    'status',
    statusColumnWidth,
  )} | ${padTableCell('evidence', evidenceColumnWidth)} |`;
  const tableDivider = `| ${'-'.repeat(idColumnWidth)} | ${'-'.repeat(
    statusColumnWidth,
  )} | ${'-'.repeat(evidenceColumnWidth)} |`;

  return `# Phase 15 Local Compose Observability Evidence

Generated: ${generatedAt}

Phase 15 local compose observability source status: ${sourceStatus}

## Source Checks

${tableHeader}
${tableDivider}
${sourceRows.join('\n')}

## No-Secrets Boundary

Only sanitized summaries may be committed. Do not include authorization headers, session cookies,
OAuth callback query strings, database or Redis credentials, telemetry bodies, provider bodies,
prompt text, tool argument bodies, or distributed tracing header values.
`;
}

function escapeMarkdownTableCell(value) {
  return String(value).replace(/\r?\n/gu, ' ').replaceAll('|', '\\|').trim();
}

function padTableCell(value, width) {
  return String(value).padEnd(width, ' ');
}

async function readOptionalFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function normalizeRootDir(rootDir) {
  return path.resolve(typeof rootDir === 'string' ? rootDir : fileURLToPath(rootDir));
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const report = await runPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
  });

  console.log(`Phase 15 local compose observability source: ${report.sourceStatus}`);
  console.log(`Wrote ${defaultPhase15LocalComposeObservabilityOutputPath}`);

  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
