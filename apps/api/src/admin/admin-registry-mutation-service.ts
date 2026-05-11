import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import { assertProductionEndpointGuardrail } from '@pine-connect/registry';
import type {
  EndpointEnvironment,
  McpEndpointInput,
  McpEndpointRecord,
  McpEndpointUpdateInput,
  McpServerInput,
  McpServerRecord,
  McpServerUpdateInput,
  ProviderInput,
  ProviderRecord,
  ProviderUpdateInput,
  RegistryRepository,
} from '@pine-connect/registry';
import {
  writeAdminMcpEndpointAuditEvent,
  writeAdminMcpServerAuditEvent,
  writeAdminProviderAuditEvent,
} from './admin-registry-audit.js';

type AdminRegistryMutationRepository = Pick<
  RegistryRepository,
  | 'createAdminProvider'
  | 'updateAdminProvider'
  | 'createAdminMcpServer'
  | 'updateAdminMcpServer'
  | 'getAdminProvider'
  | 'listAdminMcpServers'
  | 'listAdminMcpEndpoints'
  | 'createAdminMcpEndpoint'
  | 'updateAdminMcpEndpoint'
>;

/**
 * Dependencies needed to orchestrate admin registry mutations.
 */
export interface AdminRegistryMutationServiceOptions {
  /** Strict registry mutation repository. */
  readonly registryRepository: AdminRegistryMutationRepository;
  /** Audit writer for safe mutation events. */
  readonly auditWriter: AuditEventWriter;
  /** Runtime environment written into audit events. */
  readonly environment: PineEnvironment;
}

interface AdminRegistryMutationContext {
  readonly actorUserId: string | null;
  readonly requestId: string;
}

/**
 * Input accepted when creating a provider company from the admin surface.
 */
export interface CreateAdminProviderInput extends AdminRegistryMutationContext {
  readonly input: ProviderInput;
}

/**
 * Input accepted when updating a provider company from the admin surface.
 */
export interface UpdateAdminProviderInput extends AdminRegistryMutationContext {
  readonly providerSlug: string;
  readonly input: ProviderUpdateInput;
}

/**
 * Input accepted when creating an MCP server from the admin surface.
 */
export interface CreateAdminMcpServerInput extends AdminRegistryMutationContext {
  readonly input: McpServerInput;
}

/**
 * Input accepted when updating an MCP server from the admin surface.
 */
export interface UpdateAdminMcpServerInput extends AdminRegistryMutationContext {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly input: McpServerUpdateInput;
}

/**
 * Input accepted when creating an MCP endpoint from the admin surface.
 */
export interface CreateAdminMcpEndpointInput extends AdminRegistryMutationContext {
  readonly input: McpEndpointInput;
}

/**
 * Input accepted when updating an MCP endpoint from the admin surface.
 */
export interface UpdateAdminMcpEndpointInput extends AdminRegistryMutationContext {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly environment: EndpointEnvironment;
  readonly input: McpEndpointUpdateInput;
}

const providerCreateFields = ['slug', 'displayName', 'description', 'status'] as const;
const providerUpdateFields = ['displayName', 'description', 'status'] as const;
const mcpServerCreateFields = [
  'slug',
  'displayName',
  'description',
  'categorySlug',
  'authBoundary',
  'status',
] as const;
const mcpServerUpdateFields = [
  'displayName',
  'description',
  'categorySlug',
  'authBoundary',
  'status',
] as const;
const mcpEndpointCreateFields = [
  'environment',
  'endpointHost',
  'endpointPath',
  'transport',
  'authType',
  'hasAuthConfigRef',
  'status',
] as const;
const mcpEndpointUpdateFields = [
  'endpointHost',
  'endpointPath',
  'transport',
  'authType',
  'hasAuthConfigRef',
  'status',
] as const;

/**
 * Application service for admin-owned provider and MCP server registry mutations.
 */
export class AdminRegistryMutationService {
  private readonly registryRepository: AdminRegistryMutationRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  /**
   * Creates a registry mutation service with persistence and audit ports.
   */
  constructor(options: AdminRegistryMutationServiceOptions) {
    this.registryRepository = options.registryRepository;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
  }

  /**
   * Creates a provider company and audits the successful admin mutation.
   */
  async createProvider(input: CreateAdminProviderInput): Promise<ProviderRecord> {
    const provider = await this.registryRepository.createAdminProvider(input.input);

    await writeAdminProviderAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.provider_created',
      actorUserId: input.actorUserId,
      targetId: provider.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: provider.slug,
      changedFields: providerCreateFields,
      newStatus: provider.status,
    });

    return provider;
  }

  /**
   * Updates a provider company and audits only successful mutations.
   */
  async updateProvider(input: UpdateAdminProviderInput): Promise<ProviderRecord | null> {
    const previousProvider = await this.registryRepository.getAdminProvider(
      input.providerSlug,
      this.environment,
    );
    const provider = await this.registryRepository.updateAdminProvider(
      input.providerSlug,
      input.input,
    );
    if (provider === null) {
      return null;
    }

    await writeAdminProviderAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.provider_updated',
      actorUserId: input.actorUserId,
      targetId: provider.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: provider.slug,
      changedFields: providerUpdateFields,
      previousStatus: previousProvider?.status ?? null,
      newStatus: provider.status,
    });

    return provider;
  }

  /**
   * Creates an MCP server under a provider and audits the successful admin mutation.
   */
  async createMcpServer(input: CreateAdminMcpServerInput): Promise<McpServerRecord> {
    const mcpServer = await this.registryRepository.createAdminMcpServer(input.input);

    await writeAdminMcpServerAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_server_created',
      actorUserId: input.actorUserId,
      targetId: mcpServer.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.input.providerSlug,
      mcpServerSlug: mcpServer.slug,
      changedFields: mcpServerCreateFields,
      newStatus: mcpServer.status,
      authBoundary: mcpServer.authBoundary,
      categorySlug: input.input.categorySlug,
    });

    return mcpServer;
  }

  /**
   * Updates an MCP server and audits only successful mutations.
   */
  async updateMcpServer(input: UpdateAdminMcpServerInput): Promise<McpServerRecord | null> {
    const previousMcpServer = (
      await this.registryRepository.listAdminMcpServers(input.providerSlug, this.environment)
    ).find((mcpServer) => mcpServer.mcpServerSlug === input.mcpServerSlug);
    const mcpServer = await this.registryRepository.updateAdminMcpServer(
      input.providerSlug,
      input.mcpServerSlug,
      input.input,
    );
    if (mcpServer === null) {
      return null;
    }

    await writeAdminMcpServerAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_server_updated',
      actorUserId: input.actorUserId,
      targetId: mcpServer.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: mcpServer.slug,
      changedFields: mcpServerUpdateFields,
      previousStatus: previousMcpServer?.status ?? null,
      newStatus: mcpServer.status,
      authBoundary: mcpServer.authBoundary,
      categorySlug: input.input.categorySlug,
    });

    return mcpServer;
  }

  /**
   * Creates an MCP endpoint and audits the successful admin mutation.
   */
  async createMcpEndpoint(input: CreateAdminMcpEndpointInput): Promise<McpEndpointRecord> {
    assertProductionEndpointGuardrail({
      providerSlug: input.input.providerSlug,
      mcpServerSlug: input.input.mcpServerSlug,
      environment: input.input.environment,
      authType: input.input.authType,
      status: input.input.status,
    });

    const mcpEndpoint = await this.registryRepository.createAdminMcpEndpoint(input.input);
    const endpointSummary = toSafeEndpointParts(mcpEndpoint);

    await writeAdminMcpEndpointAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_endpoint_created',
      actorUserId: input.actorUserId,
      targetId: mcpEndpoint.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.input.providerSlug,
      mcpServerSlug: input.input.mcpServerSlug,
      endpointEnvironment: mcpEndpoint.environment,
      endpointHost: endpointSummary.endpointHost,
      endpointPath: endpointSummary.endpointPath,
      transport: mcpEndpoint.transport,
      authType: mcpEndpoint.authType,
      hasAuthConfigRef: mcpEndpoint.authConfigRef !== null,
      changedFields: mcpEndpointCreateFields,
      newStatus: mcpEndpoint.status,
    });

    return mcpEndpoint;
  }

  /**
   * Updates an MCP endpoint and audits only successful mutations.
   */
  async updateMcpEndpoint(input: UpdateAdminMcpEndpointInput): Promise<McpEndpointRecord | null> {
    assertProductionEndpointGuardrail({
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      environment: input.environment,
      authType: input.input.authType,
      status: input.input.status,
    });

    const previousEndpoint = (
      await this.registryRepository.listAdminMcpEndpoints(
        input.providerSlug,
        input.mcpServerSlug,
      )
    ).find((endpoint) => endpoint.environment === input.environment);
    const mcpEndpoint = await this.registryRepository.updateAdminMcpEndpoint(
      input.providerSlug,
      input.mcpServerSlug,
      input.environment,
      input.input,
    );
    if (mcpEndpoint === null) {
      return null;
    }
    const endpointSummary = toSafeEndpointParts(mcpEndpoint);

    await writeAdminMcpEndpointAuditEvent({
      writer: this.auditWriter,
      eventType: 'admin.mcp_endpoint_updated',
      actorUserId: input.actorUserId,
      targetId: mcpEndpoint.id,
      requestId: input.requestId,
      environment: this.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      endpointEnvironment: mcpEndpoint.environment,
      endpointHost: endpointSummary.endpointHost,
      endpointPath: endpointSummary.endpointPath,
      transport: mcpEndpoint.transport,
      authType: mcpEndpoint.authType,
      hasAuthConfigRef: mcpEndpoint.authConfigRef !== null,
      changedFields: mcpEndpointUpdateFields,
      previousStatus: previousEndpoint?.status ?? null,
      newStatus: mcpEndpoint.status,
    });

    return mcpEndpoint;
  }
}

function toSafeEndpointParts(endpoint: Pick<McpEndpointRecord, 'endpointUrl'>): {
  readonly endpointHost: string;
  readonly endpointPath: string;
} {
  const parsedUrl = new URL(endpoint.endpointUrl);
  return {
    endpointHost: parsedUrl.host,
    endpointPath: parsedUrl.pathname,
  };
}
