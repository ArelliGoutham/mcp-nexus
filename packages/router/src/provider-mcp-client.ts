/**
 * Input for one provider-hosted MCP JSON-RPC tool call.
 */
export interface ProviderMcpCallInput {
  /** Provider MCP endpoint URL selected by runtime policy. */
  readonly endpointUrl: string;
  /** Request correlation ID used as the JSON-RPC request ID. */
  readonly requestId: string;
  /** Native provider tool name, without Pine Connect wire-name prefixing. */
  readonly nativeToolName: string;
  /** Raw MCP tool arguments supplied by the caller. */
  readonly arguments: unknown;
  /** Backend-only provider bearer token, or null for no-auth endpoints. */
  readonly providerToken: string | null;
}

/**
 * Input for discovering tools from one provider-hosted MCP endpoint.
 */
export interface ProviderMcpListToolsInput {
  /** Provider MCP endpoint URL selected by admin discovery policy. */
  readonly endpointUrl: string;
  /** Request correlation ID used as the JSON-RPC request ID. */
  readonly requestId: string;
  /** Backend-only provider bearer token, or null for no-auth endpoints. */
  readonly providerToken: string | null;
}

/**
 * Safe metadata for one provider MCP tool discovered through tools/list.
 */
export interface ProviderMcpDiscoveredTool {
  /** Native provider tool name. */
  readonly name: string;
  /** Provider supplied tool title, when present. */
  readonly title?: string;
  /** Provider supplied display name, when present. */
  readonly displayName?: string;
  /** Provider supplied description, when present. */
  readonly description?: string;
  /** Provider supplied input schema, when present. */
  readonly inputSchema?: unknown;
  /** Provider supplied output schema, when present. */
  readonly outputSchema?: unknown;
}

/**
 * Safe provider MCP failure returned by provider client adapters.
 */
export interface ProviderMcpSafeError {
  /** Stable safe provider client error code. */
  readonly code:
    | 'provider_http_error'
    | 'provider_network_error'
    | 'provider_invalid_json'
    | 'provider_json_rpc_error';
  /** User-safe diagnostic message with no raw upstream body. */
  readonly message: string;
  /** HTTP response status when available. */
  readonly status?: number;
  /** Whether the failure category is retryable. */
  readonly retryable: boolean;
  /** Number of provider call attempts made. */
  readonly attempts: number;
}

/**
 * Provider MCP tool-call result with raw upstream body excluded from failures.
 */
export type ProviderMcpCallResult =
  | {
      /** Indicates the provider call completed and returned a JSON-RPC result. */
      readonly ok: true;
      /** Provider JSON-RPC result payload. */
      readonly result: unknown;
    }
  | {
      /** Indicates the provider call failed safely. */
      readonly ok: false;
      /** Safe provider failure details. */
      readonly error: ProviderMcpSafeError;
    };

/**
 * Provider MCP tools/list result with raw upstream body excluded from failures.
 */
export type ProviderMcpListToolsResult =
  | {
      /** Indicates tools/list completed and returned safe tool metadata. */
      readonly ok: true;
      /** Safe discovered tool metadata. */
      readonly tools: readonly ProviderMcpDiscoveredTool[];
    }
  | {
      /** Indicates tools/list failed safely. */
      readonly ok: false;
      /** Safe provider failure details. */
      readonly error: ProviderMcpSafeError;
    };

/**
 * Port used by the runtime router to call provider-hosted MCP endpoints.
 */
export interface ProviderMcpClient {
  /**
   * Calls one native provider MCP tool.
   *
   * @param input - Endpoint, request, native tool, arguments, and optional bearer token.
   * @returns Provider result or a safe failure without raw response body.
   */
  callTool(input: ProviderMcpCallInput): Promise<ProviderMcpCallResult>;

  /**
   * Lists native tools exposed by one provider MCP endpoint.
   *
   * @param input - Endpoint, request ID, and optional bearer token.
   * @returns Safe discovered tool metadata or a safe failure without raw response body.
   */
  listTools?(input: ProviderMcpListToolsInput): Promise<ProviderMcpListToolsResult>;
}

/**
 * Configuration for the HTTP JSON-RPC provider MCP adapter.
 */
export interface HttpJsonRpcProviderMcpClientOptions {
  /** Timeout in milliseconds for each provider HTTP attempt. */
  readonly timeoutMs: number;
  /** Maximum number of retries after the initial attempt for network and 5xx failures. */
  readonly maxRetries: number;
}

/**
 * HTTP adapter that calls provider-hosted MCP endpoints using JSON-RPC tools/call.
 */
export class HttpJsonRpcProviderMcpClient implements ProviderMcpClient {
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  /**
   * Creates an HTTP JSON-RPC provider MCP client.
   *
   * @param options - Timeout and retry policy.
   */
  constructor(options: HttpJsonRpcProviderMcpClientOptions) {
    this.timeoutMs = options.timeoutMs;
    this.maxRetries = Math.max(0, options.maxRetries);
  }

  async callTool(input: ProviderMcpCallInput): Promise<ProviderMcpCallResult> {
    const maxAttempts = this.maxRetries + 1;
    let lastNetworkError = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await fetch(input.endpointUrl, {
          method: 'POST',
          headers: buildHeaders(input.providerToken),
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: input.requestId,
            method: 'tools/call',
            params: {
              name: input.nativeToolName,
              arguments: input.arguments,
            },
          }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (!response.ok) {
          const retryable = response.status >= 500;

          if (retryable && attempt < maxAttempts) {
            continue;
          }

          return {
            ok: false,
            error: {
              code: 'provider_http_error',
              message: 'Provider MCP call failed.',
              status: response.status,
              retryable,
              attempts: attempt,
            },
          };
        }

        const responsePayload = await readJsonResponse(
          response,
          attempt,
          'Provider MCP call failed.',
        );

        if (!responsePayload.ok) {
          return responsePayload;
        }

        const parsed = parseJsonRpcResponse(responsePayload.value);

        if (parsed.ok) {
          return { ok: true, result: parsed.result };
        }

        return {
          ok: false,
          error: {
            code: parsed.code,
            message: 'Provider MCP call failed.',
            retryable: false,
            attempts: attempt,
          },
        };
      } catch {
        lastNetworkError = true;

        if (attempt < maxAttempts) {
          continue;
        }
      }
    }

    return {
      ok: false,
      error: {
        code: lastNetworkError ? 'provider_network_error' : 'provider_http_error',
        message: 'Provider MCP call failed.',
        retryable: true,
        attempts: maxAttempts,
      },
    };
  }

  async listTools(input: ProviderMcpListToolsInput): Promise<ProviderMcpListToolsResult> {
    const maxAttempts = this.maxRetries + 1;
    let lastNetworkError = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await fetch(input.endpointUrl, {
          method: 'POST',
          headers: buildHeaders(input.providerToken),
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: input.requestId,
            method: 'tools/list',
          }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (!response.ok) {
          const retryable = response.status >= 500;

          if (retryable && attempt < maxAttempts) {
            continue;
          }

          return {
            ok: false,
            error: {
              code: 'provider_http_error',
              message: 'Provider MCP tool discovery failed.',
              status: response.status,
              retryable,
              attempts: attempt,
            },
          };
        }

        const responsePayload = await readJsonResponse(
          response,
          attempt,
          'Provider MCP tool discovery failed.',
        );

        if (!responsePayload.ok) {
          return responsePayload;
        }

        const parsed = parseJsonRpcResponse(responsePayload.value);

        if (!parsed.ok) {
          return {
            ok: false,
            error: {
              code: parsed.code,
              message: 'Provider MCP tool discovery failed.',
              retryable: false,
              attempts: attempt,
            },
          };
        }

        const tools = parseToolsListResult(parsed.result);

        if (tools === null) {
          return {
            ok: false,
            error: {
              code: 'provider_invalid_json',
              message: 'Provider MCP tool discovery failed.',
              retryable: false,
              attempts: attempt,
            },
          };
        }

        return { ok: true, tools };
      } catch {
        lastNetworkError = true;

        if (attempt < maxAttempts) {
          continue;
        }
      }
    }

    return {
      ok: false,
      error: {
        code: lastNetworkError ? 'provider_network_error' : 'provider_http_error',
        message: 'Provider MCP tool discovery failed.',
        retryable: true,
        attempts: maxAttempts,
      },
    };
  }
}

const buildHeaders = (providerToken: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
  };

  if (providerToken !== null) {
    headers.authorization = `Bearer ${providerToken}`;
  }

  return headers;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readJsonResponse = async (
  response: Response,
  attempt: number,
  failureMessage: string,
): Promise<
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: ProviderMcpSafeError }
> => {
  try {
    return { ok: true, value: parseProviderResponseBody(await response.text(), response.headers) };
  } catch {
    return {
      ok: false,
      error: {
        code: 'provider_invalid_json',
        message: failureMessage,
        retryable: false,
        attempts: attempt,
      },
    };
  }
};

const parseProviderResponseBody = (body: string, headers: Headers): unknown => {
  const contentType = headers.get('content-type') ?? '';

  if (contentType.includes('text/event-stream')) {
    return parseEventStreamJson(body);
  }

  return JSON.parse(body) as unknown;
};

const parseEventStreamJson = (body: string): unknown => {
  for (const event of body.split(/\r?\n\r?\n/u)) {
    const data = event
      .split(/\r?\n/u)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trimStart())
      .join('\n')
      .trim();

    if (data.length > 0 && data !== '[DONE]') {
      return JSON.parse(data) as unknown;
    }
  }

  throw new SyntaxError('No JSON-RPC event data found.');
};

const parseJsonRpcResponse = (
  value: unknown,
):
  | { readonly ok: true; readonly result: unknown }
  | {
      readonly ok: false;
      readonly code: 'provider_invalid_json' | 'provider_json_rpc_error';
    } => {
  if (!isObject(value)) {
    return { ok: false, code: 'provider_invalid_json' };
  }

  if ('error' in value) {
    return { ok: false, code: 'provider_json_rpc_error' };
  }

  if ('result' in value) {
    return { ok: true, result: value.result };
  }

  return { ok: false, code: 'provider_invalid_json' };
};

const parseToolsListResult = (result: unknown): readonly ProviderMcpDiscoveredTool[] | null => {
  if (!isObject(result) || !Array.isArray(result.tools)) {
    return null;
  }

  const tools: ProviderMcpDiscoveredTool[] = [];

  for (const tool of result.tools) {
    const parsed = parseDiscoveredTool(tool);

    if (parsed === null) {
      return null;
    }

    tools.push(parsed);
  }

  return tools;
};

const parseDiscoveredTool = (tool: unknown): ProviderMcpDiscoveredTool | null => {
  if (!isObject(tool) || typeof tool.name !== 'string' || tool.name.trim().length === 0) {
    return null;
  }

  const parsed: {
    name: string;
    title?: string;
    displayName?: string;
    description?: string;
    inputSchema?: unknown;
    outputSchema?: unknown;
  } = { name: tool.name };

  if (!copyOptionalString(tool, parsed, 'title')) {
    return null;
  }

  if (!copyOptionalString(tool, parsed, 'displayName')) {
    return null;
  }

  if (!copyOptionalString(tool, parsed, 'description')) {
    return null;
  }

  if (!copyOptionalSchema(tool, parsed, 'inputSchema')) {
    return null;
  }

  if (!copyOptionalSchema(tool, parsed, 'outputSchema')) {
    return null;
  }

  return parsed;
};

const copyOptionalString = <TKey extends 'title' | 'displayName' | 'description'>(
  source: Record<string, unknown>,
  target: { [K in TKey]?: string },
  key: TKey,
): boolean => {
  if (!(key in source)) {
    return true;
  }

  if (typeof source[key] !== 'string') {
    return false;
  }

  target[key] = source[key];
  return true;
};

const copyOptionalSchema = <TKey extends 'inputSchema' | 'outputSchema'>(
  source: Record<string, unknown>,
  target: { [K in TKey]?: unknown },
  key: TKey,
): boolean => {
  if (!(key in source)) {
    return true;
  }

  if (!isObject(source[key])) {
    return false;
  }

  target[key] = source[key];
  return true;
};
