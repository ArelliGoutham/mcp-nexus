import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  McpToolPreviewBackendTarget,
  McpToolPreviewSuggestedDefaultPermission,
  McpToolPreviewSuggestedRiskLevel,
  StoredMcpEndpointValidationRun,
  StoredMcpServerSubmission,
  StoredMcpToolPreviewRun,
  StoredMcpToolPreviewSuggestion,
} from '@pine-connect/db';
import type { ProviderMcpClient } from '@pine-connect/router';
import type { CurrentUserDetails } from '../auth/current-user.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';
import type { DeveloperMcpServerSubmissionRepository } from './mcp-server-submission-service.js';
import { sanitizeMcpToolPreviewTools } from './mcp-tool-preview-sanitizer.js';

/**
 * Repository surface required by developer MCP tool preview APIs.
 */
export interface DeveloperMcpToolPreviewRepository {
  createRun(input: {
    readonly serverSubmissionId: string;
    readonly endpointSubmissionId: string;
    readonly validationRunId: string | null;
    readonly requestedByUserId: string;
    readonly requestId: string;
  }): Promise<StoredMcpToolPreviewRun>;

  completeRunWithItems(input: {
    readonly previewRunId: string;
    readonly status: string;
    readonly safeFailureCode: string | null;
    readonly safeFailureMessage: string | null;
    readonly items: readonly {
      readonly nativeName: string;
      readonly wireName: string;
      readonly displayName: string;
      readonly description: string | null;
      readonly inputSchema: StoredMcpToolPreviewRun['items'][number]['inputSchema'];
      readonly outputSchema: StoredMcpToolPreviewRun['items'][number]['outputSchema'];
      readonly schemaFingerprint: string;
      readonly maskingStatus: StoredMcpToolPreviewRun['items'][number]['maskingStatus'];
      readonly safeWarnings: readonly string[];
    }[];
  }): Promise<StoredMcpToolPreviewRun>;

  listForDeveloperSubmission(input: {
    readonly submissionId: string;
    readonly userId: string;
  }): Promise<readonly StoredMcpToolPreviewRun[]>;

  upsertSuggestionForDeveloper(input: {
    readonly previewItemId: string;
    readonly userId: string;
    readonly suggestedDisplayName: string | null;
    readonly suggestedDescription: string | null;
    readonly suggestedCategorySlug: string | null;
    readonly suggestedRiskLevel: McpToolPreviewSuggestedRiskLevel | null;
    readonly suggestedDefaultPermission: McpToolPreviewSuggestedDefaultPermission | null;
    readonly developerNotes: string | null;
  }): Promise<StoredMcpToolPreviewSuggestion>;

  findBackendTargetByEndpointSubmissionId(input: {
    readonly serverSubmissionId: string;
    readonly endpointSubmissionId: string;
  }): Promise<McpToolPreviewBackendTarget | null>;
}

/**
 * Validation repository surface required to gate preview calls.
 */
export interface DeveloperMcpToolPreviewValidationRepository {
  findLatestByEndpointSubmissionId(
    endpointSubmissionId: string,
  ): Promise<StoredMcpEndpointValidationRun | null>;
}

/**
 * Safe preview run DTO returned to provider developers.
 */
export interface McpToolPreviewRunDto {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly validationRunId: string | null;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly status: StoredMcpToolPreviewRun['status'];
  readonly environment: StoredMcpToolPreviewRun['environment'];
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly toolCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  readonly importedAt: string | null;
  readonly importedByUserId: string | null;
  readonly items: readonly {
    readonly id: string;
    readonly previewRunId: string;
    readonly nativeName: string;
    readonly wireName: string;
    readonly displayName: string;
    readonly description: string | null;
    readonly inputSchema: StoredMcpToolPreviewRun['items'][number]['inputSchema'];
    readonly outputSchema: StoredMcpToolPreviewRun['items'][number]['outputSchema'];
    readonly schemaFingerprint: string;
    readonly maskingStatus: StoredMcpToolPreviewRun['items'][number]['maskingStatus'];
    readonly safeWarnings: readonly string[];
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly suggestion: StoredMcpToolPreviewRun['items'][number]['suggestion'] extends infer S
      ? S extends null
        ? null
        : {
            readonly id: string;
            readonly previewItemId: string;
            readonly suggestedDisplayName: string | null;
            readonly suggestedDescription: string | null;
            readonly suggestedCategorySlug: string | null;
            readonly suggestedRiskLevel: string | null;
            readonly suggestedDefaultPermission: string | null;
            readonly developerNotes: string | null;
            readonly updatedByUserId: string;
            readonly createdAt: string;
            readonly updatedAt: string;
          } | null
      : null;
  }[];
}

export interface McpToolPreviewSuggestionDto {
  readonly id: string;
  readonly previewItemId: string;
  readonly suggestedDisplayName: string | null;
  readonly suggestedDescription: string | null;
  readonly suggestedCategorySlug: string | null;
  readonly suggestedRiskLevel: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes: string | null;
  readonly updatedByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DeveloperMcpToolPreviewSuggestionInput {
  readonly suggestedDisplayName?: string | null;
  readonly suggestedDescription?: string | null;
  readonly suggestedCategorySlug?: string | null;
  readonly suggestedRiskLevel?: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission?: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes?: string | null;
}

export type DeveloperMcpToolPreviewResult =
  | {
      readonly status: 'listed';
      readonly previewRuns: readonly McpToolPreviewRunDto[];
    }
  | {
      readonly status: 'completed';
      readonly previewRun: McpToolPreviewRunDto;
    }
  | {
      readonly status: 'suggestion_updated';
      readonly suggestion: McpToolPreviewSuggestionDto;
    }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable'; readonly reason?: string; readonly previewRunId?: string };

const EDITABLE_SUBMISSION_STATUSES = new Set<StoredMcpServerSubmission['status']>([
  'draft',
  'changes_requested',
  'submitted',
]);
const PREVIEWABLE_ENDPOINT_STATUSES = new Set<
  StoredMcpServerSubmission['endpoints'][number]['status']
>(['draft', 'active']);

/**
 * Handles developer-owned MCP tools/list previews with safe persistence.
 */
export class DeveloperMcpToolPreviewService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment' | 'endpointValidation' | 'toolPreview'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly submissionRepository: DeveloperMcpServerSubmissionRepository;
      readonly validationRepository: DeveloperMcpToolPreviewValidationRepository;
      readonly previewRepository: DeveloperMcpToolPreviewRepository;
      readonly providerClient: ProviderMcpClient;
      readonly auditWriter: AuditEventWriter;
      readonly now?: () => Date;
    },
  ) {}

  async listForSubmission(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
  }): Promise<DeveloperMcpToolPreviewResult> {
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
        previewRuns: (
          await this.options.previewRepository.listForDeveloperSubmission({
            submissionId: input.submissionId,
            userId: input.user.id,
          })
        ).map(toMcpToolPreviewRunDto),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  async requestPreview(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
    readonly endpointSubmissionId: string;
  }): Promise<DeveloperMcpToolPreviewResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const submission = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!submission) {
      return { status: 'not_found' };
    }

    if (!EDITABLE_SUBMISSION_STATUSES.has(submission.status)) {
      await this.writeDeniedAudit(input, 'editable_submission_required', submission, null);
      return { status: 'denied', reason: 'editable_submission_required' };
    }

    const endpoint = submission.endpoints.find(
      (candidate) => candidate.id === input.endpointSubmissionId,
    );
    if (!endpoint) {
      return { status: 'not_found' };
    }

    if (!PREVIEWABLE_ENDPOINT_STATUSES.has(endpoint.status)) {
      await this.writeDeniedAudit(input, 'previewable_endpoint_required', submission, null);
      return { status: 'denied', reason: 'previewable_endpoint_required' };
    }

    const latestValidation = await this.options.validationRepository
      .findLatestByEndpointSubmissionId(input.endpointSubmissionId)
      .catch(() => null);
    const validationRunId = this.resolveValidationGate(latestValidation, endpoint.environment);
    if (validationRunId.status === 'denied') {
      await this.writeDeniedAudit(input, validationRunId.reason, submission, null);
      return validationRunId;
    }

    if (endpoint.authType === 'oauth2') {
      await this.writeDeniedAudit(input, 'provider_auth_required_for_preview', submission, null);
      return { status: 'denied', reason: 'provider_auth_required_for_preview' };
    }

    const target = await this.options.previewRepository
      .findBackendTargetByEndpointSubmissionId({
        serverSubmissionId: input.submissionId,
        endpointSubmissionId: input.endpointSubmissionId,
      })
      .catch(() => null);
    if (!target) {
      return { status: 'not_found' };
    }

    let previewRun: StoredMcpToolPreviewRun;
    try {
      previewRun = await this.options.previewRepository.createRun({
        serverSubmissionId: input.submissionId,
        endpointSubmissionId: input.endpointSubmissionId,
        validationRunId: validationRunId.validationRunId,
        requestedByUserId: input.user.id,
        requestId: input.requestId,
      });
    } catch {
      return { status: 'unavailable' };
    }

    if (!this.options.providerClient.listTools) {
      await this.completePreviewFailure(previewRun.id, {
        status: 'failed',
        safeFailureCode: 'provider_tools_list_unavailable',
        safeFailureMessage: 'Provider MCP tool discovery is not available.',
      });
      return {
        status: 'unavailable',
        reason: 'provider_tools_list_unavailable',
        previewRunId: previewRun.id,
      };
    }

    const discovery = await this.options.providerClient.listTools({
      endpointUrl: target.endpointUrl,
      requestId: input.requestId,
      providerToken: null,
    });
    if (!discovery.ok) {
      await this.completePreviewFailure(previewRun.id, {
        status: 'failed',
        safeFailureCode: discovery.error.code,
        safeFailureMessage: discovery.error.message,
      });
      return {
        status: 'unavailable',
        reason: discovery.error.code,
        previewRunId: previewRun.id,
      };
    }

    const sanitized = sanitizeMcpToolPreviewTools({
      providerSlug: target.providerSlug,
      mcpServerSlug: target.mcpServerSlug,
      tools: discovery.tools,
      config: this.options.config.toolPreview,
    });
    if (!sanitized.ok) {
      await this.completePreviewFailure(previewRun.id, {
        status: 'blocked',
        safeFailureCode: sanitized.safeFailureCode,
        safeFailureMessage: sanitized.safeFailureMessage,
      });
      return {
        status: 'unavailable',
        reason: sanitized.safeFailureCode,
        previewRunId: previewRun.id,
      };
    }

    try {
      const completedRun = await this.options.previewRepository.completeRunWithItems({
        previewRunId: previewRun.id,
        status: 'completed',
        safeFailureCode: null,
        safeFailureMessage: null,
        items: sanitized.items,
      });

      await this.options.auditWriter.write({
        eventType: 'developer.mcp_tool_preview_requested',
        actorUserId: input.user.id,
        targetType: 'mcp_tool_preview_run',
        targetId: previewRun.id,
        requestId: input.requestId,
        environment: this.options.config.environment,
        decision: 'allow',
        reason: 'mcp_tool_preview_requested',
        metadata: {
          decision: 'allow',
          reason: 'mcp_tool_preview_requested',
          providerId: submission.providerId,
          providerSlug: submission.providerSlug,
          mcpServerSlug: submission.mcpServerSlug,
          serverSubmissionId: input.submissionId,
          endpointSubmissionId: input.endpointSubmissionId,
          previewRunId: previewRun.id,
          validationRunId: validationRunId.validationRunId,
          endpointEnvironment: endpoint.environment,
          transport: endpoint.transport,
          authType: endpoint.authType,
          toolCount: completedRun.toolCount,
        },
      });

      return {
        status: 'completed',
        previewRun: toMcpToolPreviewRunDto(completedRun),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  async updateSuggestion(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly previewItemId: string;
    readonly body: DeveloperMcpToolPreviewSuggestionInput;
  }): Promise<DeveloperMcpToolPreviewResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const changedFields = Object.entries(input.body)
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field);

    try {
      const suggestion = await this.options.previewRepository.upsertSuggestionForDeveloper({
        previewItemId: input.previewItemId,
        userId: input.user.id,
        suggestedDisplayName: input.body.suggestedDisplayName ?? null,
        suggestedDescription: input.body.suggestedDescription ?? null,
        suggestedCategorySlug: input.body.suggestedCategorySlug ?? null,
        suggestedRiskLevel: input.body.suggestedRiskLevel ?? null,
        suggestedDefaultPermission: input.body.suggestedDefaultPermission ?? null,
        developerNotes: input.body.developerNotes ?? null,
      });

      await this.options.auditWriter.write({
        eventType: 'developer.mcp_tool_preview_suggestion_updated',
        actorUserId: input.user.id,
        targetType: 'mcp_tool_preview_item',
        targetId: input.previewItemId,
        requestId: input.requestId,
        environment: this.options.config.environment,
        decision: 'allow',
        reason: 'mcp_tool_preview_suggestion_updated',
        metadata: {
          decision: 'allow',
          reason: 'mcp_tool_preview_suggestion_updated',
          previewItemId: input.previewItemId,
          changedFields,
        },
      });

      return {
        status: 'suggestion_updated',
        suggestion: toMcpToolPreviewSuggestionDto(suggestion),
      };
    } catch (error) {
      if (error instanceof Error && /preview item/i.test(error.message)) {
        await this.writeDeniedAudit(input, 'preview_item_not_owned_or_editable', null, null);
        return { status: 'denied', reason: 'preview_item_not_owned_or_editable' };
      }

      return { status: 'unavailable' };
    }
  }

  private async completePreviewFailure(
    previewRunId: string,
    input: {
      readonly status: 'failed' | 'blocked';
      readonly safeFailureCode: string;
      readonly safeFailureMessage: string;
    },
  ): Promise<void> {
    await this.options.previewRepository
      .completeRunWithItems({
        previewRunId,
        status: input.status,
        safeFailureCode: input.safeFailureCode,
        safeFailureMessage: input.safeFailureMessage,
        items: [],
      })
      .catch(() => undefined);
  }

  private resolveValidationGate(
    latestValidation: StoredMcpEndpointValidationRun | null,
    endpointEnvironment: StoredMcpServerSubmission['endpoints'][number]['environment'],
  ):
    | { readonly status: 'allowed'; readonly validationRunId: string | null }
    | { readonly status: 'denied'; readonly reason: string } {
    if (latestValidation?.status === 'passed' && this.validationRunIsFresh(latestValidation)) {
      return { status: 'allowed', validationRunId: latestValidation.id };
    }

    if (
      this.options.config.toolPreview.allowLowerEnvironmentPreviewWithoutValidation &&
      (this.options.config.environment === 'local' || this.options.config.environment === 'dev') &&
      endpointEnvironment !== 'prod'
    ) {
      return { status: 'allowed', validationRunId: null };
    }

    return { status: 'denied', reason: 'fresh_passed_validation_required' };
  }

  private validationRunIsFresh(run: StoredMcpEndpointValidationRun): boolean {
    const timestamp = run.completedAt ?? run.updatedAt ?? run.createdAt;
    const ageMs = (this.options.now?.() ?? new Date()).getTime() - timestamp.getTime();
    return ageMs <= this.options.config.endpointValidation.staleAfterSeconds * 1000;
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<
    | { readonly status: 'allowed'; readonly memberships: readonly ProviderDeveloperMembership[] }
    | Extract<DeveloperMcpToolPreviewResult, { readonly status: 'denied' | 'unavailable' }>
  > {
    if (!input.user.roles.includes('provider_developer')) {
      await this.writeDeniedAudit(input, 'provider_developer_role_required', null, null);
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    try {
      const memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
      if (memberships.length === 0) {
        await this.writeDeniedAudit(input, 'active_provider_membership_required', null, null);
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
    previewRunId: string | null,
  ): Promise<void> {
    return this.options.auditWriter.write({
      eventType: 'developer.mcp_tool_preview_access_denied',
      actorUserId: input.user.id,
      targetType: 'mcp_tool_preview_run',
      targetId: previewRunId,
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

export function toMcpToolPreviewSuggestionDto(
  suggestion: StoredMcpToolPreviewSuggestion,
): McpToolPreviewSuggestionDto {
  return {
    id: suggestion.id,
    previewItemId: suggestion.previewItemId,
    suggestedDisplayName: suggestion.suggestedDisplayName,
    suggestedDescription: suggestion.suggestedDescription,
    suggestedCategorySlug: suggestion.suggestedCategorySlug,
    suggestedRiskLevel: suggestion.suggestedRiskLevel,
    suggestedDefaultPermission: suggestion.suggestedDefaultPermission,
    developerNotes: suggestion.developerNotes,
    updatedByUserId: suggestion.updatedByUserId,
    createdAt: suggestion.createdAt.toISOString(),
    updatedAt: suggestion.updatedAt.toISOString(),
  };
}

export function toMcpToolPreviewRunDto(run: StoredMcpToolPreviewRun): McpToolPreviewRunDto {
  return {
    id: run.id,
    serverSubmissionId: run.serverSubmissionId,
    endpointSubmissionId: run.endpointSubmissionId,
    validationRunId: run.validationRunId,
    providerId: run.providerId,
    requestedByUserId: run.requestedByUserId,
    requestId: run.requestId,
    status: run.status,
    environment: run.environment,
    safeFailureCode: run.safeFailureCode,
    safeFailureMessage: run.safeFailureMessage,
    toolCount: run.toolCount,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    completedAt: run.completedAt?.toISOString() ?? null,
    importedAt: run.importedAt?.toISOString() ?? null,
    importedByUserId: run.importedByUserId,
    items: run.items.map((item) => ({
      id: item.id,
      previewRunId: item.previewRunId,
      nativeName: item.nativeName,
      wireName: item.wireName,
      displayName: item.displayName,
      description: item.description,
      inputSchema: item.inputSchema,
      outputSchema: item.outputSchema,
      schemaFingerprint: item.schemaFingerprint,
      maskingStatus: item.maskingStatus,
      safeWarnings: item.safeWarnings,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      suggestion: item.suggestion
        ? {
            id: item.suggestion.id,
            previewItemId: item.suggestion.previewItemId,
            suggestedDisplayName: item.suggestion.suggestedDisplayName,
            suggestedDescription: item.suggestion.suggestedDescription,
            suggestedCategorySlug: item.suggestion.suggestedCategorySlug,
            suggestedRiskLevel: item.suggestion.suggestedRiskLevel,
            suggestedDefaultPermission: item.suggestion.suggestedDefaultPermission,
            developerNotes: item.suggestion.developerNotes,
            updatedByUserId: item.suggestion.updatedByUserId,
            createdAt: item.suggestion.createdAt.toISOString(),
            updatedAt: item.suggestion.updatedAt.toISOString(),
          }
        : null,
    })),
  };
}
