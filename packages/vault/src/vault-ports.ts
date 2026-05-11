import type { VaultTokenType } from './vault-schemas.js';

/**
 * Context bound to token encryption as authenticated additional data.
 */
export interface TokenCipherContext {
  /** User connection ID that owns the encrypted provider token. */
  readonly userConnectionId: string;
  /** Token category being encrypted. */
  readonly tokenType: VaultTokenType;
}

/**
 * Formatted encrypted token value safe to persist outside application memory.
 */
export interface EncryptedTokenValue {
  /** Local or KMS ciphertext value; never plaintext token material. */
  readonly ciphertext: string;
  /** Local key marker or external KMS key identifier used for encryption. */
  readonly keyId: string;
  /** Version identifier for the key that encrypted this token. */
  readonly keyVersion: string;
  /** Encryption algorithm identifier safe for metadata and rotation planning. */
  readonly algorithm: string;
}

/**
 * Port for encrypting and decrypting provider token material.
 */
export interface TokenCipher {
  /** Encrypts plaintext token material for a specific connection and token type. */
  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue>;
  /** Decrypts token material only when the same encryption context is supplied. */
  decrypt(encryptedToken: EncryptedTokenValue, context: TokenCipherContext): Promise<string>;
}

/**
 * Input for persisting encrypted provider token material.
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
  /** Optional timestamp when this value rotated from an older value. */
  readonly rotatedAt?: Date | null;
  /** Optional deterministic creation timestamp for tests and imports. */
  readonly createdAt?: Date;
}

/**
 * Encrypted token input for one refreshed provider credential row.
 */
export interface RefreshedEncryptedVaultTokenInput {
  /** Ciphertext and safe key metadata produced by a vault cipher port. */
  readonly encryptedToken: EncryptedTokenValue;
  /** Provider scopes represented by this token. */
  readonly scopes: readonly string[];
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
}

/**
 * Input for atomically storing refreshed provider credentials.
 */
export interface RotateTokensAfterRefreshInput {
  /** User connection ID that owns the tokens. */
  readonly userConnectionId: string;
  /** Current refresh token row ID used for the provider refresh grant. */
  readonly expectedRefreshTokenId: string;
  /** Replacement access token row. */
  readonly accessToken: RefreshedEncryptedVaultTokenInput;
  /** Replacement refresh token row, or null when the provider did not rotate it. */
  readonly refreshToken: RefreshedEncryptedVaultTokenInput | null;
  /** Timestamp applied to revoked old rows and new rotated rows. */
  readonly rotatedAt: Date;
  /** Deterministic creation timestamp for inserted rows. */
  readonly createdAt: Date;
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
 * Encrypted vault token record returned by repository ports.
 */
export interface VaultTokenRecord {
  /** Stable vault token record ID. */
  readonly id: string;
  /** User connection ID that owns the encrypted token. */
  readonly userConnectionId: string;
  /** Provider token category. */
  readonly tokenType: VaultTokenType;
  /** Ciphertext and key metadata; callers must not expose this from public DTOs. */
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
 * Result of atomic provider refresh credential rotation.
 */
export type RotateTokensAfterRefreshResult =
  | {
      /** Indicates the compare-and-swap succeeded. */
      readonly rotated: true;
      /** Newly inserted access token metadata. */
      readonly accessToken: VaultTokenRecord;
      /** Newly inserted refresh token metadata, or null when provider did not rotate it. */
      readonly refreshToken: VaultTokenRecord | null;
    }
  | {
      /** Indicates the expected refresh token row was no longer current. */
      readonly rotated: false;
      /** Safe conflict reason. */
      readonly reason: 'refresh_token_conflict';
    };

/**
 * Persistence port for encrypted vault token records.
 */
export interface VaultTokenRepository {
  /** Stores encrypted token material and returns the persisted record. */
  storeEncryptedToken(input: StoreEncryptedVaultTokenInput): Promise<VaultTokenRecord>;
  /** Atomically rotates provider credentials after a refresh-token grant. */
  rotateTokensAfterRefresh(
    input: RotateTokensAfterRefreshInput,
  ): Promise<RotateTokensAfterRefreshResult>;
  /** Finds the current encrypted token for a connection and token category. */
  findCurrentToken(target: VaultTokenTarget): Promise<VaultTokenRecord | null>;
  /** Revokes all current tokens for a user connection. */
  revokeTokensForConnection(input: {
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }): Promise<number>;
  /** Plans token re-encryption for current token records not using the supplied key metadata. */
  planTokenReencryption(input: {
    readonly currentKeyId: string;
    readonly currentKeyVersion: string;
  }): Promise<{
    readonly currentKeyId: string;
    readonly currentKeyVersion: string;
    /** Number of stale current token rows, not distinct connections. */
    readonly staleTokenCount: number;
    /** Distinct connection IDs with one or more stale current token rows. */
    readonly staleConnectionIds: readonly string[];
  }>;
}
