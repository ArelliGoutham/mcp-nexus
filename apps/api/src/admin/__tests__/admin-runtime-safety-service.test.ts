import { describe, expect, it, vi } from 'vitest';
import type { AuditEventWriter } from '@pine-connect/audit';
import {
  AdminRuntimeSafetyAccessDeniedError,
  AdminRuntimeSafetyService,
  type AdminRuntimeSafetyRepository,
} from '../admin-runtime-safety-service.js';
import type { CurrentUserDetails } from '../../auth/current-user.js';

const actorUserId = '11111111-1111-4111-8111-111111111111';
const requestId = 'runtime-safety-request';

function createUser(roles: readonly string[]): CurrentUserDetails {
  return {
    id: actorUserId,
    email: 'runtime-safety-admin@pineconnect.local',
    displayName: 'Runtime Safety Admin',
    roles,
  };
}

function createActor(roles: readonly string[]) {
  return {
    user: createUser(roles),
    requestId,
  };
}

function createHarness() {
  const repository = {
    listRuntimeSafetyControls: vi.fn<AdminRuntimeSafetyRepository['listRuntimeSafetyControls']>(
      () =>
        Promise.resolve({
          killSwitches: [
            {
              id: 'ks_123',
              scope: 'tool' as const,
              environment: 'prod' as const,
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'swiggy',
              endpointId: 'endpoint_123',
              endpointUrl: 'https://mcp.swiggy.example/mcp?token=raw-token',
              toolWireName: 'swiggy__create_order',
              active: true,
              reason: 'accessToken=FAKE_STRIPE_TEST_KEY_secret',
              authConfigRef: 'vault/runtime/swiggy',
              rawProviderResponse: { accessToken: 'raw-token' },
              createdAt: new Date('2026-05-12T00:00:00.000Z'),
              deactivatedAt: null,
            },
          ],
          rateLimitPolicies: [
            {
              id: 'rlp_123',
              environment: 'prod' as const,
              riskClass: 'high' as const,
              scopeKind: 'user_provider_mcp_tool' as const,
              providerSlug: 'pinecommerce',
              mcpServerSlug: 'swiggy',
              endpointId: 'endpoint_123',
              endpointUrl: 'https://mcp.swiggy.example/mcp?secret=raw-secret',
              toolWireName: 'swiggy__create_order',
              limit: 10,
              windowSeconds: 60,
              active: true,
              toolRequestPayload: { prompt: 'raw user prompt' },
              authConfigRef: 'vault/runtime/swiggy',
              createdAt: new Date('2026-05-12T00:00:00.000Z'),
              updatedAt: new Date('2026-05-12T00:00:00.000Z'),
            },
          ],
        }),
    ),
    activateKillSwitch: vi.fn<AdminRuntimeSafetyRepository['activateKillSwitch']>(() =>
      Promise.resolve({
        id: 'ks_123',
        scope: 'tool',
        environment: 'prod',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_123',
        endpointUrl: 'https://mcp.swiggy.example/mcp?token=raw-token',
        toolWireName: 'swiggy__create_order',
        active: true,
        reason: 'operator supplied accessToken=FAKE_STRIPE_TEST_KEY_secret',
        createdAt: new Date('2026-05-12T00:00:00.000Z'),
        deactivatedAt: null,
      }),
    ),
    deactivateKillSwitch: vi.fn<AdminRuntimeSafetyRepository['deactivateKillSwitch']>(() =>
      Promise.resolve({
        id: 'ks_123',
        scope: 'tool',
        environment: 'prod',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_123',
        endpointUrl: 'https://mcp.swiggy.example/mcp?token=raw-token',
        toolWireName: 'swiggy__create_order',
        active: false,
        reason: 'resolved after token rotation',
        createdAt: new Date('2026-05-12T00:00:00.000Z'),
        deactivatedAt: new Date('2026-05-12T01:00:00.000Z'),
      }),
    ),
    upsertRateLimitPolicy: vi.fn<AdminRuntimeSafetyRepository['upsertRateLimitPolicy']>(() =>
      Promise.resolve({
        id: 'rlp_123',
        environment: 'prod',
        riskClass: 'high',
        scopeKind: 'user_provider_mcp_tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_123',
        endpointUrl: 'https://mcp.swiggy.example/mcp?secret=raw-secret',
        toolWireName: 'swiggy__create_order',
        limit: 10,
        windowSeconds: 60,
        active: true,
        authConfigRef: 'vault/runtime/swiggy',
        updatedAt: new Date('2026-05-12T00:00:00.000Z'),
      }),
    ),
  };
  const auditWriter = { write: vi.fn<AuditEventWriter['write']>(() => Promise.resolve()) };
  const service = new AdminRuntimeSafetyService({
    repository,
    auditWriter,
    environment: 'prod',
  });

  return { auditWriter, repository, service };
}

const killSwitchInput = {
  scope: 'tool' as const,
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  endpointId: 'endpoint_123',
  toolWireName: 'swiggy__create_order',
  reason: 'operator supplied accessToken=FAKE_STRIPE_TEST_KEY_secret',
  riskClass: 'high' as const,
};

const rateLimitPolicyInput = {
  riskClass: 'high' as const,
  scopeKind: 'user_provider_mcp_tool' as const,
  providerSlug: 'pinecommerce',
  mcpServerSlug: 'swiggy',
  endpointId: 'endpoint_123',
  toolWireName: 'swiggy__create_order',
  limit: 10,
  windowSeconds: 60,
  active: true,
};

describe('AdminRuntimeSafetyService', () => {
  it('allows readonly admins to read controls and denies end users before repository reads', async () => {
    const { repository, service } = createHarness();

    await expect(
      service.listRuntimeSafetyControls(createActor(['pine_readonly_admin']), {
        providerSlug: 'pinecommerce',
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        killSwitches: [expect.objectContaining({ id: 'ks_123' })],
        rateLimitPolicies: [expect.objectContaining({ id: 'rlp_123' })],
      }),
    );

    await expect(
      service.listRuntimeSafetyControls(createActor(['end_user']), {
        providerSlug: 'pinecommerce',
      }),
    ).rejects.toBeInstanceOf(AdminRuntimeSafetyAccessDeniedError);

    expect(repository.listRuntimeSafetyControls).toHaveBeenCalledTimes(1);
  });

  it('rejects unauthorized mutations before repository writes', async () => {
    const { auditWriter, repository, service } = createHarness();

    await expect(
      service.activateKillSwitch(createActor(['pine_readonly_admin']), killSwitchInput),
    ).rejects.toBeInstanceOf(AdminRuntimeSafetyAccessDeniedError);
    await expect(
      service.deactivateKillSwitch(createActor(['pine_admin']), 'ks_123'),
    ).rejects.toBeInstanceOf(AdminRuntimeSafetyAccessDeniedError);
    await expect(
      service.upsertRateLimitPolicy(createActor(['pine_admin']), rateLimitPolicyInput),
    ).rejects.toBeInstanceOf(AdminRuntimeSafetyAccessDeniedError);

    expect(repository.activateKillSwitch).not.toHaveBeenCalled();
    expect(repository.deactivateKillSwitch).not.toHaveBeenCalled();
    expect(repository.upsertRateLimitPolicy).not.toHaveBeenCalled();
    expect(auditWriter.write).not.toHaveBeenCalled();
  });

  it('allows pine_admin activation when the server-side kill switch capability is present', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.activateKillSwitch(createActor(['pine_admin']), killSwitchInput);

    expect(result).toEqual(
      expect.objectContaining({
        id: 'ks_123',
        scope: 'tool',
        active: true,
      }),
    );
    expect(repository.activateKillSwitch).toHaveBeenCalledWith({
      ...killSwitchInput,
      environment: 'prod',
      createdByUserId: actorUserId,
    });
    expect(auditWriter.write).toHaveBeenCalledWith({
      eventType: 'admin.kill_switch_activated',
      actorUserId,
      targetType: 'runtime_kill_switch',
      targetId: 'ks_123',
      requestId,
      environment: 'prod',
      decision: 'allow',
      reason: 'admin.kill_switch_activated',
      metadata: {
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_123',
        toolWireName: 'swiggy__create_order',
        environment: 'prod',
        scope: 'tool',
        killSwitchId: 'ks_123',
        riskClass: 'high',
      },
    });
  });

  it('writes deactivation audit events after authorized security admin deactivation', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.deactivateKillSwitch(createActor(['pine_security_admin']), 'ks_123');

    expect(result?.active).toBe(false);
    expect(repository.deactivateKillSwitch).toHaveBeenCalledWith('ks_123', {
      environment: 'prod',
      deactivatedByUserId: actorUserId,
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.kill_switch_deactivated',
        actorUserId,
        targetType: 'runtime_kill_switch',
        targetId: 'ks_123',
        requestId,
        environment: 'prod',
        decision: 'allow',
        reason: 'admin.kill_switch_deactivated',
      }),
    );
    expect(auditWriter.write.mock.calls[0]?.[0].metadata).toEqual(
      expect.objectContaining({
        killSwitchId: 'ks_123',
        scope: 'tool',
        providerSlug: 'pinecommerce',
        mcpServerSlug: 'swiggy',
        endpointId: 'endpoint_123',
        toolWireName: 'swiggy__create_order',
      }),
    );
  });

  it('writes rate-limit policy update audit events for security admins', async () => {
    const { auditWriter, repository, service } = createHarness();

    const result = await service.upsertRateLimitPolicy(
      createActor(['pine_security_admin']),
      rateLimitPolicyInput,
    );

    expect(result).not.toBeNull();
    expect(result?.id).toBe('rlp_123');
    expect(repository.upsertRateLimitPolicy).toHaveBeenCalledWith({
      ...rateLimitPolicyInput,
      environment: 'prod',
    });
    expect(auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'admin.rate_limit_policy_updated',
        actorUserId,
        targetType: 'runtime_rate_limit_policy',
        targetId: 'rlp_123',
        requestId,
        environment: 'prod',
        decision: 'allow',
        reason: 'admin.rate_limit_policy_updated',
        metadata: {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy',
          endpointId: 'endpoint_123',
          toolWireName: 'swiggy__create_order',
          environment: 'prod',
          scopeKind: 'user_provider_mcp_tool',
          policyId: 'rlp_123',
          riskClass: 'high',
          limit: 10,
          windowSeconds: 60,
          active: true,
        },
      }),
    );
  });

  it('omits sensitive-looking reason text from audit metadata', async () => {
    const { auditWriter, service } = createHarness();

    await service.activateKillSwitch(createActor(['pine_security_admin']), killSwitchInput);

    const auditPayload = JSON.stringify(auditWriter.write.mock.calls);
    expect(auditPayload).not.toMatch(/accessToken|FAKE_STRIPE_TEST_KEY_secret|operator supplied/iu);
    expect(auditWriter.write.mock.calls[0]?.[0].metadata).not.toHaveProperty('reason');
  });

  it('returns only safe DTO fields without endpoint URLs, auth refs, tokens, or raw payloads', async () => {
    const { service } = createHarness();

    const listed = await service.listRuntimeSafetyControls(createActor(['pine_admin']), {
      providerSlug: 'pinecommerce',
    });
    const activated = await service.activateKillSwitch(
      createActor(['pine_security_admin']),
      killSwitchInput,
    );
    const updated = await service.upsertRateLimitPolicy(
      createActor(['pine_security_admin']),
      rateLimitPolicyInput,
    );

    expect(JSON.stringify([listed, activated, updated])).not.toMatch(unsafeDtoPattern);
  });
});

const unsafeDtoPattern =
  /endpointUrl|authConfigRef|rawProviderResponse|toolRequestPayload|raw user prompt|accessToken|raw-token|raw-secret|FAKE_STRIPE_TEST_KEY_secret|vault/iu;
