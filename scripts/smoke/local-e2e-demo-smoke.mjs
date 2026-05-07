const apiBaseUrl = process.env.API_PUBLIC_URL ?? 'http://localhost:4000';
const mcpUrl = process.env.MCP_PUBLIC_URL ?? `${apiBaseUrl.replace(/\/$/u, '')}/mcp`;

async function main() {
  await expectJson(`${apiBaseUrl}/health`, undefined, (body) => body.status === 'ok');

  const authResponse = await fetch(`${apiBaseUrl}/auth/dev/continue`, {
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

  await expectJson(
    `${apiBaseUrl}/auth/session`,
    { headers: { cookie: `pine_connect_session=${sessionCookie}` } },
    (body) => body.authenticated === true && body.user?.email === 'local-user@pineconnect.local',
  );

  await expectJson(
    `${apiBaseUrl}/connectors/catalog`,
    { headers: { cookie: `pine_connect_session=${sessionCookie}` } },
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

  await expectMcp(sessionCookie, {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/list',
    params: {},
  }, (body) =>
    Array.isArray(body.result?.tools) &&
    body.result.tools.some((tool) => tool.name === 'list_connectors'),
  );

  const linkResponse = await expectMcp(sessionCookie, {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'start_connector_connection',
      arguments: {
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
      },
    },
  }, (body) => typeof body.result?.structuredContent?.connectionUrl === 'string');

  const connectionUrl = new URL(linkResponse.result.structuredContent.connectionUrl);
  const deepLinkSession = connectionUrl.searchParams.get('session');
  assert(deepLinkSession, 'connection deep link should contain a session token');

  await expectJson(
    `${apiBaseUrl}/connector-deep-links/consume`,
    {
      body: JSON.stringify({
        action: 'connect_connector',
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        session: deepLinkSession,
      }),
      headers: {
        'content-type': 'application/json',
        cookie: `pine_connect_session=${sessionCookie}`,
      },
      method: 'POST',
    },
    (body) => body.valid === true && body.action === 'connect_connector',
  );

  console.log('Pine Connect local E2E smoke passed');
}

async function expectJson(url, init, predicate) {
  const response = await fetch(url, init);
  const body = await response.json();
  assert(response.ok, `${url} should return 2xx`);
  assert(predicate(body), `${url} response did not match expected shape`);
  return body;
}

async function expectMcp(sessionCookie, payload, predicate) {
  return expectJson(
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
  );
}

function readSessionCookie(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = /pine_connect_session=([^;]+)/u.exec(setCookie);
  return match?.[1] ?? '';
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
