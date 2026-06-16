import type { SarAuditEvent, SarConnection, SarConsent, SarPermission, SarProfile } from './user-sar-assembler.js';

const ACTIVITY_LOG_DAYS = 90;
const ACTIVITY_LOG_LIMIT = 500;

export interface UserSarDeps {
  readonly userRepo: {
    findById(userId: string): Promise<{
      id: string;
      email: string;
      displayName: string;
      roles: string[];
      createdAt: Date;
    } | null>;
  };
  readonly connectionRepo: {
    findByUserId(userId: string): Promise<ReadonlyArray<{
      providerSlug: string;
      mcpServerSlug: string | null;
      environment: string;
      status: string;
      scopes: string[];
      externalAccountRef: string | null;
      connectedAt: Date;
      revokedAt: Date | null;
    }>>;
  };
  readonly auditReader: {
    listUserAuditEventsForSar(input: {
      actorUserId: string;
      createdAfter: Date;
      limit: number;
    }): Promise<{
      events: ReadonlyArray<{
        event_type: string;
        target_type: string;
        decision: string;
        reason: string;
        environment: string;
        created_at: Date;
      }>;
      total: number;
    }>;
  };
  readonly permissionRepo: {
    findByUserId(userId: string): Promise<ReadonlyArray<{
      toolSlug: string;
      providerSlug: string;
      decision: 'allow' | 'deny';
      grantedAt: Date;
    }>>;
  };
  readonly consentRepo: {
    findUserConsents(userId: string): Promise<ReadonlyArray<{
      readonly consentType: string;
      readonly granted: boolean;
      readonly grantedAt: Date | null;
      readonly revokedAt: Date | null;
    }>>;
  };
}

export interface UserSarInput {
  readonly userId: string;
  readonly requestId: string;
  readonly environment: string;
}

export type UserSarResult =
  | {
      readonly ok: true;
      readonly profile: SarProfile;
      readonly connections: SarConnection[];
      readonly toolPermissions: SarPermission[];
      readonly auditEvents: { readonly totalCount: number; readonly events: SarAuditEvent[] };
      readonly consents: ReadonlyArray<SarConsent>;
    }
  | { readonly ok: false; readonly error: 'user_not_found' };

export class UserSarService {
  constructor(private readonly deps: UserSarDeps) {}

  async assembleUserData(input: UserSarInput): Promise<UserSarResult> {
    const createdAfter = new Date(Date.now() - ACTIVITY_LOG_DAYS * 24 * 60 * 60 * 1000);

    const [user, connections, auditResult, permissions, consents] = await Promise.all([
      this.deps.userRepo.findById(input.userId),
      this.deps.connectionRepo.findByUserId(input.userId),
      this.deps.auditReader.listUserAuditEventsForSar({
        actorUserId: input.userId,
        createdAfter,
        limit: ACTIVITY_LOG_LIMIT,
      }),
      this.deps.permissionRepo.findByUserId(input.userId),
      this.deps.consentRepo.findUserConsents(input.userId),
    ]);

    if (user === null) {
      return { ok: false, error: 'user_not_found' };
    }

    return {
      ok: true,
      profile: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        roles: user.roles,
        createdAt: user.createdAt,
      },
      connections: connections.map((c) => ({
        providerSlug: c.providerSlug,
        mcpServerSlug: c.mcpServerSlug,
        environment: c.environment,
        status: c.status,
        scopes: c.scopes,
        externalAccountRef: c.externalAccountRef,
        connectedAt: c.connectedAt,
        revokedAt: c.revokedAt,
      })),
      toolPermissions: permissions.map((p) => ({
        toolSlug: p.toolSlug,
        providerSlug: p.providerSlug,
        decision: p.decision,
        grantedAt: p.grantedAt,
      })),
      auditEvents: {
        totalCount: auditResult.total,
        events: auditResult.events.map((e) => ({
          eventType: e.event_type,
          targetType: e.target_type,
          decision: e.decision,
          reason: e.reason,
          environment: e.environment,
          createdAt: e.created_at,
        })),
      },
      consents: consents.map((c) => ({
        consentType: c.consentType,
        granted: c.granted,
        grantedAt: c.grantedAt,
        revokedAt: c.revokedAt,
      })),
    };
  }
}
