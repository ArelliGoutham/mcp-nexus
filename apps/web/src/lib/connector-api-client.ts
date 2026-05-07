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
type ResponseValidator<T> = (body: unknown) => body is T;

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

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericConnectorApiErrorMessage;
}

export async function getSession(): Promise<SessionResponse> {
  return fetchJson('/auth/session', {}, isSessionResponse);
}

export async function getConnectorCatalog(): Promise<ConnectorCatalogResponse> {
  return fetchJson('/connectors/catalog', {}, isConnectorCatalogResponse);
}

export async function getConnectorDetails(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorDetailResponse> {
  return fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}`,
    {},
    isConnectorDetailResponse,
  );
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
  }, isConsumeDeepLinkResponse);
}

export async function fetchJson<T>(
  path: string,
  init: RequestInit,
  validate: ResponseValidator<T>,
): Promise<T> {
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

  if (!validate(body)) {
    throw new ConnectorApiError(genericConnectorApiErrorMessage);
  }

  return body;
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

function isSessionResponse(value: unknown): value is SessionResponse {
  if (!isJsonObject(value) || typeof value.authenticated !== 'boolean') {
    return false;
  }

  if (value.user === undefined) {
    return true;
  }

  return (
    isJsonObject(value.user) &&
    isOptionalString(value.user.id) &&
    isOptionalString(value.user.email) &&
    isOptionalString(value.user.displayName) &&
    isStringArray(value.user.roles)
  );
}

function isConnectorCatalogResponse(value: unknown): value is ConnectorCatalogResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.categories) &&
    value.categories.every(isConnectorCategory)
  );
}

function isConnectorCategory(value: unknown): value is ConnectorCategory {
  return (
    isJsonObject(value) &&
    typeof value.categorySlug === 'string' &&
    Array.isArray(value.providers) &&
    value.providers.every(isConnectorProviderGroup)
  );
}

function isConnectorProviderGroup(value: unknown): value is ConnectorProviderGroup {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    Array.isArray(value.connectors) &&
    value.connectors.every(isConnectorCatalogItem)
  );
}

function isConnectorCatalogItem(value: unknown): value is ConnectorCatalogItem {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isNullableString(value.description) &&
    isNullableString(value.categorySlug) &&
    typeof value.authBoundary === 'string' &&
    typeof value.authType === 'string' &&
    typeof value.transport === 'string' &&
    (value.toolCount === undefined || typeof value.toolCount === 'number')
  );
}

function isConnectorDetailResponse(value: unknown): value is ConnectorDetailResponse {
  return (
    isJsonObject(value) &&
    isConnectorCatalogItem(value.connector) &&
    Array.isArray(value.tools) &&
    value.tools.every(isConnectorTool)
  );
}

function isConnectorTool(value: unknown): value is ConnectorTool {
  return (
    isJsonObject(value) &&
    typeof value.name === 'string' &&
    typeof value.wireName === 'string' &&
    typeof value.displayName === 'string' &&
    isNullableString(value.description) &&
    isStringArray(value.requiredScopes) &&
    typeof value.riskLevel === 'string' &&
    typeof value.defaultPermission === 'string'
  );
}

function isConsumeDeepLinkResponse(value: unknown): value is ConsumeDeepLinkResponse {
  if (!isJsonObject(value) || typeof value.valid !== 'boolean' || typeof value.message !== 'string') {
    return false;
  }

  if (value.action !== undefined && !isDeepLinkAction(value.action)) {
    return false;
  }

  if (value.valid && !isDeepLinkAction(value.action)) {
    return false;
  }

  return (
    isOptionalString(value.providerSlug) &&
    isOptionalString(value.mcpServerSlug) &&
    (value.connectionPersistenceAvailable === undefined ||
      typeof value.connectionPersistenceAvailable === 'boolean') &&
    isOptionalString(value.error)
  );
}

function isDeepLinkAction(value: unknown): value is ConsumeDeepLinkResponse['action'] {
  return value === 'connect_connector' || value === 'manage_permissions';
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
