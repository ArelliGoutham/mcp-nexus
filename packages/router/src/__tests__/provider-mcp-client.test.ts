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
});
