# Phase 15 Local Compose Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a containerized local Docker Compose runtime for MCP Nexus with API/web services, fixed ports, Grafana dashboards, Loki log routing, Prometheus service probes, and Tempo readiness.

**Architecture:** Keep runtime behavior local-only and source-owned. Docker Compose runs API, web, Postgres, Redis, Keycloak, one-shot database migration/seed jobs, and the observability stack. Grafana Alloy sends Docker logs and API audit/alert JSONL files to Loki; Prometheus stores blackbox HTTP probe results; Tempo is provisioned for future traces without claiming app trace coverage.

**Tech Stack:** Docker Compose, Node.js 22, pnpm workspaces, Fastify, Next.js, PostgreSQL, Redis, Keycloak, Grafana, Loki, Prometheus, Tempo, Grafana Alloy, Prometheus blackbox exporter, Node `node:test` smoke scripts, Markdown docs.

---

## Design Inputs

- Approved spec: `docs/superpowers/specs/2026-05-31-phase-15-local-compose-observability-design.md`
- Existing local runtime docs: `docs/development/local-runtime.md`
- Existing observability docs: `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`
- Existing smoke pattern: `scripts/smoke/phase-8-observability-report.mjs`
- Existing Compose file: `docker-compose.yml`

Official references checked for config syntax:

- Grafana Alloy `loki.source.docker`: `https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/`
- Grafana Alloy `loki.source.file`: `https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.file/`
- Grafana provisioning: `https://grafana.com/docs/grafana/latest/administration/provisioning/`
- Loki filesystem storage: `https://grafana.com/docs/loki/latest/configure/storage/`
- Tempo local Docker Compose examples: `https://grafana.com/docs/tempo/latest/set-up-for-tracing/setup-tempo/deploy/locally/docker-compose/`
- Prometheus blackbox exporter: `https://github.com/prometheus/blackbox_exporter`

## File Structure

- Create: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
  - Node smoke tests for Phase 15 source contracts, package scripts, source evidence rendering, and no-secrets rules.
- Create: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
  - Deterministic report builder that inspects source-owned Compose, observability, docs, and tracker files.
- Modify: `package.json`
  - Add `smoke:phase15:local-compose-observability`, `docker:infra:up`, `docker:logs`, `docker:ps`, and `docker:reset`.
  - Update `docker:up` to start the full local runtime.
- Modify: `docker-compose.yml`
  - Add API, web, workspace install, database migration, registry seed, Grafana, Loki, Prometheus, Tempo, Alloy, and blackbox exporter services.
- Modify: `.gitignore`
  - Ignore `.local/` runtime evidence.
- Create: `infra/observability/alloy/config.alloy`
  - Collect Docker logs and local audit/alert JSONL files into Loki.
- Create: `infra/observability/prometheus/prometheus.yml`
  - Scrape Prometheus itself and blackbox HTTP probes.
- Create: `infra/observability/prometheus/blackbox.yml`
  - Define the local `http_2xx` probe module.
- Create: `infra/observability/loki/loki-config.yml`
  - Single-binary local Loki with filesystem storage.
- Create: `infra/observability/tempo/tempo.yml`
  - Local Tempo storage and OTLP receivers for future app traces.
- Create: `infra/observability/grafana/provisioning/datasources/datasources.yml`
  - Provision Loki, Prometheus, and Tempo datasources.
- Create: `infra/observability/grafana/provisioning/dashboards/dashboards.yml`
  - Provision dashboards from the checked-in dashboard directory.
- Create: `infra/observability/grafana/dashboards/local-service-health.json`
  - Prometheus blackbox probe dashboard.
- Create: `infra/observability/grafana/dashboards/local-logs-audit-alerts.json`
  - Loki dashboard for service logs, immutable audit events, and security alerts.
- Modify: `docs/development/local-runtime.md`
  - Make Compose the default local runtime and document fixed service URLs and commands.
- Modify: `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`
  - Link production observability guidance to the local Compose development runbook.
- Create: `docs/product/2026-05-31-mcp-nexus-phase-15-local-compose-observability.md`
  - Product-facing Phase 15 summary.
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
  - Add Phase 15 scope, success criteria, and current tracker note.
- Create/update: `docs/templates/phase-15-local-compose-observability-evidence.md`
  - Generated sanitized smoke evidence.

## Task 1: Phase 15 Smoke Report Contract

**Files:**

- Create: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
- Create: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write the failing report contract test**

Create `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`:

```js
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
  assertNoSensitivePhase15LocalComposeObservabilityEvidence,
  buildPhase15LocalComposeObservabilityReport,
  defaultPhase15LocalComposeObservabilityGeneratedAt,
  defaultPhase15LocalComposeObservabilityOutputPath,
  phase15LocalComposeObservabilitySourceIds,
  runPhase15LocalComposeObservabilityReport,
} from './phase-15-local-compose-observability-report.mjs';

const requiredSourceIds = [
  'compose_runtime_services',
  'compose_observability_services',
  'observability_collector_configs',
  'grafana_provisioning',
  'local_runtime_docs',
  'phase15_product_tracking',
];

test('exports the Phase 15 local compose observability report contract', () => {
  assert.deepEqual(phase15LocalComposeObservabilitySourceIds, requiredSourceIds);
  assert.equal(
    defaultPhase15LocalComposeObservabilityOutputPath,
    'docs/templates/phase-15-local-compose-observability-evidence.md',
  );
  assert.equal(defaultPhase15LocalComposeObservabilityGeneratedAt, '2026-05-31T00:00:00.000Z');
});

test('package.json exposes the Phase 15 local compose observability smoke script', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(
    packageJson.scripts['smoke:phase15:local-compose-observability'],
    'node scripts/smoke/phase-15-local-compose-observability-report.mjs',
  );
});

test('rejects sensitive Phase 15 local observability evidence values', () => {
  for (const unsafeValue of [
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    'Cookie: pine_connect_session=abcdefghijklmnop',
    'client_secret=super-secret-value',
    'https://api.example.com/oauth/callback?code=abc123&state=xyz456',
    'DATABASE_URL=postgres://user:password@db.example.com/pine',
    'REDIS_URL=redis://:password@redis.example.com:6379',
    'raw logs from the auth service',
    'raw traces from the MCP call',
    'raw metrics with tenant labels',
    'raw provider payload: {"orderId":"123"}',
    'raw prompt: list my orders',
    'raw MCP tool arguments: {"token":"abc"}',
    'traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  ]) {
    assert.throws(
      () => assertNoSensitivePhase15LocalComposeObservabilityEvidence(unsafeValue),
      /sensitive Phase 15 local compose observability evidence/u,
    );
  }
});

test('rejects sensitive Phase 15 local observability evidence keys', () => {
  for (const unsafeKey of [
    'accessToken',
    'authorizationCode',
    'callbackQuery',
    'clientSecret',
    'databaseUrl',
    'privateKey',
    'rawLogs',
    'rawMetrics',
    'rawProviderPayload',
    'rawPrompt',
    'rawSpans',
    'rawToolArguments',
    'rawTraces',
    'redisUrl',
    'session',
    'traceparent',
  ]) {
    assert.throws(
      () =>
        assertNoSensitivePhase15LocalComposeObservabilityEvidence({
          id: 'compose_runtime_services',
          status: 'pass',
          evidence: 'sanitized source summary',
          [unsafeKey]: 'redacted',
        }),
      /sensitive Phase 15 local compose observability evidence/u,
    );
  }
});

test('builds a deterministic Phase 15 report object', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.generatedAt, defaultPhase15LocalComposeObservabilityGeneratedAt);
  assert.equal(report.sourceChecks.length, requiredSourceIds.length);
  assert.match(report.markdown, /# Phase 15 Local Compose Observability Evidence/u);
  assert.match(report.markdown, /Phase 15 local compose observability source status:/u);
});

test('writes the Phase 15 local compose observability evidence template', async () => {
  const tempRoot = await fs.mkdtemp(new URL('../../.tmp-phase15-observability-', import.meta.url));
  const sourceRoot = new URL('../..', import.meta.url).pathname;

  try {
    const report = await runPhase15LocalComposeObservabilityReport({
      now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
      rootDir: tempRoot,
      sourceRootDir: sourceRoot,
    });
    const output = await fs.readFile(
      `${tempRoot}/${defaultPhase15LocalComposeObservabilityOutputPath}`,
      'utf8',
    );

    assert.equal(output, report.markdown);
    assert.match(output, /# Phase 15 Local Compose Observability Evidence/u);
  } finally {
    await fs.rm(tempRoot, { force: true, recursive: true });
  }
});
```

- [ ] **Step 2: Run the red test**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: FAIL with module-not-found because
`scripts/smoke/phase-15-local-compose-observability-report.mjs` does not exist yet.

- [ ] **Step 3: Implement the minimal report module and package script**

Create `scripts/smoke/phase-15-local-compose-observability-report.mjs`:

```js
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
  'phase15_product_tracking',
];

export const defaultPhase15LocalComposeObservabilityOutputPath =
  'docs/templates/phase-15-local-compose-observability-evidence.md';
export const defaultPhase15LocalComposeObservabilityGeneratedAt = '2026-05-31T00:00:00.000Z';
export const safePhase15LocalComposeObservabilityEvidenceErrorMessage =
  'Found sensitive Phase 15 local compose observability evidence. Provide sanitized summaries only.';

const unsafeRawObservabilityEvidencePattern =
  /\braw\s+(?:logs?|metrics?|traces?|spans?|provider\s+payload|provider\s+response|prompts?|mcp\s+tool\s+arguments?|tool\s+arguments?|request\s+bod(?:y|ies)|response\s+bod(?:y|ies))\b/iu;
const traceparentPattern =
  /\btraceparent\s*[:=]\s*00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}\b/iu;
const sensitiveKeys = new Set([
  'accesstoken',
  'authorizationcode',
  'callbackquery',
  'clientsecret',
  'databaseurl',
  'privatekey',
  'rawlogs',
  'rawmetrics',
  'rawprompt',
  'rawproviderpayload',
  'rawproviderresponse',
  'rawspans',
  'rawtoolarguments',
  'rawtraces',
  'redisurl',
  'session',
  'traceparent',
]);

const initialSourceManifest = phase15LocalComposeObservabilitySourceIds.map((id) => ({
  id,
  label: id.replaceAll('_', ' '),
  paths: [],
}));

export async function buildPhase15LocalComposeObservabilityReport({
  now = () => new Date(),
  rootDir = process.cwd(),
} = {}) {
  const normalizedRootDir = normalizeRootDir(rootDir);
  const sourceChecks = await collectSourceChecks(normalizedRootDir);
  const sourceStatus = sourceChecks.every((check) => check.status === 'pass') ? 'pass' : 'blocked';
  const generatedAt = now().toISOString();
  const markdown = renderMarkdown({ generatedAt, sourceChecks, sourceStatus });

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
    assertNoUnsafeObservabilityEvidence(value);
  } catch {
    throw new Error(safePhase15LocalComposeObservabilityEvidenceErrorMessage);
  }
}

async function collectSourceChecks(rootDir) {
  return Promise.all(
    initialSourceManifest.map(async (entry) => {
      const problems = [];

      for (const fileCheck of entry.paths) {
        const source = await readOptionalFile(path.join(rootDir, fileCheck.path));

        if (source === null) {
          problems.push(`${fileCheck.path} is missing.`);
          continue;
        }

        for (const marker of fileCheck.markers) {
          if (!source.includes(marker)) {
            problems.push(`${fileCheck.path} is missing marker ${marker}.`);
          }
        }
      }

      return {
        evidence:
          problems.length === 0
            ? `${entry.label} source markers are present.`
            : problems.join(' '),
        id: entry.id,
        label: entry.label,
        status: problems.length === 0 ? 'pass' : 'blocked',
      };
    }),
  );
}

function assertNoUnsafeObservabilityEvidence(value) {
  const seen = new Set();

  function visit(current) {
    if (current === null || current === undefined) return;

    if (typeof current === 'string') {
      if (
        unsafeRawObservabilityEvidencePattern.test(current) ||
        traceparentPattern.test(current)
      ) {
        throw new Error('unsafe observability evidence');
      }
      return;
    }

    if (typeof current !== 'object') return;
    if (seen.has(current)) return;
    seen.add(current);

    for (const [key, nestedValue] of Object.entries(current)) {
      if (sensitiveKeys.has(key.toLowerCase())) {
        throw new Error('unsafe observability evidence key');
      }
      visit(nestedValue);
    }
  }

  visit(value);
}

function renderMarkdown({ generatedAt, sourceChecks, sourceStatus }) {
  const rows = sourceChecks
    .map((check) => `| ${check.id} | ${check.status} | ${check.evidence} |`)
    .join('\n');

  return `# Phase 15 Local Compose Observability Evidence

Generated at: ${generatedAt}

Phase 15 local compose observability source status: ${sourceStatus}

| Source | Status | Evidence |
| --- | --- | --- |
${rows}
`;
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
  return path.resolve(rootDir);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = await runPhase15LocalComposeObservabilityReport();
  console.log(`Phase 15 local compose observability source: ${report.sourceStatus}`);
  console.log(`Wrote ${defaultPhase15LocalComposeObservabilityOutputPath}`);
  if (report.sourceStatus !== 'pass') {
    process.exitCode = 1;
  }
}
```

Modify root `package.json` scripts:

```json
"smoke:phase15:local-compose-observability": "node scripts/smoke/phase-15-local-compose-observability-report.mjs"
```

- [ ] **Step 4: Run the focused test**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: PASS for the report contract and sanitizer tests. The deterministic report test may return
`sourceStatus: "pass"` at this stage because the initial manifest has no source markers yet; later
tasks tighten the manifest.

- [ ] **Step 5: Commit Task 1**

Run:

```bash
git add package.json scripts/smoke/phase-15-local-compose-observability-report.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs
git commit -m "test(smoke): add phase 15 observability report contract"
```

## Task 2: Containerized Local Runtime

**Files:**

- Modify: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
- Modify: `docker-compose.yml`
- Modify: `package.json`
- Modify: `.gitignore`

- [ ] **Step 1: Add failing tests for Compose runtime services and local evidence boundary**

Append to `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`:

```js
test('source report verifies containerized API and web runtime contracts', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const composeCheck = report.sourceChecks.find((check) => check.id === 'compose_runtime_services');

  assert.ok(composeCheck);
  assert.equal(composeCheck.status, 'pass');
});

test('package.json exposes local Docker inspection and reset commands', async () => {
  const packageJson = JSON.parse(await fs.readFile(new URL('../../package.json', import.meta.url)));

  assert.equal(packageJson.scripts['docker:up'], 'docker compose up -d');
  assert.equal(packageJson.scripts['docker:infra:up'], 'docker compose up -d postgres redis keycloak');
  assert.equal(packageJson.scripts['docker:down'], 'docker compose down');
  assert.equal(packageJson.scripts['docker:logs'], 'docker compose logs -f --tail=200');
  assert.equal(packageJson.scripts['docker:ps'], 'docker compose ps');
  assert.equal(
    packageJson.scripts['docker:reset'],
    'docker compose down -v --remove-orphans && rm -rf .local/observability',
  );
});
```

Update the `initialSourceManifest` entry for `compose_runtime_services` in
`scripts/smoke/phase-15-local-compose-observability-report.mjs`:

```js
{
  id: 'compose_runtime_services',
  label: 'Compose runtime services',
  paths: [
    {
      path: 'docker-compose.yml',
      markers: [
        'api:',
        'web:',
        'workspace-install:',
        'db-migrate:',
        'db-seed:',
        'node:22-bookworm-slim',
        'pnpm dev:api',
        'pnpm dev:web',
        '4000:4000',
        '3000:3000',
        'API_HOST: 0.0.0.0',
        'DATABASE_URL: postgres://pine:pinedev@postgres:5432/pine_connect',
        'REDIS_URL: redis://redis:6379',
        'IMMUTABLE_AUDIT_FILE_PATH: /var/log/mcp-nexus/immutable-audit.jsonl',
        'ALERT_FILE_PATH: /var/log/mcp-nexus/alerts.jsonl',
        './.local/observability/audit:/var/log/mcp-nexus',
      ],
    },
    {
      path: 'package.json',
      markers: [
        'docker:up',
        'docker:infra:up',
        'docker:logs',
        'docker:ps',
        'docker:reset',
      ],
    },
    {
      path: '.gitignore',
      markers: ['.local/'],
    },
  ],
}
```

- [ ] **Step 2: Run the red tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: FAIL because `docker-compose.yml`, `.gitignore`, and `package.json` do not yet satisfy
the new Phase 15 runtime markers.

- [ ] **Step 3: Update `.gitignore`**

Add this line:

```gitignore
.local/
```

- [ ] **Step 4: Update root Docker scripts**

Modify root `package.json` scripts:

```json
"docker:up": "docker compose up -d",
"docker:infra:up": "docker compose up -d postgres redis keycloak",
"docker:down": "docker compose down",
"docker:logs": "docker compose logs -f --tail=200",
"docker:ps": "docker compose ps",
"docker:reset": "docker compose down -v --remove-orphans && rm -rf .local/observability"
```

Keep the existing `smoke:phase15:local-compose-observability` script from Task 1.

- [ ] **Step 5: Replace `docker-compose.yml` with the containerized local runtime**

Use this structure, preserving existing Postgres, Redis, and Keycloak settings while adding API,
web, one-shot jobs, and required volumes:

```yaml
services:
  workspace-install:
    image: node:22-bookworm-slim
    container_name: pine-connect-workspace-install
    working_dir: /workspace
    entrypoint: ['sh', '-lc']
    command: >
      corepack enable &&
      pnpm config set store-dir /pnpm/store &&
      pnpm install --frozen-lockfile
    environment:
      PNPM_HOME: /pnpm
    volumes:
      - .:/workspace
      - pine-connect-node-modules:/workspace/node_modules
      - pine-connect-pnpm-store:/pnpm/store

  postgres:
    image: postgres:16-alpine
    container_name: pine-connect-postgres
    environment:
      POSTGRES_USER: pine
      POSTGRES_PASSWORD: pinedev
      POSTGRES_DB: pine_connect
    ports:
      - '5432:5432'
    volumes:
      - pine-connect-postgres:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U pine -d pine_connect']
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: pine-connect-redis
    ports:
      - '6379:6379'
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 10s
      timeout: 5s
      retries: 5

  keycloak:
    image: quay.io/keycloak/keycloak:26.2
    container_name: pine-connect-keycloak
    command: ['start-dev', '--import-realm']
    environment:
      KC_BOOTSTRAP_ADMIN_USERNAME: admin
      KC_BOOTSTRAP_ADMIN_PASSWORD: admin
      KC_HEALTH_ENABLED: 'true'
      KC_SPI_THEME_CACHE_TEMPLATES: 'false'
      KC_SPI_THEME_CACHE_THEMES: 'false'
      KC_SPI_THEME_DEFAULT: keycloak
    ports:
      - '8080:8080'
    volumes:
      - ./infra/keycloak/pine-connect-realm.json:/opt/keycloak/data/import/pine-connect-realm.json:ro
      - ./infra/keycloak/themes/pine-connect:/opt/keycloak/themes/pine-connect:ro
    depends_on:
      postgres:
        condition: service_healthy

  db-migrate:
    image: node:22-bookworm-slim
    container_name: pine-connect-db-migrate
    working_dir: /workspace
    entrypoint: ['sh', '-lc']
    command: >
      corepack enable &&
      pnpm config set store-dir /pnpm/store &&
      pnpm db:migrate
    environment:
      DATABASE_URL: postgres://pine:pinedev@postgres:5432/pine_connect
    volumes:
      - .:/workspace
      - pine-connect-node-modules:/workspace/node_modules
      - pine-connect-pnpm-store:/pnpm/store
    depends_on:
      workspace-install:
        condition: service_completed_successfully
      postgres:
        condition: service_healthy

  db-seed:
    image: node:22-bookworm-slim
    container_name: pine-connect-db-seed
    working_dir: /workspace
    entrypoint: ['sh', '-lc']
    command: >
      corepack enable &&
      pnpm config set store-dir /pnpm/store &&
      pnpm db:seed:registry
    environment:
      PINE_ENV: local
      DATABASE_URL: postgres://pine:pinedev@postgres:5432/pine_connect
      API_PUBLIC_URL: http://localhost:4000
      APP_BASE_URL: http://localhost:3000
      MCP_PUBLIC_URL: http://localhost:4000/mcp
    volumes:
      - .:/workspace
      - pine-connect-node-modules:/workspace/node_modules
      - pine-connect-pnpm-store:/pnpm/store
    depends_on:
      db-migrate:
        condition: service_completed_successfully

  api:
    image: node:22-bookworm-slim
    container_name: pine-connect-api
    working_dir: /workspace
    entrypoint: ['sh', '-lc']
    command: >
      corepack enable &&
      pnpm config set store-dir /pnpm/store &&
      pnpm dev:api
    environment:
      PINE_ENV: local
      API_HOST: 0.0.0.0
      API_PORT: '4000'
      API_PUBLIC_URL: http://localhost:4000
      APP_BASE_URL: http://localhost:3000
      MCP_PUBLIC_URL: http://localhost:4000/mcp
      DATABASE_URL: postgres://pine:pinedev@postgres:5432/pine_connect
      REDIS_URL: redis://redis:6379
      KEYCLOAK_ISSUER_URL: http://localhost:8080/realms/pine-connect
      KEYCLOAK_CLIENT_ID: pine-connect-web
      KEYCLOAK_CLIENT_SECRET: local-secret
      AUTH_MODE: dev
      NEXT_PUBLIC_AUTH_MODE: dev
      SESSION_COOKIE_NAME: pine_connect_session
      SESSION_SECRET: local-development-session-secret-change-me-0001
      SESSION_TTL_SECONDS: '3600'
      SESSION_COOKIE_SECURE: 'false'
      AUTH_STATE_TTL_SECONDS: '600'
      DEEP_LINK_TTL_SECONDS: '600'
      MCP_OAUTH_AUTH_CODE_TTL_SECONDS: '300'
      MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS: '3600'
      TOKEN_ENCRYPTION_MODE: local
      TOKEN_ENCRYPTION_LOCAL_SECRET: local-development-vault-secret-change-me-0001
      TOKEN_ENCRYPTION_KMS_PROVIDER: local-fake
      TOKEN_ENCRYPTION_KMS_KEY_ID: local-fake-key
      TOKEN_ENCRYPTION_KEY_VERSION: local-v1
      LOG_LEVEL: debug
      LOGGING_ENABLED: 'true'
      AUDIT_ENABLED: 'true'
      IMMUTABLE_AUDIT_SINK: file
      IMMUTABLE_AUDIT_FAIL_CLOSED: 'false'
      IMMUTABLE_AUDIT_FILE_PATH: /var/log/mcp-nexus/immutable-audit.jsonl
      ALERT_SINK: file
      ALERT_FILE_PATH: /var/log/mcp-nexus/alerts.jsonl
      ALLOW_NO_AUTH_MCP: 'true'
      RUNTIME_SAFETY_POLICY_SOURCE: database
      RUNTIME_SAFETY_COUNTER_ADAPTER: memory
      HIGH_RISK_CONFIRMATION_ENABLED: 'true'
      HIGH_RISK_CONFIRMATION_STORE: memory
      HIGH_RISK_CONFIRMATION_TTL_SECONDS: '300'
      HIGH_RISK_CONFIRMATION_BASE_URL: http://localhost:3000
      HIGH_RISK_CONFIRMATION_REQUIRED_RISK_LEVELS: high,restricted
      PROVIDER_CALL_TIMEOUT_MS: '5000'
      PROVIDER_CALL_MAX_RETRIES: '1'
      PROVIDER_ANALYTICS_RETENTION_DAYS: '30'
      PROVIDER_ANALYTICS_DEFAULT_BUCKET: day
      PROVIDER_ANALYTICS_MAX_BUCKETS: '90'
      PROVIDER_ANALYTICS_EXPORT_ENABLED: 'true'
      PROVIDER_ANALYTICS_SMALL_COUNT_THRESHOLD: '3'
      MCP_ENDPOINT_VALIDATION_QUEUE_ADAPTER: memory
      MCP_ENDPOINT_VALIDATION_QUEUE_NAME: pine-connect:mcp-endpoint-validation
      MCP_ENDPOINT_VALIDATION_WORKER_CONCURRENCY: '1'
      MCP_ENDPOINT_VALIDATION_TIMEOUT_MS: '5000'
      MCP_ENDPOINT_VALIDATION_MAX_RETRIES: '1'
      MCP_ENDPOINT_VALIDATION_STALE_AFTER_SECONDS: '86400'
      MCP_TOOL_PREVIEW_MAX_TOOLS_PER_RUN: '100'
      MCP_TOOL_PREVIEW_MAX_DESCRIPTION_CHARS: '2000'
      MCP_TOOL_PREVIEW_MAX_SCHEMA_BYTES: '32768'
      MCP_TOOL_PREVIEW_MAX_DEVELOPER_NOTES_CHARS: '2000'
      MCP_TOOL_PREVIEW_ALLOW_LOWER_ENVIRONMENT_WITHOUT_VALIDATION: 'true'
      PROVIDER_OAUTH_CONFIGS_JSON: '{}'
      NEXT_PUBLIC_API_BASE_URL: http://localhost:4000
    ports:
      - '4000:4000'
    volumes:
      - .:/workspace
      - ./.local/observability/audit:/var/log/mcp-nexus
      - pine-connect-node-modules:/workspace/node_modules
      - pine-connect-pnpm-store:/pnpm/store
    healthcheck:
      test:
        [
          'CMD-SHELL',
          'node -e "fetch(''http://127.0.0.1:4000/health'').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
        ]
      interval: 10s
      timeout: 5s
      retries: 12
    depends_on:
      db-seed:
        condition: service_completed_successfully
      redis:
        condition: service_healthy

  web:
    image: node:22-bookworm-slim
    container_name: pine-connect-web
    working_dir: /workspace
    entrypoint: ['sh', '-lc']
    command: >
      corepack enable &&
      pnpm config set store-dir /pnpm/store &&
      pnpm dev:web
    environment:
      NEXT_PUBLIC_API_BASE_URL: http://localhost:4000
      NEXT_PUBLIC_AUTH_MODE: dev
    ports:
      - '3000:3000'
    volumes:
      - .:/workspace
      - pine-connect-node-modules:/workspace/node_modules
      - pine-connect-pnpm-store:/pnpm/store
    healthcheck:
      test:
        [
          'CMD-SHELL',
          'node -e "fetch(''http://127.0.0.1:3000'').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
        ]
      interval: 10s
      timeout: 5s
      retries: 12
    depends_on:
      api:
        condition: service_healthy

volumes:
  pine-connect-postgres:
  pine-connect-node-modules:
  pine-connect-pnpm-store:
```

- [ ] **Step 6: Run the focused tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: PASS for runtime service tests. Other source checks may still be blocked until later
tasks add observability configs, docs, and tracker files.

- [ ] **Step 7: Commit Task 2**

Run:

```bash
git add .gitignore docker-compose.yml package.json scripts/smoke/phase-15-local-compose-observability-report.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs
git commit -m "feat(dev): containerize local api and web runtime"
```

## Task 3: Observability Backend And Collector Config

**Files:**

- Modify: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
- Modify: `docker-compose.yml`
- Create: `infra/observability/alloy/config.alloy`
- Create: `infra/observability/prometheus/prometheus.yml`
- Create: `infra/observability/prometheus/blackbox.yml`
- Create: `infra/observability/loki/loki-config.yml`
- Create: `infra/observability/tempo/tempo.yml`

- [ ] **Step 1: Add failing observability service and config tests**

Append to `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`:

```js
test('source report verifies local observability services and collector configs', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const servicesCheck = report.sourceChecks.find(
    (check) => check.id === 'compose_observability_services',
  );
  const configCheck = report.sourceChecks.find(
    (check) => check.id === 'observability_collector_configs',
  );

  assert.ok(servicesCheck);
  assert.ok(configCheck);
  assert.equal(servicesCheck.status, 'pass');
  assert.equal(configCheck.status, 'pass');
});
```

Add these manifest entries in `scripts/smoke/phase-15-local-compose-observability-report.mjs`:

```js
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
        '3001:3000',
        '3100:3100',
        '9090:9090',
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
}
```

- [ ] **Step 2: Run the red tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: FAIL because observability services and config files are missing.

- [ ] **Step 3: Add local Loki config**

Create `infra/observability/loki/loki-config.yml`:

```yaml
auth_enabled: false

server:
  http_listen_port: 3100

common:
  path_prefix: /loki
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules

schema_config:
  configs:
    - from: 2024-01-01
      store: tsdb
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h

limits_config:
  allow_structured_metadata: true
```

- [ ] **Step 4: Add local Tempo config**

Create `infra/observability/tempo/tempo.yml`:

```yaml
server:
  http_listen_port: 3200

distributor:
  receivers:
    otlp:
      protocols:
        grpc:
          endpoint: 0.0.0.0:4317
        http:
          endpoint: 0.0.0.0:4318

storage:
  trace:
    backend: local
    local:
      path: /var/tempo/traces
```

- [ ] **Step 5: Add Prometheus and blackbox configs**

Create `infra/observability/prometheus/blackbox.yml`:

```yaml
modules:
  http_2xx:
    prober: http
    timeout: 5s
    http:
      valid_http_versions:
        - HTTP/1.1
        - HTTP/2.0
      follow_redirects: true
      preferred_ip_protocol: ip4
```

Create `infra/observability/prometheus/prometheus.yml`:

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets:
          - prometheus:9090

  - job_name: blackbox-http
    metrics_path: /probe
    params:
      module:
        - http_2xx
    static_configs:
      - targets:
          - http://api:4000/health
          - http://web:3000
          - http://grafana:3000/api/health
          - http://loki:3100/ready
          - http://prometheus:9090/-/ready
          - http://keycloak:8080/realms/pine-connect
    relabel_configs:
      - source_labels:
          - __address__
        target_label: __param_target
      - source_labels:
          - __param_target
        target_label: instance
      - target_label: __address__
        replacement: blackbox-exporter:9115
```

- [ ] **Step 6: Add Alloy config**

Create `infra/observability/alloy/config.alloy`:

```alloy
discovery.docker "local" {
  host = "unix:///var/run/docker.sock"
}

loki.relabel "docker_labels" {
  forward_to = [loki.write.local.receiver]

  rule {
    source_labels = ["__meta_docker_container_label_com_docker_compose_service"]
    target_label  = "service"
  }

  rule {
    source_labels = ["__meta_docker_container_name"]
    regex         = "/?(.*)"
    target_label  = "container"
  }

  rule {
    target_label = "environment"
    replacement  = "local"
  }
}

loki.source.docker "containers" {
  host       = "unix:///var/run/docker.sock"
  targets    = discovery.docker.local.targets
  labels     = { "component" = "docker" }
  forward_to = [loki.relabel.docker_labels.receiver]
}

loki.source.file "audit_files" {
  targets = [
    {
      __path__     = "/var/log/mcp-nexus/immutable-audit.jsonl",
      service      = "api",
      component    = "immutable_audit",
      environment  = "local",
    },
    {
      __path__     = "/var/log/mcp-nexus/alerts.jsonl",
      service      = "api",
      component    = "security_alerts",
      environment  = "local",
    },
  ]
  forward_to = [loki.write.local.receiver]

  file_match {
    enabled     = true
    sync_period = "10s"
  }
}

loki.write "local" {
  endpoint {
    url = "http://loki:3100/loki/api/v1/push"
  }
}
```

- [ ] **Step 7: Add observability services to Compose**

Append these services before `volumes:` in `docker-compose.yml`:

```yaml
  loki:
    image: grafana/loki:latest
    container_name: pine-connect-loki
    command: ['-config.file=/etc/loki/loki-config.yml']
    ports:
      - '3100:3100'
    volumes:
      - ./infra/observability/loki/loki-config.yml:/etc/loki/loki-config.yml:ro
      - pine-connect-loki:/loki
    healthcheck:
      test:
        [
          'CMD-SHELL',
          'wget -q --spider http://127.0.0.1:3100/ready || exit 1',
        ]
      interval: 10s
      timeout: 5s
      retries: 12

  tempo:
    image: grafana/tempo:latest
    container_name: pine-connect-tempo
    command: ['-config.file=/etc/tempo/tempo.yml']
    volumes:
      - ./infra/observability/tempo/tempo.yml:/etc/tempo/tempo.yml:ro
      - pine-connect-tempo:/var/tempo

  prometheus:
    image: prom/prometheus:latest
    container_name: pine-connect-prometheus
    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --storage.tsdb.path=/prometheus
    ports:
      - '9090:9090'
    volumes:
      - ./infra/observability/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - pine-connect-prometheus:/prometheus
    depends_on:
      blackbox-exporter:
        condition: service_started
    healthcheck:
      test:
        [
          'CMD-SHELL',
          'wget -q --spider http://127.0.0.1:9090/-/ready || exit 1',
        ]
      interval: 10s
      timeout: 5s
      retries: 12

  blackbox-exporter:
    image: prom/blackbox-exporter:latest
    container_name: pine-connect-blackbox-exporter
    command: ['--config.file=/etc/blackbox_exporter/config.yml']
    volumes:
      - ./infra/observability/prometheus/blackbox.yml:/etc/blackbox_exporter/config.yml:ro

  alloy:
    image: grafana/alloy:latest
    container_name: pine-connect-alloy
    command:
      - run
      - --server.http.listen-addr=0.0.0.0:12345
      - --storage.path=/var/lib/alloy/data
      - /etc/alloy/config.alloy
    volumes:
      - ./infra/observability/alloy/config.alloy:/etc/alloy/config.alloy:ro
      - ./.local/observability/audit:/var/log/mcp-nexus:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - pine-connect-alloy:/var/lib/alloy
    depends_on:
      loki:
        condition: service_healthy

  grafana:
    image: grafana/grafana:latest
    container_name: pine-connect-grafana
    environment:
      GF_AUTH_ANONYMOUS_ENABLED: 'true'
      GF_AUTH_ANONYMOUS_ORG_ROLE: Admin
      GF_AUTH_DISABLE_LOGIN_FORM: 'true'
      GF_SECURITY_ADMIN_USER: admin
      GF_SECURITY_ADMIN_PASSWORD: admin
    ports:
      - '3001:3000'
    volumes:
      - ./infra/observability/grafana/provisioning:/etc/grafana/provisioning:ro
      - ./infra/observability/grafana/dashboards:/var/lib/grafana/dashboards:ro
      - pine-connect-grafana:/var/lib/grafana
    depends_on:
      loki:
        condition: service_healthy
      prometheus:
        condition: service_healthy
      tempo:
        condition: service_started
    healthcheck:
      test:
        [
          'CMD-SHELL',
          'wget -q --spider http://127.0.0.1:3000/api/health || exit 1',
        ]
      interval: 10s
      timeout: 5s
      retries: 12
```

Add these volumes under `volumes:`:

```yaml
  pine-connect-loki:
  pine-connect-tempo:
  pine-connect-prometheus:
  pine-connect-alloy:
  pine-connect-grafana:
```

- [ ] **Step 8: Run focused tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: PASS for runtime and observability service/config source checks.

- [ ] **Step 9: Commit Task 3**

Run:

```bash
git add docker-compose.yml infra/observability scripts/smoke/phase-15-local-compose-observability-report.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs
git commit -m "feat(observability): add local grafana stack config"
```

## Task 4: Grafana Datasources And Dashboards

**Files:**

- Modify: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
- Create: `infra/observability/grafana/provisioning/datasources/datasources.yml`
- Create: `infra/observability/grafana/provisioning/dashboards/dashboards.yml`
- Create: `infra/observability/grafana/dashboards/local-service-health.json`
- Create: `infra/observability/grafana/dashboards/local-logs-audit-alerts.json`

- [ ] **Step 1: Add failing Grafana provisioning tests**

Append to `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`:

```js
test('source report verifies grafana datasources and dashboards', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const grafanaCheck = report.sourceChecks.find((check) => check.id === 'grafana_provisioning');

  assert.ok(grafanaCheck);
  assert.equal(grafanaCheck.status, 'pass');
});
```

Add the `grafana_provisioning` manifest entry:

```js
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
        '{environment="local"}',
      ],
    },
  ],
}
```

- [ ] **Step 2: Run the red tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: FAIL because Grafana datasource and dashboard files do not exist.

- [ ] **Step 3: Add Grafana datasource provisioning**

Create `infra/observability/grafana/provisioning/datasources/datasources.yml`:

```yaml
apiVersion: 1

datasources:
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
    isDefault: true
    editable: false

  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    editable: false

  - name: Tempo
    type: tempo
    access: proxy
    url: http://tempo:3200
    editable: false
```

- [ ] **Step 4: Add Grafana dashboard provisioning**

Create `infra/observability/grafana/provisioning/dashboards/dashboards.yml`:

```yaml
apiVersion: 1

providers:
  - name: local-service-health
    orgId: 1
    folder: Phase 15 Local
    type: file
    disableDeletion: false
    editable: true
    options:
      path: /var/lib/grafana/dashboards

  - name: local-logs-audit-alerts
    orgId: 1
    folder: Phase 15 Local
    type: file
    disableDeletion: false
    editable: true
    options:
      path: /var/lib/grafana/dashboards
```

- [ ] **Step 5: Add minimal service health dashboard**

Create `infra/observability/grafana/dashboards/local-service-health.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "panels": [
    {
      "datasource": { "type": "prometheus", "uid": "Prometheus" },
      "fieldConfig": { "defaults": {}, "overrides": [] },
      "gridPos": { "h": 8, "w": 24, "x": 0, "y": 0 },
      "id": 1,
      "options": { "showHeader": true },
      "targets": [
        {
          "expr": "probe_success{job=\"blackbox-http\"}",
          "legendFormat": "{{ instance }}",
          "refId": "A"
        }
      ],
      "title": "HTTP service probes: http://api:4000/health, http://web:3000, Grafana, Loki, Prometheus, Keycloak",
      "type": "timeseries"
    }
  ],
  "refresh": "10s",
  "schemaVersion": 39,
  "tags": ["phase-15", "local", "service-health"],
  "templating": { "list": [] },
  "time": { "from": "now-1h", "to": "now" },
  "title": "Phase 15 Local Service Health",
  "uid": "phase15-local-service-health",
  "version": 1
}
```

- [ ] **Step 6: Add minimal logs/audit/alerts dashboard**

Create `infra/observability/grafana/dashboards/local-logs-audit-alerts.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "panels": [
    {
      "datasource": { "type": "loki", "uid": "Loki" },
      "gridPos": { "h": 8, "w": 24, "x": 0, "y": 0 },
      "id": 1,
      "options": { "dedupStrategy": "none", "enableLogDetails": true, "showLabels": true },
      "targets": [
        { "expr": "{environment=\"local\"}", "refId": "A" }
      ],
      "title": "Local service logs",
      "type": "logs"
    },
    {
      "datasource": { "type": "loki", "uid": "Loki" },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 8 },
      "id": 2,
      "options": { "dedupStrategy": "none", "enableLogDetails": true, "showLabels": true },
      "targets": [
        { "expr": "{component=\"immutable_audit\"}", "refId": "A" }
      ],
      "title": "Immutable audit JSONL",
      "type": "logs"
    },
    {
      "datasource": { "type": "loki", "uid": "Loki" },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 8 },
      "id": 3,
      "options": { "dedupStrategy": "none", "enableLogDetails": true, "showLabels": true },
      "targets": [
        { "expr": "{component=\"security_alerts\"}", "refId": "A" }
      ],
      "title": "Security alert JSONL",
      "type": "logs"
    }
  ],
  "refresh": "10s",
  "schemaVersion": 39,
  "tags": ["phase-15", "local", "logs", "audit", "alerts"],
  "templating": { "list": [] },
  "time": { "from": "now-1h", "to": "now" },
  "title": "Phase 15 Local Logs Audit Alerts",
  "uid": "phase15-local-logs-audit-alerts",
  "version": 1
}
```

- [ ] **Step 7: Run focused tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: PASS for Grafana provisioning checks.

- [ ] **Step 8: Commit Task 4**

Run:

```bash
git add infra/observability/grafana scripts/smoke/phase-15-local-compose-observability-report.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs
git commit -m "feat(observability): provision local grafana dashboards"
```

## Task 5: Docs, Product Tracker, And Final Source Evidence

**Files:**

- Modify: `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`
- Modify: `scripts/smoke/phase-15-local-compose-observability-report.mjs`
- Modify: `docs/development/local-runtime.md`
- Modify: `apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`
- Create: `docs/product/2026-05-31-mcp-nexus-phase-15-local-compose-observability.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Create/update: `docs/templates/phase-15-local-compose-observability-evidence.md`

- [ ] **Step 1: Add failing docs and tracker tests**

Append to `scripts/smoke/phase-15-local-compose-observability-report.test.mjs`:

```js
test('source report verifies local runtime docs and Phase 15 product tracking', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });
  const docsCheck = report.sourceChecks.find((check) => check.id === 'local_runtime_docs');
  const trackerCheck = report.sourceChecks.find((check) => check.id === 'phase15_product_tracking');

  assert.ok(docsCheck);
  assert.ok(trackerCheck);
  assert.equal(docsCheck.status, 'pass');
  assert.equal(trackerCheck.status, 'pass');
});

test('full Phase 15 source report passes and renders all source rows', async () => {
  const report = await buildPhase15LocalComposeObservabilityReport({
    now: () => new Date(defaultPhase15LocalComposeObservabilityGeneratedAt),
    rootDir: new URL('../..', import.meta.url).pathname,
  });

  assert.equal(report.sourceStatus, 'pass');
  for (const id of requiredSourceIds) {
    assert.match(report.markdown, new RegExp(`\\| ${id} \\| pass \\|`, 'u'));
  }
});
```

Add these manifest entries:

```js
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
        '.local/observability/audit/immutable-audit.jsonl',
        '.local/observability/audit/alerts.jsonl',
        'Keycloak mode is available but not the default containerized browser auth path',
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
}
```

- [ ] **Step 2: Run the red tests**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
```

Expected: FAIL because docs and tracker files do not yet have Phase 15 markers.

- [ ] **Step 3: Update local runtime docs**

In `docs/development/local-runtime.md`, add a new top section after prerequisites:

````md
## Phase 15 Local Compose Runtime

The default local runtime runs through Docker Compose so service state, fixed ports, and logs are
visible without asking which terminal started which process.

Start the full runtime:

```bash
pnpm docker:up
```

Inspect service state:

```bash
pnpm docker:ps
```

Follow logs:

```bash
pnpm docker:logs
```

Stop services:

```bash
pnpm docker:down
```

Reset local containers, volumes, and generated local observability evidence:

```bash
pnpm docker:reset
```

Local service URLs:

| Service | URL |
| --- | --- |
| API | `http://localhost:4000` |
| Web app | `http://localhost:3000` |
| Grafana | `http://localhost:3001` |
| Loki | `http://localhost:3100` |
| Prometheus | `http://localhost:9090` |
| Keycloak | `http://localhost:8080` |

Generated local audit and alert evidence is written under:

```text
.local/observability/audit/immutable-audit.jsonl
.local/observability/audit/alerts.jsonl
```

Grafana at `http://localhost:3001` is provisioned with Loki, Prometheus, and Tempo datasources.
Expected local dashboards are `Phase 15 Local Service Health` and
`Phase 15 Local Logs Audit Alerts`.

Keycloak mode is available but not the default containerized browser auth path. The Compose runtime
defaults to local dev-auth because browser URLs use `localhost` while containers use Compose
service names internally.
````

Then update older sections that say `pnpm docker:up` starts dependencies only. Keep focused
`pnpm dev:api` and `pnpm dev:web` instructions under a clearly labeled "Focused package
development without containerized API/web" section.

- [ ] **Step 4: Update admin observability docs**

Append this section near the end of
`apps/docs/src/content/docs/admin/observability-and-incidents.mdoc`:

````md
## Local Compose observability

For local development, Phase 15 provides a Docker Compose runtime with containerized API and web
services plus Grafana at `http://localhost:3001`. The local stack routes container logs, immutable
audit JSONL, and security alert JSONL into Loki, and records service probe status in Prometheus.

Use the repository runbook for exact commands and file paths:

```text
docs/development/local-runtime.md
```

Local Compose observability is development evidence only. It does not replace production managed
log retention, metrics retention, trace retention, alert routing, access control, or immutable
audit storage.
````

- [ ] **Step 5: Add Phase 15 product doc**

Create `docs/product/2026-05-31-mcp-nexus-phase-15-local-compose-observability.md`:

```md
# MCP Nexus Phase 15 Local Compose Observability

**Date:** 2026-05-31  
**Phase:** Phase 15 - Local Compose Observability  
**Status:** Planned for local implementation

## Summary

Phase 15 turns the local MCP Nexus runtime into a visible Docker Compose environment. It adds a
containerized API and web app, fixed local service ports, one-shot database migration and seed
jobs, and a local Grafana stack for development observability.

The phase is intentionally local-first. It does not claim production parity, Kubernetes readiness,
Grafana Cloud routing, app metrics instrumentation, or app trace instrumentation.

## Scope

- Containerized local API and web runtime.
- Existing Postgres, Redis, and Keycloak services in the same Compose stack.
- Deterministic migration and registry seed jobs before API startup.
- Grafana, Loki, Prometheus, Tempo, Alloy, and blackbox exporter for local development.
- Docker stdout logs routed to Loki.
- Immutable audit JSONL and security alert JSONL routed to Loki.
- Prometheus service probes surfaced in Grafana.
- Local docs and source-level smoke evidence.

## Success Criteria

- `pnpm docker:up` starts the full local runtime.
- `pnpm docker:ps` shows API, web, dependencies, and observability services.
- API is reachable at `http://localhost:4000`.
- Web is reachable at `http://localhost:3000`.
- Grafana is reachable at `http://localhost:3001`.
- Local dashboards show service health, logs, audit JSONL, and alert JSONL sources.
- `pnpm smoke:phase15:local-compose-observability` passes.

## Non-Goals

- Production deployment.
- Kubernetes manifests.
- Grafana Cloud.
- Public tunnel setup.
- App `/metrics` endpoint.
- OpenTelemetry app spans.
- Keycloak browser-login as the default containerized auth path.
```

- [ ] **Step 6: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, insert after Phase 14:

```md
## Phase 15: Local Compose Observability

Goal: Make the local MCP Nexus runtime visible and diagnosable through Docker Compose and Grafana
without claiming production observability parity.

Scope:

- Containerized local API and web runtime.
- Fixed local ports for API, web, Grafana, Loki, Prometheus, Postgres, Redis, and Keycloak.
- One-shot database migration and registry seed jobs.
- Grafana, Loki, Prometheus, Tempo, Alloy, and blackbox exporter for local development.
- Docker stdout logs routed to Loki.
- Immutable audit JSONL and security alert JSONL routed to Loki.
- Local service probes visible in Grafana.
- Source-level smoke report and sanitized local evidence template.

Success criteria:

- `pnpm docker:up` starts the full local runtime.
- `pnpm docker:ps` shows API, web, dependencies, and observability services.
- Grafana is reachable at `http://localhost:3001`.
- Local audit and alert JSONL files are tailed into Loki.
- Phase 15 local smoke report passes.
```

Add this current decision bullet under `## Current Decisions`:

```md
- Phase 15 makes Docker Compose the default local runtime for API, web, dependencies, and local
  observability. Focused `pnpm dev:*` commands remain available for package development.
```

- [ ] **Step 7: Generate Phase 15 evidence**

Run:

```bash
pnpm smoke:phase15:local-compose-observability
```

Expected: PASS and writes `docs/templates/phase-15-local-compose-observability-evidence.md`.

- [ ] **Step 8: Run docs and smoke checks**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
pnpm smoke:phase15:local-compose-observability
```

Expected: PASS.

- [ ] **Step 9: Commit Task 5**

Run:

```bash
git add apps/docs/src/content/docs/admin/observability-and-incidents.mdoc docs/development/local-runtime.md docs/product/2026-05-05-pine-connect-phase-tracker.md docs/product/2026-05-31-mcp-nexus-phase-15-local-compose-observability.md docs/templates/phase-15-local-compose-observability-evidence.md scripts/smoke/phase-15-local-compose-observability-report.mjs scripts/smoke/phase-15-local-compose-observability-report.test.mjs
git commit -m "docs: add phase 15 local compose observability runbook"
```

## Task 6: Live Docker Verification And Final Checks

**Files:**

- Modify if needed after live verification: `docker-compose.yml`
- Modify if needed after live verification: `infra/observability/**`
- Modify if needed after live verification: `docs/development/local-runtime.md`

- [ ] **Step 1: Run source-level verification**

Run:

```bash
node --test scripts/smoke/phase-15-local-compose-observability-report.test.mjs
pnpm smoke:phase15:local-compose-observability
git diff --check
```

Expected: all commands pass.

- [ ] **Step 2: Start the Compose runtime**

Run:

```bash
pnpm docker:up
```

Expected: Docker starts services without returning an error.

- [ ] **Step 3: Inspect service state**

Run:

```bash
pnpm docker:ps
```

Expected: output includes these services:

```text
pine-connect-api
pine-connect-web
pine-connect-postgres
pine-connect-redis
pine-connect-keycloak
pine-connect-grafana
pine-connect-loki
pine-connect-prometheus
pine-connect-tempo
pine-connect-alloy
pine-connect-blackbox-exporter
```

- [ ] **Step 4: Verify host endpoints**

Run:

```bash
curl -fsS http://localhost:4000/health
curl -fsS http://localhost:3000
curl -fsS http://localhost:3001/api/health
curl -fsS http://localhost:9090/-/ready
curl -fsS http://localhost:3100/ready
```

Expected:

- API health returns JSON with `"status":"ok"`.
- Web returns HTML.
- Grafana health returns JSON with database status.
- Prometheus ready endpoint succeeds.
- Loki ready endpoint succeeds.

- [ ] **Step 5: Verify Grafana datasource provisioning through the API**

Run:

```bash
curl -fsS http://localhost:3001/api/datasources/name/Loki
curl -fsS http://localhost:3001/api/datasources/name/Prometheus
curl -fsS http://localhost:3001/api/datasources/name/Tempo
```

Expected: each command returns datasource JSON. Anonymous admin is enabled only for this local
development stack.

- [ ] **Step 6: Generate an API log and check Loki labels**

Run:

```bash
curl -fsS http://localhost:4000/health >/dev/null
curl -G -fsS 'http://localhost:3100/loki/api/v1/labels' --data-urlencode 'query={environment="local"}'
```

Expected: Loki labels response succeeds and includes labels such as `environment`, `service`,
`container`, or `component`.

- [ ] **Step 7: Stop the runtime**

Run:

```bash
pnpm docker:down
```

Expected: services stop cleanly.

- [ ] **Step 8: Run broad verification**

Run:

```bash
pnpm test
pnpm typecheck
```

Expected: PASS. If Docker is unavailable, record that live Docker verification was not run and keep
source-level verification passing.

- [ ] **Step 9: Final commit if live verification required fixes**

If Task 6 changed files, run:

```bash
git add docker-compose.yml infra/observability docs/development/local-runtime.md docs/templates/phase-15-local-compose-observability-evidence.md
git commit -m "fix(dev): stabilize local compose observability runtime"
```

If Task 6 made no file changes, do not create an empty commit.

## Self-Review Checklist

- [ ] Spec coverage: every Phase 15 goal maps to Tasks 2 through 6.
- [ ] TDD coverage: every source-owned behavior has a failing smoke test before implementation.
- [ ] Runtime visibility: `pnpm docker:ps` and `pnpm docker:logs` are documented.
- [ ] Fixed ports: API `4000`, web `3000`, Grafana `3001`, Loki `3100`, Prometheus `9090`.
- [ ] Local evidence: `.local/observability/audit` is ignored by git and mounted into API/Alloy.
- [ ] No production claims: docs state local Compose does not replace production observability.
- [ ] No fake metrics/traces: Prometheus probes are real; app metrics and app traces remain future work.
- [ ] Security: smoke sanitizer rejects secrets, raw logs, raw metrics, raw traces, raw prompts, raw tool arguments, callback query strings, and credential URLs.
- [ ] Verification: source smoke, generated evidence, Docker checks when available, `pnpm test`, and `pnpm typecheck` are run before completion.
