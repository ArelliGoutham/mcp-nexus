import {
  managementToolNames,
  type ManagementToolName,
} from './tool-names.js';

type JsonSchemaObject = Readonly<Record<string, unknown>>;

const emptyInputJsonSchema: JsonSchemaObject = {
  type: 'object',
  additionalProperties: false,
  properties: {},
};

const slugJsonSchema: JsonSchemaObject = {
  type: 'string',
  minLength: 2,
  maxLength: 80,
  pattern: '^[a-z0-9]+(?:[_-][a-z0-9]+)*$',
};

const connectorRefInputJsonSchema: JsonSchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: slugJsonSchema,
    mcpServerSlug: slugJsonSchema,
  },
};

const listConnectorsInputJsonSchema: JsonSchemaObject = {
  type: 'object',
  additionalProperties: false,
  properties: {
    providerSlug: slugJsonSchema,
    categorySlug: slugJsonSchema,
  },
};

/**
 * MCP tool definition exposed by the Pine Connect gateway.
 */
export interface GatewayToolDefinition {
  /** Stable MCP tool name used by AI clients. */
  readonly name: string;
  /** Human-readable title for the tool. */
  readonly title: string;
  /** Safe user-facing description of what the tool does. */
  readonly description: string;
  /** Plain JSON Schema object describing accepted tool arguments. */
  readonly inputSchema: JsonSchemaObject;
}

/**
 * MCP tool definition for gateway-owned management tools.
 */
export interface ManagementGatewayToolDefinition extends GatewayToolDefinition {
  /** Stable MCP management tool name used by first-party API callers. */
  readonly name: ManagementToolName;
}

/**
 * Pure management tool definitions exposed directly by the MCP gateway.
 */
export const managementToolDefinitions: readonly ManagementGatewayToolDefinition[] = [
  {
    name: 'list_connectors',
    title: 'List Connectors',
    description:
      'List Pine Connect provider connectors available in the gateway catalog.',
    inputSchema: listConnectorsInputJsonSchema,
  },
  {
    name: 'get_connector_details',
    title: 'Get Connector Details',
    description:
      'Get safe catalog details and visible tool metadata for one connector.',
    inputSchema: connectorRefInputJsonSchema,
  },
  {
    name: 'get_connected_connectors',
    title: 'Get Connected Connectors',
    description:
      'List connectors connected for the current user when connection state is available.',
    inputSchema: emptyInputJsonSchema,
  },
  {
    name: 'start_connector_connection',
    title: 'Start Connector Connection',
    description:
      'Return safe connection-flow availability for one connector.',
    inputSchema: connectorRefInputJsonSchema,
  },
  {
    name: 'manage_connector_permissions',
    title: 'Manage Connector Permissions',
    description:
      'Return safe permission-management availability for one connector.',
    inputSchema: connectorRefInputJsonSchema,
  },
];

if (
  managementToolDefinitions.length !== managementToolNames.length ||
  managementToolDefinitions.some(
    (definition, index) => definition.name !== managementToolNames[index],
  )
) {
  throw new Error('Management tool definitions must match management tool names.');
}
