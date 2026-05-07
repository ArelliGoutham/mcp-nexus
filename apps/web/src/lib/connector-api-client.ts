import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericConnectorApiErrorMessage = 'Pine Connect could not load this data. Please try again.';

const safeConnectorApiErrorMessages = new Set([
  'This Pine Connect link is no longer available. Start the action again from your AI client or dashboard.',
  'Sign in to Pine Connect to continue.',
  'Sign in to Pine Connect to manage connectors.',
  'Pine Connect could not verify your session. Try again shortly.',
  'Your Pine Connect account cannot access the user connector portal.',
  'Pine Connect could not validate this connector link.',
  'Pine Connect could not find that connector.',
]);

type JsonObject = Record<string, unknown>;

export interface SessionResponse {
  readonly authenticated: boolean;
  readonly user?: {
    readonly id?: string;
    readonly email?: string;
    readonly displayName?: string;
    readonly roles: readonly string[];
  };
}

export interface ConnectorCatalogResponse {
  readonly categories: readonly ConnectorCategory[];
}

export interface ConnectorCategory {
  readonly categorySlug: string;
  readonly providers: readonly ConnectorProviderGroup[];
}

export interface ConnectorProviderGroup {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly connectors: readonly ConnectorCatalogItem[];
}

export interface ConnectorCatalogItem {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly authType: string;
  readonly transport: string;
  readonly toolCount?: number;
}

export interface ConnectorDetailResponse {
  readonly connector: ConnectorCatalogItem;
  readonly tools: readonly ConnectorTool[];
}

export interface ConnectorTool {
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: string;
  readonly defaultPermission: string;
}

export interface ConsumeDeepLinkResponse {
  readonly valid: boolean;
  readonly action?: 'connect_connector' | 'manage_permissions';
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly connectionPersistenceAvailable?: boolean;
  readonly message: string;
  readonly error?: string;
}

/**
 * Error thrown for non-OK connector API responses after sensitive response
 * fields have been discarded.
 */
export class ConnectorApiError extends Error {
  readonly userMessage: string;

  constructor(userMessage: string) {
    super(userMessage);
    this.name = 'ConnectorApiError';
    this.userMessage = userMessage;
  }
}

/**
 * Returns the safe user-facing connector API message for UI error states.
 */
export function getConnectorApiErrorMessage(error: unknown): string {
  if (error instanceof ConnectorApiError) {
    return error.userMessage;
  }

  return genericConnectorApiErrorMessage;
}

export async function getSession(): Promise<SessionResponse> {
  return fetchJson('/auth/session');
}

export async function getConnectorCatalog(): Promise<ConnectorCatalogResponse> {
  return fetchJson('/connectors/catalog');
}

export async function getConnectorDetails(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorDetailResponse> {
  return fetchJson(`/connectors/${providerSlug}/${mcpServerSlug}`);
}

export async function consumeDeepLink(input: {
  readonly session: string;
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}): Promise<ConsumeDeepLinkResponse> {
  return fetchJson('/connector-deep-links/consume', {
    body: JSON.stringify(input),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });
}

export async function fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
  });
  const body = await parseJsonBody(response);

  if (!response.ok) {
    throw new ConnectorApiError(getSafeResponseMessage(body));
  }

  if (body === null) {
    throw new ConnectorApiError(genericConnectorApiErrorMessage);
  }

  return body as T;
}

async function parseJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getSafeResponseMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string' && body.message.trim().length > 0) {
    const message = body.message.trim();
    if (safeConnectorApiErrorMessages.has(message)) {
      return message;
    }
  }

  return genericConnectorApiErrorMessage;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
