import {
  type AuditEventWriter,
  isSensitiveMetadataKey,
  isSensitiveMetadataStringValue,
} from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  CreateSubmissionReviewEventInput,
  StoredSubmissionReviewChecklist,
  StoredSubmissionReviewDetail,
  StoredSubmissionReviewEvent,
  StoredSubmissionReviewQueueItem,
  SubmissionReviewDecision,
  SubmissionReviewResourceType,
  SubmissionReviewStandardChecklistStatus,
  SubmissionReviewValidationChecklistStatus,
  SubmissionReviewVisibility,
  UpsertSubmissionReviewChecklistInput,
} from '@pine-connect/db';
import type { JsonObject, JsonValue } from '@pine-connect/registry';
import type { AdminAccess } from './admin-rbac.js';
import type { AdminMcpServerSubmissionReviewService } from './admin-mcp-server-submission-review-service.js';
import type { AdminProviderSubmissionReviewService } from './admin-provider-submission-review-service.js';
import type { CurrentUserDetails } from '../auth/current-user.js';

export type ReviewWorkflowResourceType = SubmissionReviewResourceType;
export type ReviewWorkflowDecision = SubmissionReviewDecision;
export type ReviewWorkflowVisibility = SubmissionReviewVisibility;
export type ReviewWorkflowStandardChecklistStatus =
  SubmissionReviewStandardChecklistStatus;
export type ReviewWorkflowValidationChecklistStatus =
  SubmissionReviewValidationChecklistStatus;

export interface SafeReviewCommentInput {
  readonly visibility: ReviewWorkflowVisibility;
  readonly message: string;
}

export type SafeReviewCommentDeniedReason =
  | 'review_comment_empty'
  | 'review_comment_too_long'
  | 'review_comment_contains_sensitive_material'
  | 'developer_visible_review_comment_contains_url';

export interface SafeReviewComment {
  readonly visibility: ReviewWorkflowVisibility;
  readonly safeMessage: string;
}

export type SafeReviewCommentResult =
  | {
      readonly status: 'allowed';
      readonly comment: SafeReviewComment;
    }
  | {
      readonly status: 'denied';
      readonly reason: SafeReviewCommentDeniedReason;
    };

export interface SubmissionReviewWorkflowRepository {
  readonly listQueueSummaries: () => Promise<readonly StoredSubmissionReviewQueueItem[]>;
  readonly getAdminDetail: (input: {
    readonly resourceType: ReviewWorkflowResourceType;
    readonly resourceId: string;
  }) => Promise<StoredSubmissionReviewDetail | null>;
  readonly createEvent: (
    input: CreateSubmissionReviewEventInput,
  ) => Promise<StoredSubmissionReviewEvent>;
  readonly upsertChecklist: (
    input: UpsertSubmissionReviewChecklistInput,
  ) => Promise<StoredSubmissionReviewChecklist>;
}

export interface AdminReviewWorkflowServiceOptions {
  readonly config: Pick<PineConfig, 'environment'>;
  readonly reviewRepository: SubmissionReviewWorkflowRepository;
  readonly auditWriter: AuditEventWriter;
  readonly providerSubmissionReviewService: Pick<AdminProviderSubmissionReviewService, 'review'>;
  readonly mcpServerSubmissionReviewService: Pick<AdminMcpServerSubmissionReviewService, 'review'>;
}

export interface SubmissionReviewQueueItemDto {
  readonly resourceType: ReviewWorkflowResourceType;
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

export interface SubmissionReviewChecklistDto {
  readonly id: string;
  readonly resourceType: ReviewWorkflowResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly securityReviewStatus: ReviewWorkflowStandardChecklistStatus;
  readonly validationReviewStatus: ReviewWorkflowValidationChecklistStatus;
  readonly toolPreviewReviewStatus: ReviewWorkflowStandardChecklistStatus;
  readonly riskReviewStatus: ReviewWorkflowStandardChecklistStatus;
  readonly productionGateStatus: ReviewWorkflowStandardChecklistStatus;
  readonly safeSummary: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SubmissionReviewEventDto {
  readonly id: string;
  readonly resourceType: ReviewWorkflowResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: ReviewWorkflowDecision;
  readonly visibility: ReviewWorkflowVisibility;
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
  readonly createdAt: string;
}

export interface SubmissionReviewEvidenceSummaryDto {
  readonly status: string;
}

export interface SubmissionReviewDetailDto {
  readonly item: SubmissionReviewQueueItemDto;
  readonly checklist: SubmissionReviewChecklistDto | null;
  readonly validationSummary: SubmissionReviewEvidenceSummaryDto;
  readonly toolPreviewSummary: SubmissionReviewEvidenceSummaryDto;
  readonly events: readonly SubmissionReviewEventDto[];
}

export type AdminReviewQueueResult = {
  readonly status: 'listed';
  readonly reviews: readonly SubmissionReviewQueueItemDto[];
};

export type AdminReviewDetailResult =
  | {
      readonly status: 'found';
      readonly review: SubmissionReviewDetailDto;
    }
  | {
      readonly status: 'not_found';
    };

export interface AdminReviewCommentBody {
  readonly visibility: ReviewWorkflowVisibility;
  readonly message: string;
}

export type AdminReviewCommentResult =
  | {
      readonly status: 'allowed';
      readonly event: SubmissionReviewEventDto;
    }
  | {
      readonly status: 'denied';
      readonly reason: SafeReviewCommentDeniedReason;
    }
  | {
      readonly status: 'not_found';
    };

export interface AdminReviewChecklistPatch {
  readonly securityReviewStatus?: ReviewWorkflowStandardChecklistStatus | undefined;
  readonly validationReviewStatus?: ReviewWorkflowValidationChecklistStatus | undefined;
  readonly toolPreviewReviewStatus?: ReviewWorkflowStandardChecklistStatus | undefined;
  readonly riskReviewStatus?: ReviewWorkflowStandardChecklistStatus | undefined;
  readonly productionGateStatus?: ReviewWorkflowStandardChecklistStatus | undefined;
  readonly safeSummary?: string | null | undefined;
}

export type AdminReviewChecklistResult =
  | {
      readonly status: 'allowed';
      readonly checklist: SubmissionReviewChecklistDto;
    }
  | {
      readonly status: 'denied';
      readonly reason: SafeReviewCommentDeniedReason | 'security_admin_required_for_review_checklist';
    }
  | {
      readonly status: 'not_found';
    };

export interface AdminReviewDecisionBody {
  readonly decision: 'approve' | 'reject' | 'request_changes';
  readonly message?: string | null | undefined;
}

export type AdminReviewDecisionResult =
  | {
      readonly status: 'allowed';
      readonly submission: unknown;
      readonly event: SubmissionReviewEventDto;
    }
  | {
      readonly status: 'denied';
      readonly reason: string;
    }
  | {
      readonly status: 'not_found';
    };

const maxReviewCommentChars = 2_000;
const endpointUrlPattern = /\bhttps?:\/\/[^\s"'<>]+/iu;
const internalRawReviewMetadataKeyPattern =
  /(?:raw.*(?:schema|body)|auth.*metadata|provider.*body)/iu;
const sensitiveReviewCommentPatterns = [
  /\b(?:authorization:\s*)?bearer\s+[A-Za-z0-9._~+/=-]+/iu,
  /\b(?:cookie|set-cookie)\s*:/iu,
  /\bapi[_\s-]?key\b\s*[:=]\s*\S+/iu,
  /\bpassword\b\s*[:=]\s*\S+/iu,
  /\b(?:authorization|auth|oauth)[_\s-]?code\b\s*[:=]\s*\S+/iu,
  /\bclient[_\s-]?secret\b\s*[:=]\s*\S+/iu,
  /(?:^|[\s"'])(?:eyJ[A-Za-z0-9_-]{5,})\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:$|[\s"',])/u,
] as const;

/**
 * Application service for the unified submission review workflow.
 */
export class AdminReviewWorkflowService {
  constructor(private readonly options: AdminReviewWorkflowServiceOptions) {}

  /**
   * Lists safe provider and MCP submission review queue rows.
   */
  async listQueue(): Promise<AdminReviewQueueResult> {
    const reviews = await this.options.reviewRepository.listQueueSummaries();

    return {
      status: 'listed',
      reviews: reviews.map(toQueueItemDto),
    };
  }

  /**
   * Reads one safe admin submission review detail.
   */
  async getDetail(input: {
    readonly resourceType: ReviewWorkflowResourceType;
    readonly resourceId: string;
  }): Promise<AdminReviewDetailResult> {
    const detail = await this.options.reviewRepository.getAdminDetail(input);
    if (detail === null) {
      return { status: 'not_found' };
    }

    return {
      status: 'found',
      review: toDetailDto(detail),
    };
  }

  /**
   * Adds a safe internal or developer-visible review comment.
   */
  async addComment(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly resourceType: ReviewWorkflowResourceType;
    readonly resourceId: string;
    readonly body: AdminReviewCommentBody;
  }): Promise<AdminReviewCommentResult> {
    const detail = await this.options.reviewRepository.getAdminDetail(input);
    if (detail === null) {
      return { status: 'not_found' };
    }

    const comment = buildSafeReviewComment(input.body);
    if (comment.status === 'denied') {
      return comment;
    }

    const event = await this.options.reviewRepository.createEvent({
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: detail.item.providerId,
      actorUserId: input.actor.id,
      eventType: 'review.comment_added',
      decision: 'none',
      visibility: comment.comment.visibility,
      safeMessage: comment.comment.safeMessage,
      safeReasonCode: 'review_comment_added',
      metadata: {
        providerSlug: detail.item.providerSlug,
        submissionStatus: detail.item.status,
        visibility: comment.comment.visibility,
        messageLength: comment.comment.safeMessage.length,
      },
      requestId: input.requestId,
    });

    await this.writeAudit({
      eventType: 'admin.review_comment_added',
      actor: input.actor,
      resource: detail.item,
      targetId: input.resourceId,
      requestId: input.requestId,
      decision: 'allow',
      reason: 'review_comment_added',
      metadata: {
        visibility: comment.comment.visibility,
        messageLength: comment.comment.safeMessage.length,
      },
    });

    return { status: 'allowed', event: toEventDto(event) };
  }

  /**
   * Updates the current review checklist state for one resource.
   */
  async updateChecklist(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly adminAccess: AdminAccess;
    readonly resourceType: ReviewWorkflowResourceType;
    readonly resourceId: string;
    readonly body: AdminReviewChecklistPatch;
  }): Promise<AdminReviewChecklistResult> {
    const detail = await this.options.reviewRepository.getAdminDetail(input);
    if (detail === null) {
      return { status: 'not_found' };
    }

    const changedFields = changedChecklistFields(input.body);
    if (requiresSecurityVisibleAdmin(input.body) && !input.adminAccess.canViewSecurity) {
      return { status: 'denied', reason: 'security_admin_required_for_review_checklist' };
    }

    const safeSummaryResult = normalizeSafeSummary(input.body.safeSummary);
    if (safeSummaryResult.status === 'denied') {
      return { status: 'denied', reason: safeSummaryResult.reason };
    }

    const checklist = await this.options.reviewRepository.upsertChecklist({
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: detail.item.providerId,
      securityReviewStatus:
        input.body.securityReviewStatus ??
        detail.checklist?.securityReviewStatus ??
        'not_required',
      validationReviewStatus:
        input.body.validationReviewStatus ??
        detail.checklist?.validationReviewStatus ??
        'not_required',
      toolPreviewReviewStatus:
        input.body.toolPreviewReviewStatus ??
        detail.checklist?.toolPreviewReviewStatus ??
        'not_required',
      riskReviewStatus:
        input.body.riskReviewStatus ??
        detail.checklist?.riskReviewStatus ??
        'not_required',
      productionGateStatus:
        input.body.productionGateStatus ??
        detail.checklist?.productionGateStatus ??
        'not_required',
      safeSummary:
        safeSummaryResult.status === 'provided'
          ? safeSummaryResult.safeSummary
          : detail.checklist?.safeSummary ?? null,
      updatedByUserId: input.actor.id,
    });

    await this.options.reviewRepository.createEvent({
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: detail.item.providerId,
      actorUserId: input.actor.id,
      eventType: 'review.checklist_updated',
      decision: 'none',
      visibility: 'internal',
      safeMessage: null,
      safeReasonCode: 'review_checklist_updated',
      metadata: {
        providerSlug: detail.item.providerSlug,
        submissionStatus: detail.item.status,
        changedFields: [...changedFields],
        checklistStatuses: checklistStatusMetadata(checklist),
      },
      requestId: input.requestId,
    });

    await this.writeAudit({
      eventType: 'admin.review_checklist_updated',
      actor: input.actor,
      resource: detail.item,
      targetId: input.resourceId,
      requestId: input.requestId,
      decision: 'allow',
      reason: 'review_checklist_updated',
      metadata: {
        changedFields: [...changedFields],
        checklistStatuses: checklistStatusMetadata(checklist),
      },
    });

    return { status: 'allowed', checklist: toChecklistDto(checklist) };
  }

  /**
   * Applies a review decision through the existing provider/MCP promotion paths.
   */
  async applyDecision(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly adminAccess: AdminAccess;
    readonly resourceType: ReviewWorkflowResourceType;
    readonly resourceId: string;
    readonly body: AdminReviewDecisionBody;
  }): Promise<AdminReviewDecisionResult> {
    const detail = await this.options.reviewRepository.getAdminDetail(input);
    if (detail === null) {
      return { status: 'not_found' };
    }

    const safeFeedback = normalizeDecisionFeedback(input.body);
    if (safeFeedback.status === 'denied') {
      await this.writeDecisionDeniedAudit(input, detail.item, safeFeedback.reason);
      return { status: 'denied', reason: safeFeedback.reason };
    }

    if (input.body.decision === 'approve') {
      const approvalGate = checkApprovalGate(detail, input.adminAccess);
      if (approvalGate.status === 'denied') {
        await this.writeDecisionDeniedAudit(input, detail.item, approvalGate.reason);
        return approvalGate;
      }
    }

    const reviewResult =
      input.resourceType === 'provider_submission'
        ? await this.options.providerSubmissionReviewService.review({
            requestId: input.requestId,
            actor: input.actor,
            submissionId: input.resourceId,
            body: {
              decision: input.body.decision,
              reviewComment: safeFeedback.safeMessage,
            },
          })
        : await this.options.mcpServerSubmissionReviewService.review({
            requestId: input.requestId,
            actor: input.actor,
            adminAccess: input.adminAccess,
            submissionId: input.resourceId,
            body: {
              decision: input.body.decision,
              reviewComment: safeFeedback.safeMessage,
              validationOverrideReason:
                detail.checklist?.validationReviewStatus === 'overridden'
                  ? safeFeedback.safeMessage ??
                    'Validation override approved by security checklist.'
                  : null,
            },
          });

    if (reviewResult.status === 'not_found') {
      return { status: 'not_found' };
    }
    if (reviewResult.status === 'denied') {
      await this.writeDecisionDeniedAudit(input, detail.item, reviewResult.reason);
      return { status: 'denied', reason: reviewResult.reason };
    }
    if (reviewResult.status !== 'allowed') {
      return { status: 'not_found' };
    }

    const reason = decisionReason(input.body.decision);
    const event = await this.options.reviewRepository.createEvent({
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      providerId: detail.item.providerId,
      actorUserId: input.actor.id,
      eventType: 'review.decision_applied',
      decision: 'allow',
      visibility: safeFeedback.safeMessage === null ? 'internal' : 'developer_visible',
      safeMessage: safeFeedback.safeMessage,
      safeReasonCode: reason,
      metadata: {
        providerSlug: detail.item.providerSlug,
        submissionStatus: detail.item.status,
        reviewDecision: input.body.decision,
      },
      requestId: input.requestId,
    });

    return {
      status: 'allowed',
      submission: reviewResult.submission,
      event: toEventDto(event),
    };
  }

  private async writeDecisionDeniedAudit(
    input: {
      readonly requestId: string;
      readonly actor: CurrentUserDetails;
      readonly resourceType: ReviewWorkflowResourceType;
      readonly resourceId: string;
      readonly body: AdminReviewDecisionBody;
    },
    resource: StoredSubmissionReviewQueueItem,
    reason: string,
  ): Promise<void> {
    await this.writeAudit({
      eventType: 'admin.review_decision_denied',
      actor: input.actor,
      resource,
      targetId: input.resourceId,
      requestId: input.requestId,
      decision: 'deny',
      reason,
      metadata: {
        reviewDecision: input.body.decision,
        safeReasonCode: reason,
      },
    });
  }

  private async writeAudit(input: {
    readonly eventType:
      | 'admin.review_comment_added'
      | 'admin.review_checklist_updated'
      | 'admin.review_decision_denied';
    readonly actor: CurrentUserDetails;
    readonly resource: StoredSubmissionReviewQueueItem;
    readonly targetId: string;
    readonly requestId: string;
    readonly decision: 'allow' | 'deny';
    readonly reason: string;
    readonly metadata: JsonObject;
  }): Promise<void> {
    await this.options.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.actor.id,
      targetType: 'submission_review',
      targetId: input.targetId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: input.decision,
      reason: input.reason,
      metadata: {
        resourceType: input.resource.resourceType,
        resourceId: input.resource.resourceId,
        providerId: input.resource.providerId,
        providerSlug: input.resource.providerSlug,
        submissionStatus: input.resource.status,
        ...input.metadata,
      },
    });
  }
}

/**
 * Validates and normalizes review comments before persistence.
 *
 * This function rejects ambiguous masked comments; callers should persist only
 * the returned `safeMessage` when status is `allowed`.
 */
export function buildSafeReviewComment(
  input: SafeReviewCommentInput,
): SafeReviewCommentResult {
  const message = input.message.trim();
  if (message.length === 0) {
    return { status: 'denied', reason: 'review_comment_empty' };
  }
  if (message.length > maxReviewCommentChars) {
    return { status: 'denied', reason: 'review_comment_too_long' };
  }
  if (
    message.includes('\u0000') ||
    sensitiveReviewCommentPatterns.some((pattern) => pattern.test(message))
  ) {
    return {
      status: 'denied',
      reason: 'review_comment_contains_sensitive_material',
    };
  }
  if (
    input.visibility === 'developer_visible' &&
    endpointUrlPattern.test(message)
  ) {
    return {
      status: 'denied',
      reason: 'developer_visible_review_comment_contains_url',
    };
  }

  return {
    status: 'allowed',
    comment: {
      visibility: input.visibility,
      safeMessage: message,
    },
  };
}

function toDetailDto(detail: StoredSubmissionReviewDetail): SubmissionReviewDetailDto {
  return {
    item: toQueueItemDto(detail.item),
    checklist: detail.checklist === null ? null : toChecklistDto(detail.checklist),
    validationSummary: { status: detail.item.validationStatus },
    toolPreviewSummary: { status: detail.item.toolPreviewStatus },
    events: detail.events.map(toEventDto),
  };
}

function toQueueItemDto(item: StoredSubmissionReviewQueueItem): SubmissionReviewQueueItemDto {
  return {
    ...item,
    lastActivityAt: item.lastActivityAt.toISOString(),
  };
}

function toChecklistDto(checklist: StoredSubmissionReviewChecklist): SubmissionReviewChecklistDto {
  return {
    ...checklist,
    createdAt: checklist.createdAt.toISOString(),
    updatedAt: checklist.updatedAt.toISOString(),
  };
}

function toEventDto(event: StoredSubmissionReviewEvent): SubmissionReviewEventDto {
  return {
    ...event,
    metadata: sanitizeReviewMetadata(event.metadata),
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
    const values = value
      .map((entry) => sanitizeReviewMetadataValue(key, entry))
      .filter((entry): entry is JsonValue => entry !== undefined);

    return values;
  }

  if (value !== null && typeof value === 'object') {
    return sanitizeReviewMetadata(value);
  }

  return value;
}

function isUnsafeReviewMetadataKey(key: string): boolean {
  return isSensitiveMetadataKey(key) || internalRawReviewMetadataKeyPattern.test(key);
}

function normalizeSafeSummary(
  safeSummary: string | null | undefined,
):
  | { readonly status: 'absent' }
  | { readonly status: 'provided'; readonly safeSummary: string | null }
  | { readonly status: 'denied'; readonly reason: SafeReviewCommentDeniedReason } {
  if (safeSummary === undefined) {
    return { status: 'absent' };
  }
  if (safeSummary === null) {
    return { status: 'provided', safeSummary: null };
  }

  const result = buildSafeReviewComment({
    visibility: 'developer_visible',
    message: safeSummary,
  });
  if (result.status === 'denied') {
    return result;
  }

  return { status: 'provided', safeSummary: result.comment.safeMessage };
}

function normalizeDecisionFeedback(
  body: AdminReviewDecisionBody,
):
  | { readonly status: 'allowed'; readonly safeMessage: string | null }
  | {
      readonly status: 'denied';
      readonly reason:
        | SafeReviewCommentDeniedReason
        | 'developer_visible_review_feedback_required';
    } {
  if (body.message === undefined || body.message === null) {
    return body.decision === 'request_changes'
      ? { status: 'denied', reason: 'developer_visible_review_feedback_required' }
      : { status: 'allowed', safeMessage: null };
  }

  const result = buildSafeReviewComment({
    visibility: 'developer_visible',
    message: body.message,
  });
  if (result.status === 'denied') {
    return result;
  }

  return { status: 'allowed', safeMessage: result.comment.safeMessage };
}

function checkApprovalGate(
  detail: StoredSubmissionReviewDetail,
  adminAccess: AdminAccess,
):
  | { readonly status: 'allowed' }
  | {
      readonly status: 'denied';
      readonly reason:
        | 'review_gates_not_passed'
        | 'security_admin_required_for_review_decision';
    } {
  const checklist = detail.checklist;
  if (checklist === null) {
    return { status: 'allowed' };
  }

  if (
    !adminAccess.canViewSecurity &&
    (checklist.productionGateStatus !== 'not_required' ||
      checklist.riskReviewStatus !== 'not_required' ||
      checklist.securityReviewStatus !== 'not_required' ||
      checklist.validationReviewStatus === 'overridden')
  ) {
    return { status: 'denied', reason: 'security_admin_required_for_review_decision' };
  }

  const standardStatuses = [
    checklist.securityReviewStatus,
    checklist.toolPreviewReviewStatus,
    checklist.riskReviewStatus,
    checklist.productionGateStatus,
  ];
  if (standardStatuses.some((status) => status !== 'not_required' && status !== 'passed')) {
    return { status: 'denied', reason: 'review_gates_not_passed' };
  }
  if (
    !['not_required', 'passed', 'overridden'].includes(checklist.validationReviewStatus)
  ) {
    return { status: 'denied', reason: 'review_gates_not_passed' };
  }

  return { status: 'allowed' };
}

function requiresSecurityVisibleAdmin(body: AdminReviewChecklistPatch): boolean {
  return (
    body.securityReviewStatus !== undefined ||
    body.riskReviewStatus !== undefined ||
    body.productionGateStatus !== undefined ||
    body.validationReviewStatus === 'overridden'
  );
}

function changedChecklistFields(body: AdminReviewChecklistPatch): readonly string[] {
  return [
    'securityReviewStatus',
    'validationReviewStatus',
    'toolPreviewReviewStatus',
    'riskReviewStatus',
    'productionGateStatus',
    'safeSummary',
  ].filter((field) => Object.hasOwn(body, field));
}

function checklistStatusMetadata(checklist: StoredSubmissionReviewChecklist): JsonObject {
  return {
    securityReviewStatus: checklist.securityReviewStatus,
    validationReviewStatus: checklist.validationReviewStatus,
    toolPreviewReviewStatus: checklist.toolPreviewReviewStatus,
    riskReviewStatus: checklist.riskReviewStatus,
    productionGateStatus: checklist.productionGateStatus,
  };
}

function decisionReason(decision: AdminReviewDecisionBody['decision']): string {
  if (decision === 'approve') {
    return 'review_decision_approved';
  }
  if (decision === 'reject') {
    return 'review_decision_rejected';
  }
  return 'review_decision_changes_requested';
}
