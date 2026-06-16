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
  /** Inserts the default data_processing consent for a user if not already present. */
  upsertDefaultConsent(userId: string): Promise<void>;
  /** Returns all consent records for a user. */
  findUserConsents(userId: string): Promise<ReadonlyArray<{
    readonly consentType: string;
    readonly granted: boolean;
    readonly grantedAt: Date | null;
    readonly revokedAt: Date | null;
  }>>;
}

/**
 * Identity provider marker for Pine Connect auth adapters.
 */
export interface PineIdentityProvider {
  /** Stable provider identifier for the identity source. */
  readonly provider: 'dev' | 'keycloak';
}

/**
 * Dynamic public MCP OAuth client registered with Pine Connect.
 */
export interface RegisteredMcpOAuthClient {
  /** Stable public OAuth client identifier. */
  readonly clientId: string;
  /** Human-readable client name. */
  readonly clientName: string;
  /** Exact redirect URIs registered by the MCP client. */
  readonly redirectUris: readonly string[];
  /** Scopes registered for this MCP client. */
  readonly scope: readonly string[];
  /** Client registration timestamp. */
  readonly createdAt: Date;
}

/**
 * Authorization-code record accepted by MCP OAuth persistence.
 */
export interface CreateMcpAuthorizationCodeInput {
  /** One-way hash of the raw authorization code. */
  readonly codeHash: string;
  /** Registered public OAuth client identifier. */
  readonly clientId: string;
  /** Pine Connect user ID that approved the authorization request. */
  readonly userId: string;
  /** Roles captured for MCP access-token issuance. */
  readonly roles: readonly PineRole[];
  /** Exact redirect URI bound to the code. */
  readonly redirectUri: string;
  /** MCP resource URI bound to the code. */
  readonly resource: string;
  /** Scopes granted for the code. */
  readonly scopes: readonly string[];
  /** S256 PKCE code challenge bound to the code. */
  readonly codeChallenge: string;
  /** Authorization-code expiry timestamp. */
  readonly expiresAt: Date;
  /** Authorization-code creation timestamp. */
  readonly createdAt: Date;
}

/**
 * Stored authorization-code record returned by MCP OAuth persistence.
 */
export interface StoredMcpAuthorizationCode extends CreateMcpAuthorizationCodeInput {
  /** Timestamp when the code was consumed, or null when still unused. */
  readonly consumedAt: Date | null;
}

/**
 * Persistence port for MCP OAuth clients and authorization codes.
 */
export interface McpOAuthRepository {
  /** Creates a dynamic public MCP OAuth client. */
  createClient(
    input: Omit<RegisteredMcpOAuthClient, 'createdAt'> & { readonly createdAt: Date },
  ): Promise<RegisteredMcpOAuthClient>;
  /** Finds a dynamic MCP OAuth client by ID. */
  findClient(clientId: string): Promise<RegisteredMcpOAuthClient | null>;
  /** Persists a short-lived MCP OAuth authorization code. */
  createAuthorizationCode(input: CreateMcpAuthorizationCodeInput): Promise<void>;
  /** Atomically consumes an unexpired authorization code by hash. */
  consumeAuthorizationCode(input: {
    readonly codeHash: string;
    readonly now: Date;
  }): Promise<StoredMcpAuthorizationCode | null>;
}
