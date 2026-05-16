import type { AuditDecision, AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';

/**
 * Safe metadata needed to audit user marketplace denied access.
 */
export interface UserMarketplaceDenyAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string | null;
  readonly decision: AuditDecision;
  readonly reason: 'insufficient_role' | 'not_found_or_not_visible';
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
}

/**
 * Writes a masked marketplace deny audit event without listing internals or provider secrets.
 */
export async function writeUserMarketplaceDenyAuditEvent(
  input: UserMarketplaceDenyAuditInput,
): Promise<void> {
  const hasListingTarget = input.providerSlug !== undefined && input.mcpServerSlug !== undefined;

  await input.writer.write({
    eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
    actorUserId: input.actorUserId,
    targetType: hasListingTarget ? 'marketplace_listing' : 'marketplace_catalog',
    targetId: hasListingTarget ? `${input.providerSlug}/${input.mcpServerSlug}` : null,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata: {
      ...(input.providerSlug !== undefined ? { providerSlug: input.providerSlug } : {}),
      ...(input.mcpServerSlug !== undefined ? { mcpServerSlug: input.mcpServerSlug } : {}),
      decision: input.decision,
      reasonCode: input.reason,
    },
  });
}
