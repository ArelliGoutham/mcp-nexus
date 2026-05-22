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

test('blocks safely when configured OAuth validation target is unreachable', async () => {
  const report = await buildPhase10OauthProtocolValidationReport({
    baseUrl: 'https://api.mcp-nexus.test/mcp?access_token=secret-token&state=secret-state',
    fetchImpl: async () => {
      throw new Error('connect ECONNREFUSED https://api.mcp-nexus.test/mcp?access_token=secret-token');
    },
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.equal(
    report.checks.every((check) => check.status === 'blocked_missing_config'),
    true,
  );
  assert.match(report.markdown, /configured validation target was not reachable/u);
  assert.doesNotMatch(report.markdown, /access_token|secret-token|secret-state|\?/u);
});

test('passes against a standards-shaped mocked OAuth and MCP target', async () => {
  const requests = [];
  const responses = new Map([
    [
      'https://api.mcp-nexus.test/.well-known/oauth-protected-resource',
      jsonResponse({
        resource: 'https://api.mcp-nexus.test/mcp',
        authorization_servers: ['https://auth.mcp-nexus.test'],
        scopes_supported: ['mcp:tools.read', 'mcp:tools.call'],
      }),
    ],
    [
      'https://auth.mcp-nexus.test/.well-known/oauth-authorization-server',
      jsonResponse({
        issuer: 'https://auth.mcp-nexus.test',
        authorization_endpoint: 'https://auth.mcp-nexus.test/oauth/authorize',
        token_endpoint: 'https://auth.mcp-nexus.test/oauth/token',
        registration_endpoint: 'https://auth.mcp-nexus.test/oauth/register',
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
      'https://auth.mcp-nexus.test/oauth/register',
      jsonResponse({ client_id: 'generated-client-id' }, { status: 201 }),
    ],
    [
      'https://auth.mcp-nexus.test/oauth/token',
      jsonResponse({ error: 'invalid_request' }, { status: 400 }),
    ],
  ]);

  const report = await buildPhase10OauthProtocolValidationReport({
    allowDcrMutation: true,
    baseUrl: 'https://api.mcp-nexus.test',
    fetchImpl: async (url, init) => {
      const requestUrl = typeof url === 'string' ? url : url.url;
      requests.push({ headers: init?.headers, method: init?.method, url: requestUrl });
      if (requestUrl.endsWith('/oauth/register')) {
        assert.equal(init?.method, 'POST');
        assert.deepEqual(JSON.parse(String(init?.body)).redirect_uris, [
          'http://127.0.0.1:11206/oauth/callback',
        ]);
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
    redirectUri: 'http://127.0.0.1:11206/oauth/callback',
  });

  assert.equal(report.status, 'automated_pass');
  assert.equal(report.checks.every((check) => check.status === 'automated_pass'), true);
  const mcpChallengeRequest = requests.find((request) => request.url === 'https://api.mcp-nexus.test/mcp');
  assert.equal(mcpChallengeRequest?.headers?.accept, 'application/json, text/event-stream');
  assert.equal(mcpChallengeRequest?.headers?.['mcp-protocol-version'], '2025-11-25');
  assert.match(report.markdown, /Dynamic client registration accepted sanitized metadata/u);
  assert.match(report.markdown, /Token endpoint rejected malformed request safely/u);
});

test('blocks dynamic client registration unless mutation guard and safe redirect are configured', async () => {
  const report = await buildPhase10OauthProtocolValidationReport({
    baseUrl: 'https://api.mcp-nexus.test',
    fetchImpl: async (url) => {
      const requestUrl = typeof url === 'string' ? url : url.url;
      if (requestUrl.endsWith('/.well-known/oauth-protected-resource')) {
        return jsonResponse({
          resource: 'https://api.mcp-nexus.test/mcp',
          authorization_servers: ['https://auth.mcp-nexus.test'],
        });
      }
      if (requestUrl === 'https://auth.mcp-nexus.test/.well-known/oauth-authorization-server') {
        return jsonResponse({
          issuer: 'https://auth.mcp-nexus.test',
          authorization_endpoint: 'https://auth.mcp-nexus.test/oauth/authorize',
          token_endpoint: 'https://auth.mcp-nexus.test/oauth/token',
          registration_endpoint: 'https://auth.mcp-nexus.test/oauth/register',
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
        });
      }
      if (requestUrl.endsWith('/mcp')) {
        return new Response('', {
          status: 401,
          headers: {
            'www-authenticate':
              'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"',
          },
        });
      }
      if (requestUrl.endsWith('/oauth/register')) {
        throw new Error('DCR should not run without explicit mutation guard');
      }
      if (requestUrl.endsWith('/oauth/token')) {
        return jsonResponse({ error: 'invalid_request' }, { status: 400 });
      }
      return new Response('not found', { status: 404 });
    },
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.equal(
    report.checks.find((check) => check.id === 'dynamic_client_registration')?.status,
    'blocked_missing_config',
  );
  assert.match(report.markdown, /PHASE10_ALLOW_DCR_MUTATION/u);
});

test('accepts IPv6 loopback redirect URIs for guarded dynamic client registration', async () => {
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ body: options.body, url });
    if (url === 'https://api.mcp-nexus.test/.well-known/oauth-protected-resource') {
      return jsonResponse({
        authorization_servers: ['https://auth.mcp-nexus.test'],
        resource: 'https://api.mcp-nexus.test/mcp',
      });
    }
    if (url === 'https://auth.mcp-nexus.test/.well-known/oauth-authorization-server') {
      return jsonResponse({
        authorization_endpoint: 'https://auth.mcp-nexus.test/oauth/authorize',
        code_challenge_methods_supported: ['S256'],
        issuer: 'https://auth.mcp-nexus.test',
        registration_endpoint: 'https://auth.mcp-nexus.test/oauth/register',
        response_types_supported: ['code'],
        token_endpoint: 'https://auth.mcp-nexus.test/oauth/token',
      });
    }
    if (url === 'https://api.mcp-nexus.test/mcp') {
      return new Response('', {
        status: 401,
        headers: {
          'www-authenticate':
            'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"',
        },
      });
    }
    if (url === 'https://auth.mcp-nexus.test/oauth/register') {
      return jsonResponse({ client_id: 'validation-client' }, { status: 201 });
    }
    if (url === 'https://auth.mcp-nexus.test/oauth/token') {
      return jsonResponse({ error: 'invalid_request' }, { status: 400 });
    }
    throw new Error(`Unexpected URL ${url}`);
  };

  const report = await buildPhase10OauthProtocolValidationReport({
    allowDcrMutation: true,
    baseUrl: 'https://api.mcp-nexus.test',
    fetchImpl,
    redirectUri: 'http://[::1]:11206/oauth/callback',
  });

  assert.equal(report.status, 'automated_pass');
  assert.equal(
    JSON.parse(requests.find((request) => request.url.endsWith('/oauth/register')).body).redirect_uris[0],
    'http://[::1]:11206/oauth/callback',
  );
});

test('uses protected-resource authorization server discovery for metadata lookup', async () => {
  const requestedUrls = [];
  const report = await buildPhase10OauthProtocolValidationReport({
    allowDcrMutation: true,
    baseUrl: 'https://api.mcp-nexus.test',
    fetchImpl: async (url) => {
      const requestUrl = typeof url === 'string' ? url : url.url;
      requestedUrls.push(requestUrl);
      if (requestUrl.endsWith('/.well-known/oauth-protected-resource')) {
        return jsonResponse({
          resource: 'https://api.mcp-nexus.test/mcp',
          authorization_servers: ['https://auth.mcp-nexus.test'],
        });
      }
      if (requestUrl === 'https://auth.mcp-nexus.test/.well-known/oauth-authorization-server') {
        return jsonResponse({
          issuer: 'https://auth.mcp-nexus.test',
          authorization_endpoint: 'https://auth.mcp-nexus.test/oauth/authorize',
          token_endpoint: 'https://auth.mcp-nexus.test/oauth/token',
          registration_endpoint: 'https://auth.mcp-nexus.test/oauth/register',
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
        });
      }
      return new Response('not found', { status: 404 });
    },
    redirectUri: 'http://127.0.0.1:11206/oauth/callback',
  });

  assert.equal(
    requestedUrls.includes('https://api.mcp-nexus.test/.well-known/oauth-authorization-server'),
    false,
  );
  assert.equal(
    report.checks.find((check) => check.id === 'authorization_server_metadata')?.status,
    'automated_pass',
  );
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
  for (const sample of sensitiveEvidenceSamples) {
    assert.throws(
      () => assertNoSensitivePhase10OauthProtocolEvidence(sample),
      /sensitive Phase 10 OAuth protocol evidence/u,
    );
  }
});

const sensitiveEvidenceSamples = [
  'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
  'Cookie: KEYCLOAK_SESSION=secret-session',
  'api_key=secret-api-key',
  '{"apiKey":"secret-api-key"}',
  'password=hunter2',
  'provider_token=secret-provider-token',
  '{"providerToken":"secret-provider-token"}',
  'https://user:password@example.test/oauth/callback',
  'https://localhost/oauth/callback?code=abc&state=secret',
];

function jsonResponse(body, options = {}) {
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: { 'content-type': 'application/json' },
  });
}
