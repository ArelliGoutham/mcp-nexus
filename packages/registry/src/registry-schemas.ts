import { z } from 'zod';

export const providerStatuses = ['draft', 'active', 'disabled', 'archived'] as const;
export const authBoundaries = ['provider', 'mcp_server'] as const;
export const endpointEnvironments = ['local', 'dev', 'uat', 'prod'] as const;
export const endpointTransports = ['streamable_http', 'sse'] as const;
export const endpointAuthTypes = ['none', 'oauth2'] as const;
export const toolRiskLevels = ['low', 'medium', 'high', 'restricted'] as const;
export const toolDefaultPermissions = ['allow_after_connection', 'ask_user', 'deny'] as const;
export const toolDefaultVisibilities = ['visible', 'hidden'] as const;

export type ProviderStatus = (typeof providerStatuses)[number];
export type AuthBoundary = (typeof authBoundaries)[number];
export type EndpointEnvironment = (typeof endpointEnvironments)[number];
export type EndpointTransport = (typeof endpointTransports)[number];
export type EndpointAuthType = (typeof endpointAuthTypes)[number];
export type ToolRiskLevel = (typeof toolRiskLevels)[number];
export type ToolDefaultPermission = (typeof toolDefaultPermissions)[number];
export type ToolDefaultVisibility = (typeof toolDefaultVisibilities)[number];

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

const trimmedText = z.string().trim().min(1).max(240);
const nativeMcpToolNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .refine((value) => !containsControlCharacter(value), {
    message: 'MCP tool names cannot contain control characters.',
  });
const optionalDescription = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype: object | null = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function containsControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const charCode = value.charCodeAt(index);
    if (charCode <= 0x1f || charCode === 0x7f) {
      return true;
    }
  }

  return false;
}

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

export const wireNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(240)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u);

export const authConfigRefSchema = z
  .string()
  .min(1)
  .max(240)
  .regex(/^(?:provider-auth-config|mcp-auth-config):[a-z0-9]+(?:[_-][a-z0-9]+)*$/u);

const jsonValueSchema: z.ZodType<JsonValue, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z
      .custom<Record<string, unknown>>(isPlainObject, { message: 'JSON objects must be plain objects.' })
      .pipe(z.record(z.string(), jsonValueSchema)),
  ]),
);

export const jsonObjectSchema: z.ZodType<JsonObject, z.ZodTypeDef, unknown> = z
  .custom<Record<string, unknown>>(isPlainObject, { message: 'JSON objects must be plain objects.' })
  .pipe(z.record(z.string(), jsonValueSchema));

const httpEndpointUrlSchema = z
  .string()
  .url()
  .max(2048)
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          url.username.length === 0 &&
          url.password.length === 0
        );
      } catch {
        return false;
      }
    },
    { message: 'Endpoint URL must use http or https and must not include credentials.' },
  );

const mcpEndpointAuthRules = (
  value: { readonly authType: EndpointAuthType; readonly authConfigRef: string | null },
  context: z.RefinementCtx,
): void => {
  if (value.authType === 'oauth2' && value.authConfigRef === null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['authConfigRef'],
      message: 'OAuth endpoints require an auth config reference.',
    });
  }

  if (value.authType === 'none' && value.authConfigRef !== null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['authConfigRef'],
      message: 'No-auth endpoints cannot have an auth config reference.',
    });
  }
};

const mcpEndpointEditableInputSchema = z
  .object({
    endpointUrl: httpEndpointUrlSchema,
    transport: z.enum(endpointTransports),
    authType: z.enum(endpointAuthTypes),
    authConfigRef: authConfigRefSchema.nullable().optional().default(null),
    status: z.enum(providerStatuses),
  })
  .superRefine(mcpEndpointAuthRules);

const sensitiveSchemaValueKeys = new Set(['example', 'examples', 'default', 'const']);
const rawSecretValues = new Set([
  'raw-token',
  'raw-secret',
  'raw-cookie',
  'raw-code',
  'raw-state',
]);

const tokenLikeStringPattern =
  /(?:^raw-(?:token|secret|cookie|code|state)$|sk_(?:live|test)_[a-z0-9]{8,}|gh[pousr]_[a-z0-9_]{20,}|bearer\s+[a-z0-9._~+/=-]{12,}|[a-z0-9+/=._-]{32,})/iu;

const isTokenLikeString = (value: string): boolean =>
  rawSecretValues.has(value.toLowerCase()) || tokenLikeStringPattern.test(value);

const sanitizeJsonValue = (value: JsonValue): JsonValue | undefined => {
  if (typeof value === 'string') {
    return isTokenLikeString(value) ? undefined : value;
  }

  if (Array.isArray(value)) {
    const sanitizedArray = value
      .map((item) => sanitizeJsonValue(item))
      .filter((item): item is JsonValue => item !== undefined);
    return sanitizedArray;
  }

  if (value && typeof value === 'object') {
    const sanitizedObject: Record<string, JsonValue> = {};
    for (const [key, childValue] of Object.entries(value)) {
      if (sensitiveSchemaValueKeys.has(key)) {
        continue;
      }

      if (key === 'enum' && Array.isArray(childValue)) {
        const enumValues = childValue.filter(
          (item): item is JsonValue =>
            typeof item !== 'string' || !isTokenLikeString(item),
        );
        if (enumValues.length > 0) {
          sanitizedObject[key] = enumValues;
        }
        continue;
      }

      const sanitizedChildValue = sanitizeJsonValue(childValue);
      if (sanitizedChildValue !== undefined) {
        sanitizedObject[key] = sanitizedChildValue;
      }
    }

    return sanitizedObject;
  }

  return value;
};

const sanitizedJsonObjectSchema = jsonObjectSchema.transform((value) => {
  const sanitizedValue = sanitizeJsonValue(value);
  return isPlainObject(sanitizedValue) ? sanitizedValue : {};
});

export const providerCategoryInputSchema = z.object({
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses).default('active'),
});

export const providerInputSchema = z.object({
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses).default('draft'),
});

export const providerUpdateInputSchema = z.object({
  displayName: trimmedText,
  description: optionalDescription,
  status: z.enum(providerStatuses),
});

export const statusUpdateInputSchema = z
  .object({
    status: z.enum(providerStatuses),
  })
  .strict();

const statusMutationFields = {
  previousStatus: z.enum(providerStatuses),
  newStatus: z.enum(providerStatuses),
} as const;

export const adminProviderStatusMutationSchema = z
  .object({
    id: z.string().uuid(),
    providerSlug: slugSchema,
    providerDisplayName: trimmedText,
    description: optionalDescription,
    status: z.enum(providerStatuses),
    ...statusMutationFields,
  })
  .strict();

export const mcpServerInputSchema = z.object({
  providerSlug: slugSchema,
  slug: slugSchema,
  displayName: trimmedText,
  description: optionalDescription,
  categorySlug: slugSchema.nullable().optional().default(null),
  authBoundary: z.enum(authBoundaries),
  status: z.enum(providerStatuses).default('draft'),
});

export const mcpServerUpdateInputSchema = z.object({
  displayName: trimmedText,
  description: optionalDescription,
  categorySlug: slugSchema.nullable().optional().default(null),
  authBoundary: z.enum(authBoundaries),
  status: z.enum(providerStatuses),
});

export const adminMcpServerStatusMutationSchema = z
  .object({
    id: z.string().uuid(),
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    mcpServerDisplayName: trimmedText,
    description: optionalDescription,
    categorySlug: slugSchema.nullable(),
    authBoundary: z.enum(authBoundaries),
    status: z.enum(providerStatuses),
    ...statusMutationFields,
  })
  .strict();

export const mcpEndpointInputSchema = z
  .object({
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    environment: z.enum(endpointEnvironments),
    endpointUrl: httpEndpointUrlSchema,
    transport: z.enum(endpointTransports),
    authType: z.enum(endpointAuthTypes),
    authConfigRef: authConfigRefSchema.nullable().optional().default(null),
    status: z.enum(providerStatuses).default('draft'),
  })
  .superRefine((value, context) => {
    if (value.environment === 'prod' && value.authType === 'none') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['authType'],
        message: 'No-auth MCP endpoints are not allowed in prod.',
      });
    }

    mcpEndpointAuthRules(value, context);
  });

export const mcpEndpointUpdateInputSchema = mcpEndpointEditableInputSchema;

export const adminMcpEndpointSafeSummarySchema = z
  .object({
    id: z.string().uuid(),
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    environment: z.enum(endpointEnvironments),
    endpointHost: z.string().min(1).max(253),
    endpointPath: z.string().min(1).max(2048).regex(/^\//u),
    transport: z.enum(endpointTransports),
    authType: z.enum(endpointAuthTypes),
    hasAuthConfigRef: z.boolean(),
    status: z.enum(providerStatuses),
  })
  .strict();

export const adminMcpEndpointStatusMutationSchema =
  adminMcpEndpointSafeSummarySchema
    .extend(statusMutationFields)
    .strict();

export const mcpToolInputSchema = z.object({
  providerSlug: slugSchema,
  mcpServerSlug: slugSchema,
  name: slugSchema,
  wireName: wireNameSchema,
  displayName: trimmedText,
  description: optionalDescription,
  inputSchema: jsonObjectSchema.default({}),
  outputSchema: jsonObjectSchema.default({}),
  requiredScopes: z.array(z.string().trim().min(1).max(160)).default([]),
  riskLevel: z.enum(toolRiskLevels),
  defaultPermission: z.enum(toolDefaultPermissions),
  defaultVisibility: z.enum(toolDefaultVisibilities).default('visible'),
  status: z.enum(providerStatuses).default('draft'),
});

export const mcpToolUpdateInputSchema = z
  .object({
    displayName: trimmedText,
    description: optionalDescription,
    riskLevel: z.enum(toolRiskLevels),
    defaultPermission: z.enum(toolDefaultPermissions),
    defaultVisibility: z.enum(toolDefaultVisibilities),
    status: z.enum(providerStatuses),
  })
  .strict();

export const adminMcpToolSummarySchema = z
  .object({
    id: z.string().uuid(),
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    name: nativeMcpToolNameSchema,
    wireName: wireNameSchema,
    displayName: trimmedText,
    description: optionalDescription,
    inputSchema: jsonObjectSchema,
    outputSchema: jsonObjectSchema,
    requiredScopes: z.array(z.string().trim().min(1).max(160)),
    riskLevel: z.enum(toolRiskLevels),
    defaultPermission: z.enum(toolDefaultPermissions),
    defaultVisibility: z.enum(toolDefaultVisibilities),
    status: z.enum(providerStatuses),
    discoveredAt: z.date().nullable(),
  })
  .strict();

export const adminMcpToolStatusMutationSchema = z
  .object({
    id: z.string().uuid(),
    providerSlug: slugSchema,
    mcpServerSlug: slugSchema,
    wireName: wireNameSchema,
    displayName: trimmedText,
    riskLevel: z.enum(toolRiskLevels),
    defaultPermission: z.enum(toolDefaultPermissions),
    defaultVisibility: z.enum(toolDefaultVisibilities),
    status: z.enum(providerStatuses),
    ...statusMutationFields,
  })
  .strict();

export const discoveredMcpToolInputSchema = z
  .object({
    name: nativeMcpToolNameSchema,
    wireName: wireNameSchema,
    displayName: trimmedText,
    description: optionalDescription,
    inputSchema: sanitizedJsonObjectSchema.default({}),
    outputSchema: sanitizedJsonObjectSchema.default({}),
    requiredScopes: z.array(z.string().trim().min(1).max(160)).default([]),
  })
  .strict();

export type ProviderCategoryInput = z.infer<typeof providerCategoryInputSchema>;
export type ProviderInput = z.infer<typeof providerInputSchema>;
export type ProviderUpdateInput = z.infer<typeof providerUpdateInputSchema>;
export type StatusUpdateInput = z.infer<typeof statusUpdateInputSchema>;
export type AdminProviderStatusMutation = z.infer<
  typeof adminProviderStatusMutationSchema
>;
export type McpServerInput = z.infer<typeof mcpServerInputSchema>;
export type McpServerUpdateInput = z.infer<typeof mcpServerUpdateInputSchema>;
export type AdminMcpServerStatusMutation = z.infer<
  typeof adminMcpServerStatusMutationSchema
>;
export type McpEndpointInput = z.infer<typeof mcpEndpointInputSchema>;
export type McpEndpointUpdateInput = z.infer<typeof mcpEndpointUpdateInputSchema>;
export type AdminMcpEndpointSummary = z.infer<typeof adminMcpEndpointSafeSummarySchema>;
export type AdminMcpEndpointStatusMutation = z.infer<
  typeof adminMcpEndpointStatusMutationSchema
>;
export type McpToolInput = z.infer<typeof mcpToolInputSchema>;
export type McpToolUpdateInput = z.infer<typeof mcpToolUpdateInputSchema>;
export type AdminMcpToolSummary = z.infer<typeof adminMcpToolSummarySchema>;
export type AdminMcpToolStatusMutation = z.infer<
  typeof adminMcpToolStatusMutationSchema
>;
export type DiscoveredMcpToolInput = z.infer<typeof discoveredMcpToolInputSchema>;
