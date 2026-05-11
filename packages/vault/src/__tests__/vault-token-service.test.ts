import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it } from 'vitest';
import type {
  EncryptedTokenValue,
  RotateTokensAfterRefreshInput,
  RotateTokensAfterRefreshResult,
  StoreEncryptedVaultTokenInput,
  TokenCipher,
  TokenCipherContext,
  VaultTokenRecord,
  VaultTokenRepository,
} from '../vault-ports.js';
import { VaultTokenService } from '../vault-token-service.js';

const userConnectionId = '11111111-1111-4111-8111-111111111111';
const now = new Date('2026-05-07T12:00:00.000Z');

class RecordingTokenCipher implements TokenCipher {
  readonly encryptedPlaintexts: string[] = [];
  readonly contexts: TokenCipherContext[] = [];
  readonly decryptInputs: Array<{
    readonly encryptedToken: EncryptedTokenValue;
    readonly context: TokenCipherContext;
  }> = [];
  decryptedPlaintext = 'provider-access-token';

  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue> {
    this.encryptedPlaintexts.push(plaintext);
    this.contexts.push(context);
    return Promise.resolve({
      ciphertext: `local:v1:encrypted-${this.encryptedPlaintexts.length}:tag:value`,
      keyId: 'local',
      keyVersion: 'local-v1',
      algorithm: 'AES-256-GCM',
    });
  }

  decrypt(encryptedToken: EncryptedTokenValue, context: TokenCipherContext): Promise<string> {
    this.decryptInputs.push({ encryptedToken, context });
    return Promise.resolve(this.decryptedPlaintext);
  }
}

class InMemoryVaultTokenRepository implements VaultTokenRepository {
  readonly storedInputs: StoreEncryptedVaultTokenInput[] = [];
  readonly findCurrentTokenInputs: Array<{
    readonly userConnectionId: string;
    readonly tokenType: 'access_token' | 'refresh_token';
  }> = [];
  readonly revokeInputs: Array<{
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }> = [];
  readonly rotateInputs: RotateTokensAfterRefreshInput[] = [];
  rotationResult: RotateTokensAfterRefreshResult | null = null;
  currentToken: VaultTokenRecord | null = null;

  storeEncryptedToken(input: StoreEncryptedVaultTokenInput): Promise<VaultTokenRecord> {
    this.storedInputs.push(input);
    return Promise.resolve({
      id: '22222222-2222-4222-8222-222222222222',
      userConnectionId: input.userConnectionId,
      tokenType: input.tokenType,
      encryptedToken: input.encryptedToken,
      expiresAt: input.expiresAt,
      scopes: [...input.scopes],
      createdAt: input.createdAt ?? now,
      updatedAt: input.createdAt ?? now,
      rotatedAt: input.rotatedAt ?? null,
      revokedAt: null,
    });
  }

  findCurrentToken(input: {
    readonly userConnectionId: string;
    readonly tokenType: 'access_token' | 'refresh_token';
  }): Promise<VaultTokenRecord | null> {
    this.findCurrentTokenInputs.push(input);
    return Promise.resolve(this.currentToken);
  }

  rotateTokensAfterRefresh(
    input: RotateTokensAfterRefreshInput,
  ): Promise<RotateTokensAfterRefreshResult> {
    this.rotateInputs.push(input);
    if (this.rotationResult !== null) {
      return Promise.resolve(this.rotationResult);
    }

    return Promise.resolve({
      rotated: true,
      accessToken: createCurrentAccessToken({
        id: '77777777-7777-4777-8777-777777777777',
        encryptedToken: input.accessToken.encryptedToken,
        scopes: [...input.accessToken.scopes],
        expiresAt: input.accessToken.expiresAt,
        rotatedAt: input.rotatedAt,
      }),
      refreshToken:
        input.refreshToken === null
          ? null
          : createCurrentRefreshToken({
              id: '88888888-8888-4888-8888-888888888888',
              encryptedToken: input.refreshToken.encryptedToken,
              scopes: [...input.refreshToken.scopes],
              expiresAt: input.refreshToken.expiresAt,
              rotatedAt: input.rotatedAt,
            }),
    });
  }

  revokeTokensForConnection(input: {
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }): Promise<number> {
    this.revokeInputs.push(input);
    return Promise.resolve(2);
  }

  planTokenReencryption(input: {
    readonly currentKeyId: string;
    readonly currentKeyVersion: string;
  }): Promise<{
    readonly currentKeyId: string;
    readonly currentKeyVersion: string;
    readonly staleTokenCount: number;
    readonly staleConnectionIds: readonly string[];
  }> {
    return Promise.resolve({
      currentKeyId: input.currentKeyId,
      currentKeyVersion: input.currentKeyVersion,
      staleTokenCount: 0,
      staleConnectionIds: [],
    });
  }
}

class InMemoryAuditWriter implements AuditEventWriter {
  readonly events: AuditEvent[] = [];

  write(event: AuditEvent): Promise<void> {
    this.events.push(auditEventSchema.parse(event));
    return Promise.resolve();
  }
}

const createService = () => {
  const repository = new InMemoryVaultTokenRepository();
  const cipher = new RecordingTokenCipher();
  const auditWriter = new InMemoryAuditWriter();
  const service = new VaultTokenService({
    repository,
    cipher,
    auditWriter,
    now: () => now,
  });

  return { auditWriter, cipher, repository, service };
};

const createCurrentAccessToken = (overrides: Partial<VaultTokenRecord> = {}): VaultTokenRecord => ({
  id: '44444444-4444-4444-8444-444444444444',
  userConnectionId,
  tokenType: 'access_token',
  encryptedToken: {
    ciphertext: 'local:v1:encrypted-access:tag:value',
    keyId: 'local',
    keyVersion: 'local-v1',
    algorithm: 'AES-256-GCM',
  },
  expiresAt: new Date('2026-05-07T13:00:00.000Z'),
  scopes: ['catalog:read'],
  createdAt: new Date('2026-05-07T11:00:00.000Z'),
  updatedAt: new Date('2026-05-07T11:00:00.000Z'),
  rotatedAt: null,
  revokedAt: null,
  ...overrides,
});

const createCurrentRefreshToken = (overrides: Partial<VaultTokenRecord> = {}): VaultTokenRecord => ({
  id: '55555555-5555-4555-8555-555555555555',
  userConnectionId,
  tokenType: 'refresh_token',
  encryptedToken: {
    ciphertext: 'local:v1:encrypted-refresh:tag:value',
    keyId: 'local',
    keyVersion: 'local-v1',
    algorithm: 'AES-256-GCM',
  },
  expiresAt: null,
  scopes: ['offline_access'],
  createdAt: new Date('2026-05-07T11:00:00.000Z'),
  updatedAt: new Date('2026-05-07T11:00:00.000Z'),
  rotatedAt: null,
  revokedAt: null,
  ...overrides,
});

describe('VaultTokenService', () => {
  it('encrypts raw token input before repository write and returns metadata only', async () => {
    const { cipher, repository, service } = createService();
    const rawToken = 'raw-provider-access-token';

    const result = await service.storeToken({
      requestId: 'req-store-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      tokenType: 'access_token',
      rawToken,
      scopes: ['orders:read'],
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
    });

    expect(cipher.encryptedPlaintexts).toEqual([rawToken]);
    expect(cipher.contexts).toEqual([{ userConnectionId, tokenType: 'access_token' }]);
    expect(repository.storedInputs[0]).toMatchObject({
      userConnectionId,
      tokenType: 'access_token',
      encryptedToken: {
        ciphertext: 'local:v1:encrypted-1:tag:value',
        keyId: 'local',
        keyVersion: 'local-v1',
        algorithm: 'AES-256-GCM',
      },
      scopes: ['orders:read'],
    });
    expect(JSON.stringify(repository.storedInputs[0])).not.toContain(rawToken);
    expect(result.token).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      userConnectionId,
      tokenType: 'access_token',
      keyId: 'local',
      keyVersion: 'local-v1',
      algorithm: 'AES-256-GCM',
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
      scopes: ['orders:read'],
      createdAt: now,
      updatedAt: now,
      rotatedAt: null,
      revokedAt: null,
    });
    expect(JSON.stringify(result)).not.toContain(rawToken);
    expect(JSON.stringify(result)).not.toContain('local:v1:encrypted-1:tag:value');
  });

  it('reads a raw backend access token when a current token exists and is not expired', async () => {
    const { auditWriter, cipher, repository, service } = createService();
    repository.currentToken = createCurrentAccessToken();

    const result = await service.readAccessToken({
      requestId: 'req-read-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(repository.findCurrentTokenInputs).toEqual([{ userConnectionId, tokenType: 'access_token' }]);
    expect(cipher.decryptInputs).toEqual([
      {
        encryptedToken: {
          ciphertext: 'local:v1:encrypted-access:tag:value',
          keyId: 'local',
          keyVersion: 'local-v1',
          algorithm: 'AES-256-GCM',
        },
        context: { userConnectionId, tokenType: 'access_token' },
      },
    ]);
    expect(result).toEqual({
      available: true,
      rawToken: 'provider-access-token',
      tokenType: 'access_token',
      scopes: ['catalog:read'],
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
    });
    expect(JSON.stringify(result)).toContain('provider-access-token');
    expect(auditWriter.events).toEqual([]);
  });

  it('reads a backend-only refresh token without exposing ciphertext in result metadata', async () => {
    const { auditWriter, cipher, repository, service } = createService();
    repository.currentToken = createCurrentRefreshToken();
    cipher.decryptedPlaintext = 'provider-refresh-token';

    const result = await service.readRefreshToken({
      requestId: 'req-read-refresh-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(repository.findCurrentTokenInputs).toEqual([{ userConnectionId, tokenType: 'refresh_token' }]);
    expect(cipher.decryptInputs).toEqual([
      {
        encryptedToken: {
          ciphertext: 'local:v1:encrypted-refresh:tag:value',
          keyId: 'local',
          keyVersion: 'local-v1',
          algorithm: 'AES-256-GCM',
        },
        context: { userConnectionId, tokenType: 'refresh_token' },
      },
    ]);
    expect(result).toEqual({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: '55555555-5555-4555-8555-555555555555',
      scopes: ['offline_access'],
      expiresAt: null,
    });
    expect(JSON.stringify(result)).toContain('provider-refresh-token');
    expect(JSON.stringify(result)).not.toMatch(/local:v1:encrypted-refresh:tag:value|ciphertext/iu);
    expect(auditWriter.events).toEqual([]);
  });

  it('reads a refresh token for rotation with safe vault token id metadata', async () => {
    const { cipher, repository, service } = createService();
    repository.currentToken = createCurrentRefreshToken();
    cipher.decryptedPlaintext = 'provider-refresh-token';

    const result = await service.readRefreshToken({
      requestId: 'req-read-refresh-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(result).toEqual({
      available: true,
      rawToken: 'provider-refresh-token',
      tokenType: 'refresh_token',
      vaultTokenId: '55555555-5555-4555-8555-555555555555',
      scopes: ['offline_access'],
      expiresAt: null,
    });
    expect(JSON.stringify(result)).not.toMatch(/local:v1:encrypted-refresh:tag:value|ciphertext/iu);
  });

  it('stores refreshed provider tokens through repository rotation and returns metadata only', async () => {
    const { auditWriter, cipher, repository, service } = createService();

    const result = await service.storeRefreshedProviderTokens({
      requestId: 'req-rotate-provider-tokens',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
      accessToken: {
        rawToken: 'new-provider-access-token',
        scopes: ['catalog:read', 'inventory:read'],
        expiresAt: new Date('2026-05-07T13:00:00.000Z'),
      },
      refreshToken: {
        rawToken: 'new-provider-refresh-token',
        scopes: ['catalog:read', 'inventory:read'],
        expiresAt: null,
      },
      rotatedAt: now,
    });

    expect(cipher.encryptedPlaintexts).toEqual([
      'new-provider-access-token',
      'new-provider-refresh-token',
    ]);
    expect(repository.rotateInputs[0]).toMatchObject({
      userConnectionId,
      expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
      accessToken: {
        encryptedToken: {
          ciphertext: 'local:v1:encrypted-1:tag:value',
          keyId: 'local',
          keyVersion: 'local-v1',
          algorithm: 'AES-256-GCM',
        },
        scopes: ['catalog:read', 'inventory:read'],
      },
      refreshToken: {
        encryptedToken: {
          ciphertext: 'local:v1:encrypted-2:tag:value',
          keyId: 'local',
          keyVersion: 'local-v1',
          algorithm: 'AES-256-GCM',
        },
        scopes: ['catalog:read', 'inventory:read'],
      },
      rotatedAt: now,
      createdAt: now,
    });
    expect(result.rotated).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(
      /new-provider-access-token|new-provider-refresh-token|local:v1:encrypted-/iu,
    );
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'vault.tokens_rotated_after_refresh',
        decision: 'allow',
        reason: 'vault_values_rotated_after_refresh',
        metadata: {
          rotatedTypes: ['access', 'refresh'],
          scopeCount: 2,
        },
      }),
    );
  });

  it('returns rotation conflict without auditing token values', async () => {
    const { auditWriter, repository, service } = createService();
    repository.rotationResult = { rotated: false, reason: 'refresh_token_conflict' };

    const result = await service.storeRefreshedProviderTokens({
      requestId: 'req-rotate-conflict',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      expectedRefreshTokenId: '55555555-5555-4555-8555-555555555555',
      accessToken: {
        rawToken: 'new-provider-access-token',
        scopes: ['catalog:read'],
        expiresAt: null,
      },
      refreshToken: null,
      rotatedAt: now,
    });

    expect(result).toEqual({ rotated: false, reason: 'refresh_token_conflict' });
    expect(JSON.stringify({ events: auditWriter.events, result })).not.toMatch(
      /new-provider-access-token|55555555-5555-4555-8555-555555555555|ciphertext/iu,
    );
  });

  it('returns missing_provider_token when no current access token exists', async () => {
    const { cipher, repository, service } = createService();

    const result = await service.readAccessToken({
      requestId: 'req-read-missing-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(repository.findCurrentTokenInputs).toEqual([{ userConnectionId, tokenType: 'access_token' }]);
    expect(cipher.decryptInputs).toEqual([]);
    expect(result).toEqual({ available: false, reason: 'missing_provider_token' });
  });

  it('returns provider_token_expired when the current access token is expired', async () => {
    const { cipher, repository, service } = createService();
    repository.currentToken = createCurrentAccessToken({ expiresAt: now });

    const result = await service.readAccessToken({
      requestId: 'req-read-expired-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(cipher.decryptInputs).toEqual([]);
    expect(result).toEqual({ available: false, reason: 'provider_token_expired' });
  });

  it('returns provider_refresh_token_expired when the current refresh token is expired', async () => {
    const { cipher, repository, service } = createService();
    repository.currentToken = createCurrentRefreshToken({ expiresAt: now });

    const result = await service.readRefreshToken({
      requestId: 'req-read-expired-refresh-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(cipher.decryptInputs).toEqual([]);
    expect(result).toEqual({ available: false, reason: 'provider_refresh_token_expired' });
  });

  it('does not write audit events directly while reading a backend access token', async () => {
    const { auditWriter, repository, service } = createService();
    repository.currentToken = createCurrentAccessToken();

    await service.readAccessToken({
      requestId: 'req-read-token-audit',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(auditWriter.events).toEqual([]);
  });

  it('keeps public store token result free of raw token material', async () => {
    const { service } = createService();

    const result = await service.storeToken({
      requestId: 'req-store-public-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      tokenType: 'access_token',
      rawToken: 'provider-access-token',
      scopes: ['catalog:read'],
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
    });

    expect(JSON.stringify(result)).not.toContain('provider-access-token');
  });

  it('stores rotated tokens with rotatedAt for refresh flows', async () => {
    const { repository, service } = createService();
    const rotatedAt = new Date('2026-05-07T12:30:00.000Z');

    await service.storeToken({
      requestId: 'req-store-rotated-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      tokenType: 'access_token',
      rawToken: 'new-access-token',
      scopes: ['catalog:read'],
      expiresAt: new Date('2026-05-07T13:00:00.000Z'),
      rotatedAt,
    });

    expect(repository.storedInputs[0]).toMatchObject({
      userConnectionId,
      tokenType: 'access_token',
      rotatedAt,
    });
  });

  it('writes vault token audit metadata without sensitive metadata keys', async () => {
    const { auditWriter, service } = createService();

    await service.storeToken({
      requestId: 'req-store-token-audit',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
      tokenType: 'refresh_token',
      rawToken: 'raw-provider-refresh-token',
      scopes: ['offline_access'],
      expiresAt: null,
    });

    expect(auditWriter.events).toHaveLength(1);
    expect(auditWriter.events[0]).toEqual(
      expect.objectContaining({
        eventType: 'vault.token_stored',
        targetType: 'vault_token',
        targetId: '22222222-2222-4222-8222-222222222222',
        requestId: 'req-store-token-audit',
        environment: 'local',
        decision: 'allow',
      }),
    );
    expect(Object.keys(auditWriter.events[0]?.metadata ?? {})).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/token|ciphertext|secret/iu)]),
    );
  });

  it('revokes current connection tokens with deterministic audit metadata', async () => {
    const { auditWriter, repository, service } = createService();

    const result = await service.revokeTokensForConnection({
      requestId: 'req-revoke-token',
      environment: 'local',
      actorUserId: '33333333-3333-4333-8333-333333333333',
      userConnectionId,
    });

    expect(repository.revokeInputs).toEqual([{ userConnectionId, revokedAt: now }]);
    expect(result).toEqual({ revokedCount: 2 });
    expect(auditWriter.events).toEqual([
      expect.objectContaining({
        eventType: 'vault.tokens_revoked',
        actorUserId: '33333333-3333-4333-8333-333333333333',
        targetType: 'user_connection',
        targetId: userConnectionId,
        requestId: 'req-revoke-token',
        environment: 'local',
        decision: 'allow',
        reason: 'vault_values_revoked',
        metadata: {
          revokedCount: 2,
        },
      }),
    ]);
    expect(Object.keys(auditWriter.events[0]?.metadata ?? {})).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/token|ciphertext|secret|key/iu)]),
    );
  });
});
