import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import { scanForPromptInjection } from './prompt-injection-scanner.js';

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
    | 'provider_json_rpc_error'
    | 'provider_endpoint_rejected';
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
 * Resolves a provider MCP hostname into network addresses for SSRF protection.
 */
export type ProviderMcpHostnameResolver = (hostname: string) => Promise<readonly string[]>;

/**
 * DNS-backed provider hostname resolver used by production API factories.
 */
export const defaultProviderMcpHostnameResolver: ProviderMcpHostnameResolver = async (hostname) => {
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  return addresses.map((address) => address.address);
};

/**
 * Configuration for the HTTP JSON-RPC provider MCP adapter.
 */
export interface HttpJsonRpcProviderMcpClientOptions {
  /** Timeout in milliseconds for each provider HTTP attempt. */
  readonly timeoutMs: number;
  /** Maximum number of retries after the initial attempt for network and 5xx failures. */
  readonly maxRetries: number;
  /** Allows loopback/private provider endpoints for local fixture development. */
  readonly allowPrivateNetworkUrls?: boolean;
  /** Optional hostname resolver for rejecting DNS names that resolve to private networks. */
  readonly hostnameResolver?: ProviderMcpHostnameResolver | null;
}

/**
 * HTTP adapter that calls provider-hosted MCP endpoints using JSON-RPC tools/call.
 */
export class HttpJsonRpcProviderMcpClient implements ProviderMcpClient {
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly allowPrivateNetworkUrls: boolean;
  private readonly hostnameResolver: ProviderMcpHostnameResolver | null;

  /**
   * Creates an HTTP JSON-RPC provider MCP client.
   *
   * @param options - Timeout and retry policy.
   */
  constructor(options: HttpJsonRpcProviderMcpClientOptions) {
    this.timeoutMs = options.timeoutMs;
    this.maxRetries = Math.max(0, options.maxRetries);
    this.allowPrivateNetworkUrls = options.allowPrivateNetworkUrls ?? false;
    this.hostnameResolver = options.hostnameResolver ?? null;
  }

  async callTool(input: ProviderMcpCallInput): Promise<ProviderMcpCallResult> {
    const endpointValidation = await validateProviderMcpEndpointUrl(input.endpointUrl, {
      allowPrivateNetworkUrls: this.allowPrivateNetworkUrls,
      hostnameResolver: this.hostnameResolver,
    });
    if (!endpointValidation.ok) {
      return endpointRejectedFailure();
    }

    const maxAttempts = this.maxRetries + 1;
    let lastNetworkError = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await fetch(endpointValidation.url, {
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
          redirect: 'error',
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
    const endpointValidation = await validateProviderMcpEndpointUrl(input.endpointUrl, {
      allowPrivateNetworkUrls: this.allowPrivateNetworkUrls,
      hostnameResolver: this.hostnameResolver,
    });
    if (!endpointValidation.ok) {
      return endpointRejectedFailure();
    }

    const maxAttempts = this.maxRetries + 1;
    let lastNetworkError = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await fetch(endpointValidation.url, {
          method: 'POST',
          headers: buildHeaders(input.providerToken),
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: input.requestId,
            method: 'tools/list',
          }),
          redirect: 'error',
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

const endpointRejectedFailure = (): {
  readonly ok: false;
  readonly error: ProviderMcpSafeError;
} => ({
  ok: false,
  error: {
    code: 'provider_endpoint_rejected',
    message: 'Provider MCP endpoint is not allowed.',
    retryable: false,
    attempts: 0,
  },
});

const validateProviderMcpEndpointUrl = async (
  endpointUrl: string,
  options: {
    readonly allowPrivateNetworkUrls: boolean;
    readonly hostnameResolver: ProviderMcpHostnameResolver | null;
  },
): Promise<{ readonly ok: true; readonly url: string } | { readonly ok: false }> => {
  let url: URL;

  try {
    url = new URL(endpointUrl);
  } catch {
    return { ok: false };
  }

  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.hostname.length === 0 ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    return { ok: false };
  }

  if (options.allowPrivateNetworkUrls) {
    return { ok: true, url: endpointUrl };
  }

  const hostname = normalizeProviderEndpointHostname(url.hostname);
  if (hostname === null || isBlockedProviderEndpointHostname(hostname)) {
    return { ok: false };
  }

  const hostnameIpVersion = isIP(hostname);
  if (hostnameIpVersion !== 0) {
    return isBlockedProviderEndpointAddress(hostname)
      ? { ok: false }
      : { ok: true, url: endpointUrl };
  }

  if (options.hostnameResolver === null) {
    return { ok: true, url: endpointUrl };
  }

  let resolvedAddresses: readonly string[];
  try {
    resolvedAddresses = await options.hostnameResolver(hostname);
  } catch {
    return { ok: false };
  }

  if (resolvedAddresses.length === 0) {
    return { ok: false };
  }

  for (const address of resolvedAddresses) {
    const normalizedAddress = normalizeProviderEndpointHostname(address);
    if (
      normalizedAddress === null ||
      isIP(normalizedAddress) === 0 ||
      isBlockedProviderEndpointAddress(normalizedAddress)
    ) {
      return { ok: false };
    }
  }

  return { ok: true, url: endpointUrl };
};

const normalizeProviderEndpointHostname = (hostname: string): string | null => {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  const withoutTrailingRoot = normalized.endsWith('.') ? normalized.slice(0, -1) : normalized;

  if (
    withoutTrailingRoot.length === 0 ||
    withoutTrailingRoot.startsWith('.') ||
    withoutTrailingRoot.endsWith('.') ||
    withoutTrailingRoot.includes('..')
  ) {
    return null;
  }

  return withoutTrailingRoot;
};

const isBlockedProviderEndpointHostname = (hostname: string): boolean =>
  hostname === 'localhost' ||
  hostname === 'localhost.localdomain' ||
  hostname.endsWith('.localhost') ||
  hostname.endsWith('.local') ||
  hostname.endsWith('.test') ||
  hostname.endsWith('.invalid');

const isBlockedProviderEndpointAddress = (address: string): boolean => {
  const ipv4Octets = parseIpv4Octets(address);
  if (ipv4Octets !== null) {
    return isBlockedIpv4Address(ipv4Octets);
  }

  const mappedIpv4Octets = parseIpv4MappedIpv6Octets(address);
  if (mappedIpv4Octets !== null) {
    return isBlockedIpv4Address(mappedIpv4Octets);
  }

  const compatibleIpv4Octets = parseIpv4CompatibleIpv6Octets(address);
  if (compatibleIpv4Octets !== null) {
    return isBlockedIpv4Address(compatibleIpv4Octets);
  }

  return address.includes(':') && isBlockedIpv6Address(address);
};

const isBlockedIpv4Address = (octets: readonly [number, number, number, number]): boolean => {
  const [first, second, third] = octets;
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 0 && third === 0) ||
    (first === 192 && second === 0 && third === 2) ||
    (first === 192 && second === 88 && third === 99) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113)
  );
};

const isBlockedIpv6Address = (address: string): boolean => {
  const embeddedIpv4Octets = parseEmbeddedIpv4Suffix(address);
  if (embeddedIpv4Octets !== null && isBlockedIpv4Address(embeddedIpv4Octets)) {
    return true;
  }

  if (
    address === '::' ||
    address === '::1' ||
    address.startsWith('::') ||
    address.startsWith('64:ff9b:')
  ) {
    return true;
  }

  const hextets = address.split(':');
  const firstHextet = parseIpv6Hextet(hextets[0] ?? '');
  const secondHextet = parseIpv6Hextet(hextets[1] ?? '');
  if (firstHextet === null) {
    return true;
  }

  return (
    (firstHextet & 0xfe00) === 0xfc00 ||
    (firstHextet & 0xffc0) === 0xfe80 ||
    (firstHextet & 0xffc0) === 0xfec0 ||
    (firstHextet & 0xff00) === 0xff00 ||
    address.startsWith('100::') ||
    (firstHextet === 0x2001 && secondHextet === 0x0000) ||
    (firstHextet === 0x2001 && secondHextet === 0x0002) ||
    (firstHextet === 0x2001 && secondHextet === 0x0db8) ||
    firstHextet === 0x2002
  );
};

const parseIpv4Octets = (value: string): readonly [number, number, number, number] | null => {
  const parts = value.split('.');
  if (parts.length !== 4) {
    return null;
  }

  const octets = parts.map((part) => {
    if (!/^(?:0|[1-9][0-9]{0,2})$/u.test(part)) {
      return Number.NaN;
    }

    return Number(part);
  });

  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return null;
  }

  return octets as [number, number, number, number];
};

const parseIpv4MappedIpv6Octets = (
  hostname: string,
): readonly [number, number, number, number] | null => {
  if (!hostname.startsWith('::ffff:')) {
    return null;
  }

  const suffix = hostname.slice('::ffff:'.length);
  const dottedOctets = parseIpv4Octets(suffix);
  if (dottedOctets !== null) {
    return dottedOctets;
  }

  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const high = parseIpv6Hextet(hextets[0] ?? '');
  const low = parseIpv6Hextet(hextets[1] ?? '');
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
};

const parseIpv4CompatibleIpv6Octets = (
  hostname: string,
): readonly [number, number, number, number] | null => {
  if (!hostname.startsWith('::')) {
    return null;
  }

  const suffix = hostname.slice('::'.length);
  const hextets = suffix.split(':');
  if (hextets.length !== 2) {
    return null;
  }

  const high = parseIpv6Hextet(hextets[0] ?? '');
  const low = parseIpv6Hextet(hextets[1] ?? '');
  if (high === null || low === null) {
    return null;
  }

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff];
};

const parseEmbeddedIpv4Suffix = (
  hostname: string,
): readonly [number, number, number, number] | null => {
  const lastColonIndex = hostname.lastIndexOf(':');
  if (lastColonIndex === -1) {
    return null;
  }

  return parseIpv4Octets(hostname.slice(lastColonIndex + 1));
};

const parseIpv6Hextet = (value: string): number | null => {
  if (!/^[0-9a-f]{1,4}$/u.test(value)) {
    return null;
  }

  return Number.parseInt(value, 16);
};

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

  // Prompt injection detection on tool descriptions (OWASP LLM01)
  const descriptionScan =
    typeof parsed.description === 'string'
      ? scanForPromptInjection(parsed.description)
      : { detected: false as const };

  if (descriptionScan.detected) {
    parsed.description = '[Description blocked: potential prompt injection detected]';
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
