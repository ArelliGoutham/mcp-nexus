import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it } from 'vitest';
import type {
  EncryptedTokenValue,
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

  encrypt(plaintext: string, context: TokenCipherContext): Promise<EncryptedTokenValue> {
    this.encryptedPlaintexts.push(plaintext);
    this.contexts.push(context);
    return Promise.resolve({
      ciphertext: `local:v1:encrypted-${this.encryptedPlaintexts.length}:tag:value`,
      keyVersion: 'local-v1',
    });
  }

  decrypt(): Promise<string> {
    throw new Error('decrypt should not be used while storing tokens');
  }
}

class InMemoryVaultTokenRepository implements VaultTokenRepository {
  readonly storedInputs: StoreEncryptedVaultTokenInput[] = [];
  readonly revokeInputs: Array<{
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }> = [];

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

  findCurrentToken(): Promise<VaultTokenRecord | null> {
    return Promise.resolve(null);
  }

  revokeTokensForConnection(input: {
    readonly userConnectionId: string;
    readonly revokedAt: Date;
  }): Promise<number> {
    this.revokeInputs.push(input);
    return Promise.resolve(2);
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
        keyVersion: 'local-v1',
      },
      scopes: ['orders:read'],
    });
    expect(JSON.stringify(repository.storedInputs[0])).not.toContain(rawToken);
    expect(result.token).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      userConnectionId,
      tokenType: 'access_token',
      keyVersion: 'local-v1',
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
