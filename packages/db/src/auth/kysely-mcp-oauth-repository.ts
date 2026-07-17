import type {
  CreateMcpAuthorizationCodeInput,
  McpOAuthRepository,
  RegisteredMcpOAuthClient,
  StoredMcpAuthorizationCode,
} from '@mcp-nexus/auth';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  McpOAuthAuthorizationCodeTable,
  McpOAuthClientTable,
  PineDatabase,
  PineUserTable,
} from '../database.js';

type McpOAuthClientRow = Selectable<McpOAuthClientTable>;
type McpOAuthAuthorizationCodeRow = Selectable<McpOAuthAuthorizationCodeTable>;
type PineUserRow = Selectable<PineUserTable>;

/**
 * Kysely-backed persistence adapter for public MCP OAuth clients and PKCE codes.
 *
 * Authorization codes are accepted only as one-way hashes. This adapter never
 * accepts or returns the raw code value that is sent to an OAuth client.
 */
export class KyselyMcpOAuthRepository implements McpOAuthRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async createClient(
    input: Omit<RegisteredMcpOAuthClient, 'createdAt'> & { readonly createdAt: Date },
  ): Promise<RegisteredMcpOAuthClient> {
    const row = await this.db
      .insertInto('mcp_oauth_clients')
      .values({
        client_id: input.clientId,
        client_name: input.clientName,
        redirect_uris: sql`${JSON.stringify(input.redirectUris)}::jsonb`,
        scopes: sql`${JSON.stringify(input.scope)}::jsonb`,
        created_at: input.createdAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapClient(row);
  }

  async findClient(clientId: string): Promise<RegisteredMcpOAuthClient | null> {
    const row = await this.db
      .selectFrom('mcp_oauth_clients')
      .selectAll()
      .where('client_id', '=', clientId)
      .executeTakeFirst();

    return row ? mapClient(row) : null;
  }

  async createAuthorizationCode(input: CreateMcpAuthorizationCodeInput): Promise<void> {
    await this.requireClient(input.clientId);
    await this.requireUser(input.userId);

    await this.db
      .insertInto('mcp_oauth_authorization_codes')
      .values({
        code_hash: input.codeHash,
        client_id: input.clientId,
        user_id: input.userId,
        redirect_uri: input.redirectUri,
        resource: input.resource,
        scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
        roles: sql`${JSON.stringify(input.roles)}::jsonb`,
        code_challenge: input.codeChallenge,
        expires_at: input.expiresAt,
        created_at: input.createdAt,
      })
      .executeTakeFirstOrThrow();
  }

  async consumeAuthorizationCode(input: {
    readonly codeHash: string;
    readonly now: Date;
  }): Promise<StoredMcpAuthorizationCode | null> {
    const row = await this.db
      .updateTable('mcp_oauth_authorization_codes')
      .set({ consumed_at: input.now })
      .where('code_hash', '=', input.codeHash)
      .where('consumed_at', 'is', null)
      .where('expires_at', '>', input.now)
      .returningAll()
      .executeTakeFirst();

    return row ? mapAuthorizationCode(row) : null;
  }

  private async requireClient(clientId: string): Promise<McpOAuthClientRow> {
    const client = await this.db
      .selectFrom('mcp_oauth_clients')
      .selectAll()
      .where('client_id', '=', clientId)
      .executeTakeFirst();

    if (!client) {
      throw new Error(`MCP OAuth client not found: ${clientId}`);
    }

    return client;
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
}

function mapClient(row: McpOAuthClientRow): RegisteredMcpOAuthClient {
  return {
    clientId: row.client_id,
    clientName: row.client_name,
    redirectUris: [...row.redirect_uris],
    scope: [...row.scopes],
    createdAt: row.created_at,
  };
}

function mapAuthorizationCode(
  row: McpOAuthAuthorizationCodeRow,
): StoredMcpAuthorizationCode {
  return {
    codeHash: row.code_hash,
    clientId: row.client_id,
    userId: row.user_id,
    roles: [...row.roles],
    redirectUri: row.redirect_uri,
    resource: row.resource,
    scopes: [...row.scopes],
    codeChallenge: row.code_challenge,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    consumedAt: row.consumed_at,
  };
}
