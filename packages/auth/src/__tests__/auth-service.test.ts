import { auditEventSchema, type AuditEvent, type AuditEventWriter } from '@pine-connect/audit';
import { describe, expect, it } from 'vitest';
import { PineAuthService } from '../auth-service.js';
import type {
  AuthRepository,
  CreateAiClientConnectionInput,
  CreateSessionInput,
  UpsertUserInput,
} from '../auth-ports.js';
import type { AiClientConnection, PineSession, PineSessionWithUser, PineUser } from '../auth-schemas.js';
import { LocalDevAuthAdapter } from '../local-dev-auth-adapter.js';
import { JoseSessionCodec } from '../session-codec.js';

class InMemoryAuthRepository implements AuthRepository {
  readonly users = new Map<string, PineUser>();
  readonly sessions = new Map<string, PineSession>();
  readonly aiClientConnections: AiClientConnection[] = [];

  upsertUser(input: UpsertUserInput): Promise<PineUser> {
    const existing = [...this.users.values()].find(
      (user) =>
        user.authProvider === input.authProvider && user.authSubject === input.authSubject,
    );
    const user: PineUser = {
      id: existing?.id ?? '018f3a1a-0000-7000-9000-000000000001',
      ...input,
    };
    this.users.set(user.id, user);
    return Promise.resolve(user);
  }

  createSession(input: CreateSessionInput): Promise<PineSession> {
    const session: PineSession = {
      id: '018f3a1a-0000-7000-9000-000000000010',
      revokedAt: null,
      userId: input.userId,
      sessionBinding: input.sessionBinding,
      roles: [...input.roles],
      createdAt: input.createdAt,
      expiresAt: input.expiresAt,
    };
    this.sessions.set(session.id, session);
    return Promise.resolve(session);
  }

  revokeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.sessions.set(sessionId, { ...session, revokedAt: new Date('2026-05-06T00:30:00.000Z') });
    }
    return Promise.resolve();
  }

  createOrUpdateAiClientConnection(
    input: CreateAiClientConnectionInput,
  ): Promise<AiClientConnection> {
    const connection: AiClientConnection = {
      id: '018f3a1a-0000-7000-9000-000000000020',
      userId: input.userId,
      clientName: input.clientName,
      clientType: input.clientType,
      externalClientId: input.externalClientId,
      redirectUri: input.redirectUri,
      requestedScopes: [...input.requestedScopes],
      grantedScopes: [...input.grantedScopes],
      status: input.status,
    };
    this.aiClientConnections.push(connection);
    return Promise.resolve(connection);
  }

  findSessionById(sessionId: string): Promise<PineSessionWithUser | null> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return Promise.resolve(null);
    }
    const user = this.users.get(session.userId);
    if (!user) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ ...session, user });
  }

  upsertDefaultConsent(_userId: string): Promise<void> {
    return Promise.resolve();
  }

  findUserConsents(_userId: string): Promise<ReadonlyArray<{
    readonly consentType: string;
    readonly granted: boolean;
    readonly grantedAt: Date | null;
    readonly revokedAt: Date | null;
  }>> {
    return Promise.resolve([]);
  }
}

class InMemoryAuditWriter implements AuditEventWriter {
  readonly events: AuditEvent[] = [];

  write(event: AuditEvent): Promise<void> {
    this.events.push(auditEventSchema.parse(event));
    return Promise.resolve();
  }
}

class DisabledUserRepository extends InMemoryAuthRepository {
  override upsertUser(input: UpsertUserInput): Promise<PineUser> {
    const user: PineUser = {
      id: '018f3a1a-0000-7000-9000-000000000001',
      ...input,
      status: 'disabled',
    };
    this.users.set(user.id, user);
    return Promise.resolve(user);
  }
}

const createService = (
  repository = new InMemoryAuthRepository(),
  auditWriter = new InMemoryAuditWriter(),
  now = () => new Date('2026-05-06T00:00:00.000Z'),
) => ({
  repository,
  auditWriter,
  service: new PineAuthService({
    repository,
    auditWriter,
    sessionCodec: new JoseSessionCodec('a'.repeat(64)),
    localDevAuthAdapter: new LocalDevAuthAdapter(),
    now,
    sessionTtlSeconds: 3600,
  }),
});

describe('PineAuthService', () => {
  it('creates local user session and AI-client connection', async () => {
    const repository = new InMemoryAuthRepository();
    const auditWriter = new InMemoryAuditWriter();
    const service = new PineAuthService({
      repository,
      auditWriter,
      sessionCodec: new JoseSessionCodec('a'.repeat(64)),
      localDevAuthAdapter: new LocalDevAuthAdapter(),
      now: () => new Date('2026-05-06T00:00:00.000Z'),
      sessionTtlSeconds: 3600,
    });

    const result = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
      aiClient: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools'],
      },
    });

    expect(result.user.email).toBe('local-user@pineconnect.local');
    expect(result.sessionCookieValue).toMatch(/\./u);
    expect(repository.aiClientConnections).toHaveLength(1);
    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.login_succeeded',
    );
  });

  it('continues with a Keycloak identity and writes safe auth audit events', async () => {
    const repository = new InMemoryAuthRepository();
    const auditWriter = new InMemoryAuditWriter();
    const { service } = createService(repository, auditWriter);

    const result = await service.continueWithIdentity({
      requestId: 'req-keycloak-login',
      environment: 'local',
      identity: {
        authProvider: 'keycloak',
        authSubject: 'kc-user-123',
        email: 'keycloak-user@example.com',
        displayName: 'Keycloak User',
        roles: ['end_user'],
        status: 'active',
      },
      reason: 'identity_provider_auth',
      aiClient: {
        clientName: 'ChatGPT',
        clientType: 'chatgpt',
        externalClientId: null,
        redirectUri: 'https://chat.openai.com/aip/plugin',
        requestedScopes: ['mcp:tools.read'],
      },
    });

    expect(result.user.authProvider).toBe('keycloak');
    expect(result.sessionCookieValue).toMatch(/\./u);
    expect(repository.aiClientConnections).toHaveLength(1);
    const loginEvent = auditWriter.events.find(
      (event) => event.eventType === 'auth.login_succeeded',
    );
    expect(loginEvent).toMatchObject({
      actorUserId: result.user.id,
      reason: 'identity_provider_auth',
      metadata: {
        provider: 'keycloak',
      },
    });
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'auth.ai_client_connection_recorded',
        decision: 'allow',
      }),
    );
    expect(JSON.stringify(auditWriter.events)).not.toMatch(
      /signed-session|cookie|secret|jwt|authorization|raw-code|access_token|refresh_token/iu,
    );
  });

  it('continues local dev-auth through the shared identity path', async () => {
    const repository = new InMemoryAuthRepository();
    const auditWriter = new InMemoryAuditWriter();
    const { service } = createService(repository, auditWriter);

    const result = await service.continueAsLocalUser({
      requestId: 'req-local-shared-path',
      environment: 'local',
    });

    expect(result.user.authProvider).toBe('dev');
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'auth.login_succeeded',
        reason: 'local_dev_auth',
      }),
    );
  });

  it('rejects disabled users during Keycloak sign-in before creating a session', async () => {
    const repository = new DisabledUserRepository();
    const auditWriter = new InMemoryAuditWriter();
    const { service } = createService(repository, auditWriter);

    await expect(
      service.continueWithIdentity({
        requestId: 'req-disabled-keycloak',
        environment: 'local',
        identity: {
          authProvider: 'keycloak',
          authSubject: 'kc-disabled',
          email: 'disabled@example.com',
          displayName: 'Disabled User',
          roles: ['end_user'],
          status: 'active',
        },
        reason: 'identity_provider_auth',
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(repository.sessions).toHaveLength(0);
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'auth.session_rejected',
        reason: 'user_disabled',
        decision: 'deny',
      }),
    );
  });

  it('rejects disabled users during local sign-in before creating a session', async () => {
    const repository = new DisabledUserRepository();
    const auditWriter = new InMemoryAuditWriter();
    const { service } = createService(repository, auditWriter);

    await expect(
      service.continueAsLocalUser({
        requestId: 'req-disabled',
        environment: 'local',
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(repository.sessions).toHaveLength(0);
    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
    expect(auditWriter.events.map((event) => event.eventType)).not.toContain(
      'auth.login_succeeded',
    );
    expect(JSON.stringify(auditWriter.events)).not.toMatch(
      /token|cookie|secret|jwt|authorization|code/iu,
    );
  });

  it.each(['prod', 'dev', 'uat'] as const)(
    'rejects local dev-auth in %s before creating user, session, or login audit',
    async (environment) => {
      const repository = new InMemoryAuthRepository();
      const auditWriter = new InMemoryAuditWriter();
      const { service } = createService(repository, auditWriter);

      await expect(
        service.continueAsLocalUser({
          requestId: `req-local-auth-${environment}`,
          environment,
        }),
      ).rejects.toThrow('Local dev-auth is available only in the local environment.');

      expect(repository.users).toHaveLength(0);
      expect(repository.sessions).toHaveLength(0);
      expect(repository.aiClientConnections).toHaveLength(0);
      expect(auditWriter.events.map((event) => event.eventType)).toContain(
        'auth.session_rejected',
      );
      expect(auditWriter.events.map((event) => event.eventType)).not.toContain(
        'auth.login_succeeded',
      );
      expect(JSON.stringify(auditWriter.events)).not.toMatch(
        /token|cookie|secret|jwt|authorization|code/iu,
      );
    },
  );

  it('signs the session token with the repository session expiry', async () => {
    const { service } = createService();

    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });
    const parsed = await new JoseSessionCodec('a'.repeat(64)).verify(
      signIn.sessionCookieValue,
      { currentDate: new Date('2026-05-06T00:00:00.000Z') },
    );

    expect(parsed.expiresAt).toEqual(signIn.session.expiresAt);
  });

  it('normalizes persisted and signed session expiry to whole-second precision', async () => {
    const { service } = createService(
      new InMemoryAuthRepository(),
      new InMemoryAuditWriter(),
      () => new Date('2026-05-06T00:00:00.123Z'),
    );

    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });
    const parsed = await new JoseSessionCodec('a'.repeat(64)).verify(
      signIn.sessionCookieValue,
      { currentDate: new Date('2026-05-06T00:00:00.123Z') },
    );

    expect(signIn.session.expiresAt.toISOString()).toBe('2026-05-06T01:00:00.000Z');
    expect(parsed.expiresAt).toEqual(signIn.session.expiresAt);
  });

  it('does not write sensitive audit metadata during local sign-in', async () => {
    const { auditWriter, service } = createService();

    await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });

    expect(JSON.stringify(auditWriter.events)).not.toMatch(
      /token|cookie|secret|jwt|authorization|code/iu,
    );
  });

  it('resolves a valid session', async () => {
    const { service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });

    const resolved = await service.resolveSession({
      requestId: 'req-456',
      environment: 'local',
      sessionCookieValue: signIn.sessionCookieValue,
    });

    expect(resolved.user.email).toBe('local-user@pineconnect.local');
  });

  it('rejects sessions when the stored binding no longer matches token claims', async () => {
    const { auditWriter, repository, service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });
    const session = repository.sessions.get(signIn.session.id);
    if (!session) {
      throw new Error('Expected test session to exist.');
    }
    repository.sessions.set(signIn.session.id, {
      ...session,
      sessionBinding: 'sha256:tampered-session-binding',
    });

    await expect(
      service.resolveSession({
        requestId: 'req-binding',
        environment: 'local',
        sessionCookieValue: signIn.sessionCookieValue,
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
  });

  it('rejects sessions when the stored expiry no longer matches token claims', async () => {
    const { auditWriter, repository, service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });
    const session = repository.sessions.get(signIn.session.id);
    if (!session) {
      throw new Error('Expected test session to exist.');
    }
    repository.sessions.set(signIn.session.id, {
      ...session,
      expiresAt: new Date('2026-05-06T02:00:00.000Z'),
    });

    await expect(
      service.resolveSession({
        requestId: 'req-expiry-mismatch',
        environment: 'local',
        sessionCookieValue: signIn.sessionCookieValue,
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
  });

  it('rejects missing sessions with an audit event', async () => {
    const { auditWriter, service } = createService();

    await expect(
      service.resolveSession({
        requestId: 'req-456',
        environment: 'local',
        sessionCookieValue: null,
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
  });

  it('rejects expired repository sessions with an audit event', async () => {
    const { auditWriter, repository, service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });
    const session = repository.sessions.get(signIn.session.id);
    if (!session) {
      throw new Error('Expected test session to exist.');
    }
    repository.sessions.set(signIn.session.id, {
      ...session,
      expiresAt: new Date('2026-05-05T23:59:59.000Z'),
    });

    await expect(
      service.resolveSession({
        requestId: 'req-expired',
        environment: 'local',
        sessionCookieValue: signIn.sessionCookieValue,
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
  });

  it('logs out by revoking the session and writing an audit event', async () => {
    const { auditWriter, repository, service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });

    await service.logout({
      requestId: 'req-logout',
      environment: 'local',
      sessionCookieValue: signIn.sessionCookieValue,
    });

    expect(repository.sessions.get('018f3a1a-0000-7000-9000-000000000010')?.revokedAt).toBeInstanceOf(
      Date,
    );
    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.logout_succeeded',
    );
  });

  it('rejects revoked repository sessions with an audit event', async () => {
    const { auditWriter, service } = createService();
    const signIn = await service.continueAsLocalUser({
      requestId: 'req-123',
      environment: 'local',
    });

    await service.logout({
      requestId: 'req-logout',
      environment: 'local',
      sessionCookieValue: signIn.sessionCookieValue,
    });

    await expect(
      service.resolveSession({
        requestId: 'req-revoked',
        environment: 'local',
        sessionCookieValue: signIn.sessionCookieValue,
      }),
    ).rejects.toThrow('Invalid Pine Connect session');

    expect(auditWriter.events.map((event) => event.eventType)).toContain(
      'auth.session_rejected',
    );
  });
});
