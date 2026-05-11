import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type {
  AdminMcpEndpointStatusMutation,
  AdminMcpServerStatusMutation,
  AdminMcpToolStatusMutation,
  AdminProviderStatusMutation,
  EndpointEnvironment,
  ProviderStatus,
  RegistryRepository,
} from '@pine-connect/registry';
import { assertProductionEndpointGuardrail } from '@pine-connect/registry';
import {
  writeAdminMcpEndpointStatusAuditEvent,
  writeAdminMcpServerAuditEvent,
  writeAdminMcpToolStatusAuditEvent,
  writeAdminProviderAuditEvent,
} from './admin-registry-audit.js';

type AdminStatusRepository = Pick<
  RegistryRepository,
  | 'updateAdminProviderStatus'
  | 'updateAdminMcpServerStatus'
  | 'getAdminMcpEndpoint'
  | 'updateAdminMcpEndpointStatus'
  | 'updateAdminMcpToolStatus'
>;

/**
 * Dependencies needed to orchestrate status-only admin registry mutations.
 */
export interface AdminStatusServiceOptions {
  /** Registry repository status-only mutation methods. */
  readonly registryRepository: AdminStatusRepository;
  /** Audit writer for safe status mutation events. */
  readonly auditWriter: AuditEventWriter;
  /** Runtime environment written into audit events. */
  readonly environment: PineEnvironment;
}

interface AdminStatusMutationContext {
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly status: ProviderStatus;
}

/**
 * Input accepted when updating provider company status.
 */
export interface UpdateAdminProviderStatusInput extends AdminStatusMutationContext {
  readonly providerSlug: string;
}

/**
 * Input accepted when updating MCP server status.
 */
export interface UpdateAdminMcpServerStatusInput extends AdminStatusMutationContext {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

/**
 * Input accepted when updating MCP endpoint status.
 */
export interface UpdateAdminMcpEndpointStatusInput extends AdminStatusMutationContext {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly environment: EndpointEnvironment;
}

/**
 * Input accepted when updating MCP tool status.
 */
export interface UpdateAdminMcpToolStatusInput extends AdminStatusMutationContext {
  readonly toolId: string;
}

const statusChangedFields = ['status'] as const;

/**
 * Application service for admin-owned status-only registry mutations.
 */
export class AdminStatusService {
  private readonly registryRepository: AdminStatusRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  /**
   * Creates a status service with persistence and audit ports.
   */
  constructor(options: AdminStatusServiceOptions) {
    this.registryRepository = options.registryRepository;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
  }

  /**
   * Updates provider company status and audits successful mutations only.
   */
  async updateProviderStatus(
    input: UpdateAdminProviderStatusInput,
  ): Promise<AdminProviderStatusMutation | null> {
    const provider = await this.registryRepository.updateAdminProviderStatus(
      input.providerSlug,
      input.status,
    );
    if (provider === null) {
      return null;
    }

    await writeAdminProviderAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.provider_status_updated',
      actorUserId: input.actorUserId,
      targetId: provider.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: provider.providerSlug,
      changedFields: statusChangedFields,
      previousStatus: provider.previousStatus,
      newStatus: provider.newStatus,
    });

    return provider;
  }

  /**
   * Updates MCP server status and audits successful mutations only.
   */
  async updateMcpServerStatus(
    input: UpdateAdminMcpServerStatusInput,
  ): Promise<AdminMcpServerStatusMutation | null> {
    const mcpServer = await this.registryRepository.updateAdminMcpServerStatus(
      input.providerSlug,
      input.mcpServerSlug,
      input.status,
    );
    if (mcpServer === null) {
      return null;
    }

    await writeAdminMcpServerAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_server_status_updated',
      actorUserId: input.actorUserId,
      targetId: mcpServer.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: mcpServer.providerSlug,
      mcpServerSlug: mcpServer.mcpServerSlug,
      changedFields: statusChangedFields,
      previousStatus: mcpServer.previousStatus,
      newStatus: mcpServer.newStatus,
      authBoundary: mcpServer.authBoundary,
      categorySlug: mcpServer.categorySlug,
    });

    return mcpServer;
  }

  /**
   * Updates MCP endpoint status and audits successful mutations only.
   */
  async updateMcpEndpointStatus(
    input: UpdateAdminMcpEndpointStatusInput,
  ): Promise<AdminMcpEndpointStatusMutation | null> {
    const existingEndpoint =
      (await this.registryRepository.getAdminMcpEndpoint?.(
        input.providerSlug,
        input.mcpServerSlug,
        input.environment,
      )) ?? null;
    if (existingEndpoint === null) {
      return null;
    }

    assertProductionEndpointGuardrail({
      providerSlug: existingEndpoint.providerSlug,
      mcpServerSlug: existingEndpoint.mcpServerSlug,
      endpointId: existingEndpoint.id,
      environment: existingEndpoint.environment,
      authType: existingEndpoint.authType,
      status: input.status,
    });

    const endpoint = await this.registryRepository.updateAdminMcpEndpointStatus(
      input.providerSlug,
      input.mcpServerSlug,
      input.environment,
      input.status,
    );
    if (endpoint === null) {
      return null;
    }

    await writeAdminMcpEndpointStatusAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_endpoint_status_updated',
      actorUserId: input.actorUserId,
      targetId: endpoint.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: endpoint.providerSlug,
      mcpServerSlug: endpoint.mcpServerSlug,
      endpointEnvironment: endpoint.environment,
      changedFields: statusChangedFields,
      previousStatus: endpoint.previousStatus,
      newStatus: endpoint.newStatus,
    });

    return endpoint;
  }

  /**
   * Updates MCP tool status and audits successful mutations only.
   */
  async updateMcpToolStatus(
    input: UpdateAdminMcpToolStatusInput,
  ): Promise<AdminMcpToolStatusMutation | null> {
    const tool = await this.registryRepository.updateAdminMcpToolStatus(input.toolId, input.status);
    if (tool === null) {
      return null;
    }

    await writeAdminMcpToolStatusAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_tool_status_updated',
      actorUserId: input.actorUserId,
      targetId: tool.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: tool.providerSlug,
      mcpServerSlug: tool.mcpServerSlug,
      wireName: tool.wireName,
      changedFields: statusChangedFields,
      previousStatus: tool.previousStatus,
      newStatus: tool.newStatus,
    });

    return tool;
  }
}
