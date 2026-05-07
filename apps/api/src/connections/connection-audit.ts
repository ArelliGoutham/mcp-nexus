import type { AuditEventWriter } from '@pine-connect/audit';
import type { ConnectionEnvironment } from '@pine-connect/connections';
import type { EffectiveToolPermission, ExplicitToolPermission } from '@pine-connect/permissions';

interface ConnectionPermissionAuditBaseInput {
  readonly writer: AuditEventWriter;
  readonly actorUserId: string;
  readonly mcpToolId: string;
  readonly requestId: string;
  readonly environment: ConnectionEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

/**
 * Safe permission audit input accepted by API-side route tests and mocks.
 */
export type ConnectionPermissionAuditInput =
  | (ConnectionPermissionAuditBaseInput & {
      readonly eventType: 'permission.granted';
      readonly permission: ExplicitToolPermission;
    })
  | (ConnectionPermissionAuditBaseInput & {
      readonly eventType: 'permission.revoked';
      readonly effectivePermission: EffectiveToolPermission;
      readonly reason: 'user_permission_revoked' | 'user_permission_absent';
    });

/**
 * Writes a masked permission audit event without accepting arbitrary metadata.
 */
export async function writeConnectionPermissionAuditEvent(
  input: ConnectionPermissionAuditInput,
): Promise<void> {
  if (input.eventType === 'permission.granted') {
    await input.writer.write({
      eventType: input.eventType,
      actorUserId: input.actorUserId,
      targetType: 'mcp_tool',
      targetId: input.mcpToolId,
      requestId: input.requestId,
      environment: input.environment,
      decision: input.permission,
      reason: 'user_permission_granted',
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        permission: input.permission,
        source: 'user',
      },
    });
    return;
  }

  await input.writer.write({
    eventType: input.eventType,
    actorUserId: input.actorUserId,
    targetType: 'mcp_tool',
    targetId: input.mcpToolId,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.effectivePermission.permission,
    reason: input.reason,
    metadata: {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      permission: input.effectivePermission.permission,
      source: input.effectivePermission.source,
    },
  });
}
