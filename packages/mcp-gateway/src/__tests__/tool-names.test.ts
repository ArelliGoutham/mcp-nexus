import { describe, expect, it } from 'vitest';
import {
  buildExternalToolWireName,
  externalToolWireNameSchema,
  isManagementToolName,
  managementToolNames,
  parseExternalToolWireName,
} from '../tool-names.js';

describe('tool name rules', () => {
  it('defines the management MCP tool names', () => {
    expect(managementToolNames).toEqual([
      'list_connectors',
      'get_connector_details',
      'get_connected_connectors',
      'start_connector_connection',
      'manage_connector_permissions',
    ]);
  });

  it('builds external tool wire names with a double underscore separator', () => {
    expect(
      buildExternalToolWireName('swiggy_instamart', 'search_products'),
    ).toBe('swiggy_instamart__search_products');
  });

  it('accepts exact minimum and maximum external tool name part boundaries', () => {
    const minimumPart = 'ab';
    const maximumPart = 'a'.repeat(79) + 'b';

    expect(buildExternalToolWireName(minimumPart, minimumPart)).toBe(
      'ab__ab',
    );
    expect(buildExternalToolWireName(maximumPart, minimumPart)).toBe(
      `${maximumPart}__${minimumPart}`,
    );
    expect(buildExternalToolWireName(minimumPart, maximumPart)).toBe(
      `${minimumPart}__${maximumPart}`,
    );
  });

  it.each([
    ['connector dotted name', 'swiggy.food', 'search_products'],
    ['native dotted name', 'swiggy_instamart', 'search.products'],
    ['connector uppercase name', 'Swiggy', 'search_products'],
    ['native uppercase name', 'swiggy_instamart', 'Search'],
    ['connector shorter than two characters', 'a', 'search_products'],
    ['native shorter than two characters', 'swiggy_instamart', 'a'],
    [
      'connector exceeding eighty characters',
      'a'.repeat(81),
      'search_products',
    ],
    ['native exceeding eighty characters', 'swiggy_instamart', 'a'.repeat(81)],
  ])(
    'rejects invalid external tool name part: %s',
    (_caseName, connectorSlug, nativeToolName) => {
      expect(() =>
        buildExternalToolWireName(connectorSlug, nativeToolName),
      ).toThrow();
    },
  );

  it('rejects a generated wire name that exceeds the full wire-name limit', () => {
    const maximumPart = 'a'.repeat(80);

    expect(() =>
      buildExternalToolWireName(maximumPart, maximumPart),
    ).toThrow();
  });

  it('parses external tool wire names into connector and native tool names', () => {
    expect(
      parseExternalToolWireName('swiggy_instamart__search_products'),
    ).toEqual({
      connectorSlug: 'swiggy_instamart',
      nativeToolName: 'search_products',
    });
  });

  it.each([
    'swiggy.food.search',
    'swiggy_instamart___search',
    'Swiggy__Search',
  ])('rejects invalid external tool wire name %s', (wireName) => {
    expect(() => externalToolWireNameSchema.parse(wireName)).toThrow();
  });

  it('identifies management tool names without matching provider proxy names', () => {
    expect(isManagementToolName('list_connectors')).toBe(true);
    expect(isManagementToolName('swiggy_instamart__search_products')).toBe(
      false,
    );
    expect(isManagementToolName('unknown_tool')).toBe(false);
  });
});
