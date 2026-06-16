import type { AuditEventWriter } from '@pine-connect/audit';
import { randomUUID } from 'node:crypto';
import type {
  AuthRepository,
  CreateAiClientConnectionInput,
  PineIdentityProvider,
} from './auth-ports.js';
import {
  aiClientConnectionInputSchema,
  authEnvironmentSchema,
  type AiClientConnection,
  type AiClientConnectionInput,
  type AuthenticatedIdentity,
  type AuthEnvironment,
  type PineSession,
  type PineSessionWithUser,
  type PineUser,
} from './auth-schemas.js';
import type { LocalDevAuthAdapter } from './local-dev-auth-adapter.js';
import { createSessionBinding, type SessionCodec } from './session-codec.js';

const invalidSessionMessage = 'Invalid Pine Connect session';
const localDevAuthUnavailableMessage = 'Local dev-auth is available only in the local environment.';

/**
 * Clock function injected into auth services for deterministic tests.
 */
export type AuthClock = () => Date;

/**
 * Dependencies required by PineAuthService.
 */
export interface PineAuthServiceOptions {
  /** Repository used for users, sessions, and AI-client connection state. */
  readonly repository: AuthRepository;
  /** Audit writer used for masked auth security events. */
  readonly auditWriter: AuditEventWriter;
  /** Codec used to sign and verify session cookie values. */
  readonly sessionCodec: SessionCodec;
  /** Local deterministic identity adapter. */
  readonly localDevAuthAdapter: LocalDevAuthAdapter & PineIdentityProvider;
  /** Clock used for repository session timestamps. */
  readonly now: AuthClock;
  /** Session lifetime in seconds. */
  readonly sessionTtlSeconds: number;
}

/**
 * Input for continuing as the deterministic local user.
 */
export interface ContinueAsLocalUserInput {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: AuthEnvironment;
  /** Optional AI-client connection details to record during sign-in. */
  readonly aiClient?: AiClientConnectionInput;
}

/**
 * Input for continuing auth after any trusted Pine Connect identity provider returns an identity.
 */
export interface ContinueWithIdentityInput {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: AuthEnvironment;
  /** Trusted identity returned by a local or external identity provider. */
  readonly identity: AuthenticatedIdentity;
  /** Audit reason that explains which auth path created the session. */
  readonly reason: 'identity_provider_auth' | 'local_dev_auth';
  /** Optional AI-client connection details to record during sign-in. */
  readonly aiClient?: AiClientConnectionInput;
}

/**
 * Result returned after a successful auth continuation.
 */
export interface ContinueAsLocalUserResult {
  /** Safe Pine Connect user returned to callers. */
  readonly user: PineUser;
  /** Server-side session record created for the user. */
  readonly session: PineSession;
  /** AI-client connection created or refreshed during sign-in, when requested. */
  readonly aiClientConnection: AiClientConnection | null;
  /** Signed session cookie value for the caller to set. */
  readonly sessionCookieValue: string;
}

/**
 * Input for resolving a Pine Connect session cookie value.
 */
export interface ResolveSessionInput {
  /** Request correlation ID for audit events. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: AuthEnvironment;
  /** Signed session cookie value to resolve. */
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Input for logging out a Pine Connect session.
 */
export type LogoutInput = ResolveSessionInput;

/**
 * Application service for Pine Connect auth orchestration.
 */
export class PineAuthService {
  private readonly repository: AuthRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly sessionCodec: SessionCodec;
  private readonly localDevAuthAdapter: LocalDevAuthAdapter & PineIdentityProvider;
  private readonly now: AuthClock;
  private readonly sessionTtlSeconds: number;

  /**
   * Creates a Pine Connect auth service with injected persistence, audit, and codec ports.
   */
  constructor(options: PineAuthServiceOptions) {
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.sessionCodec = options.sessionCodec;
    this.localDevAuthAdapter = options.localDevAuthAdapter;
    this.now = options.now;
    this.sessionTtlSeconds = options.sessionTtlSeconds;
  }

  /**
   * Authenticates the deterministic local user, creates a session, and records audit events.
   */
  async continueAsLocalUser(input: ContinueAsLocalUserInput): Promise<ContinueAsLocalUserResult> {
    const environment = authEnvironmentSchema.parse(input.environment);
    if (environment !== 'local') {
      await this.writeSessionRejectedAudit({
        requestId: input.requestId,
        environment,
        reason: 'local_dev_auth_not_available',
        actorUserId: null,
        targetId: null,
        targetType: 'pine_user',
      });
      throw new Error(localDevAuthUnavailableMessage);
    }

    const identity = await this.localDevAuthAdapter.authenticateLocalUser();
    return this.continueWithIdentity({
      requestId: input.requestId,
      environment,
      identity,
      reason: 'local_dev_auth',
      ...(input.aiClient ? { aiClient: input.aiClient } : {}),
    });
  }

  /**
   * Creates or refreshes a Pine user, creates a server session, and records safe audit events.
   */
  async continueWithIdentity(input: ContinueWithIdentityInput): Promise<ContinueAsLocalUserResult> {
    const environment = authEnvironmentSchema.parse(input.environment);
    const user = await this.repository.upsertUser(input.identity);
    await this.repository.upsertDefaultConsent(user.id);
    if (user.status !== 'active') {
      await this.writeSessionRejectedAudit({
        requestId: input.requestId,
        environment,
        reason: 'user_disabled',
        actorUserId: user.id,
        targetId: user.id,
        targetType: 'pine_user',
      });
      throw new Error(invalidSessionMessage);
    }
    const createdAt = this.now();
    const expiresAt = normalizeToWholeSecond(
      new Date(createdAt.getTime() + this.sessionTtlSeconds * 1000),
    );
    const sessionTokenId = randomUUID();
    const session = await this.repository.createSession({
      userId: user.id,
      sessionBinding: createSessionBinding(sessionTokenId),
      roles: user.roles,
      createdAt,
      expiresAt,
    });
    const sessionCookieValue = await this.sessionCodec.sign({
      sessionId: session.id,
      sessionTokenId,
      userId: user.id,
      roles: session.roles,
      expiresAt,
    });
    const aiClientConnection = input.aiClient
      ? await this.recordAiClientConnection(user.id, input.aiClient)
      : null;

    await this.auditWriter.write({
      eventType: 'auth.login_succeeded',
      actorUserId: user.id,
      targetType: 'pine_user',
      targetId: user.id,
      requestId: input.requestId,
      environment,
      decision: 'allow',
      reason: input.reason,
      metadata: {
        provider: input.identity.authProvider,
        roles: user.roles,
      },
    });

    if (aiClientConnection) {
      await this.auditWriter.write({
        eventType: 'auth.ai_client_connection_recorded',
        actorUserId: user.id,
        targetType: 'ai_client_connection',
        targetId: aiClientConnection.id,
        requestId: input.requestId,
        environment,
        decision: 'allow',
        reason: 'ai_client_connection_recorded',
        metadata: {
          clientName: aiClientConnection.clientName,
          clientType: aiClientConnection.clientType,
          requestedScopes: aiClientConnection.requestedScopes,
          grantedScopes: aiClientConnection.grantedScopes,
        },
      });
    }

    return {
      user,
      session,
      aiClientConnection,
      sessionCookieValue,
    };
  }

  /**
   * Verifies a session cookie, loads the repository session, and rejects unsafe states.
   */
  async resolveSession(input: ResolveSessionInput): Promise<PineSessionWithUser> {
    const environment = authEnvironmentSchema.parse(input.environment);

    if (!input.sessionCookieValue) {
      await this.writeSessionRejectedAudit({
        requestId: input.requestId,
        environment,
        reason: 'missing_session',
        actorUserId: null,
        targetId: null,
        targetType: 'pine_session',
      });
      throw new Error(invalidSessionMessage);
    }

    let claims: Awaited<ReturnType<SessionCodec['verify']>>;
    try {
      claims = await this.sessionCodec.verify(input.sessionCookieValue, {
        currentDate: this.now(),
      });
    } catch {
      await this.writeSessionRejectedAudit({
        requestId: input.requestId,
        environment,
        reason: 'invalid_session',
        actorUserId: null,
        targetId: null,
        targetType: 'pine_session',
      });
      throw new Error(invalidSessionMessage);
    }

    const session = await this.repository.findSessionById(claims.sessionId);
    const reject = async (reason: string, actorUserId: string | null = claims.userId): Promise<never> => {
      await this.writeSessionRejectedAudit({
        requestId: input.requestId,
        environment,
        reason,
        actorUserId,
        targetId: claims.sessionId,
        targetType: 'pine_session',
      });
      throw new Error(invalidSessionMessage);
    };

    if (!session) {
      return reject('session_not_found');
    }
    if (session.userId !== claims.userId) {
      await reject('session_user_mismatch');
    }
    if (session.revokedAt) {
      await reject('session_revoked');
    }
    if (session.sessionBinding !== claims.sessionBinding) {
      await reject('session_binding_mismatch');
    }
    if (session.expiresAt.getTime() !== claims.expiresAt.getTime()) {
      await reject('session_expiry_mismatch');
    }
    if (session.expiresAt.getTime() <= this.now().getTime()) {
      await reject('session_expired');
    }
    if (session.user.status !== 'active') {
      await reject('user_disabled');
    }

    return session;
  }

  /**
   * Revokes a Pine Connect session and writes a logout audit event.
   */
  async logout(input: LogoutInput): Promise<void> {
    const session = await this.resolveSession(input);
    await this.repository.revokeSession(session.id);
    await this.auditWriter.write({
      eventType: 'auth.logout_succeeded',
      actorUserId: session.user.id,
      targetType: 'pine_session',
      targetId: session.id,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reason: 'session_revoked',
      metadata: {
        userId: session.user.id,
      },
    });
  }

  private async recordAiClientConnection(
    userId: string,
    input: AiClientConnectionInput,
  ): Promise<AiClientConnection> {
    const parsed = aiClientConnectionInputSchema.parse(input);
    const repositoryInput: CreateAiClientConnectionInput = {
      userId,
      clientName: parsed.clientName,
      clientType: parsed.clientType,
      externalClientId: parsed.externalClientId ?? null,
      redirectUri: parsed.redirectUri ?? null,
      requestedScopes: parsed.requestedScopes,
      grantedScopes: parsed.requestedScopes,
      status: 'active',
    };
    return this.repository.createOrUpdateAiClientConnection(repositoryInput);
  }

  private async writeSessionRejectedAudit(input: {
    readonly requestId: string;
    readonly environment: AuthEnvironment;
    readonly reason: string;
    readonly actorUserId: string | null;
    readonly targetId: string | null;
    readonly targetType: string;
  }): Promise<void> {
    await this.auditWriter.write({
      eventType: 'auth.session_rejected',
      actorUserId: input.actorUserId,
      targetType: input.targetType,
      targetId: input.targetId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: {
        rejectionReason: input.reason,
      },
    });
  }
}

const normalizeToWholeSecond = (date: Date): Date =>
  new Date(Math.floor(date.getTime() / 1000) * 1000);
