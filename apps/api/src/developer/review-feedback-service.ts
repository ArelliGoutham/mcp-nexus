import {
  type AuditEventWriter,
  isSensitiveMetadataKey,
  isSensitiveMetadataStringValue,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  StoredSubmissionReviewChecklist,
  StoredSubmissionReviewDetail,
  StoredSubmissionReviewEvent,
  StoredSubmissionReviewQueueItem,
  SubmissionReviewResourceType,
  SubmissionReviewStandardChecklistStatus,
  SubmissionReviewValidationChecklistStatus,
} from '@pine-connect/db';
import type { JsonObject, JsonValue } from '@pine-connect/registry';
import type { CurrentUserDetails } from '../auth/current-user.js';

export interface DeveloperReviewFeedbackRepository {
  readonly listDeveloperFeedbackForUser: (
    userId: string,
  ) => Promise<readonly StoredSubmissionReviewDetail[]>;
  readonly getDeveloperDetail: (input: {
    readonly userId: string;
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }) => Promise<StoredSubmissionReviewDetail | null>;
}

export interface DeveloperReviewFeedbackServiceOptions {
  readonly config: Pick<PineConfig, 'environment'>;
  readonly reviewRepository: DeveloperReviewFeedbackRepository;
  readonly auditWriter: AuditEventWriter;
}

export interface DeveloperReviewQueueItemDto {
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly title: string;
  readonly status: string;
  readonly riskSummary: string;
  readonly validationStatus: string;
  readonly toolPreviewStatus: string;
  readonly securityReviewStatus: string;
  readonly lastActivityAt: string;
}

export interface DeveloperReviewChecklistDto {
  readonly id: string;
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly securityReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly validationReviewStatus: SubmissionReviewValidationChecklistStatus;
  readonly toolPreviewReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly riskReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly productionGateStatus: SubmissionReviewStandardChecklistStatus;
  readonly safeSummary: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DeveloperReviewEventDto {
  readonly id: string;
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: string;
  readonly visibility: 'developer_visible';
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
  readonly createdAt: string;
}

export interface DeveloperReviewDetailDto {
  readonly item: DeveloperReviewQueueItemDto;
  readonly checklist: DeveloperReviewChecklistDto | null;
  readonly validationSummary: { readonly status: string };
  readonly toolPreviewSummary: { readonly status: string };
  readonly events: readonly DeveloperReviewEventDto[];
}

export type DeveloperReviewFeedbackResult =
  | {
      readonly status: 'listed';
      readonly reviews: readonly DeveloperReviewDetailDto[];
    }
  | {
      readonly status: 'found';
      readonly review: DeveloperReviewDetailDto;
    }
  | {
      readonly status: 'denied';
      readonly reason: 'provider_developer_role_required';
    }
  | {
      readonly status: 'not_found';
    };

const developerVisible = 'developer_visible' as const;
const internalRawReviewMetadataKeyPattern =
  /(?:raw.*(?:schema|body)|auth.*metadata|provider.*body)/iu;

/**
 * Reads developer-visible review feedback for provider developer accounts.
 */
export class DeveloperReviewFeedbackService {
  constructor(private readonly options: DeveloperReviewFeedbackServiceOptions) {}

  /**
   * Lists owned submission review feedback safe for provider developers.
   */
  async list(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<DeveloperReviewFeedbackResult> {
    if (!hasProviderDeveloperRole(input.user)) {
      await this.writeDeniedAudit({
        requestId: input.requestId,
        user: input.user,
        targetId: input.user.id,
        reason: 'provider_developer_role_required',
        metadata: {
          scope: 'list',
          safeReasonCode: 'provider_developer_role_required',
        },
      });
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    const details = await this.options.reviewRepository.listDeveloperFeedbackForUser(input.user.id);
    const reviews = details.map(toDeveloperReviewDetailDto);

    await this.writeAccessedAudit({
      requestId: input.requestId,
      user: input.user,
      targetId: input.user.id,
      reason: 'review_feedback_list_accessed',
      metadata: {
        scope: 'list',
        reviewCount: reviews.length,
      },
    });

    return { status: 'listed', reviews };
  }

  /**
   * Reads one owned submission review feedback detail safe for provider developers.
   */
  async getDetail(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<DeveloperReviewFeedbackResult> {
    if (!hasProviderDeveloperRole(input.user)) {
      await this.writeDeniedAudit({
        requestId: input.requestId,
        user: input.user,
        targetId: input.resourceId,
        reason: 'provider_developer_role_required',
        metadata: {
          scope: 'detail',
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          safeReasonCode: 'provider_developer_role_required',
        },
      });
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    const detail = await this.options.reviewRepository.getDeveloperDetail({
      userId: input.user.id,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
    });
    if (detail === null) {
      await this.writeDeniedAudit({
        requestId: input.requestId,
        user: input.user,
        targetId: input.resourceId,
        reason: 'review_feedback_not_found_or_not_owned',
        metadata: {
          scope: 'detail',
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          safeReasonCode: 'review_feedback_not_found_or_not_owned',
        },
      });
      return { status: 'not_found' };
    }

    const review = toDeveloperReviewDetailDto(detail);
    await this.writeAccessedAudit({
      requestId: input.requestId,
      user: input.user,
      targetId: input.resourceId,
      reason: 'review_feedback_detail_accessed',
      metadata: {
        scope: 'detail',
        resourceType: review.item.resourceType,
        resourceId: review.item.resourceId,
        providerId: review.item.providerId,
        providerSlug: review.item.providerSlug,
        submissionStatus: review.item.status,
      },
    });

    return { status: 'found', review };
  }

  private async writeAccessedAudit(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly targetId: string;
    readonly reason: 'review_feedback_list_accessed' | 'review_feedback_detail_accessed';
    readonly metadata: JsonObject;
  }): Promise<void> {
    await this.options.auditWriter.write({
      eventType: 'developer.review_feedback_accessed',
      actorUserId: input.user.id,
      targetType: 'submission_review',
      targetId: input.targetId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: input.reason,
      metadata: {
        safeReasonCode: input.reason,
        ...input.metadata,
      },
    });
  }

  private async writeDeniedAudit(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly targetId: string;
    readonly reason:
      | 'provider_developer_role_required'
      | 'review_feedback_not_found_or_not_owned';
    readonly metadata: JsonObject;
  }): Promise<void> {
    await this.options.auditWriter.write({
      eventType: 'developer.review_feedback_access_denied',
      actorUserId: input.user.id,
      targetType: 'submission_review',
      targetId: input.targetId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason: input.reason,
      metadata: {
        safeReasonCode: input.reason,
        ...input.metadata,
      },
    });
  }
}

function hasProviderDeveloperRole(user: CurrentUserDetails): boolean {
  return user.roles.includes('provider_developer');
}

function toDeveloperReviewDetailDto(
  detail: StoredSubmissionReviewDetail,
): DeveloperReviewDetailDto {
  return {
    item: toQueueItemDto(detail.item),
    checklist: detail.checklist === null ? null : toChecklistDto(detail.checklist),
    validationSummary: { status: detail.item.validationStatus },
    toolPreviewSummary: { status: detail.item.toolPreviewStatus },
    events: detail.events
      .filter((event) => event.visibility === developerVisible)
      .map(toDeveloperEventDto),
  };
}

function toQueueItemDto(item: StoredSubmissionReviewQueueItem): DeveloperReviewQueueItemDto {
  return {
    ...item,
    lastActivityAt: item.lastActivityAt.toISOString(),
  };
}

function toChecklistDto(checklist: StoredSubmissionReviewChecklist): DeveloperReviewChecklistDto {
  return {
    ...checklist,
    createdAt: checklist.createdAt.toISOString(),
    updatedAt: checklist.updatedAt.toISOString(),
  };
}

function toDeveloperEventDto(event: StoredSubmissionReviewEvent): DeveloperReviewEventDto {
  return {
    id: event.id,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    providerId: event.providerId,
    actorUserId: event.actorUserId,
    eventType: event.eventType,
    decision: event.decision,
    visibility: developerVisible,
    safeMessage: event.safeMessage,
    safeReasonCode: event.safeReasonCode,
    metadata: sanitizeReviewMetadata(event.metadata),
    requestId: event.requestId,
    createdAt: event.createdAt.toISOString(),
  };
}

function sanitizeReviewMetadata(metadata: JsonObject): JsonObject {
  const safe: Record<string, JsonValue> = {};

  for (const [key, value] of Object.entries(metadata)) {
    const sanitized = sanitizeReviewMetadataValue(key, value);
    if (sanitized !== undefined) {
      safe[key] = sanitized;
    }
  }

  return safe;
}

function sanitizeReviewMetadataValue(key: string, value: JsonValue): JsonValue | undefined {
  if (isUnsafeReviewMetadataKey(key)) {
    return undefined;
  }

  if (typeof value === 'string') {
    return isSensitiveMetadataStringValue(value) ? undefined : value;
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => sanitizeReviewMetadataValue(key, entry))
      .filter((entry): entry is JsonValue => entry !== undefined);
  }

  if (value !== null && typeof value === 'object') {
    return sanitizeReviewMetadata(value);
  }

  return value;
}

function isUnsafeReviewMetadataKey(key: string): boolean {
  return isSensitiveMetadataKey(key) || internalRawReviewMetadataKeyPattern.test(key);
}
