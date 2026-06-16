import { z } from 'zod';

import { addSensitiveMetadataIssues } from './sensitive-metadata.js';

const marketplaceListingAuditEventTypes = [
  'MARKETPLACE_LISTING_CREATED',
  'MARKETPLACE_LISTING_UPDATED',
  'MARKETPLACE_LISTING_SUBMITTED',
  'MARKETPLACE_LISTING_REVIEWED',
  'MARKETPLACE_LISTING_PUBLISHED',
  'MARKETPLACE_LISTING_UNPUBLISHED',
  'MARKETPLACE_LISTING_ACCESS_DENIED',
  'MARKETPLACE_LISTING_PUBLISH_DENIED',
] as const;

const marketplaceListingAuditEventTypeSet = new Set<string>(marketplaceListingAuditEventTypes);

const marketplaceBadgeAuditEventTypes = [
  'MARKETPLACE_BADGE_GRANTED',
  'MARKETPLACE_BADGE_REVOKED',
  'MARKETPLACE_BADGE_ACCESS_DENIED',
] as const;

const marketplaceBadgeAuditEventTypeSet = new Set<string>(marketplaceBadgeAuditEventTypes);

export const providerAnalyticsAuditEventTypes = [
  'developer.provider_analytics_accessed',
  'developer.provider_analytics_exported',
] as const;

const providerAnalyticsAuditEventTypeSet = new Set<string>(providerAnalyticsAuditEventTypes);

export const organizationMarketplacePolicyAuditEventTypes = [
  'organization.marketplace_policy_updated',
  'organization.marketplace_policy_template_applied',
  'organization.marketplace_policy_access_denied',
  'organization.marketplace_policy_runtime_denied',
] as const;

const organizationMarketplacePolicyAuditEventTypeSet = new Set<string>(
  organizationMarketplacePolicyAuditEventTypes,
);

export const commercialAuditEventTypes = [
  'commercial.provider_profile_access_denied',
  'commercial.provider_profile_updated',
  'commercial.usage_report_generated',
  'commercial.usage_report_exported',
] as const;

const commercialAuditEventTypeSet = new Set<string>(commercialAuditEventTypes);

const marketplaceListingStatusSchema = z.enum([
  'draft',
  'submitted',
  'changes_requested',
  'approved',
  'published',
  'unpublished',
  'rejected',
]);

const marketplaceListingAuditDecisionSchema = z.enum([
  'create',
  'update',
  'submit',
  'approve',
  'request_changes',
  'reject',
  'publish',
  'unpublish',
  'allow',
  'deny',
  'access_denied',
  'publish_denied',
]);

const safeMarketplaceSlugSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u);

const safeMarketplaceReasonCodeSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/u);

const marketplaceEnvironmentSlugSchema = z.enum(['local', 'dev', 'uat', 'prod']);
const providerAnalyticsBucketSchema = z.enum(['hour', 'day']);
const providerAnalyticsReportKindSchema = z.literal('provider_analytics_summary');
const marketplaceVerificationBadgeKeySchema = z.enum([
  'identity_verified',
  'oauth_verified',
  'security_reviewed',
  'production_ready',
  'data_handling_reviewed',
]);
const marketplaceBadgeActionSchema = z.enum(['grant', 'revoke', 'access_denied']);
const marketplaceBadgeStatusSchema = z.enum(['missing', 'active', 'revoked']);
const marketplaceBadgeTokenLikeValuePattern =
  /(?:bearer\s+[a-z0-9._~+/=-]{16,}|gh[pousr]_[a-z0-9_]{16,}|sk_(?:live|test)_[a-z0-9_]{16,}|eyj[a-z0-9_-]{16,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,})/iu;
const marketplaceBadgeUrlLikeValuePattern = /\bhttps?:\/\/[^\s"')]+/iu;
const marketplaceBadgeAuthRefLikeValuePattern =
  /\b(?:provider-auth-config|mcp-auth-config):[a-z0-9]+(?:[_-][a-z0-9]+)*/iu;
const marketplaceBadgeEmailLikeValuePattern =
  /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/iu;
const providerAnalyticsTokenLikeValuePattern =
  /(?:bearer\s+[a-z0-9._~+/=-]{16,}|gh[pousr]_[a-z0-9_]{16,}|sk_(?:live|test)_[a-z0-9_]{16,}|eyj[a-z0-9_-]{16,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,})/iu;
const providerAnalyticsUrlLikeValuePattern = /\bhttps?:\/\/[^\s"')]+/iu;
const providerAnalyticsRawUuidValuePattern =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/iu;
const providerAnalyticsRequestLikeValuePattern =
  /\b(?:req|request)[._-]?[a-z0-9][a-z0-9._-]{2,}\b/iu;
const providerAnalyticsMaskedProviderIdSchema = z
  .string()
  .regex(/^provider_[a-f0-9]{12}$/u);
const providerAnalyticsSafeSlugSchema = safeMarketplaceSlugSchema.refine(
  (value) =>
    !providerAnalyticsTokenLikeValuePattern.test(value) &&
    !providerAnalyticsUrlLikeValuePattern.test(value) &&
    !providerAnalyticsRawUuidValuePattern.test(value) &&
    !providerAnalyticsRequestLikeValuePattern.test(value),
  {
    message: 'Expected a safe provider slug.',
  },
);
const providerAnalyticsSafeReasonCodeSchema = safeMarketplaceReasonCodeSchema.refine(
  (value) => !providerAnalyticsTokenLikeValuePattern.test(value),
  {
    message: 'Expected a safe reason code.',
  },
);
const commercialSafeTextRefinement = (value: string): boolean =>
  !providerAnalyticsTokenLikeValuePattern.test(value) &&
  !providerAnalyticsUrlLikeValuePattern.test(value) &&
  !providerAnalyticsRawUuidValuePattern.test(value) &&
  !providerAnalyticsRequestLikeValuePattern.test(value);
const commercialSafeSlugSchema = safeMarketplaceSlugSchema.refine(
  commercialSafeTextRefinement,
  {
    message: 'Expected a safe commercial slug.',
  },
);
const organizationMarketplacePolicyTemplateKeySchema = z.enum([
  'balanced_marketplace',
  'low_risk_only',
  'approved_quick_commerce',
  'provider_allowlist',
  'category_allowlist',
]);
const organizationMarketplacePolicyRiskClassSchema = z.enum([
  'low',
  'medium',
  'high',
  'restricted',
]);
const organizationMarketplacePolicyDecisionSchema = z.enum(['allow', 'deny']);
const organizationMarketplacePolicyReasonCodeSchema = z.enum([
  'organization_policy_updated',
  'organization_policy_template_applied',
  'organization_policy_access_denied',
  'organization_policy_allowed',
  'organization_policy_default_block',
  'organization_policy_category_blocked',
  'organization_policy_provider_blocked',
  'organization_policy_mcp_server_blocked',
  'organization_policy_risk_class_blocked',
]);
const commercialReportKindSchema = z.literal('provider_usage_summary');
const commercialAuditDecisionSchema = z.enum(['allow', 'deny']);
const commercialAuditReasonCodeSchema = z.enum([
  'commercial_access_denied',
  'commercial_provider_profile_updated',
  'commercial_usage_report_generated',
  'commercial_usage_report_exported',
]);
const commercialAuditIsoDateTimeSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
const organizationMarketplacePolicyUpdatedReasonCodes = new Set<string>([
  'organization_policy_updated',
]);
const organizationMarketplacePolicyTemplateAppliedReasonCodes = new Set<string>([
  'organization_policy_template_applied',
]);
const organizationMarketplacePolicyDenyReasonCodes = new Set<string>([
  'organization_policy_access_denied',
  'organization_policy_default_block',
  'organization_policy_category_blocked',
  'organization_policy_provider_blocked',
  'organization_policy_mcp_server_blocked',
  'organization_policy_risk_class_blocked',
]);
const marketplaceBadgeSafeTextRefinement = (value: string): boolean =>
  !marketplaceBadgeTokenLikeValuePattern.test(value) &&
  !marketplaceBadgeUrlLikeValuePattern.test(value) &&
  !marketplaceBadgeAuthRefLikeValuePattern.test(value) &&
  !marketplaceBadgeEmailLikeValuePattern.test(value);
const marketplaceBadgeSafeSlugSchema = safeMarketplaceSlugSchema.refine(
  marketplaceBadgeSafeTextRefinement,
  {
    message: 'Expected a safe marketplace badge slug.',
  },
);
const marketplaceBadgeSafeReasonCodeSchema = safeMarketplaceReasonCodeSchema.refine(
  marketplaceBadgeSafeTextRefinement,
  {
    message: 'Expected a safe marketplace badge reason code.',
  },
);
const organizationMarketplacePolicySafeSlugSchema = safeMarketplaceSlugSchema.refine(
  marketplaceBadgeSafeTextRefinement,
  {
    message: 'Expected a safe organization marketplace policy slug.',
  },
);
const organizationMarketplacePolicySafeToolWireNameSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/u)
  .refine(marketplaceBadgeSafeTextRefinement, {
    message: 'Expected a safe organization marketplace policy tool wire name.',
  });
const marketplaceListingAuditMetadataSchema = z.strictObject({
  listingId: z.uuid().optional(),
  providerId: z.uuid().optional(),
  providerSlug: safeMarketplaceSlugSchema.optional(),
  mcpServerId: z.uuid().optional(),
  mcpServerSlug: safeMarketplaceSlugSchema.optional(),
  status: marketplaceListingStatusSchema.optional(),
  fromStatus: marketplaceListingStatusSchema.optional(),
  toStatus: marketplaceListingStatusSchema.optional(),
  decision: marketplaceListingAuditDecisionSchema.optional(),
  environmentSlugs: z.array(marketplaceEnvironmentSlugSchema).min(1).max(4).optional(),
  targetEnvironmentSlugs: z.array(marketplaceEnvironmentSlugSchema).min(1).max(4).optional(),
  reasonCode: safeMarketplaceReasonCodeSchema.optional(),
  reasonCategory: safeMarketplaceReasonCodeSchema.optional(),
});

export const marketplaceBadgeAuditMetadataSchema = z.strictObject({
  listingId: z.uuid(),
  providerId: z.uuid(),
  providerSlug: marketplaceBadgeSafeSlugSchema,
  mcpServerId: z.uuid(),
  mcpServerSlug: marketplaceBadgeSafeSlugSchema,
  badgeKey: marketplaceVerificationBadgeKeySchema,
  environment: marketplaceEnvironmentSlugSchema,
  action: marketplaceBadgeActionSchema,
  fromStatus: marketplaceBadgeStatusSchema.optional(),
  toStatus: marketplaceBadgeStatusSchema.optional(),
  reasonCode: marketplaceBadgeSafeReasonCodeSchema,
});

export const providerAnalyticsAuditMetadataSchema = z.strictObject({
  providerId: providerAnalyticsMaskedProviderIdSchema,
  providerSlug: providerAnalyticsSafeSlugSchema,
  environment: marketplaceEnvironmentSlugSchema,
  bucket: providerAnalyticsBucketSchema,
  windowDays: z.number().int().min(1).max(366),
  reportKind: providerAnalyticsReportKindSchema.optional(),
  reasonCode: providerAnalyticsSafeReasonCodeSchema,
});

export const organizationMarketplacePolicyAuditMetadataSchema = z.strictObject({
  organizationResolved: z.boolean(),
  organizationId: z.uuid().nullable(),
  organizationSlug: organizationMarketplacePolicySafeSlugSchema.optional(),
  environment: marketplaceEnvironmentSlugSchema,
  templateKey: organizationMarketplacePolicyTemplateKeySchema.optional(),
  decision: organizationMarketplacePolicyDecisionSchema,
  reasonCode: organizationMarketplacePolicyReasonCodeSchema,
  providerSlug: organizationMarketplacePolicySafeSlugSchema.optional(),
  mcpServerSlug: organizationMarketplacePolicySafeSlugSchema.optional(),
  toolWireName: organizationMarketplacePolicySafeToolWireNameSchema.optional(),
  riskClass: organizationMarketplacePolicyRiskClassSchema.optional(),
});

export const commercialAuditMetadataSchema = z.strictObject({
  providerId: z.uuid(),
  providerSlug: commercialSafeSlugSchema,
  environment: marketplaceEnvironmentSlugSchema,
  reportId: z.uuid().optional(),
  reportKind: commercialReportKindSchema.optional(),
  periodStart: commercialAuditIsoDateTimeSchema.optional(),
  periodEnd: commercialAuditIsoDateTimeSchema.optional(),
  decision: commercialAuditDecisionSchema,
  reasonCode: commercialAuditReasonCodeSchema,
});

/**
 * JSON-compatible value accepted in audit event metadata.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * Explicit event types accepted by the audit writer.
 */
export const auditEventTypes = [
  'admin.kill_switch_activated',
  'admin.kill_switch_deactivated',
  'admin.mcp_endpoint_created',
  'admin.mcp_endpoint_status_updated',
  'admin.mcp_endpoint_updated',
  'admin.mcp_server_created',
  'admin.mcp_server_submission_approved',
  'admin.mcp_server_submission_changes_requested',
  'admin.mcp_server_submission_rejected',
  'admin.mcp_server_status_updated',
  'admin.mcp_server_updated',
  'admin.mcp_tool_metadata_updated',
  'admin.mcp_tool_preview_import_denied',
  'admin.mcp_tool_preview_imported',
  'admin.mcp_tool_status_updated',
  'admin.mcp_tools_discovered',
  'admin.provider_created',
  'admin.provider_submission_approved',
  'admin.provider_submission_changes_requested',
  'admin.provider_submission_rejected',
  'admin.provider_status_updated',
  'admin.provider_updated',
  'admin.rate_limit_policy_updated',
  'admin.review_checklist_updated',
  'admin.review_comment_added',
  'admin.review_decision_denied',
  'auth.ai_client_connection_recorded',
  'auth.keycloak_callback_denied',
  'auth.keycloak_start_created',
  'auth.keycloak_start_denied',
  'auth.login_succeeded',
  'auth.logout_succeeded',
  'auth.pine_connect_authorize_denied',
  'auth.session_created',
  'auth.session_rejected',
  'connection.disconnected',
  'connection.local_completed',
  'connection.oauth_completed',
  'connection.reconnect_required',
  'connection.refresh_completed',
  'confirmation.access',
  'confirmation.approve',
  'confirmation.deny',
  'connectorcatalog.access',
  'deeplink.connect_connector',
  'deeplink.consume',
  'deeplink.manage_permissions',
  'developer.access_denied',
  'developer.membership_created',
  'developer.membership_deactivated',
  'developer.membership_updated',
  'developer.mcp_endpoint_validation_access_denied',
  'developer.mcp_endpoint_validation_requested',
  'developer.mcp_tool_preview_access_denied',
  'developer.mcp_tool_preview_requested',
  'developer.mcp_tool_preview_suggestion_updated',
  'developer.mcp_server_submission_access_denied',
  'developer.mcp_server_submission_created',
  'developer.mcp_server_submission_submitted',
  'developer.mcp_server_submission_updated',
  'developer.provider_submission_access_denied',
  'developer.provider_submission_created',
  'developer.provider_submission_submitted',
  'developer.provider_submission_updated',
  ...providerAnalyticsAuditEventTypes,
  'developer.review_feedback_access_denied',
  'developer.review_feedback_accessed',
  'developer.session_accessed',
  'system.mcp_endpoint_validation_completed',
  'system.mcp_endpoint_validation_failed',
  'system.mcp_endpoint_validation_started',
  'mcp.auth_denied',
  'mcp.tool_call_completed',
  'mcp.tool_call_decision',
  'mcp.tool_call_failed',
  'oauth.authorization_code_issued',
  'oauth.authorization_denied',
  'oauth.client_registered',
  'oauth.client_registration_denied',
  'oauth.token_denied',
  'oauth.token_issued',
  'permission.granted',
  'permission.revoked',
  'provider.oauth_callback',
  'provider.oauth_started',
  'provider.token_refresh_completed',
  'provider.token_refresh_failed',
  'provider.token_refresh_started',
  'provider.token_revoke_completed',
  'provider.token_revoke_failed',
  'provider.token_revoke_started',
  'runtime.kill_switch_denied',
  'runtime.rate_limit_denied',
  'runtime.tool_call_denied',
  'runtime.tool_decision',
  'security.pii_detected_in_tool_response',
  'security.prompt_injection_detected',
  'security.tool_description_injection_detected',
  'user.subject_access_request_fulfilled',
  'vault.token_stored',
  'vault.tokens_revoked',
  'vault.tokens_rotated_after_refresh',
  ...commercialAuditEventTypes,
  ...organizationMarketplacePolicyAuditEventTypes,
  ...marketplaceBadgeAuditEventTypes,
  ...marketplaceListingAuditEventTypes,
] as const;

/**
 * Validates explicit Pine Connect audit event types.
 */
export const auditEventTypeSchema = z.enum(auditEventTypes);

/**
 * Validates JSON-compatible values accepted in audit event metadata.
 */
export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

/**
 * Allowed outcome classifications for Pine Connect audit events.
 */
export const auditDecisionSchema = z.enum(['allow', 'deny', 'error']);

/**
 * Validates masked Pine Connect audit events before they are written.
 */
export const auditEventSchema = z
  .object({
    eventType: auditEventTypeSchema,
    actorUserId: z.uuid().nullable(),
    targetType: z.string().min(1),
    targetId: z.string().min(1).nullable(),
    requestId: z.string().min(1).max(128),
    environment: z.enum(['local', 'dev', 'uat', 'prod']),
    decision: auditDecisionSchema,
    reason: z.string().min(1).max(256),
    metadata: z.record(z.string(), jsonValueSchema).default({}),
  })
  .superRefine((value, context) => {
    if (value.targetId !== null && isUrlLikeIdentifier(value.targetId)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetId'],
        message: 'Audit targetId must not contain a URL.',
      });
    }

    addSensitiveMetadataIssues(value.metadata, context, {
      rootPath: 'metadata',
      label: 'Audit metadata',
    });

    if (marketplaceListingAuditEventTypeSet.has(value.eventType)) {
      const marketplaceMetadataResult = marketplaceListingAuditMetadataSchema.safeParse(
        value.metadata,
      );

      if (!marketplaceMetadataResult.success) {
        for (const issue of marketplaceMetadataResult.error.issues) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', ...issue.path],
            message: `Marketplace listing audit metadata is unsafe: ${issue.message}`,
          });
        }
      }
    }

    if (marketplaceBadgeAuditEventTypeSet.has(value.eventType)) {
      const addMarketplaceBadgeAuditConsistencyIssue = (
        path: (string | number)[],
        message: string,
      ): void => {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path,
          message: `Marketplace badge audit event is inconsistent: ${message}`,
        });
      };

      const marketplaceBadgeMetadataResult = marketplaceBadgeAuditMetadataSchema.safeParse(
        value.metadata,
      );

      if (!marketplaceBadgeMetadataResult.success) {
        for (const issue of marketplaceBadgeMetadataResult.error.issues) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', ...issue.path],
            message: `Marketplace badge audit metadata is unsafe: ${issue.message}`,
          });
        }

        return;
      }

      const metadata = marketplaceBadgeMetadataResult.data;

      switch (value.eventType) {
        case 'MARKETPLACE_BADGE_GRANTED':
          if (value.decision !== 'allow') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['decision'],
              'MARKETPLACE_BADGE_GRANTED must use decision allow.',
            );
          }

          if (metadata.action !== 'grant') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'action'],
              'MARKETPLACE_BADGE_GRANTED metadata action must be grant.',
            );
          }

          if (metadata.fromStatus !== 'missing' && metadata.fromStatus !== 'revoked') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'fromStatus'],
              'MARKETPLACE_BADGE_GRANTED must transition from missing or revoked.',
            );
          }

          if (metadata.toStatus !== 'active') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'toStatus'],
              'MARKETPLACE_BADGE_GRANTED must transition to active.',
            );
          }
          break;

        case 'MARKETPLACE_BADGE_REVOKED':
          if (value.decision !== 'allow') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['decision'],
              'MARKETPLACE_BADGE_REVOKED must use decision allow.',
            );
          }

          if (metadata.action !== 'revoke') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'action'],
              'MARKETPLACE_BADGE_REVOKED metadata action must be revoke.',
            );
          }

          if (metadata.fromStatus !== 'active') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'fromStatus'],
              'MARKETPLACE_BADGE_REVOKED must transition from active.',
            );
          }

          if (metadata.toStatus !== 'revoked') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'toStatus'],
              'MARKETPLACE_BADGE_REVOKED must transition to revoked.',
            );
          }
          break;

        case 'MARKETPLACE_BADGE_ACCESS_DENIED':
          if (value.decision !== 'deny') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['decision'],
              'MARKETPLACE_BADGE_ACCESS_DENIED must use decision deny.',
            );
          }

          if (metadata.action !== 'access_denied') {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'action'],
              'MARKETPLACE_BADGE_ACCESS_DENIED metadata action must be access_denied.',
            );
          }

          if (metadata.fromStatus !== undefined) {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'fromStatus'],
              'MARKETPLACE_BADGE_ACCESS_DENIED must not include a status transition.',
            );
          }

          if (metadata.toStatus !== undefined) {
            addMarketplaceBadgeAuditConsistencyIssue(
              ['metadata', 'toStatus'],
              'MARKETPLACE_BADGE_ACCESS_DENIED must not include a status transition.',
            );
          }
          break;
      }
    }

    if (providerAnalyticsAuditEventTypeSet.has(value.eventType)) {
      const providerAnalyticsMetadataResult = providerAnalyticsAuditMetadataSchema.safeParse(
        value.metadata,
      );

      if (!providerAnalyticsMetadataResult.success) {
        for (const issue of providerAnalyticsMetadataResult.error.issues) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', ...issue.path],
            message: `Provider analytics audit metadata is unsafe: ${issue.message}`,
          });
        }
      }
    }

    if (commercialAuditEventTypeSet.has(value.eventType)) {
      const addCommercialAuditConsistencyIssue = (
        path: (string | number)[],
        message: string,
      ): void => {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path,
          message: `Commercial audit event is inconsistent: ${message}`,
        });
      };

      const commercialMetadataResult = commercialAuditMetadataSchema.safeParse(
        value.metadata,
      );

      if (!commercialMetadataResult.success) {
        for (const issue of commercialMetadataResult.error.issues) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', ...issue.path],
            message: `Commercial audit metadata is unsafe: ${issue.message}`,
          });
        }

        return;
      }

      const metadata = commercialMetadataResult.data;

      if (value.environment !== metadata.environment) {
        addCommercialAuditConsistencyIssue(
          ['metadata', 'environment'],
          'metadata environment must match the top-level environment.',
        );
      }

      if (value.decision !== metadata.decision) {
        addCommercialAuditConsistencyIssue(
          ['metadata', 'decision'],
          'metadata decision must match the top-level decision.',
        );
      }

      if (value.reason !== metadata.reasonCode) {
        addCommercialAuditConsistencyIssue(
          ['reason'],
          'top-level reason must match metadata reasonCode.',
        );
      }

      switch (value.eventType) {
        case 'commercial.provider_profile_access_denied':
          if (value.decision !== 'deny' || metadata.reasonCode !== 'commercial_access_denied') {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reasonCode'],
              'profile access denied events must use deny and commercial_access_denied.',
            );
          }

          if (
            metadata.reportId !== undefined ||
            metadata.reportKind !== undefined ||
            metadata.periodStart !== undefined ||
            metadata.periodEnd !== undefined
          ) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reportId'],
              'profile access denied events must not include report fields.',
            );
          }
          break;

        case 'commercial.provider_profile_updated':
          if (
            value.decision !== 'allow' ||
            metadata.reasonCode !== 'commercial_provider_profile_updated'
          ) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reasonCode'],
              'profile updated events must use allow and commercial_provider_profile_updated.',
            );
          }

          if (
            metadata.reportId !== undefined ||
            metadata.reportKind !== undefined ||
            metadata.periodStart !== undefined ||
            metadata.periodEnd !== undefined
          ) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reportId'],
              'profile updated events must not include report fields.',
            );
          }
          break;

        case 'commercial.usage_report_generated':
        case 'commercial.usage_report_exported': {
          const expectedReasonCode =
            value.eventType === 'commercial.usage_report_generated'
              ? 'commercial_usage_report_generated'
              : 'commercial_usage_report_exported';

          if (value.decision !== 'allow' || metadata.reasonCode !== expectedReasonCode) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reasonCode'],
              `usage report events must use allow and ${expectedReasonCode}.`,
            );
          }

          if (metadata.reportId === undefined) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reportId'],
              'usage report events must include reportId.',
            );
          }

          if (metadata.reportKind === undefined) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'reportKind'],
              'usage report events must include reportKind.',
            );
          }

          if (metadata.periodStart === undefined) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'periodStart'],
              'usage report events must include periodStart.',
            );
          }

          if (metadata.periodEnd === undefined) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'periodEnd'],
              'usage report events must include periodEnd.',
            );
          }

          if (
            metadata.periodStart !== undefined &&
            metadata.periodEnd !== undefined &&
            Date.parse(metadata.periodEnd) <= Date.parse(metadata.periodStart)
          ) {
            addCommercialAuditConsistencyIssue(
              ['metadata', 'periodEnd'],
              'usage report periodEnd must be after periodStart.',
            );
          }
          break;
        }
      }
    }

    if (organizationMarketplacePolicyAuditEventTypeSet.has(value.eventType)) {
      const addOrganizationMarketplacePolicyConsistencyIssue = (
        path: (string | number)[],
        message: string,
      ): void => {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path,
          message: `Organization marketplace policy audit event is inconsistent: ${message}`,
        });
      };

      const organizationMarketplacePolicyMetadataResult =
        organizationMarketplacePolicyAuditMetadataSchema.safeParse(value.metadata);

      if (!organizationMarketplacePolicyMetadataResult.success) {
        for (const issue of organizationMarketplacePolicyMetadataResult.error.issues) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', ...issue.path],
            message: `Organization marketplace policy audit metadata is unsafe: ${issue.message}`,
          });
        }

        return;
      }

      const metadata = organizationMarketplacePolicyMetadataResult.data;

      if (metadata.organizationResolved) {
        if (metadata.organizationId === null) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['metadata', 'organizationId'],
            'resolved organization policy events must include organizationId.',
          );
        }

        if (metadata.organizationSlug === undefined) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['metadata', 'organizationSlug'],
            'resolved organization policy events must include organizationSlug.',
          );
        }

        if (value.targetId !== metadata.organizationId) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['targetId'],
            'resolved organization policy targetId must match metadata organizationId.',
          );
        }
      } else {
        if (metadata.organizationId !== null) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['metadata', 'organizationId'],
            'unresolved organization policy events must use null organizationId.',
          );
        }

        if (metadata.organizationSlug !== undefined) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['metadata', 'organizationSlug'],
            'unresolved organization policy events must omit organizationSlug.',
          );
        }

        if (value.targetId !== null) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['targetId'],
            'unresolved organization policy events must use null targetId.',
          );
        }
      }

      if (value.decision !== metadata.decision) {
        addOrganizationMarketplacePolicyConsistencyIssue(
          ['metadata', 'decision'],
          'metadata decision must match the event decision.',
        );
      }

      if (value.reason !== metadata.reasonCode) {
        addOrganizationMarketplacePolicyConsistencyIssue(
          ['reason'],
          'event reason must match metadata reasonCode.',
        );
      }

      const addOrganizationMarketplacePolicyReasonCodeIssue = (
        allowedReasonCodes: ReadonlySet<string>,
        message: string,
      ): void => {
        if (!allowedReasonCodes.has(metadata.reasonCode)) {
          addOrganizationMarketplacePolicyConsistencyIssue(
            ['metadata', 'reasonCode'],
            message,
          );
        }
      };

      switch (value.eventType) {
        case 'organization.marketplace_policy_updated':
          if (!metadata.organizationResolved) {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['metadata', 'organizationResolved'],
              'policy updates must include resolved organization attribution.',
            );
          }

          if (value.decision !== 'allow') {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['decision'],
              'policy updates must use decision allow.',
            );
          }

          addOrganizationMarketplacePolicyReasonCodeIssue(
            organizationMarketplacePolicyUpdatedReasonCodes,
            'policy updates must use an update reason code.',
          );
          break;

        case 'organization.marketplace_policy_template_applied':
          if (!metadata.organizationResolved) {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['metadata', 'organizationResolved'],
              'template application must include resolved organization attribution.',
            );
          }

          if (value.decision !== 'allow') {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['decision'],
              'template application must use decision allow.',
            );
          }

          if (metadata.templateKey === undefined) {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['metadata', 'templateKey'],
              'template application must include a code-owned template key.',
            );
          }

          addOrganizationMarketplacePolicyReasonCodeIssue(
            organizationMarketplacePolicyTemplateAppliedReasonCodes,
            'template application must use a template application reason code.',
          );
          break;

        case 'organization.marketplace_policy_access_denied':
        case 'organization.marketplace_policy_runtime_denied':
          if (value.decision !== 'deny') {
            addOrganizationMarketplacePolicyConsistencyIssue(
              ['decision'],
              'policy deny events must use decision deny.',
            );
          }

          addOrganizationMarketplacePolicyReasonCodeIssue(
            organizationMarketplacePolicyDenyReasonCodes,
            'policy deny events must use a safe deny reason code.',
          );

          if (value.eventType === 'organization.marketplace_policy_runtime_denied') {
            if (metadata.providerSlug === undefined) {
              addOrganizationMarketplacePolicyConsistencyIssue(
                ['metadata', 'providerSlug'],
                'runtime deny events must include providerSlug.',
              );
            }

            if (metadata.mcpServerSlug === undefined) {
              addOrganizationMarketplacePolicyConsistencyIssue(
                ['metadata', 'mcpServerSlug'],
                'runtime deny events must include mcpServerSlug.',
              );
            }

            if (metadata.toolWireName === undefined) {
              addOrganizationMarketplacePolicyConsistencyIssue(
                ['metadata', 'toolWireName'],
                'runtime deny events must include toolWireName.',
              );
            }

            if (metadata.riskClass === undefined) {
              addOrganizationMarketplacePolicyConsistencyIssue(
                ['metadata', 'riskClass'],
                'runtime deny events must include riskClass.',
              );
            }
          }
          break;
      }
    }
  });

/**
 * Outcome classification for a Pine Connect audit event.
 */
export type AuditDecision = z.infer<typeof auditDecisionSchema>;

/**
 * Explicit Pine Connect audit event type.
 */
export type AuditEventType = z.infer<typeof auditEventTypeSchema>;

/**
 * Strict safe metadata accepted for provider analytics audit events.
 */
export type ProviderAnalyticsAuditMetadata = z.infer<
  typeof providerAnalyticsAuditMetadataSchema
>;

/**
 * Strict safe metadata accepted for organization marketplace policy audit events.
 */
export type OrganizationMarketplacePolicyAuditMetadata = z.infer<
  typeof organizationMarketplacePolicyAuditMetadataSchema
>;

/**
 * Strict safe metadata accepted for commercial readiness audit events.
 */
export type CommercialAuditMetadata = z.infer<typeof commercialAuditMetadataSchema>;

/**
 * Strict safe metadata accepted for marketplace verification badge audit events.
 */
export type MarketplaceBadgeAuditMetadata = z.infer<
  typeof marketplaceBadgeAuditMetadataSchema
>;

/**
 * Masked audit event accepted by the audit writer port.
 */
export type AuditEvent = z.infer<typeof auditEventSchema>;

const isUrlLikeIdentifier = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};
