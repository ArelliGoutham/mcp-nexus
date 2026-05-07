import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import type {
  UserConnection,
  UserConnectionRepository,
  UserConnectionTarget,
} from '@pine-connect/connections';
import { describe, expect, it } from 'vitest';
import type { UserToolPermission, UserToolPermissionRepository } from '../permission-ports.js';
import {
  PermissionService,
  PermissionServiceError,
  resolveEffectiveToolPermission,
  resolveScopedEffectiveToolPermission,
} from '../permission-service.js';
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

describe('resolveScopedEffectiveToolPermission', () => {
  it('returns missing_required_scope when base permission allows but connection scopes are incomplete', () => {
    expect(
      resolveScopedEffectiveToolPermission({
        connectionStatus: 'active',
        defaultPermission: 'allow_after_connection',
        explicitPermission: null,
        connectionScopes: ['orders:read'],
        requiredScopes: ['orders:read', 'orders:write'],
      }),
    ).toEqual({ permission: 'deny', source: 'missing_required_scope' });
  });

  it('returns allow when base permission allows and all required scopes are present', () => {
    expect(
      resolveScopedEffectiveToolPermission({
        connectionStatus: 'active',
        defaultPermission: 'allow_after_connection',
        explicitPermission: null,
        connectionScopes: ['orders:write', 'orders:read'],
        requiredScopes: ['orders:read', 'orders:write'],
      }),
    ).toEqual({ permission: 'allow', source: 'default_allow_after_connection' });
  });

  it.each([
    {
      name: 'explicit deny',
      defaultPermission: 'allow_after_connection',
      explicitPermission: 'deny',
      expectedSource: 'explicit_deny',
    },
    {
      name: 'default deny',
      defaultPermission: 'deny',
      explicitPermission: null,
      expectedSource: 'default_deny',
    },
  ] as const)('preserves $name decisions without replacing the deny source', (caseInput) => {
    expect(
      resolveScopedEffectiveToolPermission({
        connectionStatus: 'active',
        defaultPermission: caseInput.defaultPermission,
        explicitPermission: caseInput.explicitPermission,
        connectionScopes: [],
        requiredScopes: ['orders:write'],
      }),
    ).toEqual({ permission: 'deny', source: caseInput.expectedSource });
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
    readonly grantedAt: Date;
  }> = [];
  readonly revokeInputs: Array<{
    readonly userId: string;
    readonly mcpToolId: string;
    readonly revokedAt: Date;
  }> = [];
  private activePermission: UserToolPermission | null = null;

  findActivePermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
  }): Promise<UserToolPermission | null> {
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
    readonly grantedAt: Date;
  }): Promise<UserToolPermission> {
    this.setInputs.push(input);
    this.activePermission = {
      id: '77777777-7777-4777-8777-777777777777',
      ...input,
      grantedAt: input.grantedAt,
      revokedAt: null,
    };

    return Promise.resolve(this.activePermission);
  }

  revokePermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
    readonly revokedAt: Date;
  }): Promise<UserToolPermission | null> {
    this.revokeInputs.push(input);
    const permission = this.activePermission;
    if (
      !permission ||
      permission.userId !== input.userId ||
      permission.mcpToolId !== input.mcpToolId
    ) {
      return Promise.resolve(null);
    }

    const revoked: UserToolPermission = { ...permission, revokedAt: input.revokedAt };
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
  readonly scopes?: readonly string[];
}): UserConnection => ({
  id: input.id,
  userId,
  providerId,
  mcpServerId: input.mcpServerId,
  authBoundary: input.authBoundary,
  environment: 'local',
  externalAccountRef: 'acct-permission-test',
  status: 'active',
  scopes: [...(input.scopes ?? ['orders:read'])],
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
  authBoundary: 'provider',
  mcpToolId,
  defaultPermission: 'allow_after_connection',
  requiredScopes: ['orders:read'],
} as const;

describe('PermissionService', () => {
  it('lists effective permissions for selected connector tools', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );

    await expect(
      service.listToolPermissions({
        ...toolContext,
        tools: [
          {
            mcpToolId,
            name: 'search_products',
            wireName: 'swiggy_instamart__search_products',
            displayName: 'Search products',
            riskLevel: 'low',
            defaultPermission: 'allow_after_connection',
            requiredScopes: ['orders:read'],
          },
        ],
      }),
    ).resolves.toEqual([
      {
        toolId: mcpToolId,
        name: 'search_products',
        wireName: 'swiggy_instamart__search_products',
        displayName: 'Search products',
        riskLevel: 'low',
        defaultPermission: 'allow_after_connection',
        permission: 'allow',
        source: 'default_allow_after_connection',
      },
    ]);
  });

  it('setToolPermission stores explicit decisions and returns effective state', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );

    await expect(
      service.setToolPermission({
        ...toolContext,
        permission: 'deny',
      }),
    ).resolves.toEqual({
      toolId: mcpToolId,
      permission: 'deny',
      source: 'explicit_deny',
    });
  });

  it('setToolPermission stores allow but returns deny when connection is missing', async () => {
    const { permissionRepository, service } = createPermissionService();

    await expect(
      service.setToolPermission({
        ...toolContext,
        permission: 'allow',
      }),
    ).resolves.toEqual({
      toolId: mcpToolId,
      permission: 'deny',
      source: 'inactive_connection',
    });
    expect(permissionRepository.setInputs).toEqual([
      { userId, mcpToolId, permission: 'allow', grantedAt: now },
    ]);
  });

  it('setToolPermission stores allow but returns deny when connection is revoked', async () => {
    const { connectionRepository, permissionRepository, service } = createPermissionService();
    connectionRepository.connections.push({
      ...activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
      status: 'revoked_by_user',
    });

    await expect(
      service.setToolPermission({
        ...toolContext,
        permission: 'allow',
      }),
    ).resolves.toEqual({
      toolId: mcpToolId,
      permission: 'deny',
      source: 'inactive_connection',
    });
    expect(permissionRepository.setInputs).toEqual([
      { userId, mcpToolId, permission: 'allow', grantedAt: now },
    ]);
  });

  it('revokeToolPermission clears explicit decisions and returns effective state', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );
    await service.setToolPermission({
      ...toolContext,
      permission: 'deny',
    });

    await expect(service.revokeToolPermission(toolContext)).resolves.toEqual({
      toolId: mcpToolId,
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
  });

  it.each(['allow', 'deny'] as const)(
    'permission grant writes %s decisions and audits the grant',
    async (permission) => {
      const { auditWriter, permissionRepository, service } = createPermissionService();

      const result = await service.grantPermission({
        ...toolContext,
        permission,
      });

      expect(permissionRepository.setInputs).toEqual([
        { userId, mcpToolId, permission, grantedAt: now },
      ]);
      expect(result.explicitPermission).toMatchObject({
        userId,
        mcpToolId,
        permission,
        revokedAt: null,
      });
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
    },
  );

  it('revoke clears the explicit decision and audits an allow decision when the effective default allows', async () => {
    const { auditWriter, connectionRepository, permissionRepository, service } =
      createPermissionService();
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

    expect(permissionRepository.revokeInputs).toEqual([{ userId, mcpToolId, revokedAt: now }]);
    expect(result.revokedPermission).toMatchObject({ permission: 'deny', revokedAt: now });
    expect(result.effectivePermission).toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'permission.revoked',
        decision: 'allow',
        reason: 'user_permission_revoked',
      }),
    );
  });

  it('revoke audits a deny decision when the effective state is denied', async () => {
    const { auditWriter, permissionRepository, service } = createPermissionService();

    await service.grantPermission({
      ...toolContext,
      permission: 'allow',
    });

    const result = await service.revokePermission({
      ...toolContext,
      defaultPermission: 'ask_user',
    });

    expect(permissionRepository.revokeInputs).toEqual([{ userId, mcpToolId, revokedAt: now }]);
    expect(result.effectivePermission).toEqual({
      permission: 'deny',
      source: 'inactive_connection',
    });
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'permission.revoked',
        decision: 'deny',
        reason: 'user_permission_revoked',
      }),
    );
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

  it('provider-level active connection does not authorize MCP-server-boundary connectors', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
      }),
    );

    await expect(
      service.resolveToolPermission({
        ...toolContext,
        authBoundary: 'mcp_server',
      }),
    ).resolves.toEqual({ permission: 'deny', source: 'inactive_connection' });
  });

  it('MCP-server-level active connection does not authorize provider-boundary connectors', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '99999999-9999-4999-8999-999999999999',
        mcpServerId: firstMcpServerId,
        authBoundary: 'mcp_server',
      }),
    );

    await expect(service.resolveToolPermission(toolContext)).resolves.toEqual({
      permission: 'deny',
      source: 'inactive_connection',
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

    const mcpServerToolContext = {
      ...toolContext,
      authBoundary: 'mcp_server',
    } as const;

    await expect(service.resolveToolPermission(mcpServerToolContext)).resolves.toEqual({
      permission: 'allow',
      source: 'default_allow_after_connection',
    });
    await expect(
      service.resolveToolPermission({
        ...mcpServerToolContext,
        mcpServerId: secondMcpServerId,
        mcpServerSlug: 'dineout',
      }),
    ).resolves.toEqual({ permission: 'deny', source: 'inactive_connection' });
  });

  it('denies active connections that are missing required tool scopes', async () => {
    const { connectionRepository, service } = createPermissionService();
    connectionRepository.connections.push(
      activeConnection({
        id: '88888888-8888-4888-8888-888888888888',
        mcpServerId: null,
        authBoundary: 'provider',
        scopes: ['orders:read'],
      }),
    );

    await expect(
      service.resolveToolPermission({
        ...toolContext,
        requiredScopes: ['orders:read', 'orders:write'],
      }),
    ).resolves.toEqual({ permission: 'deny', source: 'missing_required_scope' });
  });

  it('wraps permission repository failures in typed safe service errors', async () => {
    const unsafeRepositoryError = new Error(`permission lookup failed for ${userId} ${mcpToolId}`);
    const permissionRepository: UserToolPermissionRepository = {
      findActivePermission: () => Promise.reject(unsafeRepositoryError),
      setPermission: () => Promise.reject(new Error('not used')),
      revokePermission: () => Promise.reject(new Error('not used')),
    };
    const connectionRepository = new InMemoryConnectionRepository();
    const auditWriter = new InMemoryAuditWriter();
    const service = new PermissionService({
      permissionRepository,
      connectionRepository,
      auditWriter,
      now: () => now,
    });

    let thrown: unknown;
    try {
      await service.resolveToolPermission(toolContext);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(PermissionServiceError);
    expect(thrown).toMatchObject({
      name: 'PermissionServiceError',
      code: 'PERMISSION_REPOSITORY_FAILURE',
      operation: 'resolve_tool_permission',
      publicMessage: 'Permission operation failed.',
    });
    expect((thrown as Error).message).not.toContain(userId);
    expect((thrown as Error).message).not.toContain(mcpToolId);
    expect('cause' in (thrown as object)).toBe(false);
  });

  it('wraps connection lookup failures in typed safe service errors', async () => {
    const permissionRepository = new InMemoryPermissionRepository();
    const unsafeConnectionError = new Error(`connection lookup failed for ${userId} ${providerId}`);
    const connectionRepository: UserConnectionRepository = {
      createConnection: () => Promise.reject(new Error('not used')),
      findCurrentConnection: () => Promise.reject(unsafeConnectionError),
      updateConnectionStatus: () => Promise.reject(new Error('not used')),
    };
    const auditWriter = new InMemoryAuditWriter();
    const service = new PermissionService({
      permissionRepository,
      connectionRepository,
      auditWriter,
      now: () => now,
    });

    let thrown: unknown;
    try {
      await service.resolveToolPermission(toolContext);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(PermissionServiceError);
    expect(thrown).toMatchObject({
      name: 'PermissionServiceError',
      code: 'PERMISSION_CONNECTION_LOOKUP_FAILURE',
      operation: 'resolve_connection_status',
      publicMessage: 'Permission operation failed.',
    });
    expect((thrown as Error).message).not.toContain(userId);
    expect((thrown as Error).message).not.toContain(providerId);
    expect('cause' in (thrown as object)).toBe(false);
  });
});
