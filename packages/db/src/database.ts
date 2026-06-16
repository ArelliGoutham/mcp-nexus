import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type {
  AiClientConnection,
  AuthEnvironment,
  PineRole,
  PineUser,
  ProviderDeveloperMembershipRole,
  ProviderDeveloperMembershipStatus,
} from '@pine-connect/auth';
import type { UserConnection } from '@pine-connect/connections';
import type { AuditDecision } from '@pine-connect/audit';
import type { UserToolPermission } from '@pine-connect/permissions';
import type {
  KillSwitchScope,
  RateLimitScopeKind,
  RiskClass,
  RuntimeSafetyEnvironment,
} from '@pine-connect/security';
import type {
  AuthBoundary,
  CommercialPlanKey,
  CommercialReportFormat,
  CommercialReportKind,
  CommercialStatus,
  EndpointAuthType,
  EndpointEnvironment,
  EndpointTransport,
  JsonObject,
  MarketplaceVerificationBadgeKey,
  OrganizationMarketplaceDefaultListingAvailability,
  OrganizationMarketplacePolicyTemplateKey,
  OrganizationMarketplaceRiskClass,
  ProviderStatus,
  ToolDefaultPermission,
  ToolDefaultVisibility,
  ToolRiskLevel,
} from '@pine-connect/registry';
import type { VaultTokenType } from '@pine-connect/vault';
import type { ColumnType, Generated } from 'kysely';

export type TimestampColumn = ColumnType<Date, Date | undefined, Date | undefined>;
export type JsonObjectColumn = ColumnType<JsonObject, JsonObject | undefined, JsonObject>;
export type StringArrayColumn = ColumnType<
  readonly string[],
  readonly string[] | undefined,
  readonly string[]
>;
type NullableTimestampColumn = ColumnType<
  Date | null,
  Date | null | undefined,
  Date | null | undefined
>;

/**
 * Row shape for Pine Connect runtime metadata values created by foundational migrations.
 */
export interface RuntimeMetadataTable {
  readonly key: string;
  readonly value: string;
  readonly created_at: Date;
}

/**
 * Row shape for provider categories used to group MCP servers.
 */
export interface ProviderCategoryTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for registered provider companies.
 */
export interface ProviderTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for provider-hosted MCP servers.
 */
export interface McpServerTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly category_id: string | null;
  readonly slug: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly auth_boundary: AuthBoundary;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for environment-specific MCP endpoints.
 */
export interface McpEndpointTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly environment: EndpointEnvironment;
  readonly endpoint_url: string;
  readonly transport: EndpointTransport;
  readonly auth_type: EndpointAuthType;
  readonly auth_config_ref: string | null;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for registered MCP tools.
 */
export interface McpToolTable {
  readonly id: Generated<string>;
  readonly mcp_server_id: string;
  readonly name: string;
  readonly wire_name: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly input_schema: JsonObjectColumn;
  readonly output_schema: JsonObjectColumn;
  readonly required_scopes: StringArrayColumn;
  readonly risk_level: ToolRiskLevel;
  readonly default_permission: ToolDefaultPermission;
  readonly default_visibility: ToolDefaultVisibility;
  readonly status: ProviderStatus;
  readonly discovered_at: NullableTimestampColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for Pine Connect users resolved from dev or external identity providers.
 */
export interface PineUserTable {
  readonly id: Generated<string>;
  readonly auth_provider: PineUser['authProvider'];
  readonly auth_subject: string;
  readonly email: string;
  readonly display_name: string;
  readonly roles: ColumnType<readonly PineRole[], readonly PineRole[], readonly PineRole[]>;
  readonly status: PineUser['status'];
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly last_login_at: NullableTimestampColumn;
}

/**
 * Row shape for Pine Connect user consent records.
 */
export interface UserConsentTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly consent_type: string;
  readonly granted: boolean;
  readonly granted_at: NullableTimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
  readonly ip_address: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for server-side Pine Connect sessions storing only hashed session bindings.
 */
export interface PineSessionTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly session_hash: string;
  readonly roles: ColumnType<readonly PineRole[], readonly PineRole[], readonly PineRole[]>;
  readonly expires_at: TimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for AI-client connection state owned by Pine Connect users.
 */
export interface AiClientConnectionTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly client_name: string;
  readonly client_type: AiClientConnection['clientType'];
  readonly external_client_id: string | null;
  readonly redirect_uri: string | null;
  readonly requested_scopes: StringArrayColumn;
  readonly granted_scopes: StringArrayColumn;
  readonly status: AiClientConnection['status'];
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly last_used_at: NullableTimestampColumn;
}

/**
 * Row shape for dynamic public MCP OAuth clients registered by AI clients.
 */
export interface McpOAuthClientTable {
  readonly client_id: string;
  readonly client_name: string;
  readonly redirect_uris: StringArrayColumn;
  readonly scopes: StringArrayColumn;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for short-lived MCP OAuth authorization codes.
 */
export interface McpOAuthAuthorizationCodeTable {
  readonly code_hash: string;
  readonly client_id: string;
  readonly user_id: string;
  readonly redirect_uri: string;
  readonly resource: string;
  readonly scopes: StringArrayColumn;
  readonly roles: ColumnType<readonly PineRole[], readonly PineRole[], readonly PineRole[]>;
  readonly code_challenge: string;
  readonly expires_at: TimestampColumn;
  readonly consumed_at: NullableTimestampColumn;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for user-owned provider or MCP-server connection records without token material.
 */
export interface UserConnectionTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly provider_id: string;
  readonly mcp_server_id: string | null;
  readonly auth_boundary: UserConnection['authBoundary'];
  readonly environment: UserConnection['environment'];
  readonly external_account_ref: string | null;
  readonly status: UserConnection['status'];
  readonly scopes: StringArrayColumn;
  readonly connected_at: TimestampColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
}

/**
 * Row shape for encrypted provider token values bound to one user connection.
 */
export interface VaultTokenTable {
  readonly id: Generated<string>;
  readonly user_connection_id: string;
  readonly token_type: VaultTokenType;
  readonly ciphertext: string;
  readonly key_id: string;
  readonly key_version: string;
  readonly encryption_algorithm: string;
  readonly expires_at: NullableTimestampColumn;
  readonly scopes: StringArrayColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly rotated_at: NullableTimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
}

/**
 * Row shape for explicit per-user MCP tool permission decisions.
 */
export interface UserToolPermissionTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly mcp_tool_id: string;
  readonly permission: UserToolPermission['permission'];
  readonly source: 'user' | 'default_allow_after_connection' | 'admin_override';
  readonly granted_at: TimestampColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
}

/**
 * Row shape for provider developer memberships used by developer onboarding APIs.
 */
export interface ProviderDeveloperMembershipTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly user_id: string;
  readonly user_subject: string;
  readonly user_email: string;
  readonly display_name: string;
  readonly role: ProviderDeveloperMembershipRole;
  readonly status: ProviderDeveloperMembershipStatus;
  readonly created_by_user_id: string | null;
  readonly updated_by_user_id: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for provider company metadata submissions prepared by external developers.
 */
export interface ProviderSubmissionTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly created_by_user_id: string;
  readonly updated_by_user_id: string | null;
  readonly submitted_by_user_id: string | null;
  readonly reviewed_by_user_id: string | null;
  readonly status: 'draft' | 'submitted' | 'changes_requested' | 'approved' | 'rejected';
  readonly provider_slug: string;
  readonly provider_display_name: string;
  readonly description: string | null;
  readonly support_email: string;
  readonly support_url: string | null;
  readonly business_website_url: string | null;
  readonly documentation_url: string | null;
  readonly category_slug: string | null;
  readonly business_metadata: JsonObjectColumn;
  readonly review_comment: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly submitted_at: NullableTimestampColumn;
  readonly reviewed_at: NullableTimestampColumn;
}

/**
 * Row shape for MCP server metadata submissions prepared by external developers.
 */
export interface McpServerSubmissionTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly mcp_server_id: string | null;
  readonly created_by_user_id: string;
  readonly updated_by_user_id: string | null;
  readonly submitted_by_user_id: string | null;
  readonly reviewed_by_user_id: string | null;
  readonly status: 'draft' | 'submitted' | 'changes_requested' | 'approved' | 'rejected';
  readonly provider_slug: string;
  readonly mcp_server_slug: string;
  readonly mcp_server_display_name: string;
  readonly description: string | null;
  readonly category_slug: string | null;
  readonly auth_boundary: AuthBoundary;
  readonly review_comment: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly submitted_at: NullableTimestampColumn;
  readonly reviewed_at: NullableTimestampColumn;
}

/**
 * Row shape for environment-scoped MCP endpoint submissions.
 */
export interface McpEndpointSubmissionTable {
  readonly id: Generated<string>;
  readonly server_submission_id: string;
  readonly environment: EndpointEnvironment;
  readonly endpoint_url: string;
  readonly transport: EndpointTransport;
  readonly auth_type: EndpointAuthType;
  readonly auth_config_ref: string | null;
  readonly auth_metadata: JsonObjectColumn;
  readonly auth_secret_fingerprint: string | null;
  readonly auth_secret_last_provided_at: NullableTimestampColumn;
  readonly status: ProviderStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export type McpEndpointValidationRunStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'cancelled';

export type McpEndpointValidationCheckType =
  | 'reachability'
  | 'mcp_initialize'
  | 'mcp_tools_list'
  | 'oauth_metadata';

export type McpEndpointValidationCheckStatus =
  | 'queued'
  | 'running'
  | 'passed'
  | 'failed'
  | 'skipped';

/**
 * Row shape for safe endpoint validation run evidence. Raw endpoint URLs and
 * auth references remain on endpoint submissions and are not copied here.
 */
export interface McpEndpointValidationRunTable {
  readonly id: Generated<string>;
  readonly server_submission_id: string;
  readonly endpoint_submission_id: string;
  readonly provider_id: string;
  readonly requested_by_user_id: string | null;
  readonly request_id: string;
  readonly queue_job_id: string | null;
  readonly status: McpEndpointValidationRunStatus;
  readonly environment: EndpointEnvironment;
  readonly transport: EndpointTransport;
  readonly auth_type: EndpointAuthType;
  readonly endpoint_host: string;
  readonly endpoint_path: string;
  readonly safe_summary: string | null;
  readonly safe_failure_code: string | null;
  readonly safe_failure_message: string | null;
  readonly attempt_count: ColumnType<number, number | undefined, number>;
  readonly duration_ms: number | null;
  readonly started_at: NullableTimestampColumn;
  readonly completed_at: NullableTimestampColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for individual safe validation check evidence.
 */
export interface McpEndpointValidationCheckTable {
  readonly id: Generated<string>;
  readonly validation_run_id: string;
  readonly check_type: McpEndpointValidationCheckType;
  readonly status: McpEndpointValidationCheckStatus;
  readonly safe_code: string | null;
  readonly safe_message: string | null;
  readonly http_status: number | null;
  readonly retryable: ColumnType<boolean, boolean | undefined, boolean>;
  readonly duration_ms: number | null;
  readonly safe_metadata: JsonObjectColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

export type McpToolPreviewRunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'blocked'
  | 'imported';

export type McpToolPreviewMaskingStatus = 'clean' | 'masked' | 'rejected';

export type McpToolPreviewSuggestedRiskLevel =
  | 'low'
  | 'medium'
  | 'high'
  | 'restricted'
  | 'unknown';

export type McpToolPreviewSuggestedDefaultPermission =
  | 'deny'
  | 'allow_after_connection';

export type SubmissionReviewResourceType =
  | 'provider_submission'
  | 'mcp_server_submission';

export type SubmissionReviewDecision = 'allow' | 'deny' | 'none';

export type SubmissionReviewVisibility = 'internal' | 'developer_visible';

export type SubmissionReviewStandardChecklistStatus =
  | 'not_required'
  | 'required'
  | 'passed'
  | 'blocked';

export type SubmissionReviewValidationChecklistStatus =
  | SubmissionReviewStandardChecklistStatus
  | 'overridden';

export type MarketplaceListingStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'published'
  | 'unpublished'
  | 'rejected';

/**
 * Row shape for internal marketplace listing drafts and Pine review state.
 * Listing rows store only safe marketplace content and safe reviewer summaries.
 */
export interface MarketplaceListingTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly mcp_server_id: string;
  readonly status: MarketplaceListingStatus;
  readonly title: string;
  readonly slug: string;
  readonly short_description: string;
  readonly long_description: string;
  readonly category_slugs: StringArrayColumn;
  readonly tags: StringArrayColumn;
  readonly target_environments: ColumnType<
    readonly EndpointEnvironment[],
    readonly EndpointEnvironment[] | undefined,
    readonly EndpointEnvironment[]
  >;
  readonly documentation_url: string | null;
  readonly support_url: string | null;
  readonly terms_url: string | null;
  readonly privacy_url: string | null;
  readonly logo_asset_ref: string | null;
  readonly screenshot_asset_refs: StringArrayColumn;
  readonly security_review_required: ColumnType<boolean, boolean | undefined, boolean>;
  readonly created_by_user_id: string;
  readonly updated_by_user_id: string | null;
  readonly submitted_by_user_id: string | null;
  readonly reviewed_by_user_id: string | null;
  readonly published_by_user_id: string | null;
  readonly unpublished_by_user_id: string | null;
  readonly review_summary: string | null;
  readonly change_request_summary: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly submitted_at: NullableTimestampColumn;
  readonly reviewed_at: NullableTimestampColumn;
  readonly published_at: NullableTimestampColumn;
  readonly unpublished_at: NullableTimestampColumn;
}

/**
 * Lifecycle state for a marketplace verification badge history row.
 */
export type MarketplaceVerificationBadgeStatus = 'active' | 'revoked';

/**
 * Lifecycle state for an organization policy owner boundary.
 */
export type PineOrganizationStatus = 'active' | 'disabled';

/**
 * Organization membership role used by server-side policy authorization.
 */
export type PineOrganizationMembershipRole = 'member' | 'admin';

/**
 * Organization membership lifecycle state.
 */
export type PineOrganizationMembershipStatus = 'active' | 'inactive';

/**
 * Organization marketplace policy lifecycle state.
 */
export type OrganizationMarketplacePolicyStatus = 'active' | 'inactive';

/**
 * Safe JSON artifact column used by commercial usage reports.
 */
export type CommercialUsageReportArtifactColumn = ColumnType<
  JsonObject,
  JsonObject,
  JsonObject
>;

/**
 * Row shape for Pine-granted marketplace verification badges. Badge evidence is
 * a safe admin-reviewed summary only; raw endpoint URLs, auth refs, provider
 * payloads, reviewer notes, and token material are never stored here.
 */
export interface MarketplaceVerificationBadgeTable {
  readonly id: Generated<string>;
  readonly listing_id: string;
  readonly badge_key: MarketplaceVerificationBadgeKey;
  readonly environment: EndpointEnvironment;
  readonly safe_evidence_summary: string;
  readonly status: MarketplaceVerificationBadgeStatus;
  readonly granted_by_user_id: string;
  readonly revoked_by_user_id: string | null;
  readonly granted_at: TimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for organization policy owner boundaries. Organizations are not
 * billing accounts; they only scope marketplace and runtime policy.
 */
export interface PineOrganizationTable {
  readonly id: Generated<string>;
  readonly slug: string;
  readonly display_name: string;
  readonly status: PineOrganizationStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for server-side organization memberships. User email and identity
 * provider details remain on pine_users and are not copied here.
 */
export interface PineOrganizationMembershipTable {
  readonly id: Generated<string>;
  readonly organization_id: string;
  readonly user_id: string;
  readonly role: PineOrganizationMembershipRole;
  readonly status: PineOrganizationMembershipStatus;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for persisted organization marketplace controls. Rule fields store
 * safe normalized identifiers only, never endpoint URLs, auth refs, tokens, raw
 * provider responses, user emails, or tool arguments.
 */
export interface OrganizationMarketplacePolicyTable {
  readonly id: Generated<string>;
  readonly organization_id: string;
  readonly environment: EndpointEnvironment;
  readonly status: OrganizationMarketplacePolicyStatus;
  readonly template_key: OrganizationMarketplacePolicyTemplateKey | null;
  readonly default_listing_availability: OrganizationMarketplaceDefaultListingAvailability;
  readonly allowed_category_slugs: StringArrayColumn;
  readonly blocked_category_slugs: StringArrayColumn;
  readonly allowed_provider_slugs: StringArrayColumn;
  readonly blocked_provider_slugs: StringArrayColumn;
  readonly allowed_mcp_server_refs: StringArrayColumn;
  readonly blocked_mcp_server_refs: StringArrayColumn;
  readonly allowed_risk_classes: ColumnType<
    readonly OrganizationMarketplaceRiskClass[],
    readonly OrganizationMarketplaceRiskClass[] | undefined,
    readonly OrganizationMarketplaceRiskClass[]
  >;
  readonly blocked_risk_classes: ColumnType<
    readonly OrganizationMarketplaceRiskClass[],
    readonly OrganizationMarketplaceRiskClass[] | undefined,
    readonly OrganizationMarketplaceRiskClass[]
  >;
  readonly safe_summary: string | null;
  readonly created_by_user_id: string;
  readonly updated_by_user_id: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for provider commercial profile metadata. Billing references are
 * opaque non-secret identifiers only; payment credentials are not stored.
 */
export interface ProviderCommercialProfileTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly environment: EndpointEnvironment;
  readonly plan_key: CommercialPlanKey;
  readonly commercial_status: CommercialStatus;
  readonly billing_account_ref: string | null;
  readonly billing_contact_ref: string | null;
  readonly effective_from: TimestampColumn;
  readonly effective_until: NullableTimestampColumn;
  readonly safe_notes: string | null;
  readonly created_by_user_id: string;
  readonly updated_by_user_id: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for safe aggregate commercial usage report artifacts.
 */
export interface CommercialUsageReportTable {
  readonly id: Generated<string>;
  readonly provider_id: string;
  readonly environment: EndpointEnvironment;
  readonly period_start: TimestampColumn;
  readonly period_end: TimestampColumn;
  readonly report_kind: CommercialReportKind;
  readonly format: CommercialReportFormat;
  readonly artifact: CommercialUsageReportArtifactColumn;
  readonly generated_by_user_id: string;
  readonly generated_at: TimestampColumn;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for provider-visible safe MCP tool preview runs. Raw endpoint URLs,
 * auth refs, and provider response bodies are not copied here.
 */
export interface McpToolPreviewRunTable {
  readonly id: Generated<string>;
  readonly server_submission_id: string;
  readonly endpoint_submission_id: string;
  readonly validation_run_id: string | null;
  readonly provider_id: string;
  readonly requested_by_user_id: string | null;
  readonly request_id: string;
  readonly status: McpToolPreviewRunStatus;
  readonly environment: EndpointEnvironment;
  readonly safe_failure_code: string | null;
  readonly safe_failure_message: string | null;
  readonly tool_count: ColumnType<number, number | undefined, number>;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
  readonly completed_at: NullableTimestampColumn;
  readonly imported_at: NullableTimestampColumn;
  readonly imported_by_user_id: string | null;
}

/**
 * Row shape for one sanitized tool preview item.
 */
export interface McpToolPreviewItemTable {
  readonly id: Generated<string>;
  readonly preview_run_id: string;
  readonly native_name: string;
  readonly wire_name: string;
  readonly display_name: string;
  readonly description: string | null;
  readonly input_schema: JsonObjectColumn;
  readonly output_schema: JsonObjectColumn;
  readonly schema_fingerprint: string;
  readonly masking_status: McpToolPreviewMaskingStatus;
  readonly safe_warnings: StringArrayColumn;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for developer suggestions attached to sanitized preview items.
 */
export interface McpToolPreviewSuggestionTable {
  readonly id: Generated<string>;
  readonly preview_item_id: string;
  readonly suggested_display_name: string | null;
  readonly suggested_description: string | null;
  readonly suggested_category_slug: string | null;
  readonly suggested_risk_level: McpToolPreviewSuggestedRiskLevel | null;
  readonly suggested_default_permission: McpToolPreviewSuggestedDefaultPermission | null;
  readonly developer_notes: string | null;
  readonly updated_by_user_id: string;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for append-only review activity attached to provider and MCP
 * submissions. Metadata is safe operational context only.
 */
export interface SubmissionReviewEventTable {
  readonly id: Generated<string>;
  readonly resource_type: SubmissionReviewResourceType;
  readonly resource_id: string;
  readonly provider_id: string;
  readonly actor_user_id: string | null;
  readonly event_type: string;
  readonly decision: SubmissionReviewDecision;
  readonly visibility: SubmissionReviewVisibility;
  readonly safe_message: string | null;
  readonly safe_reason_code: string | null;
  readonly metadata: JsonObjectColumn;
  readonly request_id: string;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for current review checklist status per reviewable submission.
 */
export interface SubmissionReviewChecklistTable {
  readonly id: Generated<string>;
  readonly resource_type: SubmissionReviewResourceType;
  readonly resource_id: string;
  readonly provider_id: string;
  readonly security_review_status: SubmissionReviewStandardChecklistStatus;
  readonly validation_review_status: SubmissionReviewValidationChecklistStatus;
  readonly tool_preview_review_status: SubmissionReviewStandardChecklistStatus;
  readonly risk_review_status: SubmissionReviewStandardChecklistStatus;
  readonly production_gate_status: SubmissionReviewStandardChecklistStatus;
  readonly safe_summary: string | null;
  readonly updated_by_user_id: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Row shape for masked audit events written by auth and security-sensitive workflows.
 */
export interface AuditEventTable {
  readonly id: Generated<string>;
  readonly event_type: string;
  readonly actor_user_id: string | null;
  readonly target_type: string;
  readonly target_id: string | null;
  readonly request_id: string;
  readonly environment: AuthEnvironment;
  readonly decision: AuditDecision;
  readonly reason: string;
  readonly metadata: JsonObjectColumn;
  readonly created_at: TimestampColumn;
}

/**
 * Row shape for emergency runtime kill switches used before downstream MCP calls.
 */
export interface RuntimeKillSwitchTable {
  readonly id: string;
  readonly scope: KillSwitchScope;
  readonly environment: RuntimeSafetyEnvironment;
  readonly provider_slug: string;
  readonly mcp_server_slug: string | null;
  readonly endpoint_id: string | null;
  readonly tool_wire_name: string | null;
  readonly active: ColumnType<boolean, boolean | undefined, boolean>;
  readonly reason: string;
  readonly created_by_user_id: string;
  readonly deactivated_by_user_id: string | null;
  readonly created_at: TimestampColumn;
  readonly deactivated_at: NullableTimestampColumn;
}

/**
 * Row shape for configured runtime rate-limit policy records.
 */
export interface RuntimeRateLimitPolicyTable {
  readonly id: string;
  readonly environment: RuntimeSafetyEnvironment;
  readonly risk_class: RiskClass;
  readonly scope_kind: RateLimitScopeKind;
  readonly provider_slug: string | null;
  readonly mcp_server_slug: string | null;
  readonly endpoint_id: string | null;
  readonly tool_wire_name: string | null;
  readonly limit_count: number;
  readonly window_seconds: number;
  readonly active: ColumnType<boolean, boolean | undefined, boolean>;
  readonly source: 'database' | 'config' | 'fixture';
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}

/**
 * Database schema known to the Pine Connect database package.
 */
export interface PineDatabase {
  readonly pine_runtime_metadata: RuntimeMetadataTable;
  readonly provider_categories: ProviderCategoryTable;
  readonly providers: ProviderTable;
  readonly mcp_servers: McpServerTable;
  readonly mcp_endpoints: McpEndpointTable;
  readonly mcp_tools: McpToolTable;
  readonly pine_users: PineUserTable;
  readonly user_consents: UserConsentTable;
  readonly pine_sessions: PineSessionTable;
  readonly ai_client_connections: AiClientConnectionTable;
  readonly mcp_oauth_clients: McpOAuthClientTable;
  readonly mcp_oauth_authorization_codes: McpOAuthAuthorizationCodeTable;
  readonly user_connections: UserConnectionTable;
  readonly vault_tokens: VaultTokenTable;
  readonly user_tool_permissions: UserToolPermissionTable;
  readonly provider_developer_memberships: ProviderDeveloperMembershipTable;
  readonly provider_submissions: ProviderSubmissionTable;
  readonly mcp_server_submissions: McpServerSubmissionTable;
  readonly mcp_endpoint_submissions: McpEndpointSubmissionTable;
  readonly mcp_endpoint_validation_runs: McpEndpointValidationRunTable;
  readonly mcp_endpoint_validation_checks: McpEndpointValidationCheckTable;
  readonly mcp_tool_preview_runs: McpToolPreviewRunTable;
  readonly mcp_tool_preview_items: McpToolPreviewItemTable;
  readonly mcp_tool_preview_suggestions: McpToolPreviewSuggestionTable;
  readonly submission_review_events: SubmissionReviewEventTable;
  readonly submission_review_checklists: SubmissionReviewChecklistTable;
  readonly marketplace_listings: MarketplaceListingTable;
  readonly marketplace_verification_badges: MarketplaceVerificationBadgeTable;
  readonly pine_organizations: PineOrganizationTable;
  readonly pine_organization_memberships: PineOrganizationMembershipTable;
  readonly organization_marketplace_policies: OrganizationMarketplacePolicyTable;
  readonly provider_commercial_profiles: ProviderCommercialProfileTable;
  readonly commercial_usage_reports: CommercialUsageReportTable;
  readonly audit_events: AuditEventTable;
  readonly runtime_kill_switches: RuntimeKillSwitchTable;
  readonly runtime_rate_limit_policies: RuntimeRateLimitPolicyTable;
}

/**
 * Creates a PostgreSQL-backed Kysely database instance.
 */
export function createDatabase(databaseUrl: string): Kysely<PineDatabase> {
  return new Kysely<PineDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: databaseUrl,
        max: 10,
      }),
    }),
  });
}
