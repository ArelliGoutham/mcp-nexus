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
 * Persistence port for user connection records.
 */
export interface UserConnectionRepository {
  /** Creates a user connection record without storing token material. */
  createConnection(input: CreateUserConnectionInput): Promise<UserConnection>;
  /** Finds the current connection for a user, provider, environment, and optional MCP server. */
  findCurrentConnection(target: UserConnectionTarget): Promise<UserConnection | null>;
  /** Updates tokenless connection details when provider OAuth reconnect or refresh succeeds. */
  updateConnectionDetails(input: {
    readonly id: string;
    readonly status: ConnectionStatus;
    readonly externalAccountRef: string | null;
    readonly scopes: readonly string[];
    readonly connectedAt: Date;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection>;
  /** Updates a connection lifecycle status and optional revocation timestamp. */
  updateConnectionStatus(input: {
    readonly id: string;
    readonly status: ConnectionStatus;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection>;
}
