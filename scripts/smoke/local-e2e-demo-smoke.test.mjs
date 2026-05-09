import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { test } from 'node:test';

const expectedManagementTools = [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
];
const expectedExternalTool = 'local_test_echo__echo';
const echoValidationMessage = 'pine-connect-local-validation';

test('local MCP fixture serves echo calls and records received calls', async () => {
  const { createLocalMcpFixtureServer } = await import(
    `./local-mcp-fixture.mjs?fixture-echo=${Date.now()}`
  );
  const fixture = await createLocalMcpFixtureServer({ host: '127.0.0.1', port: 0 });

  try {
    const response = await fetch(fixture.url, {
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'fixture-echo',
        method: 'tools/call',
        params: { name: 'echo', arguments: { message: 'hello' } },
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
    const body = await response.json();

    assert.equal(response.ok, true);
    assert.equal(body.result.structuredContent.message, 'hello');
    assert.equal(body.result.content[0].text, 'hello');
    assert.equal(fixture.receivedCalls.length, 1);
    assert.deepEqual(fixture.receivedCalls[0], {
      name: 'echo',
      arguments: { message: 'hello' },
    });
  } finally {
    await fixture.close();
  }
});

test('local MCP fixture returns safe JSON-RPC errors for unsupported tools', async () => {
  const { createLocalMcpFixtureServer } = await import(
    `./local-mcp-fixture.mjs?fixture-error=${Date.now()}`
  );
  const fixture = await createLocalMcpFixtureServer({ host: '127.0.0.1', port: 0 });

  try {
    const response = await fetch(fixture.url, {
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'fixture-unsupported-tool',
        method: 'tools/call',
        params: { name: 'not_echo', arguments: { message: 'hello' } },
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
    const body = await response.json();

    assert.equal(response.ok, true);
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.id, 'fixture-unsupported-tool');
    assert.equal(body.error.code, -32602);
    assert.match(body.error.message, /Unsupported tool/u);
    assert.equal(JSON.stringify(body).includes('hello'), false);
    assert.equal(fixture.receivedCalls.length, 0);
  } finally {
    await fixture.close();
  }
});

test('local MCP fixture returns safe JSON-RPC errors for unsupported methods', async () => {
  const { createLocalMcpFixtureServer } = await import(
    `./local-mcp-fixture.mjs?fixture-method-error=${Date.now()}`
  );
  const fixture = await createLocalMcpFixtureServer({ host: '127.0.0.1', port: 0 });

  try {
    const response = await fetch(fixture.url, {
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'fixture-unsupported-method',
        method: 'resources/list',
        params: {},
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
    const body = await response.json();

    assert.equal(response.ok, true);
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.id, 'fixture-unsupported-method');
    assert.equal(body.error.code, -32601);
    assert.match(body.error.message, /Unsupported JSON-RPC method/u);
    assert.equal(fixture.receivedCalls.length, 0);
  } finally {
    await fixture.close();
  }
});

test('local MCP fixture bounds request body size and recorded calls', async () => {
  const { createLocalMcpFixtureServer } = await import(
    `./local-mcp-fixture.mjs?fixture-bounds=${Date.now()}`
  );
  const fixture = await createLocalMcpFixtureServer({
    host: '127.0.0.1',
    port: 0,
    maxBodyBytes: 256,
    maxRecordedCalls: 2,
  });

  try {
    const oversizedResponse = await fetch(fixture.url, {
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'oversized',
        method: 'tools/call',
        params: { name: 'echo', arguments: { message: 'x'.repeat(512) } },
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
    const oversizedBody = await oversizedResponse.json();

    assert.equal(oversizedResponse.ok, true);
    assert.equal(oversizedBody.error.code, -32600);
    assert.equal(fixture.receivedCalls.length, 0);

    for (const message of ['one', 'two', 'three']) {
      await fetch(fixture.url, {
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: message,
          method: 'tools/call',
          params: { name: 'echo', arguments: { message } },
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      });
    }

    assert.equal(fixture.receivedCalls.length, 2);
    assert.deepEqual(
      fixture.receivedCalls.map((call) => call.arguments.message),
      ['two', 'three'],
    );
  } finally {
    await fixture.close();
  }
});

test('local MCP fixture returns a safe timeout error for slow request bodies', async () => {
  const { createLocalMcpFixtureServer } = await import(
    `./local-mcp-fixture.mjs?fixture-timeout=${Date.now()}`
  );
  const fixture = await createLocalMcpFixtureServer({
    host: '127.0.0.1',
    port: 0,
    requestTimeoutMs: 50,
  });

  try {
    const fixtureUrl = new URL(fixture.url);
    const responseText = await sendPartialHttpRequest({
      host: fixtureUrl.hostname,
      port: Number(fixtureUrl.port),
      request: [
        'POST /mcp HTTP/1.1',
        `Host: ${fixtureUrl.host}`,
        'Content-Type: application/json',
        'Content-Length: 512',
        '',
        '{"jsonrpc":"2.0",',
      ].join('\r\n'),
    });

    assert.match(responseText, /JSON-RPC payload timed out/u);
    assert.equal(fixture.receivedCalls.length, 0);
  } finally {
    await fixture.close();
  }
});

test('local E2E smoke runner validates the management MCP tool surface and deep links', async () => {
  const { fetch, requests, state } = createLocalE2eSmokeFixture();
  const logs = [];
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  globalThis.fetch = fetch;
  console.log = () => {};

  try {
    const module = await import(`./local-e2e-demo-smoke.mjs?test=${Date.now()}`);

    assert.equal(typeof module.runLocalE2eSmoke, 'function');

    await module.runLocalE2eSmoke({
      fetch,
      env: {
        API_PUBLIC_URL: 'http://localhost:4000',
        MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
      },
      logger: { log: (message) => logs.push(message) },
    });
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
  }

  const mcpToolLists = requests.filter(
    (request) => request.pathname === '/mcp' && request.body.method === 'tools/list',
  );
  const mcpToolCalls = requests
    .filter((request) => request.pathname === '/mcp' && request.body.method === 'tools/call')
    .map((request) => request.body.params.name);
  const consumedActions = requests
    .filter((request) => request.pathname === '/connector-deep-links/consume')
    .map((request) => request.body.action);
  const connectorApiRequests = requests
    .filter((request) => request.pathname.startsWith('/connectors/local_test/echo/'))
    .map((request) => ({
      hasCookie: typeof request.headers.cookie === 'string' && request.headers.cookie.length > 0,
      path: `${request.method} ${request.pathname}`,
    }));

  assert.equal(mcpToolLists.length, 2);
  assert.equal(state.toolListSnapshots.length, 2);
  assert.equal(state.toolListSnapshots[0].includes(expectedExternalTool), false);
  assert.equal(state.toolListSnapshots[1].includes(expectedExternalTool), true);
  assert.deepEqual(mcpToolCalls, [
    'list_connectors',
    'get_connector_details',
    'get_connected_connectors',
    'start_connector_connection',
    'manage_connector_permissions',
    'local_test_echo__echo',
    'local_test_echo__echo',
  ]);
  assert.deepEqual(consumedActions, ['connect_connector', 'manage_permissions']);
  assert.deepEqual(connectorApiRequests, [
    {
      hasCookie: true,
      path: 'POST /connectors/local_test/echo/connection/local-complete',
    },
    {
      hasCookie: true,
      path: 'GET /connectors/local_test/echo/connection',
    },
    {
      hasCookie: true,
      path: 'GET /connectors/local_test/echo/permissions',
    },
    {
      hasCookie: true,
      path: 'PUT /connectors/local_test/echo/permissions/44444444-4444-4444-8444-444444444444',
    },
    {
      hasCookie: true,
      path: 'PUT /connectors/local_test/echo/permissions/44444444-4444-4444-8444-444444444444',
    },
    {
      hasCookie: true,
      path: 'DELETE /connectors/local_test/echo/permissions/44444444-4444-4444-8444-444444444444',
    },
  ]);
  assert.deepEqual(logs, ['Pine Connect local E2E smoke passed']);
  assertNoSensitiveOutput(logs);
});

test('local E2E smoke runner emits sanitized demo readiness events', async () => {
  const { fetch } = createLocalE2eSmokeFixture();
  const steps = [];
  const module = await import(`./local-e2e-demo-smoke.mjs?demo-events=${Date.now()}`);

  await module.runLocalE2eSmoke({
    fetch,
    env: {
      API_PUBLIC_URL: 'http://localhost:4000',
      MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
    },
    logger: { log: () => {} },
    onStep: (step) => steps.push(step),
  });

  assert.deepEqual(
    steps.map((step) => step.id),
    [
      'api_health',
      'dev_auth_session',
      'connector_catalog',
      'management_tools_visible',
      'external_tool_hidden_before_permission',
      'connector_deep_link_created',
      'local_connection_active',
      'permission_deep_link_created',
      'permission_allow_saved',
      'external_tool_visible_after_allow',
      'allowed_external_call_routed',
      'permission_deny_saved',
      'denied_external_call_blocked',
      'permission_revoke_saved',
    ],
  );

  for (const step of steps) {
    assert.equal(step.status, 'pass');
    assert.equal(typeof step.label, 'string');
    assert.equal(step.label.length > 0, true);
    assert.equal(JSON.stringify(step).includes('signed-session-cookie-value'), false);
    assert.equal(JSON.stringify(step).includes('pine_connect_session='), false);
    assert.equal(JSON.stringify(step).includes('authorization'), false);
    assert.equal(JSON.stringify(step).includes('ciphertext'), false);
    assert.equal(JSON.stringify(step).includes('local_test'), false);
    assert.equal(JSON.stringify(step).includes('local_test/echo'), false);
    assert.equal(JSON.stringify(step).includes('local_test_echo__echo'), false);
    assert.equal(JSON.stringify(step).includes('echo'), false);
  }
});

test('local E2E smoke runner rejects external tools exposed before connection and permission gates', async () => {
  const { runLocalE2eSmoke } = await import(
    `./local-e2e-demo-smoke.mjs?initial-external-tool=${Date.now()}`
  );
  const { fetch } = createLocalE2eSmokeFixture({ exposeExternalToolInitially: true });

  await assert.rejects(
    () =>
      runLocalE2eSmoke({
        fetch,
        env: {
          API_PUBLIC_URL: 'http://localhost:4000',
          MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
        },
        logger: { log: () => {} },
      }),
    /initial tool list should hide local_test_echo__echo before connection and permission allow/u,
  );
});

test('local E2E smoke runner rejects denied calls that reach the local fixture', async () => {
  const { runLocalE2eSmoke } = await import(
    `./local-e2e-demo-smoke.mjs?denied-fixture-leak=${Date.now()}`
  );
  const { fetch } = createLocalE2eSmokeFixture({ leakDeniedEchoToFixture: true });

  await assert.rejects(
    () =>
      runLocalE2eSmoke({
        fetch,
        env: {
          API_PUBLIC_URL: 'http://localhost:4000',
          MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
          PINE_LOCAL_MCP_FIXTURE_AUTO_START: 'true',
        },
        logger: { log: () => {} },
      }),
    /denied local_test_echo__echo should not reach the downstream fixture/u,
  );
});

test('local E2E smoke runner rejects incomplete management MCP tool lists', async () => {
  const { runLocalE2eSmoke } = await import(
    `./local-e2e-demo-smoke.mjs?missing-tools=${Date.now()}`
  );
  const fetch = async (url, init = {}) => {
    const request = readRequest(url, init);

    if (request.pathname === '/health') {
      return jsonResponse({ status: 'ok' });
    }

    if (request.pathname === '/auth/dev/continue') {
      return jsonResponse(
        {},
        {
          headers: {
            'set-cookie': 'pine_connect_session=signed-session-cookie-value; HttpOnly; Path=/',
          },
        },
      );
    }

    if (request.pathname === '/auth/session') {
      return jsonResponse({
        authenticated: true,
        user: { email: 'local-user@pineconnect.local' },
      });
    }

    if (request.pathname === '/connectors/catalog') {
      return jsonResponse({
        categories: [
          {
            providers: [
              {
                connectors: [{ providerSlug: 'local_test', mcpServerSlug: 'echo' }],
              },
            ],
          },
        ],
      });
    }

    if (request.pathname === '/mcp' && request.body.method === 'tools/list') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: request.body.id,
        result: {
          tools: expectedManagementTools
            .filter((name) => name !== 'manage_connector_permissions')
            .map((name) => ({ name })),
        },
      });
    }

    throw new Error(`Unexpected request after incomplete tools/list: ${request.pathname}`);
  };

  await assert.rejects(
    () =>
      runLocalE2eSmoke({
        fetch,
        env: {
          API_PUBLIC_URL: 'http://localhost:4000',
          MCP_PUBLIC_URL: 'http://localhost:4000/mcp',
        },
        logger: { log: () => {} },
      }),
    /management tool list should include the expected tool names/u,
  );
});

function createSmokeFixtureState() {
  return {
    localCompletionAccepted: false,
    permissionAllowed: false,
    downstreamEchoCalls: 0,
    toolListSnapshots: [],
  };
}

function createLocalE2eSmokeFixture(options = {}) {
  const state = createSmokeFixtureState();
  const requests = [];
  const fetch = async (url, init = {}) => {
    const request = readRequest(url, init);
    requests.push(request);

    if (request.pathname === '/health') {
      return jsonResponse({ status: 'ok' });
    }

    if (request.pathname === '/auth/dev/continue') {
      return jsonResponse(
        {},
        {
          headers: {
            'set-cookie': 'pine_connect_session=signed-session-cookie-value; HttpOnly; Path=/',
          },
        },
      );
    }

    if (request.pathname === '/auth/session') {
      return jsonResponse({
        authenticated: true,
        user: { email: 'local-user@pineconnect.local' },
      });
    }

    if (request.pathname === '/connectors/catalog') {
      return jsonResponse({
        categories: [
          {
            providers: [
              {
                connectors: [
                  {
                    providerSlug: 'local_test',
                    mcpServerSlug: 'echo',
                  },
                ],
              },
            ],
          },
        ],
      });
    }

    if (request.pathname === '/mcp') {
      return mcpResponse(request.body, state, options);
    }

    if (request.pathname === '/connector-deep-links/consume') {
      return jsonResponse({
        valid: true,
        action: request.body.action,
        providerSlug: request.body.providerSlug,
        mcpServerSlug: request.body.mcpServerSlug,
      });
    }

    if (
      request.method === 'POST' &&
      request.pathname === '/connectors/local_test/echo/connection/local-complete'
    ) {
      state.localCompletionAccepted = true;
      return jsonResponse({
        connected: true,
        status: 'active',
        authBoundary: 'mcp_server',
        scopes: ['echo.read'],
        connectedAt: '2026-05-07T00:00:00.000Z',
      });
    }

    if (request.method === 'GET' && request.pathname === '/connectors/local_test/echo/connection') {
      return jsonResponse({
        connected: true,
        status: 'active',
        authBoundary: 'mcp_server',
        scopes: ['echo.read'],
        connectedAt: '2026-05-07T00:00:00.000Z',
      });
    }

    if (
      request.method === 'GET' &&
      request.pathname === '/connectors/local_test/echo/permissions'
    ) {
      return jsonResponse({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        tools: [
          {
            toolId: '44444444-4444-4444-8444-444444444444',
            name: 'echo',
            wireName: expectedExternalTool,
            displayName: 'Echo',
            riskLevel: 'low',
            defaultPermission: 'ask_user',
            permission: 'deny',
            source: 'default_ask_user',
          },
        ],
      });
    }

    if (
      request.method === 'PUT' &&
      request.pathname ===
        '/connectors/local_test/echo/permissions/44444444-4444-4444-8444-444444444444'
    ) {
      state.permissionAllowed = request.body.permission === 'allow';
      return jsonResponse({
        toolId: '44444444-4444-4444-8444-444444444444',
        permission: request.body.permission,
        source: request.body.permission === 'allow' ? 'explicit_allow' : 'explicit_deny',
      });
    }

    if (
      request.method === 'DELETE' &&
      request.pathname ===
        '/connectors/local_test/echo/permissions/44444444-4444-4444-8444-444444444444'
    ) {
      state.permissionAllowed = false;
      return jsonResponse({
        toolId: '44444444-4444-4444-8444-444444444444',
        permission: 'deny',
        source: 'default_ask_user',
      });
    }

    throw new Error(`Unexpected smoke request: ${request.method} ${request.pathname}`);
  };

  return { fetch, requests, state };
}

async function mcpResponse(payload, state, options = {}) {
  if (payload.method === 'tools/list') {
    const isInitialToolList = state.toolListSnapshots.length === 0;
    const exposeExternalTool =
      (isInitialToolList && options.exposeExternalToolInitially === true) ||
      (state.localCompletionAccepted && state.permissionAllowed);
    const tools = exposeExternalTool
      ? [...expectedManagementTools, expectedExternalTool]
      : expectedManagementTools;
    state.toolListSnapshots.push(tools);

    return jsonResponse({
      jsonrpc: '2.0',
      id: payload.id,
      result: {
        tools: tools.map((name) => ({ name })),
      },
    });
  }

  if (payload.method !== 'tools/call') {
    throw new Error(`Unexpected MCP method: ${payload.method}`);
  }

  switch (payload.params.name) {
    case 'list_connectors':
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            connectors: [{ providerSlug: 'local_test', mcpServerSlug: 'echo' }],
          },
        },
      });
    case 'get_connector_details':
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            connector: {
              providerSlug: 'local_test',
              mcpServerSlug: 'echo',
            },
            tools: [],
          },
        },
      });
    case 'get_connected_connectors':
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            connectionStateAvailable: false,
            connections: [],
          },
        },
      });
    case 'start_connector_connection':
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            connectionUrl:
              'http://localhost:3000/connectors/local_test/echo/connect?session=connect-session-token',
          },
        },
      });
    case 'manage_connector_permissions':
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            permissionsUrl:
              'http://localhost:3000/connectors/local_test/echo/permissions?session=permissions-session-token',
          },
        },
      });
    case expectedExternalTool:
      if (!state.permissionAllowed) {
        if (options.leakDeniedEchoToFixture === true) {
          await callLocalFixtureEcho(payload);
        }
        return jsonResponse({
          jsonrpc: '2.0',
          id: payload.id,
          result: {
            isError: true,
            content: [{ type: 'text', text: 'Tool call denied by Pine Connect permissions.' }],
          },
        });
      }
      state.downstreamEchoCalls += 1;
      assert.equal(payload.params.arguments.message, echoValidationMessage);
      assert.equal(state.downstreamEchoCalls, 1, 'denied echo should not reach downstream fixture');
      if (options.leakDeniedEchoToFixture === true) {
        const fixtureResponse = await callLocalFixtureEcho(payload);
        return jsonResponse(fixtureResponse);
      }
      return jsonResponse({
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          structuredContent: {
            message: payload.params.arguments.message,
          },
          content: [{ type: 'text', text: payload.params.arguments.message }],
        },
      });
    default:
      throw new Error(`Unexpected MCP tool call: ${payload.params.name}`);
  }
}

async function callLocalFixtureEcho(payload) {
  const response = await fetch('http://127.0.0.1:5050/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: payload.id,
      method: 'tools/call',
      params: {
        name: 'echo',
        arguments: payload.params.arguments,
      },
    }),
  });

  return response.json();
}

function readRequest(url, init) {
  return {
    method: init.method ?? 'GET',
    pathname: new URL(String(url)).pathname,
    headers: init.headers ?? {},
    body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
  };
}

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

function sendPartialHttpRequest({ host, port, request }) {
  return new Promise((resolve, reject) => {
    let responseText = '';
    const socket = connect({ host, port }, () => {
      socket.write(request);
    });
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error('timed out waiting for fixture response'));
    }, 1_000);

    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      responseText += chunk;
      if (responseText.includes('JSON-RPC payload timed out')) {
        clearTimeout(timeout);
        socket.end();
        resolve(responseText);
      }
    });
    socket.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    socket.on('end', () => {
      clearTimeout(timeout);
      resolve(responseText);
    });
  });
}

function assertNoSensitiveOutput(output) {
  const serialized = JSON.stringify(output).toLowerCase();

  for (const forbidden of ['token', 'secret', 'authorization', 'cookie', 'ciphertext']) {
    assert.equal(serialized.includes(forbidden), false, `smoke output leaked ${forbidden}`);
  }
}
