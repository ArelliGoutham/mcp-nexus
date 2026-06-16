import { Migrator } from 'kysely';
import type { Kysely, Migration, MigrationProvider } from 'kysely';
import type { PineDatabase } from './database.js';
import * as runtimeMetadataMigration from './migrations/0001_create_runtime_metadata.js';
import * as registryMigration from './migrations/0002_create_registry.js';
import * as registryAuthConfigRefConstraintMigration from './migrations/0003_constrain_registry_auth_config_refs.js';
import * as authFoundationMigration from './migrations/0004_create_auth_foundation.js';
import * as mcpOAuthMigration from './migrations/0005_create_mcp_oauth.js';
import * as connectionsVaultPermissionsMigration from './migrations/0006_create_connections_vault_permissions.js';
import * as toolDiscoveryMetadataMigration from './migrations/0007_add_tool_discovery_metadata.js';
import * as mcpToolNativeNameMigration from './migrations/0008_relax_mcp_tool_native_name.js';
import * as vaultTokenEncryptionMetadataMigration from './migrations/0009_add_vault_token_encryption_metadata.js';
import * as prodNoAuthEndpointConstraintMigration from './migrations/0010_backfill_prod_no_auth_endpoint_constraint.js';
import * as runtimeSafetyControlsMigration from './migrations/0011_create_runtime_safety_controls.js';
import * as providerDeveloperMembershipsMigration from './migrations/0012_create_provider_developer_memberships.js';
import * as providerSubmissionsMigration from './migrations/0013_create_provider_submissions.js';
import * as mcpServerSubmissionsMigration from './migrations/0014_create_mcp_server_submissions.js';
import * as mcpEndpointValidationRunsMigration from './migrations/0015_create_mcp_endpoint_validation_runs.js';
import * as mcpToolPreviewRunsMigration from './migrations/0016_create_mcp_tool_preview_runs.js';
import * as submissionReviewWorkflowMigration from './migrations/0017_create_submission_review_workflow.js';
import * as marketplaceListingsMigration from './migrations/0018_create_marketplace_listings.js';
import * as providerAnalyticsIndexesMigration from './migrations/0019_add_provider_analytics_indexes.js';
import * as marketplaceVerificationBadgesMigration from './migrations/0020_create_marketplace_verification_badges.js';
import * as organizationMarketplacePoliciesMigration from './migrations/0021_create_organization_marketplace_policies.js';
import * as commercialReadinessMigration from './migrations/0022_create_commercial_readiness.js';
import * as commercialReadinessConstraintsMigration from './migrations/0023_harden_commercial_readiness_constraints.js';
import * as userConsentsMigration from './migrations/0024_create_user_consents.js';

/**
 * Creates the static migration provider used by the Kysely migrator.
 */
export function createMigrationProvider(): MigrationProvider {
  return {
    getMigrations(): Promise<Record<string, Migration>> {
      return Promise.resolve({
        '0001_create_runtime_metadata': runtimeMetadataMigration,
        '0002_create_registry': registryMigration,
        '0003_constrain_registry_auth_config_refs':
          registryAuthConfigRefConstraintMigration,
        '0004_create_auth_foundation': authFoundationMigration,
        '0005_create_mcp_oauth': mcpOAuthMigration,
        '0006_create_connections_vault_permissions': connectionsVaultPermissionsMigration,
        '0007_add_tool_discovery_metadata': toolDiscoveryMetadataMigration,
        '0008_relax_mcp_tool_native_name': mcpToolNativeNameMigration,
        '0009_add_vault_token_encryption_metadata': vaultTokenEncryptionMetadataMigration,
        '0010_backfill_prod_no_auth_endpoint_constraint':
          prodNoAuthEndpointConstraintMigration,
        '0011_create_runtime_safety_controls': runtimeSafetyControlsMigration,
        '0012_create_provider_developer_memberships':
          providerDeveloperMembershipsMigration,
        '0013_create_provider_submissions': providerSubmissionsMigration,
        '0014_create_mcp_server_submissions': mcpServerSubmissionsMigration,
        '0015_create_mcp_endpoint_validation_runs':
          mcpEndpointValidationRunsMigration,
        '0016_create_mcp_tool_preview_runs': mcpToolPreviewRunsMigration,
        '0017_create_submission_review_workflow': submissionReviewWorkflowMigration,
        '0018_create_marketplace_listings': marketplaceListingsMigration,
        '0019_add_provider_analytics_indexes': providerAnalyticsIndexesMigration,
        '0020_create_marketplace_verification_badges':
          marketplaceVerificationBadgesMigration,
        '0021_create_organization_marketplace_policies':
          organizationMarketplacePoliciesMigration,
        '0022_create_commercial_readiness': commercialReadinessMigration,
        '0023_harden_commercial_readiness_constraints':
          commercialReadinessConstraintsMigration,
        '0024_create_user_consents': userConsentsMigration,
      });
    },
  };
}

/**
 * Creates a Kysely migrator for Pine Connect database migrations.
 */
export function createMigrator(db: Kysely<PineDatabase>): Migrator {
  return new Migrator({
    db,
    provider: createMigrationProvider(),
  });
}
