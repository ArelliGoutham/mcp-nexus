import path from 'node:path';
import { fileURLToPath } from 'node:url';

const expectedManagementTools = [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
];
const expectedExternalTools = ['local_test_echo__echo'];
const successMessage = 'Pine Connect local E2E smoke passed';
const echoValidationMessage = 'pine-connect-local-validation';

export async function runLocalE2eSmoke(options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;
  const onStep = options.onStep;
  const apiBaseUrl = env.API_PUBLIC_URL ?? 'http://localhost:4000';
  const mcpUrl = env.MCP_PUBLIC_URL ?? `${apiBaseUrl.replace(/\/$/u, '')}/mcp`;
  const fixture = await maybeStartLocalMcpFixture(env);

  try {
    await expectJson(fetchImpl, `${apiBaseUrl}/health`, undefined, (body) => body.status === 'ok');
    recordDemoStep(onStep, 'api_health', 'API health check responded');

    const authResponse = await fetchImpl(`${apiBaseUrl}/auth/dev/continue`, {
      body: JSON.stringify({
        clientName: 'Local E2E Smoke',
        clientType: 'local_test',
        requestedScopes: ['mcp:tools'],
      }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
    assert(authResponse.ok, 'local dev-auth should succeed');
    const sessionCookie = readSessionCookie(authResponse);
    assert(sessionCookie.length > 0, 'local dev-auth should set a session cookie');
    const sessionHeaders = { cookie: `pine_connect_session=${sessionCookie}` };

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/auth/session`,
      { headers: sessionHeaders },
      (body) => body.authenticated === true && body.user?.email === 'local-user@pineconnect.local',
    );
    recordDemoStep(onStep, 'dev_auth_session', 'Local development session created');

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/catalog`,
      { headers: sessionHeaders },
      (body) =>
        Array.isArray(body.categories) &&
        body.categories.some((category) =>
          category.providers?.some((provider) =>
            provider.connectors?.some(
              (connector) =>
                connector.providerSlug === 'local_test' && connector.mcpServerSlug === 'echo',
            ),
          ),
        ),
    );
    recordDemoStep(onStep, 'connector_catalog', 'Connector catalog includes expected local connector');

    const initialToolListResponse = await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      },
      (body) =>
        Array.isArray(body.result?.tools) &&
        expectedManagementTools.every((toolName) => hasToolName(body.result.tools, toolName)),
      'management tool list should include the expected tool names',
    );
    assert(
      expectedExternalTools.every(
        (toolName) => !hasToolName(initialToolListResponse.result.tools, toolName),
      ),
      'initial tool list should hide local_test_echo__echo before connection and permission allow',
    );
    recordDemoStep(
      onStep,
      'management_tools_visible',
      'Pine Connect management MCP tools are visible',
    );
    recordDemoStep(
      onStep,
      'external_tool_hidden_before_permission',
      'External tool is hidden before connection and permission allow',
    );

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'list_connectors',
          arguments: {},
        },
      },
      (body) =>
        Array.isArray(body.result?.structuredContent?.connectors) &&
        body.result.structuredContent.connectors.some(isLocalEchoConnector),
      'list_connectors should return local_test/echo',
    );

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'get_connector_details',
          arguments: {
            providerSlug: 'local_test',
            mcpServerSlug: 'echo',
          },
        },
      },
      (body) => isLocalEchoConnector(body.result?.structuredContent?.connector),
      'get_connector_details should return local_test/echo details',
    );

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'get_connected_connectors',
          arguments: {},
        },
      },
      (body) =>
        body.result?.structuredContent?.connectionStateAvailable === false &&
        Array.isArray(body.result.structuredContent.connections) &&
        body.result.structuredContent.connections.length === 0,
      'get_connected_connectors should return the current empty placeholder',
    );

    const linkResponse = await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'start_connector_connection',
          arguments: {
            providerSlug: 'local_test',
            mcpServerSlug: 'echo',
          },
        },
      },
      (body) => typeof body.result?.structuredContent?.connectionUrl === 'string',
      'start_connector_connection should return a connection deep link',
    );

    const connectionSession = readDeepLinkSession(
      linkResponse.result.structuredContent.connectionUrl,
      'connection deep link should contain an opaque session value',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connector-deep-links/consume`,
      {
        body: JSON.stringify({
          action: 'connect_connector',
          providerSlug: 'local_test',
          mcpServerSlug: 'echo',
          session: connectionSession,
        }),
        headers: {
          'content-type': 'application/json',
          ...sessionHeaders,
        },
        method: 'POST',
      },
      (body) => body.valid === true && body.action === 'connect_connector',
    );
    recordDemoStep(
      onStep,
      'connector_deep_link_created',
      'Connector connection deep link was created and consumed',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/connection/local-complete`,
      {
        headers: sessionHeaders,
        method: 'POST',
      },
      (body) => body.connected === true && body.status === 'active',
      'local connection completion should activate local_test/echo',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/connection`,
      { headers: sessionHeaders },
      (body) => body.connected === true && body.status === 'active',
      'connection status should be active after local completion',
    );
    recordDemoStep(onStep, 'local_connection_active', 'Local connector connection is active');

    const permissionsResponse = await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'manage_connector_permissions',
          arguments: {
            providerSlug: 'local_test',
            mcpServerSlug: 'echo',
          },
        },
      },
      (body) => typeof body.result?.structuredContent?.permissionsUrl === 'string',
      'manage_connector_permissions should return a permissions deep link',
    );

    const permissionsSession = readDeepLinkSession(
      permissionsResponse.result.structuredContent.permissionsUrl,
      'permissions deep link should contain an opaque session value',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connector-deep-links/consume`,
      {
        body: JSON.stringify({
          action: 'manage_permissions',
          providerSlug: 'local_test',
          mcpServerSlug: 'echo',
          session: permissionsSession,
        }),
        headers: {
          'content-type': 'application/json',
          ...sessionHeaders,
        },
        method: 'POST',
      },
      (body) => body.valid === true && body.action === 'manage_permissions',
    );
    recordDemoStep(
      onStep,
      'permission_deep_link_created',
      'Connector permission deep link was created and consumed',
    );

    const permissionList = await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/permissions`,
      { headers: sessionHeaders },
      (body) =>
        body.providerSlug === 'local_test' &&
        body.mcpServerSlug === 'echo' &&
        Array.isArray(body.tools) &&
        body.tools.some((tool) => typeof tool.toolId === 'string' && tool.toolId.length > 0),
      'permissions list should include tools for local_test/echo',
    );
    const permissionTool = permissionList.tools.find(
      (tool) => typeof tool.toolId === 'string' && tool.toolId.length > 0,
    );
    assert(permissionTool, 'permissions list should include a tool id for local_test/echo');
    const permissionToolId = encodeURIComponent(permissionTool.toolId);

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/permissions/${permissionToolId}`,
      {
        body: JSON.stringify({ permission: 'allow' }),
        headers: {
          'content-type': 'application/json',
          ...sessionHeaders,
        },
        method: 'PUT',
      },
      (body) => body.toolId === permissionTool.toolId && body.permission === 'allow',
      'allow permission mutation should return the selected tool',
    );
    recordDemoStep(
      onStep,
      'permission_allow_saved',
      'Allow permission was saved for selected connector',
    );

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/list',
        params: {},
      },
      (body) =>
        Array.isArray(body.result?.tools) &&
        expectedExternalTools.every((toolName) => hasToolName(body.result.tools, toolName)),
      'policy-gated external tool list should include local_test_echo__echo after permission allow',
    );
    recordDemoStep(
      onStep,
      'external_tool_visible_after_allow',
      'External tool is visible after permission allow',
    );

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: {
          name: 'local_test_echo__echo',
          arguments: { message: echoValidationMessage },
        },
      },
      (body) => body.result?.structuredContent?.message === echoValidationMessage,
      'local_test_echo__echo should echo the validation message after permission allow',
    );
    assertFixtureEchoCalls(
      fixture,
      1,
      'allowed local_test_echo__echo should reach the downstream fixture exactly once',
    );
    recordDemoStep(
      onStep,
      'allowed_external_call_routed',
      'Allowed external call routed through Pine Connect',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/permissions/${permissionToolId}`,
      {
        body: JSON.stringify({ permission: 'deny' }),
        headers: {
          'content-type': 'application/json',
          ...sessionHeaders,
        },
        method: 'PUT',
      },
      (body) => body.toolId === permissionTool.toolId && body.permission === 'deny',
      'deny permission mutation should return the selected tool',
    );
    recordDemoStep(onStep, 'permission_deny_saved', 'Deny permission was saved for selected connector');

    await expectMcp(
      fetchImpl,
      mcpUrl,
      sessionCookie,
      {
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: {
          name: 'local_test_echo__echo',
          arguments: { message: echoValidationMessage },
        },
      },
      (body) => body.result?.isError === true,
      'local_test_echo__echo should return a safe MCP error after explicit deny',
    );
    assertFixtureEchoCalls(
      fixture,
      1,
      'denied local_test_echo__echo should not reach the downstream fixture',
    );
    recordDemoStep(
      onStep,
      'denied_external_call_blocked',
      'Denied external call was blocked before downstream execution',
    );

    await expectJson(
      fetchImpl,
      `${apiBaseUrl}/connectors/local_test/echo/permissions/${permissionToolId}`,
      {
        headers: sessionHeaders,
        method: 'DELETE',
      },
      (body) => body.toolId === permissionTool.toolId && typeof body.permission === 'string',
      'revoke permission mutation should return the selected tool',
    );
    recordDemoStep(onStep, 'permission_revoke_saved', 'Explicit permission was revoked');

    assertNoSensitiveOutput([successMessage]);
    logger.log(successMessage);
  } finally {
    await fixture?.close();
  }
}

async function maybeStartLocalMcpFixture(env) {
  if (env.PINE_LOCAL_MCP_FIXTURE_AUTO_START !== 'true') {
    return undefined;
  }

  const { createLocalMcpFixtureServer } = await import('./local-mcp-fixture.mjs');
  return createLocalMcpFixtureServer({ host: '127.0.0.1', port: 5050 });
}

function assertFixtureEchoCalls(fixture, expectedCount, message) {
  if (fixture === undefined) {
    return;
  }

  assert(fixture.receivedCalls.length === expectedCount, message);
  const firstCall = fixture.receivedCalls[0];
  assert(firstCall?.name === 'echo', 'local MCP fixture should receive native echo calls');
  assert(
    firstCall.arguments?.message === echoValidationMessage,
    'local MCP fixture should receive the validation echo message',
  );
}

async function expectJson(fetchImpl, url, init, predicate, message) {
  const response = await fetchImpl(url, init);
  const body = await response.json();
  assert(response.ok, `${url} should return 2xx`);
  assert(predicate(body), message ?? `${url} response did not match expected shape`);
  return body;
}

async function expectMcp(fetchImpl, mcpUrl, sessionCookie, payload, predicate, message) {
  return expectJson(
    fetchImpl,
    mcpUrl,
    {
      body: JSON.stringify(payload),
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${sessionCookie}`,
        'content-type': 'application/json',
      },
      method: 'POST',
    },
    predicate,
    message,
  );
}

function hasToolName(tools, expectedName) {
  return tools.some((tool) => tool.name === expectedName);
}

function isLocalEchoConnector(value) {
  return value?.providerSlug === 'local_test' && value?.mcpServerSlug === 'echo';
}

function readDeepLinkSession(url, message) {
  const deepLinkUrl = new URL(url);
  const session = deepLinkUrl.searchParams.get('session');
  assert(session, message);
  return session;
}

function readSessionCookie(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = /pine_connect_session=([^;]+)/u.exec(setCookie);
  return match?.[1] ?? '';
}

function recordDemoStep(onStep, id, label) {
  if (typeof onStep !== 'function') {
    return;
  }

  const step = { id, label, status: 'pass' };
  assertNoSensitiveOutput([step]);
  onStep(step);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertNoSensitiveOutput(output) {
  const serialized = JSON.stringify(output).toLowerCase();

  for (const forbidden of ['token', 'secret', 'authorization', 'cookie', 'ciphertext']) {
    assert(!serialized.includes(forbidden), `smoke output leaked ${forbidden}`);
  }
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  runLocalE2eSmoke().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
