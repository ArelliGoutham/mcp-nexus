import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  StoredMcpEndpointValidationRun,
  StoredMcpServerSubmission,
} from '@pine-connect/db';
import type { CurrentUserDetails } from '../auth/current-user.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';
import type { DeveloperMcpServerSubmissionRepository } from './mcp-server-submission-service.js';
import type { McpEndpointValidationQueue } from './mcp-endpoint-validation-queue.js';

/**
 * Repository surface required by developer endpoint validation APIs.
 */
export interface DeveloperMcpEndpointValidationRepository {
  /**
   * Creates a queued validation run with safe endpoint snapshots.
   */
  createQueuedRun(input: {
    readonly serverSubmissionId: string;
    readonly endpointSubmissionId: string;
    readonly requestedByUserId: string;
    readonly requestId: string;
  }): Promise<StoredMcpEndpointValidationRun>;

  /**
   * Lists safe validation runs for a developer-owned submission.
   */
  listForDeveloperSubmission(input: {
    readonly submissionId: string;
    readonly userId: string;
  }): Promise<readonly StoredMcpEndpointValidationRun[]>;

  /**
   * Marks a run with a terminal safe status when enqueueing fails.
   */
  completeRun(input: {
    readonly validationRunId: string;
    readonly status: string;
    readonly safeSummary: string | null;
    readonly safeFailureCode: string | null;
    readonly safeFailureMessage: string | null;
    readonly durationMs: number | null;
  }): Promise<StoredMcpEndpointValidationRun | null>;
}

/**
 * Safe validation run DTO returned to provider developers.
 */
export interface McpEndpointValidationRunDto {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly queueJobId: string | null;
  readonly status: StoredMcpEndpointValidationRun['status'];
  readonly environment: StoredMcpEndpointValidationRun['environment'];
  readonly transport: StoredMcpEndpointValidationRun['transport'];
  readonly authType: StoredMcpEndpointValidationRun['authType'];
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly safeSummary: string | null;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly attemptCount: number;
  readonly durationMs: number | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checks: readonly {
    readonly id: string;
    readonly validationRunId: string;
    readonly checkType: StoredMcpEndpointValidationRun['checks'][number]['checkType'];
    readonly status: StoredMcpEndpointValidationRun['checks'][number]['status'];
    readonly safeCode: string | null;
    readonly safeMessage: string | null;
    readonly httpStatus: number | null;
    readonly retryable: boolean;
    readonly durationMs: number | null;
    readonly safeMetadata: StoredMcpEndpointValidationRun['checks'][number]['safeMetadata'];
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
}

/**
 * Developer endpoint validation service result.
 */
export type DeveloperMcpEndpointValidationResult =
  | {
      readonly status: 'listed';
      readonly validationRuns: readonly McpEndpointValidationRunDto[];
    }
  | {
      readonly status: 'queued';
      readonly validationRun: McpEndpointValidationRunDto;
      readonly queueJobId: string;
    }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

const EDITABLE_SUBMISSION_STATUSES = new Set<StoredMcpServerSubmission['status']>([
  'draft',
  'changes_requested',
  'submitted',
]);
const VALIDATABLE_ENDPOINT_STATUSES = new Set<
  StoredMcpServerSubmission['endpoints'][number]['status']
>(['draft', 'active']);

/**
 * Handles developer-owned asynchronous MCP endpoint validation requests.
 */
export class DeveloperMcpEndpointValidationService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly submissionRepository: DeveloperMcpServerSubmissionRepository;
      readonly validationRepository: DeveloperMcpEndpointValidationRepository;
      readonly validationQueue: McpEndpointValidationQueue;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists safe validation runs for one developer-owned MCP server submission.
   */
  async listForSubmission(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
  }): Promise<DeveloperMcpEndpointValidationResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const submission = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!submission) {
      return { status: 'not_found' };
    }

    try {
      return {
        status: 'listed',
        validationRuns: (
          await this.options.validationRepository.listForDeveloperSubmission({
            submissionId: input.submissionId,
            userId: input.user.id,
          })
        ).map(toMcpEndpointValidationRunDto),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Creates and enqueues an asynchronous validation run for one endpoint.
   */
  async requestValidation(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
    readonly endpointSubmissionId: string;
  }): Promise<DeveloperMcpEndpointValidationResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const submission = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!submission) {
      return { status: 'not_found' };
    }

    if (!EDITABLE_SUBMISSION_STATUSES.has(submission.status)) {
      await this.writeDeniedAudit(input, 'editable_submission_required', submission);
      return { status: 'denied', reason: 'editable_submission_required' };
    }

    const endpoint = submission.endpoints.find(
      (candidate) => candidate.id === input.endpointSubmissionId,
    );
    if (!endpoint) {
      return { status: 'not_found' };
    }

    if (!VALIDATABLE_ENDPOINT_STATUSES.has(endpoint.status)) {
      await this.writeDeniedAudit(input, 'validatable_endpoint_required', submission);
      return { status: 'denied', reason: 'validatable_endpoint_required' };
    }

    let validationRun: StoredMcpEndpointValidationRun;
    try {
      validationRun = await this.options.validationRepository.createQueuedRun({
        serverSubmissionId: input.submissionId,
        endpointSubmissionId: input.endpointSubmissionId,
        requestedByUserId: input.user.id,
        requestId: input.requestId,
      });
    } catch {
      return { status: 'unavailable' };
    }

    try {
      const queueResult = await this.options.validationQueue.enqueue({
        validationRunId: validationRun.id,
        requestId: input.requestId,
      });

      await this.options.auditWriter.write({
        eventType: 'developer.mcp_endpoint_validation_requested',
        actorUserId: input.user.id,
        targetType: 'mcp_endpoint_validation_run',
        targetId: validationRun.id,
        requestId: input.requestId,
        environment: this.options.config.environment,
        decision: 'allow',
        reason: 'mcp_endpoint_validation_requested',
        metadata: {
          decision: 'allow',
          reason: 'mcp_endpoint_validation_requested',
          providerId: submission.providerId,
          providerSlug: submission.providerSlug,
          mcpServerSlug: submission.mcpServerSlug,
          serverSubmissionId: input.submissionId,
          endpointSubmissionId: input.endpointSubmissionId,
          validationRunId: validationRun.id,
          endpointEnvironment: endpoint.environment,
          transport: endpoint.transport,
          authType: endpoint.authType,
        },
      });

      return {
        status: 'queued',
        validationRun: toMcpEndpointValidationRunDto(validationRun),
        queueJobId: queueResult.jobId,
      };
    } catch {
      await this.options.validationRepository.completeRun({
        validationRunId: validationRun.id,
        status: 'blocked',
        safeSummary: 'Validation could not be queued.',
        safeFailureCode: 'validation_queue_unavailable',
        safeFailureMessage: 'Pine Connect could not queue endpoint validation. Try again shortly.',
        durationMs: null,
      });

      return { status: 'unavailable' };
    }
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<
    | { readonly status: 'allowed'; readonly memberships: readonly ProviderDeveloperMembership[] }
    | Extract<DeveloperMcpEndpointValidationResult, { readonly status: 'denied' | 'unavailable' }>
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
  ): Promise<StoredMcpServerSubmission | null> {
    const existing = await this.options.submissionRepository.findById(submissionId);
    if (!existing) {
      return null;
    }

    return memberships.some((membership) => membership.providerId === existing.providerId)
      ? existing
      : null;
  }

  private writeDeniedAudit(
    input: { readonly requestId: string; readonly user: CurrentUserDetails },
    reason: string,
    submission: StoredMcpServerSubmission | null,
  ): Promise<void> {
    return this.options.auditWriter.write({
      eventType: 'developer.mcp_endpoint_validation_access_denied',
      actorUserId: input.user.id,
      targetType: 'mcp_endpoint_validation_run',
      targetId: null,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason,
      metadata: {
        decision: 'deny',
        reason,
        providerId: submission?.providerId ?? null,
        providerSlug: submission?.providerSlug ?? null,
        mcpServerSlug: submission?.mcpServerSlug ?? null,
      },
    });
  }
}

export function toMcpEndpointValidationRunDto(
  run: StoredMcpEndpointValidationRun,
): McpEndpointValidationRunDto {
  return {
    id: run.id,
    serverSubmissionId: run.serverSubmissionId,
    endpointSubmissionId: run.endpointSubmissionId,
    providerId: run.providerId,
    requestedByUserId: run.requestedByUserId,
    requestId: run.requestId,
    queueJobId: run.queueJobId,
    status: run.status,
    environment: run.environment,
    transport: run.transport,
    authType: run.authType,
    endpointHost: run.endpointHost,
    endpointPath: run.endpointPath,
    safeSummary: run.safeSummary,
    safeFailureCode: run.safeFailureCode,
    safeFailureMessage: run.safeFailureMessage,
    attemptCount: run.attemptCount,
    durationMs: run.durationMs,
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    checks: run.checks.map((check) => ({
      id: check.id,
      validationRunId: check.validationRunId,
      checkType: check.checkType,
      status: check.status,
      safeCode: check.safeCode,
      safeMessage: check.safeMessage,
      httpStatus: check.httpStatus,
      retryable: check.retryable,
      durationMs: check.durationMs,
      safeMetadata: check.safeMetadata,
      createdAt: check.createdAt.toISOString(),
      updatedAt: check.updatedAt.toISOString(),
    })),
  };
}
