import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import {
  maskAuditProviderId,
  providerAnalyticsReportSchema,
  type AuditEventWriter,
  type ProviderAnalyticsReport,
  type ProviderAnalyticsSummary,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { GetProviderAnalyticsSummaryInput } from '@pine-connect/db';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';

type ProviderAnalyticsEnvironment = GetProviderAnalyticsSummaryInput['environment'];
type ProviderAnalyticsBucket = GetProviderAnalyticsSummaryInput['bucket'];

/**
 * Repository surface required by developer provider analytics APIs.
 */
export interface DeveloperProviderAnalyticsRepository {
  /**
   * Returns safe aggregate analytics for one provider and bounded window.
   */
  getProviderAnalyticsSummary(
    input: GetProviderAnalyticsSummaryInput,
  ): Promise<ProviderAnalyticsSummary>;
}

/**
 * Validates provider analytics route params.
 */
export const developerProviderAnalyticsParamsSchema = z
  .object({
    providerId: z.string().uuid(),
  })
  .strict();

/**
 * Validates provider analytics query filters before service-level clamping.
 */
export const developerProviderAnalyticsQuerySchema = z
  .object({
    environment: z.enum(['local', 'dev', 'uat', 'prod']).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    bucket: z.enum(['hour', 'day']).optional(),
  })
  .strict();

export type DeveloperProviderAnalyticsQuery = z.infer<
  typeof developerProviderAnalyticsQuerySchema
>;

/**
 * Developer provider analytics service result.
 */
export type DeveloperProviderAnalyticsResult =
  | { readonly status: 'allowed'; readonly summary: ProviderAnalyticsSummary }
  | { readonly status: 'report'; readonly report: ProviderAnalyticsReport }
  | {
      readonly status: 'denied';
      readonly reason:
        | 'provider_developer_role_required'
        | 'active_provider_membership_required'
        | 'provider_membership_required';
    }
  | { readonly status: 'invalid_environment' }
  | { readonly status: 'export_disabled'; readonly reason: 'provider_analytics_export_disabled' }
  | { readonly status: 'unavailable' };

type ProviderAnalyticsDeniedReason = Extract<
  DeveloperProviderAnalyticsResult,
  { readonly status: 'denied' }
>['reason'];

type AnalyticsAccess =
  | {
      readonly status: 'allowed';
      readonly membership: ProviderDeveloperMembership;
      readonly window: BoundedAnalyticsWindow;
    }
  | Extract<
      DeveloperProviderAnalyticsResult,
      { readonly status: 'denied' | 'invalid_environment' | 'unavailable' }
    >;

interface BoundedAnalyticsWindow {
  readonly environment: ProviderAnalyticsEnvironment;
  readonly from: Date;
  readonly to: Date;
  readonly bucket: ProviderAnalyticsBucket;
  readonly retentionDays: number;
  readonly smallCountThreshold: number;
  readonly windowDays: number;
}

/**
 * Handles provider-owned aggregate analytics access and report export.
 */
export class DeveloperProviderAnalyticsService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment' | 'providerAnalytics'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly providerAnalyticsRepository: DeveloperProviderAnalyticsRepository;
      readonly auditWriter: AuditEventWriter;
      readonly now?: () => Date;
    },
  ) {}

  /**
   * Reads a safe aggregate analytics summary for an owned provider.
   */
  async readSummary(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly providerId: string;
    readonly query: DeveloperProviderAnalyticsQuery;
  }): Promise<DeveloperProviderAnalyticsResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    try {
      const summary = await this.options.providerAnalyticsRepository.getProviderAnalyticsSummary(
        this.toRepositoryInput(input.providerId, access.window),
      );
      await this.writeAudit({
        input,
        providerSlug: access.membership.providerSlug,
        window: access.window,
        eventType: 'developer.provider_analytics_accessed',
        decision: 'allow',
        reason: 'provider_analytics_accessed',
        reasonCode: 'provider_analytics_access_granted',
      });
      return { status: 'allowed', summary };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Exports a safe aggregate analytics report for an owned provider when enabled.
   */
  async readReport(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly providerId: string;
    readonly query: DeveloperProviderAnalyticsQuery;
  }): Promise<DeveloperProviderAnalyticsResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    if (!this.options.config.providerAnalytics.exportEnabled) {
      try {
        await this.writeAudit({
          input,
          providerSlug: access.membership.providerSlug,
          window: access.window,
          eventType: 'developer.provider_analytics_exported',
          decision: 'deny',
          reason: 'provider_analytics_export_disabled',
          reasonCode: 'provider_analytics_export_disabled',
          reportKind: 'provider_analytics_summary',
        });
      } catch {
        return { status: 'unavailable' };
      }
      return {
        status: 'export_disabled',
        reason: 'provider_analytics_export_disabled',
      };
    }

    try {
      const summary = await this.options.providerAnalyticsRepository.getProviderAnalyticsSummary(
        this.toRepositoryInput(input.providerId, access.window),
      );
      const report = providerAnalyticsReportSchema.parse({
        ...summary,
        report: {
          kind: 'provider_analytics_summary',
          format: 'json',
          generatedBy: 'provider_developer',
          containsUserLevelData: false,
          containsRawPayloads: false,
          containsSecrets: false,
        },
      });
      await this.writeAudit({
        input,
        providerSlug: access.membership.providerSlug,
        window: access.window,
        eventType: 'developer.provider_analytics_exported',
        decision: 'allow',
        reason: 'provider_analytics_exported',
        reasonCode: 'provider_analytics_export_granted',
        reportKind: 'provider_analytics_summary',
      });
      return { status: 'report', report };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly providerId: string;
    readonly query: DeveloperProviderAnalyticsQuery;
  }): Promise<AnalyticsAccess> {
    const auditWindow = this.resolveAuditWindow(input.query);

    if (!input.user.roles.includes('provider_developer')) {
      return this.denyAccess(input, auditWindow, 'provider_developer_role_required');
    }

    const window = this.resolveWindow(input.query);
    if (window === null) {
      try {
        await this.writeDeniedAccessAudit(
          input,
          auditWindow,
          'provider_analytics_environment_mismatch',
        );
        return { status: 'invalid_environment' };
      } catch {
        return { status: 'unavailable' };
      }
    }

    try {
      const memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
      if (memberships.length === 0) {
        return this.denyAccess(input, window, 'active_provider_membership_required');
      }

      const membership = memberships.find(
        (candidate) =>
          candidate.providerId === input.providerId && candidate.status === 'active',
      );

      if (!membership) {
        return this.denyAccess(input, window, 'provider_membership_required');
      }

      return { status: 'allowed', membership, window };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private resolveAuditWindow(query: DeveloperProviderAnalyticsQuery): BoundedAnalyticsWindow {
    return this.resolveBoundedWindow(query);
  }

  private resolveWindow(query: DeveloperProviderAnalyticsQuery): BoundedAnalyticsWindow | null {
    const environment = query.environment ?? this.options.config.environment;
    if (environment !== this.options.config.environment) {
      return null;
    }

    return this.resolveBoundedWindow(query);
  }

  private resolveBoundedWindow(query: DeveloperProviderAnalyticsQuery): BoundedAnalyticsWindow {
    const environment = query.environment ?? this.options.config.environment;

    const retentionDays = this.options.config.providerAnalytics.retentionDays;
    const smallCountThreshold = this.options.config.providerAnalytics.smallCountThreshold;
    const now = this.options.now?.() ?? new Date();
    const parsedTo = query.to !== undefined ? new Date(query.to) : now;
    const to = parsedTo.getTime() > now.getTime() ? now : parsedTo;
    const retentionFrom = addDays(to, -retentionDays);
    const requestedFrom = query.from !== undefined ? new Date(query.from) : retentionFrom;
    let from = requestedFrom.getTime() < retentionFrom.getTime() ? retentionFrom : requestedFrom;
    if (from.getTime() >= to.getTime()) {
      from = addDays(to, -1);
    }

    let bucket = query.bucket ?? this.options.config.providerAnalytics.defaultBucket;
    if (bucketCount(from, to, bucket) > this.options.config.providerAnalytics.maxBuckets) {
      const defaultBucket = this.options.config.providerAnalytics.defaultBucket;
      bucket = bucketCount(from, to, defaultBucket) <= this.options.config.providerAnalytics.maxBuckets
        ? defaultBucket
        : 'day';
    }
    if (bucketCount(from, to, bucket) > this.options.config.providerAnalytics.maxBuckets) {
      from = addBucketUnits(to, bucket, -this.options.config.providerAnalytics.maxBuckets);
    }

    return {
      environment,
      from,
      to,
      bucket,
      retentionDays,
      smallCountThreshold,
      windowDays: Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY_MS)),
    };
  }

  private toRepositoryInput(
    providerId: string,
    window: BoundedAnalyticsWindow,
  ): GetProviderAnalyticsSummaryInput {
    return {
      providerId,
      environment: window.environment,
      from: window.from,
      to: window.to,
      bucket: window.bucket,
      retentionDays: window.retentionDays,
      smallCountThreshold: window.smallCountThreshold,
      now: this.options.now?.() ?? new Date(),
    };
  }

  private writeAudit(input: {
    readonly input: {
      readonly requestId: string;
      readonly user: CurrentUserDetails;
      readonly providerId: string;
    };
    readonly providerSlug: string;
    readonly window: BoundedAnalyticsWindow;
    readonly eventType:
      | 'developer.provider_analytics_accessed'
      | 'developer.provider_analytics_exported';
    readonly decision: 'allow' | 'deny';
    readonly reason: string;
    readonly reasonCode: string;
    readonly reportKind?: 'provider_analytics_summary';
  }): Promise<void> {
    return this.options.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.input.user.id,
      targetType: 'provider_analytics',
      targetId: input.input.providerId,
      requestId: input.input.requestId,
      environment: this.options.config.environment,
      decision: input.decision,
      reason: input.reason,
      metadata: {
        providerId: maskAuditProviderId(input.input.providerId),
        providerSlug: input.providerSlug,
        environment: input.window.environment,
        bucket: input.window.bucket,
        windowDays: input.window.windowDays,
        ...(input.reportKind !== undefined ? { reportKind: input.reportKind } : {}),
        reasonCode: input.reasonCode,
      },
    });
  }

  private async denyAccess(
    input: {
      readonly requestId: string;
      readonly user: CurrentUserDetails;
      readonly providerId: string;
      readonly query: DeveloperProviderAnalyticsQuery;
    },
    window: BoundedAnalyticsWindow,
    reason: ProviderAnalyticsDeniedReason,
  ): Promise<AnalyticsAccess> {
    try {
      await this.writeDeniedAccessAudit(input, window, reason);
      return { status: 'denied', reason };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private writeDeniedAccessAudit(
    input: {
      readonly requestId: string;
      readonly user: CurrentUserDetails;
      readonly providerId: string;
    },
    window: BoundedAnalyticsWindow,
    reasonCode: string,
  ): Promise<void> {
    return this.writeAudit({
      input,
      providerSlug: 'unknown',
      window,
      eventType: 'developer.provider_analytics_accessed',
      decision: 'deny',
      reason: reasonCode,
      reasonCode,
    });
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

function addBucketUnits(value: Date, bucket: ProviderAnalyticsBucket, units: number): Date {
  const unitMs = bucket === 'hour' ? HOUR_MS : DAY_MS;
  return new Date(value.getTime() + units * unitMs);
}

function bucketCount(from: Date, to: Date, bucket: ProviderAnalyticsBucket): number {
  const unitMs = bucket === 'hour' ? HOUR_MS : DAY_MS;
  return Math.ceil((to.getTime() - from.getTime()) / unitMs);
}
