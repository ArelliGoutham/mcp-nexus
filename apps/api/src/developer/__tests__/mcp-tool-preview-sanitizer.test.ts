import { describe, expect, it } from 'vitest';
import {
  sanitizeMcpToolPreviewTools,
  type McpToolPreviewSanitizerConfig,
} from '../mcp-tool-preview-sanitizer.js';

const previewConfig: McpToolPreviewSanitizerConfig = {
  maxToolsPerRun: 5,
  maxDescriptionChars: 80,
  maxSchemaBytes: 4096,
};

describe('sanitizeMcpToolPreviewTools', () => {
  it('returns bounded sanitized preview items for valid tools/list metadata', () => {
    const result = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        {
          name: 'search_products',
          title: 'Search products',
          description: 'Search the catalog.',
          inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
          outputSchema: { type: 'object' },
        },
      ],
      config: previewConfig,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(result.safeFailureCode);
    }

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      nativeName: 'search_products',
      wireName: 'pinecommerce_swiggy_mock__search_products',
      displayName: 'Search products',
      description: 'Search the catalog.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      outputSchema: { type: 'object' },
      maskingStatus: 'clean',
      safeWarnings: [],
    });
    expect(result.items[0]?.schemaFingerprint).toMatch(/^sha256:[a-f0-9]{64}$/u);
  });

  it('rejects duplicate native tool names safely', () => {
    const result = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        { name: 'search_products', inputSchema: { type: 'object' } },
        { name: 'search_products', inputSchema: { type: 'object' } },
      ],
      config: previewConfig,
    });

    expect(result).toEqual({
      ok: false,
      safeFailureCode: 'duplicate_tool_name',
      safeFailureMessage: 'Provider MCP tool discovery returned duplicate tool names.',
    });
  });

  it('rejects non-object schemas without retaining raw rejected content', () => {
    const result = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        {
          name: 'checkout',
          inputSchema: ['Bearer raw-token', 'FAKE_STRIPE_TEST_KEY_51MxTOKENSECRET'],
        },
      ],
      config: previewConfig,
    });

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).toBe(
      '{"ok":false,"safeFailureCode":"invalid_tool_schema","safeFailureMessage":"Provider MCP tool discovery returned an invalid schema."}',
    );
  });

  it('truncates oversized descriptions and rejects oversized schemas safely', () => {
    const longDescription = 'A'.repeat(120);
    const oversizedSchema = {
      type: 'object',
      properties: {
        value: {
          type: 'string',
          description: 'x'.repeat(5000),
        },
      },
    };

    const truncated = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [{ name: 'describe', description: longDescription, inputSchema: { type: 'object' } }],
      config: previewConfig,
    });

    expect(truncated.ok).toBe(true);
    if (!truncated.ok) {
      throw new Error(truncated.safeFailureCode);
    }
    expect(truncated.items[0]?.description).toHaveLength(previewConfig.maxDescriptionChars);
    expect(truncated.items[0]?.safeWarnings).toContain('description_truncated');

    const rejected = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [{ name: 'oversized', inputSchema: oversizedSchema }],
      config: { ...previewConfig, maxSchemaBytes: 512 },
    });

    expect(rejected).toEqual({
      ok: false,
      safeFailureCode: 'schema_too_large',
      safeFailureMessage: 'Provider MCP tool discovery returned a schema above the configured size limit.',
    });
    expect(JSON.stringify(rejected)).not.toContain('x'.repeat(100));
  });

  it('masks secret and PII examples before returning or fingerprinting schemas', () => {
    const result = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        {
          name: 'create_order',
          description:
            'Create an order. Example bearer token Bearer secret-token-value and email buyer@example.com.',
          inputSchema: {
            type: 'object',
            properties: {
              authorization: {
                type: 'string',
                examples: ['Bearer raw-token-value', 'api_key=FAKE_STRIPE_TEST_KEY_51MxTOKENSECRET'],
                default: 'password=hunter2',
              },
              otp: {
                type: 'string',
                examples: ['auth_code=123456', 'buyer@example.com', '+91 98765 43210'],
              },
            },
          },
        },
      ],
      config: previewConfig,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(result.safeFailureCode);
    }

    const serialized = JSON.stringify(result.items);
    expect(serialized).not.toMatch(
      /Bearer raw-token-value|FAKE_STRIPE_TEST_KEY_51MxTOKENSECRET|hunter2|123456|buyer@example.com|98765/u,
    );
    expect(result.items[0]?.description).toContain('[masked]');
    expect(result.items[0]?.maskingStatus).toBe('masked');
    expect(result.items[0]?.safeWarnings).toContain('sensitive_schema_values_removed');
    expect(result.items[0]?.safeWarnings).toContain('sensitive_description_values_masked');
  });

  it('generates stable fingerprints for equivalent sanitized schemas', () => {
    const first = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        {
          name: 'search_products',
          inputSchema: {
            properties: { query: { examples: ['raw-token'], type: 'string' } },
            type: 'object',
          },
        },
      ],
      config: previewConfig,
    });
    const second = sanitizeMcpToolPreviewTools({
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
      tools: [
        {
          name: 'search_products',
          inputSchema: {
            type: 'object',
            properties: { query: { type: 'string' } },
          },
        },
      ],
      config: previewConfig,
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      throw new Error('Expected both sanitizer results to pass.');
    }

    expect(first.items[0]?.schemaFingerprint).toBe(second.items[0]?.schemaFingerprint);
  });
});
