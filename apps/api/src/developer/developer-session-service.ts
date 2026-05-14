import {
  pineRoleSchema,
  resolveDeveloperSessionCapabilities,
  type PineRole,
  type ProviderDeveloperMembership,
} from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { CurrentUserDetails } from '../auth/current-user.js';

/**
 * Repository surface required by developer session authorization.
 */
export interface DeveloperMembershipRepository {
  /**
   * Lists active provider memberships for a Pine user.
   */
  listActiveMembershipsForUser(
    userId: string,
  ): Promise<readonly ProviderDeveloperMembership[]>;
}

/**
 * Input for reading the current developer session.
 */
export interface DeveloperSessionInput {
  readonly requestId: string;
  readonly user: CurrentUserDetails;
}

/**
 * Successful developer session response body.
 */
export interface DeveloperSessionResponse {
  readonly authenticated: true;
  readonly user: CurrentUserDetails;
  readonly capabilities: {
    readonly canAccessDeveloperPortal: boolean;
    readonly canManageProviderSubmissions: boolean;
    readonly reason: string;
  };
  readonly memberships: readonly ProviderDeveloperMembership[];
}

/**
 * Developer session denied response.
 */
export interface DeveloperSessionDenied {
  readonly status: 'denied';
  readonly reason: 'provider_developer_role_required' | 'active_provider_membership_required';
}

/**
 * Developer session unavailable response.
 */
export interface DeveloperSessionUnavailable {
  readonly status: 'unavailable';
}

/**
 * Developer session service result.
 */
export type DeveloperSessionResult =
  | { readonly status: 'allowed'; readonly body: DeveloperSessionResponse }
  | DeveloperSessionDenied
  | DeveloperSessionUnavailable;

/**
 * Resolves safe developer session capabilities and provider memberships.
 */
export class DeveloperSessionService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Reads the current developer session and writes safe audit events.
   */
  async readCurrentSession(input: DeveloperSessionInput): Promise<DeveloperSessionResult> {
    const actorRoles = parseKnownRoles(input.user.roles);
    if (!actorRoles.includes('provider_developer')) {
      await this.writeAccessDeniedAudit(input, 'provider_developer_role_required');
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    let memberships: readonly ProviderDeveloperMembership[];
    try {
      memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
    } catch {
      return { status: 'unavailable' };
    }

    const capabilities = resolveDeveloperSessionCapabilities({
      actor: {
        id: input.user.id,
        roles: actorRoles,
      },
      memberships,
    });

    if (!capabilities.canAccessDeveloperPortal) {
      const deniedReason =
        capabilities.reason === 'active_provider_membership'
          ? 'active_provider_membership_required'
          : capabilities.reason;
      await this.writeAccessDeniedAudit(input, deniedReason);
      return { status: 'denied', reason: deniedReason };
    }

    const safeMemberships = memberships.map(toSafeMembership);
    await this.options.auditWriter.write({
      eventType: 'developer.session_accessed',
      actorUserId: input.user.id,
      targetType: 'developer_session',
      targetId: input.user.id,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'active_provider_membership',
      metadata: {
        decision: 'allow',
        reason: 'active_provider_membership',
        membershipIds: safeMemberships.map((membership) => membership.id),
        providerIds: safeMemberships.map((membership) => membership.providerId),
      },
    });

    return {
      status: 'allowed',
      body: {
        authenticated: true,
        user: input.user,
        capabilities,
        memberships: safeMemberships,
      },
    };
  }

  private async writeAccessDeniedAudit(
    input: DeveloperSessionInput,
    reason: DeveloperSessionDenied['reason'],
  ): Promise<void> {
    await this.options.auditWriter.write({
      eventType: 'developer.access_denied',
      actorUserId: input.user.id,
      targetType: 'developer_session',
      targetId: input.user.id,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason,
      metadata: {
        decision: 'deny',
        reason,
      },
    });
  }
}

function parseKnownRoles(roles: readonly string[]): readonly PineRole[] {
  return roles.filter((role): role is PineRole => pineRoleSchema.safeParse(role).success);
}

function toSafeMembership(
  membership: ProviderDeveloperMembership,
): ProviderDeveloperMembership {
  return {
    id: membership.id,
    providerId: membership.providerId,
    providerSlug: membership.providerSlug,
    providerDisplayName: membership.providerDisplayName,
    userId: membership.userId,
    userSubject: membership.userSubject,
    userEmail: membership.userEmail,
    displayName: membership.displayName,
    membershipRole: membership.membershipRole,
    status: membership.status,
  };
}
