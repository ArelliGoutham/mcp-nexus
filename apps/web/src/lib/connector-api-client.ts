import { getPublicApiBaseUrl } from './public-runtime-config.js';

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
  readonly toolCount: number;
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

  return (await response.json()) as T;
}
