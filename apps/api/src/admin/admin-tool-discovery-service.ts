import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import {
  discoveredMcpToolInputSchema,
  type AdminMcpToolSummary,
  type DiscoveredMcpToolInput,
  type EndpointEnvironment,
  type McpToolUpdateInput,
  type RegistryRepository,
} from '@pine-connect/registry';
import type { ProviderMcpClient, ProviderMcpSafeError } from '@pine-connect/router';
import {
  writeAdminMcpToolDiscoveryAuditEvent,
  writeAdminMcpToolMetadataUpdateAuditEvent,
} from './admin-registry-audit.js';

type AdminToolDiscoveryRepository = Pick<
  RegistryRepository,
  | 'getMcpServerWithTools'
  | 'recordDiscoveredMcpTools'
  | 'listAdminMcpTools'
  | 'updateAdminMcpTool'
>;

type AdminToolDiscoveryErrorCode =
  | 'mcp_server_not_found'
  | 'mcp_endpoint_not_found'
  | 'provider_auth_required_for_discovery'
  | ProviderMcpSafeError['code'];

interface AdminToolDiscoveryError {
  readonly code: AdminToolDiscoveryErrorCode;
  readonly message: string;
  readonly status?: number;
  readonly retryable: boolean;
}

/**
 * Dependencies needed to orchestrate safe admin MCP tool discovery and review.
 */
export interface AdminToolDiscoveryServiceOptions {
  readonly registryRepository: AdminToolDiscoveryRepository;
  readonly providerClient: ProviderMcpClient;
  readonly auditWriter: AuditEventWriter;
  readonly environment: PineEnvironment;
  readonly now: () => Date;
}

/**
 * Input accepted when an admin discovers tools from one configured MCP endpoint.
 */
export interface DiscoverAdminMcpToolsInput {
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointEnvironment: EndpointEnvironment;
}

/**
 * Input accepted when an admin updates reviewed MCP tool metadata.
 */
export interface UpdateAdminMcpToolMetadataInput {
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly toolId: string;
  readonly input: McpToolUpdateInput;
}

/**
 * Safe result returned by admin MCP tool discovery.
 */
export type DiscoverAdminMcpToolsResult =
  | {
      readonly ok: true;
      readonly tools: readonly AdminMcpToolSummary[];
    }
  | {
      readonly ok: false;
      readonly error: AdminToolDiscoveryError;
    };

const toolUpdateFields = [
  'displayName',
  'description',
  'riskLevel',
  'defaultPermission',
  'defaultVisibility',
  'status',
] as const;

/**
 * Application service for admin-owned MCP tool discovery and metadata review.
 */
export class AdminToolDiscoveryService {
  private readonly registryRepository: AdminToolDiscoveryRepository;
  private readonly providerClient: ProviderMcpClient;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;
  private readonly now: () => Date;

  constructor(options: AdminToolDiscoveryServiceOptions) {
    this.registryRepository = options.registryRepository;
    this.providerClient = options.providerClient;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
    this.now = options.now;
  }

  /**
   * Discovers tools from one configured no-auth MCP endpoint and persists sanitized metadata.
   */
  async discoverTools(input: DiscoverAdminMcpToolsInput): Promise<DiscoverAdminMcpToolsResult> {
    const server = await this.registryRepository.getMcpServerWithTools(
      input.providerSlug,
      input.mcpServerSlug,
    );
    if (server === null) {
      return {
        ok: false,
        error: {
          code: 'mcp_server_not_found',
          message: 'Pine Connect could not find that MCP server.',
          retryable: false,
        },
      };
    }

    const endpoint = server.endpoints.find(
      (candidate) => candidate.environment === input.endpointEnvironment,
    );
    if (!endpoint || endpoint.status !== 'active') {
      await this.auditDiscoveryFailure(input, server.server.id, 'mcp_endpoint_not_found');
      return {
        ok: false,
        error: {
          code: 'mcp_endpoint_not_found',
          message: 'Pine Connect could not find an active MCP endpoint for discovery.',
          retryable: false,
        },
      };
    }

    if (endpoint.authType === 'oauth2') {
      await this.auditDiscoveryFailure(
        input,
        server.server.id,
        'provider_auth_required_for_discovery',
      );
      return {
        ok: false,
        error: {
          code: 'provider_auth_required_for_discovery',
          message: 'Provider service credentials are required before this endpoint can be discovered.',
          retryable: false,
        },
      };
    }

    if (this.providerClient.listTools === undefined) {
      await this.auditDiscoveryFailure(input, server.server.id, 'provider_network_error');
      return {
        ok: false,
        error: {
          code: 'provider_network_error',
          message: 'Provider MCP tool discovery failed.',
          retryable: true,
        },
      };
    }

    const discovery = await this.providerClient.listTools({
      endpointUrl: endpoint.endpointUrl,
      requestId: input.requestId,
      providerToken: null,
    });
    if (!discovery.ok) {
      await this.auditDiscoveryFailure(input, server.server.id, discovery.error.code);
      return { ok: false, error: toSafeDiscoveryError(discovery.error) };
    }

    const sanitizedTools = discovery.tools.map((tool) =>
      discoveredMcpToolInputSchema.parse({
        name: toToolSlug(tool.name),
        wireName: `${toWireSlug(input.providerSlug)}_${toWireSlug(input.mcpServerSlug)}__${toWireSlug(
          tool.name,
        )}`,
        displayName: tool.title ?? tool.displayName ?? tool.name,
        description: tool.description ?? null,
        inputSchema: tool.inputSchema ?? {},
        outputSchema: tool.outputSchema ?? {},
        requiredScopes: [],
      }),
    );
    const persistedTools = await this.registryRepository.recordDiscoveredMcpTools(
      input.providerSlug,
      input.mcpServerSlug,
      sanitizedTools,
      this.now(),
    );

    await writeAdminMcpToolDiscoveryAuditEvent({
      writer: this.auditWriter,
      actorUserId: input.actorUserId,
      targetId: server.server.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      endpointEnvironment: input.endpointEnvironment,
      status: 'success',
      discoveredToolCount: discovery.tools.length,
      persistedToolCount: persistedTools.length,
    });

    return { ok: true, tools: persistedTools };
  }

  /**
   * Updates reviewed admin MCP tool metadata and audits successful mutations only.
   */
  async updateToolMetadata(
    input: UpdateAdminMcpToolMetadataInput,
  ): Promise<AdminMcpToolSummary | null> {
    const tool = await this.registryRepository.updateAdminMcpTool(input.toolId, input.input);
    if (tool === null) {
      return null;
    }

    await writeAdminMcpToolMetadataUpdateAuditEvent({
      writer: this.auditWriter,
      actorUserId: input.actorUserId,
      targetId: tool.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: tool.providerSlug,
      mcpServerSlug: tool.mcpServerSlug,
      toolName: tool.name,
      wireName: tool.wireName,
      changedFields: toolUpdateFields,
      newStatus: tool.status,
    });

    return tool;
  }

  private async auditDiscoveryFailure(
    input: DiscoverAdminMcpToolsInput,
    targetId: string,
    failureCode: string,
  ): Promise<void> {
    await writeAdminMcpToolDiscoveryAuditEvent({
      writer: this.auditWriter,
      actorUserId: input.actorUserId,
      targetId,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      endpointEnvironment: input.endpointEnvironment,
      status: 'failure',
      discoveredToolCount: 0,
      persistedToolCount: 0,
      failureCode,
    });
  }
}

function toSafeDiscoveryError(error: ProviderMcpSafeError): AdminToolDiscoveryError {
  return {
    code: error.code,
    message: 'Provider MCP tool discovery failed.',
    ...(error.status === undefined ? {} : { status: error.status }),
    retryable: error.retryable,
  };
}

function toToolSlug(value: string): string {
  return toWireSlug(value);
}

function toWireSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .replace(/_{2,}/gu, '_');
}
