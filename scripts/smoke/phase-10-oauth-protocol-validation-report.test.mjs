import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase10OauthProtocolEvidence,
  buildPhase10OauthProtocolValidationReport,
  defaultPhase10OauthProtocolValidationOutputPath,
  phase10OauthProtocolCheckIds,
  runPhase10OauthProtocolValidationReport,
} from './phase-10-oauth-protocol-validation-report.mjs';

test('exports the required OAuth protocol check IDs', () => {
  assert.deepEqual(phase10OauthProtocolCheckIds, [
    'target_configuration',
    'oauth_protected_resource_metadata',
    'authorization_server_metadata',
    'www_authenticate_challenge',
    'dynamic_client_registration',
    'token_endpoint_safety',
  ]);
});

test('blocks validation when no target base URL is configured', async () => {
  const report = await buildPhase10OauthProtocolValidationReport({
    baseUrl: '',
    fetchImpl: async () => {
      throw new Error('fetch should not run without a target');
    },
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.match(report.markdown, /Phase 10 OAuth protocol validation status: blocked_missing_config/u);
  assert.match(report.markdown, /PHASE10_VALIDATION_BASE_URL/u);
});

test('passes against a standards-shaped mocked OAuth and MCP target', async () => {
  const responses = new Map([
    [
      'https://api.mcp-nexus.test/.well-known/oauth-protected-resource',
      jsonResponse({
        resource: 'https://api.mcp-nexus.test/mcp',
        authorization_servers: ['https://api.mcp-nexus.test'],
        scopes_supported: ['mcp:tools.read', 'mcp:tools.call'],
      }),
    ],
    [
      'https://api.mcp-nexus.test/.well-known/oauth-authorization-server',
      jsonResponse({
        issuer: 'https://api.mcp-nexus.test',
        authorization_endpoint: 'https://api.mcp-nexus.test/oauth/authorize',
        token_endpoint: 'https://api.mcp-nexus.test/oauth/token',
        registration_endpoint: 'https://api.mcp-nexus.test/oauth/register',
        response_types_supported: ['code'],
        code_challenge_methods_supported: ['S256'],
      }),
    ],
    [
      'https://api.mcp-nexus.test/mcp',
      new Response('', {
        status: 401,
        headers: {
          'www-authenticate':
            'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"',
        },
      }),
    ],
    [
      'https://api.mcp-nexus.test/oauth/register',
      jsonResponse({ client_id: 'generated-client-id' }, { status: 201 }),
    ],
    [
      'https://api.mcp-nexus.test/oauth/token',
      jsonResponse({ error: 'invalid_request' }, { status: 400 }),
    ],
  ]);

  const report = await buildPhase10OauthProtocolValidationReport({
    baseUrl: 'https://api.mcp-nexus.test',
    fetchImpl: async (url, init) => {
      const requestUrl = typeof url === 'string' ? url : url.url;
      if (requestUrl.endsWith('/oauth/register')) {
        assert.equal(init?.method, 'POST');
      }
      if (requestUrl.endsWith('/oauth/token')) {
        assert.equal(init?.method, 'POST');
      }
      const response = responses.get(requestUrl);
      if (!response) {
        return new Response('not found', { status: 404 });
      }
      return response.clone();
    },
  });

  assert.equal(report.status, 'automated_pass');
  assert.equal(report.checks.every((check) => check.status === 'automated_pass'), true);
  assert.match(report.markdown, /Dynamic client registration accepted sanitized metadata/u);
  assert.match(report.markdown, /Token endpoint rejected malformed request safely/u);
});

test('writes deterministic OAuth protocol evidence', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-10-oauth-protocol-'));
  const outputPath = path.join(outputDir, 'phase-10-oauth-protocol-validation-evidence.md');

  try {
    const report = await runPhase10OauthProtocolValidationReport({
      baseUrl: '',
      outputPath,
    });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(written, report.markdown);
    assert.match(written, /# Phase 10 OAuth Protocol Validation Evidence/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(
    defaultPhase10OauthProtocolValidationOutputPath,
    'docs/templates/phase-10-oauth-protocol-validation-evidence.md',
  );
});

test('rejects sensitive OAuth protocol evidence', () => {
  assert.throws(
    () =>
      assertNoSensitivePhase10OauthProtocolEvidence(
        'https://localhost/oauth/callback?code=abc&state=secret',
      ),
    /sensitive Phase 10 OAuth protocol evidence/u,
  );
});

function jsonResponse(body, options = {}) {
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: { 'content-type': 'application/json' },
  });
}
