import { describe, expect, it } from 'vitest';
import { createMigrationProvider } from '../migrator.js';

describe('registry migrations', () => {
  it('exposes the registry schema migration after the runtime metadata migration', async () => {
    const migrations = await createMigrationProvider().getMigrations();

    expect(Object.keys(migrations)).toEqual([
      '0001_create_runtime_metadata',
      '0002_create_registry',
      '0003_constrain_registry_auth_config_refs',
      '0004_create_auth_foundation',
      '0005_create_mcp_oauth',
      '0006_create_connections_vault_permissions',
      '0007_add_tool_discovery_metadata',
      '0008_relax_mcp_tool_native_name',
      '0009_add_vault_token_encryption_metadata',
      '0010_backfill_prod_no_auth_endpoint_constraint',
      '0011_create_runtime_safety_controls',
      '0012_create_provider_developer_memberships',
      '0013_create_provider_submissions',
      '0014_create_mcp_server_submissions',
      '0015_create_mcp_endpoint_validation_runs',
      '0016_create_mcp_tool_preview_runs',
      '0017_create_submission_review_workflow',
      '0018_create_marketplace_listings',
      '0019_add_provider_analytics_indexes',
      '0020_create_marketplace_verification_badges',
      '0021_create_organization_marketplace_policies',
      '0022_create_commercial_readiness',
      '0023_harden_commercial_readiness_constraints',
    ]);
    expect(typeof migrations['0002_create_registry']?.up).toBe('function');
    expect(typeof migrations['0002_create_registry']?.down).toBe('function');
    expect(typeof migrations['0003_constrain_registry_auth_config_refs']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0003_constrain_registry_auth_config_refs']?.down).toBe(
      'function',
    );
    expect(typeof migrations['0007_add_tool_discovery_metadata']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0007_add_tool_discovery_metadata']?.down).toBe(
      'function',
    );
    expect(typeof migrations['0008_relax_mcp_tool_native_name']?.up).toBe('function');
    expect(typeof migrations['0008_relax_mcp_tool_native_name']?.down).toBe('function');
    expect(typeof migrations['0009_add_vault_token_encryption_metadata']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0009_add_vault_token_encryption_metadata']?.down).toBe(
      'function',
    );
    expect(
      typeof migrations['0010_backfill_prod_no_auth_endpoint_constraint']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0010_backfill_prod_no_auth_endpoint_constraint']?.down,
    ).toBe('function');
    expect(typeof migrations['0011_create_runtime_safety_controls']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0011_create_runtime_safety_controls']?.down).toBe(
      'function',
    );
    expect(
      typeof migrations['0012_create_provider_developer_memberships']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0012_create_provider_developer_memberships']?.down,
    ).toBe('function');
    expect(typeof migrations['0013_create_provider_submissions']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0013_create_provider_submissions']?.down).toBe(
      'function',
    );
    expect(typeof migrations['0014_create_mcp_server_submissions']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0014_create_mcp_server_submissions']?.down).toBe(
      'function',
    );
    expect(
      typeof migrations['0015_create_mcp_endpoint_validation_runs']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0015_create_mcp_endpoint_validation_runs']?.down,
    ).toBe('function');
    expect(
      typeof migrations['0017_create_submission_review_workflow']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0017_create_submission_review_workflow']?.down,
    ).toBe('function');
    expect(typeof migrations['0018_create_marketplace_listings']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0018_create_marketplace_listings']?.down).toBe(
      'function',
    );
    expect(typeof migrations['0019_add_provider_analytics_indexes']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0019_add_provider_analytics_indexes']?.down).toBe(
      'function',
    );
    expect(
      typeof migrations['0020_create_marketplace_verification_badges']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0020_create_marketplace_verification_badges']?.down,
    ).toBe('function');
    expect(
      typeof migrations['0021_create_organization_marketplace_policies']?.up,
    ).toBe('function');
    expect(
      typeof migrations['0021_create_organization_marketplace_policies']?.down,
    ).toBe('function');
    expect(typeof migrations['0022_create_commercial_readiness']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0022_create_commercial_readiness']?.down).toBe(
      'function',
    );
    expect(typeof migrations['0023_harden_commercial_readiness_constraints']?.up).toBe(
      'function',
    );
    expect(typeof migrations['0023_harden_commercial_readiness_constraints']?.down).toBe(
      'function',
    );
  });
});
