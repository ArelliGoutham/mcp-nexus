export interface SarProfile {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly createdAt: Date;
}

export interface SarConnection {
  readonly providerSlug: string;
  readonly mcpServerSlug: string | null;
  readonly environment: string;
  readonly status: string;
  readonly scopes: readonly string[];
  readonly externalAccountRef: string | null;
  readonly connectedAt: Date;
  readonly revokedAt: Date | null;
}

export interface SarToolPermission {
  readonly toolSlug: string;
  readonly providerSlug: string;
  readonly decision: 'allow' | 'deny';
  readonly grantedAt: Date;
}

export type SarPermission = SarToolPermission;

export interface SarAuditEvent {
  readonly eventType: string;
  readonly targetType: string;
  readonly decision: string;
  readonly reason: string;
  readonly environment: string;
  readonly createdAt: Date;
}

export interface SarConsent {
  readonly consentType: string;
  readonly granted: boolean;
  readonly grantedAt: Date | null;
  readonly revokedAt: Date | null;
}

export interface SarInput {
  readonly profile: SarProfile;
  readonly connections: readonly SarConnection[];
  readonly toolPermissions: readonly SarToolPermission[];
  readonly auditEvents: {
    readonly totalCount: number;
    readonly events: readonly SarAuditEvent[];
  };
  readonly consents: readonly SarConsent[];
  readonly generatedAt: Date;
}

export interface SarGdprResponse {
  readonly gdpr: {
    readonly article: string;
    readonly generatedAt: string;
    readonly dataController: string;
    readonly purposeOfProcessing: string[];
    readonly categoriesOfData: string[];
    readonly recipients: string;
    readonly retentionPolicy: {
      readonly accountData: string;
      readonly activityLog: string;
      readonly connectionMetadata: string;
    };
    readonly yourRights: {
      readonly rectification: string;
      readonly erasure: string;
      readonly restriction: string;
      readonly portability: string;
      readonly complaint: string;
    };
  };
  readonly profile: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly roles: string[];
    readonly createdAt: string;
  };
  readonly connectedProviders: Array<{
    readonly providerSlug: string;
    readonly mcpServerSlug: string | null;
    readonly environment: string;
    readonly status: string;
    readonly scopesGranted: string[];
    readonly externalAccountRef: string | null;
    readonly connectedAt: string;
    readonly revokedAt: string | null;
  }>;
  readonly toolPermissions: Array<{
    readonly toolSlug: string;
    readonly providerSlug: string;
    readonly decision: 'allow' | 'deny';
    readonly grantedAt: string;
  }>;
  readonly activityLog: {
    readonly periodCoveredDays: number;
    readonly totalEvents: number;
    readonly events: Array<{
      readonly eventType: string;
      readonly targetType: string;
      readonly decision: string;
      readonly reason: string;
      readonly environment: string;
      readonly occurredAt: string;
    }>;
  };
  readonly consents: Array<{
    readonly consentType: string;
    readonly granted: boolean;
    readonly grantedAt: string | null;
    readonly revokedAt: string | null;
  }>;
}

const ACTIVITY_LOG_PERIOD_DAYS = 90;

export class UserSarAssembler {
  toGdprResponse(input: SarInput): SarGdprResponse {
    return {
      gdpr: {
        article: '15',
        generatedAt: input.generatedAt.toISOString(),
        dataController: 'Pine Connect',
        purposeOfProcessing: [
          'Providing authenticated access to registered MCP tool providers',
          'Maintaining security audit logs for compliance and incident response',
          'Managing OAuth connections between users and third-party providers',
        ],
        categoriesOfData: [
          'Account identity (email, display name)',
          'Provider connection metadata (which services connected, when, with what scopes)',
          'Activity log (tool calls, permission decisions, authentication events)',
          'Tool permission preferences',
        ],
        recipients:
          "No personal data is shared with third parties. Provider connections are made at the user's explicit request.",
        retentionPolicy: {
          accountData: 'Retained for the lifetime of the account',
          activityLog: '90 days rolling window',
          connectionMetadata: 'Retained until connection is revoked, then 30 days',
        },
        yourRights: {
          rectification: 'Contact support to update your account profile',
          erasure: 'Delete your account to remove all personal data',
          restriction:
            'Disconnect individual providers to stop processing for those services',
          portability: 'This response is your portable data export in JSON format',
          complaint:
            'You may lodge a complaint with your national data protection authority',
        },
      },
      profile: {
        id: input.profile.id,
        email: input.profile.email,
        displayName: input.profile.displayName,
        roles: [...input.profile.roles],
        createdAt: input.profile.createdAt.toISOString(),
      },
      connectedProviders: input.connections.map((c) => ({
        providerSlug: c.providerSlug,
        mcpServerSlug: c.mcpServerSlug,
        environment: c.environment,
        status: c.status,
        scopesGranted: [...c.scopes],
        externalAccountRef: c.externalAccountRef,
        connectedAt: c.connectedAt.toISOString(),
        revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      })),
      toolPermissions: input.toolPermissions.map((p) => ({
        toolSlug: p.toolSlug,
        providerSlug: p.providerSlug,
        decision: p.decision,
        grantedAt: p.grantedAt.toISOString(),
      })),
      activityLog: {
        periodCoveredDays: ACTIVITY_LOG_PERIOD_DAYS,
        totalEvents: input.auditEvents.totalCount,
        events: input.auditEvents.events.map((e) => ({
          eventType: e.eventType,
          targetType: e.targetType,
          decision: e.decision,
          reason: e.reason,
          environment: e.environment,
          occurredAt: e.createdAt.toISOString(),
        })),
      },
      consents: input.consents.map((c) => ({
        consentType: c.consentType,
        granted: c.granted,
        grantedAt: c.grantedAt ? c.grantedAt.toISOString() : null,
        revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      })),
    };
  }
}
