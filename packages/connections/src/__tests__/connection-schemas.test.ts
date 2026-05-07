import { describe, expect, it } from 'vitest';
import { connectionStatuses, userConnectionSchema } from '../connection-schemas.js';

const baseConnection = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  providerId: '33333333-3333-4333-8333-333333333333',
  mcpServerId: null,
  authBoundary: 'provider',
  environment: 'dev',
  externalAccountRef: 'acct_123',
  status: 'active',
  scopes: ['orders:read'],
  connectedAt: new Date('2026-05-07T00:00:00.000Z'),
  createdAt: new Date('2026-05-07T00:00:00.000Z'),
  updatedAt: new Date('2026-05-07T00:00:00.000Z'),
  revokedAt: null,
} as const;

describe('connection schemas', () => {
  it('accepts provider-level connections with a null MCP server ID', () => {
    expect(userConnectionSchema.parse(baseConnection)).toMatchObject({
      authBoundary: 'provider',
      mcpServerId: null,
    });
  });

  it('rejects provider-level connections with a provider-level message when MCP server ID is present', () => {
    expect(() =>
      userConnectionSchema.parse({
        ...baseConnection,
        mcpServerId: '44444444-4444-4444-8444-444444444444',
      }),
    ).toThrow('Provider-level connections require mcpServerId to be null.');
  });

  it('exposes exactly the supported lifecycle statuses', () => {
    expect(connectionStatuses).toEqual([
      'active',
      'token_expired',
      'refresh_failed',
      'reconnect_required',
      'revoked_by_user',
      'revoked_by_provider',
      'disabled_by_admin',
    ]);
  });
});
