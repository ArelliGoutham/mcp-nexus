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
  assert.match(report.markdown, /Hosted AI-client UI status: not_validated/u);
});

test('passes remote MCP client simulation against a mocked authenticated MCP target', async () => {
  const requests = [];
  const report = await buildPhase10RemoteMcpClientReport({
    bearerToken: 'test-bearer-token',
    fetchImpl: async (url, init) => {
      requests.push({ body: init?.body, headers: init?.headers, url: String(url) });
      if (!init?.headers?.authorization) {
        return new Response('', {
          status: 401,
          headers: { 'www-authenticate': 'Bearer resource_metadata="https://api.mcp-nexus.test/.well-known/oauth-protected-resource"' },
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
        assert.equal(parsed.params.name, 'local_test_echo__echo');
        assert.deepEqual(parsed.params.arguments, {});
        return jsonRpcResponse(parsed.id, {
          content: [{ type: 'text', text: 'safe tool call completed' }],
        });
      }

      return jsonRpcResponse(parsed.id ?? 0, { error: 'unsupported' }, { status: 400 });
    },
    mcpUrl: 'https://api.mcp-nexus.test/mcp',
    safeToolName: 'local_test_echo__echo',
  });

  assert.equal(report.status, 'protocol_boundary_pass');
  assert.equal(report.hostedUiStatus, 'not_validated');
  assert.equal(
    report.checks
      .filter((check) => check.id !== 'hosted_ai_client_ui_boundary')
      .every((check) => check.status === 'protocol_boundary_pass'),
    true,
  );
  assert.equal(requests.length, 4);
  assert.match(report.markdown, /Remote MCP initialize returned protocol version and server info/u);
  assert.match(report.markdown, /Safe tool-call probe returned MCP content without raw arguments/u);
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
  assert.equal(requests.length, 3);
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
  assert.throws(
    () =>
      assertNoSensitivePhase10RemoteMcpEvidence(
        'Authorization: Bearer abcdefghijklmnopqrstuvwxyz',
      ),
    /sensitive Phase 10 remote MCP evidence/u,
  );
});

function jsonRpcResponse(id, result, options = {}) {
  return new Response(JSON.stringify({ id, jsonrpc: '2.0', result }), {
    status: options.status ?? 200,
    headers: { 'content-type': 'application/json' },
  });
}
