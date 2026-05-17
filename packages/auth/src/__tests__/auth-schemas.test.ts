import { describe, expect, it } from 'vitest';
import {
  aiClientConnectionSchema,
  pineRoleSchema,
  pineSessionSchema,
  pineUserSchema,
} from '../auth-schemas.js';

describe('auth schemas', () => {
  it('parses required Pine Connect roles', () => {
    expect(pineRoleSchema.options).toEqual([
      'end_user',
      'pine_admin',
      'pine_security_admin',
      'pine_readonly_admin',
      'pine_commercial_operator',
      'organization_admin',
      'provider_developer',
    ]);
  });

  it('validates commercial operator Pine Connect sessions', () => {
    const parsed = pineSessionSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000013',
      userId: '018f3a1a-0000-7000-9000-000000000004',
      sessionBinding: 'sha256:masked-commercial-operator-binding',
      roles: ['pine_commercial_operator'],
      createdAt: new Date('2026-05-17T00:00:00.000Z'),
      expiresAt: new Date('2026-05-17T01:00:00.000Z'),
      revokedAt: null,
    });

    expect(parsed.roles).toEqual(['pine_commercial_operator']);
  });

  it('validates organization admin Pine Connect sessions', () => {
    const parsed = pineSessionSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000012',
      userId: '018f3a1a-0000-7000-9000-000000000003',
      sessionBinding: 'sha256:masked-organization-admin-binding',
      roles: ['organization_admin'],
      createdAt: new Date('2026-05-16T00:00:00.000Z'),
      expiresAt: new Date('2026-05-16T01:00:00.000Z'),
      revokedAt: null,
    });

    expect(parsed.roles).toEqual(['organization_admin']);
  });

  it('rejects users without roles', () => {
    expect(() =>
      pineUserSchema.parse({
        id: '018f3a1a-0000-7000-9000-000000000001',
        authProvider: 'keycloak',
        authSubject: 'keycloak-subject',
        email: 'user@example.com',
        displayName: 'Test User',
        roles: [],
        status: 'active',
      }),
    ).toThrow();
  });

  it('validates active Pine Connect sessions', () => {
    const parsed = pineSessionSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000010',
      userId: '018f3a1a-0000-7000-9000-000000000001',
      sessionBinding: 'sha256:masked-session-binding',
      roles: ['end_user'],
      createdAt: new Date('2026-05-06T00:00:00.000Z'),
      expiresAt: new Date('2026-05-06T01:00:00.000Z'),
      revokedAt: null,
    });

    expect(parsed.roles).toEqual(['end_user']);
  });

  it('validates provider developer Pine Connect sessions', () => {
    const parsed = pineSessionSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000011',
      userId: '018f3a1a-0000-7000-9000-000000000002',
      sessionBinding: 'sha256:masked-provider-developer-binding',
      roles: ['provider_developer'],
      createdAt: new Date('2026-05-14T00:00:00.000Z'),
      expiresAt: new Date('2026-05-14T01:00:00.000Z'),
      revokedAt: null,
    });

    expect(parsed.roles).toEqual(['provider_developer']);
  });

  it('rejects sessions without roles', () => {
    expect(() =>
      pineSessionSchema.parse({
        id: '018f3a1a-0000-7000-9000-000000000010',
        userId: '018f3a1a-0000-7000-9000-000000000001',
        sessionBinding: 'sha256:masked-session-binding',
        roles: [],
        createdAt: new Date('2026-05-06T00:00:00.000Z'),
        expiresAt: new Date('2026-05-06T01:00:00.000Z'),
        revokedAt: null,
      }),
    ).toThrow();
  });

  it('validates AI-client connections with nullable external identifiers', () => {
    const parsed = aiClientConnectionSchema.parse({
      id: '018f3a1a-0000-7000-9000-000000000020',
      userId: '018f3a1a-0000-7000-9000-000000000001',
      clientName: 'ChatGPT',
      clientType: 'chatgpt',
      externalClientId: null,
      redirectUri: 'https://chat.openai.com/aip/plugin',
      requestedScopes: ['mcp:tools'],
      grantedScopes: ['mcp:tools'],
      status: 'active',
    });

    expect(parsed.clientType).toBe('chatgpt');
  });

  it('rejects AI-client connections with invalid redirect URIs', () => {
    expect(() =>
      aiClientConnectionSchema.parse({
        id: '018f3a1a-0000-7000-9000-000000000020',
        userId: '018f3a1a-0000-7000-9000-000000000001',
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        externalClientId: null,
        redirectUri: 'not-a-url',
        requestedScopes: ['mcp:tools'],
        grantedScopes: ['mcp:tools'],
        status: 'active',
      }),
    ).toThrow();
  });
});
