import { describe, expect, it } from 'vitest';
import {
  defaultRegistrySeeds,
  localRegistrySeed,
  swiggyRegistrySeed,
} from '../registry-seed-fixtures.js';
import {
  mcpEndpointInputSchema,
  mcpServerInputSchema,
  mcpToolInputSchema,
  providerCategoryInputSchema,
  providerInputSchema,
} from '../registry-schemas.js';

describe('registry seed fixtures', () => {
  it('models Swiggy as one provider with three MCP servers', () => {
    expect(swiggyRegistrySeed.provider.slug).toBe('swiggy');
    expect(swiggyRegistrySeed.servers.map((server) => server.slug).sort()).toEqual([
      'dineout',
      'food',
      'instamart',
    ]);
  });

  it('covers provider-level and mcp-server-level auth boundaries', () => {
    const boundaries = swiggyRegistrySeed.servers.map((server) => [
      server.slug,
      server.authBoundary,
    ]);

    expect(boundaries).toContainEqual(['food', 'provider']);
    expect(boundaries).toContainEqual(['instamart', 'provider']);
    expect(boundaries).toContainEqual(['dineout', 'mcp_server']);
  });

  it('keeps local no-auth endpoint constrained to local', () => {
    expect(localRegistrySeed.endpoints).toEqual([
      expect.objectContaining({
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        environment: 'local',
        authType: 'none',
      }),
    ]);
  });

  it('parses every default seed fixture through registry input schemas', () => {
    for (const seed of defaultRegistrySeeds) {
      for (const category of seed.categories) {
        providerCategoryInputSchema.parse(category);
      }

      providerInputSchema.parse(seed.provider);

      for (const server of seed.servers) {
        mcpServerInputSchema.parse(server);
      }

      for (const endpoint of seed.endpoints) {
        mcpEndpointInputSchema.parse(endpoint);
      }

      for (const tool of seed.tools) {
        mcpToolInputSchema.parse(tool);
      }
    }
  });

  it('defines deterministic tool wire names', () => {
    expect(
      [...localRegistrySeed.tools, ...swiggyRegistrySeed.tools]
        .map((tool) => tool.wireName)
        .sort(),
    ).toEqual([
      'local_test_echo__echo',
      'swiggy_dineout__search_restaurants',
      'swiggy_food__search_restaurants',
      'swiggy_instamart__search_products',
    ]);
  });
});
