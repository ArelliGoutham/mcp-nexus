import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericAdminApiErrorMessage =
  'Pine Connect could not load admin registry data. Please try again.';

const safeAdminApiErrorMessages = new Set([
  'Sign in to Pine Connect to access admin management.',
  'Your Pine Connect account cannot access admin management.',
  'Your Pine Connect account cannot mutate admin registry objects.',
  'Pine Connect could not verify your admin session. Try again shortly.',
  'Pine Connect could not validate that registry mutation request.',
  'Pine Connect could not find that provider.',
  'Pine Connect could not find that MCP server.',
  'Pine Connect could not find that MCP endpoint.',
  'Pine Connect could not find that MCP tool.',
  'Pine Connect could not find that provider category.',
  'Pine Connect already has a registry object with that slug.',
  'Provider MCP tool discovery failed.',
  'Your Pine Connect account cannot view admin security events.',
  'Pine Connect could not validate that audit event request.',
  'Pine Connect could not load masked audit events. Try again shortly.',
  'Pine Connect could not load operations summary. Try again shortly.',
  'Your Pine Connect account cannot access runtime safety controls.',
  'Pine Connect could not validate that runtime safety request.',
  'Pine Connect could not find that runtime safety control.',
  'Pine Connect could not apply runtime safety controls. Try again shortly.',
  'Pine Connect could not load provider submissions. Try again shortly.',
  'Pine Connect could not validate that provider submission review request.',
  'Pine Connect could not find a submitted provider submission to review.',
  'Pine Connect could not review that provider submission. Try again shortly.',
  'Pine Connect could not load MCP server submissions. Try again shortly.',
  'Pine Connect could not validate that MCP server submission review request.',
  'Pine Connect could not find a submitted MCP server submission to review.',
  'Pine Connect could not review that MCP server submission. Try again shortly.',
  'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
  'Your Pine Connect admin account cannot review that MCP server submission.',
  'Pine Connect could not load MCP tool preview evidence. Try again shortly.',
  'Your Pine Connect admin account cannot import that MCP tool preview.',
  'Pine Connect could not import that MCP tool preview. Try again shortly.',
  'Pine Connect could not find that MCP tool preview run.',
  'Pine Connect could not load submission reviews. Try again shortly.',
  'Pine Connect could not find that submission review.',
  'Pine Connect could not load that submission review. Try again shortly.',
  'Pine Connect rejected that review comment because it may contain unsafe material.',
  'Pine Connect could not add that review comment. Try again shortly.',
  'Pine Connect could not apply that review checklist update.',
  'Pine Connect could not update that review checklist. Try again shortly.',
  'Pine Connect denied that submission review decision.',
  'Pine Connect could not apply that review decision. Try again shortly.',
  'Pine Connect could not validate that marketplace listing request.',
  'Pine Connect could not find that marketplace listing.',
  'Your Pine Connect account cannot perform that marketplace listing action.',
  'Marketplace listing cannot transition from its current status.',
  'Marketplace listing is not eligible to publish.',
  'Pine Connect could not complete that marketplace listing action right now.',
  'Your Pine Connect account cannot access that organization policy.',
  'Pine Connect could not validate that organization policy request.',
  'Pine Connect could not complete that organization policy request right now.',
  'Pine Connect could not validate that commercial request.',
  'Your Pine Connect account cannot perform that commercial action.',
  'Pine Connect could not complete that commercial request right now.',
  'Pine Connect could not find that commercial profile.',
  'Pine Connect could not find that commercial usage report.',
]);

const unsafeAdminResponseKeys = new Set([
  'authConfigRef',
  'authorizationCode',
  'code',
  'cookie',
  'endpointUrl',
  'password',
  'refreshToken',
  'secret',
  'sessionToken',
  'state',
  'token',
]);

const unsafeAuditMetadataKeyPattern =
  /token|secret|password|cookie|authorization|auth[\s_-]?code|\bcode\b|api[\s_-]?key|jwt|bearer|client[\s_-]?assertion|credentials?|state|endpointurl|providerresponse/iu;
const maskedEventIdPattern = /^event_[a-f0-9]{12}$/u;
const maskedTargetIdPattern = /^target_[a-f0-9]{12}$/u;
const maskedProviderIdPattern = /^provider_[a-f0-9]{12}$/u;

const unsafeToolSchemaKeys = new Set(['const', 'default', 'example', 'examples']);

const tokenLikeValuePattern =
  /(bearer\s+[a-z0-9._~+/-]+|sk_(?:live|test)_[a-z0-9_]+|xox[baprs]-[a-z0-9-]+|ya29\.[a-z0-9._-]+|eyj[a-z0-9._-]+\.[a-z0-9._-]+\.[a-z0-9._-]+|token=|secret=|api[_-]?key)/iu;
const urlLikeValuePattern = /\bhttps?:\/\/[^\s"')]+/iu;
const rawUuidValuePattern =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/iu;
const sensitiveMarketplaceUrlMaterialPattern =
  /(?:^|[^a-z0-9])(?:access[_\s-]?token|refresh[_\s-]?token|id[_\s-]?token|token|secret|auth[_\s-]?config[_\s-]?ref|provider[_\s-]?auth[_\s-]?config|mcp[_\s-]?auth[_\s-]?config|auth[_\s-]?code|authorization[_\s-]?code|api[_\s-]?key|bearer|cookie|session|password|refresh|state|client[_\s-]?assertion|client[_\s-]?secret)(?:$|[^a-z0-9])/iu;
const sensitiveMarketplaceAssetMaterialPattern =
  /(?:^|[^a-z0-9])(?:access[_\s-]?token|refresh[_\s-]?token|id[_\s-]?token|token|secret|provider[_\s-]?secret|auth[_\s-]?config[_\s-]?ref|provider[_\s-]?auth[_\s-]?config|mcp[_\s-]?auth[_\s-]?config|auth[_\s-]?code|authorization[_\s-]?code|api[_\s-]?key|bearer|cookie|session|password|refresh|state|client[_\s-]?assertion|client[_\s-]?secret)(?:$|[^a-z0-9])/iu;
const compactSensitiveMarketplaceUrlMaterialPattern =
  /accesstoken|refreshtoken|idtoken|authconfigref|providerauthconfig|mcpauthconfig|authcode|authorizationcode|apikey|clientassertion|clientsecret/iu;
const compactSensitiveMarketplaceAssetMaterialPattern =
  /accesstoken|refreshtoken|idtoken|providersecret|authconfigref|providerauthconfig|mcpauthconfig|authcode|authorizationcode|apikey|clientassertion|clientsecret/iu;
const safeMarketplaceAssetRefPattern = /^asset:(?:\/\/)?[a-z0-9](?:[a-z0-9._/-]*[a-z0-9])?$/iu;
const urlLikeMarketplaceAssetPattern = /(?:\bhttps?:\/\/|^\/\/)/iu;
const endpointLikeMarketplaceUrlMaterialPattern =
  /(?:https?:)?\/\/[^\s"'<>#&]+|(?:^|[^\w.-])([a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+(?::\d+)?(?:\/[^\s"'<>#&]*)?)/giu;
const relativeMcpEndpointLikeMarketplaceMaterialPattern =
  /(?:^|[?&#;])[^=&#;]*=\/?mcp(?:$|[/?#&;])/iu;
const marketplaceVerificationBadgeLabels = {
  identity_verified: 'Identity verified',
  oauth_verified: 'OAuth verified',
  security_reviewed: 'Security reviewed',
  production_ready: 'Production ready',
  data_handling_reviewed: 'Data handling reviewed',
} as const;
const unsafeMarketplaceBadgeTextPattern =
  /(?:https?:\/\/|www\.|^\/\/|bearer\s+[a-z0-9._~+/=-]{8,}|(?:access|refresh|id)?[_\s-]?token|auth(?:orization)?[_\s-]?code|\bcode\b|\bstate\b|\bcookie\b|\bsession\b|\bpassword\b|\bsecret\b|api[_\s-]?key|client[_\s-]?assertion|provider[_\s-]?(?:payload|response)|raw[_\s-]?(?:response|payload|body|evidence|material)|provider-auth-config)/iu;
const organizationMarketplacePolicySlugPattern = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u;
const organizationMarketplacePolicyMcpServerRefPattern =
  /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)?$/u;
const safeCommercialBillingReferencePattern = /^[a-z0-9]+(?:[._:-][a-z0-9]+)*$/u;
const safeCommercialSlugPattern = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u;
const maskedCommercialProviderIdPattern = /^provider_[a-f0-9]{12}$/u;
const unsafeCommercialDisplayTextPattern =
  /(?:https?:\/\/|www\.|bearer\s+[a-z0-9._~+/=-]{8,}|(?:access|refresh|id)?[_\s-]?token|auth(?:orization)?[_\s-]?code|\bstate\b|\bcookie\b|\bsession\b|\bpassword\b|\bsecret\b|api[_\s-]?key|client[_\s-]?secret|payment[_\s-]?credential|card|cvv|cvc|upi|iban|endpoint[_\s-]?url|raw[_\s-]?(?:payload|event|body|metadata)|actor[_\s-]?user[_\s-]?id|user[_\s-]?id|provider[_\s-]?response|tool[_\s-]?arguments)/iu;
const unsafeCommercialStringValuePattern =
  /(bearer\s+[a-z0-9._~+/=-]{8,}|sk_(?:live|test)_[a-z0-9_]+|xox[baprs]-[a-z0-9-]+|ya29\.[a-z0-9._-]+|eyj[a-z0-9._-]+\.[a-z0-9._-]+\.[a-z0-9._-]+|(?:^|[._:\s-])(?:access[_\s-]?token|refresh[_\s-]?token|id[_\s-]?token|token|secret|password|passwd|credential|credentials|auth(?:orization)?[_\s-]?code|auth|oauth|oauth[_\s-]?state|cookie|session|api[_\s-]?key|client[_\s-]?secret|payment[_\s-]?credential|card|cvv|cvc|upi|iban|endpoint[_\s-]?url|raw[_\s-]?(?:payload|event|body|metadata)|actor[_\s-]?user[_\s-]?id|user[_\s-]?id|provider[_\s-]?response|tool[_\s-]?arguments)(?:$|[._:\s-])|token=|secret=|api[_-]?key|https?:\/\/|www\.|[{}[\]"'])/iu;
const unsafeCommercialEmailLikeValuePattern =
  /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/iu;
const unsafeCommercialUpiLikeValuePattern = /\b[a-z0-9._-]{2,}@[a-z][a-z0-9._-]{1,}\b/iu;
const unsafeCommercialPhoneLikeValuePattern =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/u;

type JsonObject = Record<string, unknown>;
type ResponseValidator<T> = (body: unknown) => body is T;
type MarketplaceVerificationBadgeKey = keyof typeof marketplaceVerificationBadgeLabels;

/** Admin portal capabilities resolved by the API from the current user's roles. */
export interface AdminAccess {
  readonly isAdmin: boolean;
  readonly canReadRegistry: boolean;
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly canReadRuntimeSafety?: boolean;
  readonly canActivateRuntimeSafetyKillSwitch?: boolean;
  readonly canDeactivateRuntimeSafetyKillSwitch?: boolean;
  readonly canUpdateRuntimeSafetyPolicy?: boolean;
  readonly canReadOrganizationMarketplacePolicy?: boolean;
  readonly canMutateOrganizationMarketplacePolicy?: boolean;
  readonly canReadCommercial?: boolean;
  readonly canMutateCommercial?: boolean;
  readonly canGenerateCommercialReports?: boolean;
  readonly role: string | null;
}

/** Authenticated admin session response with safe user and capability fields. */
export interface AdminSessionResponse {
  readonly authenticated: true;
  readonly user: {
    readonly id?: string;
    readonly email?: string;
    readonly displayName?: string;
    readonly roles: readonly string[];
  };
  readonly adminAccess: AdminAccess;
}

/** Aggregate registry counts rendered on the read-only admin overview. */
export interface AdminRegistrySummary {
  readonly environment: string;
  readonly providerCount: number;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly disabledObjectCount: number;
}

/** Provider row and aggregate counts rendered in the admin registry overview. */
export interface AdminProviderSummary {
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
  readonly mcpServerCount: number;
  readonly activeMcpServerCount: number;
  readonly toolCount: number;
  readonly endpointEnvironmentCount: number;
}

/** MCP server row and aggregate risk counts rendered under one admin provider row. */
export interface AdminMcpServerSummary {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
  readonly endpointCount: number;
  readonly activeEndpointCount: number;
  readonly toolCount: number;
  readonly highRiskToolCount: number;
  readonly restrictedToolCount: number;
}

/** Provider metadata returned by admin registry mutation routes. */
export interface AdminProviderDetails {
  readonly id: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly status: string;
}

/** MCP server metadata returned by admin registry mutation routes. */
export interface AdminMcpServerDetails {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
}

/** Safe environment-specific MCP endpoint summary rendered in admin registry cards. */
export interface AdminMcpEndpointSummary {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly environment: string;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: string;
  readonly authType: string;
  readonly hasAuthConfigRef: boolean;
  readonly status: string;
}

/** Safe reviewed/discovered MCP tool summary for admin registry review UI. */
export interface AdminMcpToolSummary {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly name: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly requiredScopes: readonly string[];
  readonly riskLevel: string;
  readonly defaultPermission: string;
  readonly defaultVisibility: string;
  readonly status: string;
  readonly discoveredAt: string | null;
}

/** API response wrapper for admin registry aggregate counts. */
export interface AdminRegistrySummaryResponse {
  readonly summary: AdminRegistrySummary;
}

/** API response wrapper for admin provider rows. */
export interface AdminProvidersResponse {
  readonly providers: readonly AdminProviderSummary[];
}

/** API response wrapper for admin MCP server rows. */
export interface AdminMcpServersResponse {
  readonly mcpServers: readonly AdminMcpServerSummary[];
}

/** API response wrapper for safe admin MCP endpoint summaries. */
export interface AdminMcpEndpointsResponse {
  readonly endpoints: readonly AdminMcpEndpointSummary[];
}

/** API response wrapper for safe admin MCP tool summaries. */
export interface AdminMcpToolsResponse {
  readonly tools: readonly AdminMcpToolSummary[];
}

/** API response wrapper for provider mutation results. */
export interface AdminProviderMutationResponse {
  readonly provider: AdminProviderDetails;
}

/** API response wrapper for MCP server mutation results. */
export interface AdminMcpServerMutationResponse {
  readonly mcpServer: AdminMcpServerDetails;
}

/** API response wrapper for MCP endpoint mutation results. */
export interface AdminMcpEndpointMutationResponse {
  readonly endpoint: AdminMcpEndpointSummary;
}

/** API response wrapper for MCP tool discovery. */
export interface AdminToolDiscoveryResponse {
  readonly tools: readonly AdminMcpToolSummary[];
}

/** API response wrapper for reviewed MCP tool metadata mutations. */
export interface AdminMcpToolMutationResponse {
  readonly tool: AdminMcpToolSummary;
}

/** Status-only admin registry mutation payload. */
export interface AdminStatusUpdateInput {
  readonly status: string;
}

/** Shared previous/new status fields returned by admin registry status routes. */
export interface AdminStatusMutationFields {
  readonly previousStatus: string;
  readonly newStatus: string;
}

/** Provider metadata returned by provider status-only mutation routes. */
export interface AdminProviderStatusMutationResult
  extends AdminProviderDetails, AdminStatusMutationFields {}

/** MCP server metadata returned by server status-only mutation routes. */
export interface AdminMcpServerStatusMutationResult
  extends AdminMcpServerDetails, AdminStatusMutationFields {}

/** MCP endpoint metadata returned by endpoint status-only mutation routes. */
export interface AdminMcpEndpointStatusMutationResult
  extends AdminMcpEndpointSummary, AdminStatusMutationFields {}

/** Safe MCP tool metadata returned by tool status-only mutation routes. */
export interface AdminMcpToolStatusMutationResult extends AdminStatusMutationFields {
  readonly id: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly riskLevel: string;
  readonly defaultPermission: string;
  readonly defaultVisibility: string;
  readonly status: string;
}

/** API response wrapper for provider status-only mutations. */
export interface AdminProviderStatusMutationResponse {
  readonly provider: AdminProviderStatusMutationResult;
}

/** API response wrapper for MCP server status-only mutations. */
export interface AdminMcpServerStatusMutationResponse {
  readonly mcpServer: AdminMcpServerStatusMutationResult;
}

/** API response wrapper for MCP endpoint status-only mutations. */
export interface AdminMcpEndpointStatusMutationResponse {
  readonly endpoint: AdminMcpEndpointStatusMutationResult;
}

/** API response wrapper for MCP tool status-only mutations. */
export interface AdminMcpToolStatusMutationResponse {
  readonly tool: AdminMcpToolStatusMutationResult;
}

/** Provider-level operations health returned by admin operations summary APIs. */
export interface AdminOperationsProviderHealth {
  readonly providerId: string;
  readonly providerSlug: string;
  readonly displayName: string;
  readonly environment: string;
  readonly status: 'healthy' | 'degraded' | 'unavailable';
  readonly enabled: boolean;
  readonly mcpServerCount: number;
  readonly endpointCount: number;
  readonly toolCount: number;
  readonly recentDenyCount: number;
  readonly recentErrorCount: number;
  readonly lastSignal: {
    readonly eventType: string;
    readonly decision: string;
    readonly reason: string;
    readonly createdAt: string;
  } | null;
}

/** Safe operations summary rendered in the admin dashboard. */
export interface AdminOperationsSummary {
  readonly environment: string;
  readonly generatedAt: string;
  readonly totals: {
    readonly providerCount: number;
    readonly mcpServerCount: number;
    readonly endpointCount: number;
    readonly toolCount: number;
    readonly healthyProviderCount: number;
    readonly degradedProviderCount: number;
    readonly unavailableProviderCount: number;
  };
  readonly providers: readonly AdminOperationsProviderHealth[];
}

/** Masked audit event DTO rendered only for admins with security read capability. */
export interface AdminMaskedAuditEvent {
  readonly id: string;
  readonly eventType: string;
  readonly actorUserId: string | null;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly requestId: string;
  readonly environment: string;
  readonly decision: string;
  readonly reason: string;
  readonly metadata: JsonObject;
  readonly createdAt: string;
}

/** API response wrapper for masked audit events. */
export interface AdminMaskedAuditEventsResponse {
  readonly events: readonly AdminMaskedAuditEvent[];
  readonly limit: number;
}

/** Safe provider profile submission status rendered in admin review UI. */
export type AdminProviderSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/** Safe provider profile submission DTO returned for admin review. */
export interface AdminProviderSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: AdminProviderSubmissionStatus;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
  readonly reviewComment: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/** API response wrapper for provider submissions awaiting admin review. */
export interface AdminProviderSubmissionsResponse {
  readonly submissions: readonly AdminProviderSubmission[];
}

/** Admin review payload for provider profile submissions. */
export interface AdminProviderSubmissionReviewInput {
  readonly decision: 'approve' | 'reject' | 'request_changes';
  readonly reviewComment: string | null;
}

/** API response wrapper for provider submission review mutations. */
export interface AdminProviderSubmissionMutationResponse {
  readonly submission: AdminProviderSubmission;
}

/** Safe MCP server submission status rendered in admin review UI. */
export type AdminMcpServerSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/** Safe MCP endpoint submission DTO returned for admin review. */
export interface AdminMcpEndpointSubmission {
  readonly id: string;
  readonly environment: string;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: string;
  readonly authType: string;
  readonly hasAuthConfigRef: boolean;
  readonly hasAuthMetadata: boolean;
  readonly hasAuthSecret: boolean;
  readonly status: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe MCP server submission DTO returned for admin review. */
export interface AdminMcpServerSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly mcpServerId: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: AdminMcpServerSubmissionStatus;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly reviewComment: string | null;
  readonly endpoints: readonly AdminMcpEndpointSubmission[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/** API response wrapper for MCP server submissions awaiting admin review. */
export interface AdminMcpServerSubmissionsResponse {
  readonly submissions: readonly AdminMcpServerSubmission[];
}

/** Endpoint validation run lifecycle states shown in admin review evidence. */
export type AdminMcpEndpointValidationRunStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'cancelled';

/** Endpoint validation check type returned by admin validation evidence APIs. */
export type AdminMcpEndpointValidationCheckType =
  | 'reachability'
  | 'mcp_initialize'
  | 'mcp_tools_list'
  | 'oauth_metadata';

/** Endpoint validation check lifecycle states shown in admin validation evidence. */
export type AdminMcpEndpointValidationCheckStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'skipped';

/** Safe endpoint validation check DTO returned for admin review. */
export interface AdminMcpEndpointValidationCheck {
  readonly id: string;
  readonly validationRunId: string;
  readonly checkType: AdminMcpEndpointValidationCheckType;
  readonly status: AdminMcpEndpointValidationCheckStatus;
  readonly safeCode: string | null;
  readonly safeMessage: string | null;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly durationMs: number | null;
  readonly safeMetadata: JsonObject;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe endpoint validation run DTO returned for admin review. */
export interface AdminMcpEndpointValidationRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly queueJobId: string | null;
  readonly status: AdminMcpEndpointValidationRunStatus;
  readonly environment: string;
  readonly transport: string;
  readonly authType: string;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly safeSummary: string | null;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly attemptCount: number;
  readonly durationMs: number | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checks: readonly AdminMcpEndpointValidationCheck[];
}

/** API response wrapper for admin validation evidence history. */
export interface AdminMcpEndpointValidationRunsResponse {
  readonly validationRuns: readonly AdminMcpEndpointValidationRun[];
}

/** Safe MCP tools/list preview run status rendered in admin review handoff. */
export type AdminMcpToolPreviewRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'blocked'
  | 'imported';

/** Safe masking state for sanitized MCP tool preview metadata. */
export type AdminMcpToolPreviewMaskingStatus = 'clean' | 'masked' | 'rejected';

/** Advisory developer suggested risk levels shown to Pine admins only as review hints. */
export type AdminMcpToolPreviewSuggestedRiskLevel =
  | 'low'
  | 'medium'
  | 'high'
  | 'restricted'
  | 'unknown';

/** Advisory developer suggested default permissions shown to Pine admins only as review hints. */
export type AdminMcpToolPreviewSuggestedDefaultPermission =
  | 'allow_after_connection'
  | 'ask_user'
  | 'deny';

/** Safe advisory developer suggestion returned with admin MCP tool preview evidence. */
export interface AdminMcpToolPreviewSuggestion {
  readonly id: string;
  readonly previewItemId: string;
  readonly suggestedDisplayName: string | null;
  readonly suggestedDescription: string | null;
  readonly suggestedCategorySlug: string | null;
  readonly suggestedRiskLevel: AdminMcpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission: AdminMcpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes: null;
  readonly updatedByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe sanitized tool preview item returned for admin review. */
export interface AdminMcpToolPreviewItem {
  readonly id: string;
  readonly previewRunId: string;
  readonly nativeName: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly schemaFingerprint: string;
  readonly maskingStatus: AdminMcpToolPreviewMaskingStatus;
  readonly safeWarnings: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly suggestion: AdminMcpToolPreviewSuggestion | null;
}

/** Safe MCP tools/list preview run returned for admin review/import. */
export interface AdminMcpToolPreviewRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly validationRunId: string | null;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly status: AdminMcpToolPreviewRunStatus;
  readonly environment: string;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly toolCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  readonly importedAt: string | null;
  readonly importedByUserId: string | null;
  readonly items: readonly AdminMcpToolPreviewItem[];
}

/** API response wrapper for safe MCP tool preview evidence. */
export interface AdminMcpToolPreviewRunsResponse {
  readonly previewRuns: readonly AdminMcpToolPreviewRun[];
}

/** API response wrapper for importing preview evidence into admin tool review. */
export interface AdminMcpToolPreviewImportResponse {
  readonly previewRun: AdminMcpToolPreviewRun;
  readonly tools: readonly AdminMcpToolSummary[];
}

/** Admin review payload for MCP server submissions. */
export interface AdminMcpServerSubmissionReviewInput {
  readonly decision: 'approve' | 'reject' | 'request_changes';
  readonly reviewComment: string | null;
  readonly validationOverrideReason?: string | null;
}

/** API response wrapper for MCP server submission review mutations. */
export interface AdminMcpServerSubmissionMutationResponse {
  readonly submission: AdminMcpServerSubmission;
}

/** Unified reviewable resource kinds for provider and MCP server submissions. */
export type AdminSubmissionReviewResourceType = 'provider_submission' | 'mcp_server_submission';

/** Safe admin queue item for unified submission review workflows. */
export interface AdminSubmissionReviewQueueItem {
  readonly resourceType: AdminSubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly title: string;
  readonly status: string;
  readonly riskSummary: string;
  readonly validationStatus: string;
  readonly toolPreviewStatus: string;
  readonly securityReviewStatus: string;
  readonly lastActivityAt: string;
}

/** Current review checklist gate state shown to admins. */
export interface AdminSubmissionReviewChecklist {
  readonly id: string;
  readonly resourceType: AdminSubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly securityReviewStatus: 'not_required' | 'required' | 'passed' | 'blocked';
  readonly validationReviewStatus:
    | 'not_required'
    | 'required'
    | 'passed'
    | 'blocked'
    | 'overridden';
  readonly toolPreviewReviewStatus: 'not_required' | 'required' | 'passed' | 'blocked';
  readonly riskReviewStatus: 'not_required' | 'required' | 'passed' | 'blocked';
  readonly productionGateStatus: 'not_required' | 'required' | 'passed' | 'blocked';
  readonly safeSummary: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe append-only review event rendered in admin review detail. */
export interface AdminSubmissionReviewEvent {
  readonly id: string;
  readonly resourceType: AdminSubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: 'allow' | 'deny' | 'none';
  readonly visibility: 'internal' | 'developer_visible';
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
  readonly createdAt: string;
}

export interface AdminSubmissionReviewEvidenceSummary {
  readonly status: string;
}

/** Safe unified review detail returned by the admin review workflow API. */
export interface AdminSubmissionReviewDetail {
  readonly item: AdminSubmissionReviewQueueItem;
  readonly checklist: AdminSubmissionReviewChecklist | null;
  readonly validationSummary: AdminSubmissionReviewEvidenceSummary;
  readonly toolPreviewSummary: AdminSubmissionReviewEvidenceSummary;
  readonly events: readonly AdminSubmissionReviewEvent[];
}

/** API response wrapper for unified submission review queue. */
export interface AdminSubmissionReviewQueueResponse {
  readonly reviews: readonly AdminSubmissionReviewQueueItem[];
}

/** API response wrapper for unified submission review detail. */
export interface AdminSubmissionReviewDetailResponse {
  readonly review: AdminSubmissionReviewDetail;
}

/** Admin comment payload for unified submission review workflows. */
export interface AdminSubmissionReviewCommentInput {
  readonly visibility: 'internal' | 'developer_visible';
  readonly message: string;
}

/** API response wrapper for review comment mutations. */
export interface AdminSubmissionReviewCommentResponse {
  readonly event: AdminSubmissionReviewEvent;
}

/** Admin checklist patch payload for unified submission review workflows. */
export interface AdminSubmissionReviewChecklistPatchInput {
  readonly securityReviewStatus?: AdminSubmissionReviewChecklist['securityReviewStatus'];
  readonly validationReviewStatus?: AdminSubmissionReviewChecklist['validationReviewStatus'];
  readonly toolPreviewReviewStatus?: AdminSubmissionReviewChecklist['toolPreviewReviewStatus'];
  readonly riskReviewStatus?: AdminSubmissionReviewChecklist['riskReviewStatus'];
  readonly productionGateStatus?: AdminSubmissionReviewChecklist['productionGateStatus'];
  readonly safeSummary?: string | null;
}

/** API response wrapper for review checklist mutations. */
export interface AdminSubmissionReviewChecklistResponse {
  readonly checklist: AdminSubmissionReviewChecklist;
}

/** Admin decision payload for unified submission review workflows. */
export interface AdminSubmissionReviewDecisionInput {
  readonly decision: 'approve' | 'reject' | 'request_changes';
  readonly message?: string | null;
}

/** Minimal safe submission fields returned after a unified review decision. */
export interface AdminSubmissionReviewDecisionSubmission {
  readonly id: string;
  readonly status: string;
  readonly reviewComment?: string | null;
}

/** API response wrapper for unified review decisions. */
export interface AdminSubmissionReviewDecisionResponse {
  readonly submission: AdminSubmissionReviewDecisionSubmission;
  readonly event: AdminSubmissionReviewEvent;
}

/** Risk classes accepted by organization marketplace policy rules. */
export type AdminOrganizationMarketplaceRiskClass = 'low' | 'medium' | 'high' | 'restricted';

/** Default organization marketplace availability for published listing discovery. */
export type AdminOrganizationMarketplaceDefaultListingAvailability = 'allow' | 'block';

/** Safe organization marketplace policy rules rendered by admin policy views. */
export interface AdminOrganizationMarketplacePolicyRules {
  readonly status?: 'active' | 'inactive' | 'disabled';
  readonly defaultListingAvailability: AdminOrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs?: readonly string[];
  readonly blockedCategorySlugs?: readonly string[];
  readonly allowedProviderSlugs?: readonly string[];
  readonly blockedProviderSlugs?: readonly string[];
  readonly allowedMcpServerRefs?: readonly string[];
  readonly blockedMcpServerRefs?: readonly string[];
  readonly allowedRiskClasses?: readonly AdminOrganizationMarketplaceRiskClass[];
  readonly blockedRiskClasses?: readonly AdminOrganizationMarketplaceRiskClass[];
}

/** Code-owned organization policy template returned by the admin API. */
export interface AdminOrganizationMarketplacePolicyTemplate
  extends AdminOrganizationMarketplacePolicyRules {
  readonly key: string;
  readonly name: string;
  readonly summary: string;
}

/** Safe organization identity returned with organization policy reads. */
export interface AdminOrganizationMarketplacePolicyOrganization {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly status: string;
}

/** Persisted organization marketplace policy returned by admin APIs. */
export interface AdminOrganizationMarketplacePolicy extends AdminOrganizationMarketplacePolicyRules {
  readonly id: string;
  readonly organizationId: string;
  readonly environment: string;
  readonly status: 'active' | 'inactive';
  readonly templateKey: string | null;
  readonly defaultListingAvailability: AdminOrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs: readonly string[];
  readonly blockedCategorySlugs: readonly string[];
  readonly allowedProviderSlugs: readonly string[];
  readonly blockedProviderSlugs: readonly string[];
  readonly allowedMcpServerRefs: readonly string[];
  readonly blockedMcpServerRefs: readonly string[];
  readonly allowedRiskClasses: readonly AdminOrganizationMarketplaceRiskClass[];
  readonly blockedRiskClasses: readonly AdminOrganizationMarketplaceRiskClass[];
  readonly safeSummary: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** API response wrapper for code-owned organization policy templates. */
export interface AdminOrganizationMarketplacePolicyTemplatesResponse {
  readonly templates: readonly AdminOrganizationMarketplacePolicyTemplate[];
}

/** API response wrapper for one organization marketplace policy. */
export interface AdminOrganizationMarketplacePolicyResponse {
  readonly organization: AdminOrganizationMarketplacePolicyOrganization;
  readonly environment: string;
  readonly policy: AdminOrganizationMarketplacePolicy | null;
}

/** API response wrapper for organization marketplace policy mutations. */
export interface AdminOrganizationMarketplacePolicyMutationResponse
  extends AdminOrganizationMarketplacePolicyResponse {
  readonly updateSummary: {
    readonly status: 'updated';
  };
}

/** Admin payload for explicit organization marketplace policy rule updates. */
export interface AdminOrganizationMarketplacePolicyUpdateInput
  extends AdminOrganizationMarketplacePolicyRules {
  readonly safeSummary?: string | null;
}

/** Stable commercial plan keys rendered in admin commercial profile controls. */
export type AdminCommercialPlanKey = 'sandbox' | 'pilot' | 'growth' | 'enterprise';

/** Stable commercial lifecycle states rendered in admin commercial profile controls. */
export type AdminCommercialStatus =
  | 'not_configured'
  | 'evaluation'
  | 'active'
  | 'suspended'
  | 'retired';

/** Stable commercial usage report kind supported by the admin API. */
export type AdminCommercialReportKind = 'provider_usage_summary';

/** Stable commercial usage report format supported by the admin API. */
export type AdminCommercialReportFormat = 'json';

/** Stable commercial usage report bucket accepted by the admin API. */
export type AdminCommercialReportBucket = 'hour' | 'day';

/** Safe commercial profile metadata returned by admin commercial APIs. */
export interface AdminCommercialProfile {
  readonly id: string;
  readonly providerId: string;
  readonly environment: string;
  readonly planKey: AdminCommercialPlanKey;
  readonly commercialStatus: AdminCommercialStatus;
  readonly billingAccountRef: string | null;
  readonly billingContactRef: string | null;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string | null;
  readonly safeNotes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Aggregate count block included in safe commercial usage report artifacts. */
export interface AdminCommercialUsageReportCounts {
  readonly toolCallCount: number;
  readonly allowedCount?: number;
  readonly deniedCount?: number;
  readonly errorCount?: number;
  readonly confirmationRequiredCount?: number;
  readonly reconnectRequiredCount?: number;
  readonly listingViewCount?: number;
  readonly connectStartCount?: number;
  readonly validationPassCount?: number;
  readonly validationFailCount?: number;
}

/** Safe aggregate commercial usage report artifact returned by admin commercial APIs. */
export interface AdminCommercialUsageReportArtifact {
  readonly containsUserLevelData: false;
  readonly containsRawPayloads: false;
  readonly containsSecrets: false;
  readonly containsPaymentCredentials: false;
  readonly provider?: {
    readonly id: string;
    readonly slug: string;
    readonly displayName: string;
  };
  readonly environment?: string;
  readonly generatedAt?: string;
  readonly window?: {
    readonly from: string;
    readonly to: string;
    readonly bucket: AdminCommercialReportBucket;
    readonly retentionDays: number;
  };
  readonly privacy?: {
    readonly smallCountThreshold: number;
    readonly suppressed: boolean;
  };
  readonly freshness?: {
    readonly lastEventAt: string | null;
    readonly stalenessSeconds: number;
  };
  readonly totals: AdminCommercialUsageReportCounts;
  readonly latencyBands?: {
    readonly under250Ms: number;
    readonly under1000Ms: number;
    readonly under5000Ms: number;
    readonly over5000Ms: number;
    readonly unknown: number;
  };
  readonly denialReasons?: readonly {
    readonly category: string;
    readonly count: number;
    readonly suppressed: boolean;
  }[];
  readonly buckets?: readonly (AdminCommercialUsageReportCounts & {
    readonly start: string;
    readonly end: string;
    readonly suppressed?: boolean;
  })[];
  readonly validationHealth?: {
    readonly latestStatus: 'passed' | 'failed' | 'blocked' | 'queued' | 'running' | null;
    readonly passedCount: number;
    readonly failedCount: number;
    readonly suppressed: boolean;
    readonly lastRunAt: string | null;
  };
}

/** Safe commercial usage report returned by admin commercial APIs. */
export interface AdminCommercialUsageReport {
  readonly id: string;
  readonly providerId: string;
  readonly environment: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportKind: AdminCommercialReportKind;
  readonly format: AdminCommercialReportFormat;
  readonly artifact: AdminCommercialUsageReportArtifact;
  readonly generatedAt: string;
  readonly createdAt: string;
}

/** API response wrapper for commercial profile lists. */
export interface AdminCommercialProfilesResponse {
  readonly profiles: readonly AdminCommercialProfile[];
}

/** API response wrapper for one commercial profile. */
export interface AdminCommercialProfileResponse {
  readonly profile: AdminCommercialProfile;
}

/** API response wrapper for one commercial usage report. */
export interface AdminCommercialUsageReportResponse {
  readonly report: AdminCommercialUsageReport;
}

/** Optional filters accepted by the commercial profile list API. */
export interface AdminCommercialProfileFilters {
  readonly environment: string;
  readonly status?: AdminCommercialStatus;
  readonly limit?: number;
  readonly offset?: number;
}

/** Admin payload for safe commercial profile upserts. */
export interface AdminCommercialProfileUpsertInput {
  readonly environment: string;
  readonly planKey: AdminCommercialPlanKey;
  readonly commercialStatus: AdminCommercialStatus;
  readonly billingAccountRef?: string | null;
  readonly billingContactRef?: string | null;
  readonly effectiveFrom: string;
  readonly effectiveUntil?: string | null;
  readonly safeNotes?: string | null;
}

/** Admin payload for safe commercial usage report generation. */
export interface AdminCommercialUsageReportGenerateInput {
  readonly environment: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportKind?: AdminCommercialReportKind;
  readonly format?: AdminCommercialReportFormat;
  readonly bucket?: AdminCommercialReportBucket;
}

/** Marketplace listing lifecycle states shown in the admin portal. */
export type AdminMarketplaceListingStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'published'
  | 'unpublished'
  | 'rejected';

/** Safe marketplace listing DTO returned by admin APIs. */
export interface AdminMarketplaceListing {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly status: AdminMarketplaceListingStatus;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly string[];
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly logoAssetRef: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly publishedByUserId: string | null;
  readonly unpublishedByUserId: string | null;
  readonly reviewSummary: string | null;
  readonly changeRequestSummary: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
  readonly publishedAt: string | null;
  readonly unpublishedAt: string | null;
}

/** Safe publish eligibility evidence returned with admin listing detail. */
export interface AdminMarketplaceListingPublishEligibility {
  readonly listingId: string;
  readonly eligible: boolean;
  readonly reasons: readonly string[];
  readonly requiresSecurityAdmin: boolean;
  readonly activeEndpointEnvironments: readonly string[];
}

/** Optional filters accepted by admin marketplace listing list API. */
export interface AdminMarketplaceListingFilters {
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly environment?: string;
  readonly status?: AdminMarketplaceListingStatus;
}

/** API response wrapper for admin marketplace listing queues. */
export interface AdminMarketplaceListingsResponse {
  readonly listings: readonly AdminMarketplaceListing[];
}

/** API response wrapper for admin marketplace listing detail. */
export interface AdminMarketplaceListingDetailResponse {
  readonly listing: AdminMarketplaceListing;
  readonly publishEligibility: AdminMarketplaceListingPublishEligibility | null;
}

/** Admin-visible marketplace verification badge history row. */
export interface AdminMarketplaceVerificationBadge {
  readonly id: string;
  readonly listingId: string;
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly label: string;
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly evidenceSummary: string;
  readonly status: 'active' | 'revoked';
  readonly grantedByUserId: string;
  readonly revokedByUserId: string | null;
  readonly grantedAt: string;
  readonly revokedAt: string | null;
  readonly updatedAt: string;
}

/** Admin-visible code-owned marketplace verification badge catalog entry. */
export interface AdminMarketplaceVerificationBadgeCatalogEntry {
  readonly key: MarketplaceVerificationBadgeKey;
  readonly label: string;
  readonly description: string;
  readonly sensitivity: 'standard' | 'security_sensitive';
  readonly eligibleListingStatuses: readonly AdminMarketplaceListingStatus[];
  readonly allowedEnvironments: readonly ('local' | 'dev' | 'uat' | 'prod')[];
}

/** API response wrapper for admin marketplace verification badge reads. */
export interface AdminMarketplaceVerificationBadgeListResponse {
  readonly badges: readonly AdminMarketplaceVerificationBadge[];
  readonly catalog: readonly AdminMarketplaceVerificationBadgeCatalogEntry[];
}

/** API response wrapper for admin marketplace verification badge mutations. */
export interface AdminMarketplaceVerificationBadgeMutationResponse {
  readonly badge: AdminMarketplaceVerificationBadge;
}

/** Admin payload for marketplace verification badge grants. */
export interface AdminMarketplaceVerificationBadgeGrantInput {
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly environment: 'local' | 'dev' | 'uat' | 'prod';
  readonly evidenceSummary: string;
}

/** Admin payload for marketplace verification badge revocation. */
export interface AdminMarketplaceVerificationBadgeRevokeInput {
  readonly reason: string;
}

/** API response wrapper for admin marketplace listing mutations. */
export interface AdminMarketplaceListingMutationResponse {
  readonly listing: AdminMarketplaceListing;
}

/** Admin review payload for marketplace listing review decisions. */
export interface AdminMarketplaceListingReviewInput {
  readonly decision: 'approve' | 'request_changes' | 'reject';
  readonly summary: string;
}

/** Admin payload for marketplace listing unpublish. */
export interface AdminMarketplaceListingSummaryInput {
  readonly summary: string;
}

/** Query filters accepted by the masked admin audit event read API. */
export interface AdminAuditEventFilters {
  readonly eventType?: string;
  readonly actorUserId?: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly requestId?: string;
  readonly environment?: string;
  readonly decision?: string;
  readonly createdAfter?: string;
  readonly createdBefore?: string;
  readonly limit?: number;
}

export type AdminRuntimeSafetyKillSwitchScope = 'provider' | 'mcp_server' | 'endpoint' | 'tool';

export type AdminRuntimeSafetyRiskClass = 'low' | 'medium' | 'high' | 'restricted' | 'unknown';

export type AdminRuntimeSafetyRateLimitScopeKind =
  | 'user'
  | 'user_provider'
  | 'user_provider_mcp'
  | 'user_provider_mcp_endpoint'
  | 'user_provider_mcp_tool';

/** Safe runtime kill-switch DTO returned by admin runtime safety APIs. */
export interface AdminRuntimeSafetyKillSwitch {
  readonly id: string;
  readonly scope: AdminRuntimeSafetyKillSwitchScope;
  readonly environment: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string | null;
  readonly endpointId: string | null;
  readonly toolWireName: string | null;
  readonly active: boolean;
  readonly createdAt?: string;
  readonly deactivatedAt?: string | null;
}

/** Safe runtime rate-limit policy DTO returned by admin runtime safety APIs. */
export interface AdminRuntimeSafetyRateLimitPolicy {
  readonly id: string;
  readonly environment: string;
  readonly riskClass: AdminRuntimeSafetyRiskClass;
  readonly scopeKind: AdminRuntimeSafetyRateLimitScopeKind;
  readonly providerSlug: string | null;
  readonly mcpServerSlug: string | null;
  readonly endpointId: string | null;
  readonly toolWireName: string | null;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly active: boolean;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

/** API response wrapper for safe runtime safety controls. */
export interface AdminRuntimeSafetyControlsResponse {
  readonly killSwitches: readonly AdminRuntimeSafetyKillSwitch[];
  readonly rateLimitPolicies: readonly AdminRuntimeSafetyRateLimitPolicy[];
}

/** API response wrapper for runtime kill-switch mutations. */
export interface AdminRuntimeSafetyKillSwitchMutationResponse {
  readonly killSwitch: AdminRuntimeSafetyKillSwitch;
}

/** API response wrapper for runtime rate-limit policy mutations. */
export interface AdminRuntimeSafetyRateLimitPolicyMutationResponse {
  readonly rateLimitPolicy: AdminRuntimeSafetyRateLimitPolicy;
}

/** Runtime kill-switch activation payload accepted by admin runtime safety APIs. */
export interface AdminActivateKillSwitchInput {
  readonly scope: AdminRuntimeSafetyKillSwitchScope;
  readonly providerSlug: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly reason: string;
  readonly riskClass?: AdminRuntimeSafetyRiskClass;
}

/** Runtime rate-limit policy upsert payload accepted by admin runtime safety APIs. */
export interface AdminUpsertRateLimitPolicyInput {
  readonly policyId?: string;
  readonly riskClass: AdminRuntimeSafetyRiskClass;
  readonly scopeKind: AdminRuntimeSafetyRateLimitScopeKind;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly active: boolean;
}

/** Admin provider creation payload accepted by registry mutation routes. */
export interface CreateAdminProviderInput {
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly status: string;
}

/** Admin provider update payload accepted by registry mutation routes. */
export interface UpdateAdminProviderInput {
  readonly displayName: string;
  readonly description: string | null;
  readonly status: string;
}

/** Admin MCP server creation payload accepted by registry mutation routes. */
export interface CreateAdminMcpServerInput {
  readonly slug: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
}

/** Admin MCP server update payload accepted by registry mutation routes. */
export interface UpdateAdminMcpServerInput {
  readonly displayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: string;
  readonly status: string;
}

/** Admin MCP endpoint creation payload; raw URL and auth ref are write-only. */
export interface CreateAdminMcpEndpointInput {
  readonly environment: string;
  readonly endpointUrl: string;
  readonly transport: string;
  readonly authType: string;
  readonly authConfigRef: string | null;
  readonly status: string;
}

/** Admin MCP endpoint update payload; raw URL and auth ref are write-only. */
export interface UpdateAdminMcpEndpointInput {
  readonly endpointUrl: string;
  readonly transport: string;
  readonly authType: string;
  readonly authConfigRef: string | null;
  readonly status: string;
}

/** Admin MCP tool metadata review payload. */
export interface UpdateAdminMcpToolInput {
  readonly displayName: string;
  readonly description: string | null;
  readonly riskLevel: string;
  readonly defaultPermission: string;
  readonly defaultVisibility: string;
  readonly status: string;
}

/** Error thrown for non-OK or invalid admin API responses after unsafe fields are discarded. */
export class AdminApiError extends Error {
  readonly kind: 'auth_required' | 'access_denied' | 'unavailable';
  readonly userMessage: string;

  constructor(kind: AdminApiError['kind'], userMessage: string) {
    super(userMessage);
    this.name = 'AdminApiError';
    this.kind = kind;
    this.userMessage = userMessage;
  }
}

/** Returns a safe user-facing message for admin registry error states. */
export function getAdminApiErrorMessage(error: unknown): string {
  if (error instanceof AdminApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericAdminApiErrorMessage;
}

/** Loads the current authenticated admin session and capability state. */
export async function getAdminSession(): Promise<AdminSessionResponse> {
  return fetchAdminJson('/admin/session', {}, isAdminSessionResponse);
}

/** Loads aggregate registry counts for the current admin environment. */
export async function getAdminRegistrySummary(): Promise<AdminRegistrySummaryResponse> {
  return fetchAdminJson('/admin/registry/summary', {}, isAdminRegistrySummaryResponse);
}

/** Loads safe provider health and aggregate operations counts for the admin dashboard. */
export async function getAdminOperationsSummary(): Promise<AdminOperationsSummary> {
  return fetchAdminJson('/admin/operations/summary', {}, isAdminOperationsSummary);
}

/** Lists masked audit events for admin security views. */
export async function listAdminAuditEvents(
  filters: AdminAuditEventFilters = { limit: 25 },
): Promise<AdminMaskedAuditEventsResponse> {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'eventType', filters.eventType);
  appendOptionalSearchParam(params, 'actorUserId', filters.actorUserId);
  appendOptionalSearchParam(params, 'targetType', filters.targetType);
  appendOptionalSearchParam(params, 'targetId', filters.targetId);
  appendOptionalSearchParam(params, 'requestId', filters.requestId);
  appendOptionalSearchParam(params, 'environment', filters.environment);
  appendOptionalSearchParam(params, 'decision', filters.decision);
  appendOptionalSearchParam(params, 'createdAfter', filters.createdAfter);
  appendOptionalSearchParam(params, 'createdBefore', filters.createdBefore);
  appendOptionalSearchParam(params, 'limit', String(filters.limit ?? 25));

  return fetchAdminJson(
    `/admin/audit-events?${params.toString()}`,
    {},
    isAdminMaskedAuditEventsResponse,
  );
}

/** Lists safe provider profile submissions for Pine admin review. */
export async function listAdminProviderSubmissions(): Promise<AdminProviderSubmissionsResponse> {
  const body = await fetchAdminJson(
    '/admin/provider-submissions',
    {},
    isAdminProviderSubmissionsResponse,
  );
  return toSafeAdminProviderSubmissionsResponse(body);
}

/** Applies a Pine admin decision to a submitted provider profile draft. */
export async function reviewAdminProviderSubmission(
  submissionId: string,
  input: AdminProviderSubmissionReviewInput,
): Promise<AdminProviderSubmissionMutationResponse> {
  return fetchAdminJson(
    `/admin/provider-submissions/${encodeURIComponent(submissionId)}/review`,
    jsonMutationInit('POST', input),
    isAdminProviderSubmissionMutationResponse,
  );
}

/** Lists safe MCP server submissions for Pine admin review. */
export async function listAdminMcpServerSubmissions(): Promise<AdminMcpServerSubmissionsResponse> {
  const body = await fetchAdminJson(
    '/admin/mcp-server-submissions',
    {},
    isAdminMcpServerSubmissionsResponse,
  );
  return toSafeAdminMcpServerSubmissionsResponse(body);
}

/** Lists safe MCP endpoint validation evidence for a submitted MCP server draft. */
export async function listAdminMcpEndpointValidationRuns(
  submissionId: string,
): Promise<AdminMcpEndpointValidationRunsResponse> {
  const body = await fetchAdminJson(
    `/admin/mcp-server-submissions/${encodeURIComponent(submissionId)}/validation-runs`,
    {},
    isAdminMcpEndpointValidationRunsResponse,
  );
  return toSafeAdminMcpEndpointValidationRunsResponse(body);
}

/** Lists sanitized MCP tools/list preview evidence for Pine admin review. */
export async function listAdminMcpToolPreviewRuns(
  submissionId: string,
): Promise<AdminMcpToolPreviewRunsResponse> {
  const body = await fetchAdminJson(
    `/admin/mcp-server-submissions/${encodeURIComponent(submissionId)}/tool-previews`,
    {},
    isAdminMcpToolPreviewRunsResponse,
  );
  return toSafeAdminMcpToolPreviewRunsResponse(body);
}

/** Imports a sanitized MCP tools/list preview run into admin tool review. */
export async function importAdminMcpToolPreviewRun(
  previewRunId: string,
): Promise<AdminMcpToolPreviewImportResponse> {
  const body = await fetchAdminJson(
    `/admin/tool-preview-runs/${encodeURIComponent(previewRunId)}/import`,
    { method: 'POST' },
    isAdminMcpToolPreviewImportResponse,
  );
  return toSafeAdminMcpToolPreviewImportResponse(body);
}

/** Applies a Pine admin decision to a submitted MCP server draft. */
export async function reviewAdminMcpServerSubmission(
  submissionId: string,
  input: AdminMcpServerSubmissionReviewInput,
): Promise<AdminMcpServerSubmissionMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/mcp-server-submissions/${encodeURIComponent(submissionId)}/review`,
    jsonMutationInit('POST', input),
    isAdminMcpServerSubmissionMutationResponse,
  );
  return toSafeAdminMcpServerSubmissionMutationResponse(body);
}

/** Lists the unified provider and MCP submission review queue. */
export async function listAdminSubmissionReviews(): Promise<AdminSubmissionReviewQueueResponse> {
  const body = await fetchAdminJson('/admin/reviews', {}, isAdminSubmissionReviewQueueResponse);
  return toSafeAdminSubmissionReviewQueueResponse(body);
}

/** Reads safe unified review detail for one provider or MCP submission. */
export async function getAdminSubmissionReview(
  resourceType: AdminSubmissionReviewResourceType,
  resourceId: string,
): Promise<AdminSubmissionReviewDetailResponse> {
  const body = await fetchAdminJson(
    `/admin/reviews/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}`,
    {},
    isAdminSubmissionReviewDetailResponse,
  );
  return toSafeAdminSubmissionReviewDetailResponse(body);
}

/** Adds an internal or developer-visible comment to a unified submission review. */
export async function addAdminSubmissionReviewComment(
  resourceType: AdminSubmissionReviewResourceType,
  resourceId: string,
  input: AdminSubmissionReviewCommentInput,
): Promise<AdminSubmissionReviewCommentResponse> {
  const body = await fetchAdminJson(
    `/admin/reviews/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}/comments`,
    jsonMutationInit('POST', input),
    isAdminSubmissionReviewCommentResponse,
  );
  return toSafeAdminSubmissionReviewCommentResponse(body);
}

/** Updates checklist gates for a unified submission review. */
export async function updateAdminSubmissionReviewChecklist(
  resourceType: AdminSubmissionReviewResourceType,
  resourceId: string,
  input: AdminSubmissionReviewChecklistPatchInput,
): Promise<AdminSubmissionReviewChecklistResponse> {
  const body = await fetchAdminJson(
    `/admin/reviews/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}/checklist`,
    jsonMutationInit('PATCH', input),
    isAdminSubmissionReviewChecklistResponse,
  );
  return toSafeAdminSubmissionReviewChecklistResponse(body);
}

/** Applies a final approve, reject, or request-changes decision to a unified review. */
export async function applyAdminSubmissionReviewDecision(
  resourceType: AdminSubmissionReviewResourceType,
  resourceId: string,
  input: AdminSubmissionReviewDecisionInput,
): Promise<AdminSubmissionReviewDecisionResponse> {
  const body = await fetchAdminJson(
    `/admin/reviews/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}/decision`,
    jsonMutationInit('POST', input),
    isAdminSubmissionReviewDecisionResponse,
  );
  return toSafeAdminSubmissionReviewDecisionResponse(body);
}

/** Lists safe marketplace listings for Pine admin review and operations. */
export async function listAdminMarketplaceListings(
  filters: AdminMarketplaceListingFilters = {},
): Promise<AdminMarketplaceListingsResponse> {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'providerSlug', filters.providerSlug);
  appendOptionalSearchParam(params, 'mcpServerSlug', filters.mcpServerSlug);
  appendOptionalSearchParam(params, 'environment', filters.environment);
  appendOptionalSearchParam(params, 'status', filters.status);
  const query = params.toString();
  const body = await fetchAdminJson(
    `/admin/marketplace-listings${query.length === 0 ? '' : `?${query}`}`,
    {},
    isAdminMarketplaceListingsResponse,
  );
  return toSafeAdminMarketplaceListingsResponse(body);
}

/** Reads safe marketplace listing detail and publish eligibility. */
export async function getAdminMarketplaceListingDetail(
  listingId: string,
): Promise<AdminMarketplaceListingDetailResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace-listings/${encodeURIComponent(listingId)}`,
    {},
    isAdminMarketplaceListingDetailResponse,
  );
  return toSafeAdminMarketplaceListingDetailResponse(body);
}

/** Lists marketplace verification badge history and catalog entries for one listing. */
export async function listAdminMarketplaceListingBadges(
  listingId: string,
): Promise<AdminMarketplaceVerificationBadgeListResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace/listings/${encodeURIComponent(listingId)}/badges`,
    {},
    isAdminMarketplaceVerificationBadgeListResponse,
  );
  return toSafeAdminMarketplaceVerificationBadgeListResponse(body);
}

/** Grants a Pine-reviewed marketplace verification badge. */
export async function grantAdminMarketplaceListingBadge(
  listingId: string,
  input: AdminMarketplaceVerificationBadgeGrantInput,
): Promise<AdminMarketplaceVerificationBadgeMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace/listings/${encodeURIComponent(listingId)}/badges`,
    jsonMutationInit('POST', input),
    isAdminMarketplaceVerificationBadgeMutationResponse,
  );
  return toSafeAdminMarketplaceVerificationBadgeMutationResponse(body);
}

/** Revokes an active Pine-reviewed marketplace verification badge. */
export async function revokeAdminMarketplaceListingBadge(
  listingId: string,
  badgeId: string,
  input: AdminMarketplaceVerificationBadgeRevokeInput,
): Promise<AdminMarketplaceVerificationBadgeMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace/listings/${encodeURIComponent(listingId)}/badges/${encodeURIComponent(
      badgeId,
    )}/revoke`,
    jsonMutationInit('POST', input),
    isAdminMarketplaceVerificationBadgeMutationResponse,
  );
  return toSafeAdminMarketplaceVerificationBadgeMutationResponse(body);
}

/** Applies an admin review decision to a submitted marketplace listing. */
export async function reviewAdminMarketplaceListing(
  listingId: string,
  input: AdminMarketplaceListingReviewInput,
): Promise<AdminMarketplaceListingMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace-listings/${encodeURIComponent(listingId)}/review`,
    jsonMutationInit('POST', input),
    isAdminMarketplaceListingMutationResponse,
  );
  return toSafeAdminMarketplaceListingMutationResponse(body);
}

/** Publishes an eligible marketplace listing. */
export async function publishAdminMarketplaceListing(
  listingId: string,
): Promise<AdminMarketplaceListingMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace-listings/${encodeURIComponent(listingId)}/publish`,
    { method: 'POST' },
    isAdminMarketplaceListingMutationResponse,
  );
  return toSafeAdminMarketplaceListingMutationResponse(body);
}

/** Unpublishes a published marketplace listing. */
export async function unpublishAdminMarketplaceListing(
  listingId: string,
  input: AdminMarketplaceListingSummaryInput,
): Promise<AdminMarketplaceListingMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/marketplace-listings/${encodeURIComponent(listingId)}/unpublish`,
    jsonMutationInit('POST', input),
    isAdminMarketplaceListingMutationResponse,
  );
  return toSafeAdminMarketplaceListingMutationResponse(body);
}

/** Lists code-owned organization marketplace policy templates. */
export async function listOrganizationMarketplacePolicyTemplates(): Promise<AdminOrganizationMarketplacePolicyTemplatesResponse> {
  const body = await fetchAdminJson(
    '/admin/organizations/marketplace-policy/templates',
    {},
    isAdminOrganizationMarketplacePolicyTemplatesResponse,
  );
  return toSafeAdminOrganizationMarketplacePolicyTemplatesResponse(body);
}

/** Reads one organization marketplace policy by organization identifier. */
export async function getOrganizationMarketplacePolicy(
  organizationId: string,
): Promise<AdminOrganizationMarketplacePolicyResponse> {
  const body = await fetchAdminJson(
    `/admin/organizations/${encodeURIComponent(organizationId)}/marketplace-policy`,
    {},
    isAdminOrganizationMarketplacePolicyResponse,
  );
  return toSafeAdminOrganizationMarketplacePolicyResponse(body);
}

/** Updates explicit organization marketplace policy rules. */
export async function updateOrganizationMarketplacePolicy(
  organizationId: string,
  input: AdminOrganizationMarketplacePolicyUpdateInput,
): Promise<AdminOrganizationMarketplacePolicyMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/organizations/${encodeURIComponent(organizationId)}/marketplace-policy`,
    jsonMutationInit('PUT', input),
    isAdminOrganizationMarketplacePolicyMutationResponse,
  );
  return toSafeAdminOrganizationMarketplacePolicyMutationResponse(body);
}

/** Applies a code-owned organization marketplace policy template. */
export async function applyOrganizationMarketplacePolicyTemplate(
  organizationId: string,
  templateKey: string,
): Promise<AdminOrganizationMarketplacePolicyMutationResponse> {
  const body = await fetchAdminJson(
    `/admin/organizations/${encodeURIComponent(organizationId)}/marketplace-policy/apply-template`,
    jsonMutationInit('POST', { templateKey }),
    isAdminOrganizationMarketplacePolicyMutationResponse,
  );
  return toSafeAdminOrganizationMarketplacePolicyMutationResponse(body);
}

/** Lists safe commercial profiles for one environment. */
export async function listAdminCommercialProfiles(
  filters: AdminCommercialProfileFilters,
): Promise<AdminCommercialProfilesResponse> {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'environment', filters.environment);
  appendOptionalSearchParam(params, 'status', filters.status);
  if (filters.limit !== undefined) {
    appendOptionalSearchParam(params, 'limit', String(filters.limit));
  }
  if (filters.offset !== undefined) {
    appendOptionalSearchParam(params, 'offset', String(filters.offset));
  }
  const body = await fetchAdminJson(
    `/admin/commercial/profiles?${params.toString()}`,
    {},
    isAdminCommercialProfilesResponse,
  );
  return toSafeAdminCommercialProfilesResponse(body);
}

/** Reads one safe provider commercial profile. */
export async function getAdminCommercialProfile(
  providerId: string,
  environment: string,
): Promise<AdminCommercialProfileResponse> {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'environment', environment);
  const body = await fetchAdminJson(
    `/admin/commercial/providers/${encodeURIComponent(providerId)}/profile?${params.toString()}`,
    {},
    isAdminCommercialProfileResponse,
  );
  return toSafeAdminCommercialProfileResponse(body);
}

/** Creates or updates safe provider commercial profile metadata. */
export async function upsertAdminCommercialProfile(
  providerId: string,
  input: AdminCommercialProfileUpsertInput,
): Promise<AdminCommercialProfileResponse> {
  const body = await fetchAdminJson(
    `/admin/commercial/providers/${encodeURIComponent(providerId)}/profile`,
    jsonMutationInit('PUT', input),
    isAdminCommercialProfileResponse,
  );
  return toSafeAdminCommercialProfileResponse(body);
}

/** Generates one safe aggregate commercial usage report artifact. */
export async function generateAdminCommercialUsageReport(
  providerId: string,
  input: AdminCommercialUsageReportGenerateInput,
): Promise<AdminCommercialUsageReportResponse> {
  const body = await fetchAdminJson(
    `/admin/commercial/providers/${encodeURIComponent(providerId)}/usage-reports`,
    jsonMutationInit('POST', input),
    isAdminCommercialUsageReportResponse,
  );
  return toSafeAdminCommercialUsageReportResponse(body);
}

/** Reads one safe aggregate commercial usage report artifact. */
export async function getAdminCommercialUsageReport(
  reportId: string,
): Promise<AdminCommercialUsageReportResponse> {
  const body = await fetchAdminJson(
    `/admin/commercial/usage-reports/${encodeURIComponent(reportId)}`,
    {},
    isAdminCommercialUsageReportResponse,
  );
  return toSafeAdminCommercialUsageReportResponse(body);
}

/** Lists safe runtime kill-switches and rate-limit policies for admin controls. */
export async function listRuntimeSafetyControls(): Promise<AdminRuntimeSafetyControlsResponse> {
  return fetchAdminJson('/admin/runtime-safety', {}, isAdminRuntimeSafetyControlsResponse);
}

/** Activates a runtime kill switch through the admin runtime safety API. */
export async function activateKillSwitch(
  input: AdminActivateKillSwitchInput,
): Promise<AdminRuntimeSafetyKillSwitchMutationResponse> {
  return fetchAdminJson(
    '/admin/runtime-safety/kill-switches',
    jsonMutationInit('POST', input),
    isAdminRuntimeSafetyKillSwitchMutationResponse,
  );
}

/** Deactivates a runtime kill switch through the admin runtime safety API. */
export async function deactivateKillSwitch(
  id: string,
): Promise<AdminRuntimeSafetyKillSwitchMutationResponse> {
  return fetchAdminJson(
    `/admin/runtime-safety/kill-switches/${encodeURIComponent(id)}/deactivate`,
    { method: 'POST' },
    isAdminRuntimeSafetyKillSwitchMutationResponse,
  );
}

/** Upserts a runtime rate-limit policy through the admin runtime safety API. */
export async function upsertRateLimitPolicy(
  input: AdminUpsertRateLimitPolicyInput,
): Promise<AdminRuntimeSafetyRateLimitPolicyMutationResponse> {
  return fetchAdminJson(
    '/admin/runtime-safety/rate-limit-policies',
    jsonMutationInit('POST', input),
    isAdminRuntimeSafetyRateLimitPolicyMutationResponse,
  );
}

/** Lists provider rows for the read-only admin registry overview. */
export async function listAdminProviders(): Promise<AdminProvidersResponse> {
  return fetchAdminJson('/admin/providers', {}, isAdminProvidersResponse);
}

/** Lists MCP server rows under one provider for the read-only admin registry overview. */
export async function listAdminMcpServers(providerSlug: string): Promise<AdminMcpServersResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers`,
    {},
    isAdminMcpServersResponse,
  );
}

/** Lists safe endpoint summaries under one provider MCP server. */
export async function listAdminMcpEndpoints(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<AdminMcpEndpointsResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/endpoints`,
    {},
    isAdminMcpEndpointsResponse,
  );
}

/** Lists safe reviewed/discovered tool summaries under one provider MCP server. */
export async function listAdminMcpTools(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<AdminMcpToolsResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/tools`,
    {},
    isAdminMcpToolsResponse,
  );
}

/** Creates a provider company in the admin registry. */
export async function createAdminProvider(
  input: CreateAdminProviderInput,
): Promise<AdminProviderMutationResponse> {
  return fetchAdminJson(
    '/admin/providers',
    jsonMutationInit('POST', input),
    isAdminProviderMutationResponse,
  );
}

/** Updates provider company metadata in the admin registry. */
export async function updateAdminProvider(
  providerSlug: string,
  input: UpdateAdminProviderInput,
): Promise<AdminProviderMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}`,
    jsonMutationInit('PATCH', input),
    isAdminProviderMutationResponse,
  );
}

/** Updates only provider company status in the admin registry. */
export async function updateAdminProviderStatus(
  providerSlug: string,
  input: AdminStatusUpdateInput,
): Promise<AdminProviderStatusMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/status`,
    jsonMutationInit('PATCH', input),
    isAdminProviderStatusMutationResponse,
  );
}

/** Creates an MCP server under one provider in the admin registry. */
export async function createAdminMcpServer(
  providerSlug: string,
  input: CreateAdminMcpServerInput,
): Promise<AdminMcpServerMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers`,
    jsonMutationInit('POST', input),
    isAdminMcpServerMutationResponse,
  );
}

/** Creates environment-specific endpoint metadata for one admin MCP server. */
export async function createAdminMcpEndpoint(
  providerSlug: string,
  mcpServerSlug: string,
  input: CreateAdminMcpEndpointInput,
): Promise<AdminMcpEndpointMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/endpoints`,
    jsonMutationInit('POST', input),
    isAdminMcpEndpointMutationResponse,
  );
}

/** Updates MCP server metadata in the admin registry. */
export async function updateAdminMcpServer(
  providerSlug: string,
  mcpServerSlug: string,
  input: UpdateAdminMcpServerInput,
): Promise<AdminMcpServerMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}`,
    jsonMutationInit('PATCH', input),
    isAdminMcpServerMutationResponse,
  );
}

/** Updates only MCP server status in the admin registry. */
export async function updateAdminMcpServerStatus(
  providerSlug: string,
  mcpServerSlug: string,
  input: AdminStatusUpdateInput,
): Promise<AdminMcpServerStatusMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/status`,
    jsonMutationInit('PATCH', input),
    isAdminMcpServerStatusMutationResponse,
  );
}

/** Updates environment-specific endpoint metadata for one admin MCP server. */
export async function updateAdminMcpEndpoint(
  providerSlug: string,
  mcpServerSlug: string,
  environment: string,
  input: UpdateAdminMcpEndpointInput,
): Promise<AdminMcpEndpointMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/endpoints/${encodeURIComponent(environment)}`,
    jsonMutationInit('PATCH', input),
    isAdminMcpEndpointMutationResponse,
  );
}

/** Updates only an environment-specific MCP endpoint status in the admin registry. */
export async function updateAdminMcpEndpointStatus(
  providerSlug: string,
  mcpServerSlug: string,
  environment: string,
  input: AdminStatusUpdateInput,
): Promise<AdminMcpEndpointStatusMutationResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/endpoints/${encodeURIComponent(environment)}/status`,
    jsonMutationInit('PATCH', input),
    isAdminMcpEndpointStatusMutationResponse,
  );
}

/** Discovers tools from one configured MCP endpoint environment. */
export async function discoverAdminMcpTools(
  providerSlug: string,
  mcpServerSlug: string,
  environment: string,
): Promise<AdminToolDiscoveryResponse> {
  return fetchAdminJson(
    `/admin/providers/${encodeURIComponent(providerSlug)}/mcp-servers/${encodeURIComponent(
      mcpServerSlug,
    )}/tools/discover`,
    jsonMutationInit('POST', { environment }),
    isAdminToolDiscoveryResponse,
  );
}

/** Updates reviewed MCP tool metadata in the admin registry. */
export async function updateAdminMcpTool(
  toolId: string,
  input: UpdateAdminMcpToolInput,
): Promise<AdminMcpToolMutationResponse> {
  return fetchAdminJson(
    `/admin/tools/${encodeURIComponent(toolId)}`,
    jsonMutationInit('PATCH', input),
    isAdminMcpToolMutationResponse,
  );
}

/** Updates only reviewed MCP tool status in the admin registry. */
export async function updateAdminMcpToolStatus(
  toolId: string,
  input: AdminStatusUpdateInput,
): Promise<AdminMcpToolStatusMutationResponse> {
  return fetchAdminJson(
    `/admin/tools/${encodeURIComponent(toolId)}/status`,
    jsonMutationInit('PATCH', input),
    isAdminMcpToolStatusMutationResponse,
  );
}

function jsonMutationInit(method: 'PATCH' | 'POST' | 'PUT', input: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  };
}

function appendOptionalSearchParam(
  params: URLSearchParams,
  key: string,
  value: string | undefined,
) {
  if (value !== undefined && value.trim().length > 0) {
    params.set(key, value);
  }
}

async function fetchAdminJson<T>(
  path: string,
  init: RequestInit,
  validate: ResponseValidator<T>,
): Promise<T> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
  });
  const body = await parseJsonBody(response);

  if (!response.ok) {
    throw new AdminApiError(getErrorKind(response.status), getSafeResponseMessage(body));
  }

  if (body === null || !validate(body)) {
    throw new AdminApiError('unavailable', genericAdminApiErrorMessage);
  }

  return body;
}

async function parseJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getErrorKind(status: number): AdminApiError['kind'] {
  if (status === 401) return 'auth_required';
  if (status === 403) return 'access_denied';
  return 'unavailable';
}

function getSafeResponseMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string' && body.message.trim().length > 0) {
    const message = body.message.trim();
    if (safeAdminApiErrorMessages.has(message)) {
      return message;
    }
  }

  return genericAdminApiErrorMessage;
}

function isAdminSessionResponse(value: unknown): value is AdminSessionResponse {
  return (
    isJsonObject(value) &&
    value.authenticated === true &&
    isJsonObject(value.user) &&
    isOptionalString(value.user.id) &&
    isOptionalString(value.user.email) &&
    isOptionalString(value.user.displayName) &&
    isStringArray(value.user.roles) &&
    isAdminAccess(value.adminAccess)
  );
}

function isAdminAccess(value: unknown): value is AdminAccess {
  return (
    isJsonObject(value) &&
    typeof value.isAdmin === 'boolean' &&
    typeof value.canReadRegistry === 'boolean' &&
    typeof value.canMutateRegistry === 'boolean' &&
    typeof value.canViewSecurity === 'boolean' &&
    isOptionalBoolean(value.canReadRuntimeSafety) &&
    isOptionalBoolean(value.canActivateRuntimeSafetyKillSwitch) &&
    isOptionalBoolean(value.canDeactivateRuntimeSafetyKillSwitch) &&
    isOptionalBoolean(value.canUpdateRuntimeSafetyPolicy) &&
    isOptionalBoolean(value.canReadOrganizationMarketplacePolicy) &&
    isOptionalBoolean(value.canMutateOrganizationMarketplacePolicy) &&
    isOptionalBoolean(value.canReadCommercial) &&
    isOptionalBoolean(value.canMutateCommercial) &&
    isOptionalBoolean(value.canGenerateCommercialReports) &&
    (value.role === null || typeof value.role === 'string')
  );
}

function isAdminRegistrySummaryResponse(value: unknown): value is AdminRegistrySummaryResponse {
  return isJsonObject(value) && isAdminRegistrySummary(value.summary);
}

function isAdminRegistrySummary(value: unknown): value is AdminRegistrySummary {
  return (
    isJsonObject(value) &&
    typeof value.environment === 'string' &&
    typeof value.providerCount === 'number' &&
    typeof value.mcpServerCount === 'number' &&
    typeof value.endpointCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.disabledObjectCount === 'number'
  );
}

function isAdminOperationsSummary(value: unknown): value is AdminOperationsSummary {
  return (
    isJsonObject(value) &&
    typeof value.environment === 'string' &&
    typeof value.generatedAt === 'string' &&
    isJsonObject(value.totals) &&
    typeof value.totals.providerCount === 'number' &&
    typeof value.totals.mcpServerCount === 'number' &&
    typeof value.totals.endpointCount === 'number' &&
    typeof value.totals.toolCount === 'number' &&
    typeof value.totals.healthyProviderCount === 'number' &&
    typeof value.totals.degradedProviderCount === 'number' &&
    typeof value.totals.unavailableProviderCount === 'number' &&
    Array.isArray(value.providers) &&
    value.providers.every(isAdminOperationsProviderHealth) &&
    !hasUnsafeAdminReadValue(value)
  );
}

function isAdminOperationsProviderHealth(value: unknown): value is AdminOperationsProviderHealth {
  return (
    isJsonObject(value) &&
    typeof value.providerId === 'string' &&
    maskedProviderIdPattern.test(value.providerId) &&
    typeof value.providerSlug === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.environment === 'string' &&
    (value.status === 'healthy' || value.status === 'degraded' || value.status === 'unavailable') &&
    typeof value.enabled === 'boolean' &&
    typeof value.mcpServerCount === 'number' &&
    typeof value.endpointCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.recentDenyCount === 'number' &&
    typeof value.recentErrorCount === 'number' &&
    (value.lastSignal === null || isAdminOperationsLastSignal(value.lastSignal))
  );
}

function isAdminOperationsLastSignal(
  value: unknown,
): value is NonNullable<AdminOperationsProviderHealth['lastSignal']> {
  return (
    isJsonObject(value) &&
    typeof value.eventType === 'string' &&
    typeof value.decision === 'string' &&
    typeof value.reason === 'string' &&
    typeof value.createdAt === 'string'
  );
}

function isAdminMaskedAuditEventsResponse(value: unknown): value is AdminMaskedAuditEventsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.events) &&
    value.events.every(isAdminMaskedAuditEvent) &&
    typeof value.limit === 'number' &&
    Number.isInteger(value.limit) &&
    value.limit >= 1 &&
    value.limit <= 100
  );
}

function isAdminMaskedAuditEvent(value: unknown): value is AdminMaskedAuditEvent {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    maskedEventIdPattern.test(value.id) &&
    typeof value.eventType === 'string' &&
    (value.actorUserId === null || isMaskedActorId(value.actorUserId)) &&
    typeof value.targetType === 'string' &&
    (value.targetId === null ||
      (typeof value.targetId === 'string' && maskedTargetIdPattern.test(value.targetId))) &&
    typeof value.requestId === 'string' &&
    typeof value.environment === 'string' &&
    typeof value.decision === 'string' &&
    typeof value.reason === 'string' &&
    !hasUnsafeAdminReadValue(value.reason) &&
    isJsonObject(value.metadata) &&
    !hasUnsafeAdminReadValue(value.metadata) &&
    typeof value.createdAt === 'string'
  );
}

function isAdminProviderSubmissionsResponse(
  value: unknown,
): value is AdminProviderSubmissionsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.submissions) &&
    value.submissions.every(isAdminProviderSubmission)
  );
}

function isAdminProviderSubmissionMutationResponse(
  value: unknown,
): value is AdminProviderSubmissionMutationResponse {
  return isJsonObject(value) && isAdminProviderSubmission(value.submission);
}

function isAdminProviderSubmission(value: unknown): value is AdminProviderSubmission {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerId === 'string' &&
    typeof value.createdByUserId === 'string' &&
    isNullableString(value.updatedByUserId) &&
    isNullableString(value.submittedByUserId) &&
    isNullableString(value.reviewedByUserId) &&
    isAdminProviderSubmissionStatus(value.status) &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    isNullableString(value.description) &&
    typeof value.supportEmail === 'string' &&
    isNullableString(value.supportUrl) &&
    isNullableString(value.businessWebsiteUrl) &&
    isNullableString(value.documentationUrl) &&
    isNullableString(value.categorySlug) &&
    isJsonObject(value.businessMetadata) &&
    isNullableString(value.reviewComment) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.submittedAt) &&
    isNullableString(value.reviewedAt)
  );
}

function isAdminProviderSubmissionStatus(value: unknown): value is AdminProviderSubmissionStatus {
  return (
    value === 'draft' ||
    value === 'submitted' ||
    value === 'changes_requested' ||
    value === 'approved' ||
    value === 'rejected'
  );
}

function isAdminMcpServerSubmissionsResponse(
  value: unknown,
): value is AdminMcpServerSubmissionsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.submissions) &&
    value.submissions.every(isAdminMcpServerSubmission)
  );
}

function isAdminMcpServerSubmissionMutationResponse(
  value: unknown,
): value is AdminMcpServerSubmissionMutationResponse {
  return isJsonObject(value) && isAdminMcpServerSubmission(value.submission);
}

function isAdminMcpEndpointValidationRunsResponse(
  value: unknown,
): value is AdminMcpEndpointValidationRunsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.validationRuns) &&
    value.validationRuns.every(isAdminMcpEndpointValidationRun)
  );
}

function isAdminMcpToolPreviewRunsResponse(
  value: unknown,
): value is AdminMcpToolPreviewRunsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.previewRuns) &&
    value.previewRuns.every(isAdminMcpToolPreviewRun)
  );
}

function isAdminMcpToolPreviewImportResponse(
  value: unknown,
): value is AdminMcpToolPreviewImportResponse {
  return (
    isJsonObject(value) &&
    isAdminMcpToolPreviewRun(value.previewRun) &&
    Array.isArray(value.tools) &&
    value.tools.every(isAdminMcpToolSummary)
  );
}

function isAdminMcpToolPreviewRun(value: unknown): value is AdminMcpToolPreviewRun {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.serverSubmissionId === 'string' &&
    typeof value.endpointSubmissionId === 'string' &&
    isNullableString(value.validationRunId) &&
    typeof value.providerId === 'string' &&
    isNullableString(value.requestedByUserId) &&
    typeof value.requestId === 'string' &&
    isAdminMcpToolPreviewRunStatus(value.status) &&
    typeof value.environment === 'string' &&
    isNullableString(value.safeFailureCode) &&
    isNullableString(value.safeFailureMessage) &&
    typeof value.toolCount === 'number' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.completedAt) &&
    isNullableString(value.importedAt) &&
    isNullableString(value.importedByUserId) &&
    Array.isArray(value.items) &&
    value.items.every(isAdminMcpToolPreviewItem)
  );
}

function isAdminMcpToolPreviewRunStatus(value: unknown): value is AdminMcpToolPreviewRunStatus {
  return (
    value === 'queued' ||
    value === 'running' ||
    value === 'completed' ||
    value === 'failed' ||
    value === 'blocked' ||
    value === 'imported'
  );
}

function isAdminMcpToolPreviewItem(value: unknown): value is AdminMcpToolPreviewItem {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.previewRunId === 'string' &&
    typeof value.nativeName === 'string' &&
    typeof value.wireName === 'string' &&
    typeof value.displayName === 'string' &&
    isNullableString(value.description) &&
    isJsonObject(value.inputSchema) &&
    !hasUnsafeToolSchemaValue(value.inputSchema) &&
    isJsonObject(value.outputSchema) &&
    !hasUnsafeToolSchemaValue(value.outputSchema) &&
    typeof value.schemaFingerprint === 'string' &&
    isAdminMcpToolPreviewMaskingStatus(value.maskingStatus) &&
    isStringArray(value.safeWarnings) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    (value.suggestion === null || isAdminMcpToolPreviewSuggestion(value.suggestion))
  );
}

function isAdminMcpToolPreviewMaskingStatus(
  value: unknown,
): value is AdminMcpToolPreviewMaskingStatus {
  return value === 'clean' || value === 'masked' || value === 'rejected';
}

function isAdminMcpToolPreviewSuggestion(value: unknown): value is AdminMcpToolPreviewSuggestion {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.previewItemId === 'string' &&
    isNullableString(value.suggestedDisplayName) &&
    isNullableString(value.suggestedDescription) &&
    isNullableString(value.suggestedCategorySlug) &&
    (value.suggestedRiskLevel === null ||
      isAdminMcpToolPreviewSuggestedRiskLevel(value.suggestedRiskLevel)) &&
    (value.suggestedDefaultPermission === null ||
      isAdminMcpToolPreviewSuggestedDefaultPermission(value.suggestedDefaultPermission)) &&
    value.developerNotes === null &&
    typeof value.updatedByUserId === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isAdminMcpToolPreviewSuggestedRiskLevel(
  value: unknown,
): value is AdminMcpToolPreviewSuggestedRiskLevel {
  return (
    value === 'low' ||
    value === 'medium' ||
    value === 'high' ||
    value === 'restricted' ||
    value === 'unknown'
  );
}

function isAdminMcpToolPreviewSuggestedDefaultPermission(
  value: unknown,
): value is AdminMcpToolPreviewSuggestedDefaultPermission {
  return value === 'allow_after_connection' || value === 'ask_user' || value === 'deny';
}

function isAdminMcpEndpointValidationRun(value: unknown): value is AdminMcpEndpointValidationRun {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.serverSubmissionId === 'string' &&
    typeof value.endpointSubmissionId === 'string' &&
    typeof value.providerId === 'string' &&
    isNullableString(value.requestedByUserId) &&
    typeof value.requestId === 'string' &&
    isNullableString(value.queueJobId) &&
    isAdminMcpEndpointValidationRunStatus(value.status) &&
    typeof value.environment === 'string' &&
    typeof value.transport === 'string' &&
    typeof value.authType === 'string' &&
    typeof value.endpointHost === 'string' &&
    typeof value.endpointPath === 'string' &&
    isNullableString(value.safeSummary) &&
    isNullableString(value.safeFailureCode) &&
    isNullableString(value.safeFailureMessage) &&
    typeof value.attemptCount === 'number' &&
    isNullableNumber(value.durationMs) &&
    isNullableString(value.startedAt) &&
    isNullableString(value.completedAt) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    Array.isArray(value.checks) &&
    value.checks.every(isAdminMcpEndpointValidationCheck)
  );
}

function isAdminMcpEndpointValidationCheck(
  value: unknown,
): value is AdminMcpEndpointValidationCheck {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.validationRunId === 'string' &&
    isAdminMcpEndpointValidationCheckType(value.checkType) &&
    isAdminMcpEndpointValidationCheckStatus(value.status) &&
    isNullableString(value.safeCode) &&
    isNullableString(value.safeMessage) &&
    isNullableNumber(value.httpStatus) &&
    typeof value.retryable === 'boolean' &&
    isNullableNumber(value.durationMs) &&
    isJsonObject(value.safeMetadata) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isAdminMcpEndpointValidationRunStatus(
  value: unknown,
): value is AdminMcpEndpointValidationRunStatus {
  return (
    value === 'queued' ||
    value === 'running' ||
    value === 'passed' ||
    value === 'failed' ||
    value === 'blocked' ||
    value === 'cancelled'
  );
}

function isAdminMcpEndpointValidationCheckType(
  value: unknown,
): value is AdminMcpEndpointValidationCheckType {
  return (
    value === 'reachability' ||
    value === 'mcp_initialize' ||
    value === 'mcp_tools_list' ||
    value === 'oauth_metadata'
  );
}

function isAdminMcpEndpointValidationCheckStatus(
  value: unknown,
): value is AdminMcpEndpointValidationCheckStatus {
  return (
    value === 'queued' ||
    value === 'running' ||
    value === 'passed' ||
    value === 'failed' ||
    value === 'skipped'
  );
}

function isAdminSubmissionReviewQueueResponse(
  value: unknown,
): value is AdminSubmissionReviewQueueResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.reviews) &&
    value.reviews.every(isAdminSubmissionReviewQueueItem)
  );
}

function isAdminSubmissionReviewDetailResponse(
  value: unknown,
): value is AdminSubmissionReviewDetailResponse {
  return isJsonObject(value) && isAdminSubmissionReviewDetail(value.review);
}

function isAdminSubmissionReviewCommentResponse(
  value: unknown,
): value is AdminSubmissionReviewCommentResponse {
  return isJsonObject(value) && isAdminSubmissionReviewEvent(value.event);
}

function isAdminSubmissionReviewChecklistResponse(
  value: unknown,
): value is AdminSubmissionReviewChecklistResponse {
  return isJsonObject(value) && isAdminSubmissionReviewChecklist(value.checklist);
}

function isAdminSubmissionReviewDecisionResponse(
  value: unknown,
): value is AdminSubmissionReviewDecisionResponse {
  return (
    isJsonObject(value) &&
    isAdminSubmissionReviewDecisionSubmission(value.submission) &&
    isAdminSubmissionReviewEvent(value.event)
  );
}

function isAdminMarketplaceListingsResponse(
  value: unknown,
): value is AdminMarketplaceListingsResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.listings) &&
    value.listings.every(isAdminMarketplaceListing)
  );
}

function isAdminMarketplaceListingDetailResponse(
  value: unknown,
): value is AdminMarketplaceListingDetailResponse {
  return (
    isJsonObject(value) &&
    isAdminMarketplaceListing(value.listing) &&
    (value.publishEligibility === null ||
      isAdminMarketplaceListingPublishEligibility(value.publishEligibility))
  );
}

function isAdminMarketplaceListingMutationResponse(
  value: unknown,
): value is AdminMarketplaceListingMutationResponse {
  return isJsonObject(value) && isAdminMarketplaceListing(value.listing);
}

function isAdminMarketplaceVerificationBadgeListResponse(
  value: unknown,
): value is AdminMarketplaceVerificationBadgeListResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.badges) &&
    value.badges.every(isAdminMarketplaceVerificationBadge) &&
    Array.isArray(value.catalog) &&
    value.catalog.every(isAdminMarketplaceVerificationBadgeCatalogEntry)
  );
}

function isAdminMarketplaceVerificationBadgeMutationResponse(
  value: unknown,
): value is AdminMarketplaceVerificationBadgeMutationResponse {
  return isJsonObject(value) && isAdminMarketplaceVerificationBadge(value.badge);
}

function isAdminMarketplaceVerificationBadge(
  value: unknown,
): value is AdminMarketplaceVerificationBadge {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.listingId === 'string' &&
    isSafeMarketplaceBadgeKey(value.badgeKey) &&
    value.label === marketplaceVerificationBadgeLabels[value.badgeKey] &&
    isMarketplaceBadgeEnvironment(value.environment) &&
    isValidBadgeEnvironment(value.badgeKey, value.environment) &&
    isSafeMarketplaceBadgeText(value.evidenceSummary) &&
    (value.status === 'active' || value.status === 'revoked') &&
    typeof value.grantedByUserId === 'string' &&
    isNullableString(value.revokedByUserId) &&
    typeof value.grantedAt === 'string' &&
    isNullableString(value.revokedAt) &&
    typeof value.updatedAt === 'string'
  );
}

function isAdminMarketplaceVerificationBadgeCatalogEntry(
  value: unknown,
): value is AdminMarketplaceVerificationBadgeCatalogEntry {
  return (
    isJsonObject(value) &&
    isSafeMarketplaceBadgeKey(value.key) &&
    value.label === marketplaceVerificationBadgeLabels[value.key] &&
    isSafeMarketplaceBadgeText(value.description) &&
    (value.sensitivity === 'standard' || value.sensitivity === 'security_sensitive') &&
    Array.isArray(value.eligibleListingStatuses) &&
    value.eligibleListingStatuses.every(isAdminMarketplaceListingStatus) &&
    Array.isArray(value.allowedEnvironments) &&
    value.allowedEnvironments.every(isMarketplaceBadgeEnvironment)
  );
}

function isAdminSubmissionReviewDetail(value: unknown): value is AdminSubmissionReviewDetail {
  return (
    isJsonObject(value) &&
    isAdminSubmissionReviewQueueItem(value.item) &&
    (value.checklist === null || isAdminSubmissionReviewChecklist(value.checklist)) &&
    isAdminSubmissionReviewEvidenceSummary(value.validationSummary) &&
    isAdminSubmissionReviewEvidenceSummary(value.toolPreviewSummary) &&
    Array.isArray(value.events) &&
    value.events.every(isAdminSubmissionReviewEvent)
  );
}

function isAdminSubmissionReviewQueueItem(value: unknown): value is AdminSubmissionReviewQueueItem {
  return (
    isJsonObject(value) &&
    isAdminSubmissionReviewResourceType(value.resourceType) &&
    typeof value.resourceId === 'string' &&
    typeof value.providerId === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.title === 'string' &&
    typeof value.status === 'string' &&
    typeof value.riskSummary === 'string' &&
    typeof value.validationStatus === 'string' &&
    typeof value.toolPreviewStatus === 'string' &&
    typeof value.securityReviewStatus === 'string' &&
    typeof value.lastActivityAt === 'string'
  );
}

function isAdminSubmissionReviewChecklist(value: unknown): value is AdminSubmissionReviewChecklist {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    isAdminSubmissionReviewResourceType(value.resourceType) &&
    typeof value.resourceId === 'string' &&
    typeof value.providerId === 'string' &&
    isAdminSubmissionReviewStandardChecklistStatus(value.securityReviewStatus) &&
    isAdminSubmissionReviewValidationChecklistStatus(value.validationReviewStatus) &&
    isAdminSubmissionReviewStandardChecklistStatus(value.toolPreviewReviewStatus) &&
    isAdminSubmissionReviewStandardChecklistStatus(value.riskReviewStatus) &&
    isAdminSubmissionReviewStandardChecklistStatus(value.productionGateStatus) &&
    isNullableString(value.safeSummary) &&
    isNullableString(value.updatedByUserId) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isAdminSubmissionReviewEvent(value: unknown): value is AdminSubmissionReviewEvent {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    isAdminSubmissionReviewResourceType(value.resourceType) &&
    typeof value.resourceId === 'string' &&
    typeof value.providerId === 'string' &&
    isNullableString(value.actorUserId) &&
    typeof value.eventType === 'string' &&
    isAdminSubmissionReviewDecision(value.decision) &&
    isAdminSubmissionReviewVisibility(value.visibility) &&
    isNullableString(value.safeMessage) &&
    isNullableString(value.safeReasonCode) &&
    isJsonObject(value.metadata) &&
    typeof value.requestId === 'string' &&
    typeof value.createdAt === 'string'
  );
}

function isAdminSubmissionReviewEvidenceSummary(
  value: unknown,
): value is AdminSubmissionReviewEvidenceSummary {
  return isJsonObject(value) && typeof value.status === 'string';
}

function isAdminSubmissionReviewDecisionSubmission(
  value: unknown,
): value is AdminSubmissionReviewDecisionSubmission {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.status === 'string' &&
    (value.reviewComment === undefined || isNullableString(value.reviewComment))
  );
}

function isAdminSubmissionReviewResourceType(
  value: unknown,
): value is AdminSubmissionReviewResourceType {
  return value === 'provider_submission' || value === 'mcp_server_submission';
}

function isAdminSubmissionReviewStandardChecklistStatus(
  value: unknown,
): value is AdminSubmissionReviewChecklist['securityReviewStatus'] {
  return (
    value === 'not_required' || value === 'required' || value === 'passed' || value === 'blocked'
  );
}

function isAdminSubmissionReviewValidationChecklistStatus(
  value: unknown,
): value is AdminSubmissionReviewChecklist['validationReviewStatus'] {
  return isAdminSubmissionReviewStandardChecklistStatus(value) || value === 'overridden';
}

function isAdminSubmissionReviewDecision(
  value: unknown,
): value is AdminSubmissionReviewEvent['decision'] {
  return value === 'allow' || value === 'deny' || value === 'none';
}

function isAdminSubmissionReviewVisibility(
  value: unknown,
): value is AdminSubmissionReviewEvent['visibility'] {
  return value === 'internal' || value === 'developer_visible';
}

function isAdminOrganizationMarketplacePolicyTemplatesResponse(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyTemplatesResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.templates) &&
    value.templates.every(isAdminOrganizationMarketplacePolicyTemplate) &&
    !hasUnsafeAdminResponseKey(value)
  );
}

function isAdminOrganizationMarketplacePolicyResponse(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyResponse {
  return (
    isJsonObject(value) &&
    isAdminOrganizationMarketplacePolicyOrganization(value.organization) &&
    typeof value.environment === 'string' &&
    (value.policy === null || isAdminOrganizationMarketplacePolicy(value.policy)) &&
    !hasUnsafeAdminResponseKey(value)
  );
}

function isAdminOrganizationMarketplacePolicyMutationResponse(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyMutationResponse {
  if (!isJsonObject(value)) return false;

  const { updateSummary } = value;
  return (
    isAdminOrganizationMarketplacePolicyResponse(value) &&
    isJsonObject(updateSummary) &&
    updateSummary.status === 'updated'
  );
}

function isAdminOrganizationMarketplacePolicyTemplate(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyTemplate {
  return (
    isJsonObject(value) &&
    isOrganizationMarketplacePolicySlug(value.key) &&
    typeof value.name === 'string' &&
    isSafeAdminDisplayText(value.name) &&
    typeof value.summary === 'string' &&
    isSafeAdminDisplayText(value.summary) &&
    isAdminOrganizationMarketplacePolicyRules(value)
  );
}

function isAdminOrganizationMarketplacePolicyOrganization(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyOrganization {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    isOrganizationMarketplacePolicySlug(value.slug) &&
    typeof value.displayName === 'string' &&
    isSafeAdminDisplayText(value.displayName) &&
    typeof value.status === 'string'
  );
}

function isAdminOrganizationMarketplacePolicy(
  value: unknown,
): value is AdminOrganizationMarketplacePolicy {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.organizationId === 'string' &&
    typeof value.environment === 'string' &&
    (value.status === 'active' || value.status === 'inactive') &&
    (value.templateKey === null || isOrganizationMarketplacePolicySlug(value.templateKey)) &&
    isAdminOrganizationMarketplacePolicyRules(value) &&
    Array.isArray(value.allowedCategorySlugs) &&
    value.allowedCategorySlugs.every(isOrganizationMarketplacePolicySlug) &&
    Array.isArray(value.blockedCategorySlugs) &&
    value.blockedCategorySlugs.every(isOrganizationMarketplacePolicySlug) &&
    Array.isArray(value.allowedProviderSlugs) &&
    value.allowedProviderSlugs.every(isOrganizationMarketplacePolicySlug) &&
    Array.isArray(value.blockedProviderSlugs) &&
    value.blockedProviderSlugs.every(isOrganizationMarketplacePolicySlug) &&
    Array.isArray(value.allowedMcpServerRefs) &&
    value.allowedMcpServerRefs.every(isOrganizationMarketplacePolicyMcpServerRef) &&
    Array.isArray(value.blockedMcpServerRefs) &&
    value.blockedMcpServerRefs.every(isOrganizationMarketplacePolicyMcpServerRef) &&
    Array.isArray(value.allowedRiskClasses) &&
    value.allowedRiskClasses.every(isAdminOrganizationMarketplaceRiskClass) &&
    Array.isArray(value.blockedRiskClasses) &&
    value.blockedRiskClasses.every(isAdminOrganizationMarketplaceRiskClass) &&
    (value.safeSummary === null ||
      (typeof value.safeSummary === 'string' && isSafeAdminDisplayText(value.safeSummary))) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isAdminOrganizationMarketplacePolicyRules(
  value: unknown,
): value is AdminOrganizationMarketplacePolicyRules {
  return (
    isJsonObject(value) &&
    (value.status === undefined ||
      value.status === 'active' ||
      value.status === 'inactive' ||
      value.status === 'disabled') &&
    (value.defaultListingAvailability === 'allow' ||
      value.defaultListingAvailability === 'block') &&
    isOptionalOrganizationPolicySlugArray(value.allowedCategorySlugs) &&
    isOptionalOrganizationPolicySlugArray(value.blockedCategorySlugs) &&
    isOptionalOrganizationPolicySlugArray(value.allowedProviderSlugs) &&
    isOptionalOrganizationPolicySlugArray(value.blockedProviderSlugs) &&
    isOptionalOrganizationPolicyMcpServerRefArray(value.allowedMcpServerRefs) &&
    isOptionalOrganizationPolicyMcpServerRefArray(value.blockedMcpServerRefs) &&
    isOptionalOrganizationPolicyRiskClassArray(value.allowedRiskClasses) &&
    isOptionalOrganizationPolicyRiskClassArray(value.blockedRiskClasses)
  );
}

function isOptionalOrganizationPolicySlugArray(value: unknown): value is readonly string[] | undefined {
  return (
    value === undefined ||
    (Array.isArray(value) && value.every(isOrganizationMarketplacePolicySlug))
  );
}

function isOptionalOrganizationPolicyMcpServerRefArray(
  value: unknown,
): value is readonly string[] | undefined {
  return (
    value === undefined ||
    (Array.isArray(value) && value.every(isOrganizationMarketplacePolicyMcpServerRef))
  );
}

function isOptionalOrganizationPolicyRiskClassArray(
  value: unknown,
): value is readonly AdminOrganizationMarketplaceRiskClass[] | undefined {
  return (
    value === undefined ||
    (Array.isArray(value) && value.every(isAdminOrganizationMarketplaceRiskClass))
  );
}

function isOrganizationMarketplacePolicySlug(value: unknown): value is string {
  return typeof value === 'string' && organizationMarketplacePolicySlugPattern.test(value);
}

function isOrganizationMarketplacePolicyMcpServerRef(value: unknown): value is string {
  return typeof value === 'string' && organizationMarketplacePolicyMcpServerRefPattern.test(value);
}

function isAdminOrganizationMarketplaceRiskClass(
  value: unknown,
): value is AdminOrganizationMarketplaceRiskClass {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'restricted';
}

function isAdminCommercialProfilesResponse(
  value: unknown,
): value is AdminCommercialProfilesResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.profiles) &&
    value.profiles.every(isAdminCommercialProfile) &&
    !hasUnsafeCommercialResponseValue(value)
  );
}

function isAdminCommercialProfileResponse(value: unknown): value is AdminCommercialProfileResponse {
  return (
    isJsonObject(value) &&
    isAdminCommercialProfile(value.profile) &&
    !hasUnsafeCommercialResponseValue(value)
  );
}

function isAdminCommercialUsageReportResponse(
  value: unknown,
): value is AdminCommercialUsageReportResponse {
  return (
    isJsonObject(value) &&
    isAdminCommercialUsageReport(value.report) &&
    !hasUnsafeCommercialResponseValue(value)
  );
}

function isAdminCommercialProfile(value: unknown): value is AdminCommercialProfile {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerId === 'string' &&
    isPineEnvironment(value.environment) &&
    isAdminCommercialPlanKey(value.planKey) &&
    isAdminCommercialStatus(value.commercialStatus) &&
    isSafeNullableCommercialBillingReference(value.billingAccountRef) &&
    isSafeNullableCommercialBillingReference(value.billingContactRef) &&
    typeof value.effectiveFrom === 'string' &&
    isNullableString(value.effectiveUntil) &&
    isSafeNullableCommercialProfileNote(value.safeNotes) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isSafeNullableCommercialBillingReference(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === 'string' &&
      safeCommercialBillingReferencePattern.test(value) &&
      !hasUnsafeCommercialStringValue(value) &&
      !containsCommercialCardLikeDigits(value))
  );
}

function isSafeNullableCommercialProfileNote(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === 'string' &&
      !hasUnsafeCommercialStringValue(value) &&
      !containsCommercialCardLikeDigits(value) &&
      !rawUuidValuePattern.test(value))
  );
}

function isAdminCommercialUsageReport(value: unknown): value is AdminCommercialUsageReport {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerId === 'string' &&
    isPineEnvironment(value.environment) &&
    typeof value.periodStart === 'string' &&
    typeof value.periodEnd === 'string' &&
    isAdminCommercialReportKind(value.reportKind) &&
    value.format === 'json' &&
    isAdminCommercialUsageReportArtifact(value.artifact) &&
    typeof value.generatedAt === 'string' &&
    typeof value.createdAt === 'string'
  );
}

function isAdminCommercialUsageReportArtifact(
  value: unknown,
): value is AdminCommercialUsageReportArtifact {
  return (
    isJsonObject(value) &&
    value.containsUserLevelData === false &&
    value.containsRawPayloads === false &&
    value.containsSecrets === false &&
    value.containsPaymentCredentials === false &&
    (value.provider === undefined || isAdminCommercialUsageReportProvider(value.provider)) &&
    (value.environment === undefined || isPineEnvironment(value.environment)) &&
    isOptionalString(value.generatedAt) &&
    (value.window === undefined || isAdminCommercialUsageReportWindow(value.window)) &&
    (value.privacy === undefined || isAdminCommercialUsageReportPrivacy(value.privacy)) &&
    (value.freshness === undefined || isAdminCommercialUsageReportFreshness(value.freshness)) &&
    isAdminCommercialUsageReportCounts(value.totals) &&
    (value.latencyBands === undefined ||
      isAdminCommercialUsageReportLatencyBands(value.latencyBands)) &&
    (value.denialReasons === undefined ||
      (Array.isArray(value.denialReasons) &&
        value.denialReasons.length <= 20 &&
        value.denialReasons.every(isAdminCommercialUsageReportDenialReason))) &&
    (value.buckets === undefined ||
      (Array.isArray(value.buckets) &&
        value.buckets.length <= 100 &&
        value.buckets.every(isAdminCommercialUsageReportBucket))) &&
    (value.validationHealth === undefined ||
      isAdminCommercialUsageReportValidationHealth(value.validationHealth))
  );
}

function isAdminCommercialUsageReportProvider(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['provider']> {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    maskedCommercialProviderIdPattern.test(value.id) &&
    typeof value.slug === 'string' &&
    safeCommercialSlugPattern.test(value.slug) &&
    typeof value.displayName === 'string' &&
    isSafeCommercialDisplayText(value.displayName)
  );
}

function isAdminCommercialUsageReportWindow(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['window']> {
  return (
    isJsonObject(value) &&
    typeof value.from === 'string' &&
    typeof value.to === 'string' &&
    isAdminCommercialReportBucket(value.bucket) &&
    isNonNegativeInteger(value.retentionDays)
  );
}

function isAdminCommercialUsageReportPrivacy(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['privacy']> {
  return (
    isJsonObject(value) &&
    isNonNegativeInteger(value.smallCountThreshold) &&
    typeof value.suppressed === 'boolean'
  );
}

function isAdminCommercialUsageReportFreshness(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['freshness']> {
  return (
    isJsonObject(value) &&
    isNullableString(value.lastEventAt) &&
    isNonNegativeInteger(value.stalenessSeconds)
  );
}

function isAdminCommercialUsageReportCounts(
  value: unknown,
): value is AdminCommercialUsageReportCounts {
  return (
    isJsonObject(value) &&
    isNonNegativeInteger(value.toolCallCount) &&
    isOptionalNonNegativeInteger(value.allowedCount) &&
    isOptionalNonNegativeInteger(value.deniedCount) &&
    isOptionalNonNegativeInteger(value.errorCount) &&
    isOptionalNonNegativeInteger(value.confirmationRequiredCount) &&
    isOptionalNonNegativeInteger(value.reconnectRequiredCount) &&
    isOptionalNonNegativeInteger(value.listingViewCount) &&
    isOptionalNonNegativeInteger(value.connectStartCount) &&
    isOptionalNonNegativeInteger(value.validationPassCount) &&
    isOptionalNonNegativeInteger(value.validationFailCount)
  );
}

function isAdminCommercialUsageReportLatencyBands(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['latencyBands']> {
  return (
    isJsonObject(value) &&
    isNonNegativeInteger(value.under250Ms) &&
    isNonNegativeInteger(value.under1000Ms) &&
    isNonNegativeInteger(value.under5000Ms) &&
    isNonNegativeInteger(value.over5000Ms) &&
    isNonNegativeInteger(value.unknown)
  );
}

function isAdminCommercialUsageReportDenialReason(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['denialReasons']>[number] {
  return (
    isJsonObject(value) &&
    isAdminCommercialDenialReasonCategory(value.category) &&
    isNonNegativeInteger(value.count) &&
    typeof value.suppressed === 'boolean'
  );
}

function isAdminCommercialUsageReportBucket(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['buckets']>[number] {
  return (
    isJsonObject(value) &&
    typeof value.start === 'string' &&
    typeof value.end === 'string' &&
    (value.suppressed === undefined || typeof value.suppressed === 'boolean') &&
    isAdminCommercialUsageReportCounts(value)
  );
}

function isAdminCommercialUsageReportValidationHealth(
  value: unknown,
): value is NonNullable<AdminCommercialUsageReportArtifact['validationHealth']> {
  return (
    isJsonObject(value) &&
    (value.latestStatus === null ||
      value.latestStatus === 'passed' ||
      value.latestStatus === 'failed' ||
      value.latestStatus === 'blocked' ||
      value.latestStatus === 'queued' ||
      value.latestStatus === 'running') &&
    isNonNegativeInteger(value.passedCount) &&
    isNonNegativeInteger(value.failedCount) &&
    typeof value.suppressed === 'boolean' &&
    isNullableString(value.lastRunAt)
  );
}

function isAdminCommercialPlanKey(value: unknown): value is AdminCommercialPlanKey {
  return value === 'sandbox' || value === 'pilot' || value === 'growth' || value === 'enterprise';
}

function isAdminCommercialStatus(value: unknown): value is AdminCommercialStatus {
  return (
    value === 'not_configured' ||
    value === 'evaluation' ||
    value === 'active' ||
    value === 'suspended' ||
    value === 'retired'
  );
}

function isAdminCommercialReportKind(value: unknown): value is AdminCommercialReportKind {
  return value === 'provider_usage_summary';
}

function isAdminCommercialReportBucket(value: unknown): value is AdminCommercialReportBucket {
  return value === 'hour' || value === 'day';
}

function isAdminCommercialDenialReasonCategory(value: unknown): value is string {
  return (
    value === 'confirmation_required' ||
    value === 'permission_denied' ||
    value === 'policy_denied' ||
    value === 'provider_unavailable' ||
    value === 'rate_limited' ||
    value === 'reconnect_required' ||
    value === 'runtime_safety_blocked' ||
    value === 'not_found_or_disabled' ||
    value === 'unknown'
  );
}

function isSafeCommercialDisplayText(value: string): boolean {
  return value.trim().length > 0 && value.length <= 160 && !unsafeCommercialDisplayTextPattern.test(value);
}

function isSafeAdminDisplayText(value: string): boolean {
  return value.trim().length > 0 && value.length <= 500 && !hasUnsafeAdminReadValue(value);
}

function isAdminMcpServerSubmission(value: unknown): value is AdminMcpServerSubmission {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerId === 'string' &&
    isNullableString(value.mcpServerId) &&
    typeof value.createdByUserId === 'string' &&
    isNullableString(value.updatedByUserId) &&
    isNullableString(value.submittedByUserId) &&
    isNullableString(value.reviewedByUserId) &&
    isAdminMcpServerSubmissionStatus(value.status) &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isNullableString(value.description) &&
    isNullableString(value.categorySlug) &&
    typeof value.authBoundary === 'string' &&
    isNullableString(value.reviewComment) &&
    Array.isArray(value.endpoints) &&
    value.endpoints.every(isAdminMcpEndpointSubmission) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.submittedAt) &&
    isNullableString(value.reviewedAt)
  );
}

function isAdminMcpEndpointSubmission(value: unknown): value is AdminMcpEndpointSubmission {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.environment === 'string' &&
    typeof value.endpointHost === 'string' &&
    typeof value.endpointPath === 'string' &&
    typeof value.transport === 'string' &&
    typeof value.authType === 'string' &&
    typeof value.hasAuthConfigRef === 'boolean' &&
    typeof value.hasAuthMetadata === 'boolean' &&
    typeof value.hasAuthSecret === 'boolean' &&
    typeof value.status === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isAdminMcpServerSubmissionStatus(value: unknown): value is AdminMcpServerSubmissionStatus {
  return (
    value === 'draft' ||
    value === 'submitted' ||
    value === 'changes_requested' ||
    value === 'approved' ||
    value === 'rejected'
  );
}

function isAdminRuntimeSafetyControlsResponse(
  value: unknown,
): value is AdminRuntimeSafetyControlsResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    Array.isArray(value.killSwitches) &&
    value.killSwitches.every(isAdminRuntimeSafetyKillSwitch) &&
    Array.isArray(value.rateLimitPolicies) &&
    value.rateLimitPolicies.every(isAdminRuntimeSafetyRateLimitPolicy) &&
    !hasUnsafeAdminReadValue(value)
  );
}

function isAdminRuntimeSafetyKillSwitchMutationResponse(
  value: unknown,
): value is AdminRuntimeSafetyKillSwitchMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminRuntimeSafetyKillSwitch(value.killSwitch) &&
    !hasUnsafeAdminReadValue(value)
  );
}

function isAdminRuntimeSafetyRateLimitPolicyMutationResponse(
  value: unknown,
): value is AdminRuntimeSafetyRateLimitPolicyMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminRuntimeSafetyRateLimitPolicy(value.rateLimitPolicy) &&
    !hasUnsafeAdminReadValue(value)
  );
}

function isAdminRuntimeSafetyKillSwitch(value: unknown): value is AdminRuntimeSafetyKillSwitch {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    isAdminRuntimeSafetyKillSwitchScope(value.scope) &&
    isPineEnvironment(value.environment) &&
    typeof value.providerSlug === 'string' &&
    isNullableString(value.mcpServerSlug) &&
    isNullableString(value.endpointId) &&
    isNullableString(value.toolWireName) &&
    typeof value.active === 'boolean' &&
    isOptionalString(value.createdAt) &&
    (value.deactivatedAt === null || isOptionalString(value.deactivatedAt))
  );
}

function isAdminRuntimeSafetyRateLimitPolicy(
  value: unknown,
): value is AdminRuntimeSafetyRateLimitPolicy {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    isPineEnvironment(value.environment) &&
    isAdminRuntimeSafetyRiskClass(value.riskClass) &&
    isAdminRuntimeSafetyRateLimitScopeKind(value.scopeKind) &&
    isNullableString(value.providerSlug) &&
    isNullableString(value.mcpServerSlug) &&
    isNullableString(value.endpointId) &&
    isNullableString(value.toolWireName) &&
    typeof value.limit === 'number' &&
    Number.isInteger(value.limit) &&
    value.limit > 0 &&
    typeof value.windowSeconds === 'number' &&
    Number.isInteger(value.windowSeconds) &&
    value.windowSeconds > 0 &&
    typeof value.active === 'boolean' &&
    isOptionalString(value.createdAt) &&
    isOptionalString(value.updatedAt)
  );
}

function isPineEnvironment(value: unknown): value is string {
  return value === 'local' || value === 'dev' || value === 'uat' || value === 'prod';
}

function isAdminRuntimeSafetyKillSwitchScope(
  value: unknown,
): value is AdminRuntimeSafetyKillSwitchScope {
  return value === 'provider' || value === 'mcp_server' || value === 'endpoint' || value === 'tool';
}

function isAdminRuntimeSafetyRiskClass(value: unknown): value is AdminRuntimeSafetyRiskClass {
  return (
    value === 'low' ||
    value === 'medium' ||
    value === 'high' ||
    value === 'restricted' ||
    value === 'unknown'
  );
}

function isAdminRuntimeSafetyRateLimitScopeKind(
  value: unknown,
): value is AdminRuntimeSafetyRateLimitScopeKind {
  return (
    value === 'user' ||
    value === 'user_provider' ||
    value === 'user_provider_mcp' ||
    value === 'user_provider_mcp_endpoint' ||
    value === 'user_provider_mcp_tool'
  );
}

function isAdminProvidersResponse(value: unknown): value is AdminProvidersResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.providers) &&
    value.providers.every(isAdminProviderSummary)
  );
}

function isAdminProviderSummary(value: unknown): value is AdminProviderSummary {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    isNullableString(value.description) &&
    typeof value.status === 'string' &&
    typeof value.mcpServerCount === 'number' &&
    typeof value.activeMcpServerCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.endpointEnvironmentCount === 'number'
  );
}

function isAdminMcpServersResponse(value: unknown): value is AdminMcpServersResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.mcpServers) &&
    value.mcpServers.every(isAdminMcpServerSummary)
  );
}

function isAdminMcpEndpointsResponse(value: unknown): value is AdminMcpEndpointsResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    Array.isArray(value.endpoints) &&
    value.endpoints.every(isAdminMcpEndpointSummary)
  );
}

function isAdminMcpToolsResponse(value: unknown): value is AdminMcpToolsResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    Array.isArray(value.tools) &&
    value.tools.every(isAdminMcpToolSummary)
  );
}

function isAdminMcpServerSummary(value: unknown): value is AdminMcpServerSummary {
  return (
    isJsonObject(value) &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isNullableString(value.description) &&
    isNullableString(value.categorySlug) &&
    typeof value.authBoundary === 'string' &&
    typeof value.status === 'string' &&
    typeof value.endpointCount === 'number' &&
    typeof value.activeEndpointCount === 'number' &&
    typeof value.toolCount === 'number' &&
    typeof value.highRiskToolCount === 'number' &&
    typeof value.restrictedToolCount === 'number'
  );
}

function isAdminProviderMutationResponse(value: unknown): value is AdminProviderMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminProviderDetails(value.provider)
  );
}

function isAdminMcpServerMutationResponse(value: unknown): value is AdminMcpServerMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminMcpServerDetails(value.mcpServer)
  );
}

function isAdminMcpEndpointMutationResponse(
  value: unknown,
): value is AdminMcpEndpointMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminMcpEndpointSummary(value.endpoint)
  );
}

function isAdminToolDiscoveryResponse(value: unknown): value is AdminToolDiscoveryResponse {
  return isAdminMcpToolsResponse(value);
}

function isAdminMcpToolMutationResponse(value: unknown): value is AdminMcpToolMutationResponse {
  return (
    isSafeAdminMutationResponse(value) && isJsonObject(value) && isAdminMcpToolSummary(value.tool)
  );
}

function isAdminProviderStatusMutationResponse(
  value: unknown,
): value is AdminProviderStatusMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminProviderStatusMutationResult(value.provider)
  );
}

function isAdminMcpServerStatusMutationResponse(
  value: unknown,
): value is AdminMcpServerStatusMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminMcpServerStatusMutationResult(value.mcpServer)
  );
}

function isAdminMcpEndpointStatusMutationResponse(
  value: unknown,
): value is AdminMcpEndpointStatusMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminMcpEndpointStatusMutationResult(value.endpoint)
  );
}

function isAdminMcpToolStatusMutationResponse(
  value: unknown,
): value is AdminMcpToolStatusMutationResponse {
  return (
    isSafeAdminMutationResponse(value) &&
    isJsonObject(value) &&
    isAdminMcpToolStatusMutationResult(value.tool)
  );
}

function hasAdminStatusMutationFields(value: unknown): value is AdminStatusMutationFields {
  return (
    isJsonObject(value) &&
    typeof value.previousStatus === 'string' &&
    typeof value.newStatus === 'string'
  );
}

function isAdminProviderStatusMutationResult(
  value: unknown,
): value is AdminProviderStatusMutationResult {
  return isAdminProviderDetails(value) && hasAdminStatusMutationFields(value);
}

function isAdminMcpServerStatusMutationResult(
  value: unknown,
): value is AdminMcpServerStatusMutationResult {
  return isAdminMcpServerDetails(value) && hasAdminStatusMutationFields(value);
}

function isAdminMcpEndpointStatusMutationResult(
  value: unknown,
): value is AdminMcpEndpointStatusMutationResult {
  return isAdminMcpEndpointSummary(value) && hasAdminStatusMutationFields(value);
}

function isAdminMcpToolStatusMutationResult(
  value: unknown,
): value is AdminMcpToolStatusMutationResult {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.wireName === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.riskLevel === 'string' &&
    typeof value.defaultPermission === 'string' &&
    typeof value.defaultVisibility === 'string' &&
    typeof value.status === 'string' &&
    hasAdminStatusMutationFields(value)
  );
}

function isAdminProviderDetails(value: unknown): value is AdminProviderDetails {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    isNullableString(value.description) &&
    typeof value.status === 'string'
  );
}

function isAdminMcpServerDetails(value: unknown): value is AdminMcpServerDetails {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isNullableString(value.description) &&
    isNullableString(value.categorySlug) &&
    typeof value.authBoundary === 'string' &&
    typeof value.status === 'string'
  );
}

function isAdminMcpEndpointSummary(value: unknown): value is AdminMcpEndpointSummary {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.environment === 'string' &&
    typeof value.endpointHost === 'string' &&
    typeof value.endpointPath === 'string' &&
    typeof value.transport === 'string' &&
    typeof value.authType === 'string' &&
    typeof value.hasAuthConfigRef === 'boolean' &&
    typeof value.status === 'string'
  );
}

function isAdminMcpToolSummary(value: unknown): value is AdminMcpToolSummary {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.wireName === 'string' &&
    typeof value.displayName === 'string' &&
    isNullableString(value.description) &&
    isJsonObject(value.inputSchema) &&
    !hasUnsafeToolSchemaValue(value.inputSchema) &&
    isJsonObject(value.outputSchema) &&
    !hasUnsafeToolSchemaValue(value.outputSchema) &&
    isStringArray(value.requiredScopes) &&
    typeof value.riskLevel === 'string' &&
    typeof value.defaultPermission === 'string' &&
    typeof value.defaultVisibility === 'string' &&
    typeof value.status === 'string' &&
    isNullableString(value.discoveredAt)
  );
}

function isAdminMarketplaceListing(value: unknown): value is AdminMarketplaceListing {
  return (
    isJsonObject(value) &&
    typeof value.id === 'string' &&
    typeof value.providerId === 'string' &&
    typeof value.providerSlug === 'string' &&
    typeof value.providerDisplayName === 'string' &&
    typeof value.mcpServerId === 'string' &&
    typeof value.mcpServerSlug === 'string' &&
    typeof value.mcpServerDisplayName === 'string' &&
    isAdminMarketplaceListingStatus(value.status) &&
    typeof value.title === 'string' &&
    typeof value.slug === 'string' &&
    typeof value.shortDescription === 'string' &&
    typeof value.longDescription === 'string' &&
    isStringArray(value.categorySlugs) &&
    isStringArray(value.tags) &&
    isStringArray(value.targetEnvironments) &&
    isNullableString(value.documentationUrl) &&
    isNullableString(value.supportUrl) &&
    isNullableString(value.termsUrl) &&
    isNullableString(value.privacyUrl) &&
    isNullableString(value.logoAssetRef) &&
    isStringArray(value.screenshotAssetRefs) &&
    typeof value.securityReviewRequired === 'boolean' &&
    typeof value.createdByUserId === 'string' &&
    isNullableString(value.updatedByUserId) &&
    isNullableString(value.submittedByUserId) &&
    isNullableString(value.reviewedByUserId) &&
    isNullableString(value.publishedByUserId) &&
    isNullableString(value.unpublishedByUserId) &&
    isNullableString(value.reviewSummary) &&
    isNullableString(value.changeRequestSummary) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.submittedAt) &&
    isNullableString(value.reviewedAt) &&
    isNullableString(value.publishedAt) &&
    isNullableString(value.unpublishedAt)
  );
}

function isAdminMarketplaceListingPublishEligibility(
  value: unknown,
): value is AdminMarketplaceListingPublishEligibility {
  return (
    isJsonObject(value) &&
    typeof value.listingId === 'string' &&
    typeof value.eligible === 'boolean' &&
    isStringArray(value.reasons) &&
    typeof value.requiresSecurityAdmin === 'boolean' &&
    isStringArray(value.activeEndpointEnvironments)
  );
}

function isAdminMarketplaceListingStatus(value: unknown): value is AdminMarketplaceListingStatus {
  return (
    value === 'draft' ||
    value === 'submitted' ||
    value === 'changes_requested' ||
    value === 'approved' ||
    value === 'published' ||
    value === 'unpublished' ||
    value === 'rejected'
  );
}

function isSafeAdminMutationResponse(value: unknown): boolean {
  return !hasUnsafeAdminResponseKey(value);
}

function hasUnsafeCommercialResponseValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeCommercialResponseValue);
  }

  if (typeof value === 'string') {
    return hasUnsafeCommercialStringValue(value);
  }

  if (!isJsonObject(value)) {
    return false;
  }

  return Object.entries(value).some(
    ([key, nestedValue]) =>
      isUnsafeCommercialResponseKey(key) ||
      (!isSafeCommercialIdentifierKey(key) && hasUnsafeCommercialResponseValue(nestedValue)),
  );
}

function isSafeCommercialIdentifierKey(key: string): boolean {
  const compactKey = key.replace(/[^a-z0-9]/giu, '').toLowerCase();
  return compactKey === 'id' || compactKey === 'providerid' || compactKey === 'reportid';
}

function hasUnsafeCommercialStringValue(value: string): boolean {
  return (
    unsafeCommercialStringValuePattern.test(value) ||
    unsafeCommercialEmailLikeValuePattern.test(value) ||
    unsafeCommercialUpiLikeValuePattern.test(value) ||
    unsafeCommercialPhoneLikeValuePattern.test(value)
  );
}

function containsCommercialCardLikeDigits(value: string): boolean {
  const digitRuns = value.match(/\d(?:[\s.-]*\d){12,18}/gu) ?? [];
  return digitRuns.some((run) => {
    const digits = run.replace(/\D/gu, '');
    return digits.length >= 13 && digits.length <= 19;
  });
}

function isUnsafeCommercialResponseKey(key: string): boolean {
  if (
    key === 'containsUserLevelData' ||
    key === 'containsRawPayloads' ||
    key === 'containsSecrets' ||
    key === 'containsPaymentCredentials' ||
    key === 'billingAccountRef' ||
    key === 'billingContactRef' ||
    key === 'providerId'
  ) {
    return false;
  }

  const compactKey = key.replace(/[^a-z0-9]/giu, '').toLowerCase();
  return (
    compactKey.includes('token') ||
    compactKey.includes('secret') ||
    compactKey.includes('password') ||
    compactKey.includes('cookie') ||
    compactKey.includes('authorization') ||
    compactKey.includes('authcode') ||
    compactKey.includes('apikey') ||
    compactKey.includes('jwt') ||
    compactKey.includes('bearer') ||
    compactKey.includes('clientassertion') ||
    compactKey.includes('credential') ||
    compactKey.includes('authconfigref') ||
    compactKey.includes('endpointurl') ||
    compactKey.includes('providerresponse') ||
    compactKey.includes('toolarguments') ||
    compactKey === 'userid' ||
    compactKey.endsWith('userid') ||
    compactKey.startsWith('raw') ||
    compactKey.endsWith('payload') ||
    compactKey.includes('paymentcredential')
  );
}

function hasUnsafeAdminResponseKey(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeAdminResponseKey);
  }

  if (!isJsonObject(value)) {
    return false;
  }

  return Object.entries(value).some(
    ([key, nestedValue]) =>
      isUnsafeAdminResponseKey(key) || hasUnsafeAdminResponseKey(nestedValue),
  );
}

function isUnsafeAdminResponseKey(key: string): boolean {
  if (key === 'hasAuthConfigRef') {
    return false;
  }

  if (unsafeAdminResponseKeys.has(key)) {
    return true;
  }

  const compactKey = key.replace(/[^a-z0-9]/giu, '').toLowerCase();

  return (
    compactKey.includes('token') ||
    compactKey.includes('secret') ||
    compactKey.includes('password') ||
    compactKey.includes('cookie') ||
    compactKey.includes('authorization') ||
    compactKey.includes('authcode') ||
    compactKey.includes('apikey') ||
    compactKey.includes('jwt') ||
    compactKey.includes('bearer') ||
    compactKey.includes('clientassertion') ||
    compactKey.includes('credential') ||
    compactKey.includes('authconfigref') ||
    compactKey.includes('providerendpointurl') ||
    compactKey.endsWith('endpointurl') ||
    compactKey.includes('providerresponse') ||
    compactKey.includes('rawpolicy') ||
    compactKey.startsWith('raw') ||
    compactKey.endsWith('payload')
  );
}

function hasUnsafeAdminReadValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeAdminReadValue);
  }

  if (typeof value === 'string') {
    return (
      tokenLikeValuePattern.test(value) ||
      urlLikeValuePattern.test(value) ||
      rawUuidValuePattern.test(value)
    );
  }

  if (!isJsonObject(value)) {
    return false;
  }

  return Object.entries(value).some(
    ([key, nestedValue]) =>
      unsafeAuditMetadataKeyPattern.test(key) || hasUnsafeAdminReadValue(nestedValue),
  );
}

function hasUnsafeToolSchemaValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeToolSchemaValue);
  }

  if (typeof value === 'string') {
    return tokenLikeValuePattern.test(value);
  }

  if (!isJsonObject(value)) {
    return false;
  }

  return Object.entries(value).some(
    ([key, nestedValue]) => unsafeToolSchemaKeys.has(key) || hasUnsafeToolSchemaValue(nestedValue),
  );
}

function toSafeAdminMcpServerSubmissionsResponse(
  response: AdminMcpServerSubmissionsResponse,
): AdminMcpServerSubmissionsResponse {
  return {
    submissions: response.submissions.map(toSafeAdminMcpServerSubmission),
  };
}

function toSafeAdminMcpServerSubmissionMutationResponse(
  response: AdminMcpServerSubmissionMutationResponse,
): AdminMcpServerSubmissionMutationResponse {
  return {
    submission: toSafeAdminMcpServerSubmission(response.submission),
  };
}

function toSafeAdminMcpEndpointValidationRunsResponse(
  response: AdminMcpEndpointValidationRunsResponse,
): AdminMcpEndpointValidationRunsResponse {
  return {
    validationRuns: response.validationRuns.map(toSafeAdminMcpEndpointValidationRun),
  };
}

function toSafeAdminMcpToolPreviewRunsResponse(
  response: AdminMcpToolPreviewRunsResponse,
): AdminMcpToolPreviewRunsResponse {
  return {
    previewRuns: response.previewRuns.map(toSafeAdminMcpToolPreviewRun),
  };
}

function toSafeAdminMcpToolPreviewImportResponse(
  response: AdminMcpToolPreviewImportResponse,
): AdminMcpToolPreviewImportResponse {
  return {
    previewRun: toSafeAdminMcpToolPreviewRun(response.previewRun),
    tools: response.tools.map(toSafeAdminMcpToolSummary),
  };
}

function toSafeAdminSubmissionReviewQueueResponse(
  response: AdminSubmissionReviewQueueResponse,
): AdminSubmissionReviewQueueResponse {
  return {
    reviews: response.reviews.map(toSafeAdminSubmissionReviewQueueItem),
  };
}

function toSafeAdminSubmissionReviewDetailResponse(
  response: AdminSubmissionReviewDetailResponse,
): AdminSubmissionReviewDetailResponse {
  return {
    review: {
      item: toSafeAdminSubmissionReviewQueueItem(response.review.item),
      checklist:
        response.review.checklist === null
          ? null
          : toSafeAdminSubmissionReviewChecklist(response.review.checklist),
      validationSummary: { status: response.review.validationSummary.status },
      toolPreviewSummary: { status: response.review.toolPreviewSummary.status },
      events: response.review.events.map(toSafeAdminSubmissionReviewEvent),
    },
  };
}

function toSafeAdminSubmissionReviewCommentResponse(
  response: AdminSubmissionReviewCommentResponse,
): AdminSubmissionReviewCommentResponse {
  return { event: toSafeAdminSubmissionReviewEvent(response.event) };
}

function toSafeAdminSubmissionReviewChecklistResponse(
  response: AdminSubmissionReviewChecklistResponse,
): AdminSubmissionReviewChecklistResponse {
  return { checklist: toSafeAdminSubmissionReviewChecklist(response.checklist) };
}

function toSafeAdminSubmissionReviewDecisionResponse(
  response: AdminSubmissionReviewDecisionResponse,
): AdminSubmissionReviewDecisionResponse {
  const submission: AdminSubmissionReviewDecisionSubmission = {
    id: response.submission.id,
    status: response.submission.status,
    ...(response.submission.reviewComment === undefined
      ? {}
      : { reviewComment: response.submission.reviewComment }),
  };

  return {
    submission,
    event: toSafeAdminSubmissionReviewEvent(response.event),
  };
}

function toSafeAdminMarketplaceListingsResponse(
  response: AdminMarketplaceListingsResponse,
): AdminMarketplaceListingsResponse {
  return { listings: response.listings.map(toSafeAdminMarketplaceListing) };
}

function toSafeAdminMarketplaceListingDetailResponse(
  response: AdminMarketplaceListingDetailResponse,
): AdminMarketplaceListingDetailResponse {
  return {
    listing: toSafeAdminMarketplaceListing(response.listing),
    publishEligibility:
      response.publishEligibility === null
        ? null
        : {
            listingId: response.publishEligibility.listingId,
            eligible: response.publishEligibility.eligible,
            reasons: [...response.publishEligibility.reasons],
            requiresSecurityAdmin: response.publishEligibility.requiresSecurityAdmin,
            activeEndpointEnvironments: [...response.publishEligibility.activeEndpointEnvironments],
          },
  };
}

function toSafeAdminMarketplaceListingMutationResponse(
  response: AdminMarketplaceListingMutationResponse,
): AdminMarketplaceListingMutationResponse {
  return { listing: toSafeAdminMarketplaceListing(response.listing) };
}

function toSafeAdminMarketplaceVerificationBadgeListResponse(
  response: AdminMarketplaceVerificationBadgeListResponse,
): AdminMarketplaceVerificationBadgeListResponse {
  return {
    badges: response.badges.map(toSafeAdminMarketplaceVerificationBadge),
    catalog: response.catalog.map((entry) => ({
      key: entry.key,
      label: entry.label,
      description: entry.description,
      sensitivity: entry.sensitivity,
      eligibleListingStatuses: [...entry.eligibleListingStatuses],
      allowedEnvironments: [...entry.allowedEnvironments],
    })),
  };
}

function toSafeAdminMarketplaceVerificationBadgeMutationResponse(
  response: AdminMarketplaceVerificationBadgeMutationResponse,
): AdminMarketplaceVerificationBadgeMutationResponse {
  return { badge: toSafeAdminMarketplaceVerificationBadge(response.badge) };
}

function toSafeAdminMarketplaceVerificationBadge(
  badge: AdminMarketplaceVerificationBadge,
): AdminMarketplaceVerificationBadge {
  return {
    id: badge.id,
    listingId: badge.listingId,
    badgeKey: badge.badgeKey,
    label: badge.label,
    environment: badge.environment,
    evidenceSummary: badge.evidenceSummary,
    status: badge.status,
    grantedByUserId: badge.grantedByUserId,
    revokedByUserId: badge.revokedByUserId,
    grantedAt: badge.grantedAt,
    revokedAt: badge.revokedAt,
    updatedAt: badge.updatedAt,
  };
}

function toSafeAdminMarketplaceListing(listing: AdminMarketplaceListing): AdminMarketplaceListing {
  return {
    id: listing.id,
    providerId: listing.providerId,
    providerSlug: listing.providerSlug,
    providerDisplayName: listing.providerDisplayName,
    mcpServerId: listing.mcpServerId,
    mcpServerSlug: listing.mcpServerSlug,
    mcpServerDisplayName: listing.mcpServerDisplayName,
    status: listing.status,
    title: listing.title,
    slug: listing.slug,
    shortDescription: listing.shortDescription,
    longDescription: listing.longDescription,
    categorySlugs: [...listing.categorySlugs],
    tags: [...listing.tags],
    targetEnvironments: [...listing.targetEnvironments],
    documentationUrl: toSafeMarketplaceListingUrl(listing.documentationUrl),
    supportUrl: toSafeMarketplaceListingUrl(listing.supportUrl),
    termsUrl: toSafeMarketplaceListingUrl(listing.termsUrl),
    privacyUrl: toSafeMarketplaceListingUrl(listing.privacyUrl),
    logoAssetRef: toSafeMarketplaceListingAssetRef(listing.logoAssetRef),
    screenshotAssetRefs: listing.screenshotAssetRefs.filter(
      (assetRef) => !hasUnsafeMarketplaceAssetRef(assetRef),
    ),
    securityReviewRequired: listing.securityReviewRequired,
    createdByUserId: listing.createdByUserId,
    updatedByUserId: listing.updatedByUserId,
    submittedByUserId: listing.submittedByUserId,
    reviewedByUserId: listing.reviewedByUserId,
    publishedByUserId: listing.publishedByUserId,
    unpublishedByUserId: listing.unpublishedByUserId,
    reviewSummary: listing.reviewSummary,
    changeRequestSummary: listing.changeRequestSummary,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
    submittedAt: listing.submittedAt,
    reviewedAt: listing.reviewedAt,
    publishedAt: listing.publishedAt,
    unpublishedAt: listing.unpublishedAt,
  };
}

function toSafeMarketplaceListingUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  try {
    const parsed = new URL(value);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      hasUnsafeMarketplaceUrlMaterial(parsed)
    ) {
      return null;
    }
  } catch {
    return null;
  }

  return value;
}

function toSafeMarketplaceListingAssetRef(value: string | null): string | null {
  if (value === null || hasUnsafeMarketplaceAssetRef(value)) {
    return null;
  }

  return value;
}

function hasUnsafeMarketplaceUrlMaterial(parsed: URL): boolean {
  return (
    isMcpEndpointLikeMarketplaceUrl(parsed) ||
    recursivelyDecodedMarketplaceValues(parsed.hostname).some((decoded) =>
      hasSensitiveMarketplaceMaterial(
        decoded,
        sensitiveMarketplaceUrlMaterialPattern,
        compactSensitiveMarketplaceUrlMaterialPattern,
      ),
    ) ||
    [parsed.pathname, parsed.search, parsed.hash].some((component) =>
      recursivelyDecodedMarketplaceValues(component).some((decoded) =>
        hasSensitiveMarketplaceMaterial(
          decoded,
          sensitiveMarketplaceUrlMaterialPattern,
          compactSensitiveMarketplaceUrlMaterialPattern,
        ) ||
        hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(decoded),
      ),
    )
  );
}

function hasSensitiveMarketplaceMaterial(
  value: string,
  sensitivePattern: RegExp,
  compactSensitivePattern: RegExp,
): boolean {
  return (
    sensitivePattern.test(value) ||
    compactSensitivePattern.test(toCompactMarketplaceSensitiveScanValue(value))
  );
}

function toCompactMarketplaceSensitiveScanValue(value: string): string {
  return value.replace(/%[0-9a-z]{0,2}/giu, '').replace(/[^a-z0-9]+/giu, '');
}

function hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(value: string): boolean {
  if (
    relativeMcpEndpointLikeMarketplaceMaterialPattern.test(value) ||
    hasDotRelativeMcpEndpointLikeMarketplaceParameterValue(value)
  ) {
    return true;
  }

  return Array.from(value.matchAll(endpointLikeMarketplaceUrlMaterialPattern)).some((match) => {
    const candidate = match[1] ?? match[0];
    try {
      return isMcpEndpointLikeMarketplaceUrl(parseMarketplaceUrlReference(candidate));
    } catch {
      return false;
    }
  });
}

function hasDotRelativeMcpEndpointLikeMarketplaceParameterValue(value: string): boolean {
  return value
    .split(/[?&#;]/u)
    .some((part) => {
      const equalsIndex = part.indexOf('=');
      if (equalsIndex < 0) {
        return false;
      }

      const parameterValue = part.slice(equalsIndex + 1);
      if (!parameterValue.startsWith('./') && !parameterValue.startsWith('../')) {
        return false;
      }

      return normalizeMarketplaceRelativePathSegments(parameterValue).includes('mcp');
    });
}

function normalizeMarketplaceRelativePathSegments(value: string): readonly string[] {
  const segments: string[] = [];

  for (const segment of value.toLowerCase().split('/')) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  return segments;
}

function parseMarketplaceUrlReference(value: string): URL {
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return new URL(value);
  }

  if (value.startsWith('//')) {
    return new URL(`https:${value}`);
  }

  return new URL(`https://${value}`);
}

function isMcpEndpointLikeMarketplaceUrl(parsed: URL): boolean {
  const hostLabels = parsed.hostname.toLowerCase().split('.');
  if (hostLabels.some((label) => label.includes('mcp'))) {
    return true;
  }

  if (
    parsed.pathname.split('/').some((segment) =>
      recursivelyDecodedMarketplaceValues(segment).some((decoded) =>
        decoded.toLowerCase().split('/').some((part) => part === 'mcp'),
      ),
    )
  ) {
    return true;
  }

  if (hostLabels.some((label) => label === 'docs' || label === 'support')) {
    return false;
  }

  return parsed.pathname.split('/').some((segment) =>
    recursivelyDecodedMarketplaceValues(segment).some((decoded) =>
      decoded.toLowerCase().split('/').some((part) => part.includes('mcp')),
    ),
  );
}

function hasUnsafeMarketplaceAssetRef(value: string): boolean {
  return recursivelyDecodedMarketplaceValues(value).some(
    (decoded) =>
      !safeMarketplaceAssetRefPattern.test(decoded) ||
      urlLikeMarketplaceAssetPattern.test(decoded) ||
      hasMcpEndpointLikeMarketplaceUrlInDecodedComponent(decoded) ||
      hasSensitiveMarketplaceMaterial(
        decoded,
        sensitiveMarketplaceAssetMaterialPattern,
        compactSensitiveMarketplaceAssetMaterialPattern,
      ),
  );
}

function recursivelyDecodedMarketplaceValues(value: string): readonly string[] {
  const values = [value];
  let current = value;

  for (let pass = 0; pass < 5; pass += 1) {
    const decoded = decodeMarketplaceComponentOnce(current);
    if (decoded === current) {
      break;
    }
    values.push(decoded);
    current = decoded;
  }

  return values;
}

function decodeMarketplaceComponentOnce(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value.replace(/%([0-9a-f]{2})/giu, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
  }
}

function toSafeAdminSubmissionReviewQueueItem(
  item: AdminSubmissionReviewQueueItem,
): AdminSubmissionReviewQueueItem {
  return {
    resourceType: item.resourceType,
    resourceId: item.resourceId,
    providerId: item.providerId,
    providerSlug: item.providerSlug,
    title: item.title,
    status: item.status,
    riskSummary: item.riskSummary,
    validationStatus: item.validationStatus,
    toolPreviewStatus: item.toolPreviewStatus,
    securityReviewStatus: item.securityReviewStatus,
    lastActivityAt: item.lastActivityAt,
  };
}

function toSafeAdminSubmissionReviewChecklist(
  checklist: AdminSubmissionReviewChecklist,
): AdminSubmissionReviewChecklist {
  return {
    id: checklist.id,
    resourceType: checklist.resourceType,
    resourceId: checklist.resourceId,
    providerId: checklist.providerId,
    securityReviewStatus: checklist.securityReviewStatus,
    validationReviewStatus: checklist.validationReviewStatus,
    toolPreviewReviewStatus: checklist.toolPreviewReviewStatus,
    riskReviewStatus: checklist.riskReviewStatus,
    productionGateStatus: checklist.productionGateStatus,
    safeSummary: checklist.safeSummary,
    updatedByUserId: checklist.updatedByUserId,
    createdAt: checklist.createdAt,
    updatedAt: checklist.updatedAt,
  };
}

function toSafeAdminSubmissionReviewEvent(
  event: AdminSubmissionReviewEvent,
): AdminSubmissionReviewEvent {
  return {
    id: event.id,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    providerId: event.providerId,
    actorUserId: event.actorUserId,
    eventType: event.eventType,
    decision: event.decision,
    visibility: event.visibility,
    safeMessage: event.safeMessage,
    safeReasonCode: event.safeReasonCode,
    metadata: toSafeJsonObject(event.metadata),
    requestId: event.requestId,
    createdAt: event.createdAt,
  };
}

function toSafeAdminMcpToolPreviewRun(run: AdminMcpToolPreviewRun): AdminMcpToolPreviewRun {
  return {
    id: run.id,
    serverSubmissionId: run.serverSubmissionId,
    endpointSubmissionId: run.endpointSubmissionId,
    validationRunId: run.validationRunId,
    providerId: run.providerId,
    requestedByUserId: run.requestedByUserId,
    requestId: run.requestId,
    status: run.status,
    environment: run.environment,
    safeFailureCode: run.safeFailureCode,
    safeFailureMessage: run.safeFailureMessage,
    toolCount: run.toolCount,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    completedAt: run.completedAt,
    importedAt: run.importedAt,
    importedByUserId: run.importedByUserId,
    items: run.items.map((item) => ({
      id: item.id,
      previewRunId: item.previewRunId,
      nativeName: item.nativeName,
      wireName: item.wireName,
      displayName: item.displayName,
      description: item.description,
      inputSchema: toSafeJsonObject(item.inputSchema),
      outputSchema: toSafeJsonObject(item.outputSchema),
      schemaFingerprint: item.schemaFingerprint,
      maskingStatus: item.maskingStatus,
      safeWarnings: item.safeWarnings,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      suggestion:
        item.suggestion === null
          ? null
          : {
              id: item.suggestion.id,
              previewItemId: item.suggestion.previewItemId,
              suggestedDisplayName: item.suggestion.suggestedDisplayName,
              suggestedDescription: item.suggestion.suggestedDescription,
              suggestedCategorySlug: item.suggestion.suggestedCategorySlug,
              suggestedRiskLevel: item.suggestion.suggestedRiskLevel,
              suggestedDefaultPermission: item.suggestion.suggestedDefaultPermission,
              developerNotes: null,
              updatedByUserId: item.suggestion.updatedByUserId,
              createdAt: item.suggestion.createdAt,
              updatedAt: item.suggestion.updatedAt,
            },
    })),
  };
}

function toSafeAdminMcpToolSummary(tool: AdminMcpToolSummary): AdminMcpToolSummary {
  return {
    id: tool.id,
    providerSlug: tool.providerSlug,
    mcpServerSlug: tool.mcpServerSlug,
    name: tool.name,
    wireName: tool.wireName,
    displayName: tool.displayName,
    description: tool.description,
    inputSchema: toSafeJsonObject(tool.inputSchema),
    outputSchema: toSafeJsonObject(tool.outputSchema),
    requiredScopes: tool.requiredScopes,
    riskLevel: tool.riskLevel,
    defaultPermission: tool.defaultPermission,
    defaultVisibility: tool.defaultVisibility,
    status: tool.status,
    discoveredAt: tool.discoveredAt,
  };
}

function toSafeAdminMcpEndpointValidationRun(
  run: AdminMcpEndpointValidationRun,
): AdminMcpEndpointValidationRun {
  return {
    id: run.id,
    serverSubmissionId: run.serverSubmissionId,
    endpointSubmissionId: run.endpointSubmissionId,
    providerId: run.providerId,
    requestedByUserId: run.requestedByUserId,
    requestId: run.requestId,
    queueJobId: run.queueJobId,
    status: run.status,
    environment: run.environment,
    transport: run.transport,
    authType: run.authType,
    endpointHost: run.endpointHost,
    endpointPath: run.endpointPath,
    safeSummary: run.safeSummary,
    safeFailureCode: run.safeFailureCode,
    safeFailureMessage: run.safeFailureMessage,
    attemptCount: run.attemptCount,
    durationMs: run.durationMs,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    checks: run.checks.map((check) => ({
      id: check.id,
      validationRunId: check.validationRunId,
      checkType: check.checkType,
      status: check.status,
      safeCode: check.safeCode,
      safeMessage: check.safeMessage,
      httpStatus: check.httpStatus,
      retryable: check.retryable,
      durationMs: check.durationMs,
      safeMetadata: toSafeJsonObject(check.safeMetadata),
      createdAt: check.createdAt,
      updatedAt: check.updatedAt,
    })),
  };
}

function toSafeJsonObject(value: JsonObject): JsonObject {
  return Object.fromEntries(
    Object.entries(value).filter(([key, nestedValue]) => {
      if (unsafeAuditMetadataKeyPattern.test(key)) {
        return false;
      }
      if (hasUnsafeAdminReadValue(nestedValue)) {
        return false;
      }
      return true;
    }),
  );
}

function toSafeAdminProviderSubmissionsResponse(
  response: AdminProviderSubmissionsResponse,
): AdminProviderSubmissionsResponse {
  return {
    submissions: response.submissions.map((submission) => ({
      id: submission.id,
      providerId: submission.providerId,
      createdByUserId: submission.createdByUserId,
      updatedByUserId: submission.updatedByUserId,
      submittedByUserId: submission.submittedByUserId,
      reviewedByUserId: submission.reviewedByUserId,
      status: submission.status,
      providerSlug: submission.providerSlug,
      providerDisplayName: submission.providerDisplayName,
      description: submission.description,
      supportEmail: submission.supportEmail,
      supportUrl: submission.supportUrl,
      businessWebsiteUrl: submission.businessWebsiteUrl,
      documentationUrl: submission.documentationUrl,
      categorySlug: submission.categorySlug,
      businessMetadata: toSafeJsonObject(submission.businessMetadata),
      reviewComment: submission.reviewComment,
      createdAt: submission.createdAt,
      updatedAt: submission.updatedAt,
      submittedAt: submission.submittedAt,
      reviewedAt: submission.reviewedAt,
    })),
  };
}

function toSafeAdminCommercialProfilesResponse(
  response: AdminCommercialProfilesResponse,
): AdminCommercialProfilesResponse {
  return {
    profiles: response.profiles.map(toSafeAdminCommercialProfile),
  };
}

function toSafeAdminCommercialProfileResponse(
  response: AdminCommercialProfileResponse,
): AdminCommercialProfileResponse {
  return {
    profile: toSafeAdminCommercialProfile(response.profile),
  };
}

function toSafeAdminCommercialUsageReportResponse(
  response: AdminCommercialUsageReportResponse,
): AdminCommercialUsageReportResponse {
  return {
    report: {
      id: response.report.id,
      providerId: response.report.providerId,
      environment: response.report.environment,
      periodStart: response.report.periodStart,
      periodEnd: response.report.periodEnd,
      reportKind: response.report.reportKind,
      format: response.report.format,
      artifact: toSafeAdminCommercialUsageReportArtifact(response.report.artifact),
      generatedAt: response.report.generatedAt,
      createdAt: response.report.createdAt,
    },
  };
}

function toSafeAdminCommercialProfile(profile: AdminCommercialProfile): AdminCommercialProfile {
  return {
    id: profile.id,
    providerId: profile.providerId,
    environment: profile.environment,
    planKey: profile.planKey,
    commercialStatus: profile.commercialStatus,
    billingAccountRef: profile.billingAccountRef,
    billingContactRef: profile.billingContactRef,
    effectiveFrom: profile.effectiveFrom,
    effectiveUntil: profile.effectiveUntil,
    safeNotes: profile.safeNotes,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

function toSafeAdminCommercialUsageReportArtifact(
  artifact: AdminCommercialUsageReportArtifact,
): AdminCommercialUsageReportArtifact {
  return {
    containsUserLevelData: artifact.containsUserLevelData,
    containsRawPayloads: artifact.containsRawPayloads,
    containsSecrets: artifact.containsSecrets,
    containsPaymentCredentials: artifact.containsPaymentCredentials,
    ...(artifact.provider === undefined
      ? {}
      : {
          provider: {
            id: artifact.provider.id,
            slug: artifact.provider.slug,
            displayName: artifact.provider.displayName,
          },
        }),
    ...(artifact.environment === undefined ? {} : { environment: artifact.environment }),
    ...(artifact.generatedAt === undefined ? {} : { generatedAt: artifact.generatedAt }),
    ...(artifact.window === undefined
      ? {}
      : {
          window: {
            from: artifact.window.from,
            to: artifact.window.to,
            bucket: artifact.window.bucket,
            retentionDays: artifact.window.retentionDays,
          },
        }),
    ...(artifact.privacy === undefined
      ? {}
      : {
          privacy: {
            smallCountThreshold: artifact.privacy.smallCountThreshold,
            suppressed: artifact.privacy.suppressed,
          },
        }),
    ...(artifact.freshness === undefined
      ? {}
      : {
          freshness: {
            lastEventAt: artifact.freshness.lastEventAt,
            stalenessSeconds: artifact.freshness.stalenessSeconds,
          },
        }),
    totals: { ...artifact.totals },
    ...(artifact.latencyBands === undefined ? {} : { latencyBands: { ...artifact.latencyBands } }),
    ...(artifact.denialReasons === undefined
      ? {}
      : {
          denialReasons: artifact.denialReasons.map((reason) => ({
            category: reason.category,
            count: reason.count,
            suppressed: reason.suppressed,
          })),
        }),
    ...(artifact.buckets === undefined
      ? {}
      : {
          buckets: artifact.buckets.map((bucket) => ({
            start: bucket.start,
            end: bucket.end,
            ...(bucket.suppressed === undefined ? {} : { suppressed: bucket.suppressed }),
            toolCallCount: bucket.toolCallCount,
            ...optionalCommercialCount('allowedCount', bucket.allowedCount),
            ...optionalCommercialCount('deniedCount', bucket.deniedCount),
            ...optionalCommercialCount('errorCount', bucket.errorCount),
            ...optionalCommercialCount(
              'confirmationRequiredCount',
              bucket.confirmationRequiredCount,
            ),
            ...optionalCommercialCount('reconnectRequiredCount', bucket.reconnectRequiredCount),
            ...optionalCommercialCount('listingViewCount', bucket.listingViewCount),
            ...optionalCommercialCount('connectStartCount', bucket.connectStartCount),
            ...optionalCommercialCount('validationPassCount', bucket.validationPassCount),
            ...optionalCommercialCount('validationFailCount', bucket.validationFailCount),
          })),
        }),
    ...(artifact.validationHealth === undefined
      ? {}
      : {
          validationHealth: {
            latestStatus: artifact.validationHealth.latestStatus,
            passedCount: artifact.validationHealth.passedCount,
            failedCount: artifact.validationHealth.failedCount,
            suppressed: artifact.validationHealth.suppressed,
            lastRunAt: artifact.validationHealth.lastRunAt,
          },
        }),
  };
}

function optionalCommercialCount<Key extends keyof AdminCommercialUsageReportCounts>(
  key: Key,
  value: AdminCommercialUsageReportCounts[Key] | undefined,
): Partial<Pick<AdminCommercialUsageReportCounts, Key>> {
  return value === undefined ? {} : ({ [key]: value } as Pick<AdminCommercialUsageReportCounts, Key>);
}

function toSafeAdminOrganizationMarketplacePolicyTemplatesResponse(
  response: AdminOrganizationMarketplacePolicyTemplatesResponse,
): AdminOrganizationMarketplacePolicyTemplatesResponse {
  return {
    templates: response.templates.map((template) => ({
      key: template.key,
      name: template.name,
      summary: template.summary,
      defaultListingAvailability: template.defaultListingAvailability,
      ...optionalAdminPolicyField('status', template.status),
      ...optionalAdminPolicyField('allowedCategorySlugs', template.allowedCategorySlugs),
      ...optionalAdminPolicyField('blockedCategorySlugs', template.blockedCategorySlugs),
      ...optionalAdminPolicyField('allowedProviderSlugs', template.allowedProviderSlugs),
      ...optionalAdminPolicyField('blockedProviderSlugs', template.blockedProviderSlugs),
      ...optionalAdminPolicyField('allowedMcpServerRefs', template.allowedMcpServerRefs),
      ...optionalAdminPolicyField('blockedMcpServerRefs', template.blockedMcpServerRefs),
      ...optionalAdminPolicyField('allowedRiskClasses', template.allowedRiskClasses),
      ...optionalAdminPolicyField('blockedRiskClasses', template.blockedRiskClasses),
    })),
  };
}

function optionalAdminPolicyField<Key extends keyof AdminOrganizationMarketplacePolicyTemplate>(
  key: Key,
  value: AdminOrganizationMarketplacePolicyTemplate[Key] | undefined,
): Partial<Pick<AdminOrganizationMarketplacePolicyTemplate, Key>> {
  return value === undefined ? {} : { [key]: value } as Pick<AdminOrganizationMarketplacePolicyTemplate, Key>;
}

function toSafeAdminOrganizationMarketplacePolicyMutationResponse(
  response: AdminOrganizationMarketplacePolicyMutationResponse,
): AdminOrganizationMarketplacePolicyMutationResponse {
  return {
    ...toSafeAdminOrganizationMarketplacePolicyResponse(response),
    updateSummary: { status: response.updateSummary.status },
  };
}

function toSafeAdminOrganizationMarketplacePolicyResponse(
  response: AdminOrganizationMarketplacePolicyResponse,
): AdminOrganizationMarketplacePolicyResponse {
  return {
    organization: {
      id: response.organization.id,
      slug: response.organization.slug,
      displayName: response.organization.displayName,
      status: response.organization.status,
    },
    environment: response.environment,
    policy:
      response.policy === null
        ? null
        : {
            id: response.policy.id,
            organizationId: response.policy.organizationId,
            environment: response.policy.environment,
            status: response.policy.status,
            templateKey: response.policy.templateKey,
            defaultListingAvailability: response.policy.defaultListingAvailability,
            allowedCategorySlugs: response.policy.allowedCategorySlugs,
            blockedCategorySlugs: response.policy.blockedCategorySlugs,
            allowedProviderSlugs: response.policy.allowedProviderSlugs,
            blockedProviderSlugs: response.policy.blockedProviderSlugs,
            allowedMcpServerRefs: response.policy.allowedMcpServerRefs,
            blockedMcpServerRefs: response.policy.blockedMcpServerRefs,
            allowedRiskClasses: response.policy.allowedRiskClasses,
            blockedRiskClasses: response.policy.blockedRiskClasses,
            safeSummary: response.policy.safeSummary,
            createdAt: response.policy.createdAt,
            updatedAt: response.policy.updatedAt,
          },
  };
}

function toSafeAdminMcpServerSubmission(
  submission: AdminMcpServerSubmission,
): AdminMcpServerSubmission {
  return {
    id: submission.id,
    providerId: submission.providerId,
    mcpServerId: submission.mcpServerId,
    createdByUserId: submission.createdByUserId,
    updatedByUserId: submission.updatedByUserId,
    submittedByUserId: submission.submittedByUserId,
    reviewedByUserId: submission.reviewedByUserId,
    status: submission.status,
    providerSlug: submission.providerSlug,
    mcpServerSlug: submission.mcpServerSlug,
    mcpServerDisplayName: submission.mcpServerDisplayName,
    description: submission.description,
    categorySlug: submission.categorySlug,
    authBoundary: submission.authBoundary,
    reviewComment: submission.reviewComment,
    endpoints: submission.endpoints.map((endpoint) => ({
      id: endpoint.id,
      environment: endpoint.environment,
      endpointHost: endpoint.endpointHost,
      endpointPath: endpoint.endpointPath,
      transport: endpoint.transport,
      authType: endpoint.authType,
      hasAuthConfigRef: endpoint.hasAuthConfigRef,
      hasAuthMetadata: endpoint.hasAuthMetadata,
      hasAuthSecret: endpoint.hasAuthSecret,
      status: endpoint.status,
      createdAt: endpoint.createdAt,
      updatedAt: endpoint.updatedAt,
    })),
    createdAt: submission.createdAt,
    updatedAt: submission.updatedAt,
    submittedAt: submission.submittedAt,
    reviewedAt: submission.reviewedAt,
  };
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isOptionalNonNegativeInteger(value: unknown): value is number | undefined {
  return value === undefined || isNonNegativeInteger(value);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isOptionalBoolean(value: unknown): value is boolean | undefined {
  return value === undefined || typeof value === 'boolean';
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isMarketplaceBadgeEnvironment(
  value: unknown,
): value is AdminMarketplaceVerificationBadge['environment'] {
  return value === 'local' || value === 'dev' || value === 'uat' || value === 'prod';
}

function isSafeMarketplaceBadgeKey(value: unknown): value is MarketplaceVerificationBadgeKey {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(marketplaceVerificationBadgeLabels, value)
  );
}

function isValidBadgeEnvironment(
  key: MarketplaceVerificationBadgeKey,
  environment: AdminMarketplaceVerificationBadge['environment'],
): boolean {
  return key !== 'production_ready' || environment === 'prod';
}

function isSafeMarketplaceBadgeText(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    trimmed.length <= 240 &&
    !unsafeMarketplaceBadgeTextPattern.test(trimmed)
  );
}

function isMaskedActorId(value: unknown): value is string {
  return typeof value === 'string' && /^user_[a-f0-9]{12}$/u.test(value);
}
