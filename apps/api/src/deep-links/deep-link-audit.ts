import type { AuditDecision, AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type { DeepLinkAction } from '@pine-connect/deep-links';

/**
 * Safe metadata needed to audit deep-link lifecycle decisions.
 */
export interface DeepLinkAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string | null;
  readonly action: DeepLinkAction;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly decision: AuditDecision;
  readonly reason: string;
}

/**
 * Writes a masked deep-link lifecycle audit event without credential material.
 */
export async function writeDeepLinkAuditEvent(input: DeepLinkAuditInput): Promise<void> {
  await input.writer.write({
    eventType: `deep_link.${input.action}`,
    actorUserId: input.actorUserId,
    targetType: 'mcp_server',
    targetId: `${input.providerSlug}/${input.mcpServerSlug}`,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      action: input.action,
    },
  });
}

/**
 * Safe metadata needed to audit connector catalog access decisions.
 */
export interface ConnectorCatalogAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string;
  readonly decision: AuditDecision;
  readonly reason: string;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
}

/**
 * Writes a masked connector catalog audit event without internal infrastructure details.
 */
export async function writeConnectorCatalogAuditEvent(
  input: ConnectorCatalogAuditInput,
): Promise<void> {
  await input.writer.write({
    eventType: 'connector_catalog.access',
    actorUserId: input.actorUserId,
    targetType: input.mcpServerSlug ? 'mcp_server' : 'connector_catalog',
    targetId:
      input.providerSlug && input.mcpServerSlug
        ? `${input.providerSlug}/${input.mcpServerSlug}`
        : null,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: {
      providerSlug: input.providerSlug ?? null,
      mcpServerSlug: input.mcpServerSlug ?? null,
    },
  });
}
