import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import {
  assertNoSensitivePhase10RemoteMcpEvidence,
  buildPhase10RemoteMcpClientReport,
  defaultPhase10RemoteMcpClientOutputPath,
  phase10RemoteMcpCheckIds,
  runPhase10RemoteMcpClientReport,
} from './phase-10-remote-mcp-client-report.mjs';

test('exports required remote MCP client simulation check IDs', () => {
  assert.deepEqual(phase10RemoteMcpCheckIds, [
    'target_configuration',
    'auth_material_boundary',
    'remote_mcp_initialize',
    'remote_mcp_tools_list',
    'remote_mcp_safe_tool_call',
    'negative_missing_bearer',
    'negative_invalid_token_or_missing_scope',
    'negative_denied_tool',
    'negative_unavailable_target',
    'hosted_ai_client_ui_boundary',
  ]);
});

test('blocks remote MCP simulation when target URL is missing', async () => {
  const report = await buildPhase10RemoteMcpClientReport({
    bearerToken: '',
    fetchImpl: async () => {
      throw new Error('fetch should not run without target URL');
    },
    mcpUrl: '',
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.match(report.markdown, /PHASE10_REMOTE_MCP_URL/u);
  assert.match(report.markdown, /Hosted AI-client UI status: hosted_ui_not_validated/u);
  assert.doesNotMatch(report.markdown, /\bnot_validated\b/u);
});

test('blocks safely when configured remote MCP primary URL is unreachable during initialize', async () => {
  const report = await buildPhase10RemoteMcpClientReport({
    bearerToken: 'configured-bearer-token',
    fetchImpl: async () => {
      throw new Error('fetch failed: connect ECONNREFUSED api.mcp-nexus.test');
    },
    mcpUrl: 'https://api.mcp-nexus.test/mcp?access_token=secret-token',
    safeToolName: 'local_test_echo__echo',
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.equal(
    report.checks.some((check) => check.status === 'automated_fail'),
    false,
  );
  assert.equal(
    report.checks.find((check) => check.id === 'remote_mcp_initialize')?.status,
    'blocked_missing_config',
  );
  assert.match(report.markdown, /configured remote MCP target was not reachable/u);
  assert.doesNotMatch(report.markdown, /configured-bearer-token|access_token|secret-token|\?/u);
});

test('passes remote MCP client simulation against a mocked authenticated MCP target using Streamable HTTP conventions', async () => {
  const requests = [];
  const report = await buildPhase10RemoteMcpClientReport({
    bearerToken: 'test-bearer-token',
    fetchImpl: async (url, init) => {
      requests.push({ body: init?.body, headers: init?.headers, url: String(url) });
      if (String(url) === 'https://unavailable.mcp-nexus.test/mcp') {
        throw new Error('configured unavailable probe target is unreachable');
      }
      if (!init?.headers?.authorization) {
        return new Response('', {
          status: 401,
          headers: { 'www-authenticate': 'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"' },
        });
      }
      if (init.headers.authorization === 'Bearer invalid-or-missing-scope-token') {
        return jsonRpcResponse(null, { error: 'invalid token' }, { status: 403 });
      }
      const parsed = JSON.parse(String(init?.body ?? '{}'));

      if (parsed.method === 'initialize') {
        return jsonRpcResponse(parsed.id, {
          capabilities: { tools: { listChanged: true } },
          protocolVersion: '2025-11-25',
          serverInfo: { name: 'mcp-nexus', version: 'test' },
        }, { headers: { 'mcp-session-id': 'session-123' } });
      }

      if (parsed.method === 'notifications/initialized') {
        return new Response('', { status: 202 });
      }

      if (parsed.method === 'tools/list') {
        return sseJsonRpcResponse(parsed.id, {
          tools: [
            {
              name: 'local_test_echo__echo',
              description: 'Echo test input.',
              inputSchema: { type: 'object', properties: {} },
            },
          ],
        });
      }

      if (parsed.method === 'tools/call') {
        if (parsed.params.name === 'admin_delete_everything') {
          return jsonRpcResponse(parsed.id, null, {
            body: { error: { code: -32001, message: 'tool denied' }, id: parsed.id, jsonrpc: '2.0' },
          });
        }
        assert.equal(parsed.params.name, 'local_test_echo__echo');
        assert.deepEqual(parsed.params.arguments, {});
        return jsonRpcResponse(parsed.id, {
          content: [{ type: 'text', text: 'safe tool call completed' }],
        });
      }

      return jsonRpcResponse(parsed.id ?? 0, { error: 'unsupported' }, { status: 400 });
    },
    deniedToolName: 'admin_delete_everything',
    invalidBearerToken: 'invalid-or-missing-scope-token',
    mcpUrl: 'https://api.mcp-nexus.test/mcp',
    safeToolName: 'local_test_echo__echo',
    unavailableMcpUrl: 'https://unavailable.mcp-nexus.test/mcp',
  });

  assert.equal(report.status, 'protocol_boundary_pass');
  assert.equal(report.hostedUiStatus, 'hosted_ui_not_validated');
  assert.equal(
    report.checks
      .filter((check) => check.id !== 'hosted_ai_client_ui_boundary')
      .every((check) => check.status === 'protocol_boundary_pass'),
    true,
  );
  assert.equal(requests.length, 8);
  const authenticatedRequests = requests.filter((request) => request.headers?.authorization === 'Bearer test-bearer-token');
  assert.equal(authenticatedRequests.every((request) => request.headers.accept === 'application/json, text/event-stream'), true);
  assert.equal(authenticatedRequests.every((request) => request.headers['mcp-protocol-version'] === '2025-11-25'), true);
  assert.equal(requests[0].headers['mcp-session-id'], undefined);
  assert.equal(
    authenticatedRequests
      .slice(1)
      .every((request) => request.headers['mcp-session-id'] === 'session-123'),
    true,
  );
  assert.equal(JSON.parse(String(requests[1].body)).method, 'notifications/initialized');
  assert.equal(JSON.parse(String(requests[2].body)).method, 'tools/list');
  assert.match(report.markdown, /Remote MCP initialize returned protocol version and server info/u);
  assert.match(report.markdown, /Safe tool-call probe returned MCP content without raw arguments/u);
  assert.match(report.markdown, /Invalid bearer or missing-scope credential was rejected/u);
  assert.match(report.markdown, /Denied tool-call probe was rejected safely/u);
  assert.match(report.markdown, /Unavailable MCP target probe failed safely/u);
});

test('blocks authenticated safe tool call when no explicit safe tool name is configured', async () => {
  const requests = [];
  const report = await buildPhase10RemoteMcpClientReport({
    bearerToken: 'test-bearer-token',
    fetchImpl: async (url, init) => {
      requests.push({ body: init?.body, headers: init?.headers, url: String(url) });
      if (!init?.headers?.authorization) {
        return new Response('', {
          status: 401,
          headers: {
            'www-authenticate':
              'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"',
          },
        });
      }
      const parsed = JSON.parse(String(init?.body ?? '{}'));
      if (parsed.method === 'initialize') {
        return jsonRpcResponse(parsed.id, {
          capabilities: { tools: { listChanged: true } },
          protocolVersion: '2025-11-25',
          serverInfo: { name: 'mcp-nexus', version: 'test' },
        });
      }
      if (parsed.method === 'tools/list') {
        return jsonRpcResponse(parsed.id, {
          tools: [{ name: 'first_tool_is_not_implicitly_safe', inputSchema: { type: 'object' } }],
        });
      }
      if (parsed.method === 'tools/call') {
        throw new Error('tools/call must not run without PHASE10_REMOTE_MCP_SAFE_TOOL_NAME');
      }
      return jsonRpcResponse(parsed.id ?? 0, {});
    },
    mcpUrl: 'https://api.mcp-nexus.test/mcp',
  });

  assert.equal(report.status, 'blocked_missing_config');
  assert.equal(
    report.checks.find((check) => check.id === 'remote_mcp_safe_tool_call')?.status,
    'blocked_missing_config',
  );
  assert.match(report.markdown, /PHASE10_REMOTE_MCP_SAFE_TOOL_NAME/u);
  assert.equal(requests.length, 4);
  assert.equal(
    report.checks.find((check) => check.id === 'negative_invalid_token_or_missing_scope')?.status,
    'blocked_missing_config',
  );
  assert.equal(
    report.checks.find((check) => check.id === 'negative_denied_tool')?.status,
    'blocked_missing_config',
  );
  assert.equal(
    report.checks.find((check) => check.id === 'negative_unavailable_target')?.status,
    'blocked_missing_config',
  );
});

test('writes deterministic remote MCP client evidence', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'phase-10-remote-mcp-'));
  const outputPath = path.join(outputDir, 'phase-10-remote-mcp-client-evidence.md');

  try {
    const report = await runPhase10RemoteMcpClientReport({
      bearerToken: '',
      mcpUrl: '',
      outputPath,
    });
    const written = await readFile(outputPath, 'utf8');

    assert.equal(written, report.markdown);
    assert.match(written, /# Phase 10 Remote MCP Client Simulation Evidence/u);
  } finally {
    await rm(outputDir, { force: true, recursive: true });
  }
});

test('default output path stays under docs templates', () => {
  assert.equal(
    defaultPhase10RemoteMcpClientOutputPath,
    'docs/templates/phase-10-remote-mcp-client-evidence.md',
  );
});

test('rejects sensitive remote MCP client evidence', () => {
  for (const sample of sensitiveEvidenceSamples) {
    assert.throws(
      () => assertNoSensitivePhase10RemoteMcpEvidence(sample),
      /sensitive Phase 10 remote MCP evidence/u,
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

function jsonRpcResponse(id, result, options = {}) {
  return new Response(JSON.stringify(options.body ?? { id, jsonrpc: '2.0', result }), {
    status: options.status ?? 200,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
  });
}

function sseJsonRpcResponse(id, result, options = {}) {
  return new Response(`event: message\ndata: ${JSON.stringify({ id, jsonrpc: '2.0', result })}\n\n`, {
    status: options.status ?? 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}
