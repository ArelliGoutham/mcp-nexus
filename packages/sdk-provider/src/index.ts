const schemaVersion = 'mcp-nexus.provider-submission.v1' as const;
const providerStatuses = ['draft', 'active', 'disabled', 'archived'] as const;
const authBoundaries = ['provider', 'mcp_server'] as const;
const endpointEnvironments = ['local', 'dev', 'uat', 'prod'] as const;
const endpointTransports = ['streamable_http', 'sse'] as const;
const endpointAuthTypes = ['none', 'oauth2'] as const;
const toolRiskLevels = ['low', 'medium', 'high', 'restricted'] as const;
const toolDefaultPermissions = ['allow_after_connection', 'ask_user', 'deny'] as const;
const toolDefaultVisibilities = ['visible', 'hidden'] as const;

type ProviderStatus = (typeof providerStatuses)[number];
type AuthBoundary = (typeof authBoundaries)[number];
type EndpointEnvironment = (typeof endpointEnvironments)[number];
type EndpointTransport = (typeof endpointTransports)[number];
type EndpointAuthType = (typeof endpointAuthTypes)[number];
type ToolRiskLevel = (typeof toolRiskLevels)[number];
type ToolDefaultPermission = (typeof toolDefaultPermissions)[number];
type ToolDefaultVisibility = (typeof toolDefaultVisibilities)[number];
type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonObject | JsonValue[];

interface JsonObject {
  readonly [key: string]: JsonValue;
}
const slugPattern = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u;
const authConfigRefPattern = /^(?:provider-auth-config|mcp-auth-config):[a-z0-9]+(?:[_-][a-z0-9]+)*$/u;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const sensitiveMetadataKeys = new Set([
  'access_token',
  'accessToken',
  'api_key',
  'apiKey',
  'authorization',
  'authCode',
  'auth_code',
  'client_secret',
  'clientSecret',
  'code',
  'cookie',
  'password',
  'provider_token',
  'providerToken',
  'refresh_token',
  'refreshToken',
  'secret',
  'session',
  'state',
  'token',
]);
const schemaExampleKeys = new Set(['const', 'default', 'example', 'examples']);
const endpointSecretQueryKeys = new Set([
  'access_token',
  'api_key',
  'auth_code',
  'client_id',
  'client_secret',
  'code',
  'password',
  'provider_token',
  'refresh_token',
  'session',
  'state',
  'token',
]);
const tokenLikeStringPattern =
  /(?:^raw-(?:token|secret|cookie|code|state)$|sk_(?:live|test)_[a-z0-9]{8,}|gh[pousr]_[a-z0-9_]{20,}|bearer\s+[a-z0-9._~+/=-]{12,}|[a-z0-9+/=._-]{32,})/iu;

/**
 * Provider metadata accepted by the provider SDK.
 */
export interface ProviderMetadataInput {
  /** Stable provider slug. */
  readonly slug: string;
  /** Human-readable provider name. */
  readonly displayName: string;
  /** Optional provider description. */
  readonly description?: string | null;
  /** Public support email for review and customer-facing help. */
  readonly supportEmail: string;
  /** Optional public support URL. */
  readonly supportUrl?: string | null;
  /** Optional business website URL. */
  readonly businessWebsiteUrl?: string | null;
  /** Optional public documentation URL. */
  readonly documentationUrl?: string | null;
  /** Optional marketplace category slug. */
  readonly categorySlug?: string | null;
  /** JSON-safe business metadata. Secrets are stripped from exported artifacts. */
  readonly businessMetadata?: JsonObject;
}

/**
 * Sanitized provider metadata exported by the provider SDK.
 */
export interface ProviderMetadata {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
}

/**
 * MCP endpoint metadata accepted by the provider SDK.
 */
export interface EndpointMetadataInput {
  /** Deployment environment for this endpoint. */
  readonly environment: EndpointEnvironment;
  /** Public endpoint URL. Userinfo and secret-like query parameters are rejected. */
  readonly endpointUrl: string;
  /** MCP HTTP transport. */
  readonly transport: EndpointTransport;
  /** Endpoint authentication type. */
  readonly authType: EndpointAuthType;
  /** Auth config reference. Required for OAuth endpoints and disallowed for no-auth endpoints. */
  readonly authConfigRef?: string | null;
  /** Optional safe auth metadata. Secrets are stripped from exported artifacts. */
  readonly authMetadata?: JsonObject;
  /** Optional local-only auth secret. This is validated but never exported. */
  readonly authSecret?: string | null;
  /** Review status hint. */
  readonly status?: ProviderStatus;
}

/**
 * Sanitized MCP endpoint metadata exported by the provider SDK.
 */
export interface EndpointMetadata {
  readonly environment: EndpointEnvironment;
  readonly endpointUrl: string;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: EndpointTransport;
  readonly authType: EndpointAuthType;
  readonly authConfigRef: string | null;
  readonly authMetadata: JsonObject;
  readonly status: ProviderStatus;
}

/**
 * MCP tool metadata accepted by the provider SDK.
 */
export interface ToolMetadataInput {
  /** Native provider tool name. */
  readonly name: string;
  /** Human-readable tool name. */
  readonly displayName: string;
  /** Customer and reviewer visible tool description. */
  readonly description: string;
  /** JSON schema for tool input. */
  readonly inputSchema: JsonObject;
  /** Optional JSON schema for tool output. */
  readonly outputSchema?: JsonObject;
  /** Required provider scopes. */
  readonly requiredScopes?: readonly string[];
  /** Tool risk level used by permission and runtime safety policies. */
  readonly riskLevel: ToolRiskLevel;
  /** Default tool permission policy. */
  readonly defaultPermission: ToolDefaultPermission;
  /** Default tool marketplace visibility. */
  readonly defaultVisibility?: ToolDefaultVisibility;
  /** Reviewer-visible permission grouping label. */
  readonly permissionGroup: string;
  /** Whether this tool requires explicit high-risk confirmation. */
  readonly requiresConfirmation: boolean;
  /** Review status hint. */
  readonly status?: ProviderStatus;
}

/**
 * Sanitized MCP tool metadata exported by the provider SDK.
 */
export interface ToolMetadata {
  readonly name: string;
  readonly displayName: string;
  readonly description: string;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: ToolRiskLevel;
  readonly defaultPermission: ToolDefaultPermission;
  readonly defaultVisibility: ToolDefaultVisibility;
  readonly permissionGroup: string;
  readonly requiresConfirmation: boolean;
  readonly status: ProviderStatus;
}

/**
 * MCP server metadata accepted by the provider SDK.
 */
export interface McpServerMetadataInput {
  /** Stable MCP server slug. */
  readonly slug: string;
  /** Human-readable MCP server name. */
  readonly displayName: string;
  /** Optional server description. */
  readonly description?: string | null;
  /** Optional category slug. */
  readonly categorySlug?: string | null;
  /** Whether OAuth config is provider-wide or MCP-server-specific. */
  readonly authBoundary: AuthBoundary;
  /** MCP endpoints to submit for review. */
  readonly endpoints: readonly EndpointMetadata[];
  /** Tool metadata to submit for review. */
  readonly tools: readonly ToolMetadata[];
  /** Review status hint. */
  readonly status?: ProviderStatus;
}

/**
 * Sanitized MCP server metadata exported by the provider SDK.
 */
export interface McpServerMetadata {
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: AuthBoundary;
  readonly endpoints: readonly EndpointMetadata[];
  readonly tools: readonly ToolMetadata[];
  readonly status: ProviderStatus;
}

/**
 * Complete sanitized provider submission artifact.
 */
export interface ProviderSubmissionArtifact {
  readonly schemaVersion: typeof schemaVersion;
  readonly provider: ProviderMetadata;
  readonly mcpServers: readonly McpServerMetadata[];
}

/**
 * Provider SDK validation issue.
 */
export interface ProviderSdkValidationIssue {
  /** Path to the invalid field. */
  readonly path: readonly (string | number)[];
  /** Safe validation message. */
  readonly message: string;
}

/**
 * Provider SDK validation result.
 */
export interface ProviderSdkValidationResult {
  readonly ok: boolean;
  readonly issues: readonly ProviderSdkValidationIssue[];
}

/**
 * Safe provider SDK validation error.
 */
export class ProviderSdkValidationError extends Error {
  readonly issues: readonly ProviderSdkValidationIssue[];

  constructor(issues: readonly ProviderSdkValidationIssue[]) {
    super(formatValidationMessage(issues));
    this.name = 'ProviderSdkValidationError';
    this.issues = issues;
  }
}

/**
 * Builds sanitized provider metadata.
 */
export function createProviderMetadata(input: ProviderMetadataInput): ProviderMetadata {
  const issues: ProviderSdkValidationIssue[] = [];
  validateSlug(input.slug, ['provider', 'slug'], issues);
  validateText(input.displayName, ['provider', 'displayName'], issues, { min: 1, max: 240 });
  validateEmail(input.supportEmail, ['provider', 'supportEmail'], issues);
  validateOptionalUrl(input.supportUrl ?? null, ['provider', 'supportUrl'], issues);
  validateOptionalUrl(input.businessWebsiteUrl ?? null, ['provider', 'businessWebsiteUrl'], issues);
  validateOptionalUrl(input.documentationUrl ?? null, ['provider', 'documentationUrl'], issues);
  validateNullableSlug(input.categorySlug ?? null, ['provider', 'categorySlug'], issues);
  assertNoIssues(issues);

  return {
    providerSlug: input.slug.trim(),
    providerDisplayName: input.displayName.trim(),
    description: normalizeNullableText(input.description ?? null),
    supportEmail: input.supportEmail.trim(),
    supportUrl: normalizeNullableUrl(input.supportUrl ?? null),
    businessWebsiteUrl: normalizeNullableUrl(input.businessWebsiteUrl ?? null),
    documentationUrl: normalizeNullableUrl(input.documentationUrl ?? null),
    categorySlug: normalizeNullableText(input.categorySlug ?? null),
    businessMetadata: sanitizeJsonObject(input.businessMetadata ?? {}),
  };
}

/**
 * Builds sanitized MCP endpoint metadata.
 */
export function createEndpointMetadata(input: EndpointMetadataInput): EndpointMetadata {
  const issues: ProviderSdkValidationIssue[] = [];
  validateEnum(input.environment, endpointEnvironments, ['endpoint', 'environment'], issues);
  validateEnum(input.transport, endpointTransports, ['endpoint', 'transport'], issues);
  validateEnum(input.authType, endpointAuthTypes, ['endpoint', 'authType'], issues);
  validateEnum(input.status ?? 'draft', providerStatuses, ['endpoint', 'status'], issues);
  const parsedUrl = parseEndpointUrl(input.endpointUrl, ['endpoint', 'endpointUrl'], issues);
  validateEndpointAuthRules(
    input.authType,
    input.authConfigRef ?? null,
    ['endpoint', 'authConfigRef'],
    issues,
  );

  if (input.environment === 'prod' && input.authType === 'none') {
    issues.push({
      path: ['endpoint', 'authType'],
      message: 'No-auth MCP endpoints are not allowed in prod.',
    });
  }

  if ((input.authSecret ?? null) !== null && String(input.authSecret).trim().length === 0) {
    issues.push({ path: ['endpoint', 'authSecret'], message: 'Auth secret cannot be blank.' });
  }

  assertNoIssues(issues);

  const endpointPath = `${parsedUrl.pathname}${parsedUrl.search}`;
  return {
    environment: input.environment,
    endpointUrl: parsedUrl.toString(),
    endpointHost: parsedUrl.host,
    endpointPath: endpointPath.length > 0 ? endpointPath : '/',
    transport: input.transport,
    authType: input.authType,
    authConfigRef: input.authConfigRef ?? null,
    authMetadata: sanitizeJsonObject(input.authMetadata ?? {}),
    status: input.status ?? 'draft',
  };
}

/**
 * Builds sanitized MCP tool metadata.
 */
export function createToolMetadata(input: ToolMetadataInput): ToolMetadata {
  const issues: ProviderSdkValidationIssue[] = [];
  validateToolName(input.name, ['tool', 'name'], issues);
  validateText(input.displayName, ['tool', 'displayName'], issues, { min: 1, max: 240 });
  validateText(input.description, ['tool', 'description'], issues, { min: 1, max: 2000 });
  validateJsonObject(input.inputSchema, ['tool', 'inputSchema'], issues);
  validateJsonObject(input.outputSchema ?? {}, ['tool', 'outputSchema'], issues);
  validateEnum(input.riskLevel, toolRiskLevels, ['tool', 'riskLevel'], issues);
  validateEnum(
    input.defaultPermission,
    toolDefaultPermissions,
    ['tool', 'defaultPermission'],
    issues,
  );
  validateEnum(
    input.defaultVisibility ?? 'visible',
    toolDefaultVisibilities,
    ['tool', 'defaultVisibility'],
    issues,
  );
  validateEnum(input.status ?? 'draft', providerStatuses, ['tool', 'status'], issues);
  validateText(input.permissionGroup, ['tool', 'permissionGroup'], issues, { min: 1, max: 160 });
  validateScopes(input.requiredScopes ?? [], ['tool', 'requiredScopes'], issues);

  if (
    (input.riskLevel === 'high' || input.riskLevel === 'restricted') &&
    !input.requiresConfirmation
  ) {
    issues.push({
      path: ['tool', 'requiresConfirmation'],
      message: 'High and restricted risk tools require confirmation metadata.',
    });
  }

  assertNoIssues(issues);

  return {
    name: input.name.trim(),
    displayName: input.displayName.trim(),
    description: input.description.trim(),
    inputSchema: sanitizeJsonObject(input.inputSchema),
    outputSchema: sanitizeJsonObject(input.outputSchema ?? {}),
    requiredScopes: [...(input.requiredScopes ?? [])].map((scope) => scope.trim()),
    riskLevel: input.riskLevel,
    defaultPermission: input.defaultPermission,
    defaultVisibility: input.defaultVisibility ?? 'visible',
    permissionGroup: input.permissionGroup.trim(),
    requiresConfirmation: input.requiresConfirmation,
    status: input.status ?? 'draft',
  };
}

/**
 * Builds sanitized MCP server metadata.
 */
export function createMcpServerMetadata(input: McpServerMetadataInput): McpServerMetadata {
  const issues: ProviderSdkValidationIssue[] = [];
  validateSlug(input.slug, ['mcpServer', 'slug'], issues);
  validateText(input.displayName, ['mcpServer', 'displayName'], issues, { min: 1, max: 240 });
  validateNullableSlug(input.categorySlug ?? null, ['mcpServer', 'categorySlug'], issues);
  validateEnum(input.authBoundary, authBoundaries, ['mcpServer', 'authBoundary'], issues);
  validateEnum(input.status ?? 'draft', providerStatuses, ['mcpServer', 'status'], issues);

  if (input.endpoints.length === 0) {
    issues.push({ path: ['mcpServer', 'endpoints'], message: 'At least one endpoint is required.' });
  }
  if (input.endpoints.length > 12) {
    issues.push({ path: ['mcpServer', 'endpoints'], message: 'At most 12 endpoints are allowed.' });
  }
  if (input.tools.length === 0) {
    issues.push({ path: ['mcpServer', 'tools'], message: 'At least one tool is required.' });
  }

  validateEndpointBoundaryRules(input.authBoundary, input.endpoints, issues);
  assertNoIssues(issues);

  return {
    mcpServerSlug: input.slug.trim(),
    mcpServerDisplayName: input.displayName.trim(),
    description: normalizeNullableText(input.description ?? null),
    categorySlug: normalizeNullableText(input.categorySlug ?? null),
    authBoundary: input.authBoundary,
    endpoints: input.endpoints,
    tools: input.tools,
    status: input.status ?? 'draft',
  };
}

/**
 * Builds a complete sanitized provider submission artifact.
 */
export function createProviderSubmissionArtifact(input: {
  readonly provider: ProviderMetadata;
  readonly mcpServers: readonly McpServerMetadata[];
}): ProviderSubmissionArtifact {
  const artifact: ProviderSubmissionArtifact = {
    schemaVersion,
    provider: input.provider,
    mcpServers: input.mcpServers,
  };
  assertValidProviderSubmissionArtifact(artifact);
  return artifact;
}

/**
 * Validates a complete provider submission artifact without throwing.
 */
export function validateProviderSubmissionArtifact(
  artifact: ProviderSubmissionArtifact,
): ProviderSdkValidationResult {
  const issues: ProviderSdkValidationIssue[] = [];
  if (artifact.schemaVersion !== schemaVersion) {
    issues.push({ path: ['schemaVersion'], message: 'Unsupported provider submission schema.' });
  }
  validateSlug(artifact.provider.providerSlug, ['provider', 'providerSlug'], issues);
  validateText(artifact.provider.providerDisplayName, ['provider', 'providerDisplayName'], issues, {
    min: 1,
    max: 240,
  });
  validateEmail(artifact.provider.supportEmail, ['provider', 'supportEmail'], issues);
  if (artifact.mcpServers.length === 0) {
    issues.push({ path: ['mcpServers'], message: 'At least one MCP server is required.' });
  }

  for (const [serverIndex, server] of artifact.mcpServers.entries()) {
    validateSlug(server.mcpServerSlug, ['mcpServers', serverIndex, 'mcpServerSlug'], issues);
    validateEndpointBoundaryRules(
      server.authBoundary,
      server.endpoints,
      issues,
      ['mcpServers', serverIndex],
    );
    for (const [toolIndex, tool] of server.tools.entries()) {
      if (
        (tool.riskLevel === 'high' || tool.riskLevel === 'restricted') &&
        !tool.requiresConfirmation
      ) {
        issues.push({
          path: ['mcpServers', serverIndex, 'tools', toolIndex, 'requiresConfirmation'],
          message: 'High and restricted risk tools require confirmation metadata.',
        });
      }
    }
  }

  return { ok: issues.length === 0, issues };
}

/**
 * Validates a complete provider submission artifact and throws a safe error on failure.
 */
export function assertValidProviderSubmissionArtifact(
  artifact: ProviderSubmissionArtifact,
): void {
  const result = validateProviderSubmissionArtifact(artifact);
  if (!result.ok) {
    throw new ProviderSdkValidationError(result.issues);
  }
}

function assertNoIssues(issues: readonly ProviderSdkValidationIssue[]): void {
  if (issues.length > 0) {
    throw new ProviderSdkValidationError(issues);
  }
}

function formatValidationMessage(issues: readonly ProviderSdkValidationIssue[]): string {
  const firstIssue = issues[0];
  return firstIssue
    ? `Provider SDK metadata validation failed: ${firstIssue.message}`
    : 'Provider SDK metadata validation failed.';
}

function validateEndpointBoundaryRules(
  authBoundary: AuthBoundary,
  endpoints: readonly EndpointMetadata[],
  issues: ProviderSdkValidationIssue[],
  basePath: readonly (string | number)[] = ['mcpServer'],
): void {
  const environments = new Set<string>();
  for (const [index, endpoint] of endpoints.entries()) {
    if (environments.has(endpoint.environment)) {
      issues.push({
        path: [...basePath, 'endpoints', index, 'environment'],
        message: 'Duplicate endpoint environment.',
      });
    }
    environments.add(endpoint.environment);

    if (endpoint.authType === 'oauth2') {
      const expectedPrefix =
        authBoundary === 'provider' ? 'provider-auth-config:' : 'mcp-auth-config:';
      if (endpoint.authConfigRef === null || !endpoint.authConfigRef.startsWith(expectedPrefix)) {
        issues.push({
          path: [...basePath, 'endpoints', index, 'authConfigRef'],
          message: 'OAuth endpoint auth config reference must match the selected auth boundary.',
        });
      }
    }
  }
}

function validateEndpointAuthRules(
  authType: EndpointAuthType,
  authConfigRef: string | null,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  if (authType === 'oauth2') {
    if (authConfigRef === null) {
      issues.push({ path, message: 'OAuth endpoints require an auth config reference.' });
      return;
    }
    if (!authConfigRefPattern.test(authConfigRef)) {
      issues.push({ path, message: 'OAuth endpoint auth config reference is invalid.' });
    }
  }

  if (authType === 'none' && authConfigRef !== null) {
    issues.push({ path, message: 'No-auth endpoints cannot have an auth config reference.' });
  }
}

function parseEndpointUrl(
  value: string,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): URL {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    issues.push({ path, message: 'Endpoint URL must be a valid URL.' });
    return new URL('https://invalid.example.invalid/');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    issues.push({ path, message: 'Endpoint URL must use http or https.' });
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    issues.push({ path, message: 'Endpoint URL must not include credentials.' });
  }
  for (const key of parsed.searchParams.keys()) {
    if (endpointSecretQueryKeys.has(key.toLowerCase())) {
      issues.push({ path, message: 'Endpoint URL must not include secret-like query parameters.' });
      break;
    }
  }

  return parsed;
}

function validateOptionalUrl(
  value: string | null,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  if (value === null || value.trim().length === 0) {
    return;
  }
  parseEndpointUrl(value, path, issues);
}

function validateSlug(
  value: string,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  validateText(value, path, issues, { min: 2, max: 80 });
  if (!slugPattern.test(value.trim())) {
    issues.push({ path, message: 'Slug must use lowercase letters, numbers, dashes, or underscores.' });
  }
}

function validateNullableSlug(
  value: string | null,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  if (value === null || value.trim().length === 0) {
    return;
  }
  validateSlug(value, path, issues);
}

function validateToolName(
  value: string,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  validateText(value, path, issues, { min: 1, max: 240 });
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      issues.push({ path, message: 'Tool names cannot contain control characters.' });
      return;
    }
  }
}

function validateEmail(
  value: string,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  validateText(value, path, issues, { min: 3, max: 320 });
  if (!emailPattern.test(value.trim())) {
    issues.push({ path, message: 'Email address is invalid.' });
  }
}

function validateText(
  value: string,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
  bounds: { readonly min: number; readonly max: number },
): void {
  const normalized = value.trim();
  if (normalized.length < bounds.min) {
    issues.push({ path, message: `Value must be at least ${bounds.min} character(s).` });
  }
  if (normalized.length > bounds.max) {
    issues.push({ path, message: `Value must be at most ${bounds.max} character(s).` });
  }
}

function validateEnum<T extends string>(
  value: string,
  allowed: readonly T[],
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  if (!allowed.includes(value as T)) {
    issues.push({ path, message: `Value must be one of: ${allowed.join(', ')}.` });
  }
}

function validateScopes(
  scopes: readonly string[],
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  for (const [index, scope] of scopes.entries()) {
    validateText(scope, [...path, index], issues, { min: 1, max: 160 });
  }
}

function validateJsonObject(
  value: JsonObject,
  path: readonly (string | number)[],
  issues: ProviderSdkValidationIssue[],
): void {
  if (!isPlainJsonObject(value)) {
    issues.push({ path, message: 'Value must be a JSON object.' });
  }
}

function normalizeNullableText(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const normalized = value.trim();
  return normalized.length === 0 ? null : normalized;
}

function normalizeNullableUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const normalized = value.trim();
  return normalized.length === 0 ? null : normalized;
}

function isPlainJsonObject(value: unknown): value is JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    value === null ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }
  if (isPlainJsonObject(value)) {
    return Object.values(value).every(isJsonValue);
  }
  return false;
}

function sanitizeJsonObject(value: JsonObject): JsonObject {
  const sanitized = sanitizeJsonValue(value);
  return isPlainJsonObject(sanitized) ? sanitized : {};
}

function sanitizeJsonValue(value: JsonValue): JsonValue | undefined {
  if (typeof value === 'string') {
    return tokenLikeStringPattern.test(value) ? undefined : value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeJsonValue(item))
      .filter((item): item is JsonValue => item !== undefined);
  }
  if (isPlainJsonObject(value)) {
    const sanitized: Record<string, JsonValue> = {};
    for (const [key, child] of Object.entries(value)) {
      if (sensitiveMetadataKeys.has(key) || schemaExampleKeys.has(key)) {
        continue;
      }
      if (!isJsonValue(child)) {
        continue;
      }
      const sanitizedChild = sanitizeJsonValue(child);
      if (sanitizedChild !== undefined) {
        sanitized[key] = sanitizedChild;
      }
    }
    return sanitized;
  }
  return value;
}
