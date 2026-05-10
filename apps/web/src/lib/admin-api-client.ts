import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericAdminApiErrorMessage =
  'Pine Connect could not load admin registry data. Please try again.';

const safeAdminApiErrorMessages = new Set([
  'Sign in to Pine Connect to access admin management.',
  'Your Pine Connect account cannot access admin management.',
  'Pine Connect could not verify your admin session. Try again shortly.',
  'Pine Connect could not find that provider.',
]);

type JsonObject = Record<string, unknown>;
type ResponseValidator<T> = (body: unknown) => body is T;

/** Admin portal capabilities resolved by the API from the current user's roles. */
export interface AdminAccess {
  readonly isAdmin: boolean;
  readonly canReadRegistry: boolean;
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly role: string | null;
}

/** Authenticated admin session response with safe user and capability fields. */
export interface AdminSessionResponse {
  readonly authenticated: true;
  readonly user: {
    readonly id?: string;
    readonly email?: string;
    readonly displayName?: string;
    readonly roles: readonly string[];
  };
  readonly adminAccess: AdminAccess;
}

/** Aggregate registry counts rendered on the read-only admin overview. */
export interface AdminRegistrySummary {
  readonly environment: string;
  readonly providerCount: number;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly disabledObjectCount: number;
}

/** Provider row and aggregate counts rendered in the admin registry overview. */
export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

/** MCP server row and aggregate risk counts rendered under one admin provider row. */
export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}

/** API response wrapper for admin registry aggregate counts. */
export interface AdminRegistrySummaryResponse {
  readonly summary: AdminRegistrySummary;
}

/** API response wrapper for admin provider rows. */
export interface AdminProvidersResponse {
  readonly providers: readonly AdminProviderSummary[];
}

/** API response wrapper for admin MCP server rows. */
export interface AdminMcpServersResponse {
  readonly mcpServers: readonly AdminMcpServerSummary[];
}

/** Error thrown for non-OK or invalid admin API responses after unsafe fields are discarded. */
export class AdminApiError extends Error {
  readonly kind: 'auth_required' | 'access_denied' | 'unavailable';
  readonly userMessage: string;

  constructor(kind: AdminApiError['kind'], userMessage: string) {
    super(userMessage);
    this.name = 'AdminApiError';
    this.kind = kind;
    this.userMessage = userMessage;
  }
}

/** Returns a safe user-facing message for admin registry error states. */
export function getAdminApiErrorMessage(error: unknown): string {
  if (error instanceof AdminApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericAdminApiErrorMessage;
}

/** Loads the current authenticated admin session and capability state. */
export async function getAdminSession(): Promise<AdminSessionResponse> {
  return fetchAdminJson('/admin/session', {}, isAdminSessionResponse);
}

/** Loads aggregate registry counts for the current admin environment. */
export async function getAdminRegistrySummary(): Promise<AdminRegistrySummaryResponse> {
  return fetchAdminJson('/admin/registry/summary', {}, isAdminRegistrySummaryResponse);
}

/** Lists provider rows for the read-only admin registry overview. */
export async function listAdminProviders(): Promise<AdminProvidersResponse> {
  return fetchAdminJson('/admin/providers', {}, isAdminProvidersResponse);
}

/** Lists MCP server rows under one provider for the read-only admin registry overview. */
export async function listAdminMcpServers(
  providerSlug: string,
): Promise<AdminMcpServersResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers`,
    {},
    isAdminMcpServersResponse,
  );
}

async function fetchAdminJson<T>(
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
    throw new AdminApiError(getErrorKind(response.status), getSafeResponseMessage(body));
  }

  if (body === null || !validate(body)) {
    throw new AdminApiError('unavailable', genericAdminApiErrorMessage);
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

function getErrorKind(status: number): AdminApiError['kind'] {
  if (status === 401) return 'auth_required';
  if (status === 403) return 'access_denied';
  return 'unavailable';
}

function getSafeResponseMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string' && body.message.trim().length > 0) {
    const message = body.message.trim();
    if (safeAdminApiErrorMessages.has(message)) {
      return message;
    }
  }

  return genericAdminApiErrorMessage;
}

function isAdminSessionResponse(value: unknown): value is AdminSessionResponse {
  return (
    isJsonObject(value) &&
    value.authenticated === true &&
    isJsonObject(value.user) &&
    isOptionalString(value.user.id) &&
    isOptionalString(value.user.email) &&
    isOptionalString(value.user.displayName) &&
    isStringArray(value.user.roles) &&
    isAdminAccess(value.adminAccess)
  );
}

function isAdminAccess(value: unknown): value is AdminAccess {
  return (
    isJsonObject(value) &&
    typeof value.isAdmin === 'boolean' &&
    typeof value.canReadRegistry === 'boolean' &&
    typeof value.canMutateRegistry === 'boolean' &&
    typeof value.canViewSecurity === 'boolean' &&
    (value.role === null || typeof value.role === 'string')
  );
}

function isAdminRegistrySummaryResponse(value: unknown): value is AdminRegistrySummaryResponse {
  return isJsonObject(value) && isAdminRegistrySummary(value.summary);
}

function isAdminRegistrySummary(value: unknown): value is AdminRegistrySummary {
  return (
    isJsonObject(value) &&
    typeof value.environment === 'string' &&
    typeof value.providerCount === 'number' &&
    typeof value.mcpServerCount === 'number' &&
    typeof value.endpointCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.disabledObjectCount === 'number'
  );
}

function isAdminProvidersResponse(value: unknown): value is AdminProvidersResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.providers) &&
    value.providers.every(isAdminProviderSummary)
  );
}

function isAdminProviderSummary(value: unknown): value is AdminProviderSummary {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    isNullableString(value.description) &&
    typeof value.status === 'string' &&
    typeof value.mcpServerCount === 'number' &&
    typeof value.activeMcpServerCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.endpointEnvironmentCount === 'number'
  );
}

function isAdminMcpServersResponse(value: unknown): value is AdminMcpServersResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.mcpServers) &&
    value.mcpServers.every(isAdminMcpServerSummary)
  );
}

function isAdminMcpServerSummary(value: unknown): value is AdminMcpServerSummary {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isNullableString(value.description) &&
    isNullableString(value.categorySlug) &&
    typeof value.authBoundary === 'string' &&
    typeof value.status === 'string' &&
    typeof value.endpointCount === 'number' &&
    typeof value.activeEndpointCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.highRiskToolCount === 'number' &&
    typeof value.restrictedToolCount === 'number'
  );
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
