import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  McpToolPreviewAdminImportTarget,
  StoredMcpToolPreviewRun,
} from '@pine-connect/db';
import type {
  AdminMcpToolSummary,
  DiscoveredMcpToolInput,
  RegistryRepository,
} from '@pine-connect/registry';
import type { CurrentUserDetails } from '../auth/current-user.js';
import {
  toMcpToolPreviewRunDto,
  type McpToolPreviewRunDto,
} from '../developer/mcp-tool-preview-service.js';
import type { AdminAccess } from './admin-rbac.js';

/**
 * Repository surface required by admin preview review and import APIs.
 */
export interface AdminMcpToolPreviewRepository {
  listForAdminSubmission(submissionId: string): Promise<readonly StoredMcpToolPreviewRun[]>;
  findImportTargetForAdminRun(
    previewRunId: string,
  ): Promise<McpToolPreviewAdminImportTarget | null>;
  markImported(input: {
    readonly previewRunId: string;
    readonly importedByUserId: string;
  }): Promise<StoredMcpToolPreviewRun | null>;
}

type AdminMcpToolPreviewRegistryRepository = Pick<
  RegistryRepository,
  'recordDiscoveredMcpTools'
>;

export type AdminMcpToolPreviewImportResult =
  | {
      readonly status: 'listed';
      readonly previewRuns: readonly McpToolPreviewRunDto[];
    }
  | {
      readonly status: 'imported';
      readonly previewRun: McpToolPreviewRunDto;
      readonly tools: readonly AdminMcpToolSummary[];
    }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

const SECURITY_REVIEW_RISK_LEVELS = new Set(['high', 'restricted']);

/**
 * Handles admin review of sanitized MCP tools/list preview runs and imports
 * clean evidence into the existing draft hidden ask-user tool review workflow.
 */
export class AdminMcpToolPreviewImportService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly previewRepository: AdminMcpToolPreviewRepository;
      readonly registryRepository: AdminMcpToolPreviewRegistryRepository;
      readonly auditWriter: AuditEventWriter;
      readonly now?: () => Date;
    },
  ) {}

  async listForSubmission(submissionId: string): Promise<AdminMcpToolPreviewImportResult> {
    const previewRuns = await this.options.previewRepository.listForAdminSubmission(submissionId);
    return {
      status: 'listed',
      previewRuns: previewRuns.map(toAdminMcpToolPreviewRunDto),
    };
  }

  async importPreviewRun(input: {
    readonly requestId: string;
    readonly actor: CurrentUserDetails;
    readonly adminAccess: AdminAccess;
    readonly previewRunId: string;
  }): Promise<AdminMcpToolPreviewImportResult> {
    if (!input.adminAccess.canMutateRegistry) {
      await this.writeDeniedAudit(input, null, 'admin_registry_mutation_denied');
      return { status: 'denied', reason: 'admin_registry_mutation_denied' };
    }

    const target = await this.options.previewRepository.findImportTargetForAdminRun(
      input.previewRunId,
    );
    if (!target) {
      return { status: 'not_found' };
    }

    const previewRun = target.previewRun;
    if (previewRun.status !== 'completed') {
      await this.writeDeniedAudit(input, target, 'completed_preview_required');
      return { status: 'denied', reason: 'completed_preview_required' };
    }

    if (previewRun.items.some((item) => item.maskingStatus === 'rejected')) {
      await this.writeDeniedAudit(input, target, 'preview_contains_rejected_items');
      return { status: 'denied', reason: 'preview_contains_rejected_items' };
    }

    if (!input.adminAccess.canViewSecurity && hasSecurityReviewSuggestion(previewRun)) {
      await this.writeDeniedAudit(
        input,
        target,
        'security_admin_required_for_high_risk_preview_import',
      );
      return {
        status: 'denied',
        reason: 'security_admin_required_for_high_risk_preview_import',
      };
    }

    const tools = await this.options.registryRepository.recordDiscoveredMcpTools(
      target.providerSlug,
      target.mcpServerSlug,
      previewRun.items.map(toDiscoveredToolInput),
      this.options.now?.() ?? new Date(),
    );
    const importedRun = await this.options.previewRepository.markImported({
      previewRunId: previewRun.id,
      importedByUserId: input.actor.id,
    });
    if (!importedRun) {
      return { status: 'unavailable' };
    }

    await this.options.auditWriter.write({
      eventType: 'admin.mcp_tool_preview_imported',
      actorUserId: input.actor.id,
      targetType: 'mcp_tool_preview_run',
      targetId: previewRun.id,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'mcp_tool_preview_imported',
      metadata: buildSafeAuditMetadata(target, 'allow', 'mcp_tool_preview_imported', {
        importedToolCount: tools.length,
      }),
    });

    return {
      status: 'imported',
      previewRun: toAdminMcpToolPreviewRunDto(importedRun),
      tools,
    };
  }

  private writeDeniedAudit(
    input: {
      readonly requestId: string;
      readonly actor: CurrentUserDetails;
      readonly previewRunId: string;
    },
    target: McpToolPreviewAdminImportTarget | null,
    reason: string,
  ): Promise<void> {
    return this.options.auditWriter.write({
      eventType: 'admin.mcp_tool_preview_import_denied',
      actorUserId: input.actor.id,
      targetType: 'mcp_tool_preview_run',
      targetId: target?.previewRun.id ?? input.previewRunId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason,
      metadata: target
        ? buildSafeAuditMetadata(target, 'deny', reason, { importedToolCount: 0 })
        : {
            decision: 'deny',
            reason,
            previewRunId: input.previewRunId,
            importedToolCount: 0,
          },
    });
  }
}

function toDiscoveredToolInput(
  item: StoredMcpToolPreviewRun['items'][number],
): DiscoveredMcpToolInput {
  return {
    name: item.nativeName,
    wireName: item.wireName,
    displayName: item.suggestion?.suggestedDisplayName ?? item.displayName,
    description: item.suggestion?.suggestedDescription ?? item.description,
    inputSchema: item.inputSchema,
    outputSchema: item.outputSchema,
    requiredScopes: [],
  };
}

function hasSecurityReviewSuggestion(previewRun: StoredMcpToolPreviewRun): boolean {
  return previewRun.items.some((item) =>
    item.suggestion?.suggestedRiskLevel
      ? SECURITY_REVIEW_RISK_LEVELS.has(item.suggestion.suggestedRiskLevel)
      : false,
  );
}

function buildSafeAuditMetadata(
  target: McpToolPreviewAdminImportTarget,
  decision: 'allow' | 'deny',
  reason: string,
  counts: { readonly importedToolCount: number },
) {
  const previewRun = target.previewRun;
  return {
    decision,
    reason,
    previewRunId: previewRun.id,
    serverSubmissionId: previewRun.serverSubmissionId,
    endpointSubmissionId: previewRun.endpointSubmissionId,
    validationRunId: previewRun.validationRunId,
    providerSlug: target.providerSlug,
    mcpServerSlug: target.mcpServerSlug,
    previewItemCount: previewRun.items.length,
    importedToolCount: counts.importedToolCount,
    rejectedItemCount: previewRun.items.filter((item) => item.maskingStatus === 'rejected')
      .length,
    highRiskSuggestionCount: previewRun.items.filter((item) =>
      item.suggestion?.suggestedRiskLevel
        ? SECURITY_REVIEW_RISK_LEVELS.has(item.suggestion.suggestedRiskLevel)
        : false,
    ).length,
  };
}

function toAdminMcpToolPreviewRunDto(run: StoredMcpToolPreviewRun): McpToolPreviewRunDto {
  const dto = toMcpToolPreviewRunDto(run);
  return {
    ...dto,
    items: dto.items.map((item) => ({
      ...item,
      suggestion: item.suggestion
        ? {
            ...item.suggestion,
            developerNotes: null,
          }
        : null,
    })),
  };
}
