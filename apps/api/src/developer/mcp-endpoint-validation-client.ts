import type { JsonObject } from '@pine-connect/registry';

export type McpEndpointValidationClientFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type McpEndpointValidationCheckOutcomeStatus = 'passed' | 'failed';

export interface McpEndpointValidationCheckOutcome {
  readonly status: McpEndpointValidationCheckOutcomeStatus;
  readonly safeCode: string;
  readonly safeMessage: string;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly durationMs: number;
  readonly safeMetadata: JsonObject;
}

export class McpEndpointValidationClient {
  private readonly fetch: McpEndpointValidationClientFetch;
  private readonly timeoutMs: number;

  constructor(input: {
    readonly fetch?: McpEndpointValidationClientFetch;
    readonly timeoutMs: number;
  }) {
    this.fetch = input.fetch ?? fetch;
    this.timeoutMs = input.timeoutMs;
  }

  async probeReachability(input: {
    readonly endpointUrl: string;
    readonly requestId: string;
  }): Promise<McpEndpointValidationCheckOutcome> {
    const startedAt = Date.now();

    try {
      const response = await this.fetch(input.endpointUrl, {
        method: 'POST',
        headers: buildJsonRpcHeaders(),
        body: JSON.stringify(buildInitializeRequest(input.requestId)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (response.ok || response.status === 401) {
        return passed('reachability_ok', 'Provider endpoint is reachable.', startedAt, {
          httpStatus: response.status,
        });
      }

      return httpFailure(response.status, 'Provider endpoint is not reachable.', startedAt);
    } catch {
      return networkFailure('Provider endpoint is not reachable.', startedAt);
    }
  }

  async initialize(input: {
    readonly endpointUrl: string;
    readonly requestId: string;
  }): Promise<McpEndpointValidationCheckOutcome> {
    const startedAt = Date.now();

    try {
      const response = await this.fetch(input.endpointUrl, {
        method: 'POST',
        headers: buildJsonRpcHeaders(),
        body: JSON.stringify(buildInitializeRequest(input.requestId)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        return httpFailure(response.status, 'Provider MCP initialize failed.', startedAt);
      }

      const parsed = await readJsonRpcResponse(response, startedAt, 'Provider MCP initialize failed.');
      if (!parsed.ok) {
        return parsed.error;
      }

      const result = parseInitializeResult(parsed.result);
      if (result === null) {
        return failed(
          'provider_invalid_json',
          'Provider MCP initialize failed.',
          startedAt,
          false,
          null,
        );
      }

      return passed('mcp_initialize_ok', 'Provider returned a valid MCP initialize result.', startedAt, {
        protocolVersion: result.protocolVersion,
        serverInfoPresent: result.serverInfoPresent,
      });
    } catch {
      return networkFailure('Provider MCP initialize failed.', startedAt);
    }
  }

  async listTools(input: {
    readonly endpointUrl: string;
    readonly requestId: string;
  }): Promise<McpEndpointValidationCheckOutcome> {
    const startedAt = Date.now();

    try {
      const response = await this.fetch(input.endpointUrl, {
        method: 'POST',
        headers: buildJsonRpcHeaders(),
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: input.requestId,
          method: 'tools/list',
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        return httpFailure(response.status, 'Provider MCP tools/list failed.', startedAt);
      }

      const parsed = await readJsonRpcResponse(response, startedAt, 'Provider MCP tools/list failed.');
      if (!parsed.ok) {
        return parsed.error;
      }

      const toolCount = parseToolCount(parsed.result);
      if (toolCount === null) {
        return failed(
          'provider_invalid_json',
          'Provider MCP tools/list failed.',
          startedAt,
          false,
          null,
        );
      }

      return passed('mcp_tools_list_ok', 'Provider returned a valid MCP tools list.', startedAt, {
        toolCount,
      });
    } catch {
      return networkFailure('Provider MCP tools/list failed.', startedAt);
    }
  }

  async validateOAuthMetadata(input: {
    readonly endpointUrl: string;
    readonly requestId: string;
  }): Promise<McpEndpointValidationCheckOutcome> {
    const startedAt = Date.now();

    try {
      const challengeResponse = await this.fetch(input.endpointUrl, {
        method: 'POST',
        headers: buildJsonRpcHeaders(),
        body: JSON.stringify(buildInitializeRequest(input.requestId)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const challenge = challengeResponse.headers.get('www-authenticate');
      const resourceMetadataUrl = parseResourceMetadataUrl(challenge);

      if (challengeResponse.status !== 401 || resourceMetadataUrl === null) {
        return failed(
          'oauth_challenge_missing',
          'Provider OAuth challenge metadata is missing.',
          startedAt,
          false,
          challengeResponse.status,
          { wwwAuthenticatePresent: challenge !== null },
        );
      }

      const resourceMetadata = await fetchJsonObject(
        this.fetch,
        resourceMetadataUrl,
        this.timeoutMs,
        startedAt,
        'Provider OAuth resource metadata is invalid.',
      );
      if (!resourceMetadata.ok) {
        return resourceMetadata.error;
      }

      const authorizationServerUrl = parseFirstAuthorizationServer(resourceMetadata.value);
      if (authorizationServerUrl === null) {
        return failed(
          'oauth_resource_metadata_invalid',
          'Provider OAuth resource metadata is invalid.',
          startedAt,
          false,
          null,
          {
            wwwAuthenticatePresent: true,
            resourceMetadataPresent: true,
          },
        );
      }

      const authorizationServerMetadata = await fetchJsonObject(
        this.fetch,
        buildAuthorizationServerMetadataUrl(authorizationServerUrl),
        this.timeoutMs,
        startedAt,
        'Provider OAuth authorization server metadata is invalid.',
      );
      if (!authorizationServerMetadata.ok) {
        return authorizationServerMetadata.error;
      }

      if (!hasAuthorizationServerEndpoints(authorizationServerMetadata.value)) {
        return failed(
          'oauth_authorization_server_metadata_invalid',
          'Provider OAuth authorization server metadata is invalid.',
          startedAt,
          false,
          null,
          {
            wwwAuthenticatePresent: true,
            resourceMetadataPresent: true,
            authorizationServerMetadataPresent: true,
          },
        );
      }

      return passed(
        'oauth_metadata_ok',
        'Provider OAuth challenge and metadata are valid.',
        startedAt,
        {
          wwwAuthenticatePresent: true,
          resourceMetadataPresent: true,
          authorizationServerMetadataPresent: true,
        },
      );
    } catch {
      return networkFailure('Provider OAuth metadata validation failed.', startedAt);
    }
  }
}

function buildJsonRpcHeaders(): Record<string, string> {
  return {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
  };
}

function buildInitializeRequest(requestId: string): JsonObject {
  return {
    jsonrpc: '2.0',
    id: requestId,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: {
        name: 'pine-connect-validation',
        version: '0.0.0',
      },
    },
  };
}

async function readJsonRpcResponse(
  response: Response,
  startedAt: number,
  failureMessage: string,
): Promise<
  | { readonly ok: true; readonly result: unknown }
  | { readonly ok: false; readonly error: McpEndpointValidationCheckOutcome }
> {
  try {
    const payload = parseProviderResponseBody(await response.text(), response.headers);
    const parsed = parseJsonRpcResponse(payload);

    if (parsed.ok) {
      return { ok: true, result: parsed.result };
    }

    return {
      ok: false,
      error: failed(parsed.safeCode, failureMessage, startedAt, false, null),
    };
  } catch {
    return {
      ok: false,
      error: failed('provider_invalid_json', failureMessage, startedAt, false, null),
    };
  }
}

function parseProviderResponseBody(body: string, headers: Headers): unknown {
  const contentType = headers.get('content-type') ?? '';
  if (contentType.includes('text/event-stream')) {
    return parseEventStreamJson(body);
  }

  return JSON.parse(body) as unknown;
}

function parseEventStreamJson(body: string): unknown {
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
}

function parseJsonRpcResponse(
  value: unknown,
):
  | { readonly ok: true; readonly result: unknown }
  | { readonly ok: false; readonly safeCode: 'provider_invalid_json' | 'provider_json_rpc_error' } {
  if (!isPlainObject(value)) {
    return { ok: false, safeCode: 'provider_invalid_json' };
  }

  if ('error' in value) {
    return { ok: false, safeCode: 'provider_json_rpc_error' };
  }

  if ('result' in value) {
    return { ok: true, result: value.result };
  }

  return { ok: false, safeCode: 'provider_invalid_json' };
}

function parseInitializeResult(
  result: unknown,
): { readonly protocolVersion: string; readonly serverInfoPresent: boolean } | null {
  if (!isPlainObject(result) || typeof result.protocolVersion !== 'string') {
    return null;
  }

  return {
    protocolVersion: result.protocolVersion,
    serverInfoPresent: isPlainObject(result.serverInfo),
  };
}

function parseToolCount(result: unknown): number | null {
  if (!isPlainObject(result) || !Array.isArray(result.tools)) {
    return null;
  }

  return result.tools.length;
}

async function fetchJsonObject(
  fetchClient: McpEndpointValidationClientFetch,
  url: string,
  timeoutMs: number,
  startedAt: number,
  failureMessage: string,
): Promise<
  | { readonly ok: true; readonly value: Record<string, unknown> }
  | { readonly ok: false; readonly error: McpEndpointValidationCheckOutcome }
> {
  const response = await fetchClient(url, {
    method: 'GET',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    return {
      ok: false,
      error: httpFailure(response.status, failureMessage, startedAt),
    };
  }

  try {
    const parsed = JSON.parse(await response.text()) as unknown;
    if (isPlainObject(parsed)) {
      return { ok: true, value: parsed };
    }
  } catch {
    // Return sanitized invalid metadata below.
  }

  return {
    ok: false,
    error: failed('provider_invalid_json', failureMessage, startedAt, false, null),
  };
}

function parseResourceMetadataUrl(headerValue: string | null): string | null {
  if (headerValue === null) {
    return null;
  }

  const match = /resource_metadata="([^"]+)"/iu.exec(headerValue);
  if (!match) {
    return null;
  }

  const resourceMetadataUrl = match[1];
  if (resourceMetadataUrl === undefined) {
    return null;
  }

  return safeHttpUrl(resourceMetadataUrl);
}

function parseFirstAuthorizationServer(metadata: Record<string, unknown>): string | null {
  const servers = metadata.authorization_servers;
  if (!Array.isArray(servers)) {
    return null;
  }

  const serverValues: readonly unknown[] = servers;
  const firstAuthorizationServer = serverValues[0];
  if (typeof firstAuthorizationServer !== 'string') {
    return null;
  }

  return safeHttpUrl(firstAuthorizationServer);
}

function buildAuthorizationServerMetadataUrl(issuerUrl: string): string {
  return `${issuerUrl.replace(/\/+$/u, '')}/.well-known/oauth-authorization-server`;
}

function hasAuthorizationServerEndpoints(metadata: Record<string, unknown>): boolean {
  return (
    typeof metadata.authorization_endpoint === 'string' &&
    typeof metadata.token_endpoint === 'string'
  );
}

function safeHttpUrl(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.username === '' &&
      parsed.password === ''
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

function passed(
  safeCode: string,
  safeMessage: string,
  startedAt: number,
  safeMetadata: JsonObject = {},
): McpEndpointValidationCheckOutcome {
  return {
    status: 'passed',
    safeCode,
    safeMessage,
    httpStatus: readOptionalHttpStatus(safeMetadata),
    retryable: false,
    durationMs: elapsed(startedAt),
    safeMetadata,
  };
}

function httpFailure(
  status: number,
  safeMessage: string,
  startedAt: number,
): McpEndpointValidationCheckOutcome {
  return failed('provider_http_error', safeMessage, startedAt, status >= 500, status);
}

function networkFailure(
  safeMessage: string,
  startedAt: number,
): McpEndpointValidationCheckOutcome {
  return failed('provider_network_error', safeMessage, startedAt, true, null);
}

function failed(
  safeCode: string,
  safeMessage: string,
  startedAt: number,
  retryable: boolean,
  httpStatus: number | null,
  safeMetadata: JsonObject = {},
): McpEndpointValidationCheckOutcome {
  return {
    status: 'failed',
    safeCode,
    safeMessage,
    httpStatus,
    retryable,
    durationMs: elapsed(startedAt),
    safeMetadata,
  };
}

function readOptionalHttpStatus(metadata: JsonObject): number | null {
  const status = metadata.httpStatus;
  return typeof status === 'number' ? status : null;
}

function elapsed(startedAt: number): number {
  return Math.max(0, Date.now() - startedAt);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
