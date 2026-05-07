import type {
  AuthBoundary,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  ProviderStatus,
  ToolDefaultPermission,
  ToolRiskLevel,
} from '@pine-connect/registry';
import { ZodError, type ZodType } from 'zod';
import {
  connectorRefInputSchema,
  emptyToolInputSchema,
  listConnectorsInputSchema,
  type ConnectorRefInput,
} from './management-tool-schemas.js';
import {
  managementToolDefinitions,
  type GatewayToolDefinition,
  type ManagementGatewayToolDefinition,
} from './management-tools.js';
import { isManagementToolName } from './tool-names.js';

interface TextContentItem {
  readonly type: 'text';
  readonly text: string;
}

/**
 * Authenticated user context supplied to gateway tool calls.
 */
export interface GatewayUserContext {
  /** Stable user ID for the caller. */
  readonly id: string;
  /** Application roles assigned to the caller. */
  readonly roles: readonly string[];
}

/**
 * Request context supplied to every gateway tool call.
 */
export interface GatewayToolContext {
  /** Request or correlation ID for this MCP gateway operation. */
  readonly requestId: string;
  /** Registry environment used when resolving connector catalog data. */
  readonly environment: EndpointEnvironment;
  /** Application base URL used for safe management links. */
  readonly appBaseUrl: string;
  /** Authenticated user making the gateway request. */
  readonly user: GatewayUserContext;
}

/**
 * Safe connector catalog row returned by list-connectors operations.
 */
export interface ConnectorCatalogItem {
  /** Provider slug that owns the MCP server. */
  readonly providerSlug: string;
  /** Provider display name. */
  readonly providerDisplayName: string;
  /** MCP server slug within the provider. */
  readonly mcpServerSlug: string;
  /** MCP server display name. */
  readonly mcpServerDisplayName: string;
  /** Safe connector description. */
  readonly description: string | null;
  /** Optional category slug for filtering and display. */
  readonly categorySlug: string | null;
  /** Boundary where auth is configured for the connector. */
  readonly authBoundary: AuthBoundary;
  /** Endpoint auth type exposed by the connector. */
  readonly authType: EndpointAuthType;
  /** Endpoint transport used by the connector. */
  readonly transport: EndpointTransport;
  /** Count of visible tools in the connector. */
  readonly toolCount: number;
}

/**
 * Safe visible tool metadata for connector-details operations.
 */
export interface ConnectorDetailTool {
  /** Native tool name within the connector. */
  readonly name: string;
  /** Gateway wire name exposed to MCP clients. */
  readonly wireName: string;
  /** Tool display name. */
  readonly displayName: string;
  /** Safe tool description. */
  readonly description: string | null;
  /** Provider scopes required by the native connector tool. */
  readonly requiredScopes: readonly string[];
  /** Tool risk classification. */
  readonly riskLevel: ToolRiskLevel;
  /** Default permission applied before user customization. */
  readonly defaultPermission: ToolDefaultPermission;
}

/**
 * Safe connector details returned by the catalog port.
 */
export interface ConnectorDetail {
  /** Provider slug that owns the MCP server. */
  readonly providerSlug: string;
  /** Provider display name. */
  readonly providerDisplayName: string;
  /** Provider lifecycle status. */
  readonly providerStatus: ProviderStatus;
  /** MCP server slug within the provider. */
  readonly mcpServerSlug: string;
  /** MCP server display name. */
  readonly mcpServerDisplayName: string;
  /** MCP server lifecycle status. */
  readonly mcpServerStatus: ProviderStatus;
  /** Safe connector description. */
  readonly description: string | null;
  /** Optional category slug for display. */
  readonly categorySlug: string | null;
  /** Boundary where auth is configured for the connector. */
  readonly authBoundary: AuthBoundary;
  /** Endpoint auth type exposed by the connector. */
  readonly authType: EndpointAuthType;
  /** Endpoint transport used by the connector. */
  readonly transport: EndpointTransport;
  /** Visible tool metadata for the connector. */
  readonly tools: readonly ConnectorDetailTool[];
}

/**
 * Port used by the MCP gateway service to read safe connector catalog data.
 */
export interface ConnectorCatalogPort {
  /**
   * Lists connector catalog rows for one environment and optional filters.
   *
   * @param input - Environment and optional connector filters.
   * @returns Safe catalog rows suitable for MCP structured content.
   */
  listConnectors(
    input: ConnectorCatalogListInput,
  ): Promise<readonly ConnectorCatalogItem[]>;

  /**
   * Gets safe details for one connector.
   *
   * @param input - Environment and connector reference.
   * @returns Connector details, or null when the connector is not found.
   */
  getConnectorDetails(
    input: ConnectorCatalogDetailInput,
  ): Promise<ConnectorDetail | null>;
}

/**
 * Input used to list safe connector catalog rows.
 */
export interface ConnectorCatalogListInput {
  /** Registry environment used to filter connector endpoints. */
  readonly environment: EndpointEnvironment;
  /** Request or correlation ID for downstream audit and observability hooks. */
  readonly requestId: string;
  /** Authenticated user for future user-scoped connector visibility. */
  readonly user: GatewayUserContext;
  /** Optional provider slug filter. */
  readonly providerSlug?: string;
  /** Optional category slug filter. */
  readonly categorySlug?: string;
}

/**
 * Input used to fetch safe details for one connector.
 */
export interface ConnectorCatalogDetailInput {
  /** Registry environment used to filter connector endpoints. */
  readonly environment: EndpointEnvironment;
  /** Request or correlation ID for downstream audit and observability hooks. */
  readonly requestId: string;
  /** Authenticated user for future user-scoped connector visibility. */
  readonly user: GatewayUserContext;
  /** Provider slug that owns the MCP server. */
  readonly providerSlug: string;
  /** MCP server slug within the provider. */
  readonly mcpServerSlug: string;
}

/**
 * Input supplied to a management-link provider for connector web actions.
 */
export interface ManagementLinkInput {
  /** Web action requested by the MCP management tool. */
  readonly action: 'connect_connector' | 'manage_permissions';
  /** Registry environment used to validate the target connector. */
  readonly environment: EndpointEnvironment;
  /** Request or correlation ID for downstream audit and observability hooks. */
  readonly requestId: string;
  /** Authenticated user requesting the link. */
  readonly user: GatewayUserContext;
  /** Provider slug that owns the MCP server. */
  readonly providerSlug: string;
  /** MCP server slug within the provider. */
  readonly mcpServerSlug: string;
}

/**
 * Result returned by a management-link provider.
 */
export type ManagementLinkResult =
  | {
      /** Whether a link could be created for the requested action. */
      readonly available: true;
      /** Safe web URL returned to the MCP client. */
      readonly url: string;
      /** Expiry timestamp for the returned URL. */
      readonly expiresAt: Date;
    }
  | {
      /** Whether a link could be created for the requested action. */
      readonly available: false;
    };

/**
 * Port used by the MCP gateway service to create connector management links.
 */
export interface ManagementLinkPort {
  /**
   * Creates a short-lived connector management link.
   *
   * @param input - Action, request context, user, and connector reference.
   * @returns Link details when available, otherwise a safe unavailable result.
   */
  createLink(input: ManagementLinkInput): Promise<ManagementLinkResult>;
}

/**
 * Input accepted by the gateway tool dispatcher.
 */
export interface GatewayToolCallInput {
  /** MCP tool name requested by the client. */
  readonly name: string;
  /** Raw tool arguments supplied by the client. */
  readonly arguments: unknown;
  /** Request context for the gateway call. */
  readonly context: GatewayToolContext;
}

/**
 * Result returned by the gateway tool dispatcher.
 */
export interface GatewayToolCallResult {
  /** Whether the result represents a safe tool error. */
  readonly isError?: boolean;
  /** Text content returned to the MCP client. */
  readonly content: readonly TextContentItem[];
  /** Optional structured content returned to the MCP client. */
  readonly structuredContent?: unknown;
}

/**
 * Port used by the MCP gateway service to expose runtime external tools.
 */
export interface ExternalToolProviderPort {
  /**
   * Lists external tool definitions visible to the current gateway caller.
   *
   * @param context - Request context for user-scoped runtime visibility.
   * @returns External MCP tool definitions safe for the caller.
   */
  listExternalTools(
    context: GatewayToolContext,
  ): Promise<readonly GatewayToolDefinition[]>;

  /**
   * Calls one external MCP tool through the runtime provider.
   *
   * @param input - Tool name, raw arguments, and request context.
   * @returns Safe MCP tool call result from the runtime provider.
   */
  callExternalTool(input: GatewayToolCallInput): Promise<GatewayToolCallResult>;
}

/**
 * Constructor options for McpGatewayService.
 */
export interface McpGatewayServiceOptions {
  /** Catalog port used to read connector metadata. */
  readonly catalog: ConnectorCatalogPort;
  /** Optional port used to create connector web management links. */
  readonly managementLinks?: ManagementLinkPort;
  /** Optional port used to expose and call runtime external MCP tools. */
  readonly externalTools?: ExternalToolProviderPort;
}

/**
 * Dispatches pure Pine Connect MCP gateway management tools.
 */
export class McpGatewayService {
  private readonly catalog: ConnectorCatalogPort;
  private readonly managementLinks: ManagementLinkPort | undefined;
  private readonly externalTools: ExternalToolProviderPort | undefined;

  /**
   * Creates a management-tool gateway service.
   *
   * @param options - Service dependencies.
   */
  constructor(options: McpGatewayServiceOptions) {
    this.catalog = options.catalog;
    this.managementLinks = options.managementLinks;
    this.externalTools = options.externalTools;
  }

  /**
   * Lists static management tool definitions synchronously.
   *
   * @returns Management tool definitions in MCP tool-name order.
   */
  listToolDefinitions(): readonly ManagementGatewayToolDefinition[];

  /**
   * Lists management tool definitions first, followed by visible external
   * runtime tool definitions when an external provider is configured.
   *
   * @param context - Request context for user-scoped external tool visibility.
   * @returns Gateway tool definitions in MCP tool-name order.
   */
  listToolDefinitions(
    context: GatewayToolContext,
  ): Promise<readonly GatewayToolDefinition[]>;

  listToolDefinitions(
    context?: GatewayToolContext,
  ):
    | readonly ManagementGatewayToolDefinition[]
    | Promise<readonly GatewayToolDefinition[]> {
    if (context === undefined) {
      return managementToolDefinitions;
    }

    return this.listContextualToolDefinitions(context);
  }

  private async listContextualToolDefinitions(
    context: GatewayToolContext,
  ): Promise<readonly GatewayToolDefinition[]> {
    let externalToolDefinitions: readonly GatewayToolDefinition[];

    try {
      externalToolDefinitions =
        (await this.externalTools?.listExternalTools(context)) ?? [];
    } catch {
      externalToolDefinitions = [];
    }

    return [
      ...managementToolDefinitions,
      ...externalToolDefinitions,
    ];
  }

  /**
   * Calls one gateway management tool by name.
   *
   * @param input - Tool name, raw arguments, and request context.
   * @returns Safe MCP tool call result.
   */
  async callTool(input: GatewayToolCallInput): Promise<GatewayToolCallResult> {
    if (!isManagementToolName(input.name)) {
      return this.externalTools?.callExternalTool(input) ?? unknownToolResult();
    }

    switch (input.name) {
      case 'list_connectors':
        return this.listConnectors(input);
      case 'get_connector_details':
        return this.getConnectorDetails(input);
      case 'get_connected_connectors':
        return this.getConnectedConnectors(input);
      case 'start_connector_connection':
        return this.startConnectorConnection(input);
      case 'manage_connector_permissions':
        return this.manageConnectorPermissions(input);
    }
  }

  private async listConnectors(
    input: GatewayToolCallInput,
  ): Promise<GatewayToolCallResult> {
    const parsed = parseToolArguments(
      listConnectorsInputSchema,
      input.arguments,
    );

    if (!parsed.success) {
      return invalidArgumentsResult();
    }

    const listInput: {
      readonly environment: EndpointEnvironment;
      readonly requestId: string;
      readonly user: GatewayUserContext;
      providerSlug?: string;
      categorySlug?: string;
    } = {
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
    };

    if (parsed.data.providerSlug !== undefined) {
      listInput.providerSlug = parsed.data.providerSlug;
    }

    if (parsed.data.categorySlug !== undefined) {
      listInput.categorySlug = parsed.data.categorySlug;
    }

    const connectors = await this.catalog.listConnectors(listInput);

    return {
      content: [
        {
          type: 'text',
          text: `Pine Connect found ${connectors.length} connector(s).`,
        },
      ],
      structuredContent: { connectors },
    };
  }

  private async getConnectorDetails(
    input: GatewayToolCallInput,
  ): Promise<GatewayToolCallResult> {
    const parsed = parseConnectorRef(input.arguments);

    if (!parsed.success) {
      return invalidArgumentsResult();
    }

    const connector = await this.catalog.getConnectorDetails({
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (connector === null) {
      return connectorNotFoundResult();
    }

    return {
      content: [
        {
          type: 'text',
          text: `${connector.mcpServerDisplayName} exposes ${connector.tools.length} visible tool(s).`,
        },
      ],
      structuredContent: {
        connector: {
          providerSlug: connector.providerSlug,
          providerDisplayName: connector.providerDisplayName,
          mcpServerSlug: connector.mcpServerSlug,
          mcpServerDisplayName: connector.mcpServerDisplayName,
          authBoundary: connector.authBoundary,
        },
        tools: connector.tools,
      },
    };
  }

  private getConnectedConnectors(
    input: GatewayToolCallInput,
  ): GatewayToolCallResult {
    const parsed = parseToolArguments(emptyToolInputSchema, input.arguments);

    if (!parsed.success) {
      return invalidArgumentsResult();
    }

    return {
      content: [
        {
          type: 'text',
          text: 'Pine Connect connection state is not available yet.',
        },
      ],
      structuredContent: {
        connectionStateAvailable: false,
        connections: [],
      },
    };
  }

  private async startConnectorConnection(
    input: GatewayToolCallInput,
  ): Promise<GatewayToolCallResult> {
    const parsed = parseConnectorRef(input.arguments);

    if (!parsed.success) {
      return invalidArgumentsResult();
    }

    const connector = await this.catalog.getConnectorDetails({
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (connector === null) {
      return connectorNotFoundResult();
    }

    const link = await this.managementLinks?.createLink({
      action: 'connect_connector',
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (link?.available === true) {
      return {
        content: [
          {
            type: 'text',
            text: `Open the Pine Connect link to connect ${connector.providerDisplayName} ${connector.mcpServerDisplayName}.`,
          },
        ],
        structuredContent: {
          providerSlug: parsed.data.providerSlug,
          mcpServerSlug: parsed.data.mcpServerSlug,
          connectionFlowAvailable: true,
          connectionUrl: link.url,
          expiresAt: link.expiresAt.toISOString(),
        },
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: 'Pine Connect connection flows are not available yet.',
        },
      ],
      structuredContent: {
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        connectionFlowAvailable: false,
        connectorManagementUrl: connectorManagementUrl(input.context.appBaseUrl),
      },
    };
  }

  private async manageConnectorPermissions(
    input: GatewayToolCallInput,
  ): Promise<GatewayToolCallResult> {
    const parsed = parseConnectorRef(input.arguments);

    if (!parsed.success) {
      return invalidArgumentsResult();
    }

    const connector = await this.catalog.getConnectorDetails({
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (connector === null) {
      return connectorNotFoundResult();
    }

    const link = await this.managementLinks?.createLink({
      action: 'manage_permissions',
      environment: input.context.environment,
      requestId: input.context.requestId,
      user: input.context.user,
      providerSlug: parsed.data.providerSlug,
      mcpServerSlug: parsed.data.mcpServerSlug,
    });

    if (link?.available === true) {
      return {
        content: [
          {
            type: 'text',
            text: `Open the Pine Connect link to manage permissions for ${connector.providerDisplayName} ${connector.mcpServerDisplayName}.`,
          },
        ],
        structuredContent: {
          providerSlug: parsed.data.providerSlug,
          mcpServerSlug: parsed.data.mcpServerSlug,
          permissionManagementAvailable: true,
          permissionsUrl: link.url,
          expiresAt: link.expiresAt.toISOString(),
        },
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: 'Pine Connect permission management is not available yet.',
        },
      ],
      structuredContent: {
        providerSlug: parsed.data.providerSlug,
        mcpServerSlug: parsed.data.mcpServerSlug,
        permissionManagementAvailable: false,
        connectorManagementUrl: connectorManagementUrl(input.context.appBaseUrl),
      },
    };
  }
}

function parseConnectorRef(
  value: unknown,
): { readonly success: true; readonly data: ConnectorRefInput } | {
  readonly success: false;
} {
  return parseToolArguments(connectorRefInputSchema, value);
}

function parseToolArguments<T>(
  schema: ZodType<T>,
  value: unknown,
): { readonly success: true; readonly data: T } | { readonly success: false } {
  try {
    return { success: true, data: schema.parse(value ?? {}) };
  } catch (error) {
    if (error instanceof ZodError) {
      return { success: false };
    }

    throw error;
  }
}

function connectorManagementUrl(appBaseUrl: string): string {
  return new URL('/auth/pine-connect', appBaseUrl).toString();
}

function invalidArgumentsResult(): GatewayToolCallResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: 'Pine Connect received invalid tool arguments.',
      },
    ],
  };
}

function connectorNotFoundResult(): GatewayToolCallResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: 'Pine Connect could not find that connector.',
      },
    ],
  };
}

function unknownToolResult(): GatewayToolCallResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: 'Pine Connect does not expose the requested tool.',
      },
    ],
  };
}
