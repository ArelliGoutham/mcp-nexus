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
  'Local connector completion is available only in local environments.',
  'Local connector completion is available only for no-auth local MCP endpoints.',
  'Provider OAuth is not available for that connector.',
  'Pine Connect could not update connector connection state. Try again shortly.',
  'Pine Connect could not validate that permission request.',
  'Pine Connect could not find that tool for this connector.',
  'Pine Connect could not update connector permissions. Try again shortly.',
  'Sign in to Pine Connect to manage high-risk confirmations.',
  'Your Pine Connect account cannot manage high-risk confirmations.',
  'Pine Connect could not validate that confirmation request.',
  'Pine Connect could not find that confirmation session.',
  'Your Pine Connect account cannot access that confirmation session.',
  'That confirmation session can no longer be changed.',
  'Pine Connect could not safely record that confirmation decision. Try again shortly.',
  'Logout could not be completed. Please try again.',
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

/** Safe Keycloak SSO logout response consumed only for browser redirection. */
export interface KeycloakLogoutResponse {
  readonly authenticated: false;
  readonly keycloakLogoutUrl: string;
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

/** User-facing connector connection lifecycle state returned by the API. */
export interface ConnectorConnectionStatusResponse {
  readonly connected: boolean;
  readonly status?: string;
  readonly authBoundary?: string;
  readonly scopes?: readonly string[];
  readonly connectedAt?: string;
}

/** Safe provider OAuth start response consumed only for browser redirection. */
export interface StartConnectorOAuthResponse {
  readonly authorizationUrl: string;
  readonly expiresAt: string;
}

/** Explicit or effective tool permission value that the portal can set. */
export type ConnectorToolPermission = 'allow' | 'deny';

/** Persisted tool permission state for one visible connector tool. */
export interface ConnectorPermissionTool {
  readonly toolId: string;
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly riskLevel: string;
  readonly defaultPermission: string;
  readonly permission: ConnectorToolPermission;
  readonly source: string;
}

/** Persisted permission state for visible tools on one connector. */
export interface ConnectorPermissionsResponse {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tools: readonly ConnectorPermissionTool[];
}

/** Result returned after changing or revoking one persisted tool permission. */
export interface ConnectorPermissionMutationResponse {
  readonly toolId: string;
  readonly permission: ConnectorToolPermission;
  readonly source: string;
}

/** Customer-visible lifecycle state for a high-risk confirmation session. */
export type HighRiskConfirmationStatus =
  | 'pending'
  | 'approved'
  | 'denied'
  | 'expired'
  | 'consumed';

/** Safe high-risk confirmation metadata returned to the customer UI. */
export interface HighRiskConfirmationSession {
  readonly sessionId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly toolWireName: string;
  readonly riskLevel: string;
  readonly intentDigest: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly status: HighRiskConfirmationStatus;
}

/** Safe read response for one high-risk confirmation session. */
export interface HighRiskConfirmationSessionResponse {
  readonly session: HighRiskConfirmationSession;
}

/** Safe approve response containing the one-time manual retry token. */
export interface ApproveHighRiskConfirmationResponse {
  readonly confirmationToken: string;
  readonly session: HighRiskConfirmationSession;
}

/** Safe deny response for one high-risk confirmation session. */
export interface DenyHighRiskConfirmationResponse {
  readonly session: HighRiskConfirmationSession;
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

/** Revokes the current Pine Connect browser session and clears the session cookie. */
export async function logoutSession(): Promise<SessionResponse> {
  return fetchJson('/auth/logout', { method: 'POST' }, isSessionResponse);
}

/** Revokes the Pine Connect session and returns the Keycloak SSO logout URL. */
export async function logoutKeycloakSession(): Promise<KeycloakLogoutResponse> {
  return fetchJson('/auth/keycloak/logout', { method: 'POST' }, isKeycloakLogoutResponse);
}

export async function getConnectorCatalog(): Promise<ConnectorCatalogResponse> {
  return fetchJson('/connectors/catalog', {}, isConnectorCatalogResponse);
}

export async function getConnectorDetails(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorDetailResponse> {
  const details = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}`,
    {},
    isConnectorDetailResponse,
  );

  return sanitizeConnectorDetailResponse(details);
}

export async function consumeDeepLink(input: {
  readonly session: string;
  readonly action: 'connect_connector' | 'manage_permissions';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}): Promise<ConsumeDeepLinkResponse> {
  return fetchJson(
    '/connector-deep-links/consume',
    {
      body: JSON.stringify(input),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    },
    isConsumeDeepLinkResponse,
  );
}

/** Loads the current persisted connection status for one connector. */
export async function getConnectionStatus(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorConnectionStatusResponse> {
  const status = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/connection`,
    {},
    isConnectorConnectionStatusResponse,
  );

  return sanitizeConnectorConnectionStatusResponse(status);
}

/** Completes a local-dev connector connection after a valid deep link has been consumed. */
export async function completeLocalConnection(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorConnectionStatusResponse> {
  const status = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/connection/local-complete`,
    { method: 'POST' },
    isConnectorConnectionStatusResponse,
  );

  return sanitizeConnectorConnectionStatusResponse(status);
}

/** Starts an external provider OAuth challenge for one connector. */
export async function startConnectorOAuth(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<StartConnectorOAuthResponse> {
  const result = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/connection/oauth/start`,
    { method: 'POST' },
    isStartConnectorOAuthResponse,
  );

  return sanitizeStartConnectorOAuthResponse(result);
}

/** Disconnects the current user from one connector and returns the persisted status. */
export async function disconnectConnector(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorConnectionStatusResponse> {
  const status = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/disconnect`,
    { method: 'POST' },
    isConnectorConnectionStatusResponse,
  );

  return sanitizeConnectorConnectionStatusResponse(status);
}

/** Loads persisted effective permission rows for visible tools on one connector. */
export async function getConnectorPermissions(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<ConnectorPermissionsResponse> {
  const permissions = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/permissions`,
    {},
    isConnectorPermissionsResponse,
  );

  return sanitizeConnectorPermissionsResponse(permissions);
}

/** Persists an explicit allow or deny decision for one connector tool. */
export async function setConnectorToolPermission(
  providerSlug: string,
  mcpServerSlug: string,
  toolId: string,
  permission: ConnectorToolPermission,
): Promise<ConnectorPermissionMutationResponse> {
  const result = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/permissions/${toolId}`,
    {
      body: JSON.stringify({ permission }),
      headers: { 'content-type': 'application/json' },
      method: 'PUT',
    },
    isConnectorPermissionMutationResponse,
  );

  return sanitizeConnectorPermissionMutationResponse(result);
}

/** Revokes an explicit permission decision for one connector tool. */
export async function revokeConnectorToolPermission(
  providerSlug: string,
  mcpServerSlug: string,
  toolId: string,
): Promise<ConnectorPermissionMutationResponse> {
  const result = await fetchJson(
    `/connectors/${providerSlug}/${mcpServerSlug}/permissions/${toolId}`,
    { method: 'DELETE' },
    isConnectorPermissionMutationResponse,
  );

  return sanitizeConnectorPermissionMutationResponse(result);
}

/** Loads safe customer-facing metadata for one high-risk confirmation session. */
export async function getHighRiskConfirmationSession(
  sessionId: string,
): Promise<HighRiskConfirmationSessionResponse> {
  const result = await fetchJson(
    `/confirmations/${encodeURIComponent(sessionId)}`,
    {},
    isHighRiskConfirmationSessionResponse,
  );

  return sanitizeHighRiskConfirmationSessionResponse(result);
}

/** Approves one pending high-risk confirmation session and returns its one-time retry token. */
export async function approveHighRiskConfirmationSession(
  sessionId: string,
): Promise<ApproveHighRiskConfirmationResponse> {
  const result = await fetchJson(
    `/confirmations/${encodeURIComponent(sessionId)}/approve`,
    { method: 'POST' },
    isApproveHighRiskConfirmationResponse,
  );

  return sanitizeApproveHighRiskConfirmationResponse(result);
}

/** Denies one pending high-risk confirmation session. */
export async function denyHighRiskConfirmationSession(
  sessionId: string,
): Promise<DenyHighRiskConfirmationResponse> {
  const result = await fetchJson(
    `/confirmations/${encodeURIComponent(sessionId)}/deny`,
    { method: 'POST' },
    isDenyHighRiskConfirmationResponse,
  );

  return sanitizeDenyHighRiskConfirmationResponse(result);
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

function sanitizeConnectorDetailResponse(
  details: ConnectorDetailResponse,
): ConnectorDetailResponse {
  return {
    connector: {
      providerSlug: details.connector.providerSlug,
      providerDisplayName: details.connector.providerDisplayName,
      mcpServerSlug: details.connector.mcpServerSlug,
      mcpServerDisplayName: details.connector.mcpServerDisplayName,
      description: details.connector.description,
      categorySlug: details.connector.categorySlug,
      authBoundary: details.connector.authBoundary,
      authType: details.connector.authType,
      transport: details.connector.transport,
      ...(details.connector.toolCount === undefined
        ? {}
        : { toolCount: details.connector.toolCount }),
    },
    tools: details.tools.map((tool) => ({
      name: tool.name,
      wireName: tool.wireName,
      displayName: tool.displayName,
      description: tool.description,
      requiredScopes: [...tool.requiredScopes],
      riskLevel: tool.riskLevel,
      defaultPermission: tool.defaultPermission,
    })),
  };
}

function sanitizeConnectorConnectionStatusResponse(
  status: ConnectorConnectionStatusResponse,
): ConnectorConnectionStatusResponse {
  return {
    connected: status.connected,
    ...(status.status === undefined ? {} : { status: status.status }),
    ...(status.authBoundary === undefined ? {} : { authBoundary: status.authBoundary }),
    ...(status.scopes === undefined ? {} : { scopes: [...status.scopes] }),
    ...(status.connectedAt === undefined ? {} : { connectedAt: status.connectedAt }),
  };
}

function sanitizeStartConnectorOAuthResponse(
  result: StartConnectorOAuthResponse,
): StartConnectorOAuthResponse {
  return {
    authorizationUrl: result.authorizationUrl,
    expiresAt: result.expiresAt,
  };
}

function sanitizeConnectorPermissionsResponse(
  permissions: ConnectorPermissionsResponse,
): ConnectorPermissionsResponse {
  return {
    providerSlug: permissions.providerSlug,
    mcpServerSlug: permissions.mcpServerSlug,
    tools: permissions.tools.map((tool) => ({
      toolId: tool.toolId,
      name: tool.name,
      wireName: tool.wireName,
      displayName: tool.displayName,
      riskLevel: tool.riskLevel,
      defaultPermission: tool.defaultPermission,
      permission: tool.permission,
      source: tool.source,
    })),
  };
}

function sanitizeConnectorPermissionMutationResponse(
  result: ConnectorPermissionMutationResponse,
): ConnectorPermissionMutationResponse {
  return {
    toolId: result.toolId,
    permission: result.permission,
    source: result.source,
  };
}

function sanitizeHighRiskConfirmationSessionResponse(
  result: HighRiskConfirmationSessionResponse,
): HighRiskConfirmationSessionResponse {
  return {
    session: sanitizeHighRiskConfirmationSession(result.session),
  };
}

function sanitizeApproveHighRiskConfirmationResponse(
  result: ApproveHighRiskConfirmationResponse,
): ApproveHighRiskConfirmationResponse {
  return {
    confirmationToken: result.confirmationToken,
    session: sanitizeHighRiskConfirmationSession(result.session),
  };
}

function sanitizeDenyHighRiskConfirmationResponse(
  result: DenyHighRiskConfirmationResponse,
): DenyHighRiskConfirmationResponse {
  return {
    session: sanitizeHighRiskConfirmationSession(result.session),
  };
}

function sanitizeHighRiskConfirmationSession(
  session: HighRiskConfirmationSession,
): HighRiskConfirmationSession {
  return {
    sessionId: session.sessionId,
    providerSlug: session.providerSlug,
    mcpServerSlug: session.mcpServerSlug,
    toolWireName: session.toolWireName,
    riskLevel: session.riskLevel,
    intentDigest: session.intentDigest,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    status: session.status,
  };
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

function isKeycloakLogoutResponse(value: unknown): value is KeycloakLogoutResponse {
  return (
    isJsonObject(value) &&
    value.authenticated === false &&
    typeof value.keycloakLogoutUrl === 'string' &&
    value.keycloakLogoutUrl.trim().length > 0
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
  if (
    !isJsonObject(value) ||
    typeof value.valid !== 'boolean' ||
    typeof value.message !== 'string'
  ) {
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

function isConnectorConnectionStatusResponse(
  value: unknown,
): value is ConnectorConnectionStatusResponse {
  return (
    isJsonObject(value) &&
    typeof value.connected === 'boolean' &&
    isOptionalString(value.status) &&
    isOptionalString(value.authBoundary) &&
    (value.scopes === undefined || isStringArray(value.scopes)) &&
    isOptionalString(value.connectedAt)
  );
}

function isStartConnectorOAuthResponse(value: unknown): value is StartConnectorOAuthResponse {
  return (
    isJsonObject(value) &&
    typeof value.authorizationUrl === 'string' &&
    typeof value.expiresAt === 'string'
  );
}

function isConnectorPermissionsResponse(value: unknown): value is ConnectorPermissionsResponse {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    Array.isArray(value.tools) &&
    value.tools.every(isConnectorPermissionTool)
  );
}

function isConnectorPermissionTool(value: unknown): value is ConnectorPermissionTool {
  return (
    isJsonObject(value) &&
    typeof value.toolId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.wireName === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.riskLevel === 'string' &&
    typeof value.defaultPermission === 'string' &&
    isConnectorToolPermission(value.permission) &&
    typeof value.source === 'string'
  );
}

function isConnectorPermissionMutationResponse(
  value: unknown,
): value is ConnectorPermissionMutationResponse {
  return (
    isJsonObject(value) &&
    typeof value.toolId === 'string' &&
    isConnectorToolPermission(value.permission) &&
    typeof value.source === 'string'
  );
}

function isHighRiskConfirmationSessionResponse(
  value: unknown,
): value is HighRiskConfirmationSessionResponse {
  return isJsonObject(value) && isHighRiskConfirmationSession(value.session);
}

function isApproveHighRiskConfirmationResponse(
  value: unknown,
): value is ApproveHighRiskConfirmationResponse {
  return (
    isJsonObject(value) &&
    typeof value.confirmationToken === 'string' &&
    value.confirmationToken.trim().length > 0 &&
    isHighRiskConfirmationSession(value.session)
  );
}

function isDenyHighRiskConfirmationResponse(
  value: unknown,
): value is DenyHighRiskConfirmationResponse {
  return isJsonObject(value) && isHighRiskConfirmationSession(value.session);
}

function isHighRiskConfirmationSession(value: unknown): value is HighRiskConfirmationSession {
  return (
    isJsonObject(value) &&
    typeof value.sessionId === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.toolWireName === 'string' &&
    typeof value.riskLevel === 'string' &&
    typeof value.intentDigest === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.expiresAt === 'string' &&
    isHighRiskConfirmationStatus(value.status)
  );
}

function isHighRiskConfirmationStatus(value: unknown): value is HighRiskConfirmationStatus {
  return (
    value === 'pending' ||
    value === 'approved' ||
    value === 'denied' ||
    value === 'expired' ||
    value === 'consumed'
  );
}

function isConnectorToolPermission(value: unknown): value is ConnectorToolPermission {
  return value === 'allow' || value === 'deny';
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
