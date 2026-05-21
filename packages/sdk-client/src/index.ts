/**
 * Fetch-compatible adapter accepted by the MCP Nexus SDK.
 */
export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

/**
 * Supported safe SDK error codes returned by MCP Nexus client operations.
 */
export type McpNexusErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'permission_denied'
  | 'provider_reconnect_required'
  | 'high_risk_confirmation_required'
  | 'rate_limited'
  | 'unavailable'
  | 'unknown_safe_error';

/**
 * Options used to construct a consumer-facing MCP Nexus client.
 */
export interface McpNexusClientOptions {
  /** Base URL for the MCP Nexus API, for example `https://api.example.test`. */
  readonly baseUrl: string;
  /** Caller-owned bearer token or token provider. The SDK never logs or serializes this value. */
  readonly accessToken: string | (() => string | Promise<string>);
  /** Optional fetch implementation for tests, workers, and alternate runtimes. */
  readonly fetch?: FetchLike;
  /** Per-request timeout in milliseconds. Defaults to 15000. */
  readonly timeoutMs?: number;
  /** Optional request ID value or provider propagated as `x-request-id`. */
  readonly requestId?: string | (() => string);
}

/**
 * Safe serialized error shape suitable for application logs.
 */
export interface SerializedMcpNexusError {
  readonly name: 'McpNexusError';
  readonly code: McpNexusErrorCode;
  readonly message: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly retryAfterMs?: number;
}

/**
 * Customer-visible connector catalog returned by MCP Nexus.
 */
export interface ConnectorCatalogResponse {
  readonly categories: readonly ConnectorCatalogCategory[];
}

/**
 * Catalog group keyed by category slug.
 */
export interface ConnectorCatalogCategory {
  readonly categorySlug: string;
  readonly providers: readonly ConnectorCatalogProvider[];
}

/**
 * Catalog provider group containing one or more MCP server connectors.
 */
export interface ConnectorCatalogProvider {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly connectors: readonly ConnectorCatalogItem[];
}

/**
 * Customer-visible connector summary.
 */
export interface ConnectorCatalogItem {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly categorySlug?: string | null;
  readonly description?: string | null;
  readonly authBoundary?: string;
  readonly authType?: string;
  readonly transport?: string;
}

/**
 * Connector connection status for the current user.
 */
export interface ConnectorConnectionStatus {
  readonly connected: boolean;
  readonly connectionId?: string;
  readonly connectedAt?: string;
  readonly status?: string;
  readonly reconnectRequired?: boolean;
}

/**
 * Connected connector row composed from catalog and connection status calls.
 */
export interface ConnectedConnector {
  readonly connector: ConnectorCatalogItem;
  readonly status: ConnectorConnectionStatus;
}

/**
 * Tool permission state for one connector.
 */
export interface ConnectorPermissionsResponse {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tools: readonly ConnectorToolPermissionState[];
}

/**
 * Effective permission state for one tool.
 */
export interface ConnectorToolPermissionState {
  readonly mcpToolId?: string;
  readonly toolId?: string;
  readonly name?: string;
  readonly wireName?: string;
  readonly displayName?: string;
  readonly riskLevel?: string;
  readonly defaultPermission?: string;
  readonly effectivePermission?: string;
  readonly explicitPermission?: string | null;
  readonly requiredScopes?: readonly string[];
}

/**
 * Current MCP Nexus session response.
 */
export interface CurrentSessionResponse {
  readonly authenticated: boolean;
  readonly user?: {
    readonly id?: string;
    readonly email?: string;
    readonly name?: string;
    readonly roles?: readonly string[];
  };
}

/**
 * Input used to invoke an approved MCP tool through MCP Nexus.
 */
export interface McpToolCallInput {
  readonly toolName: string;
  readonly arguments?: Record<string, unknown>;
  readonly requestId?: string | number;
}

/**
 * Safe MCP tool call result returned by the gateway.
 */
export interface McpToolCallResult {
  readonly content?: readonly unknown[];
  readonly structuredContent?: unknown;
  readonly isError?: boolean;
}

interface ErrorOptions {
  readonly code: McpNexusErrorCode;
  readonly message: string;
  readonly status?: number | undefined;
  readonly requestId?: string | undefined;
  readonly retryAfterMs?: number | undefined;
}

/**
 * Safe MCP Nexus SDK error. It intentionally excludes request bodies, tokens, cookies, and raw
 * provider payloads from public properties and JSON serialization.
 */
export class McpNexusError extends Error {
  readonly code: McpNexusErrorCode;
  readonly status: number | undefined;
  readonly requestId: string | undefined;
  readonly retryAfterMs: number | undefined;

  constructor(options: ErrorOptions) {
    super(options.message);
    this.name = 'McpNexusError';
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.retryAfterMs = options.retryAfterMs;
  }

  /**
   * Serializes this error into a safe loggable object.
   */
  toJSON(): SerializedMcpNexusError {
    return serializeMcpNexusError(this);
  }
}

/**
 * Converts unknown thrown values into a safe serialized MCP Nexus error.
 */
export function serializeMcpNexusError(error: unknown): SerializedMcpNexusError {
  if (error instanceof McpNexusError) {
    const serialized: SerializedMcpNexusError = {
      name: 'McpNexusError',
      code: error.code,
      message: error.message,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
    };

    return serialized;
  }

  return {
    name: 'McpNexusError',
    code: 'unknown_safe_error',
    message: 'MCP Nexus request failed.',
  };
}

/**
 * Consumer TypeScript SDK for MCP Nexus HTTP and MCP JSON-RPC surfaces.
 */
export class McpNexusClient {
  private readonly baseUrl: string;
  private readonly accessToken: McpNexusClientOptions['accessToken'];
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly requestIdProvider: string | (() => string) | undefined;

  constructor(options: McpNexusClientOptions) {
    if (options.baseUrl.trim().length === 0) {
      throw new McpNexusError({
        code: 'unknown_safe_error',
        message: 'MCP Nexus base URL is required.',
      });
    }

    const fetchImpl = options.fetch ?? globalThis.fetch?.bind(globalThis);
    if (fetchImpl === undefined) {
      throw new McpNexusError({
        code: 'unavailable',
        message: 'No fetch implementation is available for MCP Nexus requests.',
      });
    }

    this.baseUrl = options.baseUrl.replace(/\/+$/u, '');
    this.accessToken = options.accessToken;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.requestIdProvider = options.requestId;
  }

  /**
   * Lists connectors visible to the current token.
   */
  async listConnectors(): Promise<ConnectorCatalogResponse> {
    return this.requestJson<ConnectorCatalogResponse>('/connectors/catalog');
  }

  /**
   * Lists connected connectors by reading catalog rows and composing connection status calls.
   */
  async listConnectedConnectors(): Promise<readonly ConnectedConnector[]> {
    const catalog = await this.listConnectors();
    const connectors = flattenConnectors(catalog);
    const connected: ConnectedConnector[] = [];

    for (const connector of connectors) {
      const status = await this.getConnectionStatus(
        connector.providerSlug,
        connector.mcpServerSlug,
      );
      if (status.connected) {
        connected.push({ connector, status });
      }
    }

    return connected;
  }

  /**
   * Reads connection status for a connector and the current user.
   */
  async getConnectionStatus(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<ConnectorConnectionStatus> {
    return this.requestJson<ConnectorConnectionStatus>(
      `/connectors/${encodePathSegment(providerSlug)}/${encodePathSegment(
        mcpServerSlug,
      )}/connection`,
    );
  }

  /**
   * Reads effective tool permission state for one connector.
   */
  async getPermissions(
    providerSlug: string,
    mcpServerSlug: string,
  ): Promise<ConnectorPermissionsResponse> {
    return this.requestJson<ConnectorPermissionsResponse>(
      `/connectors/${encodePathSegment(providerSlug)}/${encodePathSegment(
        mcpServerSlug,
      )}/permissions`,
    );
  }

  /**
   * Reads current session or profile metadata when the API exposes it.
   */
  async getCurrentSession(): Promise<CurrentSessionResponse> {
    return this.requestJson<CurrentSessionResponse>('/auth/session');
  }

  /**
   * Calls an approved MCP tool through the MCP Nexus `/mcp` JSON-RPC gateway.
   */
  async callTool(input: McpToolCallInput): Promise<McpToolCallResult> {
    const body = {
      jsonrpc: '2.0',
      id: input.requestId ?? this.resolveRequestId() ?? 'mcp-sdk-request',
      method: 'tools/call',
      params: {
        name: input.toolName,
        arguments: input.arguments ?? {},
      },
    };
    const response = await this.requestJson<{
      readonly result?: McpToolCallResult;
      readonly error?: {
        readonly code?: number;
        readonly message?: string;
      };
    }>('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (response.error !== undefined) {
      throw new McpNexusError({
        code: 'permission_denied',
        message: 'MCP Nexus denied that tool call.',
      });
    }

    return response.result ?? {};
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.resolveAccessToken();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${token}`);

    const requestId = this.resolveRequestId();
    if (requestId !== undefined) {
      headers.set('x-request-id', requestId);
    }

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
      });
      const body = await parseJson(response);
      if (!response.ok) {
        throw createHttpError(response, body);
      }

      return body as T;
    } catch (error) {
      if (error instanceof McpNexusError) {
        throw error;
      }

      throw new McpNexusError({
        code: 'unavailable',
        message: 'MCP Nexus API is unavailable.',
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async resolveAccessToken(): Promise<string> {
    const token =
      typeof this.accessToken === 'function' ? await this.accessToken() : this.accessToken;
    if (token.trim().length === 0) {
      throw new McpNexusError({
        code: 'unauthenticated',
        message: 'MCP Nexus access token is required.',
      });
    }

    return token;
  }

  private resolveRequestId(): string | undefined {
    const requestId =
      typeof this.requestIdProvider === 'function'
        ? this.requestIdProvider()
        : this.requestIdProvider;
    if (requestId === undefined || requestId.trim().length === 0) {
      return undefined;
    }

    return requestId;
  }
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) {
    return {};
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return {};
  }
}

function createHttpError(response: Response, body: unknown): McpNexusError {
  const code = mapErrorCode(response.status, readErrorToken(body));
  const retryAfterMs = readRetryAfterMs(response.headers);
  return new McpNexusError({
    code,
    status: response.status,
    requestId: response.headers.get('x-request-id') ?? undefined,
    retryAfterMs,
    message: safeMessageForCode(code),
  });
}

function mapErrorCode(status: number, bodyError: string | undefined): McpNexusErrorCode {
  if (status === 401) return 'unauthenticated';
  if (status === 403) {
    return bodyError === 'permission_denied' ? 'permission_denied' : 'forbidden';
  }
  if (status === 409 && bodyError === 'provider_reconnect_required') {
    return 'provider_reconnect_required';
  }
  if (
    (status === 409 || status === 428) &&
    bodyError === 'high_risk_confirmation_required'
  ) {
    return 'high_risk_confirmation_required';
  }
  if (status === 429) return 'rate_limited';
  if (status === 503) return 'unavailable';

  return 'unknown_safe_error';
}

function readErrorToken(body: unknown): string | undefined {
  if (body !== null && typeof body === 'object' && 'error' in body) {
    const error = (body as { readonly error?: unknown }).error;
    return typeof error === 'string' ? error : undefined;
  }

  return undefined;
}

function readRetryAfterMs(headers: Headers): number | undefined {
  const retryAfter = headers.get('retry-after');
  if (retryAfter === null) {
    return undefined;
  }

  const retryAfterSeconds = Number.parseInt(retryAfter, 10);
  if (Number.isNaN(retryAfterSeconds) || retryAfterSeconds < 0) {
    return undefined;
  }

  return retryAfterSeconds * 1000;
}

function safeMessageForCode(code: McpNexusErrorCode): string {
  switch (code) {
    case 'unauthenticated':
      return 'MCP Nexus authentication is required.';
    case 'forbidden':
      return 'MCP Nexus access is forbidden.';
    case 'permission_denied':
      return 'MCP Nexus denied that permission.';
    case 'provider_reconnect_required':
      return 'Provider reconnect is required before continuing.';
    case 'high_risk_confirmation_required':
      return 'High-risk confirmation is required before continuing.';
    case 'rate_limited':
      return 'MCP Nexus rate limit was reached.';
    case 'unavailable':
      return 'MCP Nexus API is unavailable.';
    case 'unknown_safe_error':
      return 'MCP Nexus request failed.';
  }
}

function flattenConnectors(catalog: ConnectorCatalogResponse): readonly ConnectorCatalogItem[] {
  return catalog.categories.flatMap((category) =>
    category.providers.flatMap((provider) => provider.connectors),
  );
}

function encodePathSegment(value: string): string {
  return encodeURIComponent(value);
}
