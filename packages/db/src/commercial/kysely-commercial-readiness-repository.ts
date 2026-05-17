import {
  commercialBillingReferenceSchema,
  commercialPlanKeySchema,
  commercialReportFormatSchema,
  commercialReportKindSchema,
  commercialSafeNotesSchema,
  commercialStatusSchema,
  commercialUsageReportArtifactSchema,
  endpointEnvironments,
  type CommercialPlanKey,
  type CommercialReportFormat,
  type CommercialReportKind,
  type CommercialStatus,
  type EndpointEnvironment,
  type JsonObject,
} from '@pine-connect/registry';
import { randomUUID } from 'node:crypto';
import type { Kysely, Selectable } from 'kysely';
import type {
  CommercialUsageReportTable,
  PineDatabase,
  ProviderCommercialProfileTable,
} from '../database.js';

type CommercialProfileRow = Selectable<ProviderCommercialProfileTable>;
type CommercialUsageReportRow = Selectable<CommercialUsageReportTable>;

const endpointEnvironmentSet = new Set<string>(endpointEnvironments);
const COMMERCIAL_LIST_LIMIT = 100;

/**
 * Safe provider commercial profile returned by persistence operations.
 */
export interface StoredCommercialProfile {
  readonly id: string;
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly planKey: CommercialPlanKey;
  readonly commercialStatus: CommercialStatus;
  readonly billingAccountRef: string | null;
  readonly billingContactRef: string | null;
  readonly effectiveFrom: Date;
  readonly effectiveUntil: Date | null;
  readonly safeNotes: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Input accepted when listing persisted commercial profiles.
 */
export interface ListCommercialProfilesInput {
  readonly environment: EndpointEnvironment;
  readonly commercialStatus?: CommercialStatus;
  readonly limit?: number;
  readonly offset?: number;
}

/**
 * Input accepted when creating or updating one commercial profile.
 */
export interface UpsertCommercialProfileInput {
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly planKey: CommercialPlanKey;
  readonly commercialStatus: CommercialStatus;
  readonly billingAccountRef?: string | null;
  readonly billingContactRef?: string | null;
  readonly effectiveFrom: Date;
  readonly effectiveUntil?: Date | null;
  readonly safeNotes?: string | null;
  readonly actorUserId: string;
}

/**
 * Safe commercial usage report returned by persistence operations.
 */
export interface StoredCommercialUsageReport {
  readonly id: string;
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly reportKind: CommercialReportKind;
  readonly format: CommercialReportFormat;
  readonly artifact: JsonObject;
  readonly generatedByUserId: string;
  readonly generatedAt: Date;
  readonly createdAt: Date;
}

/**
 * Input accepted when creating one usage report artifact.
 */
export interface CreateCommercialUsageReportInput {
  readonly id?: string;
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly reportKind: CommercialReportKind;
  readonly format: CommercialReportFormat;
  readonly artifact: JsonObject;
  readonly generatedByUserId: string;
}

/**
 * Input accepted when listing usage report artifacts.
 */
export interface ListCommercialUsageReportsInput {
  readonly providerId: string;
  readonly environment: EndpointEnvironment;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly reportKind?: CommercialReportKind;
  readonly limit?: number;
  readonly offset?: number;
}

/**
 * Typed safe repository error for invalid commercial persistence inputs.
 */
export class CommercialReadinessRepositoryError extends Error {
  constructor(
    readonly code:
      | 'commercial_readiness_invalid_profile'
      | 'commercial_readiness_invalid_report',
    message: string,
  ) {
    super(message);
    this.name = 'CommercialReadinessRepositoryError';
  }
}

/**
 * Kysely-backed commercial readiness repository.
 *
 * This repository persists safe commercial metadata and aggregate report
 * artifacts only. It does not store payment credentials or raw provider data.
 */
export class KyselyCommercialReadinessRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Lists commercial profiles by optional safe filters.
   */
  async listProfiles(filters?: ListCommercialProfilesInput): Promise<StoredCommercialProfile[]> {
    if (filters === undefined) {
      throw invalidProfile('Commercial profile list scope is required.');
    }
    validateRequiredEnvironment(filters.environment, 'profile');
    validateOptionalCommercialStatus(filters.commercialStatus);
    const limit = normalizeListLimit(filters.limit, 'profile');
    const offset = normalizeListOffset(filters.offset, 'profile');

    let query = this.db
      .selectFrom('provider_commercial_profiles')
      .selectAll()
      .where('environment', '=', filters.environment);
    if (filters.commercialStatus !== undefined) {
      query = query.where('commercial_status', '=', filters.commercialStatus);
    }

    const rows = await query
      .orderBy('updated_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();
    return rows.map(mapCommercialProfile);
  }

  /**
   * Reads one provider commercial profile for an environment.
   */
  async getProfile(
    providerId: string,
    environment: EndpointEnvironment,
  ): Promise<StoredCommercialProfile | null> {
    validateRequiredEnvironment(environment, 'profile');

    const row = await this.db
      .selectFrom('provider_commercial_profiles')
      .selectAll()
      .where('provider_id', '=', providerId)
      .where('environment', '=', environment)
      .executeTakeFirst();

    return row === undefined ? null : mapCommercialProfile(row);
  }

  /**
   * Creates or updates one active provider/environment commercial profile.
   */
  async upsertProfile(
    input: UpsertCommercialProfileInput,
  ): Promise<StoredCommercialProfile> {
    const validated = validateProfileInput(input);
    const now = new Date();

    const row = await this.db
      .insertInto('provider_commercial_profiles')
      .values({
        provider_id: validated.providerId,
        environment: validated.environment,
        plan_key: validated.planKey,
        commercial_status: validated.commercialStatus,
        billing_account_ref: validated.billingAccountRef,
        billing_contact_ref: validated.billingContactRef,
        effective_from: validated.effectiveFrom,
        effective_until: validated.effectiveUntil,
        safe_notes: validated.safeNotes,
        created_by_user_id: validated.actorUserId,
        updated_by_user_id: null,
      })
      .onConflict((conflict) =>
        conflict.columns(['provider_id', 'environment']).doUpdateSet({
          plan_key: validated.planKey,
          commercial_status: validated.commercialStatus,
          billing_account_ref: validated.billingAccountRef,
          billing_contact_ref: validated.billingContactRef,
          effective_from: validated.effectiveFrom,
          effective_until: validated.effectiveUntil,
          safe_notes: validated.safeNotes,
          updated_by_user_id: validated.actorUserId,
          updated_at: now,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapCommercialProfile(row);
  }

  /**
   * Persists one safe aggregate usage report artifact.
   */
  async createUsageReport(
    input: CreateCommercialUsageReportInput,
  ): Promise<StoredCommercialUsageReport> {
    const validated = validateUsageReportInput(input);
    const reportId = validated.id ?? randomUUID();
    const now = new Date();

    const row = await this.db
      .insertInto('commercial_usage_reports')
      .values({
        id: reportId,
        provider_id: validated.providerId,
        environment: validated.environment,
        period_start: validated.periodStart,
        period_end: validated.periodEnd,
        report_kind: validated.reportKind,
        format: validated.format,
        artifact: validated.artifact,
        generated_by_user_id: validated.generatedByUserId,
        generated_at: now,
      })
      .onConflict((conflict) =>
        conflict
          .columns(['provider_id', 'environment', 'period_start', 'period_end', 'report_kind'])
          .doUpdateSet({
            id: reportId,
            format: validated.format,
            artifact: validated.artifact,
            generated_by_user_id: validated.generatedByUserId,
            generated_at: now,
          }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapCommercialUsageReport(row);
  }

  /**
   * Reads one usage report artifact by ID.
   */
  async getUsageReport(reportId: string): Promise<StoredCommercialUsageReport | null> {
    const row = await this.db
      .selectFrom('commercial_usage_reports')
      .selectAll()
      .where('id', '=', reportId)
      .executeTakeFirst();

    return row === undefined ? null : mapCommercialUsageReport(row);
  }

  /**
   * Lists usage report artifacts by optional scope and period filters.
   */
  async listUsageReports(
    filters?: ListCommercialUsageReportsInput,
  ): Promise<StoredCommercialUsageReport[]> {
    if (filters === undefined) {
      throw invalidReport('Commercial usage report list scope is required.');
    }
    if (filters.providerId.trim().length === 0) {
      throw invalidReport('Usage report provider scope is required.');
    }
    validateRequiredEnvironment(filters.environment, 'report');
    validateOptionalReportKind(filters.reportKind);
    if (!(filters.periodStart instanceof Date) || Number.isNaN(filters.periodStart.valueOf())) {
      throw new CommercialReadinessRepositoryError(
        'commercial_readiness_invalid_report',
        'Usage report periodStart must be a valid date.',
      );
    }
    if (!(filters.periodEnd instanceof Date) || Number.isNaN(filters.periodEnd.valueOf())) {
      throw new CommercialReadinessRepositoryError(
        'commercial_readiness_invalid_report',
        'Usage report periodEnd must be a valid date.',
      );
    }
    if (filters.periodEnd <= filters.periodStart) {
      throw new CommercialReadinessRepositoryError(
        'commercial_readiness_invalid_report',
        'Usage report periodEnd must be after periodStart.',
      );
    }
    const limit = normalizeListLimit(filters.limit, 'report');
    const offset = normalizeListOffset(filters.offset, 'report');

    let query = this.db
      .selectFrom('commercial_usage_reports')
      .selectAll()
      .where('provider_id', '=', filters.providerId)
      .where('environment', '=', filters.environment)
      .where('period_start', '>=', filters.periodStart)
      .where('period_end', '<=', filters.periodEnd);
    if (filters.reportKind !== undefined) {
      query = query.where('report_kind', '=', filters.reportKind);
    }

    const rows = await query
      .orderBy('period_start', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();
    return rows.map(mapCommercialUsageReport);
  }
}

function validateProfileInput(
  input: UpsertCommercialProfileInput,
): Required<UpsertCommercialProfileInput> {
  validateRequiredEnvironment(input.environment, 'profile');
  if (!commercialPlanKeySchema.safeParse(input.planKey).success) {
    throw invalidProfile('Commercial profile plan key is invalid.');
  }
  if (!commercialStatusSchema.safeParse(input.commercialStatus).success) {
    throw invalidProfile('Commercial profile status is invalid.');
  }
  if (!commercialBillingReferenceSchema.safeParse(input.billingAccountRef ?? null).success) {
    throw invalidProfile('Commercial billing account reference is invalid.');
  }
  if (!commercialBillingReferenceSchema.safeParse(input.billingContactRef ?? null).success) {
    throw invalidProfile('Commercial billing contact reference is invalid.');
  }
  if (!(input.effectiveFrom instanceof Date) || Number.isNaN(input.effectiveFrom.valueOf())) {
    throw invalidProfile('Commercial profile effectiveFrom must be a valid date.');
  }
  if (
    input.effectiveUntil !== undefined &&
    input.effectiveUntil !== null &&
    (!(input.effectiveUntil instanceof Date) ||
      Number.isNaN(input.effectiveUntil.valueOf()) ||
      input.effectiveUntil <= input.effectiveFrom)
  ) {
    throw invalidProfile('Commercial profile effectiveUntil must be after effectiveFrom.');
  }
  if (!commercialSafeNotesSchema.safeParse(input.safeNotes ?? null).success) {
    throw invalidProfile('Commercial profile safe notes are invalid.');
  }

  return {
    ...input,
    billingAccountRef: input.billingAccountRef ?? null,
    billingContactRef: input.billingContactRef ?? null,
    effectiveUntil: input.effectiveUntil ?? null,
    safeNotes: input.safeNotes ?? null,
  };
}

function validateUsageReportInput(
  input: CreateCommercialUsageReportInput,
): CreateCommercialUsageReportInput {
  if (input.id !== undefined && !zUuid(input.id)) {
    throw invalidReport('Commercial usage report id is invalid.');
  }
  validateRequiredEnvironment(input.environment, 'report');
  if (!commercialReportKindSchema.safeParse(input.reportKind).success) {
    throw invalidReport('Commercial usage report kind is invalid.');
  }
  if (!commercialReportFormatSchema.safeParse(input.format).success) {
    throw invalidReport('Commercial usage report format is invalid.');
  }
  if (
    !(input.periodStart instanceof Date) ||
    Number.isNaN(input.periodStart.valueOf()) ||
    !(input.periodEnd instanceof Date) ||
    Number.isNaN(input.periodEnd.valueOf()) ||
    input.periodEnd <= input.periodStart
  ) {
    throw invalidReport('Commercial usage report period is invalid.');
  }
  if (!isSafeUsageReportArtifact(input.artifact)) {
    throw invalidReport('Commercial usage report artifact safety flags are invalid.');
  }

  return input;
}

function zUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    value,
  );
}

function validateRequiredEnvironment(
  environment: EndpointEnvironment,
  kind: 'profile' | 'report',
): void {
  if (!endpointEnvironmentSet.has(environment)) {
    if (kind === 'profile') {
      throw invalidProfile('Commercial profile environment is invalid.');
    }
    throw invalidReport('Commercial usage report environment is invalid.');
  }
}

function validateOptionalCommercialStatus(status: CommercialStatus | undefined): void {
  if (status !== undefined && !commercialStatusSchema.safeParse(status).success) {
    throw invalidProfile('Commercial profile status is invalid.');
  }
}

function validateOptionalReportKind(reportKind: CommercialReportKind | undefined): void {
  if (reportKind !== undefined && !commercialReportKindSchema.safeParse(reportKind).success) {
    throw invalidReport('Commercial usage report kind is invalid.');
  }
}

function normalizeListLimit(
  limit: number | undefined,
  kind: 'profile' | 'report',
): number {
  if (limit === undefined) {
    return COMMERCIAL_LIST_LIMIT;
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > COMMERCIAL_LIST_LIMIT) {
    if (kind === 'profile') {
      throw invalidProfile('Commercial profile list limit is invalid.');
    }
    throw invalidReport('Commercial usage report list limit is invalid.');
  }
  return limit;
}

function normalizeListOffset(
  offset: number | undefined,
  kind: 'profile' | 'report',
): number {
  if (offset === undefined) {
    return 0;
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > 10_000) {
    if (kind === 'profile') {
      throw invalidProfile('Commercial profile list offset is invalid.');
    }
    throw invalidReport('Commercial usage report list offset is invalid.');
  }
  return offset;
}

function isSafeUsageReportArtifact(artifact: JsonObject): boolean {
  return commercialUsageReportArtifactSchema.safeParse(artifact).success;
}

function invalidProfile(message: string): CommercialReadinessRepositoryError {
  return new CommercialReadinessRepositoryError(
    'commercial_readiness_invalid_profile',
    message,
  );
}

function invalidReport(message: string): CommercialReadinessRepositoryError {
  return new CommercialReadinessRepositoryError(
    'commercial_readiness_invalid_report',
    message,
  );
}

function mapCommercialProfile(row: CommercialProfileRow): StoredCommercialProfile {
  return {
    id: row.id,
    providerId: row.provider_id,
    environment: row.environment,
    planKey: row.plan_key,
    commercialStatus: row.commercial_status,
    billingAccountRef: row.billing_account_ref,
    billingContactRef: row.billing_contact_ref,
    effectiveFrom: row.effective_from,
    effectiveUntil: row.effective_until,
    safeNotes: row.safe_notes,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCommercialUsageReport(
  row: CommercialUsageReportRow,
): StoredCommercialUsageReport {
  return {
    id: row.id,
    providerId: row.provider_id,
    environment: row.environment,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    reportKind: row.report_kind,
    format: row.format,
    artifact: row.artifact,
    generatedByUserId: row.generated_by_user_id,
    generatedAt: row.generated_at,
    createdAt: row.created_at,
  };
}
