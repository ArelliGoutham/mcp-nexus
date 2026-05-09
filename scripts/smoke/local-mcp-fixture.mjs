import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultHost = '127.0.0.1';
const defaultPort = 5050;
const defaultMaxBodyBytes = 64 * 1024;
const defaultMaxRecordedCalls = 100;
const defaultRequestTimeoutMs = 5_000;

class RequestBodyTooLargeError extends Error {
  constructor() {
    super('request body too large');
  }
}

class RequestBodyTimeoutError extends Error {
  constructor() {
    super('request body timeout');
  }
}

/**
 * Starts a no-auth JSON-RPC MCP fixture server for local smoke validation.
 */
export async function createLocalMcpFixtureServer(options = {}) {
  const host = options.host ?? defaultHost;
  const port = options.port ?? defaultPort;
  const logger = options.logger;
  const maxBodyBytes = options.maxBodyBytes ?? defaultMaxBodyBytes;
  const maxRecordedCalls = Math.max(1, options.maxRecordedCalls ?? defaultMaxRecordedCalls);
  const requestTimeoutMs = options.requestTimeoutMs ?? defaultRequestTimeoutMs;
  const receivedCalls = [];

  const server = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url?.split('?')[0] !== '/mcp') {
      writeJson(response, 404, { error: 'not_found' });
      return;
    }

    let bodyText;
    try {
      bodyText = await readRequestBody(request, {
        maxBodyBytes,
        requestTimeoutMs,
      });
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        writeJson(response, 200, jsonRpcError(null, -32600, 'JSON-RPC payload is too large.'));
        return;
      }

      if (error instanceof RequestBodyTimeoutError) {
        writeJson(response, 200, jsonRpcError(null, -32600, 'JSON-RPC payload timed out.'));
        return;
      }

      writeJson(response, 200, jsonRpcError(null, -32700, 'Invalid JSON-RPC payload.'));
      return;
    }
    const payload = parseJsonRpcPayload(bodyText);
    const id = payload.ok ? payload.value.id : null;

    if (!payload.ok) {
      writeJson(response, 200, jsonRpcError(id, -32700, 'Invalid JSON-RPC payload.'));
      return;
    }

    const rpcResponse = handleJsonRpcRequest(payload.value, receivedCalls, maxRecordedCalls);
    writeJson(response, 200, rpcResponse);
  });
  server.requestTimeout = requestTimeoutMs;
  server.headersTimeout = Math.max(requestTimeoutMs + 1_000, 6_000);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address !== null ? address.port : port;
  const url = `http://${host}:${actualPort}/mcp`;
  logger?.log?.(`Local MCP fixture listening at ${url}`);

  return {
    url,
    receivedCalls,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      }),
  };
}

function handleJsonRpcRequest(payload, receivedCalls, maxRecordedCalls) {
  if (payload?.jsonrpc !== '2.0' || typeof payload.method !== 'string') {
    return jsonRpcError(payload?.id ?? null, -32600, 'Invalid JSON-RPC request.');
  }

  if (payload.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: payload.id,
      result: {
        tools: [
          {
            name: 'echo',
            description: 'Echoes the provided message.',
            inputSchema: {
              type: 'object',
              properties: {
                message: { type: 'string' },
              },
              required: ['message'],
            },
          },
        ],
      },
    };
  }

  if (payload.method !== 'tools/call') {
    return jsonRpcError(payload.id, -32601, 'Unsupported JSON-RPC method.');
  }

  const toolName = payload.params?.name;
  if (toolName !== 'echo') {
    return jsonRpcError(payload.id, -32602, 'Unsupported tool name.');
  }

  const toolArguments = payload.params?.arguments ?? {};
  const message = typeof toolArguments.message === 'string' ? toolArguments.message : '';
  recordReceivedCall(receivedCalls, maxRecordedCalls, {
    name: toolName,
    arguments: toolArguments,
  });

  return {
    jsonrpc: '2.0',
    id: payload.id,
    result: {
      structuredContent: { message },
      content: [{ type: 'text', text: message }],
    },
  };
}

function recordReceivedCall(receivedCalls, maxRecordedCalls, call) {
  if (receivedCalls.length >= maxRecordedCalls) {
    receivedCalls.shift();
  }

  receivedCalls.push(call);
}

function parseJsonRpcPayload(bodyText) {
  try {
    return { ok: true, value: JSON.parse(bodyText) };
  } catch {
    return { ok: false };
  }
}

function jsonRpcError(id, code, message) {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
    },
  };
}

function readRequestBody(request, options) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytesRead = 0;
    let settled = false;
    const timeout = setTimeout(() => {
      settle(() => reject(new RequestBodyTimeoutError()));
    }, options.requestTimeoutMs);

    const settle = (finish) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      finish();
    };

    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      if (settled) {
        return;
      }

      bytesRead += Buffer.byteLength(chunk, 'utf8');
      if (bytesRead > options.maxBodyBytes) {
        settle(() => reject(new RequestBodyTooLargeError()));
        return;
      }
      body += chunk;
    });
    request.on('end', () => {
      settle(() => resolve(body));
    });
    request.on('error', (error) => {
      settle(() => reject(error));
    });
  });
}

function writeJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

function isCliEntrypoint() {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
  );
}

if (isCliEntrypoint()) {
  createLocalMcpFixtureServer().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
