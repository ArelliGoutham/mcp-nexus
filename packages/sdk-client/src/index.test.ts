import { describe, expect, it, vi } from 'vitest';
import {
  McpNexusClient,
  McpNexusError,
  serializeMcpNexusError,
  type FetchLike,
} from './index.js';

describe('McpNexusClient', () => {
  it('sends caller tokens only in the authorization header', async () => {
    const rawToken = 'placeholder-access-token';
    const fetch = createFetchMock([
      jsonResponse(200, {
        categories: [],
      }),
    ]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: rawToken,
      fetch,
      requestId: 'request-123',
    });

    await client.listConnectors();

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = readFetchCall(fetch, 0);
    expect(url).toBe('https://api.example.test/connectors/catalog');
    expect(readHeader(init.headers, 'authorization')).toBe(`Bearer ${rawToken}`);
    expect(readHeader(init.headers, 'x-request-id')).toBe('request-123');
    expect(JSON.stringify(init)).not.toContain(rawToken);
  });

  it('maps typed safe errors and propagates response request IDs without leaking tokens', async () => {
    const fetch = createFetchMock([
      jsonResponse(
        403,
        {
          error: 'permission_denied',
          message: 'Access denied for placeholder-sensitive-value',
        },
        {
          'x-request-id': 'server-request-1',
        },
      ),
    ]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-sensitive-value',
      fetch,
      requestId: 'client-request-1',
    });

    await expect(client.getPermissions('provider', 'mcp')).rejects.toMatchObject({
      code: 'permission_denied',
      requestId: 'server-request-1',
      status: 403,
    });

    try {
      await client.getPermissions('provider', 'mcp');
    } catch (error) {
      expect(error).toBeInstanceOf(McpNexusError);
      expect(JSON.stringify(serializeMcpNexusError(error))).not.toContain('placeholder-sensitive');
      expect(String(error)).not.toContain('placeholder-sensitive');
    }
  });

  it.each([
    [401, { error: 'authentication_required' }, 'unauthenticated'],
    [403, { error: 'forbidden' }, 'forbidden'],
    [409, { error: 'provider_reconnect_required' }, 'provider_reconnect_required'],
    [409, { error: 'high_risk_confirmation_required' }, 'high_risk_confirmation_required'],
    [428, { error: 'high_risk_confirmation_required' }, 'high_risk_confirmation_required'],
    [429, { error: 'rate_limited' }, 'rate_limited'],
    [503, { error: 'upstream_unavailable' }, 'unavailable'],
    [500, { error: 'internal_error' }, 'unknown_safe_error'],
  ] as const)('maps HTTP %i to %s', async (status, body, expectedCode) => {
    const fetch = createFetchMock([jsonResponse(status, body)]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-token',
      fetch,
    });

    await expect(client.getCurrentSession()).rejects.toMatchObject({
      code: expectedCode,
      status,
    });
  });

  it('lists connected connectors by composing catalog and connection status calls', async () => {
    const fetch = createFetchMock([
      jsonResponse(200, {
        categories: [
          {
            categorySlug: 'commerce',
            providers: [
              {
                providerSlug: 'pinecommerce',
                providerDisplayName: 'Pinecommerce',
                connectors: [
                  {
                    providerSlug: 'pinecommerce',
                    providerDisplayName: 'Pinecommerce',
                    mcpServerSlug: 'swiggy-mock',
                    mcpServerDisplayName: 'Swiggy Mock',
                    categorySlug: 'commerce',
                  },
                ],
              },
            ],
          },
        ],
      }),
      jsonResponse(200, {
        connected: true,
        connectionId: 'connection-1',
        connectedAt: '2026-05-21T00:00:00.000Z',
      }),
    ]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-token',
      fetch,
    });

    await expect(client.listConnectedConnectors()).resolves.toEqual([
      {
        connector: {
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          mcpServerDisplayName: 'Swiggy Mock',
          categorySlug: 'commerce',
        },
        status: {
          connected: true,
          connectionId: 'connection-1',
          connectedAt: '2026-05-21T00:00:00.000Z',
        },
      },
    ]);
  });

  it('calls approved tools through MCP JSON-RPC without serializing raw arguments in errors', async () => {
    const fetch = createFetchMock([
      jsonResponse(200, {
        jsonrpc: '2.0',
        id: 'mcp-request-1',
        result: {
          content: [{ type: 'text', text: 'ok' }],
          structuredContent: { ok: true },
        },
      }),
    ]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-token',
      fetch,
      requestId: 'request-456',
    });

    await expect(
      client.callTool({
        toolName: 'pinecommerce_swiggy_mock__search_products',
        arguments: { query: 'coffee' },
        requestId: 'mcp-request-1',
      }),
    ).resolves.toEqual({
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: { ok: true },
    });

    const [, init] = readFetchCall(fetch, 0);
    expect(init.method).toBe('POST');
    expect(readHeader(init.headers, 'content-type')).toBe('application/json');
    expect(JSON.parse(init.body as string)).toEqual({
      jsonrpc: '2.0',
      id: 'mcp-request-1',
      method: 'tools/call',
      params: {
        name: 'pinecommerce_swiggy_mock__search_products',
        arguments: { query: 'coffee' },
      },
    });
  });

  it('omits raw tool arguments and tokens from MCP error serialization', async () => {
    const fetch = createFetchMock([
      jsonResponse(200, {
        jsonrpc: '2.0',
        id: 'mcp-request-2',
        error: {
          code: -32000,
          message: 'denied for raw-card-number-4111111111111111',
        },
      }),
    ]);
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-sensitive-bearer',
      fetch,
    });

    try {
      await client.callTool({
        toolName: 'checkout',
        arguments: { card: '4111111111111111' },
        requestId: 'mcp-request-2',
      });
    } catch (error) {
      const serialized = JSON.stringify(serializeMcpNexusError(error));
      expect(serialized).not.toContain('4111111111111111');
      expect(serialized).not.toContain('placeholder-sensitive-bearer');
      expect(serialized).not.toContain('raw-card-number');
      expect(serialized).toContain('permission_denied');
    }
  });

  it('aborts timed out requests and returns a safe unavailable error', async () => {
    const fetch: FetchLike = vi.fn((_: string | URL, init?: RequestInit): Promise<Response> => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    });
    const client = new McpNexusClient({
      baseUrl: 'https://api.example.test',
      accessToken: 'placeholder-timeout-token',
      fetch,
      timeoutMs: 1,
    });

    await expect(client.getCurrentSession()).rejects.toMatchObject({
      code: 'unavailable',
    });

    try {
      await client.getCurrentSession();
    } catch (error) {
      expect(JSON.stringify(serializeMcpNexusError(error))).not.toContain(
        'placeholder-timeout-token',
      );
    }
  });
});

function createFetchMock(responses: readonly Response[]): ReturnType<typeof vi.fn<FetchLike>> {
  const queue = [...responses];
  return vi.fn<FetchLike>(() => {
    const response = queue.shift();
    if (response === undefined) {
      throw new Error('No mocked response available.');
    }

    return Promise.resolve(response);
  });
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

function readFetchCall(
  fetch: ReturnType<typeof vi.fn<FetchLike>>,
  index: number,
): [string, RequestInit] {
  const call = fetch.mock.calls[index];
  if (call === undefined) {
    throw new Error(`Missing fetch call ${index}.`);
  }

  return [String(call[0]), call[1] ?? {}];
}

function readHeader(headers: HeadersInit | undefined, name: string): string | null {
  return new Headers(headers).get(name);
}
