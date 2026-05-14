import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  CreateProviderSubmissionDraftInput,
  StoredProviderSubmission,
  UpdateProviderSubmissionDraftInput,
} from '@pine-connect/db';
import type { JsonObject, JsonValue } from '@pine-connect/registry';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';

/**
 * Repository surface required by developer provider submission APIs.
 */
export interface DeveloperProviderSubmissionRepository {
  /**
   * Creates a provider metadata draft owned by a developer's provider membership.
   */
  createDraft(input: CreateProviderSubmissionDraftInput): Promise<StoredProviderSubmission>;

  /**
   * Lists submissions for providers where the user has active membership.
   */
  listForDeveloper(userId: string): Promise<readonly StoredProviderSubmission[]>;

  /**
   * Reads one submission by ID for pre-mutation ownership checks.
   */
  findById(submissionId: string): Promise<StoredProviderSubmission | null>;

  /**
   * Updates an editable developer submission if the user owns the provider.
   */
  updateDeveloperDraft(
    submissionId: string,
    userId: string,
    input: UpdateProviderSubmissionDraftInput,
  ): Promise<StoredProviderSubmission | null>;

  /**
   * Submits an editable developer submission if the user owns the provider.
   */
  submitDeveloperDraft(
    submissionId: string,
    userId: string,
    submittedByUserId: string,
  ): Promise<StoredProviderSubmission | null>;
}

const nullableUrlSchema = z
  .string()
  .trim()
  .url()
  .max(2048)
  .nullable()
  .optional()
  .default(null);
const nullableTextSchema = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);
const nullableSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u)
  .nullable()
  .optional()
  .default(null);
const jsonObjectSchema = z
  .record(z.unknown())
  .refine(isJsonObject, { message: 'Business metadata must be JSON-compatible.' });

/**
 * Validates developer provider submission draft creation.
 */
export const developerProviderSubmissionCreateSchema = z
  .object({
    providerId: z.string().uuid(),
    providerDisplayName: z.string().trim().min(1).max(240),
    description: nullableTextSchema,
    supportEmail: z.string().trim().email().max(320),
    supportUrl: nullableUrlSchema,
    businessWebsiteUrl: nullableUrlSchema,
    documentationUrl: nullableUrlSchema,
    categorySlug: nullableSlugSchema,
    businessMetadata: jsonObjectSchema.default({}),
  })
  .strict();

/**
 * Validates developer provider submission draft updates.
 */
export const developerProviderSubmissionUpdateSchema =
  developerProviderSubmissionCreateSchema.omit({ providerId: true });

/**
 * Safe provider submission DTO returned by developer and admin APIs.
 */
export interface ProviderSubmissionDto {
  readonly id: string;
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: StoredProviderSubmission['status'];
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
  readonly reviewComment: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/**
 * Developer provider submission service result.
 */
export type DeveloperProviderSubmissionResult =
  | { readonly status: 'allowed'; readonly submission: ProviderSubmissionDto }
  | { readonly status: 'listed'; readonly submissions: readonly ProviderSubmissionDto[] }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

/**
 * Handles developer-owned provider submission workflows.
 */
export class DeveloperProviderSubmissionService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly submissionRepository: DeveloperProviderSubmissionRepository;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists provider submissions visible to the developer.
   */
  async list(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<DeveloperProviderSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    try {
      return {
        status: 'listed',
        submissions: (await this.options.submissionRepository.listForDeveloper(input.user.id)).map(
          toProviderSubmissionDto,
        ),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Creates an owned provider submission draft.
   */
  async createDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly body: z.infer<typeof developerProviderSubmissionCreateSchema>;
  }): Promise<DeveloperProviderSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const membership = access.memberships.find(
      (candidate) => candidate.providerId === input.body.providerId,
    );
    if (!membership) {
      await this.writeDeniedAudit(input, 'provider_membership_required', input.body.providerId);
      return { status: 'denied', reason: 'provider_membership_required' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.provider_submission_created',
      actorUserId: input.user.id,
      targetType: 'provider_submission',
      targetId: null,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'provider_submission_created',
      metadata: {
        decision: 'allow',
        reason: 'provider_submission_created',
        providerId: membership.providerId,
        providerSlug: membership.providerSlug,
        status: 'draft',
      },
    });

    const submission = await this.options.submissionRepository.createDraft({
      providerId: membership.providerId,
      createdByUserId: input.user.id,
      updatedByUserId: input.user.id,
      providerSlug: membership.providerSlug,
      providerDisplayName: input.body.providerDisplayName,
      description: input.body.description,
      supportEmail: input.body.supportEmail,
      supportUrl: input.body.supportUrl,
      businessWebsiteUrl: input.body.businessWebsiteUrl,
      documentationUrl: input.body.documentationUrl,
      categorySlug: input.body.categorySlug,
      businessMetadata: input.body.businessMetadata,
    });

    return { status: 'allowed', submission: toProviderSubmissionDto(submission) };
  }

  /**
   * Updates an owned editable provider submission draft.
   */
  async updateDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
    readonly body: z.infer<typeof developerProviderSubmissionUpdateSchema>;
  }): Promise<DeveloperProviderSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existing = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!existing) {
      return { status: 'not_found' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.provider_submission_updated',
      actorUserId: input.user.id,
      targetType: 'provider_submission',
      targetId: input.submissionId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'provider_submission_updated',
      metadata: {
        decision: 'allow',
        reason: 'provider_submission_updated',
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        status: 'draft',
      },
    });

    const submission = await this.options.submissionRepository.updateDeveloperDraft(
      input.submissionId,
      input.user.id,
      {
        updatedByUserId: input.user.id,
        providerDisplayName: input.body.providerDisplayName,
        description: input.body.description,
        supportEmail: input.body.supportEmail,
        supportUrl: input.body.supportUrl,
        businessWebsiteUrl: input.body.businessWebsiteUrl,
        documentationUrl: input.body.documentationUrl,
        categorySlug: input.body.categorySlug,
        businessMetadata: input.body.businessMetadata,
      },
    );

    return submission
      ? { status: 'allowed', submission: toProviderSubmissionDto(submission) }
      : { status: 'not_found' };
  }

  /**
   * Submits an owned editable provider submission for admin review.
   */
  async submitDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
  }): Promise<DeveloperProviderSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existing = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!existing) {
      return { status: 'not_found' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.provider_submission_submitted',
      actorUserId: input.user.id,
      targetType: 'provider_submission',
      targetId: input.submissionId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'provider_submission_submitted',
      metadata: {
        decision: 'allow',
        reason: 'provider_submission_submitted',
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        status: 'submitted',
      },
    });

    const submission = await this.options.submissionRepository.submitDeveloperDraft(
      input.submissionId,
      input.user.id,
      input.user.id,
    );

    return submission
      ? { status: 'allowed', submission: toProviderSubmissionDto(submission) }
      : { status: 'not_found' };
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<
    | {
        readonly status: 'allowed';
        readonly memberships: readonly ProviderDeveloperMembership[];
      }
    | Extract<DeveloperProviderSubmissionResult, { readonly status: 'denied' | 'unavailable' }>
  > {
    if (!input.user.roles.includes('provider_developer')) {
      await this.writeDeniedAudit(input, 'provider_developer_role_required', null);
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    try {
      const memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
      if (memberships.length === 0) {
        await this.writeDeniedAudit(input, 'active_provider_membership_required', null);
        return { status: 'denied', reason: 'active_provider_membership_required' };
      }

      return { status: 'allowed', memberships };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async findOwnedSubmission(
    submissionId: string,
    memberships: readonly ProviderDeveloperMembership[],
  ): Promise<StoredProviderSubmission | null> {
    const submission = await this.options.submissionRepository.findById(submissionId);
    if (!submission) {
      return null;
    }

    return memberships.some((membership) => membership.providerId === submission.providerId)
      ? submission
      : null;
  }

  private async writeDeniedAudit(
    input: {
      readonly requestId: string;
      readonly user: CurrentUserDetails;
    },
    reason: string,
    providerId: string | null,
  ): Promise<void> {
    await this.options.auditWriter.write({
      eventType: 'developer.provider_submission_access_denied',
      actorUserId: input.user.id,
      targetType: 'provider_submission',
      targetId: providerId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason,
      metadata: {
        decision: 'deny',
        reason,
        ...(providerId ? { providerId } : {}),
      },
    });
  }
}

/**
 * Maps a stored submission to a safe JSON DTO.
 */
export function toProviderSubmissionDto(
  submission: StoredProviderSubmission,
): ProviderSubmissionDto {
  return {
    id: submission.id,
    providerId: submission.providerId,
    createdByUserId: submission.createdByUserId,
    updatedByUserId: submission.updatedByUserId,
    submittedByUserId: submission.submittedByUserId,
    reviewedByUserId: submission.reviewedByUserId,
    status: submission.status,
    providerSlug: submission.providerSlug,
    providerDisplayName: submission.providerDisplayName,
    description: submission.description,
    supportEmail: submission.supportEmail,
    supportUrl: submission.supportUrl,
    businessWebsiteUrl: submission.businessWebsiteUrl,
    documentationUrl: submission.documentationUrl,
    categorySlug: submission.categorySlug,
    businessMetadata: submission.businessMetadata,
    reviewComment: submission.reviewComment,
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    submittedAt: submission.submittedAt?.toISOString() ?? null,
    reviewedAt: submission.reviewedAt?.toISOString() ?? null,
  };
}

function isJsonObject(value: Record<string, unknown>): value is JsonObject {
  return Object.values(value).every(isJsonValue);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  if (typeof value !== 'object') {
    return false;
  }

  const prototype = Reflect.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return false;
  }

  return Object.values(value as Record<string, unknown>).every(isJsonValue);
}
