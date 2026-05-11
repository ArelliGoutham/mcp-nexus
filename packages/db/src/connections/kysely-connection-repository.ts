import {
  userConnectionSchema,
  type CreateUserConnectionInput,
  type UserConnection,
  type UserConnectionRepository,
  type UserConnectionTarget,
} from '@pine-connect/connections';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { PineDatabase, UserConnectionTable } from '../database.js';

type UserConnectionRow = Selectable<UserConnectionTable>;

/**
 * Kysely-backed persistence adapter for user provider and MCP-server connections.
 *
 * Connection rows intentionally exclude provider token material. Audit event emission for
 * connection lifecycle mutations belongs at the authenticated application service boundary.
 */
export class KyselyConnectionRepository implements UserConnectionRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async createConnection(input: CreateUserConnectionInput): Promise<UserConnection> {
    const row = await this.db
      .insertInto('user_connections')
      .values({
        user_id: input.userId,
        provider_id: input.providerId,
        mcp_server_id: input.mcpServerId,
        auth_boundary: input.authBoundary,
        environment: input.environment,
        external_account_ref: input.externalAccountRef,
        status: input.status,
        scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
        connected_at: input.connectedAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapConnection(row);
  }

  async findCurrentConnection(
    target: UserConnectionTarget,
  ): Promise<UserConnection | null> {
    const row = await this.db
      .selectFrom('user_connections')
      .selectAll()
      .where('user_id', '=', target.userId)
      .where('provider_id', '=', target.providerId)
      .where('auth_boundary', '=', target.authBoundary)
      .where('environment', '=', target.environment)
      .where('revoked_at', 'is', null)
      .$if(target.mcpServerId === null, (qb) => qb.where('mcp_server_id', 'is', null))
      .$if(target.mcpServerId !== null, (qb) =>
        qb.where('mcp_server_id', '=', target.mcpServerId ?? ''),
      )
      .executeTakeFirst();

    return row ? mapConnection(row) : null;
  }

  async updateConnectionDetails(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly externalAccountRef?: string | null;
    readonly scopes: readonly string[];
    readonly connectedAt?: Date;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection> {
    const row = await this.db
      .updateTable('user_connections')
      .set({
        status: input.status,
        scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
        revoked_at: input.revokedAt,
        updated_at: sql<Date>`now()`,
        ...(input.externalAccountRef !== undefined
          ? { external_account_ref: input.externalAccountRef }
          : {}),
        ...(input.connectedAt !== undefined ? { connected_at: input.connectedAt } : {}),
      })
      .where('id', '=', input.id)
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      throw new Error(`User connection not found: ${input.id}`);
    }

    return mapConnection(row);
  }

  async updateConnectionDetailsIfNotRevoked(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly externalAccountRef?: string | null;
    readonly scopes: readonly string[];
    readonly connectedAt?: Date;
    readonly revokedAt: Date | null;
  }): Promise<UserConnection | null> {
    const row = await this.db
      .updateTable('user_connections')
      .set({
        status: input.status,
        scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
        revoked_at: input.revokedAt,
        updated_at: sql<Date>`now()`,
        ...(input.externalAccountRef !== undefined
          ? { external_account_ref: input.externalAccountRef }
          : {}),
        ...(input.connectedAt !== undefined ? { connected_at: input.connectedAt } : {}),
      })
      .where('id', '=', input.id)
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();

    return row ? mapConnection(row) : null;
  }

  async updateConnectionStatus(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly revokedAt: Date | null;
  }): Promise<UserConnection> {
    const row = await this.db
      .updateTable('user_connections')
      .set({
        status: input.status,
        revoked_at: input.revokedAt,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.id)
      .returningAll()
      .executeTakeFirst();

    if (!row) {
      throw new Error(`User connection not found: ${input.id}`);
    }

    return mapConnection(row);
  }

  async updateConnectionStatusIfNotRevoked(input: {
    readonly id: string;
    readonly status: UserConnection['status'];
    readonly revokedAt: Date | null;
  }): Promise<UserConnection | null> {
    const row = await this.db
      .updateTable('user_connections')
      .set({
        status: input.status,
        revoked_at: input.revokedAt,
        updated_at: sql<Date>`now()`,
      })
      .where('id', '=', input.id)
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();

    return row ? mapConnection(row) : null;
  }
}

function mapConnection(row: UserConnectionRow): UserConnection {
  return userConnectionSchema.parse({
    id: row.id,
    userId: row.user_id,
    providerId: row.provider_id,
    mcpServerId: row.mcp_server_id,
    authBoundary: row.auth_boundary,
    environment: row.environment,
    externalAccountRef: row.external_account_ref,
    status: row.status,
    scopes: [...row.scopes],
    connectedAt: row.connected_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    revokedAt: row.revoked_at,
  });
}
