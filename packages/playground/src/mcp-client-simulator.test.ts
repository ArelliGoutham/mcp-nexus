import { describe, expect, it } from 'vitest';

import type { PlaygroundMcpToolsCallRequest, PlaygroundMcpToolsListResponse } from './index.js';
import {
  assertPlaygroundMcpJsonValueIsSafe,
  createPlaygroundMcpConversationExample,
  getPlaygroundMcpClientProfile,
  playgroundMcpClientProfiles,
  sanitizePlaygroundMcpJsonValue,
} from './index.js';

const requiredProfileIds = [
  'generic_mcp_client',
  'claude_desktop_like',
  'chatgpt_connector_like',
] as const;

const requiredMethods = [
  'initialize',
  'notifications/initialized',
  'tools/list',
  'tools/call',
] as const;

const unsafePatterns = [
  /https?:\/\/[^\s"]+/iu,
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/iu,
  /\blocalhost\b/iu,
  /\b(?:127\.0\.0\.1|0\.0\.0\.0|::1)\b/u,
  /\b(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\b/u,
  /\b[A-Za-z][A-Za-z0-9_-]*=[^;=\s]+;\s*(?:HttpOnly|Secure|SameSite=Strict|SameSite=Lax|SameSite=None)\b/u,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/u,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\b(?:postgres|postgresql|mysql|redis|rediss):\/\/[^\s"]+/iu,
  /\b(?:sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9_]{8,}|xoxb-[A-Za-z0-9-]{8,}|npm_[A-Za-z0-9]{8,})\b/u,
  /\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|auth[_-]?code)\b/iu,
  /\b(?:cookie|set-cookie|password|private[_-]?key|client[_-]?secret|session)\b/iu,
  /\b(?:provider_response|upstream_payload|raw_payload|raw[_-]?provider[_-]?payload)\b/iu,
  /\b(?:system_prompt|developer_prompt|user_prompt|raw[_-]?prompt|conversation)\b/iu,
  /\b(?:raw_args|toolArgs|argumentsFromUser|raw[_-]?tool[_-]?args|realToolArgs)\b/u,
] as const;

const assertNoUnsafeSerializedContent = (value: unknown) => {
  const serialized = JSON.stringify(value);

  for (const unsafePattern of unsafePatterns) {
    expect(serialized).not.toMatch(unsafePattern);
  }
};

const getExampleMessage = (
  messages: ReturnType<typeof createPlaygroundMcpConversationExample>['messages'],
  index: number,
) => {
  const message = messages[index];

  if (message === undefined) {
    throw new Error('Expected MCP example message to exist.');
  }

  return message;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

describe('playground MCP client simulator profiles', () => {
  it('exports client profiles in deterministic order', () => {
    expect(playgroundMcpClientProfiles.map((profile) => profile.id)).toEqual(requiredProfileIds);

    for (const profile of playgroundMcpClientProfiles) {
      expect(profile.requestOrder).toEqual(requiredMethods);
      expect(profile.clientVersion).toBe('playground-simulated');
      expect(profile.summary).toBeTruthy();
      expect(profile.toolCallStyle).toBeTruthy();
    }
  });

  it('returns profiles by id without throwing for lookup misses', () => {
    expect(getPlaygroundMcpClientProfile('generic_mcp_client')?.id).toBe('generic_mcp_client');
    expect(getPlaygroundMcpClientProfile('unknown_profile')).toBeUndefined();
  });
});

describe('playground MCP conversation examples', () => {
  it('generates deterministic JSON-RPC messages for every profile', () => {
    for (const profileId of requiredProfileIds) {
      const example = createPlaygroundMcpConversationExample(profileId);
      const repeatedExample = createPlaygroundMcpConversationExample(profileId);

      expect(JSON.stringify(repeatedExample)).toBe(JSON.stringify(example));
      expect(example.profile.id).toBe(profileId);
      expect(example.messages.map((message) => message.method)).toEqual(requiredMethods);
      expect(example.messages).toHaveLength(4);
    }
  });

  it('uses safe JSON-RPC shapes for requests, notifications, and responses', () => {
    const example = createPlaygroundMcpConversationExample('generic_mcp_client');
    const initialize = getExampleMessage(example.messages, 0);
    const initialized = getExampleMessage(example.messages, 1);
    const toolsList = getExampleMessage(example.messages, 2);
    const toolsCall = getExampleMessage(example.messages, 3);

    expect(initialize.request).toEqual({
      jsonrpc: '2.0',
      id: 'generic_rpc_001',
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {
          tools: true,
        },
        clientInfo: {
          name: 'Generic MCP Client Simulator',
          version: 'playground-simulated',
        },
      },
    });
    expect(initialize.response).toEqual({
      jsonrpc: '2.0',
      id: 'generic_rpc_001',
      result: {
        protocolVersion: '2025-03-26',
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
        serverInfo: {
          name: 'Pine Connect Playground MCP Simulator',
          version: 'playground-simulated',
        },
      },
    });

    expect(initialized.notification).toEqual({
      jsonrpc: '2.0',
      method: 'notifications/initialized',
      params: {
        status: 'initialized',
        capabilitySummary: 'minimal_tools_only',
      },
    });
    expect(initialized.notification).not.toHaveProperty('id');
    expect(initialized.response).toBeUndefined();

    expect(toolsList.request).toMatchObject({
      jsonrpc: '2.0',
      id: 'generic_rpc_002',
      method: 'tools/list',
      params: {
        cursor: null,
      },
    });
    expect(toolsList.response).toMatchObject({
      jsonrpc: '2.0',
      id: 'generic_rpc_002',
      result: {
        tools: [
          {
            name: 'mock_search_records',
            description: 'Search synthetic records for playground review.',
          },
          {
            name: 'mock_create_summary',
            description: 'Create a synthetic summary from sample records.',
          },
        ],
      },
    });

    expect(toolsCall.request).toEqual({
      jsonrpc: '2.0',
      id: 'generic_rpc_003',
      method: 'tools/call',
      params: {
        name: 'mock_search_records',
        arguments: {
          recordCategory: 'sample_records',
          limit: 3,
        },
      },
    });
    expect(toolsCall.response).toEqual({
      jsonrpc: '2.0',
      id: 'generic_rpc_003',
      result: {
        content: [
          {
            type: 'text',
            text: 'Synthetic search completed for sample records.',
          },
        ],
        structuredContent: {
          resultLabel: 'mock_search_records_result',
          recordCount: 3,
        },
        isError: false,
      },
    });
  });

  it('serializes all profiles and examples without unsafe content', () => {
    assertNoUnsafeSerializedContent(playgroundMcpClientProfiles);

    for (const profileId of requiredProfileIds) {
      assertNoUnsafeSerializedContent(createPlaygroundMcpConversationExample(profileId));
    }
  });

  it('keeps generated tools/call arguments compatible with the advertised tools/list schema', () => {
    for (const profileId of requiredProfileIds) {
      const example = createPlaygroundMcpConversationExample(profileId);
      const toolsList = getExampleMessage(example.messages, 2);
      const toolsCall = getExampleMessage(example.messages, 3);
      const toolsListResponse = toolsList.response as PlaygroundMcpToolsListResponse | undefined;
      const toolsCallRequest = toolsCall.request as PlaygroundMcpToolsCallRequest | undefined;

      expect(toolsCallRequest?.method).toBe('tools/call');
      expect(toolsListResponse?.result).toBeDefined();

      const toolName = toolsCallRequest?.params.name;
      const tool = toolsListResponse?.result.tools.find((candidate) => candidate.name === toolName);

      expect(tool).toBeDefined();
      expect(isObject(tool?.inputSchema.properties)).toBe(true);

      const properties = tool?.inputSchema.properties;
      const argumentsFromSimulator = toolsCallRequest?.params.arguments ?? {};

      if (!isObject(properties)) {
        throw new Error('Expected mock tool schema properties to be an object.');
      }

      for (const [argumentName, argumentValue] of Object.entries(argumentsFromSimulator)) {
        const propertySchema = properties[argumentName];

        expect(propertySchema).toBeDefined();

        if (!isObject(propertySchema)) {
          throw new Error(`Expected schema for ${argumentName} to be an object.`);
        }

        if (Array.isArray(propertySchema.enum)) {
          expect(propertySchema.enum).toContain(argumentValue);
        }
      }
    }
  });

  it('throws a safe error for unknown conversation profile ids', () => {
    expect(() => createPlaygroundMcpConversationExample('missing_profile')).toThrow(
      'Unknown playground MCP client profile.',
    );
  });
});

describe('playground MCP JSON value safety', () => {
  it('rejects unsafe keys without echoing secret values', () => {
    const unsafeValue = {
      access_token: 'sk-test-secret-value',
      nested: {
        client_secret: 'another-secret-value',
      },
    };

    expect(() => assertPlaygroundMcpJsonValueIsSafe(unsafeValue)).toThrow(
      'Unsafe playground MCP JSON value.',
    );

    try {
      assertPlaygroundMcpJsonValueIsSafe(unsafeValue);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain('sk-test-secret-value');
      expect((error as Error).message).not.toContain('another-secret-value');
    }
  });

  it('rejects unsafe values without echoing secret values', () => {
    const secret = 'Bearer secret-token-value';

    expect(() =>
      assertPlaygroundMcpJsonValueIsSafe({
        safeLabel: secret,
      }),
    ).toThrow('Unsafe playground MCP JSON value.');

    try {
      assertPlaygroundMcpJsonValueIsSafe({ safeLabel: secret });
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it('redacts only explicit display placeholder values and keeps the result safe', () => {
    const sanitized = sanitizePlaygroundMcpJsonValue({
      displaySecretPlaceholder: 'Bearer secret-token-value',
      nested: {
        displaySecretPlaceholder: 'sk-test-secret-value',
      },
    });

    expect(sanitized).toEqual({
      displaySecretPlaceholder: '[REDACTED]',
      nested: {
        displaySecretPlaceholder: '[REDACTED]',
      },
    });
    expect(() => assertPlaygroundMcpJsonValueIsSafe(sanitized)).not.toThrow();
  });

  it('does not sanitize unsafe keys into acceptable output', () => {
    expect(() =>
      sanitizePlaygroundMcpJsonValue({
        refresh_token: 'token-value',
      }),
    ).toThrow('Unsafe playground MCP JSON value.');
  });

  it('rejects raw prompt and tool-argument marker keys', () => {
    const unsafeValues = [
      { prompt: 'synthetic instruction text' },
      { argumentsFromUser: { recordCategory: 'synthetic_records' } },
      { nested: { prompt: 'nested synthetic instruction text' } },
    ];

    for (const unsafeValue of unsafeValues) {
      expect(() => assertPlaygroundMcpJsonValueIsSafe(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
      expect(() => sanitizePlaygroundMcpJsonValue(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
    }
  });

  it('rejects unsafe prompts value shapes while allowing disabled prompt capability flags', () => {
    const unsafeValues = [
      { prompts: 'synthetic prompt capability details' },
      { prompts: [{ name: 'synthetic_prompt_template' }] },
      { nested: { prompts: { listChanged: false } } },
    ];

    for (const unsafeValue of unsafeValues) {
      expect(() => assertPlaygroundMcpJsonValueIsSafe(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
      expect(() => sanitizePlaygroundMcpJsonValue(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
    }

    expect(() =>
      assertPlaygroundMcpJsonValueIsSafe({ capabilities: { prompts: false } }),
    ).not.toThrow();
    expect(sanitizePlaygroundMcpJsonValue({ capabilities: { prompts: false } })).toEqual({
      capabilities: { prompts: false },
    });
  });

  it('rejects bare hostnames and cookie header-like strings', () => {
    const unsafeValues = [
      { endpointLabel: 'api.vendor.com' },
      { headerShape: 'SID=synthetic_value; HttpOnly; Secure' },
    ];

    for (const unsafeValue of unsafeValues) {
      expect(() => assertPlaygroundMcpJsonValueIsSafe(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
      expect(() => sanitizePlaygroundMcpJsonValue(unsafeValue)).toThrow(
        'Unsafe playground MCP JSON value.',
      );
    }
  });
});
