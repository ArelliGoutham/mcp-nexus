import type { AuditEventType, AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  ReviewProviderSubmissionInput,
  StoredProviderSubmission,
} from '@pine-connect/db';
import type { ProviderUpdateInput, RegistryRepository } from '@pine-connect/registry';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';
import {
  type ProviderSubmissionDto,
  toProviderSubmissionDto,
} from '../developer/provider-submission-service.js';

/**
 * Repository surface required by admin provider submission review APIs.
 */
export interface AdminProviderSubmissionRepository {
  /**
   * Lists provider submission drafts, review queue items, and review history.
   */
  listForAdminReview(): Promise<readonly StoredProviderSubmission[]>;

  /**
   * Reads one provider submission before review transitions.
   */
  findById(submissionId: string): Promise<StoredProviderSubmission | null>;

  /**
   * Applies a validated review state transition.
   */
  reviewSubmission(input: ReviewProviderSubmissionInput): Promise<StoredProviderSubmission | null>;
}

const reviewCommentSchema = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);

/**
 * Validates admin provider submission review decisions.
 */
export const adminProviderSubmissionReviewSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'request_changes']),
    reviewComment: reviewCommentSchema,
  })
  .strict();

type AdminProviderSubmissionReviewInput = z.infer<
  typeof adminProviderSubmissionReviewSchema
>;

type ProviderSubmissionReviewAuditEventType = Extract<
  AuditEventType,
  | 'admin.provider_submission_approved'
  | 'admin.provider_submission_rejected'
  | 'admin.provider_submission_changes_requested'
>;

/**
 * Admin provider submission review result.
 */
export type AdminProviderSubmissionReviewResult =
  | { readonly status: 'allowed'; readonly submission: ProviderSubmissionDto }
  | { readonly status: 'listed'; readonly submissions: readonly ProviderSubmissionDto[] }
  | { readonly status: 'not_found' };

/**
 * Handles Pine admin provider profile review workflows.
 */
export class AdminProviderSubmissionReviewService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly submissionRepository: AdminProviderSubmissionRepository;
      readonly registryRepository: Pick<RegistryRepository, 'updateAdminProvider'>;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists provider submissions for admin review views.
   */
  async listSubmissions(): Promise<AdminProviderSubmissionReviewResult> {
    return {
      status: 'listed',
      submissions: (await this.options.submissionRepository.listForAdminReview()).map(
        toProviderSubmissionDto,
      ),
    };
  }

  /**
   * Applies an admin review decision to a submitted provider profile.
   */
  async review(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly submissionId: string;
    readonly body: AdminProviderSubmissionReviewInput;
  }): Promise<AdminProviderSubmissionReviewResult> {
    const existing = await this.options.submissionRepository.findById(input.submissionId);
    if (!existing || existing.status !== 'submitted') {
      return { status: 'not_found' };
    }

    const transition = toReviewTransition(input.body.decision);
    await this.options.auditWriter.write({
      eventType: transition.eventType,
      actorUserId: input.actor.id,
      targetType: 'provider_submission',
      targetId: input.submissionId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: transition.reason,
      metadata: {
        decision: 'allow',
        reason: transition.reason,
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        submissionStatus: existing.status,
        reviewStatus: transition.status,
      },
    });

    if (transition.status === 'approved') {
      const providerInput: ProviderUpdateInput = {
        displayName: existing.providerDisplayName,
        description: existing.description,
        status: 'active',
      };
      const provider = await this.options.registryRepository.updateAdminProvider(
        existing.providerSlug,
        providerInput,
      );
      if (!provider) {
        return { status: 'not_found' };
      }
    }

    const submission = await this.options.submissionRepository.reviewSubmission({
      submissionId: input.submissionId,
      reviewedByUserId: input.actor.id,
      status: transition.status,
      reviewComment: input.body.reviewComment,
    });

    return submission
      ? { status: 'allowed', submission: toProviderSubmissionDto(submission) }
      : { status: 'not_found' };
  }
}

function toReviewTransition(decision: AdminProviderSubmissionReviewInput['decision']): {
  readonly status: ReviewProviderSubmissionInput['status'];
  readonly eventType: ProviderSubmissionReviewAuditEventType;
  readonly reason: string;
} {
  if (decision === 'approve') {
    return {
      status: 'approved',
      eventType: 'admin.provider_submission_approved',
      reason: 'provider_submission_approved',
    };
  }

  if (decision === 'reject') {
    return {
      status: 'rejected',
      eventType: 'admin.provider_submission_rejected',
      reason: 'provider_submission_rejected',
    };
  }

  return {
    status: 'changes_requested',
    eventType: 'admin.provider_submission_changes_requested',
    reason: 'provider_submission_changes_requested',
  };
}
