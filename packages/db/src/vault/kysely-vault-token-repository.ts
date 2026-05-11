import {
  encryptedTokenValueSchema,
  type EncryptedTokenValue,
  type VaultTokenType,
} from '@pine-connect/vault';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { PineDatabase, VaultTokenTable } from '../database.js';

type VaultTokenRow = Selectable<VaultTokenTable>;

/**
 * Input for persisting encrypted provider token material in the vault table.
 */
export interface StoreEncryptedVaultTokenInput {
  /** User connection ID that owns the encrypted token. */
  readonly userConnectionId: string;
  /** Provider token category being persisted. */
  readonly tokenType: VaultTokenType;
  /** Ciphertext and key metadata produced by a vault cipher port. */
  readonly encryptedToken: EncryptedTokenValue;
  /** Provider scopes represented by this encrypted token. */
  readonly scopes: readonly string[];
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
  /** Optional timestamp when this token value was rotated from an older value. */
  readonly rotatedAt?: Date | null;
  /** Optional deterministic creation timestamp for tests and imports. */
  readonly createdAt?: Date;
}

/**
 * Query target for the active encrypted token on a user connection.
 */
export interface VaultTokenTarget {
  /** User connection ID that owns the encrypted token. */
  readonly userConnectionId: string;
  /** Provider token category being queried. */
  readonly tokenType: VaultTokenType;
}

/**
 * Encrypted vault token record returned by the DB adapter.
 */
export interface StoredVaultToken {
  /** Stable vault token record ID. */
  readonly id: string;
  /** User connection ID that owns the encrypted token. */
  readonly userConnectionId: string;
  /** Provider token category. */
  readonly tokenType: VaultTokenType;
  /** Ciphertext and key metadata; plaintext is never stored or returned by this adapter. */
  readonly encryptedToken: EncryptedTokenValue;
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
  /** Provider scopes represented by this encrypted token. */
  readonly scopes: readonly string[];
  /** Persistence creation timestamp. */
  readonly createdAt: Date;
  /** Persistence update timestamp. */
  readonly updatedAt: Date;
  /** Token rotation timestamp, or null when not recorded. */
  readonly rotatedAt: Date | null;
  /** Revocation timestamp, or null while current. */
  readonly revokedAt: Date | null;
}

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
export class KyselyVaultTokenRepository {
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
