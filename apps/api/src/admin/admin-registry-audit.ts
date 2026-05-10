import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  ProviderStatus,
} from '@pine-connect/registry';

type AdminRegistryAuditEventType =
  | 'admin.provider_created'
  | 'admin.provider_updated'
  | 'admin.provider_status_updated'
  | 'admin.mcp_server_created'
  | 'admin.mcp_server_updated'
  | 'admin.mcp_server_status_updated'
  | 'admin.mcp_endpoint_created'
  | 'admin.mcp_endpoint_updated'
  | 'admin.mcp_endpoint_status_updated'
  | 'admin.mcp_tools_discovered'
  | 'admin.mcp_tool_metadata_updated'
  | 'admin.mcp_tool_status_updated';

interface AdminRegistryAuditBaseInput {
  readonly writer: AuditEventWriter;
  readonly eventType: AdminRegistryAuditEventType;
  readonly actorUserId: string | null;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly changedFields: readonly string[];
  readonly previousStatus?: ProviderStatus | null;
  readonly newStatus: ProviderStatus;
}

/**
 * Safe audit input for provider company admin mutations.
 */
export interface AdminProviderAuditInput extends AdminRegistryAuditBaseInput {
  readonly targetId: string;
  readonly providerSlug: string;
}

/**
 * Safe audit input for MCP server admin mutations.
 */
export interface AdminMcpServerAuditInput extends AdminRegistryAuditBaseInput {
  readonly targetId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly authBoundary: AuthBoundary;
  readonly categorySlug: string | null;
}

/**
 * Safe audit input for MCP endpoint admin mutations.
 */
export interface AdminMcpEndpointAuditInput extends AdminRegistryAuditBaseInput {
  readonly targetId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointEnvironment: EndpointEnvironment;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly hasAuthConfigRef: boolean;
}

/**
 * Safe audit input for MCP endpoint status-only updates.
 */
export interface AdminMcpEndpointStatusAuditInput extends AdminRegistryAuditBaseInput {
  readonly eventType: 'admin.mcp_endpoint_status_updated';
  readonly targetId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointEnvironment: EndpointEnvironment;
}

/**
 * Safe audit input for MCP tool discovery outcomes.
 */
export interface AdminMcpToolDiscoveryAuditInput {
  readonly writer: AuditEventWriter;
  readonly actorUserId: string | null;
  readonly targetId: string;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointEnvironment: EndpointEnvironment;
  readonly status: 'success' | 'failure';
  readonly discoveredToolCount: number;
  readonly persistedToolCount: number;
  readonly failureCode?: string;
}

/**
 * Safe audit input for reviewed MCP tool metadata updates.
 */
export interface AdminMcpToolMetadataUpdateAuditInput {
  readonly writer: AuditEventWriter;
  readonly actorUserId: string | null;
  readonly targetId: string;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly wireName: string;
  readonly changedFields: readonly string[];
  readonly previousStatus?: ProviderStatus | null;
  readonly newStatus: ProviderStatus;
}

/**
 * Safe audit input for MCP tool status-only updates.
 */
export interface AdminMcpToolStatusAuditInput extends AdminMcpToolMetadataUpdateAuditInput {
  readonly eventType: 'admin.mcp_tool_status_updated';
}

/**
 * Writes a masked provider mutation audit event without accepting arbitrary request data.
 */
export async function writeAdminProviderAuditEvent(input: AdminProviderAuditInput): Promise<void> {
  const metadata: {
    providerSlug: string;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
  } = {
    providerSlug: input.providerSlug,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'provider',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata,
  });
}

/**
 * Writes a masked MCP server mutation audit event without endpoint or credential details.
 */
export async function writeAdminMcpServerAuditEvent(
  input: AdminMcpServerAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
    authBoundary: AuthBoundary;
    categorySlug: string | null;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
    authBoundary: input.authBoundary,
    categorySlug: input.categorySlug,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_server',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata,
  });
}

/**
 * Writes a masked MCP endpoint mutation audit event with safe endpoint summaries only.
 */
export async function writeAdminMcpEndpointAuditEvent(
  input: AdminMcpEndpointAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    endpointEnvironment: EndpointEnvironment;
    endpointHost: string;
    endpointPath: string;
    transport: EndpointTransport;
    authType: EndpointAuthType;
    hasAuthConfigRef: boolean;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    endpointEnvironment: input.endpointEnvironment,
    endpointHost: input.endpointHost,
    endpointPath: input.endpointPath,
    transport: input.transport,
    authType: input.authType,
    hasAuthConfigRef: input.hasAuthConfigRef,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_endpoint',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata,
  });
}

/**
 * Writes a masked MCP endpoint status-only audit event with the Slice 25 allow-list.
 */
export async function writeAdminMcpEndpointStatusAuditEvent(
  input: AdminMcpEndpointStatusAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    endpointEnvironment: EndpointEnvironment;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    endpointEnvironment: input.endpointEnvironment,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_endpoint',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata,
  });
}

/**
 * Writes a masked MCP tool discovery audit event with safe counts and slugs only.
 */
export async function writeAdminMcpToolDiscoveryAuditEvent(
  input: AdminMcpToolDiscoveryAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    endpointEnvironment: EndpointEnvironment;
    requestId: string;
    status: 'success' | 'failure';
    discoveredToolCount: number;
    persistedToolCount: number;
    failureCode?: string;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    endpointEnvironment: input.endpointEnvironment,
    requestId: input.requestId,
    status: input.status,
    discoveredToolCount: input.discoveredToolCount,
    persistedToolCount: input.persistedToolCount,
  };
  if (input.failureCode !== undefined) {
    metadata.failureCode = input.failureCode;
  }

  await input.writer.write({
    eventType: 'admin.mcp_tools_discovered',
    actorUserId: input.actorUserId,
    targetType: 'mcp_server',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: 'admin.mcp_tools_discovered',
    metadata,
  });
}

/**
 * Writes a masked MCP tool metadata update audit event without schemas or provider payloads.
 */
export async function writeAdminMcpToolMetadataUpdateAuditEvent(
  input: AdminMcpToolMetadataUpdateAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    wireName: string;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    wireName: input.wireName,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: 'admin.mcp_tool_metadata_updated',
    actorUserId: input.actorUserId,
    targetType: 'mcp_tool',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: 'admin.mcp_tool_metadata_updated',
    metadata,
  });
}

/**
 * Writes a masked MCP tool status update audit event without schemas or provider payloads.
 */
export async function writeAdminMcpToolStatusAuditEvent(
  input: AdminMcpToolStatusAuditInput,
): Promise<void> {
  const metadata: {
    providerSlug: string;
    mcpServerSlug: string;
    wireName: string;
    changedFields: string[];
    previousStatus?: ProviderStatus | null;
    newStatus: ProviderStatus;
  } = {
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    wireName: input.wireName,
    changedFields: [...input.changedFields],
    newStatus: input.newStatus,
  };
  if (input.previousStatus !== undefined) {
    metadata.previousStatus = input.previousStatus;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_tool',
    targetId: input.targetId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: input.eventType,
    metadata,
  });
}
