import type { PineConfig } from '@pine-connect/config';
import type { ApiAuthService } from './auth-service-factory.js';

/**
 * Safe user details returned by current-user APIs.
 */
export interface CurrentUserDetails {
  /** Pine Connect user ID. */
  readonly id: string;
  /** User email address. */
  readonly email: string;
  /** User display name. */
  readonly displayName: string;
  /** Roles currently assigned to the user. */
  readonly roles: readonly string[];
}

/**
 * Authenticated current-user response.
 */
export interface AuthenticatedCurrentUser {
  /** Indicates that a safe user is attached. */
  readonly authenticated: true;
  /** Safe current-user details. */
  readonly user: CurrentUserDetails;
}

/**
 * Unauthenticated current-user response.
 */
export interface UnauthenticatedCurrentUser {
  /** Indicates that no valid session was resolved. */
  readonly authenticated: false;
}

/**
 * Current-user result returned by API auth helpers.
 */
export type CurrentUser = AuthenticatedCurrentUser | UnauthenticatedCurrentUser;

/**
 * Input required to resolve the current user from a session cookie.
 */
export interface ResolveCurrentUserInput {
  /** Runtime config used for environment-aware auth service calls. */
  readonly config: PineConfig;
  /** Auth service used to resolve Pine Connect sessions. */
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  /** Request correlation ID used by auth/audit services. */
  readonly requestId: string;
  /** Raw session cookie value, if present. */
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Safe error thrown when current-user resolution fails for operational reasons.
 */
export class CurrentUserResolutionError extends Error {
  /**
   * Creates a safe current-user resolution error without preserving raw auth failure details.
   */
  constructor() {
    super('Current user could not be resolved.');
    this.name = 'CurrentUserResolutionError';
  }
}

/**
 * Resolves a safe current-user shape from a Pine Connect session cookie.
 */
export async function resolveCurrentUser(input: ResolveCurrentUserInput): Promise<CurrentUser> {
  if (!input.sessionCookieValue) {
    return { authenticated: false };
  }

  try {
    const session = await input.authService.resolveSession({
      requestId: input.requestId,
      environment: input.config.environment,
      sessionCookieValue: input.sessionCookieValue,
    });

    return {
      authenticated: true,
      user: {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        roles: session.user.roles,
      },
    };
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return { authenticated: false };
    }

    throw new CurrentUserResolutionError();
  }
}

function isInvalidSessionError(error: unknown): boolean {
  return error instanceof Error && error.message === 'Invalid Pine Connect session';
}
