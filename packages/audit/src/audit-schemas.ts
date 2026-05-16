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
  'vault.token_stored',
  'vault.tokens_revoked',
  'vault.tokens_rotated_after_refresh',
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
