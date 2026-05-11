import type { ConnectionAuthBoundary, ConnectionEnvironment, ConnectionStatus, UserConnection } from './connection-schemas.js';

/**
 * Target that uniquely identifies a user connection boundary.
 */
export interface UserConnectionTarget {
  /** Pine Connect user ID that owns the connection. */
  readonly userId: string;
  /** Provider registry ID for the connection. */
  readonly providerId: string;
  /** MCP server registry ID when the connection is scoped to one server. */
  readonly mcpServerId: string | null;
  /** Boundary used to decide whether MCP server ID must be present. */
  readonly authBoundary: ConnectionAuthBoundary;
  /** Runtime environment for the connection. */
  readonly environment: ConnectionEnvironment;
}

/**
 * Input accepted by connection repositories when creating a tokenless connection record.
 */
export interface CreateUserConnectionInput extends UserConnectionTarget {
  /** External account reference returned by the provider, never a token. */
  readonly externalAccountRef: string | null;
  /** Lifecycle status assigned when the connection is created. */
  readonly status: ConnectionStatus;
  /** Granted provider scopes. */
  readonly scopes: readonly string[];
  /** Timestamp when the upstream account was connected. */
  readonly connectedAt: Date;
}

/**
 * Read-only port for resolving user connection records.
 */
export interface UserConnectionReader {
  /** Finds the current connection for a user, provider, environment, and optional MCP server. */
  findCurrentConnection(target: UserConnectionTarget): Promise<UserConnection | null>;
}

/**
 * Input accepted when updating tokenless connection details after reconnect or refresh.
 */
export interface UpdateUserConnectionDetailsInput {
  /** User connection ID to update. */
  readonly id: string;
  /** Lifecycle status to set after the upstream OAuth operation succeeds. */
  readonly status: ConnectionStatus;
  /** External account reference returned by reconnect; omitted during refresh to preserve it. */
  readonly externalAccountRef?: string | null;
  /** Granted provider scopes to persist. */
  readonly scopes: readonly string[];
  /** Timestamp when a reconnect completed; omitted during refresh to preserve it. */
  readonly connectedAt?: Date;
  /** Revocation timestamp to set or clear. */
  readonly revokedAt: Date | null;
}

/**
 * Persistence port for user connection records.
 */
export interface UserConnectionRepository extends UserConnectionReader {
  /** Creates a user connection record without storing token material. */
  createConnection(input: CreateUserConnectionInput): Promise<UserConnection>;
  /** Updates tokenless connection details when provider OAuth reconnect or refresh succeeds. */
  updateConnectionDetails(input: UpdateUserConnectionDetailsInput): Promise<UserConnection>;
  /** Updates tokenless connection details only when the connection has not been revoked. */
  updateConnectionDetailsIfNotRevoked(
    input: UpdateUserConnectionDetailsInput,
  ): Promise<UserConnection | null>;
  /** Updates a connection lifecycle status and optional revocation timestamp. */
  updateConnectionStatus(input: {
    readonly id: string;
    readonly status: ConnectionStatus;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection>;
  /** Updates a connection lifecycle status only when the connection has not been revoked. */
  updateConnectionStatusIfNotRevoked(input: {
    readonly id: string;
    readonly status: ConnectionStatus;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection | null>;
}
