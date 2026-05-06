import { describe, expect, it } from 'vitest';
import {
  buildExternalToolWireName,
  externalToolWireNameSchema,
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
});
