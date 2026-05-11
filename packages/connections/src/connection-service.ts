import type { AuditEventWriter } from '@pine-connect/audit';
import type { UserConnectionRepository } from './connection-ports.js';
import type {
  ConnectionAuthBoundary,
  ConnectionEnvironment,
  UserConnection,
} from './connection-schemas.js';

/**
 * Clock function injected into connection services for deterministic timestamps.
 */
export type ConnectionClock = () => Date;

/**
 * Dependencies required by ConnectionService.
 */
export interface ConnectionServiceOptions {
  /** Repository used to persist tokenless user connection records. */
  readonly repository: UserConnectionRepository;
  /** Audit writer used for masked connection lifecycle events. */
  readonly auditWriter: AuditEventWriter;
  /** Clock used for connection and revocation timestamps. */
  readonly now: ConnectionClock;
}

/**
 * Request context shared by connection service mutations.
 */
export interface ConnectionRequestContext {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: ConnectionEnvironment;
  /** Authenticated actor user ID responsible for the mutation. */
  readonly actorUserId: string;
}

/**
 * Input for completing a local provider or MCP-server connection.
 */
export interface CompleteLocalConnectionInput extends ConnectionRequestContext {
  /** Pine Connect user ID that owns the new connection. */
  readonly userId: string;
  /** Provider registry ID for the connection. */
  readonly providerId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry ID from the selected connector. */
  readonly mcpServerId: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Registry authorization boundary that decides connection scope. */
  readonly authBoundary: ConnectionAuthBoundary;
  /** External account reference returned by local provider simulation, never token material. */
  readonly externalAccountRef: string | null;
  /** Granted provider scopes represented by this connection. */
  readonly scopes: readonly string[];
}

/**
 * Input for completing an external provider OAuth connection.
 */
export interface CompleteOAuthConnectionInput extends ConnectionRequestContext {
  /** Pine Connect user ID that owns the new connection. */
  readonly userId: string;
  /** Provider registry ID for the connection. */
  readonly providerId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry ID from the selected connector. */
  readonly mcpServerId: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Registry authorization boundary that decides connection scope. */
  readonly authBoundary: ConnectionAuthBoundary;
  /** External account reference returned by the provider, never token material. */
  readonly externalAccountRef: string | null;
  /** Granted provider scopes represented by this connection. */
  readonly scopes: readonly string[];
}

/**
 * Input for reading the current user connection for a selected connector boundary.
 */
export interface GetConnectionStatusInput extends ConnectionRequestContext {
  /** Pine Connect user ID that owns the connection. */
  readonly userId: string;
  /** Provider registry ID for the connection. */
  readonly providerId: string;
  /** MCP server registry ID when the connection is scoped to one server. */
  readonly mcpServerId: string | null;
  /** Registry authorization boundary that decides connection scope. */
  readonly authBoundary: ConnectionAuthBoundary;
}

/**
 * Input for disconnecting a user connection.
 */
export interface DisconnectConnectionInput extends ConnectionRequestContext {
  /** User connection ID to mark as revoked by the user. */
  readonly userConnectionId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry slug for safe audit metadata, when known. */
  readonly mcpServerSlug?: string;
}

/**
 * Input for marking an OAuth connection as requiring user reconnect.
 */
export interface MarkReconnectRequiredInput extends ConnectionRequestContext {
  /** User connection ID to mark reconnect-required. */
  readonly userConnectionId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Safe reconnect reason for audit metadata and downstream decisions. */
  readonly reason: 'provider_refresh_token_missing' | 'provider_token_refresh_failed';
}

/**
 * Input for recording successful provider token refresh against a user connection.
 */
export interface UpdateConnectionAfterRefreshInput extends ConnectionRequestContext {
  /** User connection ID whose provider token was refreshed. */
  readonly userConnectionId: string;
  /** Provider registry slug for safe audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry slug for safe audit metadata. */
  readonly mcpServerSlug: string;
  /** Provider scopes represented after refresh succeeds. */
  readonly scopes: readonly string[];
}

/**
 * Safe connection service result with no provider token material.
 */
export interface ConnectionServiceResult {
  /** Tokenless user connection record. */
  readonly connection: UserConnection;
}

/**
 * Safe current connection status result with no provider token material.
 */
export interface ConnectionStatusResult {
  /** Whether the selected connector currently has an active user connection. */
  readonly connected: boolean;
  /** Current tokenless connection record, or null when none exists. */
  readonly connection: UserConnection | null;
}

/**
 * Typed, route-safe connection service failure codes.
 */
export type ConnectionServiceErrorCode = 'CONNECTION_REPOSITORY_FAILURE' | 'CONNECTION_REVOKED';

/**
 * Connection service operation names safe for route-level error mapping.
 */
export type ConnectionServiceOperation =
  | 'get_connection_status'
  | 'complete_local_connection'
  | 'complete_oauth_connection'
  | 'mark_reconnect_required'
  | 'update_connection_after_refresh'
  | 'disconnect';

/**
 * Error raised by ConnectionService for request-path failures.
 */
export class ConnectionServiceError extends Error {
  readonly code: ConnectionServiceErrorCode;
  readonly operation: ConnectionServiceOperation;
  readonly publicMessage = 'Connection operation failed.';

  constructor(code: ConnectionServiceErrorCode, operation: ConnectionServiceOperation) {
    super('Connection operation failed.');
    this.name = 'ConnectionServiceError';
    this.code = code;
    this.operation = operation;
  }
}

/**
 * Application service for tokenless user connection lifecycle mutations.
 */
export class ConnectionService {
  private readonly repository: UserConnectionRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: ConnectionClock;

  /**
   * Creates a connection service with injected persistence, audit, and clock ports.
   */
  constructor(options: ConnectionServiceOptions) {
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.now = options.now;
  }

  /**
   * Reads the current connection status for one user and connector boundary.
   */
  async getConnectionStatus(input: GetConnectionStatusInput): Promise<ConnectionStatusResult> {
    try {
      const connection = await this.repository.findCurrentConnection({
        userId: input.userId,
        providerId: input.providerId,
        mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
        authBoundary: input.authBoundary,
        environment: input.environment,
      });

      return {
        connected: connection?.status === 'active',
        connection,
      };
    } catch {
      throw new ConnectionServiceError('CONNECTION_REPOSITORY_FAILURE', 'get_connection_status');
    }
  }

  /**
   * Completes a local-only connection using the registry's authorization boundary.
   */
  async completeLocalConnection(
    input: CompleteLocalConnectionInput,
  ): Promise<ConnectionServiceResult> {
    const connectedAt = this.now();
    let connection: UserConnection;
    try {
      connection = await this.repository.createConnection({
        userId: input.userId,
        providerId: input.providerId,
        mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
        authBoundary: input.authBoundary,
        environment: input.environment,
        externalAccountRef: input.externalAccountRef,
        status: 'active',
        scopes: [...input.scopes],
        connectedAt,
      });
    } catch {
      throw new ConnectionServiceError(
        'CONNECTION_REPOSITORY_FAILURE',
        'complete_local_connection',
      );
    }

    await this.auditWriter.write({
      eventType: 'connection.local_completed',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: connection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'local_connection_completed',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.authBoundary,
      },
    });

    return { connection };
  }

  /**
   * Completes an external provider OAuth connection using the registry's authorization boundary.
   */
  async completeOAuthConnection(
    input: CompleteOAuthConnectionInput,
  ): Promise<ConnectionServiceResult> {
    const connectedAt = this.now();
    const target = {
      userId: input.userId,
      providerId: input.providerId,
      mcpServerId: input.authBoundary === 'provider' ? null : input.mcpServerId,
      authBoundary: input.authBoundary,
      environment: input.environment,
    };
    let connection: UserConnection;
    try {
      const existing = await this.repository.findCurrentConnection(target);
      connection = existing
        ? await this.repository.updateConnectionDetails({
            id: existing.id,
            status: 'active',
            externalAccountRef: input.externalAccountRef,
            scopes: [...input.scopes],
            connectedAt,
            revokedAt: null,
          })
        : await this.repository.createConnection({
            ...target,
            externalAccountRef: input.externalAccountRef,
            status: 'active',
            scopes: [...input.scopes],
            connectedAt,
          });
    } catch {
      throw new ConnectionServiceError(
        'CONNECTION_REPOSITORY_FAILURE',
        'complete_oauth_connection',
      );
    }

    await this.auditWriter.write({
      eventType: 'connection.oauth_completed',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: connection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'provider_oauth_completed',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.authBoundary,
        scopeCount: input.scopes.length,
      },
    });

    return { connection };
  }

  /**
   * Marks an OAuth connection as requiring user reconnect after provider token refresh cannot proceed.
   */
  async markReconnectRequired(
    input: MarkReconnectRequiredInput,
  ): Promise<ConnectionServiceResult> {
    let connection: UserConnection | null;
    try {
      connection = await this.repository.updateConnectionStatusIfNotRevoked({
        id: input.userConnectionId,
        status: 'reconnect_required',
        revokedAt: null,
      });
    } catch {
      throw new ConnectionServiceError(
        'CONNECTION_REPOSITORY_FAILURE',
        'mark_reconnect_required',
      );
    }
    if (connection === null) {
      throw new ConnectionServiceError('CONNECTION_REVOKED', 'mark_reconnect_required');
    }

    await this.auditWriter.write({
      eventType: 'connection.reconnect_required',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: connection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: connection.authBoundary,
      },
    });

    return { connection };
  }

  /**
   * Records successful provider token refresh and restores the connection to active status.
   */
  async updateConnectionAfterRefresh(
    input: UpdateConnectionAfterRefreshInput,
  ): Promise<ConnectionServiceResult> {
    let connection: UserConnection | null;
    try {
      connection = await this.repository.updateConnectionDetailsIfNotRevoked({
        id: input.userConnectionId,
        status: 'active',
        scopes: [...input.scopes],
        revokedAt: null,
      });
    } catch {
      throw new ConnectionServiceError(
        'CONNECTION_REPOSITORY_FAILURE',
        'update_connection_after_refresh',
      );
    }
    if (connection === null) {
      throw new ConnectionServiceError('CONNECTION_REVOKED', 'update_connection_after_refresh');
    }

    await this.auditWriter.write({
      eventType: 'connection.refresh_completed',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnectionId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'provider_token_refreshed',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        scopeCount: input.scopes.length,
      },
    });

    return { connection };
  }

  /**
   * Marks a user connection as revoked by the user.
   */
  async disconnect(input: DisconnectConnectionInput): Promise<ConnectionServiceResult> {
    const revokedAt = this.now();
    let connection: UserConnection;
    try {
      connection = await this.repository.updateConnectionStatus({
        id: input.userConnectionId,
        status: 'revoked_by_user',
        revokedAt,
      });
    } catch {
      throw new ConnectionServiceError('CONNECTION_REPOSITORY_FAILURE', 'disconnect');
    }

    await this.auditWriter.write({
      eventType: 'connection.disconnected',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: connection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'user_disconnected',
      metadata: {
        providerSlug: input.providerSlug,
        ...(input.mcpServerSlug ? { mcpServerSlug: input.mcpServerSlug } : {}),
        authBoundary: connection.authBoundary,
      },
    });

    return { connection };
  }
}
