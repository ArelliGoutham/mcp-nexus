import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type { UserConnection, UserConnectionRepository, UserConnectionTarget } from '@pine-connect/connections';
import { describe, expect, it } from 'vitest';
import type { UserToolPermission, UserToolPermissionRepository } from '../permission-ports.js';
import { PermissionService, resolveEffectiveToolPermission } from '../permission-service.js';
import type { ExplicitToolPermission } from '../permission-schemas.js';

const baseInput = {
  connectionStatus: 'active',
  explicitPermission: null,
} as const;

describe('resolveEffectiveToolPermission', () => {
  it('allows active connections when the default is allow after connection and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'allow_after_connection',
      }),
    ).toEqual({ permission: 'allow', source: 'default_allow_after_connection' });
  });

  it('denies active connections when the default asks the user and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'ask_user',
      }),
    ).toEqual({ permission: 'deny', source: 'default_ask_user' });
  });

  it('uses explicit allow decisions before defaults', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'deny',
        explicitPermission: 'allow',
      }),
    ).toEqual({ permission: 'allow', source: 'explicit_allow' });
  });

  it('uses explicit deny decisions before defaults', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'allow_after_connection',
        explicitPermission: 'deny',
      }),
    ).toEqual({ permission: 'deny', source: 'explicit_deny' });
  });

  it('denies inactive connections before explicit or default permissions', () => {
    expect(
      resolveEffectiveToolPermission({
        connectionStatus: 'revoked_by_user',
        defaultPermission: 'allow_after_connection',
        explicitPermission: 'allow',
      }),
    ).toEqual({ permission: 'deny', source: 'inactive_connection' });
  });

  it('denies active connections when default permission is deny and no explicit permission exists', () => {
    expect(
      resolveEffectiveToolPermission({
        ...baseInput,
        defaultPermission: 'deny',
      }),
    ).toEqual({ permission: 'deny', source: 'default_deny' });
  });
});

const now = new Date('2026-05-07T12:00:00.000Z');
const userId = '22222222-2222-4222-8222-222222222222';
const providerId = '33333333-3333-4333-8333-333333333333';
const firstMcpServerId = '44444444-4444-4444-8444-444444444444';
const secondMcpServerId = '55555555-5555-4555-8555-555555555555';
const mcpToolId = '66666666-6666-4666-8666-666666666666';

class InMemoryPermissionRepository implements UserToolPermissionRepository {
  readonly setInputs: Array<{
    readonly userId: string;
    readonly mcpToolId: string;
    readonly permission: ExplicitToolPermission;
  }> = [];
  private activePermission: UserToolPermission | null = null;

  findActivePermission(input: { readonly userId: string; readonly mcpToolId: string }): Promise<UserToolPermission | null> {
    if (
      this.activePermission?.userId === input.userId &&
      this.activePermission.mcpToolId === input.mcpToolId &&
      this.activePermission.revokedAt === null
    ) {
      return Promise.resolve(this.activePermission);
    }

    return Promise.resolve(null);
  }

  setPermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
    readonly permission: ExplicitToolPermission;
  }): Promise<UserToolPermission> {
    this.setInputs.push(input);
    this.activePermission = {
      id: '77777777-7777-4777-8777-777777777777',
      ...input,
      grantedAt: now,
      revokedAt: null,
    };

    return Promise.resolve(this.activePermission);
  }

  revokePermission(input: { readonly userId: string; readonly mcpToolId: string }): Promise<UserToolPermission | null> {
    const permission = this.activePermission;
    if (!permission || permission.userId !== input.userId || permission.mcpToolId !== input.mcpToolId) {
      return Promise.resolve(null);
    }

    const revoked: UserToolPermission = { ...permission, revokedAt: now };
    this.activePermission = null;
    return Promise.resolve(revoked);
  }
}

class InMemoryConnectionRepository implements UserConnectionRepository {
  readonly connections: UserConnection[] = [];

  createConnection(): Promise<UserConnection> {
    throw new Error('createConnection should not be used by PermissionService');
  }

  findCurrentConnection(target: UserConnectionTarget): Promise<UserConnection | null> {
    const connection = this.connections.find(
      (candidate) =>
        candidate.userId === target.userId &&
        candidate.providerId === target.providerId &&
        candidate.mcpServerId === target.mcpServerId &&
        candidate.authBoundary === target.authBoundary &&
        candidate.environment === target.environment &&
        candidate.revokedAt === null,
    );

    return Promise.resolve(connection ?? null);
  }

  updateConnectionStatus(): Promise<UserConnection> {
    throw new Error('updateConnectionStatus should not be used by PermissionService');
  }
}

class InMemoryAuditWriter implements AuditEventWriter {
  readonly events: AuditEvent[] = [];

  write(event: AuditEvent): Promise<void> {
    this.events.push(auditEventSchema.parse(event));
    return Promise.resolve();
  }
}

const activeConnection = (input: {
  readonly id: string;
  readonly mcpServerId: string | null;
  readonly authBoundary: UserConnection['authBoundary'];
}): UserConnection => ({
  id: input.id,
  userId,
  providerId,
  mcpServerId: input.mcpServerId,
  authBoundary: input.authBoundary,
  environment: 'local',
  externalAccountRef: 'acct-permission-test',
  status: 'active',
  scopes: ['orders:read'],
  connectedAt: now,
  createdAt: now,
  updatedAt: now,
  revokedAt: null,
});

const createPermissionService = () => {
  const permissionRepository = new InMemoryPermissionRepository();
  const connectionRepository = new InMemoryConnectionRepository();
  const auditWriter = new InMemoryAuditWriter();
  const service = new PermissionService({
    permissionRepository,
    connectionRepository,
    auditWriter,
    now: () => now,
  });

  return { auditWriter, connectionRepository, permissionRepository, service };
};

const toolContext = {
  requestId: 'req-permission',
  environment: 'local',
  actorUserId: userId,
  userId,
  providerId,
  providerSlug: 'swiggy',
  mcpServerId: firstMcpServerId,
  mcpServerSlug: 'instamart',
  mcpToolId,
  defaultPermission: 'allow_after_connection',
} as const;

describe('PermissionService', () => {
  it.each(['allow', 'deny'] as const)('permission grant writes %s decisions and audits the grant', async (permission) => {
    const { auditWriter, permissionRepository, service } = createPermissionService();

    const result = await service.grantPermission({
      ...toolContext,
      permission,
    });

    expect(permissionRepository.setInputs).toEqual([{ userId, mcpToolId, permission }]);
    expect(result.explicitPermission).toMatchObject({ userId, mcpToolId, permission, revokedAt: null });
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'permission.granted',
        actorUserId: userId,
        targetType: 'mcp_tool',
        targetId: mcpToolId,
        requestId: 'req-permission',
        environment: 'local',
        decision: permission,
      }),
    );
  });

  it('revoke clears the explicit decision and returns the effective default', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );

    await service.grantPermission({
      ...toolContext,
      permission: 'deny',
    });

    const result = await service.revokePermission(toolContext);

    expect(result.revokedPermission).toMatchObject({ permission: 'deny', revokedAt: now });
    expect(result.effectivePermission).toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
  });

  it('provider-level active connection makes allow-after-connection effective for sibling MCP servers', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );

    await expect(service.resolveToolPermission(toolContext)).resolves.toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
    await expect(
      service.resolveToolPermission({
        ...toolContext,
        mcpServerId: secondMcpServerId,
        mcpServerSlug: 'dineout',
      }),
    ).resolves.toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
  });

  it('MCP-server-level active connection does not authorize sibling MCP servers', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '99999999-9999-4999-8999-999999999999',
        mcpServerId: firstMcpServerId,
        authBoundary: 'mcp_server',
      }),
    );

    await expect(service.resolveToolPermission(toolContext)).resolves.toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
    await expect(
      service.resolveToolPermission({
        ...toolContext,
        mcpServerId: secondMcpServerId,
        mcpServerSlug: 'dineout',
      }),
    ).resolves.toEqual({ permission: 'deny', source: 'inactive_connection' });
  });
});
