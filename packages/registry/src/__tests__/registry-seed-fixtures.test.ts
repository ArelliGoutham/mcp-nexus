import { describe, expect, it } from 'vitest';
import { localRegistrySeed, swiggyRegistrySeed } from '../registry-seed-fixtures.js';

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

  it('defines deterministic tool wire names', () => {
    expect(swiggyRegistrySeed.tools.map((tool) => tool.wireName).sort()).toEqual([
      'swiggy_dineout__search_restaurants',
      'swiggy_food__search_restaurants',
      'swiggy_instamart__search_products',
    ]);
  });
});
