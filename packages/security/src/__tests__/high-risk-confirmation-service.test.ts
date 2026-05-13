import { describe, expect, it } from 'vitest';
import {
  HighRiskConfirmationService,
  computeHighRiskConfirmationIntentDigest,
  consumeHighRiskConfirmationInputSchema,
  createHighRiskConfirmationSessionInputSchema,
  highRiskConfirmationIntentDigestInputSchema,
  highRiskConfirmationSessionRecordSchema,
  highRiskConfirmationTargetSchema,
  stripConfirmationTokenFields,
} from '../high-risk-confirmation-service.js';
import type {
  HighRiskConfirmationSessionRecord,
  HighRiskConfirmationStore,
  HighRiskConfirmationStoreConsumeInput,
  HighRiskConfirmationStoreConsumeResult,
  HighRiskConfirmationStoreCreateInput,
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
  readonly consumeCalls: HighRiskConfirmationStoreConsumeInput[] = [];
  private readonly records = new Map<string, HighRiskConfirmationSessionRecord>();

  async create(input: HighRiskConfirmationStoreCreateInput): Promise<void> {
    this.createCalls.push(input);
    this.records.set(input.sessionId, { ...input, consumedAt: undefined });
  }

  async consume(
    input: HighRiskConfirmationStoreConsumeInput,
  ): Promise<HighRiskConfirmationStoreConsumeResult> {
    this.consumeCalls.push(input);
    const record = this.records.get(input.sessionId);

    if (record === undefined) {
      return { consumed: false, reason: 'not_found' };
    }

    if (record.consumedAt !== undefined) {
      return { consumed: false, reason: 'already_consumed' };
    }

    if (record.expiresAt <= input.now) {
      return { consumed: false, reason: 'expired' };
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
      return { consumed: false, reason: 'mismatch' };
    }

    const consumedRecord = { ...record, consumedAt: input.now };
    this.records.set(record.sessionId, consumedRecord);
    return { consumed: true, session: consumedRecord };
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
    expect(store.createCalls[0]).toEqual({
      sessionId: created.sessionId,
      tokenHash: expect.stringMatching(/^hmac-sha256:[a-f0-9]{64}$/u),
      userId: 'user_123',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy',
      toolWireName: 'swiggy__create_order',
      riskLevel: 'high',
      intentDigest: created.intentDigest,
      createdAt: new Date('2026-05-13T00:00:00.000Z'),
      expiresAt: new Date('2026-05-13T00:05:00.000Z'),
    });
    const persisted = JSON.stringify(store.createCalls[0]);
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

    const result = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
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
    await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    });

    const reused = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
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

    const result = await lateService.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: created.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    });

    expect(result).toEqual({ consumed: false, reason: 'expired' });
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

      const result = await service.consumeConfirmation({
        ...baseTarget,
        ...('override' in testCase ? testCase.override : {}),
        sessionId: created.sessionId,
        confirmationToken: created.confirmationToken,
        requestArguments:
          'requestArguments' in testCase
            ? testCase.requestArguments
            : { cartId: 'cart_123' },
      });

      expect(result, testCase.name).toEqual({ consumed: false, reason: 'mismatch' });
    }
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
      }),
    ).toEqual({
      ...baseTarget,
      sessionId: 'hiconf_session123',
      tokenHash: 'hmac-sha256:'.concat('a'.repeat(64)),
      intentDigest: 'sha256:'.concat('b'.repeat(64)),
      createdAt: new Date('2026-05-13T00:00:00.000Z'),
      expiresAt: new Date('2026-05-13T00:05:00.000Z'),
    });
  });
});
