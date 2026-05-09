export const errorResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['error', 'message'],
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
} as const;

export const genericObjectResponseSchema = {
  type: 'object',
  additionalProperties: true,
} as const;

export const redirectResponseSchema = {
  'x-response-description': 'Redirect response. The response body is not used.',
  description: 'Redirect response. The response body is not used.',
} as const;

export const authSessionResponseSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['authenticated'],
  properties: {
    authenticated: { type: 'boolean' },
    user: genericObjectResponseSchema,
  },
} as const;

export const healthResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'service', 'environment'],
  properties: {
    status: { type: 'string', const: 'ok' },
    service: { type: 'string', const: 'pine-connect-api' },
    environment: { type: 'string', enum: ['local', 'dev', 'uat', 'prod'] },
  },
} as const;

export const oauthScopeSchema = {
  type: 'string',
  description: 'Space-delimited MCP OAuth scopes.',
} as const;

export const clientRegistrationRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['redirect_uris'],
  properties: {
    client_name: { type: 'string', minLength: 1, maxLength: 200 },
    redirect_uris: {
      type: 'array',
      minItems: 1,
      items: { type: 'string', format: 'uri' },
    },
    scope: oauthScopeSchema,
  },
} as const;

export const clientRegistrationResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'client_id',
    'client_name',
    'redirect_uris',
    'grant_types',
    'response_types',
    'token_endpoint_auth_method',
    'scope',
    'client_id_issued_at',
  ],
  properties: {
    client_id: { type: 'string' },
    client_name: { type: 'string' },
    redirect_uris: { type: 'array', items: { type: 'string' } },
    grant_types: { type: 'array', items: { type: 'string' } },
    response_types: { type: 'array', items: { type: 'string' } },
    token_endpoint_auth_method: { type: 'string', const: 'none' },
    scope: oauthScopeSchema,
    client_id_issued_at: { type: 'integer' },
  },
} as const;

export const authorizationQueryJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: [
    'response_type',
    'client_id',
    'redirect_uri',
    'code_challenge',
    'code_challenge_method',
    'resource',
  ],
  properties: {
    response_type: { type: 'string', const: 'code' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_challenge: { type: 'string' },
    code_challenge_method: { type: 'string', const: 'S256' },
    resource: { type: 'string', format: 'uri' },
    scope: oauthScopeSchema,
    state: { type: 'string' },
  },
} as const;

export const tokenRequestJsonSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['grant_type', 'code', 'client_id', 'redirect_uri', 'code_verifier', 'resource'],
  properties: {
    grant_type: { type: 'string', const: 'authorization_code' },
    code: { type: 'string', description: 'Authorization code. Do not log or share.' },
    client_id: { type: 'string' },
    redirect_uri: { type: 'string', format: 'uri' },
    code_verifier: { type: 'string', description: 'PKCE verifier. Do not log or share.' },
    resource: { type: 'string', format: 'uri' },
  },
} as const;

export const tokenResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['access_token', 'token_type', 'expires_in', 'scope'],
  properties: {
    access_token: {
      type: 'string',
      description: 'Bearer token. Never copy into logs or docs.',
    },
    token_type: { type: 'string', const: 'Bearer' },
    expires_in: { type: 'integer' },
    scope: oauthScopeSchema,
  },
} as const;

export const connectorParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
  },
} as const;

export const toolParamsJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['providerSlug', 'mcpServerSlug', 'toolId'],
  properties: {
    providerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    mcpServerSlug: { type: 'string', minLength: 1, maxLength: 80 },
    toolId: { type: 'string', format: 'uuid' },
  },
} as const;

export const setPermissionBodyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['permission'],
  properties: {
    permission: { type: 'string', enum: ['allow', 'deny'] },
  },
} as const;

export const mcpJsonRpcRequestSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['jsonrpc', 'id', 'method'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] },
    method: { type: 'string' },
    params: { type: 'object', additionalProperties: true },
  },
} as const;

const jsonRpcIdSchema = {
  oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }],
} as const;

export const mcpJsonRpcResponseSchema = {
  type: 'object',
  additionalProperties: true,
  required: ['jsonrpc', 'id'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: jsonRpcIdSchema,
    result: {},
    error: {
      type: 'object',
      additionalProperties: true,
      required: ['code', 'message'],
      properties: {
        code: { type: 'integer' },
        message: { type: 'string' },
      },
    },
  },
} as const;

export const mcpJsonRpcErrorResponseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['jsonrpc', 'id', 'error'],
  properties: {
    jsonrpc: { type: 'string', const: '2.0' },
    id: jsonRpcIdSchema,
    error: {
      type: 'object',
      additionalProperties: false,
      required: ['code', 'message'],
      properties: {
        code: { type: 'integer' },
        message: { type: 'string' },
      },
    },
  },
} as const;
