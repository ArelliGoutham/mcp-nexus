import { describe, it, expect } from 'vitest';
import { UserSarAssembler } from '../user-sar-assembler.js';

const fakeProfile = {
  id: 'user-1',
  email: 'jane@example.com',
  displayName: 'Jane Doe',
  roles: ['user'] as string[],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const fakeConnection = {
  providerSlug: 'swiggy',
  mcpServerSlug: 'dineout',
  environment: 'prod' as const,
  status: 'active' as const,
  scopes: ['orders.read'],
  externalAccountRef: 'acct-123',
  connectedAt: new Date('2026-03-15T08:00:00.000Z'),
  revokedAt: null,
};

const fakePermission = {
  toolSlug: 'get-order-status',
  providerSlug: 'swiggy',
  decision: 'allow' as const,
  grantedAt: new Date('2026-03-15T08:05:00.000Z'),
};

const fakeAuditEvent = {
  eventType: 'mcp.tool_call_completed',
  targetType: 'mcp_tool',
  decision: 'allow' as const,
  reason: 'tool_call_success',
  environment: 'prod',
  createdAt: new Date('2026-06-15T14:30:00.000Z'),
};

describe('UserSarAssembler', () => {
  it('includes all required GDPR Article 15 fields in gdpr envelope', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [fakeConnection],
      toolPermissions: [fakePermission],
      auditEvents: { totalCount: 1, events: [fakeAuditEvent] },
      consents: [],
      generatedAt: new Date('2026-06-16T10:00:00.000Z'),
    });

    expect(result.gdpr.article).toBe('15');
    expect(result.gdpr.dataController).toBe('Pine Connect');
    expect(result.gdpr.purposeOfProcessing).toBeInstanceOf(Array);
    expect(result.gdpr.categoriesOfData).toBeInstanceOf(Array);
    expect(result.gdpr.recipients).toBeTypeOf('string');
    expect(result.gdpr.retentionPolicy).toBeDefined();
    expect(result.gdpr.yourRights).toBeDefined();
    expect(result.gdpr.generatedAt).toBe('2026-06-16T10:00:00.000Z');
  });

  it('maps profile fields correctly', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [],
      toolPermissions: [],
      auditEvents: { totalCount: 0, events: [] },
      consents: [],
      generatedAt: new Date('2026-06-16T10:00:00.000Z'),
    });

    expect(result.profile.id).toBe('user-1');
    expect(result.profile.email).toBe('jane@example.com');
    expect(result.profile.displayName).toBe('Jane Doe');
    expect(result.profile.roles).toEqual(['user']);
    expect(result.profile.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('maps connectedProviders correctly and excludes token material', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [fakeConnection],
      toolPermissions: [],
      auditEvents: { totalCount: 0, events: [] },
      consents: [],
      generatedAt: new Date(),
    });

    const conn = result.connectedProviders[0];
    expect(conn).toBeDefined();
    expect(conn!.providerSlug).toBe('swiggy');
    expect(conn!.scopesGranted).toEqual(['orders.read']);
    expect(conn!.externalAccountRef).toBe('acct-123');
    // vault_token_id must not be present
    expect(conn).not.toHaveProperty('vaultTokenId');
  });

  it('maps activityLog with period and totalEvents', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [],
      toolPermissions: [],
      auditEvents: { totalCount: 42, events: [fakeAuditEvent] },
      consents: [],
      generatedAt: new Date(),
    });

    expect(result.activityLog.periodCoveredDays).toBe(90);
    expect(result.activityLog.totalEvents).toBe(42);
    expect(result.activityLog.events[0]!.eventType).toBe('mcp.tool_call_completed');
    // metadata must not be present
    expect(result.activityLog.events[0]).not.toHaveProperty('metadata');
    expect(result.activityLog.events[0]).not.toHaveProperty('requestId');
  });

  it('maps consents array with ISO timestamps', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [],
      toolPermissions: [],
      auditEvents: { totalCount: 0, events: [] },
      consents: [
        {
          consentType: 'data_processing',
          granted: true,
          grantedAt: new Date('2026-01-01T00:00:00.000Z'),
          revokedAt: null,
        },
      ],
      generatedAt: new Date(),
    });

    expect(result.consents).toHaveLength(1);
    expect(result.consents[0]!.consentType).toBe('data_processing');
    expect(result.consents[0]!.granted).toBe(true);
    expect(result.consents[0]!.grantedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(result.consents[0]!.revokedAt).toBeNull();
  });
});
