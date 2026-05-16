import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericDeveloperApiErrorMessage =
  'Pine Connect could not load developer portal data. Please try again.';

const safeDeveloperApiErrorMessages = new Set([
  'Sign in to access Pine Connect developer onboarding.',
  'Your Pine Connect account cannot access developer onboarding.',
  'Your Pine Connect account cannot manage that provider submission.',
  'Your Pine Connect account cannot manage that MCP server submission.',
  'Pine Connect could not find that provider submission.',
  'Pine Connect could not find that MCP server submission.',
  'Pine Connect could not verify developer access. Try again shortly.',
  'Pine Connect could not verify provider submission access. Try again shortly.',
  'Pine Connect could not verify MCP server submission access. Try again shortly.',
  'Pine Connect could not verify your session. Try again shortly.',
  'Provider submission input is invalid.',
  'MCP server submission input is invalid.',
  'Your Pine Connect account cannot validate that MCP endpoint submission.',
  'Pine Connect could not find that MCP endpoint submission.',
  'Pine Connect could not process endpoint validation. Try again shortly.',
  'Your Pine Connect account cannot preview that MCP endpoint submission.',
  'Pine Connect could not preview MCP tools. Try again shortly.',
  'MCP tool preview input is invalid.',
  'MCP tool preview suggestion input is invalid.',
  'Your Pine Connect account cannot access developer review feedback.',
  'Pine Connect could not find developer review feedback for that resource.',
  'Marketplace listing input is invalid.',
  'Your Pine Connect account cannot manage that marketplace listing.',
  'Pine Connect could not find that marketplace listing.',
  'Marketplace listing cannot transition from its current status.',
  'Pine Connect could not verify marketplace listing access. Try again shortly.',
  'Provider analytics input is invalid.',
  'Provider analytics can only be requested for the current API environment.',
  'Provider analytics report export is disabled for this environment.',
  'Your Pine Connect account cannot access provider analytics for that provider.',
  'Pine Connect could not load provider analytics. Try again shortly.',
]);

const developerDeniedReasons = new Set([
  'provider_developer_role_required',
  'active_provider_membership_required',
  'provider_membership_required',
  'editable_submission_required',
  'validatable_endpoint_required',
  'previewable_endpoint_required',
  'fresh_passed_validation_required',
  'preview_item_not_owned_or_editable',
  'review_feedback_not_found_or_not_owned',
  'marketplace_listing_not_owned',
  'marketplace_listing_provider_membership_required',
  'marketplace_listing_conflict',
  'invalid_state_transition',
  'provider_analytics_export_disabled',
  'provider_analytics_environment_mismatch',
]);

const marketplaceVerificationBadgeLabels = {
  identity_verified: 'Identity verified',
  oauth_verified: 'OAuth verified',
  security_reviewed: 'Security reviewed',
  production_ready: 'Production ready',
  data_handling_reviewed: 'Data handling reviewed',
} as const;
const marketplaceEnvironmentLabels = {
  local: 'Local',
  dev: 'Development',
  uat: 'UAT',
  prod: 'Production',
} as const;
const unsafeMarketplaceBadgeTextPattern =
  /(?:https?:\/\/|www\.|^\/\/|bearer\s+[a-z0-9._~+/=-]{8,}|(?:access|refresh|id)?[_\s-]?token|auth(?:orization)?[_\s-]?code|\bcode\b|\bstate\b|\bcookie\b|\bsession\b|\bpassword\b|\bsecret\b|api[_\s-]?key|client[_\s-]?assertion|provider[_\s-]?(?:payload|response)|raw[_\s-]?(?:response|payload|body|evidence|material)|provider-auth-config)/iu;

type JsonObject = Record<string, unknown>;
type MarketplaceVerificationBadgeKey = keyof typeof marketplaceVerificationBadgeLabels;
type SanitizedDeveloperReviewMetadataObject = {
  [key: string]: SanitizedDeveloperReviewMetadataValue;
};
type SanitizedDeveloperReviewMetadataValue =
  | string
  | number
  | boolean
  | null
  | readonly SanitizedDeveloperReviewMetadataValue[]
  | SanitizedDeveloperReviewMetadataObject;

const unsafeDeveloperReviewMetadataKeyPattern =
  /token|secret|password|cookie|authorization|auth[\s_-]?code|\bcode\b|api[\s_-]?key|jwt|bearer|client[\s_-]?assertion|credentials?|state|endpointurl|providerresponse|raw.*(?:schema|body)|auth.*metadata/iu;
const unsafeDeveloperReviewMetadataValuePattern =
  /(bearer\s+[a-z0-9._~+/-]+|token=|secret=|api[_-]?key|https?:\/\/)/iu;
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
const maskedProviderAnalyticsProviderIdPattern = /^provider_[a-f0-9]{12}$/u;
const providerAnalyticsUtcDateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;
const unsafeProviderAnalyticsStringPattern =
  /(bearer\s+[a-z0-9._~+/=-]{16,}|gh[pousr]_[a-z0-9_]{16,}|sk_(?:live|test)_[a-z0-9_]{16,}|eyj[a-z0-9_-]{16,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}|[a-z0-9+/_=-]{32,}|https?:\/\/|provider-auth-config:|auth[_-]?config|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b(?:req|request)[._-]?[a-z0-9][a-z0-9._-]{2,}\b)/iu;

/** Provider developer membership returned by the developer session API. */
export interface DeveloperProviderMembership {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: 'developer' | 'owner';
  readonly status: 'active' | 'inactive';
}

/** Current authenticated developer user returned by the developer session API. */
export interface DeveloperSessionUser {
  readonly id?: string;
  readonly email?: string;
  readonly displayName?: string;
  readonly roles: readonly string[];
}

/** Developer portal capabilities resolved server-side. */
export interface DeveloperSessionCapabilities {
  readonly canAccessDeveloperPortal: boolean;
  readonly canManageProviderSubmissions: boolean;
  readonly reason: string;
}

/** Safe developer session response consumed by the web portal. */
export interface DeveloperSessionResponse {
  readonly authenticated: true;
  readonly user: DeveloperSessionUser;
  readonly capabilities: DeveloperSessionCapabilities;
  readonly memberships: readonly DeveloperProviderMembership[];
}

/** Provider submission lifecycle states shown in the developer portal. */
export type ProviderSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/** Safe provider submission DTO returned by developer APIs. */
export interface ProviderSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: ProviderSubmissionStatus;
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

/** API response wrapper for developer-owned provider submissions. */
export interface ProviderSubmissionsResponse {
  readonly submissions: readonly ProviderSubmission[];
}

/** API response wrapper for provider submission mutations. */
export interface ProviderSubmissionMutationResponse {
  readonly submission: ProviderSubmission;
}

/** Developer provider submission create/update payload. */
export interface ProviderSubmissionDraftInput {
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
}

/** Developer provider submission create payload. */
export interface CreateProviderSubmissionDraftInput extends ProviderSubmissionDraftInput {
  readonly providerId: string;
}

/** MCP server submission lifecycle states shown in the developer portal. */
export type McpServerSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/** Registry object status for endpoint submission rows. */
export type McpEndpointSubmissionStatus = 'draft' | 'active' | 'disabled' | 'archived';

/** Environment targeted by an MCP endpoint submission. */
export type McpEndpointEnvironment = 'local' | 'dev' | 'uat' | 'prod';

/** MCP transport selected for an endpoint submission. */
export type McpEndpointTransport = 'streamable_http' | 'sse';

/** Auth type selected for an MCP endpoint submission. */
export type McpEndpointAuthType = 'none' | 'oauth2';

/** Auth ownership boundary selected for an MCP server submission. */
export type McpSubmissionAuthBoundary = 'provider' | 'mcp_server';

/** Safe endpoint submission DTO returned by developer APIs. */
export interface McpEndpointSubmission {
  readonly id: string;
  readonly environment: McpEndpointEnvironment;
  readonly endpointHost: string;
  readonly endpointPath: string;
  readonly transport: McpEndpointTransport;
  readonly authType: McpEndpointAuthType;
  readonly hasAuthConfigRef: boolean;
  readonly hasAuthMetadata: boolean;
  readonly hasAuthSecret: boolean;
  readonly status: McpEndpointSubmissionStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe MCP server submission DTO returned by developer APIs. */
export interface McpServerSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly mcpServerId: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: McpServerSubmissionStatus;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: McpSubmissionAuthBoundary;
  readonly reviewComment: string | null;
  readonly endpoints: readonly McpEndpointSubmission[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/** API response wrapper for developer-owned MCP server submissions. */
export interface McpServerSubmissionsResponse {
  readonly submissions: readonly McpServerSubmission[];
}

/** API response wrapper for MCP server submission mutations. */
export interface McpServerSubmissionMutationResponse {
  readonly submission: McpServerSubmission;
}

/** Marketplace listing lifecycle states shown in the developer portal. */
export type DeveloperMarketplaceListingStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'published'
  | 'unpublished'
  | 'rejected';

/** Safe marketplace listing DTO returned by developer APIs. */
export interface DeveloperMarketplaceListing {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly status: DeveloperMarketplaceListingStatus;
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

/** API response wrapper for developer-owned marketplace listings. */
export interface DeveloperMarketplaceListingsResponse {
  readonly listings: readonly DeveloperMarketplaceListing[];
}

/** API response wrapper for developer marketplace listing mutations. */
export interface DeveloperMarketplaceListingMutationResponse {
  readonly listing: DeveloperMarketplaceListing;
}

/** Developer marketplace listing create/update payload. */
export interface DeveloperMarketplaceListingDraftInput {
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
}

/** Developer marketplace listing create payload. */
export interface CreateDeveloperMarketplaceListingDraftInput extends DeveloperMarketplaceListingDraftInput {
  readonly providerId: string;
  readonly mcpServerId: string;
}

/** Optional filters accepted by the developer marketplace listing list API. */
export interface DeveloperMarketplaceListingFilters {
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly status?: DeveloperMarketplaceListingStatus;
}

/** Developer-visible marketplace verification badge status. */
export interface DeveloperMarketplaceBadge {
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly label: string;
  readonly description: string;
  readonly environment: McpEndpointEnvironment;
  readonly environmentLabel: string;
  readonly status: 'active' | 'missing' | 'blocked';
  readonly evidenceSummary: string | null;
  readonly grantedAt: string | null;
  readonly guidance: string;
  readonly blockedReason: 'listing_status_not_eligible' | 'environment_not_eligible' | null;
}

/** Code-owned marketplace verification badge catalog entry. */
export interface DeveloperMarketplaceBadgeCatalogEntry {
  readonly key: MarketplaceVerificationBadgeKey;
  readonly label: string;
  readonly description: string;
  readonly sensitivity: 'standard' | 'security_sensitive';
  readonly eligibleListingStatuses: readonly DeveloperMarketplaceListingStatus[];
  readonly allowedEnvironments: readonly McpEndpointEnvironment[];
}

/** API response wrapper for developer-owned marketplace badge status. */
export interface DeveloperMarketplaceBadgeListResponse {
  readonly badges: readonly DeveloperMarketplaceBadge[];
  readonly catalog: readonly DeveloperMarketplaceBadgeCatalogEntry[];
}

/** Endpoint validation run lifecycle states shown in the developer portal. */
export type McpEndpointValidationRunStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'cancelled';

/** Endpoint validation check type returned by validation APIs. */
export type McpEndpointValidationCheckType =
  | 'reachability'
  | 'mcp_initialize'
  | 'mcp_tools_list'
  | 'oauth_metadata';

/** Endpoint validation check lifecycle states shown in validation history. */
export type McpEndpointValidationCheckStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'skipped';

/** Safe endpoint validation check DTO returned by developer APIs. */
export interface McpEndpointValidationCheck {
  readonly id: string;
  readonly validationRunId: string;
  readonly checkType: McpEndpointValidationCheckType;
  readonly status: McpEndpointValidationCheckStatus;
  readonly safeCode: string | null;
  readonly safeMessage: string | null;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly durationMs: number | null;
  readonly safeMetadata: JsonObject;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe endpoint validation run DTO returned by developer APIs. */
export interface McpEndpointValidationRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly queueJobId: string | null;
  readonly status: McpEndpointValidationRunStatus;
  readonly environment: McpEndpointEnvironment;
  readonly transport: McpEndpointTransport;
  readonly authType: McpEndpointAuthType;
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
  readonly checks: readonly McpEndpointValidationCheck[];
}

/** API response wrapper for developer-owned endpoint validation history. */
export interface McpEndpointValidationRunsResponse {
  readonly validationRuns: readonly McpEndpointValidationRun[];
}

/** API response wrapper for a newly queued endpoint validation request. */
export interface McpEndpointValidationMutationResponse {
  readonly validationRun: McpEndpointValidationRun;
  readonly queueJobId: string;
}

/** Safe MCP tool preview run lifecycle states shown in the developer portal. */
export type McpToolPreviewRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'blocked'
  | 'imported';

/** Safe MCP tool preview masking status returned by preview APIs. */
export type McpToolPreviewMaskingStatus = 'clean' | 'masked' | 'rejected';

/** Advisory developer risk suggestion values. */
export type McpToolPreviewSuggestedRiskLevel = 'low' | 'medium' | 'high' | 'restricted' | 'unknown';

/** Advisory developer default permission suggestion values. */
export type McpToolPreviewSuggestedDefaultPermission = 'deny' | 'allow_after_connection';

/** Advisory developer suggestion returned for one preview item. */
export interface McpToolPreviewSuggestion {
  readonly id: string;
  readonly previewItemId: string;
  readonly suggestedDisplayName: string | null;
  readonly suggestedDescription: string | null;
  readonly suggestedCategorySlug: string | null;
  readonly suggestedRiskLevel: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes: string | null;
  readonly updatedByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Safe sanitized preview item returned to provider developers. */
export interface McpToolPreviewItem {
  readonly id: string;
  readonly previewRunId: string;
  readonly nativeName: string;
  readonly wireName: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly inputSchema: JsonObject;
  readonly outputSchema: JsonObject;
  readonly schemaFingerprint: string;
  readonly maskingStatus: McpToolPreviewMaskingStatus;
  readonly safeWarnings: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly suggestion: McpToolPreviewSuggestion | null;
}

/** Safe MCP tools/list preview evidence returned to provider developers. */
export interface McpToolPreviewRun {
  readonly id: string;
  readonly serverSubmissionId: string;
  readonly endpointSubmissionId: string;
  readonly validationRunId: string | null;
  readonly providerId: string;
  readonly requestedByUserId: string | null;
  readonly requestId: string;
  readonly status: McpToolPreviewRunStatus;
  readonly environment: McpEndpointEnvironment;
  readonly safeFailureCode: string | null;
  readonly safeFailureMessage: string | null;
  readonly toolCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  readonly importedAt: string | null;
  readonly importedByUserId: string | null;
  readonly items: readonly McpToolPreviewItem[];
}

/** API response wrapper for safe MCP tool preview evidence. */
export interface McpToolPreviewRunsResponse {
  readonly previewRuns: readonly McpToolPreviewRun[];
}

/** API response wrapper for a requested safe MCP tool preview run. */
export interface McpToolPreviewMutationResponse {
  readonly previewRun: McpToolPreviewRun;
}

/** API response wrapper for an advisory preview item suggestion update. */
export interface McpToolPreviewSuggestionMutationResponse {
  readonly suggestion: McpToolPreviewSuggestion;
}

/** Developer advisory preview item suggestion payload. */
export interface McpToolPreviewSuggestionInput {
  readonly suggestedDisplayName?: string | null;
  readonly suggestedDescription?: string | null;
  readonly suggestedCategorySlug?: string | null;
  readonly suggestedRiskLevel?: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggestedDefaultPermission?: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developerNotes?: string | null;
}

/** Submission review resource types visible to provider developers. */
export type DeveloperReviewFeedbackResourceType = 'provider_submission' | 'mcp_server_submission';

/** Safe developer-visible submission review queue item. */
export interface DeveloperReviewFeedbackQueueItem {
  readonly resourceType: DeveloperReviewFeedbackResourceType;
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

/** Safe developer-visible submission review checklist. */
export interface DeveloperReviewFeedbackChecklist {
  readonly id: string;
  readonly resourceType: DeveloperReviewFeedbackResourceType;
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

/** Safe developer-visible submission review event. */
export interface DeveloperReviewFeedbackEvent {
  readonly id: string;
  readonly resourceType: DeveloperReviewFeedbackResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: 'allow' | 'deny' | 'none';
  readonly visibility: 'developer_visible';
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
  readonly createdAt: string;
}

/** Safe developer-visible validation and tool preview summary evidence. */
export interface DeveloperReviewFeedbackEvidenceSummary {
  readonly status: string;
}

/** Safe review feedback detail returned to provider developers. */
export interface DeveloperReviewFeedbackDetail {
  readonly item: DeveloperReviewFeedbackQueueItem;
  readonly checklist: DeveloperReviewFeedbackChecklist | null;
  readonly validationSummary: DeveloperReviewFeedbackEvidenceSummary;
  readonly toolPreviewSummary: DeveloperReviewFeedbackEvidenceSummary;
  readonly events: readonly DeveloperReviewFeedbackEvent[];
}

/** API response wrapper for developer-visible review feedback queue. */
export interface DeveloperReviewFeedbackListResponse {
  readonly reviews: readonly DeveloperReviewFeedbackDetail[];
}

/** API response wrapper for one developer-visible review feedback detail. */
export interface DeveloperReviewFeedbackDetailResponse {
  readonly review: DeveloperReviewFeedbackDetail;
}

/** Runtime environment accepted by provider analytics APIs. */
export type ProviderAnalyticsEnvironment = 'local' | 'dev' | 'uat' | 'prod';

/** Time bucket accepted by provider analytics APIs. */
export type ProviderAnalyticsBucket = 'hour' | 'day';

/** Optional filters accepted by provider analytics APIs. */
export interface ProviderAnalyticsFilters {
  readonly environment?: ProviderAnalyticsEnvironment;
  readonly from?: string;
  readonly to?: string;
  readonly bucket?: ProviderAnalyticsBucket;
}

/** Safe provider identity returned by provider analytics APIs. */
export interface ProviderAnalyticsProvider {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
}

/** Bounded aggregate window returned by provider analytics APIs. */
export interface ProviderAnalyticsWindow {
  readonly from: string;
  readonly to: string;
  readonly bucket: ProviderAnalyticsBucket;
  readonly retentionDays: number;
}

/** Freshness metadata returned by provider analytics APIs. */
export interface ProviderAnalyticsFreshness {
  readonly lastEventAt: string | null;
  readonly stalenessSeconds: number;
}

/** Privacy metadata returned by provider analytics APIs. */
export interface ProviderAnalyticsPrivacy {
  readonly smallCountThreshold: number;
  readonly suppressed: boolean;
}

/** Top-level aggregate counts returned by provider analytics APIs. */
export interface ProviderAnalyticsTotals {
  readonly toolCallCount: number;
  readonly allowedCount: number;
  readonly deniedCount: number;
  readonly errorCount: number;
  readonly confirmationRequiredCount: number;
  readonly reconnectRequiredCount: number;
  readonly listingViewCount: number;
  readonly connectStartCount: number;
  readonly validationPassCount: number;
  readonly validationFailCount: number;
  readonly suppressed?: boolean;
}

/** Latency band aggregate counts returned by provider analytics APIs. */
export interface ProviderAnalyticsLatencyBands {
  readonly under250Ms: number;
  readonly under1000Ms: number;
  readonly under5000Ms: number;
  readonly over5000Ms: number;
  readonly unknown: number;
  readonly suppressed?: boolean;
}

/** Safe denial reason aggregate returned by provider analytics APIs. */
export interface ProviderAnalyticsDenialReason {
  readonly category:
    | 'permission_denied'
    | 'policy_denied'
    | 'confirmation_required'
    | 'reconnect_required'
    | 'rate_limited'
    | 'runtime_safety_blocked'
    | 'provider_unavailable'
    | 'not_found_or_disabled'
    | 'unknown';
  readonly count: number;
  readonly suppressed: boolean;
}

/** Bucketed aggregate row returned by provider analytics APIs. */
export interface ProviderAnalyticsBucketRow {
  readonly start: string;
  readonly end: string;
  readonly toolCallCount: number;
  readonly allowedCount: number;
  readonly deniedCount: number;
  readonly errorCount: number;
  readonly confirmationRequiredCount: number;
  readonly reconnectRequiredCount: number;
  readonly listingViewCount: number;
  readonly connectStartCount: number;
  readonly suppressed: boolean;
}

/** Safe validation health aggregate returned by provider analytics APIs. */
export interface ProviderAnalyticsValidationHealth {
  readonly latestStatus: 'passed' | 'failed' | 'running' | 'pending' | 'not_run' | 'unknown';
  readonly passedCount: number;
  readonly failedCount: number;
  readonly suppressed: boolean;
  readonly lastRunAt: string | null;
}

/** Safe provider analytics summary response. */
export interface ProviderAnalyticsSummary {
  readonly provider: ProviderAnalyticsProvider;
  readonly environment: ProviderAnalyticsEnvironment;
  readonly window: ProviderAnalyticsWindow;
  readonly generatedAt: string;
  readonly freshness: ProviderAnalyticsFreshness;
  readonly privacy: ProviderAnalyticsPrivacy;
  readonly totals: ProviderAnalyticsTotals;
  readonly latencyBands: ProviderAnalyticsLatencyBands;
  readonly denialReasons: readonly ProviderAnalyticsDenialReason[];
  readonly buckets: readonly ProviderAnalyticsBucketRow[];
  readonly validationHealth: ProviderAnalyticsValidationHealth;
}

/** Safe report metadata returned by provider analytics report APIs. */
export interface ProviderAnalyticsReportMetadata {
  readonly kind: 'provider_analytics_summary';
  readonly format: 'json';
  readonly generatedBy: 'provider_developer';
  readonly containsUserLevelData: false;
  readonly containsRawPayloads: false;
  readonly containsSecrets: false;
}

/** Safe provider analytics report response. */
export interface ProviderAnalyticsReport extends ProviderAnalyticsSummary {
  readonly report: ProviderAnalyticsReportMetadata;
}

interface RawDeveloperReviewFeedbackEvent extends Omit<
  DeveloperReviewFeedbackEvent,
  'metadata' | 'visibility'
> {
  readonly visibility: string;
  readonly metadata: JsonObject;
}

interface RawDeveloperReviewFeedbackDetail extends Omit<DeveloperReviewFeedbackDetail, 'events'> {
  readonly events: readonly RawDeveloperReviewFeedbackEvent[];
}

interface RawDeveloperReviewFeedbackListResponse {
  readonly reviews: readonly RawDeveloperReviewFeedbackDetail[];
}

interface RawDeveloperReviewFeedbackDetailResponse {
  readonly review: RawDeveloperReviewFeedbackDetail;
}

/** Developer MCP endpoint submission create/update payload. */
export interface McpEndpointSubmissionDraftInput {
  readonly environment: McpEndpointEnvironment;
  readonly endpointUrl: string;
  readonly transport: McpEndpointTransport;
  readonly authType: McpEndpointAuthType;
  readonly authConfigRef: string | null;
  readonly authMetadata: JsonObject;
  readonly authSecret: string | null;
  readonly status: McpEndpointSubmissionStatus;
}

/** Developer MCP server submission create/update payload. */
export interface McpServerSubmissionDraftInput {
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: McpSubmissionAuthBoundary;
  readonly endpoints: readonly McpEndpointSubmissionDraftInput[];
}

/** Developer MCP server submission create payload. */
export interface CreateMcpServerSubmissionDraftInput extends McpServerSubmissionDraftInput {
  readonly providerId: string;
}

/**
 * Error thrown for non-OK developer API responses after sensitive fields have
 * been discarded.
 */
export class DeveloperApiError extends Error {
  readonly statusCode: number;
  readonly userMessage: string;
  readonly reason?: string;

  constructor(input: {
    readonly statusCode: number;
    readonly userMessage: string;
    readonly reason?: string;
  }) {
    super(input.userMessage);
    this.name = 'DeveloperApiError';
    this.statusCode = input.statusCode;
    this.userMessage = input.userMessage;
    if (input.reason !== undefined) this.reason = input.reason;
  }
}

/**
 * Returns the safe user-facing developer API message for UI error states.
 */
export function getDeveloperApiErrorMessage(error: unknown): string {
  if (error instanceof DeveloperApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericDeveloperApiErrorMessage;
}

/** Reads the current developer session and active provider memberships. */
export async function getDeveloperSession(): Promise<DeveloperSessionResponse> {
  const body = await fetchJson('/developer/session');
  return toDeveloperSessionResponse(body);
}

/** Lists provider submission drafts and review history owned by this developer. */
export async function listProviderSubmissions(): Promise<ProviderSubmissionsResponse> {
  const body = await fetchJson('/developer/provider-submissions');
  return toProviderSubmissionsResponse(body);
}

/** Creates a new provider submission draft for an active provider membership. */
export async function createProviderSubmissionDraft(
  input: CreateProviderSubmissionDraftInput,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson('/developer/provider-submissions', jsonMutationInit('POST', input));
  return toProviderSubmissionMutationResponse(body);
}

/** Updates a developer-owned editable provider submission draft. */
export async function updateProviderSubmissionDraft(
  submissionId: string,
  input: ProviderSubmissionDraftInput,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/provider-submissions/${encodeURIComponent(submissionId)}`,
    jsonMutationInit('PATCH', input),
  );
  return toProviderSubmissionMutationResponse(body);
}

/** Submits a developer-owned provider submission draft for Pine review. */
export async function submitProviderSubmissionDraft(
  submissionId: string,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/provider-submissions/${encodeURIComponent(submissionId)}/submit`,
    { method: 'POST' },
  );
  return toProviderSubmissionMutationResponse(body);
}

/** Lists MCP server submission drafts and review history owned by this developer. */
export async function listMcpServerSubmissions(): Promise<McpServerSubmissionsResponse> {
  const body = await fetchJson('/developer/mcp-server-submissions');
  return toMcpServerSubmissionsResponse(body);
}

/** Creates a new MCP server submission draft for an active provider membership. */
export async function createMcpServerSubmissionDraft(
  input: CreateMcpServerSubmissionDraftInput,
): Promise<McpServerSubmissionMutationResponse> {
  const body = await fetchJson(
    '/developer/mcp-server-submissions',
    jsonMutationInit('POST', input),
  );
  return toMcpServerSubmissionMutationResponse(body);
}

/** Updates a developer-owned editable MCP server submission draft. */
export async function updateMcpServerSubmissionDraft(
  submissionId: string,
  input: McpServerSubmissionDraftInput,
): Promise<McpServerSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(submissionId)}`,
    jsonMutationInit('PATCH', input),
  );
  return toMcpServerSubmissionMutationResponse(body);
}

/** Submits a developer-owned MCP server submission draft for Pine review. */
export async function submitMcpServerSubmissionDraft(
  submissionId: string,
): Promise<McpServerSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(submissionId)}/submit`,
    { method: 'POST' },
  );
  return toMcpServerSubmissionMutationResponse(body);
}

/** Lists marketplace listing drafts and review history owned by this developer. */
export async function listDeveloperMarketplaceListings(
  filters: DeveloperMarketplaceListingFilters = {},
): Promise<DeveloperMarketplaceListingsResponse> {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'providerSlug', filters.providerSlug);
  appendOptionalSearchParam(params, 'mcpServerSlug', filters.mcpServerSlug);
  appendOptionalSearchParam(params, 'status', filters.status);
  const query = params.toString();
  const body = await fetchJson(
    `/developer/marketplace-listings${query.length === 0 ? '' : `?${query}`}`,
  );
  return toDeveloperMarketplaceListingsResponse(body);
}

/** Lists Pine-reviewed badge status for a developer-owned marketplace listing. */
export async function listDeveloperMarketplaceListingBadges(
  listingId: string,
): Promise<DeveloperMarketplaceBadgeListResponse> {
  const body = await fetchJson(
    `/developer/marketplace-listings/${encodeURIComponent(listingId)}/badges`,
  );
  return toDeveloperMarketplaceBadgeListResponse(body);
}

/** Creates a developer-owned marketplace listing draft. */
export async function createDeveloperMarketplaceListingDraft(
  input: CreateDeveloperMarketplaceListingDraftInput,
): Promise<DeveloperMarketplaceListingMutationResponse> {
  const body = await fetchJson('/developer/marketplace-listings', jsonMutationInit('POST', input));
  return toDeveloperMarketplaceListingMutationResponse(body);
}

/** Updates a developer-owned editable marketplace listing draft. */
export async function updateDeveloperMarketplaceListingDraft(
  listingId: string,
  input: Partial<DeveloperMarketplaceListingDraftInput>,
): Promise<DeveloperMarketplaceListingMutationResponse> {
  const body = await fetchJson(
    `/developer/marketplace-listings/${encodeURIComponent(listingId)}`,
    jsonMutationInit('PATCH', input),
  );
  return toDeveloperMarketplaceListingMutationResponse(body);
}

/** Submits a developer-owned marketplace listing draft for Pine review. */
export async function submitDeveloperMarketplaceListingDraft(
  listingId: string,
): Promise<DeveloperMarketplaceListingMutationResponse> {
  const body = await fetchJson(
    `/developer/marketplace-listings/${encodeURIComponent(listingId)}/submit`,
    { method: 'POST' },
  );
  return toDeveloperMarketplaceListingMutationResponse(body);
}

/** Lists safe validation history for a developer-owned MCP server submission. */
export async function listMcpEndpointValidationRuns(
  submissionId: string,
): Promise<McpEndpointValidationRunsResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(submissionId)}/validation-runs`,
  );
  return toMcpEndpointValidationRunsResponse(body);
}

/** Requests validation for one developer-owned MCP endpoint submission. */
export async function requestMcpEndpointValidationRun(
  submissionId: string,
  endpointSubmissionId: string,
): Promise<McpEndpointValidationMutationResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(
      submissionId,
    )}/endpoints/${encodeURIComponent(endpointSubmissionId)}/validation-runs`,
    { method: 'POST' },
  );
  return toMcpEndpointValidationMutationResponse(body);
}

/** Lists safe tools/list preview evidence for a developer-owned MCP server submission. */
export async function listMcpToolPreviewRuns(
  submissionId: string,
): Promise<McpToolPreviewRunsResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(submissionId)}/tool-previews`,
  );
  return toMcpToolPreviewRunsResponse(body);
}

/** Requests a safe tools/list preview for one developer-owned MCP endpoint submission. */
export async function requestMcpToolPreviewRun(
  submissionId: string,
  endpointSubmissionId: string,
): Promise<McpToolPreviewMutationResponse> {
  const body = await fetchJson(
    `/developer/mcp-server-submissions/${encodeURIComponent(
      submissionId,
    )}/endpoints/${encodeURIComponent(endpointSubmissionId)}/tool-previews`,
    { method: 'POST' },
  );
  return toMcpToolPreviewMutationResponse(body);
}

/** Updates advisory metadata for one developer-owned preview item. */
export async function updateMcpToolPreviewSuggestion(
  previewItemId: string,
  input: McpToolPreviewSuggestionInput,
): Promise<McpToolPreviewSuggestionMutationResponse> {
  const body = await fetchJson(
    `/developer/tool-preview-items/${encodeURIComponent(previewItemId)}/suggestion`,
    jsonMutationInit('PATCH', input),
  );
  return toMcpToolPreviewSuggestionMutationResponse(body);
}

/** Lists developer-visible Pine review feedback for owned submissions. */
export async function listDeveloperReviewFeedback(): Promise<DeveloperReviewFeedbackListResponse> {
  const body = await fetchJson('/developer/reviews');
  return toDeveloperReviewFeedbackListResponse(body);
}

/** Reads one developer-visible Pine review feedback detail for an owned submission. */
export async function getDeveloperReviewFeedback(
  resourceType: DeveloperReviewFeedbackResourceType,
  resourceId: string,
): Promise<DeveloperReviewFeedbackDetailResponse> {
  const body = await fetchJson(
    `/developer/reviews/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}`,
  );
  return toDeveloperReviewFeedbackDetailResponse(body);
}

/** Reads safe aggregate analytics for one developer-owned provider. */
export async function getProviderAnalyticsSummary(
  providerId: string,
  filters: ProviderAnalyticsFilters = {},
): Promise<ProviderAnalyticsSummary> {
  const body = await fetchJson(
    buildProviderAnalyticsPath(
      `/developer/providers/${encodeURIComponent(providerId)}/analytics`,
      filters,
    ),
  );
  return toProviderAnalyticsSummary(body);
}

/** Reads a safe provider analytics report for one developer-owned provider. */
export async function getProviderAnalyticsReport(
  providerId: string,
  filters: ProviderAnalyticsFilters = {},
): Promise<ProviderAnalyticsReport> {
  const body = await fetchJson(
    buildProviderAnalyticsPath(
      `/developer/providers/${encodeURIComponent(providerId)}/analytics/report`,
      filters,
    ),
  );
  return toProviderAnalyticsReport(body);
}

function jsonMutationInit(method: 'PATCH' | 'POST', input: unknown): RequestInit {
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

function buildProviderAnalyticsPath(path: string, filters: ProviderAnalyticsFilters): string {
  const params = new URLSearchParams();
  appendOptionalSearchParam(params, 'environment', filters.environment);
  appendOptionalSearchParam(params, 'from', filters.from);
  appendOptionalSearchParam(params, 'to', filters.to);
  appendOptionalSearchParam(params, 'bucket', filters.bucket);
  const query = params.toString();
  return query.length === 0 ? path : `${path}?${query}`;
}

async function fetchJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const reason = getSafeDeveloperDeniedReason(body);
    throw new DeveloperApiError({
      statusCode: response.status,
      userMessage: getSafeDeveloperErrorMessage(body),
      ...(reason === undefined ? {} : { reason }),
    });
  }

  return body;
}

function getSafeDeveloperErrorMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string') {
    return safeDeveloperApiErrorMessages.has(body.message)
      ? body.message
      : genericDeveloperApiErrorMessage;
  }

  return genericDeveloperApiErrorMessage;
}

function getSafeDeveloperDeniedReason(body: unknown): string | undefined {
  if (
    isJsonObject(body) &&
    typeof body.reason === 'string' &&
    developerDeniedReasons.has(body.reason)
  ) {
    return body.reason;
  }

  return undefined;
}

function toDeveloperSessionResponse(body: unknown): DeveloperSessionResponse {
  if (!isDeveloperSessionResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    authenticated: true,
    user: toSafeDeveloperSessionUser(body.user),
    capabilities: {
      canAccessDeveloperPortal: body.capabilities.canAccessDeveloperPortal,
      canManageProviderSubmissions: body.capabilities.canManageProviderSubmissions,
      reason: body.capabilities.reason,
    },
    memberships: body.memberships.map((membership) => ({
      id: membership.id,
      providerId: membership.providerId,
      providerSlug: membership.providerSlug,
      providerDisplayName: membership.providerDisplayName,
      userId: membership.userId,
      userSubject: membership.userSubject,
      userEmail: membership.userEmail,
      displayName: membership.displayName,
      membershipRole: membership.membershipRole,
      status: membership.status,
    })),
  };
}

function toProviderSubmissionsResponse(body: unknown): ProviderSubmissionsResponse {
  if (!isProviderSubmissionsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submissions: body.submissions.map(toSafeProviderSubmission),
  };
}

function toProviderSubmissionMutationResponse(body: unknown): ProviderSubmissionMutationResponse {
  if (!isProviderSubmissionMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submission: toSafeProviderSubmission(body.submission),
  };
}

function toMcpServerSubmissionsResponse(body: unknown): McpServerSubmissionsResponse {
  if (!isMcpServerSubmissionsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submissions: body.submissions.map(toSafeMcpServerSubmission),
  };
}

function toMcpServerSubmissionMutationResponse(body: unknown): McpServerSubmissionMutationResponse {
  if (!isMcpServerSubmissionMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submission: toSafeMcpServerSubmission(body.submission),
  };
}

function toDeveloperMarketplaceListingsResponse(
  body: unknown,
): DeveloperMarketplaceListingsResponse {
  if (!isDeveloperMarketplaceListingsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    listings: body.listings.map(toSafeDeveloperMarketplaceListing),
  };
}

function toDeveloperMarketplaceListingMutationResponse(
  body: unknown,
): DeveloperMarketplaceListingMutationResponse {
  if (!isDeveloperMarketplaceListingMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    listing: toSafeDeveloperMarketplaceListing(body.listing),
  };
}

function toDeveloperMarketplaceBadgeListResponse(
  body: unknown,
): DeveloperMarketplaceBadgeListResponse {
  if (!isDeveloperMarketplaceBadgeListResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    badges: body.badges.map(toSafeDeveloperMarketplaceBadge),
    catalog: body.catalog.map((entry) => ({
      key: entry.key,
      label: entry.label,
      description: entry.description,
      sensitivity: entry.sensitivity,
      eligibleListingStatuses: [...entry.eligibleListingStatuses],
      allowedEnvironments: [...entry.allowedEnvironments],
    })),
  };
}

function toMcpEndpointValidationRunsResponse(body: unknown): McpEndpointValidationRunsResponse {
  if (!isMcpEndpointValidationRunsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    validationRuns: body.validationRuns.map(toSafeMcpEndpointValidationRun),
  };
}

function toMcpEndpointValidationMutationResponse(
  body: unknown,
): McpEndpointValidationMutationResponse {
  if (!isMcpEndpointValidationMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    validationRun: toSafeMcpEndpointValidationRun(body.validationRun),
    queueJobId: body.queueJobId,
  };
}

function toMcpToolPreviewRunsResponse(body: unknown): McpToolPreviewRunsResponse {
  if (!isMcpToolPreviewRunsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    previewRuns: body.previewRuns.map(toSafeMcpToolPreviewRun),
  };
}

function toMcpToolPreviewMutationResponse(body: unknown): McpToolPreviewMutationResponse {
  if (!isMcpToolPreviewMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    previewRun: toSafeMcpToolPreviewRun(body.previewRun),
  };
}

function toMcpToolPreviewSuggestionMutationResponse(
  body: unknown,
): McpToolPreviewSuggestionMutationResponse {
  if (!isMcpToolPreviewSuggestionMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    suggestion: toSafeMcpToolPreviewSuggestion(body.suggestion),
  };
}

function toDeveloperReviewFeedbackListResponse(body: unknown): DeveloperReviewFeedbackListResponse {
  if (!isRawDeveloperReviewFeedbackListResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    reviews: body.reviews.map(toSafeDeveloperReviewFeedbackDetail),
  };
}

function toDeveloperReviewFeedbackDetailResponse(
  body: unknown,
): DeveloperReviewFeedbackDetailResponse {
  if (!isRawDeveloperReviewFeedbackDetailResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    review: toSafeDeveloperReviewFeedbackDetail(body.review),
  };
}

function toProviderAnalyticsSummary(body: unknown): ProviderAnalyticsSummary {
  if (!isProviderAnalyticsSummary(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return toSafeProviderAnalyticsSummary(body);
}

function toProviderAnalyticsReport(body: unknown): ProviderAnalyticsReport {
  if (!isProviderAnalyticsReport(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    ...toSafeProviderAnalyticsSummary(body),
    report: { ...body.report },
  };
}

function toSafeProviderAnalyticsSummary(body: ProviderAnalyticsSummary): ProviderAnalyticsSummary {
  return {
    provider: { ...body.provider },
    environment: body.environment,
    window: { ...body.window },
    generatedAt: body.generatedAt,
    freshness: { ...body.freshness },
    privacy: { ...body.privacy },
    totals: { ...body.totals },
    latencyBands: { ...body.latencyBands },
    denialReasons: body.denialReasons.map((reason) => ({ ...reason })),
    buckets: body.buckets.map((bucket) => ({ ...bucket })),
    validationHealth: { ...body.validationHealth },
  };
}

function toSafeDeveloperSessionUser(user: DeveloperSessionUser): DeveloperSessionUser {
  return {
    ...(user.id === undefined ? {} : { id: user.id }),
    ...(user.email === undefined ? {} : { email: user.email }),
    ...(user.displayName === undefined ? {} : { displayName: user.displayName }),
    roles: [...user.roles],
  };
}

function isDeveloperSessionResponse(body: unknown): body is DeveloperSessionResponse {
  return (
    isJsonObject(body) &&
    body.authenticated === true &&
    isDeveloperSessionUser(body.user) &&
    isDeveloperSessionCapabilities(body.capabilities) &&
    Array.isArray(body.memberships) &&
    body.memberships.every(isDeveloperProviderMembership)
  );
}

function isDeveloperSessionUser(body: unknown): body is DeveloperSessionUser {
  return (
    isJsonObject(body) &&
    (body.id === undefined || typeof body.id === 'string') &&
    (body.email === undefined || typeof body.email === 'string') &&
    (body.displayName === undefined || typeof body.displayName === 'string') &&
    Array.isArray(body.roles) &&
    body.roles.every((role) => typeof role === 'string')
  );
}

function isDeveloperSessionCapabilities(body: unknown): body is DeveloperSessionCapabilities {
  return (
    isJsonObject(body) &&
    typeof body.canAccessDeveloperPortal === 'boolean' &&
    typeof body.canManageProviderSubmissions === 'boolean' &&
    typeof body.reason === 'string'
  );
}

function isDeveloperProviderMembership(body: unknown): body is DeveloperProviderMembership {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    typeof body.userId === 'string' &&
    typeof body.userSubject === 'string' &&
    typeof body.userEmail === 'string' &&
    typeof body.displayName === 'string' &&
    (body.membershipRole === 'developer' || body.membershipRole === 'owner') &&
    (body.status === 'active' || body.status === 'inactive')
  );
}

function isProviderSubmissionsResponse(body: unknown): body is ProviderSubmissionsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.submissions) &&
    body.submissions.every(isProviderSubmission)
  );
}

function isProviderSubmissionMutationResponse(
  body: unknown,
): body is ProviderSubmissionMutationResponse {
  return isJsonObject(body) && isProviderSubmission(body.submission);
}

function isMcpServerSubmissionsResponse(body: unknown): body is McpServerSubmissionsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.submissions) &&
    body.submissions.every(isMcpServerSubmission)
  );
}

function isMcpServerSubmissionMutationResponse(
  body: unknown,
): body is McpServerSubmissionMutationResponse {
  return isJsonObject(body) && isMcpServerSubmission(body.submission);
}

function isDeveloperMarketplaceListingsResponse(
  body: unknown,
): body is DeveloperMarketplaceListingsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.listings) &&
    body.listings.every(isDeveloperMarketplaceListing)
  );
}

function isDeveloperMarketplaceListingMutationResponse(
  body: unknown,
): body is DeveloperMarketplaceListingMutationResponse {
  return isJsonObject(body) && isDeveloperMarketplaceListing(body.listing);
}

function isDeveloperMarketplaceBadgeListResponse(
  body: unknown,
): body is DeveloperMarketplaceBadgeListResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.badges) &&
    body.badges.every(isDeveloperMarketplaceBadge) &&
    Array.isArray(body.catalog) &&
    body.catalog.every(isDeveloperMarketplaceBadgeCatalogEntry)
  );
}

function isMcpEndpointValidationRunsResponse(
  body: unknown,
): body is McpEndpointValidationRunsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.validationRuns) &&
    body.validationRuns.every(isMcpEndpointValidationRun)
  );
}

function isMcpEndpointValidationMutationResponse(
  body: unknown,
): body is McpEndpointValidationMutationResponse {
  return (
    isJsonObject(body) &&
    isMcpEndpointValidationRun(body.validationRun) &&
    typeof body.queueJobId === 'string'
  );
}

function isMcpToolPreviewRunsResponse(body: unknown): body is McpToolPreviewRunsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.previewRuns) &&
    body.previewRuns.every(isMcpToolPreviewRun)
  );
}

function isMcpToolPreviewMutationResponse(body: unknown): body is McpToolPreviewMutationResponse {
  return isJsonObject(body) && isMcpToolPreviewRun(body.previewRun);
}

function isMcpToolPreviewSuggestionMutationResponse(
  body: unknown,
): body is McpToolPreviewSuggestionMutationResponse {
  return isJsonObject(body) && isMcpToolPreviewSuggestion(body.suggestion);
}

function isRawDeveloperReviewFeedbackListResponse(
  body: unknown,
): body is RawDeveloperReviewFeedbackListResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.reviews) &&
    body.reviews.every(isRawDeveloperReviewFeedbackDetail)
  );
}

function isRawDeveloperReviewFeedbackDetailResponse(
  body: unknown,
): body is RawDeveloperReviewFeedbackDetailResponse {
  return isJsonObject(body) && isRawDeveloperReviewFeedbackDetail(body.review);
}

function isProviderAnalyticsSummary(body: unknown): body is ProviderAnalyticsSummary {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'provider',
      'environment',
      'window',
      'generatedAt',
      'freshness',
      'privacy',
      'totals',
      'latencyBands',
      'denialReasons',
      'buckets',
      'validationHealth',
    ]) &&
    isProviderAnalyticsProvider(body.provider) &&
    isProviderAnalyticsEnvironment(body.environment) &&
    isProviderAnalyticsWindow(body.window) &&
    isProviderAnalyticsDateTime(body.generatedAt) &&
    isProviderAnalyticsFreshness(body.freshness) &&
    isProviderAnalyticsPrivacy(body.privacy) &&
    isProviderAnalyticsTotals(body.totals) &&
    isProviderAnalyticsLatencyBands(body.latencyBands) &&
    Array.isArray(body.denialReasons) &&
    body.denialReasons.length <= 100 &&
    body.denialReasons.every(isProviderAnalyticsDenialReason) &&
    Array.isArray(body.buckets) &&
    body.buckets.length <= 744 &&
    body.buckets.every(isProviderAnalyticsBucketRow) &&
    isProviderAnalyticsValidationHealth(body.validationHealth)
  );
}

function isProviderAnalyticsReport(body: unknown): body is ProviderAnalyticsReport {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'provider',
      'environment',
      'window',
      'generatedAt',
      'freshness',
      'privacy',
      'totals',
      'latencyBands',
      'denialReasons',
      'buckets',
      'validationHealth',
      'report',
    ]) &&
    isProviderAnalyticsSummaryBody(body) &&
    isProviderAnalyticsReportMetadata(body.report)
  );
}

function isProviderAnalyticsSummaryBody(body: JsonObject): boolean {
  return (
    isProviderAnalyticsProvider(body.provider) &&
    isProviderAnalyticsEnvironment(body.environment) &&
    isProviderAnalyticsWindow(body.window) &&
    isProviderAnalyticsDateTime(body.generatedAt) &&
    isProviderAnalyticsFreshness(body.freshness) &&
    isProviderAnalyticsPrivacy(body.privacy) &&
    isProviderAnalyticsTotals(body.totals) &&
    isProviderAnalyticsLatencyBands(body.latencyBands) &&
    Array.isArray(body.denialReasons) &&
    body.denialReasons.length <= 100 &&
    body.denialReasons.every(isProviderAnalyticsDenialReason) &&
    Array.isArray(body.buckets) &&
    body.buckets.length <= 744 &&
    body.buckets.every(isProviderAnalyticsBucketRow) &&
    isProviderAnalyticsValidationHealth(body.validationHealth)
  );
}

function isRawDeveloperReviewFeedbackDetail(
  body: unknown,
): body is RawDeveloperReviewFeedbackDetail {
  return (
    isJsonObject(body) &&
    isDeveloperReviewFeedbackQueueItem(body.item) &&
    (body.checklist === null || isDeveloperReviewFeedbackChecklist(body.checklist)) &&
    isDeveloperReviewFeedbackEvidenceSummary(body.validationSummary) &&
    isDeveloperReviewFeedbackEvidenceSummary(body.toolPreviewSummary) &&
    Array.isArray(body.events) &&
    body.events.every(isRawDeveloperReviewFeedbackEvent)
  );
}

function isDeveloperReviewFeedbackQueueItem(
  body: unknown,
): body is DeveloperReviewFeedbackQueueItem {
  return (
    isJsonObject(body) &&
    isDeveloperReviewFeedbackResourceType(body.resourceType) &&
    typeof body.resourceId === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.providerSlug === 'string' &&
    typeof body.title === 'string' &&
    typeof body.status === 'string' &&
    typeof body.riskSummary === 'string' &&
    typeof body.validationStatus === 'string' &&
    typeof body.toolPreviewStatus === 'string' &&
    typeof body.securityReviewStatus === 'string' &&
    typeof body.lastActivityAt === 'string'
  );
}

function isDeveloperReviewFeedbackChecklist(
  body: unknown,
): body is DeveloperReviewFeedbackChecklist {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    isDeveloperReviewFeedbackResourceType(body.resourceType) &&
    typeof body.resourceId === 'string' &&
    typeof body.providerId === 'string' &&
    isDeveloperReviewFeedbackStandardChecklistStatus(body.securityReviewStatus) &&
    isDeveloperReviewFeedbackValidationChecklistStatus(body.validationReviewStatus) &&
    isDeveloperReviewFeedbackStandardChecklistStatus(body.toolPreviewReviewStatus) &&
    isDeveloperReviewFeedbackStandardChecklistStatus(body.riskReviewStatus) &&
    isDeveloperReviewFeedbackStandardChecklistStatus(body.productionGateStatus) &&
    isNullableString(body.safeSummary) &&
    isNullableString(body.updatedByUserId) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string'
  );
}

function isDeveloperReviewFeedbackEvidenceSummary(
  body: unknown,
): body is DeveloperReviewFeedbackEvidenceSummary {
  return isJsonObject(body) && typeof body.status === 'string';
}

function isRawDeveloperReviewFeedbackEvent(body: unknown): body is RawDeveloperReviewFeedbackEvent {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    isDeveloperReviewFeedbackResourceType(body.resourceType) &&
    typeof body.resourceId === 'string' &&
    typeof body.providerId === 'string' &&
    isNullableString(body.actorUserId) &&
    typeof body.eventType === 'string' &&
    isDeveloperReviewFeedbackDecision(body.decision) &&
    typeof body.visibility === 'string' &&
    isNullableString(body.safeMessage) &&
    isNullableString(body.safeReasonCode) &&
    isJsonObject(body.metadata) &&
    typeof body.requestId === 'string' &&
    typeof body.createdAt === 'string'
  );
}

function isProviderAnalyticsProvider(body: unknown): body is ProviderAnalyticsProvider {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['id', 'slug', 'displayName']) &&
    typeof body.id === 'string' &&
    maskedProviderAnalyticsProviderIdPattern.test(body.id) &&
    typeof body.slug === 'string' &&
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u.test(body.slug) &&
    body.slug.length <= 128 &&
    !unsafeProviderAnalyticsStringPattern.test(body.slug) &&
    typeof body.displayName === 'string' &&
    body.displayName.length > 0 &&
    body.displayName.length <= 240 &&
    !unsafeProviderAnalyticsStringPattern.test(body.displayName)
  );
}

function isProviderAnalyticsWindow(body: unknown): body is ProviderAnalyticsWindow {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['from', 'to', 'bucket', 'retentionDays']) &&
    isProviderAnalyticsDateTime(body.from) &&
    isProviderAnalyticsDateTime(body.to) &&
    isProviderAnalyticsBucket(body.bucket) &&
    isBoundedInteger(body.retentionDays, 1, 366)
  );
}

function isProviderAnalyticsFreshness(body: unknown): body is ProviderAnalyticsFreshness {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['lastEventAt', 'stalenessSeconds']) &&
    (body.lastEventAt === null || isProviderAnalyticsDateTime(body.lastEventAt)) &&
    isNonNegativeInteger(body.stalenessSeconds)
  );
}

function isProviderAnalyticsPrivacy(body: unknown): body is ProviderAnalyticsPrivacy {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['smallCountThreshold', 'suppressed']) &&
    isBoundedInteger(body.smallCountThreshold, 0, 20) &&
    typeof body.suppressed === 'boolean'
  );
}

function isProviderAnalyticsTotals(body: unknown): body is ProviderAnalyticsTotals {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'toolCallCount',
      'allowedCount',
      'deniedCount',
      'errorCount',
      'confirmationRequiredCount',
      'reconnectRequiredCount',
      'listingViewCount',
      'connectStartCount',
      'validationPassCount',
      'validationFailCount',
      'suppressed',
    ]) &&
    hasRequiredKeys(body, [
      'toolCallCount',
      'allowedCount',
      'deniedCount',
      'errorCount',
      'confirmationRequiredCount',
      'reconnectRequiredCount',
      'listingViewCount',
      'connectStartCount',
      'validationPassCount',
      'validationFailCount',
    ]) &&
    isNonNegativeInteger(body.toolCallCount) &&
    isNonNegativeInteger(body.allowedCount) &&
    isNonNegativeInteger(body.deniedCount) &&
    isNonNegativeInteger(body.errorCount) &&
    isNonNegativeInteger(body.confirmationRequiredCount) &&
    isNonNegativeInteger(body.reconnectRequiredCount) &&
    isNonNegativeInteger(body.listingViewCount) &&
    isNonNegativeInteger(body.connectStartCount) &&
    isNonNegativeInteger(body.validationPassCount) &&
    isNonNegativeInteger(body.validationFailCount) &&
    (body.suppressed === undefined || typeof body.suppressed === 'boolean')
  );
}

function isProviderAnalyticsLatencyBands(body: unknown): body is ProviderAnalyticsLatencyBands {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'under250Ms',
      'under1000Ms',
      'under5000Ms',
      'over5000Ms',
      'unknown',
      'suppressed',
    ]) &&
    hasRequiredKeys(body, ['under250Ms', 'under1000Ms', 'under5000Ms', 'over5000Ms', 'unknown']) &&
    isNonNegativeInteger(body.under250Ms) &&
    isNonNegativeInteger(body.under1000Ms) &&
    isNonNegativeInteger(body.under5000Ms) &&
    isNonNegativeInteger(body.over5000Ms) &&
    isNonNegativeInteger(body.unknown) &&
    (body.suppressed === undefined || typeof body.suppressed === 'boolean')
  );
}

function isProviderAnalyticsDenialReason(body: unknown): body is ProviderAnalyticsDenialReason {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['category', 'count', 'suppressed']) &&
    isProviderAnalyticsDenialCategory(body.category) &&
    isNonNegativeInteger(body.count) &&
    typeof body.suppressed === 'boolean'
  );
}

function isProviderAnalyticsBucketRow(body: unknown): body is ProviderAnalyticsBucketRow {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'start',
      'end',
      'toolCallCount',
      'allowedCount',
      'deniedCount',
      'errorCount',
      'confirmationRequiredCount',
      'reconnectRequiredCount',
      'listingViewCount',
      'connectStartCount',
      'suppressed',
    ]) &&
    isProviderAnalyticsDateTime(body.start) &&
    isProviderAnalyticsDateTime(body.end) &&
    isNonNegativeInteger(body.toolCallCount) &&
    isNonNegativeInteger(body.allowedCount) &&
    isNonNegativeInteger(body.deniedCount) &&
    isNonNegativeInteger(body.errorCount) &&
    isNonNegativeInteger(body.confirmationRequiredCount) &&
    isNonNegativeInteger(body.reconnectRequiredCount) &&
    isNonNegativeInteger(body.listingViewCount) &&
    isNonNegativeInteger(body.connectStartCount) &&
    typeof body.suppressed === 'boolean'
  );
}

function isProviderAnalyticsValidationHealth(
  body: unknown,
): body is ProviderAnalyticsValidationHealth {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, ['latestStatus', 'passedCount', 'failedCount', 'suppressed', 'lastRunAt']) &&
    isProviderAnalyticsValidationStatus(body.latestStatus) &&
    isNonNegativeInteger(body.passedCount) &&
    isNonNegativeInteger(body.failedCount) &&
    typeof body.suppressed === 'boolean' &&
    (body.lastRunAt === null || isProviderAnalyticsDateTime(body.lastRunAt))
  );
}

function isProviderAnalyticsReportMetadata(
  body: unknown,
): body is ProviderAnalyticsReportMetadata {
  return (
    isJsonObject(body) &&
    hasOnlyKeys(body, [
      'kind',
      'format',
      'generatedBy',
      'containsUserLevelData',
      'containsRawPayloads',
      'containsSecrets',
    ]) &&
    body.kind === 'provider_analytics_summary' &&
    body.format === 'json' &&
    body.generatedBy === 'provider_developer' &&
    body.containsUserLevelData === false &&
    body.containsRawPayloads === false &&
    body.containsSecrets === false
  );
}

function isProviderSubmission(body: unknown): body is ProviderSubmission {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.createdByUserId === 'string' &&
    isNullableString(body.updatedByUserId) &&
    isNullableString(body.submittedByUserId) &&
    isNullableString(body.reviewedByUserId) &&
    isProviderSubmissionStatus(body.status) &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    isNullableString(body.description) &&
    typeof body.supportEmail === 'string' &&
    isNullableString(body.supportUrl) &&
    isNullableString(body.businessWebsiteUrl) &&
    isNullableString(body.documentationUrl) &&
    isNullableString(body.categorySlug) &&
    isJsonObject(body.businessMetadata) &&
    isNullableString(body.reviewComment) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    isNullableString(body.submittedAt) &&
    isNullableString(body.reviewedAt)
  );
}

function isProviderSubmissionStatus(body: unknown): body is ProviderSubmissionStatus {
  return (
    body === 'draft' ||
    body === 'submitted' ||
    body === 'changes_requested' ||
    body === 'approved' ||
    body === 'rejected'
  );
}

function isMcpServerSubmission(body: unknown): body is McpServerSubmission {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    isNullableString(body.mcpServerId) &&
    typeof body.createdByUserId === 'string' &&
    isNullableString(body.updatedByUserId) &&
    isNullableString(body.submittedByUserId) &&
    isNullableString(body.reviewedByUserId) &&
    isMcpServerSubmissionStatus(body.status) &&
    typeof body.providerSlug === 'string' &&
    typeof body.mcpServerSlug === 'string' &&
    typeof body.mcpServerDisplayName === 'string' &&
    isNullableString(body.description) &&
    isNullableString(body.categorySlug) &&
    isMcpSubmissionAuthBoundary(body.authBoundary) &&
    isNullableString(body.reviewComment) &&
    Array.isArray(body.endpoints) &&
    body.endpoints.every(isMcpEndpointSubmission) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    isNullableString(body.submittedAt) &&
    isNullableString(body.reviewedAt)
  );
}

function isMcpEndpointSubmission(body: unknown): body is McpEndpointSubmission {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    isMcpEndpointEnvironment(body.environment) &&
    typeof body.endpointHost === 'string' &&
    typeof body.endpointPath === 'string' &&
    isMcpEndpointTransport(body.transport) &&
    isMcpEndpointAuthType(body.authType) &&
    typeof body.hasAuthConfigRef === 'boolean' &&
    typeof body.hasAuthMetadata === 'boolean' &&
    typeof body.hasAuthSecret === 'boolean' &&
    isMcpEndpointSubmissionStatus(body.status) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string'
  );
}

function isDeveloperMarketplaceListing(body: unknown): body is DeveloperMarketplaceListing {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    typeof body.mcpServerId === 'string' &&
    typeof body.mcpServerSlug === 'string' &&
    typeof body.mcpServerDisplayName === 'string' &&
    isDeveloperMarketplaceListingStatus(body.status) &&
    typeof body.title === 'string' &&
    typeof body.slug === 'string' &&
    typeof body.shortDescription === 'string' &&
    typeof body.longDescription === 'string' &&
    isStringArray(body.categorySlugs) &&
    isStringArray(body.tags) &&
    isStringArray(body.targetEnvironments) &&
    isNullableString(body.documentationUrl) &&
    isNullableString(body.supportUrl) &&
    isNullableString(body.termsUrl) &&
    isNullableString(body.privacyUrl) &&
    isNullableString(body.logoAssetRef) &&
    isStringArray(body.screenshotAssetRefs) &&
    typeof body.securityReviewRequired === 'boolean' &&
    typeof body.createdByUserId === 'string' &&
    isNullableString(body.updatedByUserId) &&
    isNullableString(body.submittedByUserId) &&
    isNullableString(body.reviewedByUserId) &&
    isNullableString(body.publishedByUserId) &&
    isNullableString(body.unpublishedByUserId) &&
    isNullableString(body.reviewSummary) &&
    isNullableString(body.changeRequestSummary) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    isNullableString(body.submittedAt) &&
    isNullableString(body.reviewedAt) &&
    isNullableString(body.publishedAt) &&
    isNullableString(body.unpublishedAt)
  );
}

function isDeveloperMarketplaceListingStatus(
  body: unknown,
): body is DeveloperMarketplaceListingStatus {
  return (
    body === 'draft' ||
    body === 'submitted' ||
    body === 'changes_requested' ||
    body === 'approved' ||
    body === 'published' ||
    body === 'unpublished' ||
    body === 'rejected'
  );
}

function isDeveloperMarketplaceBadge(body: unknown): body is DeveloperMarketplaceBadge {
  return (
    isJsonObject(body) &&
    isSafeMarketplaceBadgeKey(body.badgeKey) &&
    body.label === marketplaceVerificationBadgeLabels[body.badgeKey] &&
    isSafeMarketplaceBadgeText(body.description) &&
    isMcpEndpointEnvironment(body.environment) &&
    body.environmentLabel === marketplaceEnvironmentLabels[body.environment] &&
    isValidBadgeEnvironment(body.badgeKey, body.environment) &&
    (body.status === 'active' || body.status === 'missing' || body.status === 'blocked') &&
    isNullableSafeMarketplaceBadgeText(body.evidenceSummary) &&
    isNullableString(body.grantedAt) &&
    isSafeMarketplaceBadgeText(body.guidance) &&
    (body.blockedReason === null ||
      body.blockedReason === 'listing_status_not_eligible' ||
      body.blockedReason === 'environment_not_eligible')
  );
}

function isDeveloperMarketplaceBadgeCatalogEntry(
  body: unknown,
): body is DeveloperMarketplaceBadgeCatalogEntry {
  return (
    isJsonObject(body) &&
    isSafeMarketplaceBadgeKey(body.key) &&
    body.label === marketplaceVerificationBadgeLabels[body.key] &&
    isSafeMarketplaceBadgeText(body.description) &&
    (body.sensitivity === 'standard' || body.sensitivity === 'security_sensitive') &&
    Array.isArray(body.eligibleListingStatuses) &&
    body.eligibleListingStatuses.every(isDeveloperMarketplaceListingStatus) &&
    Array.isArray(body.allowedEnvironments) &&
    body.allowedEnvironments.every(isMcpEndpointEnvironment)
  );
}

function isMcpEndpointValidationRun(body: unknown): body is McpEndpointValidationRun {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.serverSubmissionId === 'string' &&
    typeof body.endpointSubmissionId === 'string' &&
    typeof body.providerId === 'string' &&
    isNullableString(body.requestedByUserId) &&
    typeof body.requestId === 'string' &&
    isNullableString(body.queueJobId) &&
    isMcpEndpointValidationRunStatus(body.status) &&
    isMcpEndpointEnvironment(body.environment) &&
    isMcpEndpointTransport(body.transport) &&
    isMcpEndpointAuthType(body.authType) &&
    typeof body.endpointHost === 'string' &&
    typeof body.endpointPath === 'string' &&
    isNullableString(body.safeSummary) &&
    isNullableString(body.safeFailureCode) &&
    isNullableString(body.safeFailureMessage) &&
    typeof body.attemptCount === 'number' &&
    isNullableNumber(body.durationMs) &&
    isNullableString(body.startedAt) &&
    isNullableString(body.completedAt) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    Array.isArray(body.checks) &&
    body.checks.every(isMcpEndpointValidationCheck)
  );
}

function isMcpEndpointValidationCheck(body: unknown): body is McpEndpointValidationCheck {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.validationRunId === 'string' &&
    isMcpEndpointValidationCheckType(body.checkType) &&
    isMcpEndpointValidationCheckStatus(body.status) &&
    isNullableString(body.safeCode) &&
    isNullableString(body.safeMessage) &&
    isNullableNumber(body.httpStatus) &&
    typeof body.retryable === 'boolean' &&
    isNullableNumber(body.durationMs) &&
    isJsonObject(body.safeMetadata) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string'
  );
}

function isMcpToolPreviewRun(body: unknown): body is McpToolPreviewRun {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.serverSubmissionId === 'string' &&
    typeof body.endpointSubmissionId === 'string' &&
    isNullableString(body.validationRunId) &&
    typeof body.providerId === 'string' &&
    isNullableString(body.requestedByUserId) &&
    typeof body.requestId === 'string' &&
    isMcpToolPreviewRunStatus(body.status) &&
    isMcpEndpointEnvironment(body.environment) &&
    isNullableString(body.safeFailureCode) &&
    isNullableString(body.safeFailureMessage) &&
    typeof body.toolCount === 'number' &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    isNullableString(body.completedAt) &&
    isNullableString(body.importedAt) &&
    isNullableString(body.importedByUserId) &&
    Array.isArray(body.items) &&
    body.items.every(isMcpToolPreviewItem)
  );
}

function isMcpToolPreviewItem(body: unknown): body is McpToolPreviewItem {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.previewRunId === 'string' &&
    typeof body.nativeName === 'string' &&
    typeof body.wireName === 'string' &&
    typeof body.displayName === 'string' &&
    isNullableString(body.description) &&
    isJsonObject(body.inputSchema) &&
    isJsonObject(body.outputSchema) &&
    typeof body.schemaFingerprint === 'string' &&
    isMcpToolPreviewMaskingStatus(body.maskingStatus) &&
    Array.isArray(body.safeWarnings) &&
    body.safeWarnings.every((warning) => typeof warning === 'string') &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    (body.suggestion === null || isMcpToolPreviewSuggestion(body.suggestion))
  );
}

function isMcpToolPreviewSuggestion(body: unknown): body is McpToolPreviewSuggestion {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.previewItemId === 'string' &&
    isNullableString(body.suggestedDisplayName) &&
    isNullableString(body.suggestedDescription) &&
    isNullableString(body.suggestedCategorySlug) &&
    (body.suggestedRiskLevel === null ||
      isMcpToolPreviewSuggestedRiskLevel(body.suggestedRiskLevel)) &&
    (body.suggestedDefaultPermission === null ||
      isMcpToolPreviewSuggestedDefaultPermission(body.suggestedDefaultPermission)) &&
    isNullableString(body.developerNotes) &&
    typeof body.updatedByUserId === 'string' &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string'
  );
}

function isMcpServerSubmissionStatus(body: unknown): body is McpServerSubmissionStatus {
  return (
    body === 'draft' ||
    body === 'submitted' ||
    body === 'changes_requested' ||
    body === 'approved' ||
    body === 'rejected'
  );
}

function isMcpEndpointSubmissionStatus(body: unknown): body is McpEndpointSubmissionStatus {
  return body === 'draft' || body === 'active' || body === 'disabled' || body === 'archived';
}

function isMcpEndpointEnvironment(body: unknown): body is McpEndpointEnvironment {
  return body === 'local' || body === 'dev' || body === 'uat' || body === 'prod';
}

function isProviderAnalyticsEnvironment(body: unknown): body is ProviderAnalyticsEnvironment {
  return body === 'local' || body === 'dev' || body === 'uat' || body === 'prod';
}

function isProviderAnalyticsBucket(body: unknown): body is ProviderAnalyticsBucket {
  return body === 'hour' || body === 'day';
}

function isProviderAnalyticsDenialCategory(
  body: unknown,
): body is ProviderAnalyticsDenialReason['category'] {
  return (
    body === 'permission_denied' ||
    body === 'policy_denied' ||
    body === 'confirmation_required' ||
    body === 'reconnect_required' ||
    body === 'rate_limited' ||
    body === 'runtime_safety_blocked' ||
    body === 'provider_unavailable' ||
    body === 'not_found_or_disabled' ||
    body === 'unknown'
  );
}

function isProviderAnalyticsValidationStatus(
  body: unknown,
): body is ProviderAnalyticsValidationHealth['latestStatus'] {
  return (
    body === 'passed' ||
    body === 'failed' ||
    body === 'running' ||
    body === 'pending' ||
    body === 'not_run' ||
    body === 'unknown'
  );
}

function isProviderAnalyticsDateTime(body: unknown): body is string {
  if (typeof body !== 'string' || !providerAnalyticsUtcDateTimePattern.test(body)) {
    return false;
  }

  const date = new Date(body);
  if (Number.isNaN(date.getTime())) {
    return false;
  }

  const normalized = body.includes('.')
    ? date.toISOString()
    : date.toISOString().replace('.000Z', 'Z');
  return normalized === body;
}

function isMcpEndpointTransport(body: unknown): body is McpEndpointTransport {
  return body === 'streamable_http' || body === 'sse';
}

function isMcpEndpointAuthType(body: unknown): body is McpEndpointAuthType {
  return body === 'none' || body === 'oauth2';
}

function isMcpSubmissionAuthBoundary(body: unknown): body is McpSubmissionAuthBoundary {
  return body === 'provider' || body === 'mcp_server';
}

function isMcpEndpointValidationRunStatus(body: unknown): body is McpEndpointValidationRunStatus {
  return (
    body === 'queued' ||
    body === 'running' ||
    body === 'passed' ||
    body === 'failed' ||
    body === 'blocked' ||
    body === 'cancelled'
  );
}

function isMcpToolPreviewRunStatus(body: unknown): body is McpToolPreviewRunStatus {
  return (
    body === 'queued' ||
    body === 'running' ||
    body === 'completed' ||
    body === 'failed' ||
    body === 'blocked' ||
    body === 'imported'
  );
}

function isMcpToolPreviewMaskingStatus(body: unknown): body is McpToolPreviewMaskingStatus {
  return body === 'clean' || body === 'masked' || body === 'rejected';
}

function isMcpToolPreviewSuggestedRiskLevel(
  body: unknown,
): body is McpToolPreviewSuggestedRiskLevel {
  return (
    body === 'low' ||
    body === 'medium' ||
    body === 'high' ||
    body === 'restricted' ||
    body === 'unknown'
  );
}

function isMcpToolPreviewSuggestedDefaultPermission(
  body: unknown,
): body is McpToolPreviewSuggestedDefaultPermission {
  return body === 'deny' || body === 'allow_after_connection';
}

function isDeveloperReviewFeedbackResourceType(
  body: unknown,
): body is DeveloperReviewFeedbackResourceType {
  return body === 'provider_submission' || body === 'mcp_server_submission';
}

function isDeveloperReviewFeedbackStandardChecklistStatus(
  body: unknown,
): body is DeveloperReviewFeedbackChecklist['securityReviewStatus'] {
  return body === 'not_required' || body === 'required' || body === 'passed' || body === 'blocked';
}

function isDeveloperReviewFeedbackValidationChecklistStatus(
  body: unknown,
): body is DeveloperReviewFeedbackChecklist['validationReviewStatus'] {
  return isDeveloperReviewFeedbackStandardChecklistStatus(body) || body === 'overridden';
}

function isDeveloperReviewFeedbackDecision(
  body: unknown,
): body is DeveloperReviewFeedbackEvent['decision'] {
  return body === 'allow' || body === 'deny' || body === 'none';
}

function isMcpEndpointValidationCheckType(body: unknown): body is McpEndpointValidationCheckType {
  return (
    body === 'reachability' ||
    body === 'mcp_initialize' ||
    body === 'mcp_tools_list' ||
    body === 'oauth_metadata'
  );
}

function isMcpEndpointValidationCheckStatus(
  body: unknown,
): body is McpEndpointValidationCheckStatus {
  return (
    body === 'queued' ||
    body === 'running' ||
    body === 'passed' ||
    body === 'failed' ||
    body === 'skipped'
  );
}

function isNullableString(body: unknown): body is string | null {
  return body === null || typeof body === 'string';
}

function isStringArray(body: unknown): body is readonly string[] {
  return Array.isArray(body) && body.every((item) => typeof item === 'string');
}

function isNullableNumber(body: unknown): body is number | null {
  return body === null || typeof body === 'number';
}

function isNonNegativeInteger(body: unknown): body is number {
  return typeof body === 'number' && Number.isInteger(body) && body >= 0;
}

function isBoundedInteger(body: unknown, minimum: number, maximum: number): body is number {
  return isNonNegativeInteger(body) && body >= minimum && body <= maximum;
}

function hasOnlyKeys(body: JsonObject, allowedKeys: readonly string[]): boolean {
  const allowed = new Set(allowedKeys);
  return Object.keys(body).every((key) => allowed.has(key));
}

function hasRequiredKeys(body: JsonObject, requiredKeys: readonly string[]): boolean {
  return requiredKeys.every((key) => Object.hasOwn(body, key));
}

function toSafeProviderSubmission(submission: ProviderSubmission): ProviderSubmission {
  return {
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
    businessMetadata: submission.businessMetadata,
    reviewComment: submission.reviewComment,
    createdAt: submission.createdAt,
    updatedAt: submission.updatedAt,
    submittedAt: submission.submittedAt,
    reviewedAt: submission.reviewedAt,
  };
}

function toSafeMcpServerSubmission(submission: McpServerSubmission): McpServerSubmission {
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

function toSafeDeveloperMarketplaceListing(
  listing: DeveloperMarketplaceListing,
): DeveloperMarketplaceListing {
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

function toSafeDeveloperMarketplaceBadge(
  badge: DeveloperMarketplaceBadge,
): DeveloperMarketplaceBadge {
  return {
    badgeKey: badge.badgeKey,
    label: badge.label,
    description: badge.description,
    environment: badge.environment,
    environmentLabel: marketplaceEnvironmentLabels[badge.environment],
    status: badge.status,
    evidenceSummary: badge.evidenceSummary,
    grantedAt: badge.grantedAt,
    guidance: badge.guidance,
    blockedReason: badge.blockedReason,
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

function toSafeMcpEndpointValidationRun(run: McpEndpointValidationRun): McpEndpointValidationRun {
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
      safeMetadata: check.safeMetadata,
      createdAt: check.createdAt,
      updatedAt: check.updatedAt,
    })),
  };
}

function toSafeMcpToolPreviewRun(run: McpToolPreviewRun): McpToolPreviewRun {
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
      inputSchema: item.inputSchema,
      outputSchema: item.outputSchema,
      schemaFingerprint: item.schemaFingerprint,
      maskingStatus: item.maskingStatus,
      safeWarnings: [...item.safeWarnings],
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      suggestion: item.suggestion === null ? null : toSafeMcpToolPreviewSuggestion(item.suggestion),
    })),
  };
}

function toSafeMcpToolPreviewSuggestion(
  suggestion: McpToolPreviewSuggestion,
): McpToolPreviewSuggestion {
  return {
    id: suggestion.id,
    previewItemId: suggestion.previewItemId,
    suggestedDisplayName: suggestion.suggestedDisplayName,
    suggestedDescription: suggestion.suggestedDescription,
    suggestedCategorySlug: suggestion.suggestedCategorySlug,
    suggestedRiskLevel: suggestion.suggestedRiskLevel,
    suggestedDefaultPermission: suggestion.suggestedDefaultPermission,
    developerNotes: suggestion.developerNotes,
    updatedByUserId: suggestion.updatedByUserId,
    createdAt: suggestion.createdAt,
    updatedAt: suggestion.updatedAt,
  };
}

function toSafeDeveloperReviewFeedbackDetail(
  detail: RawDeveloperReviewFeedbackDetail,
): DeveloperReviewFeedbackDetail {
  return {
    item: {
      resourceType: detail.item.resourceType,
      resourceId: detail.item.resourceId,
      providerId: detail.item.providerId,
      providerSlug: detail.item.providerSlug,
      title: detail.item.title,
      status: detail.item.status,
      riskSummary: detail.item.riskSummary,
      validationStatus: detail.item.validationStatus,
      toolPreviewStatus: detail.item.toolPreviewStatus,
      securityReviewStatus: detail.item.securityReviewStatus,
      lastActivityAt: detail.item.lastActivityAt,
    },
    checklist:
      detail.checklist === null
        ? null
        : {
            id: detail.checklist.id,
            resourceType: detail.checklist.resourceType,
            resourceId: detail.checklist.resourceId,
            providerId: detail.checklist.providerId,
            securityReviewStatus: detail.checklist.securityReviewStatus,
            validationReviewStatus: detail.checklist.validationReviewStatus,
            toolPreviewReviewStatus: detail.checklist.toolPreviewReviewStatus,
            riskReviewStatus: detail.checklist.riskReviewStatus,
            productionGateStatus: detail.checklist.productionGateStatus,
            safeSummary: detail.checklist.safeSummary,
            updatedByUserId: detail.checklist.updatedByUserId,
            createdAt: detail.checklist.createdAt,
            updatedAt: detail.checklist.updatedAt,
          },
    validationSummary: { status: detail.validationSummary.status },
    toolPreviewSummary: { status: detail.toolPreviewSummary.status },
    events: detail.events
      .filter((event) => event.visibility === 'developer_visible')
      .map(
        (event): DeveloperReviewFeedbackEvent => ({
          id: event.id,
          resourceType: event.resourceType,
          resourceId: event.resourceId,
          providerId: event.providerId,
          actorUserId: event.actorUserId,
          eventType: event.eventType,
          decision: event.decision,
          visibility: 'developer_visible',
          safeMessage: event.safeMessage,
          safeReasonCode: event.safeReasonCode,
          metadata: toSafeDeveloperReviewMetadata(event.metadata),
          requestId: event.requestId,
          createdAt: event.createdAt,
        }),
      ),
  };
}

function toSafeDeveloperReviewMetadata(value: JsonObject): SanitizedDeveloperReviewMetadataObject {
  const safe: SanitizedDeveloperReviewMetadataObject = {};

  for (const [key, nestedValue] of Object.entries(value)) {
    const sanitized = toSafeDeveloperReviewMetadataValue(key, nestedValue);
    if (sanitized !== undefined) {
      safe[key] = sanitized;
    }
  }

  return safe;
}

function toSafeDeveloperReviewMetadataValue(
  key: string,
  value: unknown,
): SanitizedDeveloperReviewMetadataValue | undefined {
  if (unsafeDeveloperReviewMetadataKeyPattern.test(key)) {
    return undefined;
  }

  if (typeof value === 'string') {
    return unsafeDeveloperReviewMetadataValuePattern.test(value) ? undefined : value;
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => toSafeDeveloperReviewMetadataValue(key, entry))
      .filter((entry) => entry !== undefined);
  }

  if (isJsonObject(value)) {
    const safe = toSafeDeveloperReviewMetadata(value);
    return Object.keys(safe).length === 0 ? undefined : safe;
  }

  if (value === null || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  return undefined;
}

function isJsonObject(body: unknown): body is JsonObject {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}

function isSafeMarketplaceBadgeKey(value: unknown): value is MarketplaceVerificationBadgeKey {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(marketplaceVerificationBadgeLabels, value)
  );
}

function isValidBadgeEnvironment(
  key: MarketplaceVerificationBadgeKey,
  environment: McpEndpointEnvironment,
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

function isNullableSafeMarketplaceBadgeText(value: unknown): value is string | null {
  return value === null || isSafeMarketplaceBadgeText(value);
}
