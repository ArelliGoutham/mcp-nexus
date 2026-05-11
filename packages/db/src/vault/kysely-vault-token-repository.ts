import {
  encryptedTokenValueSchema,
  type EncryptedTokenValue,
  type RotateTokensAfterRefreshInput,
  type RotateTokensAfterRefreshResult,
  type StoreEncryptedVaultTokenInput,
  type VaultTokenRecord,
  type VaultTokenRepository,
  type VaultTokenTarget,
} from '@pine-connect/vault';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { PineDatabase, VaultTokenTable } from '../database.js';

type VaultTokenRow = Selectable<VaultTokenTable>;

export type StoredVaultToken = VaultTokenRecord;
export type {
  RotateTokensAfterRefreshInput,
  RotateTokensAfterRefreshResult,
  StoreEncryptedVaultTokenInput,
  VaultTokenTarget,
} from '@pine-connect/vault';

/**
 * Current encryption key metadata used to identify stale vault tokens.
 */
export interface TokenReencryptionPlanInput {
  readonly currentKeyId: string;
  readonly currentKeyVersion: string;
}

/**
 * Safe operational read model for planning token re-encryption.
 */
export interface TokenReencryptionPlan {
  readonly currentKeyId: string;
  readonly currentKeyVersion: string;
  /** Number of current token rows whose key metadata does not match the supplied key. */
  readonly staleTokenCount: number;
  /** Distinct user connection IDs that own at least one stale current token row. */
  readonly staleConnectionIds: readonly string[];
}

/**
 * Kysely-backed persistence adapter for encrypted provider token values.
 *
 * The adapter accepts only ciphertext produced by the vault package and deliberately
 * exposes no plaintext token API.
 */
export class KyselyVaultTokenRepository implements VaultTokenRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  async storeEncryptedToken(
    input: StoreEncryptedVaultTokenInput,
  ): Promise<StoredVaultToken> {
    const encryptedToken = parseEncryptedTokenValue(input.encryptedToken);

    try {
      const row = await this.db.transaction().execute(async (trx) => {
        await trx
          .updateTable('vault_tokens')
          .set({
            revoked_at: sql<Date>`now()`,
            updated_at: sql<Date>`now()`,
          })
          .where('user_connection_id', '=', input.userConnectionId)
          .where('token_type', '=', input.tokenType)
          .where('revoked_at', 'is', null)
          .execute();

        return trx
          .insertInto('vault_tokens')
          .values({
            user_connection_id: input.userConnectionId,
            token_type: input.tokenType,
            ciphertext: encryptedToken.ciphertext,
            key_id: encryptedToken.keyId,
            key_version: encryptedToken.keyVersion,
            encryption_algorithm: encryptedToken.algorithm,
            expires_at: input.expiresAt,
            scopes: sql`${JSON.stringify(input.scopes)}::jsonb`,
            rotated_at: input.rotatedAt ?? null,
            created_at: input.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      });

      return mapVaultToken(row);
    } catch {
      throw new Error('Unable to store encrypted vault token.');
    }
  }

  async rotateTokensAfterRefresh(
    input: RotateTokensAfterRefreshInput,
  ): Promise<RotateTokensAfterRefreshResult> {
    const accessToken = parseEncryptedTokenValue(input.accessToken.encryptedToken);
    const refreshToken =
      input.refreshToken === null
        ? null
        : parseEncryptedTokenValue(input.refreshToken.encryptedToken);

    try {
      return await this.db.transaction().execute(async (trx) => {
        const currentRefresh = await trx
          .selectFrom('vault_tokens')
          .select(['id'])
          .where('user_connection_id', '=', input.userConnectionId)
          .where('token_type', '=', 'refresh_token')
          .where('revoked_at', 'is', null)
          .forUpdate()
          .executeTakeFirst();

        if (currentRefresh?.id !== input.expectedRefreshTokenId) {
          return { rotated: false, reason: 'refresh_token_conflict' };
        }

        await trx
          .updateTable('vault_tokens')
          .set({
            revoked_at: input.rotatedAt,
            updated_at: sql<Date>`now()`,
          })
          .where('user_connection_id', '=', input.userConnectionId)
          .where('token_type', '=', 'access_token')
          .where('revoked_at', 'is', null)
          .execute();

        if (refreshToken !== null) {
          await trx
            .updateTable('vault_tokens')
            .set({
              revoked_at: input.rotatedAt,
              updated_at: sql<Date>`now()`,
            })
            .where('user_connection_id', '=', input.userConnectionId)
            .where('token_type', '=', 'refresh_token')
            .where('revoked_at', 'is', null)
            .execute();
        }

        const insertedAccessToken = await trx
          .insertInto('vault_tokens')
          .values({
            user_connection_id: input.userConnectionId,
            token_type: 'access_token',
            ciphertext: accessToken.ciphertext,
            key_id: accessToken.keyId,
            key_version: accessToken.keyVersion,
            encryption_algorithm: accessToken.algorithm,
            expires_at: input.accessToken.expiresAt,
            scopes: sql`${JSON.stringify(input.accessToken.scopes)}::jsonb`,
            rotated_at: input.rotatedAt,
            created_at: input.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        const insertedRefreshToken =
          refreshToken === null
            ? null
            : await trx
                .insertInto('vault_tokens')
                .values({
                  user_connection_id: input.userConnectionId,
                  token_type: 'refresh_token',
                  ciphertext: refreshToken.ciphertext,
                  key_id: refreshToken.keyId,
                  key_version: refreshToken.keyVersion,
                  encryption_algorithm: refreshToken.algorithm,
                  expires_at: input.refreshToken?.expiresAt ?? null,
                  scopes: sql`${JSON.stringify(input.refreshToken?.scopes ?? [])}::jsonb`,
                  rotated_at: input.rotatedAt,
                  created_at: input.createdAt,
                })
                .returningAll()
                .executeTakeFirstOrThrow();

        return {
          rotated: true,
          accessToken: mapVaultToken(insertedAccessToken),
          refreshToken:
            insertedRefreshToken === null ? null : mapVaultToken(insertedRefreshToken),
        };
      });
    } catch {
      throw new Error('Unable to rotate refreshed vault tokens.');
    }
  }

  async findCurrentToken(target: VaultTokenTarget): Promise<StoredVaultToken | null> {
    const row = await this.db
      .selectFrom('vault_tokens')
      .selectAll()
      .where('user_connection_id', '=', target.userConnectionId)
      .where('token_type', '=', target.tokenType)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();

    return row ? mapVaultToken(row) : null;
  }

  async revokeTokensForConnection(input: {
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }): Promise<number> {
    const result = await this.db
      .updateTable('vault_tokens')
      .set({
        revoked_at: input.revokedAt,
        updated_at: sql<Date>`now()`,
      })
      .where('user_connection_id', '=', input.userConnectionId)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();

    return Number(result.numUpdatedRows);
  }

  async planTokenReencryption(
    input: TokenReencryptionPlanInput,
  ): Promise<TokenReencryptionPlan> {
    assertNonEmptyString(input.currentKeyId, 'currentKeyId');
    assertNonEmptyString(input.currentKeyVersion, 'currentKeyVersion');

    const staleRows = await this.db
      .selectFrom('vault_tokens')
      .select('user_connection_id')
      .where('revoked_at', 'is', null)
      .where((eb) =>
        eb.or([
          eb('key_id', '!=', input.currentKeyId),
          eb('key_version', '!=', input.currentKeyVersion),
        ]),
      )
      .orderBy('user_connection_id', 'asc')
      .execute();

    return {
      currentKeyId: input.currentKeyId,
      currentKeyVersion: input.currentKeyVersion,
      staleTokenCount: staleRows.length,
      staleConnectionIds: [...new Set(staleRows.map((row) => row.user_connection_id))],
    };
  }
}

function mapVaultToken(row: VaultTokenRow): StoredVaultToken {
  return {
    id: row.id,
    userConnectionId: row.user_connection_id,
    tokenType: row.token_type,
    encryptedToken: {
      ciphertext: row.ciphertext,
      keyId: row.key_id,
      keyVersion: row.key_version,
      algorithm: row.encryption_algorithm,
    },
    expiresAt: row.expires_at,
    scopes: [...row.scopes],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rotatedAt: row.rotated_at,
    revokedAt: row.revoked_at,
  };
}

function parseEncryptedTokenValue(value: EncryptedTokenValue): EncryptedTokenValue {
  const parsed = encryptedTokenValueSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('Invalid encrypted vault token value.');
  }

  return parsed.data;
}

function assertNonEmptyString(value: string, fieldName: string): void {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }
}
