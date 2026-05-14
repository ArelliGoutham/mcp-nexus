import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericDeveloperApiErrorMessage =
  'Pine Connect could not load developer portal data. Please try again.';

const safeDeveloperApiErrorMessages = new Set([
  'Sign in to access Pine Connect developer onboarding.',
  'Your Pine Connect account cannot access developer onboarding.',
  'Pine Connect could not verify developer access. Try again shortly.',
  'Pine Connect could not verify your session. Try again shortly.',
]);

const developerDeniedReasons = new Set([
  'provider_developer_role_required',
  'active_provider_membership_required',
]);

type JsonObject = Record<string, unknown>;

/** Provider developer membership returned by the developer session API. */
export interface DeveloperProviderMembership {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: 'developer' | 'owner';
  readonly status: 'active' | 'inactive';
}

/** Current authenticated developer user returned by the developer session API. */
export interface DeveloperSessionUser {
  readonly id?: string;
  readonly email?: string;
  readonly displayName?: string;
  readonly roles: readonly string[];
}

/** Developer portal capabilities resolved server-side. */
export interface DeveloperSessionCapabilities {
  readonly canAccessDeveloperPortal: boolean;
  readonly canManageProviderSubmissions: boolean;
  readonly reason: string;
}

/** Safe developer session response consumed by the web portal. */
export interface DeveloperSessionResponse {
  readonly authenticated: true;
  readonly user: DeveloperSessionUser;
  readonly capabilities: DeveloperSessionCapabilities;
  readonly memberships: readonly DeveloperProviderMembership[];
}

/**
 * Error thrown for non-OK developer API responses after sensitive fields have
 * been discarded.
 */
export class DeveloperApiError extends Error {
  readonly statusCode: number;
  readonly userMessage: string;
  readonly reason?: string;

  constructor(input: {
    readonly statusCode: number;
    readonly userMessage: string;
    readonly reason?: string;
  }) {
    super(input.userMessage);
    this.name = 'DeveloperApiError';
    this.statusCode = input.statusCode;
    this.userMessage = input.userMessage;
    if (input.reason !== undefined) this.reason = input.reason;
  }
}

/**
 * Returns the safe user-facing developer API message for UI error states.
 */
export function getDeveloperApiErrorMessage(error: unknown): string {
  if (error instanceof DeveloperApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericDeveloperApiErrorMessage;
}

/** Reads the current developer session and active provider memberships. */
export async function getDeveloperSession(): Promise<DeveloperSessionResponse> {
  const body = await fetchJson('/developer/session');
  return toDeveloperSessionResponse(body);
}

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    credentials: 'include',
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const reason = getSafeDeveloperDeniedReason(body);
    throw new DeveloperApiError({
      statusCode: response.status,
      userMessage: getSafeDeveloperErrorMessage(body),
      ...(reason === undefined ? {} : { reason }),
    });
  }

  return body;
}

function getSafeDeveloperErrorMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string') {
    return safeDeveloperApiErrorMessages.has(body.message)
      ? body.message
      : genericDeveloperApiErrorMessage;
  }

  return genericDeveloperApiErrorMessage;
}

function getSafeDeveloperDeniedReason(body: unknown): string | undefined {
  if (
    isJsonObject(body) &&
    typeof body.reason === 'string' &&
    developerDeniedReasons.has(body.reason)
  ) {
    return body.reason;
  }

  return undefined;
}

function toDeveloperSessionResponse(body: unknown): DeveloperSessionResponse {
  if (!isDeveloperSessionResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    authenticated: true,
    user: toSafeDeveloperSessionUser(body.user),
    capabilities: {
      canAccessDeveloperPortal: body.capabilities.canAccessDeveloperPortal,
      canManageProviderSubmissions: body.capabilities.canManageProviderSubmissions,
      reason: body.capabilities.reason,
    },
    memberships: body.memberships.map((membership) => ({
      id: membership.id,
      providerId: membership.providerId,
      providerSlug: membership.providerSlug,
      providerDisplayName: membership.providerDisplayName,
      userId: membership.userId,
      userSubject: membership.userSubject,
      userEmail: membership.userEmail,
      displayName: membership.displayName,
      membershipRole: membership.membershipRole,
      status: membership.status,
    })),
  };
}

function toSafeDeveloperSessionUser(user: DeveloperSessionUser): DeveloperSessionUser {
  return {
    ...(user.id === undefined ? {} : { id: user.id }),
    ...(user.email === undefined ? {} : { email: user.email }),
    ...(user.displayName === undefined ? {} : { displayName: user.displayName }),
    roles: [...user.roles],
  };
}

function isDeveloperSessionResponse(body: unknown): body is DeveloperSessionResponse {
  return (
    isJsonObject(body) &&
    body.authenticated === true &&
    isDeveloperSessionUser(body.user) &&
    isDeveloperSessionCapabilities(body.capabilities) &&
    Array.isArray(body.memberships) &&
    body.memberships.every(isDeveloperProviderMembership)
  );
}

function isDeveloperSessionUser(body: unknown): body is DeveloperSessionUser {
  return (
    isJsonObject(body) &&
    (body.id === undefined || typeof body.id === 'string') &&
    (body.email === undefined || typeof body.email === 'string') &&
    (body.displayName === undefined || typeof body.displayName === 'string') &&
    Array.isArray(body.roles) &&
    body.roles.every((role) => typeof role === 'string')
  );
}

function isDeveloperSessionCapabilities(body: unknown): body is DeveloperSessionCapabilities {
  return (
    isJsonObject(body) &&
    typeof body.canAccessDeveloperPortal === 'boolean' &&
    typeof body.canManageProviderSubmissions === 'boolean' &&
    typeof body.reason === 'string'
  );
}

function isDeveloperProviderMembership(body: unknown): body is DeveloperProviderMembership {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    typeof body.userId === 'string' &&
    typeof body.userSubject === 'string' &&
    typeof body.userEmail === 'string' &&
    typeof body.displayName === 'string' &&
    (body.membershipRole === 'developer' || body.membershipRole === 'owner') &&
    (body.status === 'active' || body.status === 'inactive')
  );
}

function isJsonObject(body: unknown): body is JsonObject {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}
