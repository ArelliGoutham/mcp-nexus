import { defaultRegistrySeeds, type RegistryRepository } from '@pine-connect/registry';

/**
 * Seeds the deterministic local and Swiggy registry fixtures through a repository.
 */
export async function seedDefaultRegistry(repository: RegistryRepository): Promise<void> {
  for (const fixture of defaultRegistrySeeds) {
    for (const category of fixture.categories) {
      await repository.upsertCategory(category);
    }

    await repository.upsertProvider(fixture.provider);

    for (const server of fixture.servers) {
      await repository.upsertMcpServer(server);
    }

    for (const endpoint of fixture.endpoints) {
      await repository.upsertMcpEndpoint(endpoint);
    }

    for (const tool of fixture.tools) {
      await repository.upsertMcpTool(tool);
    }
  }
}
