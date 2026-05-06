import { z } from 'zod';

const externalToolNamePartSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/u);

/**
 * MCP management tools exposed directly by the Pine Connect gateway.
 */
export const managementToolNames = [
  'list_connectors',
  'get_connector_details',
  'get_connected_connectors',
  'start_connector_connection',
  'manage_connector_permissions',
] as const;

/**
 * Name of a Pine Connect MCP management tool.
 */
export type ManagementToolName = (typeof managementToolNames)[number];

/**
 * Validates external MCP tool wire names composed as connector slug and native
 * tool name separated by a double underscore.
 */
export const externalToolWireNameSchema = z
  .string()
  .min(3)
  .max(160)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

/**
 * Parsed external MCP tool wire name components.
 */
export interface ExternalToolWireNameParts {
  /** Connector slug that owns the external tool. */
  connectorSlug: string;
  /** Native tool name exposed by the connector. */
  nativeToolName: string;
}

/**
 * Builds a gateway-safe external MCP tool wire name from connector and native
 * tool identifiers, validating both individual parts and the final full wire
 * name length after the double underscore separator is added.
 *
 * @param connectorSlug - Lowercase connector slug using underscores between words.
 * @param nativeToolName - Lowercase native tool name using underscores between words.
 * @returns The gateway wire name in `${connectorSlug}__${nativeToolName}` form.
 */
export function buildExternalToolWireName(
  connectorSlug: string,
  nativeToolName: string,
): string {
  const validConnectorSlug = externalToolNamePartSchema.parse(connectorSlug);
  const validNativeToolName = externalToolNamePartSchema.parse(nativeToolName);

  return externalToolWireNameSchema.parse(
    `${validConnectorSlug}__${validNativeToolName}`,
  );
}

/**
 * Parses an external MCP tool wire name into connector and native tool names.
 *
 * @param wireName - Gateway wire name to parse.
 * @returns The connector slug and native tool name components.
 * @throws Error when the wire name cannot be parsed safely.
 */
export function parseExternalToolWireName(
  wireName: string,
): ExternalToolWireNameParts {
  const parsedWireName = externalToolWireNameSchema.safeParse(wireName);

  if (!parsedWireName.success) {
    throw new Error('Invalid external MCP tool wire name.');
  }

  const validWireName = parsedWireName.data;
  const parts = validWireName.split('__');

  if (parts.length !== 2 || parts[0] === undefined || parts[1] === undefined) {
    throw new Error('Invalid external MCP tool wire name.');
  }

  return {
    connectorSlug: parts[0],
    nativeToolName: parts[1],
  };
}

/**
 * Checks whether an unknown value is one of the gateway management tool names.
 *
 * @param value - Value to check.
 * @returns True when the value is a management MCP tool name.
 */
export function isManagementToolName(
  value: unknown,
): value is ManagementToolName {
  return (
    typeof value === 'string' &&
    managementToolNames.includes(value as ManagementToolName)
  );
}
