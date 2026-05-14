import type { AuditEventType, AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  StoredMcpEndpointValidationRun,
  McpServerSubmissionPromotionDetails,
  ReviewMcpServerSubmissionInput,
  StoredMcpServerSubmission,
} from '@pine-connect/db';
import type { RegistryRepository } from '@pine-connect/registry';
import { z } from 'zod';
import type { AdminAccess } from './admin-rbac.js';
import type { CurrentUserDetails } from '../auth/current-user.js';
import {
  type McpServerSubmissionDto,
  toMcpServerSubmissionDto,
} from '../developer/mcp-server-submission-service.js';
import {
  type McpEndpointValidationRunDto,
  toMcpEndpointValidationRunDto,
} from '../developer/mcp-endpoint-validation-service.js';

/**
 * Repository surface required by admin MCP server submission review APIs.
 */
export interface AdminMcpServerSubmissionRepository {
  /**
   * Lists MCP server submissions for admin review views.
   */
  listForAdminReview(): Promise<readonly StoredMcpServerSubmission[]>;

  /**
   * Reads one safe MCP server submission before review decisions.
   */
  findById(submissionId: string): Promise<StoredMcpServerSubmission | null>;

  /**
   * Reads backend-only promotion details after RBAC checks pass.
   */
  findPromotionDetailsById(
    submissionId: string,
  ): Promise<McpServerSubmissionPromotionDetails | null>;

  /**
   * Applies a validated review state transition.
   */
  reviewSubmission(input: ReviewMcpServerSubmissionInput): Promise<StoredMcpServerSubmission | null>;
}

/**
 * Repository surface required by admin validation evidence and approval gates.
 */
export interface AdminMcpEndpointValidationRepository {
  /**
   * Lists safe validation evidence for admin review views.
   */
  listForAdminSubmission(
    submissionId: string,
  ): Promise<readonly StoredMcpEndpointValidationRun[]>;

  /**
   * Finds the latest safe validation run for one endpoint submission.
   */
  findLatestByEndpointSubmissionId(
    endpointSubmissionId: string,
  ): Promise<StoredMcpEndpointValidationRun | null>;
}

const reviewCommentSchema = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);
const validationOverrideReasonSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .nullable()
  .optional()
  .default(null);

/**
 * Validates admin MCP server submission review decisions.
 */
export const adminMcpServerSubmissionReviewSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'request_changes']),
    reviewComment: reviewCommentSchema,
    validationOverrideReason: validationOverrideReasonSchema,
  })
  .strict();

type AdminMcpServerSubmissionReviewInput = z.infer<
  typeof adminMcpServerSubmissionReviewSchema
>;

type McpServerSubmissionReviewAuditEventType = Extract<
  AuditEventType,
  | 'admin.mcp_server_submission_approved'
  | 'admin.mcp_server_submission_rejected'
  | 'admin.mcp_server_submission_changes_requested'
>;

/**
 * Admin MCP server submission review result.
 */
export type AdminMcpServerSubmissionReviewResult =
  | { readonly status: 'allowed'; readonly submission: McpServerSubmissionDto }
  | { readonly status: 'listed'; readonly submissions: readonly McpServerSubmissionDto[] }
  | {
      readonly status: 'validation_runs_listed';
      readonly validationRuns: readonly McpEndpointValidationRunDto[];
    }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' };

/**
 * Handles Pine admin review and registry promotion for MCP server submissions.
 */
export class AdminMcpServerSubmissionReviewService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment' | 'endpointValidation'>;
      readonly submissionRepository: AdminMcpServerSubmissionRepository;
      readonly validationRepository: AdminMcpEndpointValidationRepository;
      readonly registryRepository: Pick<RegistryRepository, 'upsertMcpServer' | 'upsertMcpEndpoint'>;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists safe MCP server submissions for admin review views.
   */
  async listSubmissions(): Promise<AdminMcpServerSubmissionReviewResult> {
    return {
      status: 'listed',
      submissions: (await this.options.submissionRepository.listForAdminReview()).map(
        toMcpServerSubmissionDto,
      ),
    };
  }

  /**
   * Lists safe validation evidence for one MCP server submission under review.
   */
  async listValidationRuns(
    submissionId: string,
  ): Promise<AdminMcpServerSubmissionReviewResult> {
    const existing = await this.options.submissionRepository.findById(submissionId);
    if (!existing) {
      return { status: 'not_found' };
    }

    return {
      status: 'validation_runs_listed',
      validationRuns: (
        await this.options.validationRepository.listForAdminSubmission(submissionId)
      ).map(toMcpEndpointValidationRunDto),
    };
  }

  /**
   * Applies an admin review decision and promotes approved records into the registry.
   */
  async review(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly adminAccess: AdminAccess;
    readonly submissionId: string;
    readonly body: AdminMcpServerSubmissionReviewInput;
  }): Promise<AdminMcpServerSubmissionReviewResult> {
    const existing = await this.options.submissionRepository.findById(input.submissionId);
    if (!existing || existing.status !== 'submitted') {
      return { status: 'not_found' };
    }

    if (
      input.body.decision === 'approve' &&
      existing.endpoints.some((endpoint) => endpoint.environment === 'prod') &&
      !input.adminAccess.canViewSecurity
    ) {
      return { status: 'denied', reason: 'security_admin_required_for_prod_endpoint' };
    }

    const transition = toReviewTransition(input.body.decision);
    const validationGate =
      transition.status === 'approved'
        ? await this.resolveApprovalValidationGate(existing, input)
        : { status: 'allowed', override: false } as const;
    if (validationGate.status === 'denied') {
      return { status: 'denied', reason: validationGate.reason };
    }

    await this.options.auditWriter.write({
      eventType: transition.eventType,
      actorUserId: input.actor.id,
      targetType: 'mcp_server_submission',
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
        mcpServerSlug: existing.mcpServerSlug,
        endpointCount: existing.endpoints.length,
        endpointEnvironments: existing.endpoints.map((endpoint) => endpoint.environment),
        submissionStatus: existing.status,
        reviewStatus: transition.status,
        validationOverride: validationGate.override,
        validationOverrideReasonLength: validationGate.override
          ? validationGate.overrideReasonLength
          : null,
      },
    });

    if (transition.status === 'approved') {
      const promotionDetails =
        await this.options.submissionRepository.findPromotionDetailsById(input.submissionId);
      if (!promotionDetails) {
        return { status: 'not_found' };
      }

      await this.promoteToRegistry(promotionDetails);
    }

    const submission = await this.options.submissionRepository.reviewSubmission({
      submissionId: input.submissionId,
      reviewedByUserId: input.actor.id,
      status: transition.status,
      reviewComment: input.body.reviewComment,
    });

    return submission
      ? { status: 'allowed', submission: toMcpServerSubmissionDto(submission) }
      : { status: 'not_found' };
  }

  private async promoteToRegistry(details: McpServerSubmissionPromotionDetails): Promise<void> {
    await this.options.registryRepository.upsertMcpServer({
      providerSlug: details.providerSlug,
      slug: details.mcpServerSlug,
      displayName: details.mcpServerDisplayName,
      description: details.description,
      categorySlug: details.categorySlug,
      authBoundary: details.authBoundary,
      status: 'active',
    });

    for (const endpoint of details.endpoints) {
      await this.options.registryRepository.upsertMcpEndpoint({
        providerSlug: details.providerSlug,
        mcpServerSlug: details.mcpServerSlug,
        environment: endpoint.environment,
        endpointUrl: endpoint.endpointUrl,
        transport: endpoint.transport,
        authType: endpoint.authType,
        authConfigRef: endpoint.authConfigRef,
        status: endpoint.status === 'draft' ? 'active' : endpoint.status,
      });
    }
  }

  private async resolveApprovalValidationGate(
    submission: StoredMcpServerSubmission,
    input: {
      readonly adminAccess: AdminAccess;
      readonly body: AdminMcpServerSubmissionReviewInput;
    },
  ): Promise<
    | { readonly status: 'allowed'; readonly override: false }
    | {
        readonly status: 'allowed';
        readonly override: true;
        readonly overrideReasonLength: number;
      }
    | { readonly status: 'denied'; readonly reason: string }
  > {
    const failedReason = await this.findValidationBlockReason(submission);
    if (!failedReason) {
      return { status: 'allowed', override: false };
    }

    if (!input.body.validationOverrideReason) {
      return { status: 'denied', reason: failedReason };
    }

    if (!input.adminAccess.canViewSecurity) {
      return {
        status: 'denied',
        reason: 'security_admin_required_for_validation_override',
      };
    }

    return {
      status: 'allowed',
      override: true,
      overrideReasonLength: input.body.validationOverrideReason.length,
    };
  }

  private async findValidationBlockReason(
    submission: StoredMcpServerSubmission,
  ): Promise<string | null> {
    for (const endpoint of submission.endpoints) {
      const validationRun =
        await this.options.validationRepository.findLatestByEndpointSubmissionId(endpoint.id);
      if (!validationRun) {
        return 'endpoint_validation_required';
      }

      if (validationRun.status !== 'passed' || !validationRun.completedAt) {
        return 'endpoint_validation_not_passed';
      }

      const ageMs = Date.now() - validationRun.completedAt.getTime();
      const staleAfterMs = this.options.config.endpointValidation.staleAfterSeconds * 1000;
      if (ageMs > staleAfterMs) {
        return 'endpoint_validation_stale';
      }
    }

    return null;
  }
}

function toReviewTransition(decision: AdminMcpServerSubmissionReviewInput['decision']): {
  readonly status: ReviewMcpServerSubmissionInput['status'];
  readonly eventType: McpServerSubmissionReviewAuditEventType;
  readonly reason: string;
} {
  if (decision === 'approve') {
    return {
      status: 'approved',
      eventType: 'admin.mcp_server_submission_approved',
      reason: 'mcp_server_submission_approved',
    };
  }

  if (decision === 'reject') {
    return {
      status: 'rejected',
      eventType: 'admin.mcp_server_submission_rejected',
      reason: 'mcp_server_submission_rejected',
    };
  }

  return {
    status: 'changes_requested',
    eventType: 'admin.mcp_server_submission_changes_requested',
    reason: 'mcp_server_submission_changes_requested',
  };
}
