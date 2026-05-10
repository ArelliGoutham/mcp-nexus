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
import { createHash } from 'node:crypto';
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

    const sanitizedTools = sanitizeDiscoveredTools({
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      tools: discovery.tools,
    });
    if (!sanitizedTools.ok) {
      await this.auditDiscoveryFailure(input, server.server.id, 'provider_invalid_json');
      return {
        ok: false,
        error: {
          code: 'provider_invalid_json',
          message: 'Provider MCP tool discovery failed.',
          retryable: false,
        },
      };
    }

    const persistedTools = await this.registryRepository.recordDiscoveredMcpTools(
      input.providerSlug,
      input.mcpServerSlug,
      sanitizedTools.tools,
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
      persistedToolCount: sanitizedTools.tools.length,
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

function sanitizeDiscoveredTools(input: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tools: readonly {
    readonly name: string;
    readonly title?: string;
    readonly displayName?: string;
    readonly description?: string;
    readonly inputSchema?: unknown;
    readonly outputSchema?: unknown;
  }[];
}):
  | { readonly ok: true; readonly tools: readonly DiscoveredMcpToolInput[] }
  | { readonly ok: false } {
  const tools: DiscoveredMcpToolInput[] = [];
  const seenNames = new Set<string>();
  const seenWireNames = new Set<string>();

  for (const tool of input.tools) {
    const candidate = discoveredMcpToolInputSchema.safeParse({
      name: tool.name,
      wireName: toDiscoveryWireName(input.providerSlug, input.mcpServerSlug, tool.name),
      displayName: tool.title ?? tool.displayName ?? tool.name,
      description: tool.description ?? null,
      inputSchema: tool.inputSchema ?? {},
      outputSchema: tool.outputSchema ?? {},
      requiredScopes: [],
    });

    if (!candidate.success) {
      return { ok: false };
    }

    if (seenNames.has(candidate.data.name) || seenWireNames.has(candidate.data.wireName)) {
      return { ok: false };
    }

    seenNames.add(candidate.data.name);
    seenWireNames.add(candidate.data.wireName);
    tools.push(candidate.data);
  }

  return { ok: true, tools };
}

function toDiscoveryWireName(providerSlug: string, mcpServerSlug: string, nativeToolName: string): string {
  const providerPart = toWireSlug(providerSlug);
  const serverPart = toWireSlug(mcpServerSlug);
  const prefix = `${providerPart}_${serverPart}__`;
  const nativePart = toWireSlug(nativeToolName) || 'tool';
  const trimmedNativeName = nativeToolName.trim();
  const maxToolPartLength = Math.max(1, maxWireNameLength - prefix.length);

  if (trimmedNativeName === nativePart && nativePart.length <= maxToolPartLength) {
    return `${prefix}${nativePart}`;
  }

  const hashSuffix = `_${shortHash(trimmedNativeName)}`;
  const maxBaseLength = Math.max(1, maxToolPartLength - hashSuffix.length);
  const basePart = truncateWirePart(nativePart, maxBaseLength);

  return `${prefix}${basePart}${hashSuffix}`;
}

function shortHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 8);
}

const maxWireNameLength = 240;

function truncateWirePart(value: string, maxLength: number): string {
  return (value.slice(0, maxLength).replace(/_+$/gu, '') || 'tool').slice(0, maxLength);
}

function toWireSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .replace(/_{2,}/gu, '_');
}
