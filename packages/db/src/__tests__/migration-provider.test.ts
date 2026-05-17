import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('createMigrationProvider', () => {
  it('exposes the runtime metadata migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const runtimeMetadataMigration = migrations['0001_create_runtime_metadata'];

    expect(Object.keys(migrations)).toContain('0001_create_runtime_metadata');
    expect(runtimeMetadataMigration).toBeDefined();
    expect(typeof runtimeMetadataMigration?.up).toBe('function');
    expect(typeof runtimeMetadataMigration?.down).toBe('function');
  });

  it('exposes the auth foundation migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const authFoundationMigration = migrations['0004_create_auth_foundation'];

    expect(Object.keys(migrations)).toContain('0004_create_auth_foundation');
    expect(authFoundationMigration).toBeDefined();
    expect(typeof authFoundationMigration?.up).toBe('function');
    expect(typeof authFoundationMigration?.down).toBe('function');
  });

  it('exposes the provider developer membership migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const membershipMigration =
      migrations['0012_create_provider_developer_memberships'];

    expect(Object.keys(migrations)).toContain(
      '0012_create_provider_developer_memberships',
    );
    expect(membershipMigration).toBeDefined();
    expect(typeof membershipMigration?.up).toBe('function');
    expect(typeof membershipMigration?.down).toBe('function');
  });

  it('exposes the provider submission workflow migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const submissionMigration = migrations['0013_create_provider_submissions'];

    expect(Object.keys(migrations)).toContain('0013_create_provider_submissions');
    expect(submissionMigration).toBeDefined();
    expect(typeof submissionMigration?.up).toBe('function');
    expect(typeof submissionMigration?.down).toBe('function');
  });

  it('exposes the MCP server submission workflow migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const submissionMigration = migrations['0014_create_mcp_server_submissions'];

    expect(Object.keys(migrations)).toContain('0014_create_mcp_server_submissions');
    expect(submissionMigration).toBeDefined();
    expect(typeof submissionMigration?.up).toBe('function');
    expect(typeof submissionMigration?.down).toBe('function');
  });

  it('exposes the MCP endpoint validation run migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const validationMigration =
      migrations['0015_create_mcp_endpoint_validation_runs'];

    expect(Object.keys(migrations)).toContain(
      '0015_create_mcp_endpoint_validation_runs',
    );
    expect(validationMigration).toBeDefined();
    expect(typeof validationMigration?.up).toBe('function');
    expect(typeof validationMigration?.down).toBe('function');
  });

  it('exposes the MCP tool preview run migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const previewMigration = migrations['0016_create_mcp_tool_preview_runs'];

    expect(Object.keys(migrations)).toContain('0016_create_mcp_tool_preview_runs');
    expect(previewMigration).toBeDefined();
    expect(typeof previewMigration?.up).toBe('function');
    expect(typeof previewMigration?.down).toBe('function');
  });

  it('exposes the submission review workflow migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const reviewMigration = migrations['0017_create_submission_review_workflow'];

    expect(Object.keys(migrations)).toContain('0017_create_submission_review_workflow');
    expect(reviewMigration).toBeDefined();
    expect(typeof reviewMigration?.up).toBe('function');
    expect(typeof reviewMigration?.down).toBe('function');
  });

  it('exposes the provider analytics indexes migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const analyticsMigration = migrations['0019_add_provider_analytics_indexes'];

    expect(Object.keys(migrations)).toContain('0019_add_provider_analytics_indexes');
    expect(analyticsMigration).toBeDefined();
    expect(typeof analyticsMigration?.up).toBe('function');
    expect(typeof analyticsMigration?.down).toBe('function');
  });

  it('exposes the marketplace verification badges migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const badgeMigration = migrations['0020_create_marketplace_verification_badges'];

    expect(Object.keys(migrations)).toContain(
      '0020_create_marketplace_verification_badges',
    );
    expect(badgeMigration).toBeDefined();
    expect(typeof badgeMigration?.up).toBe('function');
    expect(typeof badgeMigration?.down).toBe('function');
  });

  it('exposes the organization marketplace policy migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const policyMigration =
      migrations['0021_create_organization_marketplace_policies'];

    expect(Object.keys(migrations)).toContain(
      '0021_create_organization_marketplace_policies',
    );
    expect(policyMigration).toBeDefined();
    expect(typeof policyMigration?.up).toBe('function');
    expect(typeof policyMigration?.down).toBe('function');
  });

  it('exposes the commercial readiness migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const commercialMigration =
      migrations['0022_create_commercial_readiness'];

    expect(Object.keys(migrations)).toContain('0022_create_commercial_readiness');
    expect(commercialMigration).toBeDefined();
    expect(typeof commercialMigration?.up).toBe('function');
    expect(typeof commercialMigration?.down).toBe('function');
  });

  it('exposes the commercial readiness constraint hardening migration', async () => {
    const provider = createMigrationProvider();
    const migrations = await provider.getMigrations();
    const commercialConstraintsMigration =
      migrations['0023_harden_commercial_readiness_constraints'];

    expect(Object.keys(migrations)).toContain(
      '0023_harden_commercial_readiness_constraints',
    );
    expect(commercialConstraintsMigration).toBeDefined();
    expect(typeof commercialConstraintsMigration?.up).toBe('function');
    expect(typeof commercialConstraintsMigration?.down).toBe('function');
  });
});
