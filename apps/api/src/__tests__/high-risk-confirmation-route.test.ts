import { auditEventSchema, type AuditEventWriter } from '@pine-connect/audit';
import type { PineRole } from '@pine-connect/auth';
import { HighRiskConfirmationService, type HighRiskConfirmationSessionRecord } from '@pine-connect/security';
import { describe, expect, it, vi } from 'vitest';
import { buildApiApp } from '../app.js';
import { MemoryHighRiskConfirmationStore } from '../high-risk-confirmations/memory-high-risk-confirmation-store.js';
import { RedisHighRiskConfirmationStore } from '../high-risk-confirmations/redis-high-risk-confirmation-store.js';
import type { ApiLegacyServiceBundle, ApiServiceBundle } from '../runtime/api-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

const config = createApiTestConfig();
const currentUserId = '11111111-1111-4111-8111-111111111111';
const otherUserId = '22222222-2222-4222-8222-222222222222';

const baseTarget = {
  userId: currentUserId,
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  toolWireName: 'swiggy__create_order',
  riskLevel: 'high',
} as const;

type HighRiskConfirmationServiceForApi = ApiServiceBundle['highRiskConfirmationService'];

function createAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn>;
} {
  return {
    write: vi.fn((event) => {
      auditEventSchema.parse(event);
      return Promise.resolve();
    }),
  };
}

function createFailingAuditWriter(): AuditEventWriter & {
  readonly write: ReturnType<typeof vi.fn>;
} {
  return {
    write: vi.fn(() => Promise.reject(new Error('immutable audit unavailable'))),
  };
}

function createConfirmationService(): HighRiskConfirmationService {
  return new HighRiskConfirmationService({
    store: new MemoryHighRiskConfirmationStore(),
    tokenHashSecret: 'test-session-secret',
    ttlSeconds: 300,
    clock: () => new Date('2026-05-13T00:00:00.000Z'),
  });
}

function createServices(
  overrides: {
    readonly userId?: string;
    readonly roles?: readonly PineRole[];
    readonly auditWriter?: ApiServiceBundle['auditWriter'];
    readonly highRiskConfirmationService?: HighRiskConfirmationServiceForApi;
  } = {},
): ApiLegacyServiceBundle & Pick<ApiServiceBundle, 'highRiskConfirmationService'> {
  const userId = overrides.userId ?? currentUserId;
  const roles = overrides.roles ?? ['end_user'];

  return {
    authService: {
      continueAsLocalUser: vi.fn(),
      continueWithIdentity: vi.fn(),
      resolveSession: vi.fn(({ sessionCookieValue }: {
        readonly sessionCookieValue?: string | null | undefined;
      }) => {
        if (sessionCookieValue !== 'signed-session-cookie-value') {
          throw new Error('Invalid Pine Connect session');
        }

        const now = new Date('2026-05-13T00:00:00.000Z');
        return Promise.resolve({
          id: '33333333-3333-4333-8333-333333333333',
          userId,
          sessionBinding: 'test-session-binding',
          roles: [...roles],
          createdAt: now,
          expiresAt: now,
          revokedAt: null,
          user: {
            id: userId,
            authProvider: 'dev' as const,
            authSubject: `${userId}@pineconnect.local`,
            email: `${userId}@pineconnect.local`,
            displayName: 'Local Test User',
            roles: [...roles],
            status: 'active' as const,
          },
        });
      }),
      logout: vi.fn(),
    },
    registryRepository: createRegistryRepository(),
    deepLinkService: { create: vi.fn(), consume: vi.fn() },
    auditWriter: overrides.auditWriter ?? createAuditWriter(),
    mcpOAuthService: createMcpOAuthService(),
    highRiskConfirmationService: overrides.highRiskConfirmationService ?? createConfirmationService(),
  };
}

function createRegistryRepository(): ApiServiceBundle['registryRepository'] {
  return {
    upsertCategory: vi.fn(),
    upsertProvider: vi.fn(),
    upsertMcpServer: vi.fn(),
    upsertMcpEndpoint: vi.fn(),
    upsertMcpTool: vi.fn(),
    createAdminProvider: vi.fn(),
    updateAdminProvider: vi.fn(),
    updateAdminProviderStatus: vi.fn(),
    createAdminMcpServer: vi.fn(),
    updateAdminMcpServer: vi.fn(),
    updateAdminMcpServerStatus: vi.fn(),
    listProviderServers: vi.fn(),
    getMcpServerWithTools: vi.fn(),
    listMcpServerCatalog: vi.fn(),
    getAdminRegistrySummary: vi.fn(),
    listAdminProviders: vi.fn(),
    getAdminProvider: vi.fn(),
    listAdminMcpServers: vi.fn(),
    listAdminMcpEndpoints: vi.fn(),
    getAdminMcpEndpoint: vi.fn(),
    recordDiscoveredMcpTools: vi.fn(),
    listAdminMcpTools: vi.fn(),
    updateAdminMcpTool: vi.fn(),
    updateAdminMcpToolStatus: vi.fn(),
    createAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpoint: vi.fn(),
    updateAdminMcpEndpointStatus: vi.fn(),
  };
}

function createMcpOAuthService(): ApiServiceBundle['mcpOAuthService'] {
  return {
    registerClient: vi.fn(),
    createAuthorizationCode: vi.fn(),
    exchangeAuthorizationCode: vi.fn(),
    verifyAccessToken: vi.fn(),
  };
}

describe('high-risk confirmation routes', () => {
  it('requires end-user authentication', async () => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/confirmations/hiconf_missing',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to manage high-risk confirmations.',
    });
    await app.close();
  });

  it('forbids another user from reading or approving a confirmation', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      userId: otherUserId,
      requestArguments: { cartId: 'cart_123' },
    });
    const auditWriter = createAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          highRiskConfirmationService: confirmationService,
        }),
    });

    const getResponse = await app.inject({
      method: 'GET',
      url: `/confirmations/${created.sessionId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });
    const approveResponse = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/approve`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(getResponse.statusCode).toBe(403);
    expect(approveResponse.statusCode).toBe(403);
    expect(JSON.stringify(getResponse.json())).not.toMatch(/cart_123|confirmationToken|tokenHash/u);
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'confirmation.access',
        actorUserId: currentUserId,
        decision: 'deny',
        reason: 'confirmation_owned_by_other_user',
      }),
    );
    await app.close();
  });

  it('returns safe confirmation details for the owning end user', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      requestArguments: {
        cartId: 'cart_123',
        providerToken: 'provider-token-secret',
        nested: { cookie: 'session-cookie-secret' },
      },
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ highRiskConfirmationService: confirmationService }),
    });

    const response = await app.inject({
      method: 'GET',
      url: `/confirmations/${created.sessionId}`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      session: {
        sessionId: created.sessionId,
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        toolWireName: 'swiggy__create_order',
        riskLevel: 'high',
        intentDigest: created.intentDigest,
        createdAt: '2026-05-13T00:00:00.000Z',
        expiresAt: '2026-05-13T00:05:00.000Z',
        status: 'pending',
      },
    });
    expect(response.body).not.toMatch(
      /cart_123|provider-token-secret|session-cookie-secret|confirmationToken|tokenHash|userId/u,
    );
    await app.close();
  });

  it('approves a pending confirmation and returns a one-time token exactly once', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', secret: 'raw-argument-secret' },
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ highRiskConfirmationService: confirmationService }),
    });

    const firstResponse = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/approve`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });
    const secondResponse = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/approve`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(firstResponse.statusCode).toBe(200);
    const firstBody = firstResponse.json<{
      readonly confirmationToken: string;
      readonly session: {
        readonly providerSlug: string;
        readonly sessionId: string;
        readonly status: string;
      };
    }>();
    expect(typeof firstBody.confirmationToken).toBe('string');
    expect(firstBody).toMatchObject({
      session: {
        sessionId: created.sessionId,
        status: 'approved',
        providerSlug: 'pinecommerce',
      },
    });
    expect(firstBody.confirmationToken).not.toBe(created.confirmationToken);
    expect(firstResponse.body).not.toMatch(/raw-argument-secret|cart_123|tokenHash|providerToken/u);

    expect(secondResponse.statusCode).toBe(409);
    expect(secondResponse.json()).toMatchObject({
      error: 'confirmation_not_pending',
      reason: 'already_approved',
      session: { sessionId: created.sessionId, status: 'approved' },
    });
    expect(secondResponse.body).not.toContain(firstBody.confirmationToken ?? 'missing-token');
    await app.close();
  });

  it('does not approve when the pre-mutation audit attempt cannot be written', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', secret: 'raw-argument-secret' },
    });
    const auditWriter = createFailingAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          highRiskConfirmationService: confirmationService,
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/approve`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });
    const stored = await confirmationService.readSession({ sessionId: created.sessionId });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'confirmation_audit_unavailable',
      message: 'Pine Connect could not safely record that confirmation decision. Try again shortly.',
    });
    expect(response.body).not.toMatch(/raw-argument-secret|cart_123|confirmationToken|tokenHash/u);
    expect(stored.found).toBe(true);
    if (!stored.found) {
      throw new Error('Expected pending confirmation to remain readable after audit failure.');
    }
    expect(stored.session.sessionId).toBe(created.sessionId);
    expect(stored.session.status).toBe('pending');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'confirmation.approve',
        decision: 'allow',
        reason: 'approval_attempted',
      }),
    );
    await app.close();
  });

  it('denies a pending confirmation and prevents approval', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices({ highRiskConfirmationService: confirmationService }),
    });

    const denyResponse = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/deny`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });
    const approveResponse = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/approve`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(denyResponse.statusCode).toBe(200);
    expect(denyResponse.json()).toMatchObject({
      session: {
        sessionId: created.sessionId,
        status: 'denied',
      },
    });
    expect(approveResponse.statusCode).toBe(409);
    expect(approveResponse.json()).toMatchObject({
      error: 'confirmation_not_pending',
      reason: 'denied',
      session: { sessionId: created.sessionId, status: 'denied' },
    });
    expect(denyResponse.body).not.toMatch(/cart_123|confirmationToken|tokenHash/u);
    await app.close();
  });

  it('does not deny when the pre-mutation audit attempt cannot be written', async () => {
    const confirmationService = createConfirmationService();
    const created = await confirmationService.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', secret: 'raw-argument-secret' },
    });
    const auditWriter = createFailingAuditWriter();
    const app = await buildApiApp(config, {
      serviceFactory: () =>
        createServices({
          auditWriter,
          highRiskConfirmationService: confirmationService,
        }),
    });

    const response = await app.inject({
      method: 'POST',
      url: `/confirmations/${created.sessionId}/deny`,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });
    const stored = await confirmationService.readSession({ sessionId: created.sessionId });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: 'confirmation_audit_unavailable',
      message: 'Pine Connect could not safely record that confirmation decision. Try again shortly.',
    });
    expect(response.body).not.toMatch(/raw-argument-secret|cart_123|confirmationToken|tokenHash/u);
    expect(stored.found).toBe(true);
    if (!stored.found) {
      throw new Error('Expected pending confirmation to remain readable after audit failure.');
    }
    expect(stored.session.sessionId).toBe(created.sessionId);
    expect(stored.session.status).toBe('pending');
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'confirmation.deny',
        decision: 'deny',
        reason: 'denial_attempted',
      }),
    );
    await app.close();
  });

  it.each([
    ['GET', '/confirmations/hiconf_bad%20id'],
    ['POST', '/confirmations/hiconf_bad%20id/approve'],
    ['POST', '/confirmations/hiconf_bad%20id/deny'],
    ['GET', '/confirmations/hiconf_bad.id'],
  ] as const)('returns a safe 400 for invalid confirmation session id on %s %s', async (method, url) => {
    const app = await buildApiApp(config, {
      serviceFactory: () => createServices(),
    });

    const response = await app.inject({
      method,
      url,
      headers: { cookie: `${config.session.cookieName}=signed-session-cookie-value` },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'invalid_confirmation_request',
      message: 'Pine Connect could not validate that confirmation request.',
    });
    await app.close();
  });
});

describe('high-risk confirmation stores', () => {
  it('memory store supports one-time approve and one-time consume semantics', async () => {
    const service = createConfirmationService();
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123' },
    });

    const approved = await service.approveSession({
      sessionId: created.sessionId,
      userId: currentUserId,
    });
    if (!approved.approved) {
      throw new Error(`Expected approval to succeed, got ${approved.reason}.`);
    }

    const secondApproval = await service.approveSession({
      sessionId: created.sessionId,
      userId: currentUserId,
    });
    expect(secondApproval.approved).toBe(false);
    if (secondApproval.approved) {
      throw new Error('Expected second memory-store approval to be rejected.');
    }
    expect(secondApproval.reason).toBe('already_approved');
    expect(secondApproval.session?.status).toBe('approved');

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
    await expect(service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123' },
    })).resolves.toEqual({ consumed: false, reason: 'already_consumed' });
  });

  it('redis store uses namespaced keys and atomic eval paths for approve and consume', async () => {
    const redis = new FakeRedisForHighRiskConfirmations();
    const service = new HighRiskConfirmationService({
      store: new RedisHighRiskConfirmationStore({
        redis: redis as never,
        keyPrefix: 'test:confirmations',
      }),
      tokenHashSecret: 'test-session-secret',
      ttlSeconds: 300,
      clock: () => new Date('2026-05-13T00:00:00.000Z'),
    });
    const created = await service.createSession({
      ...baseTarget,
      requestArguments: { cartId: 'cart_123', secret: 'raw-secret' },
    });

    const approved = await service.approveSession({
      sessionId: created.sessionId,
      userId: currentUserId,
    });
    if (!approved.approved) {
      throw new Error(`Expected Redis approval to succeed, got ${approved.reason}.`);
    }

    const secondApproval = await service.approveSession({
      sessionId: created.sessionId,
      userId: currentUserId,
    });
    const consumed = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123', secret: 'raw-secret' },
    });
    const consumedAgain = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: created.sessionId,
      confirmationToken: approved.confirmationToken,
      requestArguments: { cartId: 'cart_123', secret: 'raw-secret' },
    });

    expect(redis.set).toHaveBeenCalledWith(
      `test:confirmations:${created.sessionId}`,
      expect.not.stringMatching(new RegExp(`${created.confirmationToken}|raw-secret|cart_123`, 'u')),
      'NX',
    );
    expect(redis.eval).toHaveBeenCalled();
    expect(secondApproval.approved).toBe(false);
    if (secondApproval.approved) {
      throw new Error('Expected second Redis approval to be rejected.');
    }
    expect(secondApproval.reason).toBe('already_approved');
    expect(secondApproval.session?.status).toBe('approved');
    expect(consumed).toEqual({
      consumed: true,
      sessionId: created.sessionId,
      consumedAt: new Date('2026-05-13T00:00:00.000Z'),
    });
    expect(consumedAgain).toEqual({ consumed: false, reason: 'already_consumed' });
  });

  it('redis store preserves create-time retention TTL when approving, denying, and consuming sessions', async () => {
    const redis = new FakeRedisForHighRiskConfirmations();
    const keyPrefix = 'test:retained-confirmations';
    const service = new HighRiskConfirmationService({
      store: new RedisHighRiskConfirmationStore({
        redis: redis as never,
        keyPrefix,
        retentionSeconds: 600,
      }),
      tokenHashSecret: 'test-session-secret',
      ttlSeconds: 300,
      clock: () => new Date('2026-05-13T00:00:00.000Z'),
    });
    const keyFor = (sessionId: string): string => `${keyPrefix}:${sessionId}`;

    const approveSession = await service.createSession({
      ...baseTarget,
      requestArguments: { action: 'approve', cartId: 'cart_123' },
    });
    const denySession = await service.createSession({
      ...baseTarget,
      requestArguments: { action: 'deny', cartId: 'cart_456' },
    });
    const consumeSession = await service.createSession({
      ...baseTarget,
      requestArguments: { action: 'consume', cartId: 'cart_789' },
    });

    const approved = await service.approveSession({
      sessionId: approveSession.sessionId,
      userId: currentUserId,
    });
    const denied = await service.denySession({
      sessionId: denySession.sessionId,
      userId: currentUserId,
    });
    const approvedForConsume = await service.approveSession({
      sessionId: consumeSession.sessionId,
      userId: currentUserId,
    });
    if (!approvedForConsume.approved) {
      throw new Error(`Expected Redis consume-session approval to succeed, got ${approvedForConsume.reason}.`);
    }
    const consumed = await service.consumeConfirmation({
      ...baseTarget,
      sessionId: consumeSession.sessionId,
      confirmationToken: approvedForConsume.confirmationToken,
      requestArguments: { action: 'consume', cartId: 'cart_789' },
    });

    expect(approved.approved).toBe(true);
    if (!approved.approved) {
      throw new Error('Expected Redis approval to succeed for TTL verification.');
    }
    expect(typeof approved.confirmationToken).toBe('string');
    expect(approved.session.sessionId).toBe(approveSession.sessionId);
    expect(approved.session.status).toBe('approved');
    expect(denied.denied).toBe(true);
    if (!denied.denied) {
      throw new Error('Expected Redis denial to succeed for TTL verification.');
    }
    expect(denied.session.sessionId).toBe(denySession.sessionId);
    expect(denied.session.status).toBe('denied');
    expect(consumed).toEqual({
      consumed: true,
      sessionId: consumeSession.sessionId,
      consumedAt: new Date('2026-05-13T00:00:00.000Z'),
    });
    const createSetCall = redis.set.mock.calls.find(
      (call) => call[0] === keyFor(approveSession.sessionId),
    );
    if (createSetCall === undefined) {
      throw new Error('Expected Redis fake to record the retained create SET call.');
    }
    expect(typeof createSetCall[1]).toBe('string');
    expect(createSetCall.slice(2)).toEqual(['PX', 600_000, 'NX']);
    expect(redis.ttlMillisecondsFor(keyFor(approveSession.sessionId))).toBe(600_000);
    expect(redis.ttlMillisecondsFor(keyFor(denySession.sessionId))).toBe(600_000);
    expect(redis.ttlMillisecondsFor(keyFor(consumeSession.sessionId))).toBe(600_000);
  });
});

class FakeRedisForHighRiskConfirmations {
  readonly set = vi.fn((
    key: string,
    value: string,
    ...args: readonly unknown[]
  ): Promise<'OK' | null> => {
    if (args.length === 0) {
      this.records.set(key, JSON.parse(value) as RedisStoredConfirmationRecord);
      this.ttlMilliseconds.delete(key);
      return Promise.resolve('OK');
    }

    if (args[0] === 'NX' && args.length === 1) {
      if (this.records.has(key)) {
        return Promise.resolve(null);
      }

      this.records.set(key, JSON.parse(value) as RedisStoredConfirmationRecord);
      this.ttlMilliseconds.delete(key);
      return Promise.resolve('OK');
    }

    if (args[0] === 'PX' && typeof args[1] === 'number' && args[2] === 'NX' && args.length === 3) {
      if (this.records.has(key)) {
        return Promise.resolve(null);
      }

      this.records.set(key, JSON.parse(value) as RedisStoredConfirmationRecord);
      this.ttlMilliseconds.set(key, args[1]);
      return Promise.resolve('OK');
    }

    if (args[0] === 'KEEPTTL' && args.length === 1) {
      const existingTtl = this.ttlMilliseconds.get(key);
      this.records.set(key, JSON.parse(value) as RedisStoredConfirmationRecord);
      if (existingTtl === undefined) {
        this.ttlMilliseconds.delete(key);
      } else {
        this.ttlMilliseconds.set(key, existingTtl);
      }
      return Promise.resolve('OK');
    }

    return Promise.reject(new Error(`Unexpected Redis SET arguments ${JSON.stringify(args)}.`));
  });

  readonly get = vi.fn((key: string): Promise<string | null> => {
    const record = this.records.get(key);
    return Promise.resolve(record === undefined ? null : JSON.stringify(record));
  });

  readonly eval = vi.fn(async (
    script: string,
    keyCount: number,
    key: string,
    payloadJson: string,
  ): Promise<string> => {
    expect(keyCount).toBe(1);
    const payload = JSON.parse(payloadJson) as Record<string, string>;

    if (script.includes('APPROVE_HIGH_RISK_CONFIRMATION')) {
      return JSON.stringify(await this.approve(script, key, payload));
    }

    if (script.includes('DENY_HIGH_RISK_CONFIRMATION')) {
      return JSON.stringify(await this.deny(script, key, payload));
    }

    if (script.includes('CONSUME_HIGH_RISK_CONFIRMATION')) {
      return JSON.stringify(await this.consume(script, key, payload));
    }

    throw new Error('Unknown Redis high-risk confirmation script.');
  });

  private readonly records = new Map<string, RedisStoredConfirmationRecord>();
  private readonly ttlMilliseconds = new Map<string, number>();

  ttlMillisecondsFor(key: string): number | undefined {
    return this.ttlMilliseconds.get(key);
  }

  private async approve(
    script: string,
    key: string,
    payload: Record<string, string | undefined>,
  ): Promise<RedisStoreMutationResult> {
    const record = this.records.get(key);
    const failed = this.preflight(record, payload);
    if (failed !== null) {
      return toFailedRedisResult(failed);
    }

    if (record?.approvedAt !== undefined) {
      return { ok: false, reason: 'already_approved', session: record };
    }

    if (record === undefined) {
      throw new Error('Expected Redis fake approval record.');
    }

    const approvedRecord: RedisStoredConfirmationRecord = {
      ...record,
      tokenHash: requirePayloadValue(payload, 'tokenHash'),
      approvedAt: requirePayloadValue(payload, 'now'),
    };
    await this.persistMutation(script, key, approvedRecord);
    return { ok: true, session: approvedRecord };
  }

  private async deny(
    script: string,
    key: string,
    payload: Record<string, string | undefined>,
  ): Promise<RedisStoreMutationResult> {
    const record = this.records.get(key);
    const failed = this.preflight(record, payload);
    if (failed !== null) {
      return toFailedRedisResult(failed);
    }

    if (record?.approvedAt !== undefined) {
      return { ok: false, reason: 'already_approved', session: record };
    }

    if (record === undefined) {
      throw new Error('Expected Redis fake denial record.');
    }

    const deniedRecord: RedisStoredConfirmationRecord = {
      ...record,
      deniedAt: requirePayloadValue(payload, 'now'),
    };
    await this.persistMutation(script, key, deniedRecord);
    return { ok: true, session: deniedRecord };
  }

  private async consume(
    script: string,
    key: string,
    payload: Record<string, string | undefined>,
  ): Promise<RedisStoreMutationResult> {
    const record = this.records.get(key);
    const failed = this.preflight(record, payload);
    if (failed !== null) {
      return toFailedRedisResult(failed);
    }

    if (record === undefined) {
      throw new Error('Expected Redis fake consume record.');
    }

    if (record.approvedAt === undefined) {
      return { ok: false, reason: 'not_approved', session: record };
    }

    if (
      record.tokenHash !== payload.tokenHash ||
      record.providerSlug !== payload.providerSlug ||
      record.mcpServerSlug !== payload.mcpServerSlug ||
      record.toolWireName !== payload.toolWireName ||
      record.riskLevel !== payload.riskLevel ||
      record.intentDigest !== payload.intentDigest
    ) {
      return { ok: false, reason: 'mismatch', session: record };
    }

    const consumedRecord: RedisStoredConfirmationRecord = {
      ...record,
      consumedAt: requirePayloadValue(payload, 'now'),
    };
    await this.persistMutation(script, key, consumedRecord);
    return { ok: true, session: consumedRecord };
  }

  private async persistMutation(
    script: string,
    key: string,
    record: RedisStoredConfirmationRecord,
  ): Promise<void> {
    if (script.includes('KEEPTTL')) {
      await this.set(key, JSON.stringify(record), 'KEEPTTL');
      return;
    }

    await this.set(key, JSON.stringify(record));
  }

  private preflight(
    record: RedisStoredConfirmationRecord | undefined,
    payload: Record<string, string | undefined>,
  ): {
    readonly reason: string;
    readonly session?: RedisStoredConfirmationRecord | undefined;
  } | null {
    if (record === undefined) {
      return { reason: 'not_found' };
    }

    if (record.userId !== payload.userId) {
      return { reason: 'mismatch', session: record };
    }

    if (record.consumedAt !== undefined) {
      return { reason: 'already_consumed', session: record };
    }

    if (record.deniedAt !== undefined) {
      return { reason: 'denied', session: record };
    }

    if (record.expiresAt <= requirePayloadValue(payload, 'now')) {
      return { reason: 'expired', session: record };
    }

    return null;
  }
}

function requirePayloadValue(payload: Record<string, string | undefined>, key: string): string {
  const value = payload[key];
  if (value === undefined) {
    throw new Error(`Missing Redis fake payload value ${key}.`);
  }

  return value;
}

function toFailedRedisResult(input: {
  readonly reason: string;
  readonly session?: RedisStoredConfirmationRecord | undefined;
}): RedisStoreMutationResult {
  return input.session === undefined
    ? { ok: false, reason: input.reason }
    : { ok: false, reason: input.reason, session: input.session };
}

type RedisStoredConfirmationRecord = Omit<
  HighRiskConfirmationSessionRecord,
  'createdAt' | 'expiresAt' | 'approvedAt' | 'deniedAt' | 'consumedAt'
> & {
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly approvedAt?: string | undefined;
  readonly deniedAt?: string | undefined;
  readonly consumedAt?: string | undefined;
};

type RedisStoreMutationResult =
  | { readonly ok: true; readonly session: RedisStoredConfirmationRecord }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly session?: RedisStoredConfirmationRecord | undefined;
    };
