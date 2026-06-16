import { afterEach, describe, expect, it, vi } from 'vitest';

import { HttpJsonRpcProviderMcpClient } from '../provider-mcp-client.js';

describe('HttpJsonRpcProviderMcpClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('posts JSON-RPC tools/call with bearer auth when a provider token is present', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-1', result: { ok: true } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const timeoutSignal = AbortSignal.abort();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 2500, maxRetries: 0 });

    const result = await client.callTool({
      endpointUrl: 'https://provider.example/mcp',
      requestId: 'req-1',
      nativeToolName: 'search_products',
      arguments: { query: 'milk' },
      providerToken: 'raw-provider-token',
    });

    expect(result).toEqual({ ok: true, result: { ok: true } });
    expect(timeoutSpy).toHaveBeenCalledWith(2500);
    expect(fetchMock).toHaveBeenCalledWith('https://provider.example/mcp', {
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        authorization: 'Bearer raw-provider-token',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'req-1',
        method: 'tools/call',
        params: {
          name: 'search_products',
          arguments: { query: 'milk' },
        },
      }),
      redirect: 'error',
      signal: timeoutSignal,
    });
  });

  it('omits bearer auth when provider token is null', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-2', result: { ok: true } }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    await client.callTool({
      endpointUrl: 'https://provider.example/no-auth',
      requestId: 'req-2',
      nativeToolName: 'ping',
      arguments: {},
      providerToken: null,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { 'content-type': 'application/json' },
    });
  });

  it('parses streamable HTTP event-stream JSON-RPC responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        'event: message\n' +
          'data: {"jsonrpc":"2.0","id":"req-sse","result":{"content":[{"type":"text","text":"ok"}]}}\n\n',
        {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    const result = await client.callTool({
      endpointUrl: 'https://provider.example/sse',
      requestId: 'req-sse',
      nativeToolName: 'search_products',
      arguments: { query: 'milk' },
      providerToken: null,
    });

    expect(result).toEqual({
      ok: true,
      result: { content: [{ type: 'text', text: 'ok' }] },
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
    });
  });

  it('retries network failures and 5xx responses up to maxRetries', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(new Response('upstream unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-3', result: { ok: true } }), {
          status: 200,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 2 });

    const result = await client.callTool({
      endpointUrl: 'https://provider.example/retry',
      requestId: 'req-3',
      nativeToolName: 'retry_me',
      arguments: {},
      providerToken: null,
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('returns a safe failure without raw response body after retry exhaustion', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('raw secret upstream body', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 1 });

    const result = await client.callTool({
      endpointUrl: 'https://provider.example/fail',
      requestId: 'req-4',
      nativeToolName: 'fail_me',
      arguments: {},
      providerToken: null,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_http_error',
        message: 'Provider MCP call failed.',
        status: 502,
        retryable: true,
        attempts: 2,
      },
    });
    expect(JSON.stringify(result)).not.toContain('raw secret upstream body');
  });

  it('posts JSON-RPC tools/list without params and without bearer auth when provider token is null', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-list-1', result: { tools: [] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const timeoutSignal = AbortSignal.abort();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeoutSignal);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 2500, maxRetries: 0 });

    const result = await client.listTools({
      endpointUrl: 'https://provider.example/mcp',
      requestId: 'req-list-1',
      providerToken: null,
    });

    expect(result).toEqual({ ok: true, tools: [] });
    expect(timeoutSpy).toHaveBeenCalledWith(2500);
    expect(fetchMock).toHaveBeenCalledWith('https://provider.example/mcp', {
      method: 'POST',
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'req-list-1',
        method: 'tools/list',
      }),
      redirect: 'error',
      signal: timeoutSignal,
    });
  });

  it('rejects private provider endpoint URLs before fetch in non-local mode', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    const result = await client.callTool({
      endpointUrl: 'http://127.0.0.1:5050/mcp',
      requestId: 'req-private',
      nativeToolName: 'ping',
      arguments: {},
      providerToken: null,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_endpoint_rejected',
        message: 'Provider MCP endpoint is not allowed.',
        retryable: false,
        attempts: 0,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows private provider endpoint URLs when local fixture mode is enabled', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-local', result: { ok: true } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({
      timeoutMs: 1000,
      maxRetries: 0,
      allowPrivateNetworkUrls: true,
    });

    const result = await client.callTool({
      endpointUrl: 'http://127.0.0.1:5050/mcp',
      requestId: 'req-local',
      nativeToolName: 'ping',
      arguments: {},
      providerToken: null,
    });

    expect(result).toEqual({ ok: true, result: { ok: true } });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects provider hostnames that resolve to private addresses before fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({
      timeoutMs: 1000,
      maxRetries: 0,
      hostnameResolver: (hostname) => {
        expect(hostname).toBe('provider.example');
        return Promise.resolve(['10.0.0.8']);
      },
    });

    const result = await client.callTool({
      endpointUrl: 'https://provider.example/mcp',
      requestId: 'req-resolved-private',
      nativeToolName: 'ping',
      arguments: {},
      providerToken: null,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_endpoint_rejected',
        message: 'Provider MCP endpoint is not allowed.',
        retryable: false,
        attempts: 0,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects private provider tool discovery endpoint URLs before fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    const result = await client.listTools({
      endpointUrl: 'http://169.254.169.254/latest/meta-data',
      requestId: 'req-list-private',
      providerToken: null,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_endpoint_rejected',
        message: 'Provider MCP endpoint is not allowed.',
        retryable: false,
        attempts: 0,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends bearer auth for tools/list when a provider token is present', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 'req-list-2', result: { tools: [] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    await client.listTools({
      endpointUrl: 'https://provider.example/mcp',
      requestId: 'req-list-2',
      providerToken: 'raw-provider-token',
    });

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        authorization: 'Bearer raw-provider-token',
      },
    });
  });

  it('parses JSON tools/list responses into safe tool metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 'req-list-json',
          result: {
            tools: [
              {
                name: 'search_products',
                title: 'Search products',
                displayName: 'Provider Search',
                description: 'Find matching products.',
                inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
                outputSchema: { type: 'object' },
                ignoredUnsafeField: 'raw-secret',
              },
            ],
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    const result = await client.listTools({
      endpointUrl: 'https://provider.example/mcp',
      requestId: 'req-list-json',
      providerToken: null,
    });

    expect(result).toEqual({
      ok: true,
      tools: [
        {
          name: 'search_products',
          title: 'Search products',
          displayName: 'Provider Search',
          description: 'Find matching products.',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          outputSchema: { type: 'object' },
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('raw-secret');
  });

  it('parses event-stream tools/list responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        'event: message\n' +
          'data: {"jsonrpc":"2.0","id":"req-list-sse","result":{"tools":[{"name":"ping","description":"Ping provider"}]}}\n\n',
        {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

    const result = await client.listTools({
      endpointUrl: 'https://provider.example/sse',
      requestId: 'req-list-sse',
      providerToken: null,
    });

    expect(result).toEqual({
      ok: true,
      tools: [{ name: 'ping', description: 'Ping provider' }],
    });
  });

  it('returns safe tools/list failures without echoing raw provider data', async () => {
    const unsafeText = 'raw-token raw-secret cookie auth-code callback-state provider body';
    const cases = [
      {
        response: () => Promise.resolve(new Response(unsafeText, { status: 502 })),
        expectedCode: 'provider_http_error',
      },
      {
        response: () => Promise.reject(new TypeError(unsafeText)),
        expectedCode: 'provider_network_error',
      },
      {
        response: () =>
          Promise.resolve(
            new Response(`{"broken":"${unsafeText}"`, {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          ),
        expectedCode: 'provider_invalid_json',
      },
      {
        response: () =>
          Promise.resolve(
            new Response(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 'req-list-fail',
                error: { code: -32000, message: unsafeText },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          ),
        expectedCode: 'provider_json_rpc_error',
      },
      {
        response: () =>
          Promise.resolve(
            new Response(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 'req-list-fail',
                result: { tools: [{ title: unsafeText }] },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          ),
        expectedCode: 'provider_invalid_json',
      },
    ] as const;

    for (const [index, testCase] of cases.entries()) {
      const fetchMock = vi.fn().mockImplementation(testCase.response);
      vi.stubGlobal('fetch', fetchMock);
      const client = new HttpJsonRpcProviderMcpClient({ timeoutMs: 1000, maxRetries: 0 });

      const result = await client.listTools({
        endpointUrl: 'https://provider.example/fail',
        requestId: `req-list-fail-${index}`,
        providerToken: null,
      });

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({
        ok: false,
        error: {
          code: testCase.expectedCode,
          message: 'Provider MCP tool discovery failed.',
          attempts: 1,
        },
      });
      if (!result.ok) {
        expect(typeof result.error.retryable).toBe('boolean');
      }
      const serialized = JSON.stringify(result);
      for (const forbidden of [
        'raw-token',
        'raw-secret',
        'cookie',
        'auth-code',
        'callback-state',
        'provider body',
      ]) {
        expect(serialized).not.toContain(forbidden);
      }
    }
  });
});
