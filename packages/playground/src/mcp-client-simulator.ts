import type {
  PlaygroundMcpClientProfile,
  PlaygroundMcpClientProfileId,
  PlaygroundMcpConversationExample,
  PlaygroundMcpConversationExampleMessage,
  PlaygroundMcpInitializeRequest,
  PlaygroundMcpInitializeResponse,
  PlaygroundMcpInitializedNotification,
  PlaygroundMcpJsonRpcId,
  PlaygroundMcpMethod,
  PlaygroundMcpSafeJsonObject,
  PlaygroundMcpSafeJsonValue,
  PlaygroundMcpToolsCallRequest,
  PlaygroundMcpToolsCallResponse,
  PlaygroundMcpToolsListRequest,
  PlaygroundMcpToolsListResponse,
} from './types.js';

const jsonRpcVersion = '2.0' as const;
const protocolVersion = '2025-03-26' as const;
const simulatedVersion = 'playground-simulated' as const;
const redactedValue = '[REDACTED]' as const;
const safeErrorMessage = 'Unsafe playground MCP JSON value.' as const;

const requestOrder = [
  'initialize',
  'notifications/initialized',
  'tools/list',
  'tools/call',
] as const satisfies readonly PlaygroundMcpMethod[];

export const playgroundMcpClientProfiles = [
  {
    id: 'generic_mcp_client',
    label: 'Generic MCP client',
    summary: 'Simulates a minimal MCP client using neutral synthetic capabilities.',
    clientName: 'Generic MCP Client Simulator',
    clientVersion: simulatedVersion,
    capabilityStyle: 'minimal',
    requestOrder,
    toolCallStyle: 'Uses a compact synthetic lookup argument summary.',
  },
  {
    id: 'claude_desktop_like',
    label: 'Claude Desktop-like client',
    summary: 'Simulates a desktop-oriented MCP client with synthetic local configuration labels.',
    clientName: 'Claude Desktop-Like MCP Simulator',
    clientVersion: simulatedVersion,
    capabilityStyle: 'desktop',
    requestOrder,
    toolCallStyle: 'Uses a synthetic workspace review argument summary.',
  },
  {
    id: 'chatgpt_connector_like',
    label: 'ChatGPT connector-like client',
    summary: 'Simulates a connector-oriented MCP client with synthetic hosted-client labels.',
    clientName: 'ChatGPT Connector-Like MCP Simulator',
    clientVersion: simulatedVersion,
    capabilityStyle: 'connector',
    requestOrder,
    toolCallStyle: 'Uses a synthetic connector preview argument summary.',
  },
] as const satisfies readonly PlaygroundMcpClientProfile[];

type ProfileFixture = {
  readonly requestIds: readonly [PlaygroundMcpJsonRpcId, PlaygroundMcpJsonRpcId, PlaygroundMcpJsonRpcId];
  readonly capabilitySummary: string;
  readonly initializeCapabilities: PlaygroundMcpSafeJsonObject;
  readonly toolArguments: PlaygroundMcpSafeJsonObject & {
    readonly recordCategory: string;
    readonly limit: number;
    readonly previewMode?: string;
    readonly reviewMode?: string;
  };
  readonly resultText: string;
  readonly structuredContent: PlaygroundMcpSafeJsonObject;
};

const profileFixtures = {
  generic_mcp_client: {
    requestIds: ['generic_rpc_001', 'generic_rpc_002', 'generic_rpc_003'],
    capabilitySummary: 'minimal_tools_only',
    initializeCapabilities: {
      tools: true,
    },
    toolArguments: {
      recordCategory: 'sample_records',
      limit: 3,
    },
    resultText: 'Synthetic search completed for sample records.',
    structuredContent: {
      resultLabel: 'mock_search_records_result',
      recordCount: 3,
    },
  },
  claude_desktop_like: {
    requestIds: ['desktop_rpc_001', 'desktop_rpc_002', 'desktop_rpc_003'],
    capabilitySummary: 'desktop_tools_with_synthetic_config',
    initializeCapabilities: {
      tools: true,
      resources: false,
      prompts: false,
      desktopConfigProfile: 'synthetic_local_config',
    },
    toolArguments: {
      recordCategory: 'desktop_sample_records',
      reviewMode: 'synthetic_local_review',
      limit: 2,
    },
    resultText: 'Synthetic desktop-style review completed for sample records.',
    structuredContent: {
      resultLabel: 'mock_desktop_review_result',
      recordCount: 2,
      reviewMode: 'synthetic_local_review',
    },
  },
  chatgpt_connector_like: {
    requestIds: ['connector_rpc_001', 'connector_rpc_002', 'connector_rpc_003'],
    capabilitySummary: 'connector_tools_with_synthetic_preview',
    initializeCapabilities: {
      tools: true,
      resources: false,
      prompts: false,
      connectorProfile: 'synthetic_hosted_client',
    },
    toolArguments: {
      recordCategory: 'connector_sample_records',
      previewMode: 'synthetic_connector_preview',
      limit: 1,
    },
    resultText: 'Synthetic connector-style preview completed for sample records.',
    structuredContent: {
      resultLabel: 'mock_connector_preview_result',
      recordCount: 1,
      previewMode: 'synthetic_connector_preview',
    },
  },
} as const satisfies Record<PlaygroundMcpClientProfileId, ProfileFixture>;

const unsafeKeyNames = new Set([
  'accesstoken',
  'apikey',
  'argumentsfromuser',
  'authcode',
  'clientsecret',
  'conversation',
  'cookie',
  'developerprompt',
  'idtoken',
  'password',
  'prompt',
  'privatekey',
  'providerpayload',
  'rawargs',
  'rawprompt',
  'rawproviderpayload',
  'rawtoolargs',
  'realtoolargs',
  'refreshtoken',
  'session',
  'setcookie',
  'systemprompt',
  'toolargs',
  'userprompt',
]);

const unsafeStringPatterns = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:postgres|postgresql|mysql|redis|rediss):\/\/[^\s"]+/iu,
  /https?:\/\/[^\s"]+/iu,
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/iu,
  /\blocalhost\b/iu,
  /\b(?:127\.0\.0\.1|0\.0\.0\.0|::1)\b/u,
  /\b(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\b/u,
  /\b[A-Za-z][A-Za-z0-9_-]*=[^;=\s]+;\s*(?:HttpOnly|Secure|SameSite=Strict|SameSite=Lax|SameSite=None)\b/iu,
  /\b(?:sk-[A-Za-z0-9-]{8,}|ghp_[A-Za-z0-9_]{8,}|xoxb-[A-Za-z0-9-]{8,}|npm_[A-Za-z0-9]{8,})\b/u,
  /\b(?:access|refresh|id)[_-]?token\b/iu,
  /\bapi[_-]?key\b/iu,
  /\bauth(?:orization)?[_-]?code\b/iu,
  /\b(?:cookie|set-cookie|password|private[_-]?key|client[_-]?secret|session)\b/iu,
  /\b(?:provider_response|upstream_payload|raw_payload|raw[_-]?provider[_-]?payload)\b/iu,
  /\b(?:system_prompt|developer_prompt|user_prompt|raw[_-]?prompt|conversation)\b/iu,
  /\b(?:raw_args|toolArgs|argumentsFromUser|raw[_-]?tool[_-]?args|realToolArgs)\b/u,
] as const;

const normalizeKey = (key: string): string => key.replace(/[-_]/gu, '').toLowerCase();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isUnsafeKey = (key: string): boolean => unsafeKeyNames.has(normalizeKey(key));

const isUnsafeString = (value: string): boolean =>
  unsafeStringPatterns.some((pattern) => pattern.test(value));

const throwUnsafeValue = (): never => {
  throw new Error(safeErrorMessage);
};

const assertKeyIsSafe = (key: string): void => {
  if (isUnsafeKey(key)) {
    throwUnsafeValue();
  }
};

const assertEntryIsSafe = (key: string, value: unknown): void => {
  assertKeyIsSafe(key);

  if (normalizeKey(key) === 'prompts' && value !== false) {
    throwUnsafeValue();
  }
};

export const getPlaygroundMcpClientProfile = (
  profileId: string,
): PlaygroundMcpClientProfile | undefined =>
  playgroundMcpClientProfiles.find((profile) => profile.id === profileId);

export const assertPlaygroundMcpJsonValueIsSafe = (value: unknown): void => {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return;
  }

  if (typeof value === 'string') {
    if (isUnsafeString(value)) {
      throwUnsafeValue();
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      assertPlaygroundMcpJsonValueIsSafe(item);
    }
    return;
  }

  if (isRecord(value)) {
    for (const [key, nestedValue] of Object.entries(value)) {
      assertEntryIsSafe(key, nestedValue);
      assertPlaygroundMcpJsonValueIsSafe(nestedValue);
    }
    return;
  }

  return throwUnsafeValue();
};

export const sanitizePlaygroundMcpJsonValue = (value: unknown): PlaygroundMcpSafeJsonValue => {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    if (isUnsafeString(value)) {
      throwUnsafeValue();
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizePlaygroundMcpJsonValue(item));
  }

  if (isRecord(value)) {
    const sanitized: Record<string, PlaygroundMcpSafeJsonValue> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      assertEntryIsSafe(key, nestedValue);

      if (key === 'displaySecretPlaceholder') {
        sanitized[key] =
          typeof nestedValue === 'string' && isUnsafeString(nestedValue)
            ? redactedValue
            : sanitizePlaygroundMcpJsonValue(nestedValue);
        continue;
      }

      sanitized[key] = sanitizePlaygroundMcpJsonValue(nestedValue);
    }

    return sanitized;
  }

  return throwUnsafeValue();
};

const sanitizeExample = (
  example: PlaygroundMcpConversationExample,
): PlaygroundMcpConversationExample => {
  assertPlaygroundMcpJsonValueIsSafe(example);
  return example;
};

const createInitializeMessage = (
  profile: PlaygroundMcpClientProfile,
  fixture: ProfileFixture,
): PlaygroundMcpConversationExampleMessage => {
  const request: PlaygroundMcpInitializeRequest = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[0],
    method: 'initialize',
    params: {
      protocolVersion,
      capabilities: fixture.initializeCapabilities,
      clientInfo: {
        name: profile.clientName,
        version: profile.clientVersion,
      },
    },
  };
  const response: PlaygroundMcpInitializeResponse = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[0],
    result: {
      protocolVersion,
      capabilities: {
        tools: {
          listChanged: false,
        },
      },
      serverInfo: {
        name: 'Pine Connect Playground MCP Simulator',
        version: simulatedVersion,
      },
    },
  };

  return {
    method: 'initialize',
    label: 'initialize',
    request,
    response,
  };
};

const createInitializedMessage = (
  fixture: ProfileFixture,
): PlaygroundMcpConversationExampleMessage => {
  const notification: PlaygroundMcpInitializedNotification = {
    jsonrpc: jsonRpcVersion,
    method: 'notifications/initialized',
    params: {
      status: 'initialized',
      capabilitySummary: fixture.capabilitySummary,
    },
  };

  return {
    method: 'notifications/initialized',
    label: 'initialized notification',
    notification,
  };
};

const createSearchRecordsInputProperties = (
  fixture: ProfileFixture,
): PlaygroundMcpSafeJsonObject => {
  const properties: Record<string, PlaygroundMcpSafeJsonValue> = {
    recordCategory: {
      type: 'string',
      enum: [fixture.toolArguments.recordCategory],
    },
    limit: {
      type: 'number',
      minimum: 1,
      maximum: 5,
    },
  };

  if (fixture.toolArguments.reviewMode !== undefined) {
    properties.reviewMode = {
      type: 'string',
      enum: [fixture.toolArguments.reviewMode],
    };
  }

  if (fixture.toolArguments.previewMode !== undefined) {
    properties.previewMode = {
      type: 'string',
      enum: [fixture.toolArguments.previewMode],
    };
  }

  return properties;
};

const createToolsListMessage = (fixture: ProfileFixture): PlaygroundMcpConversationExampleMessage => {
  const request: PlaygroundMcpToolsListRequest = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[1],
    method: 'tools/list',
    params: {
      cursor: null,
    },
  };
  const response: PlaygroundMcpToolsListResponse = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[1],
    result: {
      tools: [
        {
          name: 'mock_search_records',
          description: 'Search synthetic records for playground review.',
          inputSchema: {
            type: 'object',
            properties: createSearchRecordsInputProperties(fixture),
          },
        },
        {
          name: 'mock_create_summary',
          description: 'Create a synthetic summary from sample records.',
          inputSchema: {
            type: 'object',
            properties: {
              summaryStyle: {
                type: 'string',
                enum: ['short_synthetic_summary'],
              },
            },
          },
        },
      ],
    },
  };

  return {
    method: 'tools/list',
    label: 'tools list',
    request,
    response,
  };
};

const createToolsCallMessage = (fixture: ProfileFixture): PlaygroundMcpConversationExampleMessage => {
  const request: PlaygroundMcpToolsCallRequest = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[2],
    method: 'tools/call',
    params: {
      name: 'mock_search_records',
      arguments: fixture.toolArguments,
    },
  };
  const response: PlaygroundMcpToolsCallResponse = {
    jsonrpc: jsonRpcVersion,
    id: fixture.requestIds[2],
    result: {
      content: [
        {
          type: 'text',
          text: fixture.resultText,
        },
      ],
      structuredContent: fixture.structuredContent,
      isError: false,
    },
  };

  return {
    method: 'tools/call',
    label: 'tools call',
    request,
    response,
  };
};

export const createPlaygroundMcpConversationExample = (
  profileId: string,
): PlaygroundMcpConversationExample => {
  const profile = getPlaygroundMcpClientProfile(profileId);

  if (profile === undefined) {
    throw new Error('Unknown playground MCP client profile.');
  }

  const fixture = profileFixtures[profile.id];
  return sanitizeExample({
    profile,
    messages: [
      createInitializeMessage(profile, fixture),
      createInitializedMessage(fixture),
      createToolsListMessage(fixture),
      createToolsCallMessage(fixture),
    ],
  });
};
