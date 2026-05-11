import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it, vi } from 'vitest';
import type { CreateUserConnectionInput, UserConnectionRepository } from '../connection-ports.js';
import type { UserConnection } from '../connection-schemas.js';
import { ConnectionService, ConnectionServiceError } from '../connection-service.js';

const now = new Date('2026-05-07T12:00:00.000Z');
const userId = '22222222-2222-4222-8222-222222222222';
const providerId = '33333333-3333-4333-8333-333333333333';
const mcpServerId = '44444444-4444-4444-8444-444444444444';

const createConnection = (overrides: Partial<UserConnection> = {}): UserConnection => ({
  id: '11111111-1111-4111-8111-000000000001',
  userId,
  providerId,
  mcpServerId,
  authBoundary: 'mcp_server',
  environment: 'dev',
  externalAccountRef: 'swiggy-user-ref',
  status: 'active',
  scopes: ['products.read'],
  connectedAt: now,
  createdAt: now,
  updatedAt: now,
  revokedAt: null,
  ...overrides,
});

const createConnectionHarness = () => {
  const repository = {
    createConnection: vi.fn(),
    findCurrentConnection: vi.fn(),
    updateConnectionStatus: vi.fn(),
    updateConnectionDetails: vi.fn(),
    updateConnectionStatusIfNotRevoked: vi.fn(),
    updateConnectionDetailsIfNotRevoked: vi.fn(),
  };
  const auditWriter = new InMemoryAuditWriter();
  const service = new ConnectionService({
    repository,
    auditWriter,
    now: () => now,
  });

  return { auditWriter, repository, service };
};

class InMemoryConnectionRepository implements UserConnectionRepository {
  readonly createdInputs: CreateUserConnectionInput[] = [];
  readonly connections = new Map<string, UserConnection>();

  createConnection(input: CreateUserConnectionInput): Promise<UserConnection> {
    this.createdInputs.push(input);
    const connection: UserConnection = {
      id: `11111111-1111-4111-8111-${String(this.connections.size + 1).padStart(12, '0')}`,
      ...input,
      scopes: [...input.scopes],
      createdAt: input.connectedAt,
      updatedAt: input.connectedAt,
      revokedAt: null,
    };
    this.connections.set(connection.id, connection);
    return Promise.resolve(connection);
  }

  findCurrentConnection(): Promise<UserConnection | null> {
    const current = [...this.connections.values()].find(
      (connection) => connection.revokedAt === null,
    );

    return Promise.resolve(current ?? null);
  }

  updateConnectionDetails(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly externalAccountRef?: string | null;
    readonly scopes: readonly string[];
    readonly connectedAt?: Date;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection> {
    const connection = this.connections.get(input.id);
    if (!connection) {
      throw new Error(`Connection not found: ${input.id}`);
    }

    const updated: UserConnection = {
      ...connection,
      status: input.status,
      externalAccountRef:
        input.externalAccountRef === undefined
          ? connection.externalAccountRef
          : input.externalAccountRef,
      scopes: [...input.scopes],
      connectedAt: input.connectedAt ?? connection.connectedAt,
      revokedAt: input.revokedAt,
      updatedAt: input.connectedAt ?? connection.updatedAt,
    };
    this.connections.set(updated.id, updated);
    return Promise.resolve(updated);
  }

  updateConnectionDetailsIfNotRevoked(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly externalAccountRef?: string | null;
    readonly scopes: readonly string[];
    readonly connectedAt?: Date;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection | null> {
    const connection = this.connections.get(input.id);
    if (!connection) {
      throw new Error(`Connection not found: ${input.id}`);
    }
    if (connection.revokedAt !== null) {
      return Promise.resolve(null);
    }

    return this.updateConnectionDetails(input);
  }

  updateConnectionStatus(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly revokedAt: Date | null;
  }): Promise<UserConnection> {
    const connection = this.connections.get(input.id);
    if (!connection) {
      throw new Error(`Connection not found: ${input.id}`);
    }

    const updated: UserConnection = {
      ...connection,
      status: input.status,
      revokedAt: input.revokedAt,
      updatedAt: input.revokedAt ?? connection.updatedAt,
    };
    this.connections.set(updated.id, updated);
    return Promise.resolve(updated);
  }

  updateConnectionStatusIfNotRevoked(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly revokedAt: Date | null;
  }): Promise<UserConnection | null> {
    const connection = this.connections.get(input.id);
    if (!connection) {
      throw new Error(`Connection not found: ${input.id}`);
    }
    if (connection.revokedAt !== null) {
      return Promise.resolve(null);
    }

    return this.updateConnectionStatus(input);
  }
}

class InMemoryAuditWriter implements AuditEventWriter {
  readonly events: AuditEvent[] = [];

  write(event: AuditEvent): Promise<void> {
    this.events.push(auditEventSchema.parse(event));
    return Promise.resolve();
  }
}

const createService = () => {
  const repository = new InMemoryConnectionRepository();
  const auditWriter = new InMemoryAuditWriter();
  const service = new ConnectionService({
    repository,
    auditWriter,
    now: () => now,
  });

  return { auditWriter, repository, service };
};

const expectNoTokenFields = (value: unknown): void => {
  const serialized = JSON.stringify(value);

  expect(serialized).not.toMatch(/access[_-]?token|refresh[_-]?token|provider[_-]?token/iu);
};

describe('ConnectionService', () => {
  it('returns disconnected status when no current connection exists', async () => {
    const { service } = createService();

    await expect(
      service.getConnectionStatus({
        requestId: 'req-status-missing',
        environment: 'local',
        actorUserId: userId,
        userId,
        providerId,
        mcpServerId,
        authBoundary: 'mcp_server',
      }),
    ).resolves.toEqual({
      connected: false,
      connection: null,
    });
  });

  it('returns the current active connection status without token fields', async () => {
    const { service } = createService();
    const completed = await service.completeLocalConnection({
      requestId: 'req-complete-before-status',
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
      externalAccountRef: 'acct-local-server',
      scopes: ['cart:write'],
    });

    const result = await service.getConnectionStatus({
      requestId: 'req-status-active',
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      mcpServerId,
      authBoundary: 'mcp_server',
    });

    expect(result).toEqual({
      connected: true,
      connection: completed.connection,
    });
    expectNoTokenFields(result);
  });

  it('creates provider-level local connections when the registry auth boundary is provider-level', async () => {
    const { auditWriter, repository, service } = createService();

    const result = await service.completeLocalConnection({
      requestId: 'req-provider-local',
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'provider',
      externalAccountRef: 'acct-local-provider',
      scopes: ['orders:read'],
    });

    expect(repository.createdInputs[0]).toMatchObject({
      userId,
      providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'local',
      status: 'active',
      connectedAt: now,
    });
    expect(result.connection).toMatchObject({
      authBoundary: 'provider',
      mcpServerId: null,
      status: 'active',
    });
    expectNoTokenFields(result);
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'connection.local_completed',
        actorUserId: userId,
        targetType: 'user_connection',
        targetId: result.connection.id,
        requestId: 'req-provider-local',
        environment: 'local',
        decision: 'allow',
      }),
    );
  });

  it('creates MCP-server-level local connections when the registry auth boundary is MCP-server-level', async () => {
    const { repository, service } = createService();

    const result = await service.completeLocalConnection({
      requestId: 'req-mcp-local',
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
      externalAccountRef: 'acct-local-server',
      scopes: ['cart:write'],
    });

    expect(repository.createdInputs[0]).toMatchObject({
      userId,
      providerId,
      mcpServerId,
      authBoundary: 'mcp_server',
      environment: 'local',
      status: 'active',
    });
    expect(result.connection).toMatchObject({
      authBoundary: 'mcp_server',
      mcpServerId,
      status: 'active',
    });
    expectNoTokenFields(result);
  });

  it('creates provider-level OAuth connections with masked audit metadata', async () => {
    const { auditWriter, repository, service } = createService();

    const result = await service.completeOAuthConnection({
      requestId: 'request-oauth-complete',
      environment: 'uat',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'provider',
      externalAccountRef: 'swiggy-user-ref',
      scopes: ['products.read'],
    });

    expect(repository.createdInputs[0]).toMatchObject({
      userId,
      providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      environment: 'uat',
      status: 'active',
      scopes: ['products.read'],
    });
    expect(result.connection).toMatchObject({
      userId,
      providerId,
      mcpServerId: null,
      authBoundary: 'provider',
      status: 'active',
      scopes: ['products.read'],
    });
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'connection.oauth_completed',
        actorUserId: userId,
        targetType: 'user_connection',
        targetId: result.connection.id,
        requestId: 'request-oauth-complete',
        environment: 'uat',
        decision: 'allow',
        reason: 'provider_oauth_completed',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          authBoundary: 'provider',
          scopeCount: 1,
        },
      }),
    );
    expectNoTokenFields(result);
    expect(JSON.stringify(auditWriter.events)).not.toMatch(/access-token|refresh-token|auth-code/u);
  });

  it('marks an active OAuth connection as reconnect required with masked audit metadata', async () => {
    const harness = createConnectionHarness();
    const connection = createConnection({ status: 'active' });
    harness.repository.updateConnectionStatusIfNotRevoked.mockResolvedValueOnce({
      ...connection,
      status: 'reconnect_required',
      revokedAt: null,
    });

    const result = await harness.service.markReconnectRequired({
      requestId: 'request-1',
      environment: 'dev',
      actorUserId: userId,
      userConnectionId: connection.id,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      reason: 'provider_refresh_token_missing',
    });

    expect(result.connection.status).toBe('reconnect_required');
    expect(harness.repository.updateConnectionStatusIfNotRevoked).toHaveBeenCalledWith({
      id: connection.id,
      status: 'reconnect_required',
      revokedAt: null,
    });
    const reconnectEvent = harness.auditWriter.events.find(
      (event) => event.eventType === 'connection.reconnect_required',
    );
    expect(reconnectEvent).toEqual(
      expect.objectContaining({
        eventType: 'connection.reconnect_required',
        actorUserId: userId,
        targetId: connection.id,
        decision: 'deny',
        reason: 'provider_refresh_token_missing',
      }),
    );
    expect(reconnectEvent?.metadata).toMatchObject({
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
      /access-token|refresh-token|client-secret|auth-code|ciphertext/iu,
    );
  });

  it('does not clear revokedAt or audit reconnect-required when the guarded update finds a revoked connection', async () => {
    const harness = createConnectionHarness();
    const connection = createConnection({
      status: 'revoked_by_user',
      revokedAt: new Date('2026-05-07T12:05:00.000Z'),
    });
    harness.repository.updateConnectionStatusIfNotRevoked.mockResolvedValueOnce(null);

    let thrown: unknown;
    try {
      await harness.service.markReconnectRequired({
        requestId: 'request-reconnect-race',
        environment: 'dev',
        actorUserId: userId,
        userConnectionId: connection.id,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        reason: 'provider_refresh_token_missing',
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConnectionServiceError);
    expect(thrown).toMatchObject({
      code: 'CONNECTION_REVOKED',
      operation: 'mark_reconnect_required',
    });
    expect(harness.repository.updateConnectionStatus).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toHaveLength(0);
  });

  it('reactivates an existing OAuth connection during reconnect without changing the connection id', async () => {
    const harness = createConnectionHarness();
    const existing = createConnection({ status: 'reconnect_required', scopes: ['products.read'] });
    harness.repository.findCurrentConnection.mockResolvedValueOnce(existing);
    harness.repository.updateConnectionDetails.mockResolvedValueOnce({
      ...existing,
      status: 'active',
      scopes: ['products.read', 'inventory.read'],
      externalAccountRef: 'swiggy-user-ref-2',
    });

    const result = await harness.service.completeOAuthConnection({
      requestId: 'request-1',
      environment: 'dev',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
      externalAccountRef: 'swiggy-user-ref-2',
      scopes: ['products.read', 'inventory.read'],
    });

    expect(result.connection.id).toBe(existing.id);
    expect(result.connection.status).toBe('active');
    expect(harness.repository.createConnection).not.toHaveBeenCalled();
    expect(harness.repository.updateConnectionDetails).toHaveBeenCalledWith({
      id: existing.id,
      status: 'active',
      externalAccountRef: 'swiggy-user-ref-2',
      scopes: ['products.read', 'inventory.read'],
      connectedAt: now,
      revokedAt: null,
    });
  });

  it('marks a refreshed OAuth connection active with masked audit metadata', async () => {
    const harness = createConnectionHarness();
    const connection = createConnection({
      status: 'token_expired',
      scopes: ['products.read', 'inventory.read'],
    });
    harness.repository.updateConnectionDetailsIfNotRevoked.mockResolvedValueOnce({
      ...connection,
      status: 'active',
      revokedAt: null,
    });

    const result = await harness.service.updateConnectionAfterRefresh({
      requestId: 'request-refresh-1',
      environment: 'dev',
      actorUserId: userId,
      userConnectionId: connection.id,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
      scopes: ['products.read', 'inventory.read'],
    });

    expect(result.connection.status).toBe('active');
    expect(harness.repository.updateConnectionDetailsIfNotRevoked).toHaveBeenCalledWith({
      id: connection.id,
      status: 'active',
      scopes: ['products.read', 'inventory.read'],
      revokedAt: null,
    });
    expect(harness.auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'connection.refresh_completed',
        actorUserId: userId,
        targetId: connection.id,
        requestId: 'request-refresh-1',
        environment: 'dev',
        decision: 'allow',
        reason: 'provider_token_refreshed',
        metadata: {
          providerSlug: 'swiggy',
          mcpServerSlug: 'instamart',
          scopeCount: 2,
        },
      }),
    );
    expect(JSON.stringify(harness.auditWriter.events)).not.toMatch(
      /access-token|refresh-token|client-secret|auth-code|ciphertext/iu,
    );
  });

  it('does not clear revokedAt or audit refresh completion when the guarded update finds a revoked connection', async () => {
    const harness = createConnectionHarness();
    const connection = createConnection({
      status: 'revoked_by_user',
      revokedAt: new Date('2026-05-07T12:05:00.000Z'),
    });
    harness.repository.updateConnectionDetailsIfNotRevoked.mockResolvedValueOnce(null);

    let thrown: unknown;
    try {
      await harness.service.updateConnectionAfterRefresh({
        requestId: 'request-refresh-race',
        environment: 'dev',
        actorUserId: userId,
        userConnectionId: connection.id,
        providerSlug: 'swiggy',
        mcpServerSlug: 'instamart',
        scopes: ['products.read', 'inventory.read'],
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConnectionServiceError);
    expect(thrown).toMatchObject({
      code: 'CONNECTION_REVOKED',
      operation: 'update_connection_after_refresh',
    });
    expect(harness.repository.updateConnectionDetails).not.toHaveBeenCalled();
    expect(harness.auditWriter.events).toHaveLength(0);
  });

  it('disconnect marks a connection revoked by the user and audits the lifecycle change', async () => {
    const { auditWriter, service } = createService();
    const completed = await service.completeLocalConnection({
      requestId: 'req-complete-before-disconnect',
      environment: 'local',
      actorUserId: userId,
      userId,
      providerId,
      providerSlug: 'swiggy',
      mcpServerId,
      mcpServerSlug: 'instamart',
      authBoundary: 'mcp_server',
      externalAccountRef: 'acct-local-server',
      scopes: ['cart:write'],
    });

    const result = await service.disconnect({
      requestId: 'req-disconnect',
      environment: 'local',
      actorUserId: userId,
      userConnectionId: completed.connection.id,
      providerSlug: 'swiggy',
      mcpServerSlug: 'instamart',
    });

    expect(result.connection).toMatchObject({
      id: completed.connection.id,
      status: 'revoked_by_user',
      revokedAt: now,
    });
    expectNoTokenFields(result);
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'connection.disconnected',
        actorUserId: userId,
        targetType: 'user_connection',
        targetId: completed.connection.id,
        requestId: 'req-disconnect',
        environment: 'local',
        decision: 'allow',
      }),
    );
  });

  it('wraps repository failures in typed safe service errors', async () => {
    const unsafeRepositoryError = new Error(
      `database failed for ${userId} ${providerId} ${mcpServerId}`,
    );
    const repository: UserConnectionRepository = {
      createConnection: () => Promise.reject(unsafeRepositoryError),
      findCurrentConnection: () => Promise.resolve(null),
      updateConnectionDetails: () => Promise.reject(new Error('not used')),
      updateConnectionStatus: () => Promise.reject(new Error('not used')),
      updateConnectionDetailsIfNotRevoked: () => Promise.reject(new Error('not used')),
      updateConnectionStatusIfNotRevoked: () => Promise.reject(new Error('not used')),
    };
    const auditWriter = new InMemoryAuditWriter();
    const service = new ConnectionService({
      repository,
      auditWriter,
      now: () => now,
    });

    let thrown: unknown;
    try {
      await service.completeLocalConnection({
        requestId: 'req-repository-failure',
        environment: 'local',
        actorUserId: userId,
        userId,
        providerId,
        providerSlug: 'swiggy',
        mcpServerId,
        mcpServerSlug: 'instamart',
        authBoundary: 'mcp_server',
        externalAccountRef: 'acct-local-server',
        scopes: ['cart:write'],
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConnectionServiceError);
    expect(thrown).toMatchObject({
      name: 'ConnectionServiceError',
      code: 'CONNECTION_REPOSITORY_FAILURE',
      operation: 'complete_local_connection',
      publicMessage: 'Connection operation failed.',
    });
    expect((thrown as Error).message).not.toContain(userId);
    expect((thrown as Error).message).not.toContain(providerId);
    expect((thrown as Error).message).not.toContain(mcpServerId);
    expect('cause' in (thrown as object)).toBe(false);
  });
});
