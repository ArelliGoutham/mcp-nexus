import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type { AuthBoundary, ProviderStatus } from '@pine-connect/registry';

type AdminRegistryAuditEventType =
  | 'admin.provider_created'
  | 'admin.provider_updated'
  | 'admin.mcp_server_created'
  | 'admin.mcp_server_updated';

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
 * Writes a masked provider mutation audit event without accepting arbitrary request data.
 */
export async function writeAdminProviderAuditEvent(
  input: AdminProviderAuditInput,
): Promise<void> {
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
