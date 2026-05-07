import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type {
  McpGatewayService,
  GatewayToolContext,
  ManagementToolName,
} from '@pine-connect/mcp-gateway';
import { isManagementToolName } from '@pine-connect/mcp-gateway';
import * as z from 'zod/v4';
import type { McpToolSecurityMetadata } from './mcp-tool-security.js';

type SdkInputSchema = Record<string, z.ZodType> | z.ZodObject<Record<string, z.ZodType>>;

const genericToolFailureMessage = 'Pine Connect could not complete the requested tool call.';

const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

const connectorRefInputSchema = {
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
} satisfies SdkInputSchema;

const inputSchemasByToolName = {
  list_connectors: {
    providerSlug: slugSchema.optional(),
    categorySlug: slugSchema.optional(),
  },
  get_connector_details: connectorRefInputSchema,
  get_connected_connectors: {},
  start_connector_connection: connectorRefInputSchema,
  manage_connector_permissions: connectorRefInputSchema,
} satisfies Record<ManagementToolName, SdkInputSchema>;

const externalToolInputSchema = z.object({}).passthrough();

/**
 * Dependencies and request context for creating a Pine Connect MCP server.
 */
export interface CreatePineMcpServerInput {
  /** Gateway service that owns Pine Connect MCP tool behavior. */
  readonly gateway: McpGatewayService;
  /** Authenticated request context passed to every gateway tool call. */
  readonly context: GatewayToolContext;
  /** Non-secret OAuth metadata attached to each tool listing. */
  readonly toolSecurityMetadata: McpToolSecurityMetadata;
}

/**
 * Creates a per-request Pine Connect MCP server using the official MCP SDK.
 *
 * @param input - Gateway service and authenticated request context.
 * @returns MCP SDK server with Pine Connect management tools registered.
 */
export async function createPineMcpServer(input: CreatePineMcpServerInput): Promise<McpServer> {
  const server = new McpServer({
    name: 'pine-connect',
    version: '0.0.0',
  });

  for (const tool of await input.gateway.listToolDefinitions(input.context)) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: isManagementToolName(tool.name)
          ? inputSchemasByToolName[tool.name]
          : externalToolInputSchema,
        _meta: input.toolSecurityMetadata,
      },
      async (args: Record<string, unknown>): Promise<CallToolResult> => {
        let result: Awaited<ReturnType<McpGatewayService['callTool']>>;
        try {
          result = await input.gateway.callTool({
            context: input.context,
            name: tool.name,
            arguments: args,
          });
        } catch {
          return {
            isError: true,
            content: [{ type: 'text', text: genericToolFailureMessage }],
          };
        }

        return {
          ...result,
          content: [...result.content],
          structuredContent: asStructuredContent(result.structuredContent),
        };
      },
    );
  }

  return server;
}

function asStructuredContent(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return undefined;
}
