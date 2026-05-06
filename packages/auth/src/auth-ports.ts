import type {
  AiClientConnection,
  AuthenticatedIdentity,
  PineRole,
  PineSession,
  PineSessionWithUser,
  PineUser,
} from './auth-schemas.js';

/**
 * User details accepted by auth repositories when creating or refreshing a user.
 */
export type UpsertUserInput = AuthenticatedIdentity;

/**
 * Session details accepted by auth repositories when creating a server session.
 */
export interface CreateSessionInput {
  /** Pine Connect user ID that owns the session. */
  readonly userId: string;
  /** Opaque one-way binding value suitable for persistence instead of raw cookie material. */
  readonly sessionBinding: string;
  /** Roles captured for the session at creation time. */
  readonly roles: readonly PineRole[];
  /** Session creation timestamp. */
  readonly createdAt: Date;
  /** Session expiration timestamp. */
  readonly expiresAt: Date;
}

/**
 * AI-client connection details accepted by auth repositories.
 */
export interface CreateAiClientConnectionInput {
  /** Pine Connect user ID that owns the AI-client connection. */
  readonly userId: string;
  /** Human-readable AI-client name. */
  readonly clientName: string;
  /** Normalized AI-client type. */
  readonly clientType: AiClientConnection['clientType'];
  /** Optional external client identifier supplied by the AI-client flow. */
  readonly externalClientId: string | null;
  /** Optional redirect URI supplied by the AI-client flow. */
  readonly redirectUri: string | null;
  /** Scopes requested by the AI client. */
  readonly requestedScopes: readonly string[];
  /** Scopes granted by Pine Connect. */
  readonly grantedScopes: readonly string[];
  /** Connection lifecycle status. */
  readonly status: AiClientConnection['status'];
}

/**
 * Persistence port for Pine Connect auth users, sessions, and AI-client links.
 */
export interface AuthRepository {
  /** Creates or updates a Pine Connect user for an authenticated identity. */
  upsertUser(input: UpsertUserInput): Promise<PineUser>;
  /** Creates a server-side Pine Connect session record. */
  createSession(input: CreateSessionInput): Promise<PineSession>;
  /** Revokes a server-side Pine Connect session record. */
  revokeSession(sessionId: string): Promise<void>;
  /** Creates or refreshes an AI-client connection for a Pine Connect user. */
  createOrUpdateAiClientConnection(
    input: CreateAiClientConnectionInput,
  ): Promise<AiClientConnection>;
  /** Finds an active or inactive session by ID and includes the owning user. */
  findSessionById(sessionId: string): Promise<PineSessionWithUser | null>;
}

/**
 * Identity provider marker for Pine Connect auth adapters.
 */
export interface PineIdentityProvider {
  /** Stable provider identifier for the identity source. */
  readonly provider: 'dev' | 'keycloak';
}
