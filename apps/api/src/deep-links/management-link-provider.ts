import type { PineConfig } from '@pine-connect/config';
import type {
  ManagementLinkInput,
  ManagementLinkPort,
  ManagementLinkResult,
} from '@pine-connect/mcp-gateway';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';
import { writeDeepLinkAuditEvent } from './deep-link-audit.js';

/**
 * Creates API-owned connector management links for MCP gateway tools.
 */
export class ApiManagementLinkProvider implements ManagementLinkPort {
  /**
   * Creates an API management-link provider.
   *
   * @param config - Runtime configuration used for environment and URL building.
   * @param services - Deep-link and audit services owned by the API app.
   */
  constructor(
    private readonly config: PineConfig,
    private readonly services: Pick<
      ApiServiceBundle,
      'auditWriter' | 'deepLinkService'
    >,
  ) {}

  /**
   * Creates a short-lived web link for a connector management action.
   *
   * @param input - Authenticated MCP user and target connector action.
   * @returns A safe URL and expiry, or an unavailable result when creation is denied.
   */
  async createLink(input: ManagementLinkInput): Promise<ManagementLinkResult> {
    const result = await this.services.deepLinkService.create({
      userId: input.user.id,
      action: input.action,
      environment: input.environment,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    if (result.status !== 'created') {
      await writeDeepLinkAuditEvent({
        writer: this.services.auditWriter,
        requestId: input.requestId,
        environment: this.config.environment,
        actorUserId: input.user.id,
        action: input.action,
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        decision: 'deny',
        reason: result.status,
      });

      return { available: false };
    }

    await writeDeepLinkAuditEvent({
      writer: this.services.auditWriter,
      requestId: input.requestId,
      environment: this.config.environment,
      actorUserId: input.user.id,
      action: input.action,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      decision: 'allow',
      reason: 'deep_link_created',
    });

    const path =
      input.action === 'connect_connector'
        ? `/connectors/${input.providerSlug}/${input.mcpServerSlug}/connect`
        : `/connectors/${input.providerSlug}/${input.mcpServerSlug}/permissions`;
    const url = new URL(path, this.config.urls.appBaseUrl);
    url.searchParams.set('session', result.token);

    return {
      available: true,
      url: url.toString(),
      expiresAt: result.expiresAt,
    };
  }
}
