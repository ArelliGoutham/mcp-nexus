import type { AuditEventWriter } from '@pine-connect/audit';
import type { TokenCipher, VaultTokenRecord, VaultTokenRepository } from './vault-ports.js';
import type { VaultTokenType } from './vault-schemas.js';

/**
 * Clock function injected into vault services for deterministic timestamps.
 */
export type VaultClock = () => Date;

/**
 * Dependencies required by VaultTokenService.
 */
export interface VaultTokenServiceOptions {
  /** Repository used to persist encrypted provider token records. */
  readonly repository: VaultTokenRepository;
  /** Cipher used to encrypt raw provider token material before persistence. */
  readonly cipher: TokenCipher;
  /** Audit writer used for masked vault events. */
  readonly auditWriter: AuditEventWriter;
  /** Clock used for deterministic repository timestamps. */
  readonly now: VaultClock;
}

/**
 * Request context shared by vault service mutations.
 */
export interface VaultRequestContext {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  /** Authenticated actor user ID responsible for the mutation. */
  readonly actorUserId: string;
}

/**
 * Input for encrypting and storing one provider token value.
 */
export interface StoreVaultTokenInput extends VaultRequestContext {
  /** User connection ID that owns the token. */
  readonly userConnectionId: string;
  /** Provider token category being stored. */
  readonly tokenType: VaultTokenType;
  /** Raw provider token material accepted only at this service boundary. */
  readonly rawToken: string;
  /** Provider scopes represented by this token. */
  readonly scopes: readonly string[];
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
  /** Optional timestamp when this value rotated from an older value. */
  readonly rotatedAt?: Date | null;
}

/**
 * Input for revoking current encrypted token records for one user connection.
 */
export interface RevokeVaultTokensForConnectionInput extends VaultRequestContext {
  /** User connection ID whose current encrypted token records should be revoked. */
  readonly userConnectionId: string;
}

/**
 * Input for reading a backend-only provider access token for runtime calls.
 */
export interface ReadVaultAccessTokenInput extends VaultRequestContext {
  /** User connection ID that owns the provider access token. */
  readonly userConnectionId: string;
}

/**
 * Backend-only provider access-token read result.
 */
export type ReadVaultAccessTokenResult =
  | {
      /** Indicates the provider access token was found, current, and decrypted. */
      readonly available: true;
      /** Raw provider access token for backend runtime use only. */
      readonly rawToken: string;
      /** Provider token category returned by this backend read path. */
      readonly tokenType: 'access_token';
      /** Provider scopes represented by this token. */
      readonly scopes: readonly string[];
      /** Optional upstream token expiry timestamp. */
      readonly expiresAt: Date | null;
    }
  | {
      /** Indicates a provider access token cannot be used for the runtime call. */
      readonly available: false;
      /** Safe reason explaining why no backend access token is available. */
      readonly reason: 'missing_provider_token' | 'provider_token_expired';
    };

/**
 * Input for reading a backend-only provider refresh token for refresh flows.
 */
export interface ReadVaultRefreshTokenInput extends VaultRequestContext {
  /** User connection ID that owns the provider refresh token. */
  readonly userConnectionId: string;
}

/**
 * Backend-only provider refresh-token read result.
 */
export type ReadVaultRefreshTokenResult =
  | {
      /** Indicates the provider refresh token was found, current, and decrypted. */
      readonly available: true;
      /** Raw provider refresh token for backend refresh use only. */
      readonly rawToken: string;
      /** Provider token category returned by this backend read path. */
      readonly tokenType: 'refresh_token';
      /** Backend-only vault token row ID used for refresh compare-and-swap rotation. */
      readonly vaultTokenId: string;
      /** Provider scopes represented by this token. */
      readonly scopes: readonly string[];
      /** Optional upstream token expiry timestamp. */
      readonly expiresAt: Date | null;
    }
  | {
      /** Indicates a provider refresh token cannot be used for refresh. */
      readonly available: false;
      /** Safe reason explaining why no backend refresh token is available. */
      readonly reason: 'missing_provider_token' | 'provider_refresh_token_expired';
    };

/**
 * Public vault token metadata that excludes raw token and ciphertext values.
 */
export interface VaultTokenMetadata {
  /** Stable vault token record ID. */
  readonly id: string;
  /** User connection ID that owns the token. */
  readonly userConnectionId: string;
  /** Provider token category. */
  readonly tokenType: VaultTokenType;
  /** Local key marker or external KMS key identifier used for encryption. */
  readonly keyId: string;
  /** Version identifier for the key that encrypted this token. */
  readonly keyVersion: string;
  /** Encryption algorithm identifier safe for metadata and rotation planning. */
  readonly algorithm: string;
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
  /** Provider scopes represented by this token. */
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
 * Safe vault token service result with metadata only.
 */
export interface VaultTokenServiceResult {
  /** Public vault token metadata with no raw token or ciphertext. */
  readonly token: VaultTokenMetadata;
}

/**
 * Safe vault token revocation result with counts only.
 */
export interface VaultTokenRevocationResult {
  /** Number of current vault token records marked revoked. */
  readonly revokedCount: number;
}

/**
 * Raw refreshed provider token material accepted only by the vault boundary.
 */
export interface RefreshedRawVaultTokenInput {
  /** Raw refreshed provider token value. */
  readonly rawToken: string;
  /** Provider scopes represented by this token. */
  readonly scopes: readonly string[];
  /** Optional upstream token expiry timestamp. */
  readonly expiresAt: Date | null;
}

/**
 * Input for atomically storing refreshed provider credentials in the vault.
 */
export interface StoreRefreshedProviderTokensInput extends VaultRequestContext {
  /** User connection ID that owns the refreshed provider tokens. */
  readonly userConnectionId: string;
  /** Current refresh token row ID used for the provider refresh grant. */
  readonly expectedRefreshTokenId: string;
  /** Replacement access token value. */
  readonly accessToken: RefreshedRawVaultTokenInput;
  /** Replacement refresh token value, or null when the provider did not rotate it. */
  readonly refreshToken: RefreshedRawVaultTokenInput | null;
  /** Timestamp applied to token rotation metadata. */
  readonly rotatedAt: Date;
}

/**
 * Safe result for refreshed provider credential storage.
 */
export type StoreRefreshedProviderTokensResult =
  | {
      /** Indicates the compare-and-swap token rotation succeeded. */
      readonly rotated: true;
      /** Replacement access token metadata. */
      readonly accessToken: VaultTokenMetadata;
      /** Replacement refresh token metadata, or null when provider did not rotate it. */
      readonly refreshToken: VaultTokenMetadata | null;
    }
  | {
      /** Indicates the expected refresh token row was no longer current. */
      readonly rotated: false;
      /** Safe conflict reason. */
      readonly reason: 'refresh_token_conflict';
    };

/**
 * Application service for encrypting and storing provider token material.
 */
export class VaultTokenService {
  private readonly repository: VaultTokenRepository;
  private readonly cipher: TokenCipher;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: VaultClock;

  /**
   * Creates a vault token service with injected persistence, cipher, audit, and clock ports.
   */
  constructor(options: VaultTokenServiceOptions) {
    this.repository = options.repository;
    this.cipher = options.cipher;
    this.auditWriter = options.auditWriter;
    this.now = options.now;
  }

  /**
   * Encrypts raw token material and stores only encrypted token data.
   */
  async storeToken(input: StoreVaultTokenInput): Promise<VaultTokenServiceResult> {
    const encryptedToken = await this.cipher.encrypt(input.rawToken, {
      userConnectionId: input.userConnectionId,
      tokenType: input.tokenType,
    });
    const record = await this.repository.storeEncryptedToken({
      userConnectionId: input.userConnectionId,
      tokenType: input.tokenType,
      encryptedToken,
      scopes: [...input.scopes],
      expiresAt: input.expiresAt,
      rotatedAt: input.rotatedAt ?? null,
      createdAt: this.now(),
    });

    await this.auditWriter.write({
      eventType: 'vault.token_stored',
      actorUserId: input.actorUserId,
      targetType: 'vault_token',
      targetId: record.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'vault_value_stored',
      metadata: {
        storedType: input.tokenType,
        keyVersion: record.encryptedToken.keyVersion,
        scopeCount: input.scopes.length,
      },
    });

    return { token: toVaultTokenMetadata(record) };
  }

  /**
   * Reads and decrypts a backend-only current provider access token for runtime routing.
   */
  async readAccessToken(input: ReadVaultAccessTokenInput): Promise<ReadVaultAccessTokenResult> {
    const tokenType = 'access_token';
    const record = await this.repository.findCurrentToken({
      userConnectionId: input.userConnectionId,
      tokenType,
    });

    if (record === null) {
      return { available: false, reason: 'missing_provider_token' };
    }

    if (record.expiresAt !== null && record.expiresAt <= this.now()) {
      return { available: false, reason: 'provider_token_expired' };
    }

    const rawToken = await this.cipher.decrypt(record.encryptedToken, {
      userConnectionId: input.userConnectionId,
      tokenType,
    });

    return {
      available: true,
      rawToken,
      tokenType,
      scopes: [...record.scopes],
      expiresAt: record.expiresAt,
    };
  }

  /**
   * Reads and decrypts a backend-only current provider refresh token for token refresh.
   */
  async readRefreshToken(input: ReadVaultRefreshTokenInput): Promise<ReadVaultRefreshTokenResult> {
    const tokenType = 'refresh_token';
    const record = await this.repository.findCurrentToken({
      userConnectionId: input.userConnectionId,
      tokenType,
    });

    if (record === null) {
      return { available: false, reason: 'missing_provider_token' };
    }

    if (record.expiresAt !== null && record.expiresAt <= this.now()) {
      return { available: false, reason: 'provider_refresh_token_expired' };
    }

    const rawToken = await this.cipher.decrypt(record.encryptedToken, {
      userConnectionId: input.userConnectionId,
      tokenType,
    });

    return {
      available: true,
      rawToken,
      tokenType,
      vaultTokenId: record.id,
      scopes: [...record.scopes],
      expiresAt: record.expiresAt,
    };
  }

  /**
   * Encrypts refreshed provider credentials and atomically rotates vault rows.
   */
  async storeRefreshedProviderTokens(
    input: StoreRefreshedProviderTokensInput,
  ): Promise<StoreRefreshedProviderTokensResult> {
    const encryptedAccessToken = await this.cipher.encrypt(input.accessToken.rawToken, {
      userConnectionId: input.userConnectionId,
      tokenType: 'access_token',
    });
    const encryptedRefreshToken =
      input.refreshToken === null
        ? null
        : await this.cipher.encrypt(input.refreshToken.rawToken, {
            userConnectionId: input.userConnectionId,
            tokenType: 'refresh_token',
          });

    const result = await this.repository.rotateTokensAfterRefresh({
      userConnectionId: input.userConnectionId,
      expectedRefreshTokenId: input.expectedRefreshTokenId,
      accessToken: {
        encryptedToken: encryptedAccessToken,
        scopes: [...input.accessToken.scopes],
        expiresAt: input.accessToken.expiresAt,
      },
      refreshToken:
        input.refreshToken === null || encryptedRefreshToken === null
          ? null
          : {
              encryptedToken: encryptedRefreshToken,
              scopes: [...input.refreshToken.scopes],
              expiresAt: input.refreshToken.expiresAt,
            },
      rotatedAt: input.rotatedAt,
      createdAt: this.now(),
    });

    if (!result.rotated) {
      return result;
    }

    await this.auditWriter.write({
      eventType: 'vault.tokens_rotated_after_refresh',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnectionId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'vault_values_rotated_after_refresh',
      metadata: {
        rotatedTypes: result.refreshToken === null ? ['access'] : ['access', 'refresh'],
        scopeCount: input.accessToken.scopes.length,
      },
    });

    return {
      rotated: true,
      accessToken: toVaultTokenMetadata(result.accessToken),
      refreshToken: result.refreshToken === null ? null : toVaultTokenMetadata(result.refreshToken),
    };
  }

  /**
   * Revokes all current encrypted token records for one user connection.
   */
  async revokeTokensForConnection(
    input: RevokeVaultTokensForConnectionInput,
  ): Promise<VaultTokenRevocationResult> {
    const revokedCount = await this.repository.revokeTokensForConnection({
      userConnectionId: input.userConnectionId,
      revokedAt: this.now(),
    });

    await this.auditWriter.write({
      eventType: 'vault.tokens_revoked',
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnectionId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'vault_values_revoked',
      metadata: {
        revokedCount,
      },
    });

    return { revokedCount };
  }
}

const toVaultTokenMetadata = (record: VaultTokenRecord): VaultTokenMetadata => ({
  id: record.id,
  userConnectionId: record.userConnectionId,
  tokenType: record.tokenType,
  keyId: record.encryptedToken.keyId,
  keyVersion: record.encryptedToken.keyVersion,
  algorithm: record.encryptedToken.algorithm,
  expiresAt: record.expiresAt,
  scopes: [...record.scopes],
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
  rotatedAt: record.rotatedAt,
  revokedAt: record.revokedAt,
});
