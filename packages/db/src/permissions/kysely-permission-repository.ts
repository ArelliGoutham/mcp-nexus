import {
  type UserToolPermission,
  type UserToolPermissionRepository,
} from '@mcp-nexus/permissions';
import { type Kysely, type Selectable } from 'kysely';
import type {
  McpToolTable,
  PineDatabase,
  PineUserTable,
  UserToolPermissionTable,
} from '../database.js';

type UserToolPermissionRow = Selectable<UserToolPermissionTable>;
type PineUserRow = Selectable<PineUserTable>;
type McpToolRow = Selectable<McpToolTable>;

/**
 * Kysely-backed persistence adapter for explicit per-user MCP tool permissions.
 *
 * Permission policy resolution stays in the permissions package; this adapter only
 * stores and retrieves explicit allow or deny rows.
 */
export class KyselyPermissionRepository implements UserToolPermissionRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async findActivePermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
  }): Promise<UserToolPermission | null> {
    const row = await this.db
      .selectFrom('user_tool_permissions')
      .selectAll()
      .where('user_id', '=', input.userId)
      .where('mcp_tool_id', '=', input.mcpToolId)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();

    return row ? mapPermission(row) : null;
  }

  async setPermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
    readonly permission: UserToolPermission['permission'];
    readonly grantedAt: Date;
  }): Promise<UserToolPermission> {
    await this.requireUser(input.userId);
    await this.requireTool(input.mcpToolId);

    const updated = await this.db
      .updateTable('user_tool_permissions')
      .set({
        permission: input.permission,
        source: 'user',
        granted_at: input.grantedAt,
        updated_at: input.grantedAt,
      })
      .where('user_id', '=', input.userId)
      .where('mcp_tool_id', '=', input.mcpToolId)
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();

    if (updated) {
      return mapPermission(updated);
    }

    const inserted = await this.db
      .insertInto('user_tool_permissions')
      .values({
        user_id: input.userId,
        mcp_tool_id: input.mcpToolId,
        permission: input.permission,
        source: 'user',
        granted_at: input.grantedAt,
        updated_at: input.grantedAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapPermission(inserted);
  }

  async revokePermission(input: {
    readonly userId: string;
    readonly mcpToolId: string;
    readonly revokedAt: Date;
  }): Promise<UserToolPermission | null> {
    const row = await this.db
      .updateTable('user_tool_permissions')
      .set({
        revoked_at: input.revokedAt,
        updated_at: input.revokedAt,
      })
      .where('user_id', '=', input.userId)
      .where('mcp_tool_id', '=', input.mcpToolId)
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();

    return row ? mapPermission(row) : null;
  }

  private async requireUser(userId: string): Promise<PineUserRow> {
    const user = await this.db
      .selectFrom('pine_users')
      .selectAll()
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new Error(`MCP Nexus user not found: ${userId}`);
    }

    return user;
  }

  private async requireTool(mcpToolId: string): Promise<McpToolRow> {
    const tool = await this.db
      .selectFrom('mcp_tools')
      .selectAll()
      .where('id', '=', mcpToolId)
      .executeTakeFirst();

    if (!tool) {
      throw new Error(`MCP tool not found: ${mcpToolId}`);
    }

    return tool;
  }

  async findByUserId(userId: string): Promise<
    ReadonlyArray<{
      readonly toolSlug: string;
      readonly providerSlug: string;
      readonly decision: 'allow' | 'deny';
      readonly grantedAt: Date;
    }>
  > {
    const rows = await this.db
      .selectFrom('user_tool_permissions')
      .innerJoin('mcp_tools', 'mcp_tools.id', 'user_tool_permissions.mcp_tool_id')
      .innerJoin('mcp_servers', 'mcp_servers.id', 'mcp_tools.mcp_server_id')
      .innerJoin('providers', 'providers.id', 'mcp_servers.provider_id')
      .select([
        'mcp_tools.name as toolSlug',
        'providers.slug as providerSlug',
        'user_tool_permissions.permission',
        'user_tool_permissions.granted_at',
      ])
      .where('user_tool_permissions.user_id', '=', userId)
      .where('user_tool_permissions.revoked_at', 'is', null)
      .orderBy('user_tool_permissions.granted_at', 'desc')
      .execute();

    return rows.map((row) => ({
      toolSlug: row.toolSlug,
      providerSlug: row.providerSlug,
      decision: row.permission,
      grantedAt: row.granted_at,
    }));
  }
}

function mapPermission(row: UserToolPermissionRow): UserToolPermission {
  return {
    id: row.id,
    userId: row.user_id,
    mcpToolId: row.mcp_tool_id,
    permission: row.permission,
    grantedAt: row.granted_at,
    revokedAt: row.revoked_at,
  };
}
