import assert from 'node:assert/strict';
import { test } from 'node:test';

const expectedManagementTools = [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
];
const expectedExternalTool = 'local_test_echo__echo';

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

function mcpResponse(payload, state, options = {}) {
  if (payload.method === 'tools/list') {
    const isInitialToolList = state.toolListSnapshots.length === 0;
    const exposeExternalTool =
      (isInitialToolList && options.exposeExternalToolInitially === true) ||
      (state.localCompletionAccepted && state.permissionAllowed);
    const tools =
      exposeExternalTool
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
    default:
      throw new Error(`Unexpected MCP tool call: ${payload.params.name}`);
  }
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

function assertNoSensitiveOutput(output) {
  const serialized = JSON.stringify(output).toLowerCase();

  for (const forbidden of ['token', 'secret', 'authorization', 'cookie', 'ciphertext']) {
    assert.equal(serialized.includes(forbidden), false, `smoke output leaked ${forbidden}`);
  }
}
