import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type {
  McpServerInput,
  McpServerRecord,
  McpServerUpdateInput,
  ProviderInput,
  ProviderRecord,
  ProviderUpdateInput,
  RegistryRepository,
} from '@pine-connect/registry';
import {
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
}
