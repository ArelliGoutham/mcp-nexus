import {
  commercialBillingReferenceSchema,
  commercialPlanKeySchema,
  commercialReportFormatSchema,
  commercialReportKindSchema,
  commercialSafeNotesSchema,
  commercialStatusSchema,
  commercialUsageReportArtifactSchema,
  endpointEnvironments,
  type CommercialReportKind,
  type CommercialUsageReportArtifact,
  type EndpointEnvironment,
  type JsonObject,
} from '@pine-connect/registry';
import type {
  CreateCommercialUsageReportInput,
  GetProviderAnalyticsSummaryInput,
  ListCommercialProfilesInput,
  StoredCommercialProfile,
  StoredCommercialUsageReport,
  UpsertCommercialProfileInput,
} from '@pine-connect/db';
import type {
  AuditEventType,
  AuditEventWriter,
  ProviderAnalyticsSummary,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';
import { resolveAdminAccess } from './admin-rbac.js';

type ProviderAnalyticsBucket = GetProviderAnalyticsSummaryInput['bucket'];

/**
 * Repository surface required by admin commercial APIs.
 */
export interface AdminCommercialRepository {
  /** Lists bounded commercial profiles for one environment. */
  listProfiles(input: ListCommercialProfilesInput): Promise<readonly StoredCommercialProfile[]>;

  /** Reads one provider commercial profile by provider and environment. */
  getProfile(
    providerId: string,
    environment: EndpointEnvironment,
  ): Promise<StoredCommercialProfile | null>;

  /** Creates or updates one provider commercial profile. */
  upsertProfile(input: UpsertCommercialProfileInput): Promise<StoredCommercialProfile>;

  /** Persists one safe aggregate commercial usage report artifact. */
  createUsageReport(
    input: CreateCommercialUsageReportInput,
  ): Promise<StoredCommercialUsageReport>;

  /** Reads one persisted commercial usage report by ID. */
  getUsageReport(reportId: string): Promise<StoredCommercialUsageReport | null>;
}

/**
 * Safe aggregate provider analytics repository used for report generation.
 */
export interface AdminCommercialProviderAnalyticsRepository {
  /** Returns safe aggregate analytics for one provider and bounded window. */
  getProviderAnalyticsSummary(
    input: GetProviderAnalyticsSummaryInput,
  ): Promise<ProviderAnalyticsSummary>;
}

/**
 * Safe commercial profile DTO returned by admin commercial APIs.
 */
export interface AdminCommercialProfileDto {
  readonly id: string;
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly planKey: string;
  readonly commercialStatus: string;
  readonly billingAccountRef: string | null;
  readonly billingContactRef: string | null;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string | null;
  readonly safeNotes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Safe commercial usage report DTO returned by admin commercial APIs.
 */
export interface AdminCommercialUsageReportDto {
  readonly id: string;
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportKind: CommercialReportKind;
  readonly format: 'json';
  readonly artifact: CommercialUsageReportArtifact;
  readonly generatedAt: string;
  readonly createdAt: string;
}

/**
 * Validates commercial provider route params.
 */
export const adminCommercialProviderParamsSchema = z
  .object({
    providerId: z.string().uuid(),
  })
  .strict();

/**
 * Validates commercial usage report route params.
 */
export const adminCommercialReportParamsSchema = z
  .object({
    reportId: z.string().uuid(),
  })
  .strict();

/**
 * Validates profile list query filters.
 */
export const adminCommercialProfileListQuerySchema = z
  .object({
    environment: z.enum(endpointEnvironments),
    status: commercialStatusSchema.optional(),
    limit: z.preprocess(parseOptionalInteger, z.number().int().min(1).max(100).optional()),
    offset: z.preprocess(parseOptionalInteger, z.number().int().min(0).max(10_000).optional()),
  })
  .strict();

/**
 * Validates one-profile read query filters.
 */
export const adminCommercialProfileQuerySchema = z
  .object({
    environment: z.enum(endpointEnvironments),
  })
  .strict();

/**
 * Validates commercial profile upsert bodies.
 */
export const adminCommercialProfileUpsertBodySchema = z
  .object({
    environment: z.enum(endpointEnvironments),
    planKey: commercialPlanKeySchema,
    commercialStatus: commercialStatusSchema,
    billingAccountRef: commercialBillingReferenceSchema.optional(),
    billingContactRef: commercialBillingReferenceSchema.optional(),
    effectiveFrom: z.string().datetime({ offset: true }),
    effectiveUntil: z.string().datetime({ offset: true }).nullable().optional(),
    safeNotes: commercialSafeNotesSchema.optional(),
  })
  .strict();

/**
 * Validates commercial usage report generation bodies.
 */
export const adminCommercialReportGenerateBodySchema = z
  .object({
    environment: z.enum(endpointEnvironments),
    periodStart: z.string().datetime({ offset: true }),
    periodEnd: z.string().datetime({ offset: true }),
    reportKind: commercialReportKindSchema.default('provider_usage_summary'),
    format: commercialReportFormatSchema.default('json'),
    bucket: z.enum(['hour', 'day']).optional(),
  })
  .strict()
  .refine((input) => Date.parse(input.periodEnd) > Date.parse(input.periodStart), {
    message: 'Commercial report periodEnd must be after periodStart.',
    path: ['periodEnd'],
  });

/**
 * Safe commercial authorization failure.
 */
export class AdminCommercialForbiddenError extends Error {
  readonly code = 'commercial_forbidden';

  constructor(readonly reasonCode = 'commercial_access_denied') {
    super('Forbidden commercial admin operation.');
    this.name = 'AdminCommercialForbiddenError';
  }
}

/**
 * Safe commercial request validation failure.
 */
export class AdminCommercialInvalidInputError extends Error {
  readonly code = 'invalid_commercial_request';

  constructor(readonly reasonCode: string) {
    super('Invalid commercial admin request.');
    this.name = 'AdminCommercialInvalidInputError';
  }
}

/**
 * Safe commercial repository or dependency unavailable failure.
 */
export class AdminCommercialUnavailableError extends Error {
  readonly code = 'commercial_unavailable';

  constructor() {
    super('Commercial admin dependency unavailable.');
    this.name = 'AdminCommercialUnavailableError';
  }
}

const COMMERCIAL_PROFILE_LIST_SCOPE_PROVIDER_ID = '00000000-0000-4000-8000-000000000000';

/**
 * Application service for server-side commercial profile and usage report APIs.
 */
export class AdminCommercialService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment' | 'providerAnalytics'>;
      readonly commercialRepository: AdminCommercialRepository;
      readonly providerAnalyticsRepository: AdminCommercialProviderAnalyticsRepository;
      readonly auditWriter: AuditEventWriter;
      readonly now?: () => Date;
    },
  ) {}

  /**
   * Lists safe commercial profiles for one bounded environment query.
   */
  async listProfiles(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly query: z.infer<typeof adminCommercialProfileListQuerySchema>;
  }): Promise<readonly AdminCommercialProfileDto[]> {
    await this.assertCanReadProfiles({
      actor: input.actor,
      requestId: input.requestId,
      environment: input.query.environment,
    });
    this.assertCurrentEnvironment(input.query.environment);

    try {
      const profiles = await this.options.commercialRepository.listProfiles({
        environment: input.query.environment,
        ...(input.query.status !== undefined ? { commercialStatus: input.query.status } : {}),
        ...(input.query.limit !== undefined ? { limit: input.query.limit } : {}),
        ...(input.query.offset !== undefined ? { offset: input.query.offset } : {}),
      });
      return profiles.map(toCommercialProfileDto);
    } catch (error) {
      throw toCommercialServiceError(error);
    }
  }

  /**
   * Reads one safe commercial profile.
   */
  async getProfile(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly environment: EndpointEnvironment;
  }): Promise<AdminCommercialProfileDto | null> {
    await this.assertCanReadProvider(input);
    this.assertCurrentEnvironment(input.environment);

    try {
      const profile = await this.options.commercialRepository.getProfile(
        input.providerId,
        input.environment,
      );
      return profile === null ? null : toCommercialProfileDto(profile);
    } catch (error) {
      throw toCommercialServiceError(error);
    }
  }

  /**
   * Creates or updates safe commercial profile metadata.
   */
  async upsertProfile(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly body: z.infer<typeof adminCommercialProfileUpsertBodySchema>;
  }): Promise<AdminCommercialProfileDto> {
    await this.assertCanMutateProvider(input);
    this.assertCurrentEnvironment(input.body.environment);

    const repositoryInput: UpsertCommercialProfileInput = {
      providerId: input.providerId,
      environment: input.body.environment,
      planKey: input.body.planKey,
      commercialStatus: input.body.commercialStatus,
      billingAccountRef: input.body.billingAccountRef ?? null,
      billingContactRef: input.body.billingContactRef ?? null,
      effectiveFrom: new Date(input.body.effectiveFrom),
      effectiveUntil:
        input.body.effectiveUntil === undefined || input.body.effectiveUntil === null
          ? null
          : new Date(input.body.effectiveUntil),
      safeNotes: input.body.safeNotes ?? null,
      actorUserId: input.actor.id,
    };

    try {
      await this.writeProfileUpdatedAudit({
        actorUserId: input.actor.id,
        requestId: input.requestId,
        providerId: input.providerId,
        environment: input.body.environment,
      });
      const profile = await this.options.commercialRepository.upsertProfile(repositoryInput);
      return toCommercialProfileDto(profile);
    } catch (error) {
      throw toCommercialServiceError(error);
    }
  }

  /**
   * Generates and persists one safe aggregate commercial usage report.
   */
  async generateUsageReport(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly body: z.infer<typeof adminCommercialReportGenerateBodySchema>;
  }): Promise<AdminCommercialUsageReportDto> {
    await this.assertCanGenerateProviderReport(input);
    this.assertCurrentEnvironment(input.body.environment);

    const periodStart = new Date(input.body.periodStart);
    const periodEnd = new Date(input.body.periodEnd);
    const now = this.options.now?.() ?? new Date();
    this.assertReportWindow(periodStart, periodEnd, input.body.bucket, now);

    try {
      const summary = await this.options.providerAnalyticsRepository.getProviderAnalyticsSummary({
        providerId: input.providerId,
        environment: input.body.environment,
        from: periodStart,
        to: periodEnd,
        bucket: input.body.bucket ?? this.options.config.providerAnalytics.defaultBucket,
        retentionDays: this.options.config.providerAnalytics.retentionDays,
        smallCountThreshold: this.options.config.providerAnalytics.smallCountThreshold,
        now,
      });
      const artifact = toCommercialUsageReportArtifact(summary);
      const reportId = randomUUID();
      await this.writeUsageReportAudit({
        eventType: 'commercial.usage_report_generated',
        actorUserId: input.actor.id,
        requestId: input.requestId,
        providerId: input.providerId,
        providerSlug: artifact.provider?.slug ?? 'unknown',
        environment: input.body.environment,
        reportId,
        reportKind: input.body.reportKind,
        periodStart,
        periodEnd,
        reasonCode: 'commercial_usage_report_generated',
      });
      const report = await this.options.commercialRepository.createUsageReport({
        id: reportId,
        providerId: input.providerId,
        environment: input.body.environment,
        periodStart,
        periodEnd,
        reportKind: input.body.reportKind,
        format: input.body.format,
        artifact: artifact as JsonObject,
        generatedByUserId: input.actor.id,
      });

      return toCommercialUsageReportDto(report);
    } catch (error) {
      throw toCommercialServiceError(error);
    }
  }

  /**
   * Reads one safe aggregate commercial usage report and audits the export.
   */
  async getUsageReport(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly reportId: string;
  }): Promise<AdminCommercialUsageReportDto | null> {
    this.assertCanRead(input.actor);

    try {
      const report = await this.options.commercialRepository.getUsageReport(input.reportId);
      if (report === null) {
        return null;
      }
      if (report.environment !== this.options.config.environment) {
        return null;
      }
      const dto = toCommercialUsageReportDto(report);
      await this.writeUsageReportAudit({
        eventType: 'commercial.usage_report_exported',
        actorUserId: input.actor.id,
        requestId: input.requestId,
        providerId: report.providerId,
        providerSlug: dto.artifact.provider?.slug ?? 'unknown',
        environment: report.environment,
        reportId: report.id,
        reportKind: report.reportKind,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        reasonCode: 'commercial_usage_report_exported',
      });

      return dto;
    } catch (error) {
      throw toCommercialServiceError(error);
    }
  }

  /**
   * Emits a best-effort commercial profile access-denied audit event.
   */
  async writeProfileAccessDenied(input: {
    readonly actorUserId: string | null;
    readonly requestId: string;
    readonly providerId: string | null;
    readonly environment: EndpointEnvironment;
  }): Promise<void> {
    const environment = this.options.config.environment;
    const metadataProviderId = input.providerId ?? COMMERCIAL_PROFILE_LIST_SCOPE_PROVIDER_ID;
    const providerSlug = input.providerId === null ? 'profile-list' : 'unknown';

    await this.writeCommercialAudit({
      eventType: 'commercial.provider_profile_access_denied',
      actorUserId: input.actorUserId,
      targetType: 'commercial_provider_profile',
      targetId: input.providerId,
      requestId: input.requestId,
      environment,
      decision: 'deny',
      reasonCode: 'commercial_access_denied',
      metadata: {
        providerId: metadataProviderId,
        providerSlug,
        environment,
        decision: 'deny',
        reasonCode: 'commercial_access_denied',
      },
    });
  }

  private assertCanRead(actor: CurrentUserDetails): void {
    const access = resolveAdminAccess(actor);
    if (!access.canReadCommercial) {
      throw new AdminCommercialForbiddenError();
    }
  }

  private async assertCanReadProfiles(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
  }): Promise<void> {
    const access = resolveAdminAccess(input.actor);
    if (access.canReadCommercial) {
      return;
    }

    await this.writeAccessDeniedBestEffort({
      actorUserId: input.actor.id,
      requestId: input.requestId,
      providerId: null,
      environment: input.environment,
    });
    throw new AdminCommercialForbiddenError();
  }

  private async assertCanReadProvider(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly environment: EndpointEnvironment;
  }): Promise<void> {
    const access = resolveAdminAccess(input.actor);
    if (access.canReadCommercial) {
      return;
    }

    await this.writeAccessDeniedBestEffort({
      actorUserId: input.actor.id,
      requestId: input.requestId,
      providerId: input.providerId,
      environment: input.environment,
    });
    throw new AdminCommercialForbiddenError();
  }

  private async assertCanMutateProvider(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly body: { readonly environment: EndpointEnvironment };
  }): Promise<void> {
    const access = resolveAdminAccess(input.actor);
    if (access.canMutateCommercial) {
      return;
    }

    await this.writeAccessDeniedBestEffort({
      actorUserId: input.actor.id,
      requestId: input.requestId,
      providerId: input.providerId,
      environment: input.body.environment,
    });
    throw new AdminCommercialForbiddenError();
  }

  private async assertCanGenerateProviderReport(input: {
    readonly actor: CurrentUserDetails;
    readonly requestId: string;
    readonly providerId: string;
    readonly body: { readonly environment: EndpointEnvironment };
  }): Promise<void> {
    const access = resolveAdminAccess(input.actor);
    if (access.canGenerateCommercialReports) {
      return;
    }

    await this.writeAccessDeniedBestEffort({
      actorUserId: input.actor.id,
      requestId: input.requestId,
      providerId: input.providerId,
      environment: input.body.environment,
    });
    throw new AdminCommercialForbiddenError();
  }

  private assertCurrentEnvironment(environment: EndpointEnvironment): void {
    if (environment !== this.options.config.environment) {
      throw new AdminCommercialInvalidInputError('commercial_environment_mismatch');
    }
  }

  private assertReportWindow(
    periodStart: Date,
    periodEnd: Date,
    bucket: ProviderAnalyticsBucket | undefined,
    now: Date,
  ): void {
    if (
      Number.isNaN(periodStart.valueOf()) ||
      Number.isNaN(periodEnd.valueOf()) ||
      Number.isNaN(now.valueOf()) ||
      periodEnd <= periodStart
    ) {
      throw new AdminCommercialInvalidInputError('commercial_report_period_invalid');
    }

    const retentionStart = new Date(
      now.getTime() - this.options.config.providerAnalytics.retentionDays * DAY_MS,
    );
    if (periodStart < retentionStart || periodEnd > now) {
      throw new AdminCommercialInvalidInputError('commercial_report_period_out_of_retention');
    }

    const windowDays = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / DAY_MS);
    if (windowDays > this.options.config.providerAnalytics.retentionDays) {
      throw new AdminCommercialInvalidInputError('commercial_report_period_out_of_retention');
    }

    const resolvedBucket = bucket ?? this.options.config.providerAnalytics.defaultBucket;
    const maxCommercialBuckets = Math.min(this.options.config.providerAnalytics.maxBuckets, 100);
    if (bucketCount(periodStart, periodEnd, resolvedBucket) > maxCommercialBuckets) {
      throw new AdminCommercialInvalidInputError('commercial_report_period_too_granular');
    }
  }

  private async writeAccessDeniedBestEffort(input: {
    readonly actorUserId: string;
    readonly requestId: string;
    readonly providerId: string | null;
    readonly environment: EndpointEnvironment;
  }): Promise<void> {
    try {
      await this.writeProfileAccessDenied(input);
    } catch {
      // Access remains denied when audit storage is temporarily unavailable.
    }
  }

  private writeProfileUpdatedAudit(input: {
    readonly actorUserId: string;
    readonly requestId: string;
    readonly providerId: string;
    readonly environment: EndpointEnvironment;
  }): Promise<void> {
    return this.writeCommercialAudit({
      eventType: 'commercial.provider_profile_updated',
      actorUserId: input.actorUserId,
      targetType: 'commercial_provider_profile',
      targetId: input.providerId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reasonCode: 'commercial_provider_profile_updated',
      metadata: {
        providerId: input.providerId,
        providerSlug: 'unknown',
        environment: input.environment,
        decision: 'allow',
        reasonCode: 'commercial_provider_profile_updated',
      },
    });
  }

  private writeUsageReportAudit(input: {
    readonly eventType: 'commercial.usage_report_generated' | 'commercial.usage_report_exported';
    readonly actorUserId: string;
    readonly requestId: string;
    readonly providerId: string;
    readonly providerSlug: string;
    readonly environment: EndpointEnvironment;
    readonly reportId: string;
    readonly reportKind: CommercialReportKind;
    readonly periodStart: Date;
    readonly periodEnd: Date;
    readonly reasonCode: 'commercial_usage_report_generated' | 'commercial_usage_report_exported';
  }): Promise<void> {
    return this.writeCommercialAudit({
      eventType: input.eventType,
      actorUserId: input.actorUserId,
      targetType: 'commercial_usage_report',
      targetId: input.reportId,
      requestId: input.requestId,
      environment: input.environment,
      decision: 'allow',
      reasonCode: input.reasonCode,
      metadata: {
        providerId: input.providerId,
        providerSlug: input.providerSlug,
        environment: input.environment,
        reportId: input.reportId,
        reportKind: input.reportKind,
        periodStart: input.periodStart.toISOString(),
        periodEnd: input.periodEnd.toISOString(),
        decision: 'allow',
        reasonCode: input.reasonCode,
      },
    });
  }

  private writeCommercialAudit(input: {
    readonly eventType: AuditEventType;
    readonly actorUserId: string | null;
    readonly targetType: string;
    readonly targetId: string | null;
    readonly requestId: string;
    readonly environment: EndpointEnvironment;
    readonly decision: 'allow' | 'deny';
    readonly reasonCode: string;
    readonly metadata: JsonObject;
  }): Promise<void> {
    return this.options.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.actorUserId,
      targetType: input.targetType,
      targetId: input.targetId,
      requestId: input.requestId,
      environment: input.environment,
      decision: input.decision,
      reason: input.reasonCode,
      metadata: input.metadata,
    });
  }
}

function parseOptionalInteger(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/u.test(value)) {
    return Number(value);
  }
  return value;
}

function toCommercialProfileDto(profile: StoredCommercialProfile): AdminCommercialProfileDto {
  return {
    id: profile.id,
    providerId: profile.providerId,
    environment: profile.environment,
    planKey: profile.planKey,
    commercialStatus: profile.commercialStatus,
    billingAccountRef: profile.billingAccountRef,
    billingContactRef: profile.billingContactRef,
    effectiveFrom: profile.effectiveFrom.toISOString(),
    effectiveUntil: profile.effectiveUntil?.toISOString() ?? null,
    safeNotes: profile.safeNotes,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

function toCommercialUsageReportDto(
  report: StoredCommercialUsageReport,
): AdminCommercialUsageReportDto {
  const artifact = commercialUsageReportArtifactSchema.parse(report.artifact);
  return {
    id: report.id,
    providerId: report.providerId,
    environment: report.environment,
    periodStart: report.periodStart.toISOString(),
    periodEnd: report.periodEnd.toISOString(),
    reportKind: report.reportKind,
    format: report.format,
    artifact,
    generatedAt: report.generatedAt.toISOString(),
    createdAt: report.createdAt.toISOString(),
  };
}

function toCommercialUsageReportArtifact(
  summary: ProviderAnalyticsSummary,
): CommercialUsageReportArtifact {
  return commercialUsageReportArtifactSchema.parse({
    containsUserLevelData: false,
    containsRawPayloads: false,
    containsSecrets: false,
    containsPaymentCredentials: false,
    provider: summary.provider,
    environment: summary.environment,
    generatedAt: summary.generatedAt,
    window: summary.window,
    privacy: summary.privacy,
    freshness: summary.freshness,
    totals: stripSuppressed(summary.totals),
    latencyBands: stripSuppressed(summary.latencyBands),
    denialReasons: summary.denialReasons.slice(0, 20),
    buckets: summary.buckets.slice(0, 100),
    validationHealth: {
      latestStatus: toCommercialValidationStatus(summary.validationHealth.latestStatus),
      passedCount: summary.validationHealth.passedCount,
      failedCount: summary.validationHealth.failedCount,
      suppressed: summary.validationHealth.suppressed,
      lastRunAt: summary.validationHealth.lastRunAt,
    },
  });
}

function stripSuppressed<T extends Record<string, unknown>>(
  value: T,
): Omit<T, 'suppressed'> {
  const { suppressed: _suppressed, ...rest } = value;
  return rest;
}

function toCommercialValidationStatus(
  status: ProviderAnalyticsSummary['validationHealth']['latestStatus'],
): NonNullable<CommercialUsageReportArtifact['validationHealth']>['latestStatus'] {
  if (status === 'passed' || status === 'failed' || status === 'running') {
    return status;
  }
  if (status === 'pending') {
    return 'queued';
  }

  return null;
}

function toCommercialServiceError(error: unknown): Error {
  if (
    error instanceof AdminCommercialForbiddenError ||
    error instanceof AdminCommercialInvalidInputError ||
    error instanceof AdminCommercialUnavailableError
  ) {
    return error;
  }
  const code = errorCode(error);
  if (
    code === 'commercial_readiness_invalid_profile' ||
    code === 'commercial_readiness_invalid_report'
  ) {
    return new AdminCommercialInvalidInputError(code);
  }
  if (error instanceof z.ZodError) {
    return new AdminCommercialUnavailableError();
  }

  return new AdminCommercialUnavailableError();
}

function errorCode(error: unknown): string | null {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    const code = (error as { readonly code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }

  return null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function bucketCount(
  from: Date,
  to: Date,
  bucket: ProviderAnalyticsBucket,
): number {
  const bucketMs = bucket === 'hour' ? HOUR_MS : DAY_MS;
  return Math.ceil((to.getTime() - from.getTime()) / bucketMs);
}
