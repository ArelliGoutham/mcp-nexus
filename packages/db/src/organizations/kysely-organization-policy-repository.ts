import {
  endpointEnvironments,
  getOrganizationMarketplacePolicyTemplate,
  organizationMarketplacePolicySlugSchema,
  organizationMarketplacePolicyRulesSchema,
  organizationMarketplacePolicyTemplates,
  type EndpointEnvironment,
  type OrganizationMarketplaceDefaultListingAvailability,
  type OrganizationMarketplacePolicyRules,
  type OrganizationMarketplacePolicyTemplate,
  type OrganizationMarketplacePolicyTemplateKey,
  type OrganizationMarketplaceRiskClass,
} from '@pine-connect/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  OrganizationMarketplacePolicyTable,
  PineDatabase,
  PineOrganizationMembershipRole,
  PineOrganizationMembershipStatus,
  PineOrganizationMembershipTable,
  PineOrganizationStatus,
  PineOrganizationTable,
} from '../database.js';

type OrganizationRow = Selectable<PineOrganizationTable>;
type OrganizationMembershipRow = Selectable<PineOrganizationMembershipTable>;
type OrganizationPolicyRow = Selectable<OrganizationMarketplacePolicyTable>;

const activePolicyLimit = 1;
const templateCatalog = Object.values(organizationMarketplacePolicyTemplates);
const allowedEnvironmentSet = new Set<string>(endpointEnvironments);
const unsafeSafeTextPatterns = [
  /https?:\/\//iu,
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?::\d{2,5})?(?:\/[^\s]*)?\b/iu,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu,
  /\b(?:token|secret|password|passwd|pwd|cookie|session|authorization|bearer|api[_ -]?key|client[_ -]?secret|refresh[_ -]?token|access[_ -]?token|id[_ -]?token)\b/iu,
  /\b(?:auth[_ -]?(?:code|ref|reference|config|config[_ -]?ref)|oauth[_ -]?(?:code|token)|authorization[_ -]?code)\b/iu,
  /\b(?:raw[_ -]?(?:provider[_ -]?)?response|provider[_ -]?response|raw[_ -]?(?:(?:provider|tool|request|response)[_ -]?)?payload|provider[_ -]?payload|tool[_ -]?payload|request[_ -]?payload|response[_ -]?body|tool[_ -]?(?:args?|arguments)|function[_ -]?(?:args?|arguments))\b/iu,
  /\b(?:url|uri|endpoint[_ -]?url|callback[_ -]?url|redirect[_ -]?uri|webhook[_ -]?url)\b/iu,
] as const;

/**
 * Safe organization DTO returned by policy persistence operations.
 */
export interface StoredPineOrganization {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly status: PineOrganizationStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe organization membership DTO returned by policy persistence operations.
 */
export interface StoredPineOrganizationMembership {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly role: PineOrganizationMembershipRole;
  readonly status: PineOrganizationMembershipStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe persisted organization marketplace policy DTO.
 */
export interface StoredOrganizationMarketplacePolicy
  extends OrganizationMarketplacePolicyRules {
  readonly id: string;
  readonly organizationId: string;
  readonly environment: EndpointEnvironment;
  readonly status: 'active' | 'inactive';
  readonly templateKey: OrganizationMarketplacePolicyTemplateKey | null;
  readonly safeSummary: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Result returned after ensuring a local/default organization boundary exists.
 */
export interface EnsureLocalDefaultOrganizationResult {
  readonly organization: StoredPineOrganization;
  readonly adminMembership: StoredPineOrganizationMembership;
}

/**
 * Input accepted when ensuring a caller-specified local/default organization.
 */
export interface EnsureLocalDefaultOrganizationInput {
  readonly slug: string;
  readonly displayName: string;
  readonly adminUserId: string;
}

/**
 * Input accepted when resolving an active organization membership for a user.
 */
export interface FindActiveMembershipForUserInput {
  readonly organizationId: string;
  readonly userId: string;
  readonly requiredRole?: PineOrganizationMembershipRole;
}

/**
 * Input accepted when reading one active organization marketplace policy.
 */
export interface GetPolicyForOrganizationInput {
  readonly organizationId: string;
  readonly environment: EndpointEnvironment;
}

/**
 * Input accepted when finding the active policy for an active organization.
 */
export interface FindOrganizationMarketplacePolicyForOrganizationInput {
  readonly organizationId: string;
  readonly environment: EndpointEnvironment;
}

/**
 * Input accepted when explicitly creating or updating active policy rules.
 */
export interface UpsertOrganizationMarketplacePolicyInput {
  readonly organizationId: string;
  readonly environment: EndpointEnvironment;
  readonly actorUserId: string;
  readonly defaultListingAvailability: OrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs?: readonly string[];
  readonly blockedCategorySlugs?: readonly string[];
  readonly allowedProviderSlugs?: readonly string[];
  readonly blockedProviderSlugs?: readonly string[];
  readonly allowedMcpServerRefs?: readonly string[];
  readonly blockedMcpServerRefs?: readonly string[];
  readonly allowedRiskClasses?: readonly OrganizationMarketplaceRiskClass[];
  readonly blockedRiskClasses?: readonly OrganizationMarketplaceRiskClass[];
  readonly safeSummary?: string | null;
}

/**
 * Input accepted when applying a code-owned organization policy template.
 */
export interface ApplyOrganizationMarketplacePolicyTemplateInput {
  readonly organizationId: string;
  readonly environment: EndpointEnvironment;
  readonly actorUserId: string;
  readonly templateKey: OrganizationMarketplacePolicyTemplateKey;
}

/**
 * Input accepted when finding the active organization policy for a user.
 */
export interface FindOrganizationMarketplacePolicyForUserInput {
  readonly userId: string;
  readonly organizationId?: string;
  readonly environment: EndpointEnvironment;
}

/**
 * Safe user policy resolution returned for marketplace/runtime policy reads.
 */
export interface OrganizationMarketplacePolicyForUser {
  readonly organization: StoredPineOrganization;
  readonly membership: StoredPineOrganizationMembership;
  readonly policy: StoredOrganizationMarketplacePolicy | null;
}

/**
 * Safe organization policy resolution returned for organization-scoped admin reads.
 */
export interface OrganizationMarketplacePolicyForOrganization {
  readonly organization: StoredPineOrganization;
  readonly policy: StoredOrganizationMarketplacePolicy | null;
}

/**
 * Typed safe repository error for invalid organization policy inputs.
 */
export class OrganizationPolicyRepositoryError extends Error {
  constructor(
    readonly code:
      | 'organization_policy_invalid_organization'
      | 'organization_policy_invalid_environment'
      | 'organization_policy_invalid_rules'
      | 'organization_policy_invalid_summary'
      | 'organization_policy_unknown_template',
    message: string,
  ) {
    super(message);
    this.name = 'OrganizationPolicyRepositoryError';
  }
}

/**
 * Kysely-backed organization marketplace policy repository.
 *
 * This repository persists organization policy data only. It intentionally does
 * not write audit events; API/application services own audit decisions.
 */
export class KyselyOrganizationPolicyRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Ensures an input-defined local/default organization and admin membership.
   */
  async ensureLocalDefaultOrganization(
    input: EnsureLocalDefaultOrganizationInput,
  ): Promise<EnsureLocalDefaultOrganizationResult> {
    const slug = normalizeOrganizationSlug(input.slug);
    const displayName = normalizeDisplayName(input.displayName);

    return this.db.transaction().execute(async (trx) => {
      const organizationRow = await trx
        .insertInto('pine_organizations')
        .values({
          slug,
          display_name: displayName,
          status: 'active',
        })
        .onConflict((conflict) =>
          conflict.column('slug').doUpdateSet({
            display_name: displayName,
            status: 'active',
            updated_at: new Date(),
          }),
        )
        .returningAll()
        .executeTakeFirstOrThrow();

      const membershipRow = await trx
        .insertInto('pine_organization_memberships')
        .values({
          organization_id: organizationRow.id,
          user_id: input.adminUserId,
          role: 'admin',
          status: 'active',
        })
        .onConflict((conflict) =>
          conflict.columns(['organization_id', 'user_id']).doUpdateSet({
            role: 'admin',
            status: 'active',
            updated_at: new Date(),
          }),
        )
        .returningAll()
        .executeTakeFirstOrThrow();

      return {
        organization: mapOrganization(organizationRow),
        adminMembership: mapMembership(membershipRow),
      };
    });
  }

  /**
   * Finds an active membership for authorization helper reads.
   */
  async findActiveMembershipForUser(
    input: FindActiveMembershipForUserInput,
  ): Promise<StoredPineOrganizationMembership | null> {
    let query = this.db
      .selectFrom('pine_organization_memberships')
      .innerJoin(
        'pine_organizations',
        'pine_organizations.id',
        'pine_organization_memberships.organization_id',
      )
      .selectAll('pine_organization_memberships')
      .where('pine_organization_memberships.organization_id', '=', input.organizationId)
      .where('pine_organization_memberships.user_id', '=', input.userId)
      .where('pine_organization_memberships.status', '=', 'active')
      .where('pine_organizations.status', '=', 'active');

    if (input.requiredRole) {
      query = query.where('pine_organization_memberships.role', '=', input.requiredRole);
    }

    const row = await query.executeTakeFirst();
    return row ? mapMembership(row) : null;
  }

  /**
   * Lists code-owned organization marketplace policy templates.
   */
  listPolicyTemplates(): readonly OrganizationMarketplacePolicyTemplate[] {
    return templateCatalog.map(copyTemplate);
  }

  /**
   * Reads the active policy for one organization and environment.
   */
  async getPolicyForOrganization(
    input: GetPolicyForOrganizationInput,
  ): Promise<StoredOrganizationMarketplacePolicy | null> {
    validateEnvironment(input.environment);

    const row = await this.db
      .selectFrom('organization_marketplace_policies')
      .selectAll()
      .where('organization_id', '=', input.organizationId)
      .where('environment', '=', input.environment)
      .where('status', '=', 'active')
      .orderBy('updated_at', 'desc')
      .limit(activePolicyLimit)
      .executeTakeFirst();

    return row ? mapPolicy(row) : null;
  }

  /**
   * Finds the active organization and active policy without requiring user membership.
   */
  async findPolicyForOrganization(
    input: FindOrganizationMarketplacePolicyForOrganizationInput,
  ): Promise<OrganizationMarketplacePolicyForOrganization | null> {
    validateEnvironment(input.environment);

    const organizationRow = await this.db
      .selectFrom('pine_organizations')
      .selectAll()
      .where('id', '=', input.organizationId)
      .where('status', '=', 'active')
      .executeTakeFirst();

    if (!organizationRow) {
      return null;
    }

    const policy = await this.getPolicyForOrganization({
      organizationId: input.organizationId,
      environment: input.environment,
    });

    return {
      organization: mapOrganization(organizationRow),
      policy,
    };
  }

  /**
   * Creates or updates the active explicit policy for one organization scope.
   */
  async upsertPolicy(
    input: UpsertOrganizationMarketplacePolicyInput,
  ): Promise<StoredOrganizationMarketplacePolicy> {
    validateEnvironment(input.environment);
    const rules = normalizeAndValidateRules({
      defaultListingAvailability: input.defaultListingAvailability,
      allowedCategorySlugs: input.allowedCategorySlugs,
      blockedCategorySlugs: input.blockedCategorySlugs,
      allowedProviderSlugs: input.allowedProviderSlugs,
      blockedProviderSlugs: input.blockedProviderSlugs,
      allowedMcpServerRefs: input.allowedMcpServerRefs,
      blockedMcpServerRefs: input.blockedMcpServerRefs,
      allowedRiskClasses: input.allowedRiskClasses,
      blockedRiskClasses: input.blockedRiskClasses,
    });
    const safeSummary = normalizeSafeSummary(input.safeSummary);

    return this.writeActivePolicy({
      organizationId: input.organizationId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      templateKey: null,
      safeSummary,
      rules,
    });
  }

  /**
   * Applies a code-owned policy template to one organization scope.
   */
  async applyTemplate(
    input: ApplyOrganizationMarketplacePolicyTemplateInput,
  ): Promise<StoredOrganizationMarketplacePolicy> {
    validateEnvironment(input.environment);
    const template = getOrganizationMarketplacePolicyTemplate(input.templateKey);

    if (!template) {
      throw new OrganizationPolicyRepositoryError(
        'organization_policy_unknown_template',
        'Unknown organization marketplace policy template.',
      );
    }

    const rules = normalizeAndValidateRules(template);

    return this.writeActivePolicy({
      organizationId: input.organizationId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      templateKey: input.templateKey,
      safeSummary: template.summary,
      rules,
    });
  }

  /**
   * Finds a user's active organization membership and policy.
   */
  async findPolicyForUser(
    input: FindOrganizationMarketplacePolicyForUserInput,
  ): Promise<OrganizationMarketplacePolicyForUser | null> {
    validateEnvironment(input.environment);

    let query = this.db
      .selectFrom('pine_organization_memberships')
      .innerJoin(
        'pine_organizations',
        'pine_organizations.id',
        'pine_organization_memberships.organization_id',
      )
      .select([
        'pine_organization_memberships.id as membershipId',
        'pine_organization_memberships.organization_id as organizationId',
        'pine_organization_memberships.user_id as userId',
        'pine_organization_memberships.role as role',
        'pine_organization_memberships.status as membershipStatus',
        'pine_organization_memberships.created_at as membershipCreatedAt',
        'pine_organization_memberships.updated_at as membershipUpdatedAt',
        'pine_organizations.id as organizationRowId',
        'pine_organizations.slug as organizationSlug',
        'pine_organizations.display_name as organizationDisplayName',
        'pine_organizations.status as organizationStatus',
        'pine_organizations.created_at as organizationCreatedAt',
        'pine_organizations.updated_at as organizationUpdatedAt',
      ])
      .where('pine_organization_memberships.user_id', '=', input.userId)
      .where('pine_organization_memberships.status', '=', 'active')
      .where('pine_organizations.status', '=', 'active');

    if (input.organizationId) {
      query = query.where(
        'pine_organization_memberships.organization_id',
        '=',
        input.organizationId,
      );
    }

    const membershipRows = await query
      .orderBy('pine_organization_memberships.organization_id', 'asc')
      .limit(input.organizationId ? activePolicyLimit : 2)
      .execute();

    const membershipRow = membershipRows[0];

    if (membershipRows.length !== 1 || !membershipRow) {
      return null;
    }

    const policy = await this.getPolicyForOrganization({
      organizationId: membershipRow.organizationId,
      environment: input.environment,
    });

    return {
      organization: {
        id: membershipRow.organizationRowId,
        slug: membershipRow.organizationSlug,
        displayName: membershipRow.organizationDisplayName,
        status: membershipRow.organizationStatus,
        createdAt: membershipRow.organizationCreatedAt,
        updatedAt: membershipRow.organizationUpdatedAt,
      },
      membership: {
        id: membershipRow.membershipId,
        organizationId: membershipRow.organizationId,
        userId: membershipRow.userId,
        role: membershipRow.role,
        status: membershipRow.membershipStatus,
        createdAt: membershipRow.membershipCreatedAt,
        updatedAt: membershipRow.membershipUpdatedAt,
      },
      policy,
    };
  }

  private async writeActivePolicy(input: {
    readonly organizationId: string;
    readonly environment: EndpointEnvironment;
    readonly actorUserId: string;
    readonly templateKey: OrganizationMarketplacePolicyTemplateKey | null;
    readonly safeSummary: string | null;
    readonly rules: NormalizedPolicyRules;
  }): Promise<StoredOrganizationMarketplacePolicy> {
    return this.db.transaction().execute(async (trx) => {
      await sql`
        select pg_advisory_xact_lock(
          hashtext(${input.organizationId}),
          hashtext(${input.environment})
        )
      `.execute(trx);

      const existing = await trx
        .selectFrom('organization_marketplace_policies')
        .select('id')
        .where('organization_id', '=', input.organizationId)
        .where('environment', '=', input.environment)
        .where('status', '=', 'active')
        .limit(activePolicyLimit)
        .executeTakeFirst();

      const now = new Date();
      const values = {
        template_key: input.templateKey,
        default_listing_availability: input.rules.defaultListingAvailability,
        allowed_category_slugs: jsonbArray(input.rules.allowedCategorySlugs),
        blocked_category_slugs: jsonbArray(input.rules.blockedCategorySlugs),
        allowed_provider_slugs: jsonbArray(input.rules.allowedProviderSlugs),
        blocked_provider_slugs: jsonbArray(input.rules.blockedProviderSlugs),
        allowed_mcp_server_refs: jsonbArray(input.rules.allowedMcpServerRefs),
        blocked_mcp_server_refs: jsonbArray(input.rules.blockedMcpServerRefs),
        allowed_risk_classes: jsonbRiskClassArray(input.rules.allowedRiskClasses),
        blocked_risk_classes: jsonbRiskClassArray(input.rules.blockedRiskClasses),
        safe_summary: input.safeSummary,
        updated_by_user_id: input.actorUserId,
        updated_at: now,
      };

      const row = existing
        ? await trx
            .updateTable('organization_marketplace_policies')
            .set(values)
            .where('id', '=', existing.id)
            .returningAll()
            .executeTakeFirstOrThrow()
        : await trx
            .insertInto('organization_marketplace_policies')
            .values({
              organization_id: input.organizationId,
              environment: input.environment,
              status: 'active',
              created_by_user_id: input.actorUserId,
              ...values,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

      return mapPolicy(row);
    });
  }
}

interface NormalizedPolicyRules {
  readonly defaultListingAvailability: OrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs: readonly string[];
  readonly blockedCategorySlugs: readonly string[];
  readonly allowedProviderSlugs: readonly string[];
  readonly blockedProviderSlugs: readonly string[];
  readonly allowedMcpServerRefs: readonly string[];
  readonly blockedMcpServerRefs: readonly string[];
  readonly allowedRiskClasses: readonly OrganizationMarketplaceRiskClass[];
  readonly blockedRiskClasses: readonly OrganizationMarketplaceRiskClass[];
}

interface PolicyRulesInput {
  readonly defaultListingAvailability: OrganizationMarketplaceDefaultListingAvailability;
  readonly allowedCategorySlugs?: readonly string[] | undefined;
  readonly blockedCategorySlugs?: readonly string[] | undefined;
  readonly allowedProviderSlugs?: readonly string[] | undefined;
  readonly blockedProviderSlugs?: readonly string[] | undefined;
  readonly allowedMcpServerRefs?: readonly string[] | undefined;
  readonly blockedMcpServerRefs?: readonly string[] | undefined;
  readonly allowedRiskClasses?: readonly OrganizationMarketplaceRiskClass[] | undefined;
  readonly blockedRiskClasses?: readonly OrganizationMarketplaceRiskClass[] | undefined;
}

function normalizeAndValidateRules(input: PolicyRulesInput): NormalizedPolicyRules {
  const rules: NormalizedPolicyRules = {
    defaultListingAvailability: input.defaultListingAvailability,
    allowedCategorySlugs: normalizeIdentifierList(input.allowedCategorySlugs),
    blockedCategorySlugs: normalizeIdentifierList(input.blockedCategorySlugs),
    allowedProviderSlugs: normalizeIdentifierList(input.allowedProviderSlugs),
    blockedProviderSlugs: normalizeIdentifierList(input.blockedProviderSlugs),
    allowedMcpServerRefs: normalizeIdentifierList(input.allowedMcpServerRefs),
    blockedMcpServerRefs: normalizeIdentifierList(input.blockedMcpServerRefs),
    allowedRiskClasses: normalizeRiskClasses(input.allowedRiskClasses),
    blockedRiskClasses: normalizeRiskClasses(input.blockedRiskClasses),
  };

  const parsed = organizationMarketplacePolicyRulesSchema.safeParse({
    defaultListingAvailability: rules.defaultListingAvailability,
    allowedCategorySlugs: rules.allowedCategorySlugs,
    blockedCategorySlugs: rules.blockedCategorySlugs,
    allowedProviderSlugs: rules.allowedProviderSlugs,
    blockedProviderSlugs: rules.blockedProviderSlugs,
    allowedMcpServerRefs: rules.allowedMcpServerRefs,
    blockedMcpServerRefs: rules.blockedMcpServerRefs,
    allowedRiskClasses: rules.allowedRiskClasses,
    blockedRiskClasses: rules.blockedRiskClasses,
  });

  if (!parsed.success) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_rules',
      'Organization marketplace policy rules are invalid.',
    );
  }

  return rules;
}

function normalizeIdentifierList(values: readonly string[] | undefined): readonly string[] {
  return Array.from(
    new Set(values?.map((value) => normalizeSingleIdentifier(value, 'policy rule')) ?? []),
  ).sort((left, right) => left.localeCompare(right));
}

function normalizeRiskClasses(
  values: readonly OrganizationMarketplaceRiskClass[] | undefined,
): readonly OrganizationMarketplaceRiskClass[] {
  return Array.from(new Set(values ?? [])).sort((left, right) =>
    left.localeCompare(right),
  );
}

function normalizeSingleIdentifier(value: string, fieldName: string): string {
  const normalized = value.trim().toLowerCase();

  if (normalized.length === 0) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_rules',
      `${fieldName} is invalid.`,
    );
  }

  return normalized;
}

function normalizeOrganizationSlug(value: string): string {
  const normalized = value.trim().toLowerCase();

  if (!organizationMarketplacePolicySlugSchema.safeParse(normalized).success) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_organization',
      'Organization slug is invalid.',
    );
  }

  return normalized;
}

function normalizeDisplayName(value: string): string {
  const normalized = value.trim();

  if (normalized.length === 0 || normalized.length > 160) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_organization',
      'Organization display name is invalid.',
    );
  }

  return normalized;
}

function normalizeSafeSummary(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = value.trim();

  if (
    normalized.length === 0 ||
    normalized.length > 500 ||
    unsafeSafeTextPatterns.some((pattern) => pattern.test(normalized))
  ) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_summary',
      'Organization marketplace policy summary is invalid.',
    );
  }

  return normalized;
}

function validateEnvironment(environment: EndpointEnvironment): void {
  if (!allowedEnvironmentSet.has(environment)) {
    throw new OrganizationPolicyRepositoryError(
      'organization_policy_invalid_environment',
      'Organization marketplace policy environment is invalid.',
    );
  }
}

function jsonbArray(values: readonly string[]) {
  return sql<readonly string[]>`${JSON.stringify(values)}::jsonb`;
}

function jsonbRiskClassArray(values: readonly OrganizationMarketplaceRiskClass[]) {
  return sql<readonly OrganizationMarketplaceRiskClass[]>`${JSON.stringify(values)}::jsonb`;
}

function copyTemplate(
  template: OrganizationMarketplacePolicyTemplate,
): OrganizationMarketplacePolicyTemplate {
  return {
    ...template,
    allowedCategorySlugs: [...(template.allowedCategorySlugs ?? [])],
    blockedCategorySlugs: [...(template.blockedCategorySlugs ?? [])],
    allowedProviderSlugs: [...(template.allowedProviderSlugs ?? [])],
    blockedProviderSlugs: [...(template.blockedProviderSlugs ?? [])],
    allowedMcpServerRefs: [...(template.allowedMcpServerRefs ?? [])],
    blockedMcpServerRefs: [...(template.blockedMcpServerRefs ?? [])],
    allowedRiskClasses: [...(template.allowedRiskClasses ?? [])],
    blockedRiskClasses: [...(template.blockedRiskClasses ?? [])],
  };
}

function mapOrganization(row: OrganizationRow): StoredPineOrganization {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMembership(row: OrganizationMembershipRow): StoredPineOrganizationMembership {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPolicy(row: OrganizationPolicyRow): StoredOrganizationMarketplacePolicy {
  return {
    id: row.id,
    organizationId: row.organization_id,
    environment: row.environment,
    status: row.status,
    templateKey: row.template_key,
    defaultListingAvailability: row.default_listing_availability,
    allowedCategorySlugs: row.allowed_category_slugs,
    blockedCategorySlugs: row.blocked_category_slugs,
    allowedProviderSlugs: row.allowed_provider_slugs,
    blockedProviderSlugs: row.blocked_provider_slugs,
    allowedMcpServerRefs: row.allowed_mcp_server_refs,
    blockedMcpServerRefs: row.blocked_mcp_server_refs,
    allowedRiskClasses: row.allowed_risk_classes,
    blockedRiskClasses: row.blocked_risk_classes,
    safeSummary: row.safe_summary,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
