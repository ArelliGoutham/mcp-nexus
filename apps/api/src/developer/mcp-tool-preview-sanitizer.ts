import type { JsonObject } from '@pine-connect/registry';
import {
  discoveredMcpToolInputSchema,
  type DiscoveredMcpToolInput,
} from '@pine-connect/registry';
import { createHash } from 'node:crypto';

/**
 * Config slice used when bounding provider MCP tool preview metadata.
 */
export interface McpToolPreviewSanitizerConfig {
  readonly maxToolsPerRun: number;
  readonly maxDescriptionChars: number;
  readonly maxSchemaBytes: number;
}

/**
 * Sanitized preview item safe to persist and show to developers/admins.
 */
export interface McpToolPreviewSanitizedItem {
  readonly nativeName: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly schemaFingerprint: string;
  readonly maskingStatus: 'clean' | 'masked' | 'rejected';
  readonly safeWarnings: readonly string[];
}

export type McpToolPreviewSanitizerResult =
  | {
      readonly ok: true;
      readonly items: readonly McpToolPreviewSanitizedItem[];
    }
  | {
      readonly ok: false;
      readonly safeFailureCode:
        | 'duplicate_tool_name'
        | 'duplicate_wire_name'
        | 'invalid_tool_metadata'
        | 'invalid_tool_schema'
        | 'schema_too_large'
        | 'too_many_tools';
      readonly safeFailureMessage: string;
    };

interface ProviderToolMetadata {
  readonly name: string;
  readonly title?: string;
  readonly displayName?: string;
  readonly description?: string;
  readonly inputSchema?: unknown;
  readonly outputSchema?: unknown;
}

/**
 * Sanitizes provider tools/list metadata into bounded preview items.
 */
export function sanitizeMcpToolPreviewTools(input: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tools: readonly ProviderToolMetadata[];
  readonly config: McpToolPreviewSanitizerConfig;
}): McpToolPreviewSanitizerResult {
  if (input.tools.length > input.config.maxToolsPerRun) {
    return {
      ok: false,
      safeFailureCode: 'too_many_tools',
      safeFailureMessage:
        'Provider MCP tool discovery returned more tools than the configured preview limit.',
    };
  }

  const items: McpToolPreviewSanitizedItem[] = [];
  const seenNames = new Set<string>();
  const seenWireNames = new Set<string>();

  for (const tool of input.tools) {
    const candidate = sanitizeOneTool({
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      tool,
      config: input.config,
    });
    if (!candidate.ok) {
      return candidate;
    }

    if (seenNames.has(candidate.item.nativeName)) {
      return {
        ok: false,
        safeFailureCode: 'duplicate_tool_name',
        safeFailureMessage: 'Provider MCP tool discovery returned duplicate tool names.',
      };
    }

    if (seenWireNames.has(candidate.item.wireName)) {
      return {
        ok: false,
        safeFailureCode: 'duplicate_wire_name',
        safeFailureMessage: 'Provider MCP tool discovery returned duplicate generated tool names.',
      };
    }

    seenNames.add(candidate.item.nativeName);
    seenWireNames.add(candidate.item.wireName);
    items.push(candidate.item);
  }

  return { ok: true, items };
}

/**
 * Reuses preview sanitization rules for the existing admin discovery persistence handoff.
 */
export function sanitizeDiscoveredToolsForRegistry(input: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tools: readonly ProviderToolMetadata[];
  readonly config?: McpToolPreviewSanitizerConfig;
}):
  | { readonly ok: true; readonly tools: readonly DiscoveredMcpToolInput[] }
  | { readonly ok: false } {
  const sanitized = sanitizeMcpToolPreviewTools({
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    tools: input.tools,
    config: input.config ?? defaultAdminDiscoverySanitizerConfig,
  });

  if (!sanitized.ok) {
    return { ok: false };
  }

  return {
    ok: true,
    tools: sanitized.items.map((item) => ({
      name: item.nativeName,
      wireName: item.wireName,
      displayName: item.displayName,
      description: item.description,
      inputSchema: item.inputSchema,
      outputSchema: item.outputSchema,
      requiredScopes: [],
    })),
  };
}

const defaultAdminDiscoverySanitizerConfig: McpToolPreviewSanitizerConfig = {
  maxToolsPerRun: 500,
  maxDescriptionChars: 2000,
  maxSchemaBytes: 32768,
};

function sanitizeOneTool(input: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly tool: ProviderToolMetadata;
  readonly config: McpToolPreviewSanitizerConfig;
}):
  | { readonly ok: true; readonly item: McpToolPreviewSanitizedItem }
  | Exclude<McpToolPreviewSanitizerResult, { readonly ok: true }> {
  const warnings = new Set<string>();
  const description = sanitizeDescription(input.tool.description ?? null, input.config, warnings);
  const displayName = maskSensitiveText(
    input.tool.title ?? input.tool.displayName ?? input.tool.name,
    warnings,
    'sensitive_display_name_values_masked',
  );

  const inputSchema = sanitizeSchema(input.tool.inputSchema ?? {}, input.config, warnings);
  if (!inputSchema.ok) {
    return inputSchema;
  }
  const outputSchema = sanitizeSchema(input.tool.outputSchema ?? {}, input.config, warnings);
  if (!outputSchema.ok) {
    return outputSchema;
  }

  const parsed = discoveredMcpToolInputSchema.safeParse({
    name: input.tool.name,
    wireName: toDiscoveryWireName(input.providerSlug, input.mcpServerSlug, input.tool.name),
    displayName,
    description,
    inputSchema: inputSchema.schema,
    outputSchema: outputSchema.schema,
    requiredScopes: [],
  });

  if (!parsed.success) {
    return {
      ok: false,
      safeFailureCode: 'invalid_tool_metadata',
      safeFailureMessage: 'Provider MCP tool discovery returned invalid tool metadata.',
    };
  }

  const schemaFingerprint = fingerprintSchemas(parsed.data.inputSchema, parsed.data.outputSchema);

  return {
    ok: true,
    item: {
      nativeName: parsed.data.name,
      wireName: parsed.data.wireName,
      displayName: parsed.data.displayName,
      description: parsed.data.description,
      inputSchema: parsed.data.inputSchema,
      outputSchema: parsed.data.outputSchema,
      schemaFingerprint,
      maskingStatus: warnings.size > 0 ? 'masked' : 'clean',
      safeWarnings: Array.from(warnings).sort(),
    },
  };
}

function sanitizeDescription(
  value: string | null,
  config: McpToolPreviewSanitizerConfig,
  warnings: Set<string>,
): string | null {
  if (value === null) {
    return null;
  }

  const masked = maskSensitiveText(value.trim(), warnings, 'sensitive_description_values_masked');
  if (masked.length === 0) {
    return null;
  }

  if (masked.length > config.maxDescriptionChars) {
    warnings.add('description_truncated');
    return masked.slice(0, config.maxDescriptionChars);
  }

  return masked;
}

function sanitizeSchema(
  value: unknown,
  config: McpToolPreviewSanitizerConfig,
  warnings: Set<string>,
):
  | { readonly ok: true; readonly schema: JsonObject }
  | Exclude<McpToolPreviewSanitizerResult, { readonly ok: true }> {
  if (!isPlainObject(value)) {
    return {
      ok: false,
      safeFailureCode: 'invalid_tool_schema',
      safeFailureMessage: 'Provider MCP tool discovery returned an invalid schema.',
    };
  }

  if (stableByteLength(value) > config.maxSchemaBytes) {
    return {
      ok: false,
      safeFailureCode: 'schema_too_large',
      safeFailureMessage:
        'Provider MCP tool discovery returned a schema above the configured size limit.',
    };
  }

  const masked = maskSensitiveJson(value, warnings);
  if (stableByteLength(masked) > config.maxSchemaBytes) {
    return {
      ok: false,
      safeFailureCode: 'schema_too_large',
      safeFailureMessage:
        'Provider MCP tool discovery returned a schema above the configured size limit.',
    };
  }

  return { ok: true, schema: masked };
}

function maskSensitiveJson(value: Record<string, unknown>, warnings: Set<string>): JsonObject {
  const parsed = discoveredMcpToolInputSchema.parse({
    name: 'safe_tool',
    wireName: 'safe_server__safe_tool',
    displayName: 'Safe tool',
    inputSchema: value,
    outputSchema: {},
    requiredScopes: [],
  });

  if (stableStringify(parsed.inputSchema) !== stableStringify(value)) {
    warnings.add('sensitive_schema_values_removed');
  }

  return parsed.inputSchema;
}

function maskSensitiveText(value: string, warnings: Set<string>, warning: string): string {
  const masked = value.replace(sensitiveTextPattern, '[masked]');
  if (masked !== value) {
    warnings.add(warning);
  }

  return masked;
}

function fingerprintSchemas(inputSchema: JsonObject, outputSchema: JsonObject): string {
  return `sha256:${createHash('sha256')
    .update(stableStringify({ inputSchema, outputSchema }))
    .digest('hex')}`;
}

function stableByteLength(value: unknown): number {
  return Buffer.byteLength(stableStringify(value), 'utf8');
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

export function toDiscoveryWireName(
  providerSlug: string,
  mcpServerSlug: string,
  nativeToolName: string,
): string {
  const providerPart = toWireSlug(providerSlug);
  const serverPart = toWireSlug(mcpServerSlug);
  const prefix = `${providerPart}_${serverPart}__`;
  const nativePart = toWireSlug(nativeToolName) || 'tool';
  const trimmedNativeName = nativeToolName.trim();
  const maxToolPartLength = Math.max(1, maxWireNameLength - prefix.length);

  if (trimmedNativeName === nativePart && nativePart.length <= maxToolPartLength) {
    return `${prefix}${nativePart}`;
  }

  const hashSuffix = `_${shortHash(trimmedNativeName)}`;
  const maxBaseLength = Math.max(1, maxToolPartLength - hashSuffix.length);
  const basePart = truncateWirePart(nativePart, maxBaseLength);

  return `${prefix}${basePart}${hashSuffix}`;
}

function shortHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 8);
}

const maxWireNameLength = 240;

function truncateWirePart(value: string, maxLength: number): string {
  return (value.slice(0, maxLength).replace(/_+$/gu, '') || 'tool').slice(0, maxLength);
}

function toWireSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .replace(/_{2,}/gu, '_');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype: object | null = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const sensitiveTextPattern =
  /(?:bearer\s+[a-z0-9._~+/=-]{8,}|sk_(?:live|test)_[a-z0-9_]{8,}|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+|auth[_\s-]?code\s*[:=]\s*\S+|cookie\s*[:=]\s*\S+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\+?\d[\d\s().-]{8,}\d)/giu;
