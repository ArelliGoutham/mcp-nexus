import {
  authenticatedIdentitySchema,
  type AiClientConnection,
  type AuthRepository,
  type CreateAiClientConnectionInput,
  type CreateSessionInput,
  type PineSession,
  type PineSessionWithUser,
  type PineUser,
  type UpsertUserInput,
} from '@pine-connect/auth';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  AiClientConnectionTable,
  PineDatabase,
  PineSessionTable,
  PineUserTable,
} from '../database.js';

type PineUserRow = Selectable<PineUserTable>;
type PineSessionRow = Selectable<PineSessionTable>;
type AiClientConnectionRow = Selectable<AiClientConnectionTable>;

/**
 * Kysely-backed persistence adapter for Pine Connect auth users, sessions, and AI-client links.
 *
 * Session persistence stores the one-way `sessionBinding` value in the `session_hash`
 * column and never accepts or returns raw cookie, JWT, or provider token material.
 */
export class KyselyAuthRepository implements AuthRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async upsertUser(input: UpsertUserInput): Promise<PineUser> {
    const user = authenticatedIdentitySchema.parse(input);
    const row = await this.db
      .insertInto('pine_users')
      .values({
        auth_provider: user.authProvider,
        auth_subject: user.authSubject,
        email: user.email,
        display_name: user.displayName,
        roles: sql`${JSON.stringify(user.roles)}::jsonb`,
        status: user.status,
        last_login_at: sql<Date>`now()`,
      })
      .onConflict((oc) =>
        oc.columns(['auth_provider', 'auth_subject']).doUpdateSet({
          email: user.email,
          display_name: user.displayName,
          roles: sql`${JSON.stringify(user.roles)}::jsonb`,
          updated_at: sql<Date>`now()`,
          last_login_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapUser(row);
  }

  async createSession(input: CreateSessionInput): Promise<PineSession> {
    await this.requireUser(input.userId);

    const row = await this.db
      .insertInto('pine_sessions')
      .values({
        user_id: input.userId,
        session_hash: input.sessionBinding,
        roles: sql`${JSON.stringify(input.roles)}::jsonb`,
        created_at: input.createdAt,
        expires_at: input.expiresAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapSession(row);
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.db
      .updateTable('pine_sessions')
      .set({ revoked_at: sql<Date>`coalesce(revoked_at, now())` })
      .where('id', '=', sessionId)
      .execute();
  }

  async createOrUpdateAiClientConnection(
    input: CreateAiClientConnectionInput,
  ): Promise<AiClientConnection> {
    await this.requireUser(input.userId);

    const row = await this.db
      .insertInto('ai_client_connections')
      .values({
        user_id: input.userId,
        client_name: input.clientName,
        client_type: input.clientType,
        external_client_id: input.externalClientId,
        redirect_uri: input.redirectUri,
        requested_scopes: sql`${JSON.stringify(input.requestedScopes)}::jsonb`,
        granted_scopes: sql`${JSON.stringify(input.grantedScopes)}::jsonb`,
        status: input.status,
        last_used_at: sql<Date>`now()`,
      })
      .onConflict((oc) =>
        oc
          .expression(sql`user_id, client_type, coalesce(external_client_id, client_name)`)
          .doUpdateSet({
            client_name: input.clientName,
            redirect_uri: input.redirectUri,
            requested_scopes: sql`${JSON.stringify(input.requestedScopes)}::jsonb`,
            granted_scopes: sql`${JSON.stringify(input.grantedScopes)}::jsonb`,
            status: input.status,
            updated_at: sql<Date>`now()`,
            last_used_at: sql<Date>`now()`,
          }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapAiClientConnection(row);
  }

  async findSessionById(sessionId: string): Promise<PineSessionWithUser | null> {
    const row = await this.db
      .selectFrom('pine_sessions')
      .innerJoin('pine_users', 'pine_users.id', 'pine_sessions.user_id')
      .select([
        'pine_sessions.id as sessionId',
        'pine_sessions.user_id as sessionUserId',
        'pine_sessions.session_hash as sessionHash',
        'pine_sessions.roles as sessionRoles',
        'pine_sessions.created_at as sessionCreatedAt',
        'pine_sessions.expires_at as sessionExpiresAt',
        'pine_sessions.revoked_at as sessionRevokedAt',
        'pine_users.id as userId',
        'pine_users.auth_provider as authProvider',
        'pine_users.auth_subject as authSubject',
        'pine_users.email as email',
        'pine_users.display_name as displayName',
        'pine_users.roles as userRoles',
        'pine_users.status as status',
      ])
      .where('pine_sessions.id', '=', sessionId)
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return {
      id: row.sessionId,
      userId: row.sessionUserId,
      sessionBinding: row.sessionHash,
      roles: [...row.sessionRoles],
      createdAt: row.sessionCreatedAt,
      expiresAt: row.sessionExpiresAt,
      revokedAt: row.sessionRevokedAt,
      user: {
        id: row.userId,
        authProvider: row.authProvider,
        authSubject: row.authSubject,
        email: row.email,
        displayName: row.displayName,
        roles: [...row.userRoles],
        status: row.status,
      },
    };
  }

  private async requireUser(userId: string): Promise<PineUserRow> {
    const user = await this.db
      .selectFrom('pine_users')
      .selectAll()
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new Error(`Pine user not found: ${userId}`);
    }

    return user;
  }

  async findById(userId: string): Promise<{
    id: string;
    email: string;
    displayName: string;
    roles: string[];
    createdAt: Date;
  } | null> {
    const row = await this.db
      .selectFrom('pine_users')
      .selectAll()
      .where('id', '=', userId)
      .executeTakeFirst();

    if (row === undefined) return null;

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      roles: [...row.roles],
      createdAt: row.created_at,
    };
  }

  async upsertDefaultConsent(userId: string): Promise<void> {
    await this.db
      .insertInto('user_consents')
      .values({
        user_id: userId,
        consent_type: 'data_processing',
        granted: true,
        granted_at: sql<Date>`now()`,
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'consent_type']).doNothing(),
      )
      .execute();
  }

  async findUserConsents(userId: string): Promise<ReadonlyArray<{
    readonly consentType: string;
    readonly granted: boolean;
    readonly grantedAt: Date | null;
    readonly revokedAt: Date | null;
  }>> {
    const rows = await this.db
      .selectFrom('user_consents')
      .select(['consent_type', 'granted', 'granted_at', 'revoked_at'])
      .where('user_id', '=', userId)
      .execute();

    return rows.map((r) => ({
      consentType: r.consent_type,
      granted: r.granted,
      grantedAt: r.granted_at,
      revokedAt: r.revoked_at,
    }));
  }
}

function mapUser(row: PineUserRow): PineUser {
  return {
    id: row.id,
    authProvider: row.auth_provider,
    authSubject: row.auth_subject,
    email: row.email,
    displayName: row.display_name,
    roles: [...row.roles],
    status: row.status,
  };
}

function mapSession(row: PineSessionRow): PineSession {
  return {
    id: row.id,
    userId: row.user_id,
    sessionBinding: row.session_hash,
    roles: [...row.roles],
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

function mapAiClientConnection(row: AiClientConnectionRow): AiClientConnection {
  return {
    id: row.id,
    userId: row.user_id,
    clientName: row.client_name,
    clientType: row.client_type,
    externalClientId: row.external_client_id,
    redirectUri: row.redirect_uri,
    requestedScopes: [...row.requested_scopes],
    grantedScopes: [...row.granted_scopes],
    status: row.status,
  };
}
