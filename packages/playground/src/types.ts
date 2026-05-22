/** Kind of simulated event represented by a playground scenario step. */
export type PlaygroundScenarioStepKind =
  | 'client_request'
  | 'gateway_decision'
  | 'safety_event'
  | 'server_response'
  | 'user_action';

/** Expected policy or runtime decision for a deterministic playground step. */
export type PlaygroundScenarioExpectedDecision =
  | 'allow'
  | 'blocked'
  | 'confirmation_required'
  | 'deny'
  | 'reconnect_required';

/**
 * Sanitized deterministic display data for scenario summaries.
 *
 * Values of this type are safe labels and summaries for playground rendering and
 * tests. They must not contain raw provider payloads, raw prompts, raw MCP tool
 * arguments, credentials, secrets, customer data, real URLs, or live endpoints.
 */
export type PlaygroundScenarioDataValue =
  | boolean
  | number
  | string
  | readonly PlaygroundScenarioDataValue[]
  | { readonly [key: string]: PlaygroundScenarioDataValue };

/** Synthetic actor metadata used to make scenario identity and permissions explicit. */
export interface PlaygroundActorProfile {
  readonly id: string;
  readonly role: string;
  readonly clientProfile: string;
  readonly organizationLabel: string;
  readonly permissionPosture: string;
}

/** Synthetic environment metadata describing mock or sandbox scenario constraints. */
export interface PlaygroundEnvironmentProfile {
  readonly id: string;
  readonly mode: 'mock' | 'sandbox';
  readonly providerProfile: string;
  readonly featureFlags: readonly string[];
  readonly safetyGates: readonly string[];
}

/** A deterministic, sanitized step in a playground scenario. */
export interface PlaygroundScenarioStep {
  readonly id: string;
  readonly label: string;
  readonly kind: PlaygroundScenarioStepKind;
  /**
   * Sanitized deterministic display summary of the simulated step input.
   *
   * This must not include raw provider payloads, raw prompts, raw MCP args,
   * credentials, secrets, customer data, real URLs, or live endpoints.
   */
  readonly input: { readonly [key: string]: PlaygroundScenarioDataValue };
  /**
   * Sanitized deterministic display summary of the simulated step output.
   *
   * This must not include raw provider payloads, raw prompts, raw MCP args,
   * credentials, secrets, customer data, real URLs, or live endpoints.
   */
  readonly output: { readonly [key: string]: PlaygroundScenarioDataValue };
  readonly expectedDecision: PlaygroundScenarioExpectedDecision;
}

/** Complete deterministic playground scenario safe for UI display and tests. */
export interface PlaygroundScenario {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly actor: PlaygroundActorProfile;
  readonly environment: PlaygroundEnvironmentProfile;
  readonly steps: readonly PlaygroundScenarioStep[];
}

/** Stable identifiers for deterministic MCP client profiles exposed by the playground package. */
export type PlaygroundMcpClientProfileId =
  | 'chatgpt_connector_like'
  | 'claude_desktop_like'
  | 'generic_mcp_client';

/** JSON-RPC version used by every simulated MCP transcript message. */
export type PlaygroundMcpJsonRpcVersion = '2.0';

/** Deterministic request identifiers used in generated MCP JSON-RPC examples. */
export type PlaygroundMcpJsonRpcId =
  | 1
  | 'connector_rpc_001'
  | 'connector_rpc_002'
  | 'connector_rpc_003'
  | 'desktop_rpc_001'
  | 'desktop_rpc_002'
  | 'desktop_rpc_003'
  | 'generic_rpc_001'
  | 'generic_rpc_002'
  | 'generic_rpc_003'
  | 'mock_rpc_001'
  | 'mock_rpc_002'
  | 'mock_rpc_003';

/** MCP methods currently modeled by deterministic playground transcript examples. */
export type PlaygroundMcpMethod =
  | 'initialize'
  | 'notifications/initialized'
  | 'tools/call'
  | 'tools/list';

/**
 * Synthetic JSON data that is safe for playground rendering, tests, screenshots, and evidence.
 *
 * Values using this type must remain deterministic and must not contain raw provider payloads,
 * raw prompts, raw real MCP tool arguments, credentials, live URLs, or executable endpoints.
 */
export type PlaygroundMcpSafeJsonValue =
  | boolean
  | null
  | number
  | string
  | readonly PlaygroundMcpSafeJsonValue[]
  | PlaygroundMcpSafeJsonObject;

/** Object shape for sanitized JSON data that can be shared across playground modules. */
export interface PlaygroundMcpSafeJsonObject {
  readonly [key: string]: PlaygroundMcpSafeJsonValue;
}

/** JSON-RPC request envelope for a simulated MCP client request. */
export interface PlaygroundMcpJsonRpcRequest<
  Method extends PlaygroundMcpMethod = PlaygroundMcpMethod,
  Params extends PlaygroundMcpSafeJsonObject = PlaygroundMcpSafeJsonObject,
> {
  readonly jsonrpc: PlaygroundMcpJsonRpcVersion;
  readonly id: PlaygroundMcpJsonRpcId;
  readonly method: Method;
  readonly params: Params;
}

/** JSON-RPC notification envelope for simulated MCP client events without response ids. */
export interface PlaygroundMcpJsonRpcNotification<
  Method extends PlaygroundMcpMethod = PlaygroundMcpMethod,
  Params extends PlaygroundMcpSafeJsonObject = PlaygroundMcpSafeJsonObject,
> {
  readonly jsonrpc: PlaygroundMcpJsonRpcVersion;
  readonly method: Method;
  readonly params: Params;
}

/** JSON-RPC success envelope for sanitized simulated MCP server responses. */
export interface PlaygroundMcpJsonRpcSuccessResponse<
  Result extends PlaygroundMcpSafeJsonObject = PlaygroundMcpSafeJsonObject,
> {
  readonly jsonrpc: PlaygroundMcpJsonRpcVersion;
  readonly id: PlaygroundMcpJsonRpcId;
  readonly result: Result;
}

/** JSON-RPC error envelope for sanitized simulated MCP server failures. */
export interface PlaygroundMcpJsonRpcErrorResponse {
  readonly jsonrpc: PlaygroundMcpJsonRpcVersion;
  readonly id: PlaygroundMcpJsonRpcId;
  readonly error: {
    readonly code: number;
    readonly message: string;
    readonly data?: PlaygroundMcpSafeJsonObject;
  };
}

/** Union of every JSON-RPC envelope shape used by playground MCP transcripts. */
export type PlaygroundMcpJsonRpcMessage =
  | PlaygroundMcpJsonRpcErrorResponse
  | PlaygroundMcpJsonRpcNotification
  | PlaygroundMcpJsonRpcRequest
  | PlaygroundMcpJsonRpcSuccessResponse;

/** Initialize request shape emitted by deterministic simulated MCP clients. */
export type PlaygroundMcpInitializeRequest = PlaygroundMcpJsonRpcRequest<
  'initialize',
  {
    readonly protocolVersion: string;
    readonly capabilities: PlaygroundMcpSafeJsonObject;
    readonly clientInfo: {
      readonly name: string;
      readonly version: string;
    };
  }
>;

/** Initialize response shape returned by deterministic simulated MCP servers. */
export type PlaygroundMcpInitializeResponse = PlaygroundMcpJsonRpcSuccessResponse<{
  readonly protocolVersion: string;
  readonly capabilities: PlaygroundMcpSafeJsonObject;
  readonly serverInfo: {
    readonly name: string;
    readonly version: string;
  };
}>;

/** Initialized notification shape emitted after a simulated MCP handshake completes. */
export type PlaygroundMcpInitializedNotification = PlaygroundMcpJsonRpcNotification<
  'notifications/initialized',
  {
    readonly status: string;
    readonly capabilitySummary: string;
  }
>;

/** Tools/list request shape emitted by deterministic simulated MCP clients. */
export type PlaygroundMcpToolsListRequest = PlaygroundMcpJsonRpcRequest<
  'tools/list',
  {
    readonly cursor: null | string;
  }
>;

/** Tools/list response shape advertising sanitized synthetic tool definitions. */
export type PlaygroundMcpToolsListResponse = PlaygroundMcpJsonRpcSuccessResponse<{
  readonly tools: readonly {
    readonly name: string;
    readonly description: string;
    readonly inputSchema: PlaygroundMcpSafeJsonObject;
  }[];
}>;

/** Tools/call request shape using sanitized synthetic arguments only. */
export type PlaygroundMcpToolsCallRequest = PlaygroundMcpJsonRpcRequest<
  'tools/call',
  {
    readonly name: string;
    readonly arguments: PlaygroundMcpSafeJsonObject;
  }
>;

/** Tools/call response shape containing sanitized synthetic content and structured data. */
export type PlaygroundMcpToolsCallResponse = PlaygroundMcpJsonRpcSuccessResponse<{
  readonly content: readonly {
    readonly type: 'text';
    readonly text: string;
  }[];
  readonly structuredContent: PlaygroundMcpSafeJsonObject;
  readonly isError: boolean;
}>;

/** Metadata for a deterministic MCP client profile selectable in playground examples. */
export interface PlaygroundMcpClientProfile {
  readonly id: PlaygroundMcpClientProfileId;
  readonly label: string;
  readonly summary: string;
  readonly clientName: string;
  readonly clientVersion: string;
  readonly capabilityStyle: 'connector' | 'desktop' | 'minimal';
  readonly requestOrder: readonly PlaygroundMcpMethod[];
  readonly toolCallStyle: string;
}

/** One sanitized request, notification, and/or response step in a generated MCP transcript. */
export interface PlaygroundMcpConversationExampleMessage {
  readonly method: PlaygroundMcpMethod;
  readonly label: string;
  readonly request?:
    | PlaygroundMcpInitializeRequest
    | PlaygroundMcpToolsCallRequest
    | PlaygroundMcpToolsListRequest;
  readonly notification?: PlaygroundMcpInitializedNotification;
  readonly response?:
    | PlaygroundMcpInitializeResponse
    | PlaygroundMcpJsonRpcErrorResponse
    | PlaygroundMcpToolsCallResponse
    | PlaygroundMcpToolsListResponse;
}

/** Complete deterministic MCP transcript example for one simulated client profile. */
export interface PlaygroundMcpConversationExample {
  readonly profile: PlaygroundMcpClientProfile;
  readonly messages: readonly PlaygroundMcpConversationExampleMessage[];
}
