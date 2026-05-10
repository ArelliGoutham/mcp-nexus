import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoSensitivePhase2AdminEvidence,
  buildPhase2AdminReleaseReport,
  formatSafePhase2AdminReleaseError,
  runPhase2AdminReleaseReport,
} from './phase-2-admin-release-report.mjs';

test('builds a sanitized phase 2 admin release report with RBAC matrix evidence', () => {
  const report = buildPhase2AdminReleaseReport({
    now: () => new Date('2026-05-10T12:00:00.000Z'),
    releaseChecks: [
      {
        id: 'admin_portal_separate',
        label: 'Admin portal separation',
        status: 'pass',
        evidence: 'Admin routes use /admin path group',
      },
      {
        id: 'server_rbac',
        label: 'Server-side RBAC',
        status: 'pass',
        evidence: 'Admin API tests cover role gates',
      },
    ],
    rbacMatrix: [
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
    ],
    commandChecks: [
      {
        id: 'admin_route_test',
        label: 'pnpm --filter @pine-connect/api test -- admin-route.test.ts',
        status: 'pass',
        evidence: 'Admin route tests passed',
      },
    ],
  });

  assert.equal(report.generatedAt, '2026-05-10T12:00:00.000Z');
  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(report.markdown, /# Phase 2 Admin Release Evidence/u);
  assert.match(report.markdown, /Phase 2 admin release status: pass/u);
  assert.match(report.markdown, /\| pine_admin \| allow \| allow \| allow \|/u);
  assert.match(report.markdown, /\| end_user \| deny \| deny \| deny \|/u);
  assert.match(report.markdown, /Admin route tests passed/u);
  assert.doesNotThrow(() => assertNoSensitivePhase2AdminEvidence(report));
});

test('defaults command evidence to pending when caller has not supplied local command results', () => {
  const report = buildPhase2AdminReleaseReport({
    now: () => new Date('2026-05-10T12:00:00.000Z'),
    releaseChecks: [{ id: 'admin_docs', label: 'Admin docs', status: 'pass', evidence: 'Docs exist' }],
    rbacMatrix: [
      { role: 'pine_admin', readRegistry: 'allow', mutateRegistry: 'allow', viewSecurity: 'allow' },
    ],
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pending');
  assert.match(report.markdown, /Phase 2 admin command evidence status: pending/u);
  assert.match(
    report.markdown,
    /pnpm --filter @pine-connect\/api test -- admin-route.test.ts openapi-generation.test.ts/u,
  );
});

test('rejects sensitive evidence before markdown is returned', () => {
  assert.throws(
    () =>
      buildPhase2AdminReleaseReport({
        releaseChecks: [
          {
            id: 'unsafe',
            label: 'Unsafe evidence',
            status: 'pass',
            evidence: 'provider response body with token=raw',
          },
        ],
        rbacMatrix: [
          {
            role: 'pine_admin',
            readRegistry: 'allow',
            mutateRegistry: 'allow',
            viewSecurity: 'allow',
          },
        ],
      }),
    /sensitive phase 2 admin release evidence/i,
  );
});

test('rejects every required sensitive evidence category before markdown is returned', () => {
  for (const [category, unsafeEvidence] of [
    ['token value', 'access token value abc123'],
    ['cookie', 'cookie session=abc123'],
    ['auth code', 'authorization code abc123'],
    ['callback state', 'callback state abc123'],
    ['provider response body', 'provider response body contained raw JSON'],
    ['postgres/database URL', 'postgres://user:pass@example.test/db'],
    ['redis URL', 'redis://:pass@example.test:6379/0'],
    ['credentials in URL', 'https://user:pass@example.test/path'],
    ['user_id=', 'user_id=usr_123'],
    ['tenant_id=', 'tenant_id=tenant_123'],
    ['account_id=', 'account_id=acct_123'],
    ['client_id=', 'client_id=client_123'],
    ['raw bearer value', 'Bearer abc.def.ghi'],
    ['provider tokens', 'provider tokens abc123'],
    ['refresh tokens', 'refresh tokens abc123'],
    ['provider_token=', 'provider_token=abc123'],
    ['client_secret=', 'client_secret=shh123'],
    ['generic URL query string', 'https://api.example.test/callback?opaque=value'],
  ]) {
    let report;

    assert.throws(
      () => {
        report = buildPhase2AdminReleaseReport({
          releaseChecks: [
            {
              id: 'unsafe',
              label: `Unsafe ${category}`,
              status: 'pass',
              evidence: unsafeEvidence,
            },
          ],
          rbacMatrix: [
            {
              role: 'pine_admin',
              readRegistry: 'allow',
              mutateRegistry: 'allow',
              viewSecurity: 'allow',
            },
          ],
        });
      },
      /sensitive phase 2 admin release evidence/i,
      category,
    );
    assert.equal(report, undefined, category);
  }
});

test('runner returns blocked report when masking marker is missing without rendering sensitive marker names', async () => {
  const files = new Map([
    [
      'apps/api/src/routes/admin-route.ts',
      '/admin/session /admin/registry/summary /admin/audit-events /admin/operations/summary /admin/providers /admin/tools/:toolId/status admin_registry_mutation_denied',
    ],
    [
      'apps/api/src/__tests__/admin-route.test.ts',
      'pine_admin pine_security_admin pine_readonly_admin end_user admin_registry_mutation_denied',
    ],
    [
      'apps/api/src/__tests__/openapi-generation.test.ts',
      '/admin/session /admin/audit-events /admin/operations/summary /admin/tools/{toolId}/status',
    ],
    [
      'apps/docs/docs/operations/admin-dashboard.md',
      'Slice 21 Slice 22 Slice 23 Slice 24 Slice 25 Slice 26',
    ],
    [
      'docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md',
      'Phase 2 Release Criteria Slice 27',
    ],
    [
      'docs/product/2026-05-05-pine-connect-phase-tracker.md',
      'Complete Slice 21 Complete Slice 22 Complete Slice 23 Complete Slice 24 Complete Slice 25 Complete Slice 26',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-current-admin-session-and-capabilities.api.mdx',
      'read-current-admin-session-and-capabilities GET /admin/session',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-masked-audit-events-for-admin-security-views.api.mdx',
      'list-masked-audit-events-for-admin-security-views GET /admin/audit-events',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-safe-operations-health-summary-for-admin-views.api.mdx',
      'read-safe-operations-health-summary-for-admin-views GET /admin/operations/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-admin-registry-aggregate-counts.api.mdx',
      'read-admin-registry-aggregate-counts GET /admin/registry/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-provider-companies-for-admin-registry-views.api.mdx',
      'list-provider-companies-for-admin-registry-views GET /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/create-a-provider-company-in-the-admin-registry.api.mdx',
      'create-a-provider-company-in-the-admin-registry POST /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/discover-mcp-tools-from-one-configured-endpoint.api.mdx',
      'discover-mcp-tools-from-one-configured-endpoint POST /admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools/discover',
    ],
    [
      'apps/docs/docs/api-reference/generated/update-provider-company-status.api.mdx',
      'update-provider-company-status PATCH /admin/providers/{providerSlug}/status',
    ],
    [
      'apps/docs/docs/api-reference/generated/update-mcp-tool-status.api.mdx',
      'update-mcp-tool-status PATCH /admin/tools/{toolId}/status',
    ],
  ]);
  let writtenMarkdown = '';

  const report = await runPhase2AdminReleaseReport({
    sourceRoot: '/repo',
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
      readFile: async (filePath) => {
        const relativePath = filePath.replace('/repo/', '');
        if (!files.has(relativePath)) {
          throw new Error(`missing ${relativePath}`);
        }
        return files.get(relativePath);
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.status, 'blocked');
  assert.match(
    writtenMarkdown,
    /Missing one or more required committed artifact markers for this release check\./u,
  );
  assert.doesNotMatch(writtenMarkdown, /provider response body/u);
});

test('runner returns blocked report when generated registry or mutation OpenAPI docs are missing', async () => {
  const files = new Map([
    [
      'apps/api/src/routes/admin-route.ts',
      '/admin/session /admin/registry/summary /admin/audit-events /admin/operations/summary /admin/providers /admin/tools/:toolId/status admin_registry_mutation_denied',
    ],
    [
      'apps/api/src/__tests__/admin-route.test.ts',
      'pine_admin pine_security_admin pine_readonly_admin end_user admin_registry_mutation_denied provider response body',
    ],
    [
      'apps/api/src/__tests__/openapi-generation.test.ts',
      '/admin/session /admin/audit-events /admin/operations/summary /admin/registry/summary /admin/providers /admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools/discover /admin/providers/{providerSlug}/status /admin/tools/{toolId}/status',
    ],
    [
      'apps/docs/docs/operations/admin-dashboard.md',
      'Slice 21 Slice 22 Slice 23 Slice 24 Slice 25 Slice 26 Masking boundary',
    ],
    [
      'docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md',
      'Phase 2 Release Criteria Slice 27',
    ],
    [
      'docs/product/2026-05-05-pine-connect-phase-tracker.md',
      'Complete Slice 21 Complete Slice 22 Complete Slice 23 Complete Slice 24 Complete Slice 25 Complete Slice 26',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-current-admin-session-and-capabilities.api.mdx',
      'read-current-admin-session-and-capabilities GET /admin/session',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-masked-audit-events-for-admin-security-views.api.mdx',
      'list-masked-audit-events-for-admin-security-views GET /admin/audit-events',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-safe-operations-health-summary-for-admin-views.api.mdx',
      'read-safe-operations-health-summary-for-admin-views GET /admin/operations/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-admin-registry-aggregate-counts.api.mdx',
      'read-admin-registry-aggregate-counts GET /admin/registry/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-provider-companies-for-admin-registry-views.api.mdx',
      'list-provider-companies-for-admin-registry-views GET /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/create-a-provider-company-in-the-admin-registry.api.mdx',
      'create-a-provider-company-in-the-admin-registry POST /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/discover-mcp-tools-from-one-configured-endpoint.api.mdx',
      'discover-mcp-tools-from-one-configured-endpoint POST /admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools/discover',
    ],
    [
      'apps/docs/docs/api-reference/generated/update-provider-company-status.api.mdx',
      'update-provider-company-status PATCH /admin/providers/{providerSlug}/status',
    ],
  ]);
  let writtenMarkdown = '';

  const report = await runPhase2AdminReleaseReport({
    sourceRoot: '/repo',
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
      readFile: async (filePath) => {
        const relativePath = filePath.replace('/repo/', '');
        return files.get(relativePath) ?? '';
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.status, 'blocked');
  assert.match(
    writtenMarkdown,
    /Missing one or more required committed artifact markers for this release check\./u,
  );
  assert.doesNotThrow(() => assertNoSensitivePhase2AdminEvidence(report));
});

test('formats unsafe errors without echoing secret-bearing text', () => {
  assert.equal(
    formatSafePhase2AdminReleaseError(
      new Error('failed with postgres://user:pass@example/db and callback state=raw'),
    ),
    'Phase 2 admin release validation failed. Check local source, docs, and generated API artifacts.',
  );
});

test('runner writes a sanitized evidence file from committed artifacts', async () => {
  const files = new Map([
    [
      'apps/api/src/routes/admin-route.ts',
      '/admin/session /admin/registry/summary /admin/audit-events /admin/operations/summary /admin/providers /admin/tools/:toolId/status admin_registry_mutation_denied',
    ],
    [
      'apps/api/src/__tests__/admin-route.test.ts',
      'pine_admin pine_security_admin pine_readonly_admin end_user admin_registry_mutation_denied provider response body',
    ],
    [
      'apps/api/src/__tests__/openapi-generation.test.ts',
      '/admin/session /admin/audit-events /admin/operations/summary /admin/tools/{toolId}/status',
    ],
    [
      'apps/docs/docs/operations/admin-dashboard.md',
      'Slice 21 Slice 22 Slice 23 Slice 24 Slice 25 Slice 26 Masking boundary',
    ],
    [
      'docs/product/2026-05-10-pine-connect-phase-2-management-dashboard.md',
      'Phase 2 Release Criteria Slice 27',
    ],
    [
      'docs/product/2026-05-05-pine-connect-phase-tracker.md',
      'Complete Slice 21 Complete Slice 22 Complete Slice 23 Complete Slice 24 Complete Slice 25 Complete Slice 26',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-current-admin-session-and-capabilities.api.mdx',
      'read-current-admin-session-and-capabilities GET /admin/session',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-masked-audit-events-for-admin-security-views.api.mdx',
      'list-masked-audit-events-for-admin-security-views GET /admin/audit-events',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-safe-operations-health-summary-for-admin-views.api.mdx',
      'read-safe-operations-health-summary-for-admin-views GET /admin/operations/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/read-admin-registry-aggregate-counts.api.mdx',
      'read-admin-registry-aggregate-counts GET /admin/registry/summary',
    ],
    [
      'apps/docs/docs/api-reference/generated/list-provider-companies-for-admin-registry-views.api.mdx',
      'list-provider-companies-for-admin-registry-views GET /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/create-a-provider-company-in-the-admin-registry.api.mdx',
      'create-a-provider-company-in-the-admin-registry POST /admin/providers',
    ],
    [
      'apps/docs/docs/api-reference/generated/discover-mcp-tools-from-one-configured-endpoint.api.mdx',
      'discover-mcp-tools-from-one-configured-endpoint POST /admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools/discover',
    ],
    [
      'apps/docs/docs/api-reference/generated/update-provider-company-status.api.mdx',
      'update-provider-company-status PATCH /admin/providers/{providerSlug}/status',
    ],
    [
      'apps/docs/docs/api-reference/generated/update-mcp-tool-status.api.mdx',
      'update-mcp-tool-status PATCH /admin/tools/{toolId}/status',
    ],
  ]);
  let writtenMarkdown = '';

  const report = await runPhase2AdminReleaseReport({
    sourceRoot: '/repo',
    env: {
      PHASE2_ADMIN_COMMAND_CHECKS_JSON: JSON.stringify([
        {
          id: 'admin_route_test',
          label: 'pnpm --filter @pine-connect/api test -- admin-route.test.ts',
          status: 'pass',
          evidence: 'Admin tests passed',
        },
      ]),
    },
    fileSystem: {
      mkdir: async () => undefined,
      writeFile: async (_outputPath, contents) => {
        writtenMarkdown = contents;
      },
      readFile: async (filePath) => {
        const relativePath = filePath.replace('/repo/', '');
        if (!files.has(relativePath)) {
          throw new Error(`missing ${relativePath}`);
        }
        return files.get(relativePath);
      },
    },
    logger: { log: () => undefined },
  });

  assert.equal(report.status, 'pass');
  assert.equal(report.commandStatus, 'pass');
  assert.match(writtenMarkdown, /Phase 2 admin release status: pass/u);
  assert.match(writtenMarkdown, /Admin tests passed/u);
});
