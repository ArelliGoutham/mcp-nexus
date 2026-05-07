import type {
  CreateDeepLinkInput,
  DeepLinkTargetResolution,
  DeepLinkTargetResolver,
} from '@pine-connect/deep-links';
import { RegistryConnectorCatalog } from '../mcp/registry-connector-catalog.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

/**
 * Resolves deep-link connector targets against the active registry catalog.
 */
export class RegistryConnectorTargetResolver implements DeepLinkTargetResolver {
  private readonly catalog: RegistryConnectorCatalog;

  constructor(repository: ApiServiceBundle['registryRepository']) {
    this.catalog = new RegistryConnectorCatalog(repository);
  }

  async resolveTarget(input: CreateDeepLinkInput): Promise<DeepLinkTargetResolution> {
    const connector = await this.catalog.getConnectorDetails({
      environment: input.environment,
      requestId: 'deep-link-target-resolution',
      user: { id: input.userId, roles: ['end_user'] },
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
    });

    return connector === null ? { status: 'target_unavailable' } : { status: 'available' };
  }
}
