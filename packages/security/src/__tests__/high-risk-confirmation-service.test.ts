import { describe, expect, it } from 'vitest';
import {
  HighRiskConfirmationService,
  computeHighRiskConfirmationIntentDigest,
  approveHighRiskConfirmationSessionInputSchema,
  consumeHighRiskConfirmationInputSchema,
  createHighRiskConfirmationSessionInputSchema,
  denyHighRiskConfirmationSessionInputSchema,
  readHighRiskConfirmationSessionInputSchema,
  highRiskConfirmationIntentDigestInputSchema,
  highRiskConfirmationSessionRecordSchema,
  highRiskConfirmationTargetSchema,
  stripConfirmationTokenFields,
} from '../high-risk-confirmation-service.js';
import type {
  HighRiskConfirmationSessionRecord,
  HighRiskConfirmationStore,
  HighRiskConfirmationStoreApproveInput,
  HighRiskConfirmationStoreApproveResult,
  HighRiskConfirmationStoreConsumeInput,
  HighRiskConfirmationStoreConsumeResult,
  HighRiskConfirmationStoreCreateInput,
  HighRiskConfirmationStoreDenyInput,
  HighRiskConfirmationStoreDenyResult,
  HighRiskConfirmationStoreReadInput,
} from '../high-risk-confirmation-service.js';

const baseTarget = {
  userId: 'user_123',
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  toolWireName: 'swiggy__create_order',
  riskLevel: 'high',
} as const;

class FakeHighRiskConfirmationStore implements HighRiskConfirmationStore {
  readonly createCalls: HighRiskConfirmationStoreCreateInput[] = [];
  readonly readCalls: HighRiskConfirmationStoreReadInput[] = [];
  readonly approveCalls: HighRiskConfirmationStoreApproveInput[] = [];
  readonly denyCalls: HighRiskConfirmationStoreDenyInput[] = [];
  readonly consumeCalls: HighRiskConfirmationStoreConsumeInput[] = [];
  private readonly records = new Map<string, HighRiskConfirmationSessionRecord>();

  create(input: HighRiskConfirmationStoreCreateInput): Promise<void> {
    this.createCalls.push(input);
    this.records.set(input.sessionId, { ...input, consumedAt: undefined });
    return Promise.resolve();
  }

  read(input: HighRiskConfirmationStoreReadInput): Promise<HighRiskConfirmationSessionRecord | null> {
    this.readCalls.push(input);
    const record = this.records.get(input.sessionId);
    return Promise.resolve(record === undefined ? null : { ...record });
  }

  approve(input: HighRiskConfirmationStoreApproveInput): Promise<HighRiskConfirmationStoreApproveResult> {
    this.approveCalls.push(input);
    const record = this.records.get(input.sessionId);

    if (record === undefined) {
      return Promise.resolve({ approved: false, reason: 'not_found' });
    }

    if (record.userId !== input.userId) {
      return Promise.resolve({ approved: false, reason: 'mismatch', session: record });
    }

    if (record.consumedAt !== undefined) {
      return Promise.resolve({ approved: false, reason: 'already_consumed', session: record });
    }

    if (record.deniedAt !== undefined) {
      return Promise.resolve({ approved: false, reason: 'denied', session: record });
    }

    if (record.expiresAt <= input.now) {
      return Promise.resolve({ approved: false, reason: 'expired', session: record });
    }

    if (record.approvedAt !== undefined) {
      return Promise.resolve({ approved: false, reason: 'already_approved', session: record });
    }

    const approvedRecord = { ...record, tokenHash: input.tokenHash, approvedAt: input.now };
    this.records.set(record.sessionId, approvedRecord);
    return Promise.resolve({ approved: true, session: approvedRecord });
  }

  deny(input: HighRiskConfirmationStoreDenyInput): Promise<HighRiskConfirmationStoreDenyResult> {
    this.denyCalls.push(input);
    const record = this.records.get(input.sessionId);

    if (record === undefined) {
      return Promise.resolve({ denied: false, reason: 'not_found' });
    }

    if (record.userId !== input.userId) {
      return Promise.resolve({ denied: false, reason: 'mismatch', session: record });
    }

    if (record.consumedAt !== undefined) {
      return Promise.resolve({ denied: false, reason: 'already_consumed', session: record });
    }

    if (record.deniedAt !== undefined) {
      return Promise.resolve({ denied: false, reason: 'denied', session: record });
    }

    if (record.expiresAt <= input.now) {
      return Promise.resolve({ denied: false, reason: 'expired', session: record });
    }

    if (record.approvedAt !== undefined) {
      return Promise.resolve({ denied: false, reason: 'already_approved', session: record });
    }

    const deniedRecord = { ...record, deniedAt: input.now };
    this.records.set(record.sessionId, deniedRecord);
    return Promise.resolve({ denied: true, session: deniedRecord });
  }

  consume(
    input: HighRiskConfirmationStoreConsumeInput,
  ): Promise<HighRiskConfirmationStoreConsumeResult> {
    this.consumeCalls.push(input);
    const record = this.records.get(input.sessionId);

    if (record === undefined) {
      return Promise.resolve({ consumed: false, reason: 'not_found' });
    }

    if (record.consumedAt !== undefined) {
      return Promise.resolve({ consumed: false, reason: 'already_consumed' });
    }

    if (record.deniedAt !== undefined) {
      return Promise.resolve({ consumed: false, reason: 'denied' });
    }

    if (record.expiresAt <= input.now) {
      return Promise.resolve({ consumed: false, reason: 'expired' });
    }

    if (record.approvedAt === undefined) {
      return Promise.resolve({ consumed: false, reason: 'not_approved' });
    }

    if (
      record.tokenHash !== input.tokenHash ||
      record.userId !== input.userId ||
      record.providerSlug !== input.providerSlug ||
      record.mcpServerSlug !== input.mcpServerSlug ||
      record.toolWireName !== input.toolWireName ||
      record.riskLevel !== input.riskLevel ||
      record.intentDigest !== input.intentDigest
    ) {
      return Promise.resolve({ consumed: false, reason: 'mismatch' });
    }

    const consumedRecord = { ...record, consumedAt: input.now };
    this.records.set(record.sessionId, consumedRecord);
    return Promise.resolve({ consumed: true, session: consumedRecord });
  }
}

function createService(store = new FakeHighRiskConfirmationStore()): {
  readonly service: HighRiskConfirmationService;
  readonly store: FakeHighRiskConfirmationStore;
} {
  return {
    service: new HighRiskConfirmationService({
      store,
      tokenHashSecret: 'test-secret',
      ttlSeconds: 300,
      clock: () => new Date('2026-05-13T00:00:00.000Z'),
    }),
    store,
  };
}

describe('high-risk confirmation service', () => {
  it('creates a session with safe metadata and hashed token fields only', async () => {
    const { service, store } = createService();

    const created = await service.createSession({
      ...baseTarget,
      requestArguments: {
        cartId: 'cart_123',
        accessToken: 'business-field-not-provider-token',
        confirmationToken: 'client-supplied-value',
      },
    });

    expect(store.createCalls).toHaveLength(1);
    const createCall = store.createCalls.at(0);
    if (createCall === undefined) {
      throw new Error('Expected one create call.');
    }
    expect(createCall.tokenHash).toMatch(/^hmac-sha256:[a-f0-9]{64}$/u);
    expect({ ...createCall, tokenHash: '<hashed-token>' }).toEqual({
      sessionId: created.sessionId,
      tokenHash: '<hashed-token>',
      userId: 'user_123',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      toolWireName: 'swiggy__create_order',
      riskLevel: 'high',
      intentDigest: created.intentDigest,
      createdAt: new Date('2026-05-13T00:00:00.000Z'),
      expiresAt: new Date('2026-05-13T00:05:00.000Z'),
    });
    const persisted = JSON.stringify(createCall);
    expect(persisted).not.toContain(created.confirmationToken);
    expect(persisted).not.toContain('cart_123');
    expect(persisted).not.toContain('client-supplied-value');
  });

  it('consumes a matching token once', async () => {
    const { service } = createService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', items: [{ sku: 'sku_1', quantity: 2 }] },
    });
    const approved = await service.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });
    if (!approved.approved) {
      throw new Error(`Expected approval to succeed, got ${approved.reason}.`);
    }

    const result = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { items: [{ quantity: 2, sku: 'sku_1' }], cartId: 'cart_123' },
    });

    expect(result).toEqual({
      consumed: true,
      sessionId: created.sessionId,
      consumedAt: new Date('2026-05-13T00:00:00.000Z'),
    });
  });

  it('rejects token reuse', async () => {
    const { service } = createService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });
    const approved = await service.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });
    if (!approved.approved) {
      throw new Error(`Expected approval to succeed, got ${approved.reason}.`);
    }
    await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    });

    const reused = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    });

    expect(reused).toEqual({ consumed: false, reason: 'already_consumed' });
  });

  it('rejects expired sessions', async () => {
    const store = new FakeHighRiskConfirmationStore();
    const service = new HighRiskConfirmationService({
      store,
      tokenHashSecret: 'test-secret',
      ttlSeconds: 300,
      clock: () => new Date('2026-05-13T00:00:00.000Z'),
    });
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });
    const lateService = new HighRiskConfirmationService({
      store,
      tokenHashSecret: 'test-secret',
      ttlSeconds: 300,
      clock: () => new Date('2026-05-13T00:05:01.000Z'),
    });

    const result = await lateService.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });

    expect(result.approved).toBe(false);
    if (result.approved) {
      throw new Error('Expected approval to be rejected after expiry.');
    }
    expect(result.reason).toBe('expired');
    expect(result.session?.sessionId).toBe(created.sessionId);
    expect(result.session?.status).toBe('expired');
  });

  it('rejects user, target, risk, or intent digest mismatch', async () => {
    const cases = [
      { name: 'user', override: { userId: 'user_456' } },
      { name: 'provider', override: { providerSlug: 'otherprovider' } },
      { name: 'mcp server', override: { mcpServerSlug: 'zomato' } },
      { name: 'tool', override: { toolWireName: 'swiggy__cancel_order' } },
      { name: 'risk', override: { riskLevel: 'restricted' } },
      { name: 'intent digest', requestArguments: { cartId: 'cart_456' } },
    ] as const;

    for (const testCase of cases) {
      const { service } = createService();
      const created = await service.createSession({
        ...baseTarget,
        requestArguments: { cartId: 'cart_123' },
      });
      const approved = await service.approveSession({
        sessionId: created.sessionId,
        userId: baseTarget.userId,
      });
      if (!approved.approved) {
        throw new Error(`Expected approval to succeed, got ${approved.reason}.`);
      }

      const result = await service.consumeConfirmation({
        ...baseTarget,
        ...('override' in testCase ? testCase.override : {}),
        sessionId: created.sessionId,
        confirmationToken: approved.confirmationToken,
        requestArguments:
          'requestArguments' in testCase
            ? testCase.requestArguments
            : { cartId: 'cart_123' },
      });

      expect(result, testCase.name).toEqual({ consumed: false, reason: 'mismatch' });
    }
  });

  it('reads safe session details and derives current status without raw token data', async () => {
    const { service } = createService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', providerToken: 'do-not-store' },
    });

    const result = await service.readSession({ sessionId: created.sessionId });

    expect(result).toEqual({
      found: true,
      session: {
        sessionId: created.sessionId,
        userId: baseTarget.userId,
        providerSlug: baseTarget.providerSlug,
        mcpServerSlug: baseTarget.mcpServerSlug,
        toolWireName: baseTarget.toolWireName,
        riskLevel: baseTarget.riskLevel,
        intentDigest: created.intentDigest,
        createdAt: new Date('2026-05-13T00:00:00.000Z'),
        expiresAt: new Date('2026-05-13T00:05:00.000Z'),
        status: 'pending',
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/do-not-store|confirmationToken|tokenHash/u);
  });

  it('approves a pending session by issuing a replacement token exactly once', async () => {
    const { service, store } = createService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });

    const approved = await service.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });
    const secondApproval = await service.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });

    if (!approved.approved) {
      throw new Error('Expected first approval to succeed.');
    }
    expect(approved.confirmationToken).toEqual(expect.any(String));
    expect(approved.session.sessionId).toBe(created.sessionId);
    expect(approved.session.status).toBe('approved');
    expect(approved.confirmationToken).not.toBe(created.confirmationToken);
    expect(secondApproval.approved).toBe(false);
    if (secondApproval.approved) {
      throw new Error('Expected second approval to be rejected.');
    }
    expect(secondApproval.reason).toBe('already_approved');
    expect(secondApproval.session?.sessionId).toBe(created.sessionId);
    expect(secondApproval.session?.status).toBe('approved');
    expect(JSON.stringify(secondApproval)).not.toContain(approved.confirmationToken);
    const approveCall = store.approveCalls.at(0);
    if (approveCall === undefined) {
      throw new Error('Expected one approve store call.');
    }
    expect(JSON.stringify(approveCall)).not.toContain(approved.confirmationToken);

    await expect(service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    })).resolves.toEqual({ consumed: false, reason: 'mismatch' });

    await expect(service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    })).resolves.toEqual({
      consumed: true,
      sessionId: created.sessionId,
      consumedAt: new Date('2026-05-13T00:00:00.000Z'),
    });
  });

  it('denies a pending session and prevents later approval or consumption', async () => {
    const { service } = createService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });

    const denied = await service.denySession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });
    const approvalAfterDeny = await service.approveSession({
      sessionId: created.sessionId,
      userId: baseTarget.userId,
    });
    const consumeAfterDeny = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    });

    expect(denied.denied).toBe(true);
    if (!denied.denied) {
      throw new Error('Expected denial to succeed.');
    }
    expect(denied.session.sessionId).toBe(created.sessionId);
    expect(denied.session.status).toBe('denied');
    expect(approvalAfterDeny.approved).toBe(false);
    if (approvalAfterDeny.approved) {
      throw new Error('Expected approval after denial to be rejected.');
    }
    expect(approvalAfterDeny.reason).toBe('denied');
    expect(approvalAfterDeny.session?.sessionId).toBe(created.sessionId);
    expect(approvalAfterDeny.session?.status).toBe('denied');
    expect(consumeAfterDeny).toEqual({ consumed: false, reason: 'denied' });
  });

  it('computes a stable canonical digest for object key order', () => {
    const firstDigest = computeHighRiskConfirmationIntentDigest({
      ...baseTarget,
      requestArguments: {
        delivery: { addressId: 'addr_123', notes: 'leave at desk' },
        items: [
          { sku: 'sku_1', quantity: 2 },
          { sku: 'sku_2', quantity: 1 },
        ],
      },
    });
    const secondDigest = computeHighRiskConfirmationIntentDigest({
      ...baseTarget,
      requestArguments: {
        items: [
          { quantity: 2, sku: 'sku_1' },
          { quantity: 1, sku: 'sku_2' },
        ],
        delivery: { notes: 'leave at desk', addressId: 'addr_123' },
      },
    });

    expect(firstDigest).toBe(secondDigest);
    expect(firstDigest).toMatch(/^sha256:[a-f0-9]{64}$/u);
  });

  it('strips confirmation token fields recursively while preserving business args', () => {
    const input = {
      cartId: 'cart_123',
      confirmationToken: 'raw-token-1',
      pineConnectConfirmationToken: 'raw-token-2',
      _pineConnectConfirmationToken: 'raw-token-3',
      nested: {
        confirmationToken: 'raw-token-4',
        businessValue: 'kept',
        children: [
          {
            sku: 'sku_1',
            _pineConnectConfirmationToken: 'raw-token-5',
            metadata: { pineConnectConfirmationToken: 'raw-token-6', color: 'green' },
          },
          {
            confirmationToken: 'raw-token-7',
            quantity: 2,
          },
        ],
      },
    };

    const stripped = stripConfirmationTokenFields(input);

    expect(stripped).toEqual({
      cartId: 'cart_123',
      nested: {
        businessValue: 'kept',
        children: [
          {
            sku: 'sku_1',
            metadata: { color: 'green' },
          },
          {
            quantity: 2,
          },
        ],
      },
    });
    expect(input).toEqual({
      cartId: 'cart_123',
      confirmationToken: 'raw-token-1',
      pineConnectConfirmationToken: 'raw-token-2',
      _pineConnectConfirmationToken: 'raw-token-3',
      nested: {
        confirmationToken: 'raw-token-4',
        businessValue: 'kept',
        children: [
          {
            sku: 'sku_1',
            _pineConnectConfirmationToken: 'raw-token-5',
            metadata: { pineConnectConfirmationToken: 'raw-token-6', color: 'green' },
          },
          {
            confirmationToken: 'raw-token-7',
            quantity: 2,
          },
        ],
      },
    });
  });

  it('exports runtime schemas for router and API validation', () => {
    expect(highRiskConfirmationTargetSchema.parse(baseTarget)).toEqual(baseTarget);
    expect(
      highRiskConfirmationIntentDigestInputSchema.parse({
        ...baseTarget,
        requestArguments: { cartId: 'cart_123' },
      }),
    ).toEqual({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });
    expect(
      createHighRiskConfirmationSessionInputSchema.parse({
        ...baseTarget,
        requestArguments: { cartId: 'cart_123' },
      }),
    ).toEqual({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });
    expect(
      readHighRiskConfirmationSessionInputSchema.parse({
        sessionId: 'hiconf_session123',
      }),
    ).toEqual({
      sessionId: 'hiconf_session123',
    });
    expect(
      approveHighRiskConfirmationSessionInputSchema.parse({
        sessionId: 'hiconf_session123',
        userId: baseTarget.userId,
      }),
    ).toEqual({
      sessionId: 'hiconf_session123',
      userId: baseTarget.userId,
    });
    expect(
      denyHighRiskConfirmationSessionInputSchema.parse({
        sessionId: 'hiconf_session123',
        userId: baseTarget.userId,
      }),
    ).toEqual({
      sessionId: 'hiconf_session123',
      userId: baseTarget.userId,
    });
    expect(
      consumeHighRiskConfirmationInputSchema.parse({
        ...baseTarget,
        sessionId: 'hiconf_session123',
        confirmationToken: 'raw-token',
        requestArguments: { cartId: 'cart_123' },
      }),
    ).toEqual({
      ...baseTarget,
      sessionId: 'hiconf_session123',
      confirmationToken: 'raw-token',
      requestArguments: { cartId: 'cart_123' },
    });
    expect(
      highRiskConfirmationSessionRecordSchema.parse({
        ...baseTarget,
        sessionId: 'hiconf_session123',
        tokenHash: 'hmac-sha256:'.concat('a'.repeat(64)),
        intentDigest: 'sha256:'.concat('b'.repeat(64)),
        createdAt: new Date('2026-05-13T00:00:00.000Z'),
        expiresAt: new Date('2026-05-13T00:05:00.000Z'),
        approvedAt: new Date('2026-05-13T00:01:00.000Z'),
        deniedAt: new Date('2026-05-13T00:02:00.000Z'),
        consumedAt: new Date('2026-05-13T00:03:00.000Z'),
      }),
    ).toEqual({
      ...baseTarget,
      sessionId: 'hiconf_session123',
      tokenHash: 'hmac-sha256:'.concat('a'.repeat(64)),
      intentDigest: 'sha256:'.concat('b'.repeat(64)),
      createdAt: new Date('2026-05-13T00:00:00.000Z'),
      expiresAt: new Date('2026-05-13T00:05:00.000Z'),
      approvedAt: new Date('2026-05-13T00:01:00.000Z'),
      deniedAt: new Date('2026-05-13T00:02:00.000Z'),
      consumedAt: new Date('2026-05-13T00:03:00.000Z'),
    });
  });
});
