import type {
  ProviderDeveloperMembership,
  ProviderDeveloperMembershipRole,
  ProviderDeveloperMembershipStatus,
} from '@mcp-nexus/auth';
import { type Kysely, type Selectable } from 'kysely';
import type { PineDatabase, ProviderDeveloperMembershipTable } from '../database.js';

type ProviderDeveloperMembershipRow =
  Selectable<ProviderDeveloperMembershipTable>;

/**
 * Safe provider developer membership record returned by persistence operations.
 */
export interface StoredProviderDeveloperMembership
  extends ProviderDeveloperMembership {
  readonly createdByUserId: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Input accepted when creating a provider developer membership.
 */
export interface CreateProviderDeveloperMembershipInput {
  readonly providerId: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: ProviderDeveloperMembershipRole;
  readonly status: ProviderDeveloperMembershipStatus;
  readonly createdByUserId: string | null;
  readonly updatedByUserId: string | null;
}

/**
 * Input accepted when changing an existing provider developer membership.
 */
export interface UpdateProviderDeveloperMembershipInput {
  readonly membershipRole?: ProviderDeveloperMembershipRole;
  readonly status?: ProviderDeveloperMembershipStatus;
  readonly updatedByUserId: string | null;
}

interface JoinedMembershipRow {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: ProviderDeveloperMembershipRole;
  readonly status: ProviderDeveloperMembershipStatus;
  readonly createdByUserId: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Kysely-backed repository for provider developer memberships.
 *
 * The table stores identity and provider ownership metadata only. It never stores
 * provider OAuth tokens, refresh tokens, auth codes, session cookies, or secrets.
 */
export class KyselyDeveloperMembershipRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates a provider developer membership for an existing provider and user.
   */
  async createMembership(
    input: CreateProviderDeveloperMembershipInput,
  ): Promise<StoredProviderDeveloperMembership> {
    const row = await this.db
      .insertInto('provider_developer_memberships')
      .values({
        provider_id: input.providerId,
        user_id: input.userId,
        user_subject: input.userSubject,
        user_email: input.userEmail,
        display_name: input.displayName,
        role: input.membershipRole,
        status: input.status,
        created_by_user_id: input.createdByUserId,
        updated_by_user_id: input.updatedByUserId,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return this.requireMembership(row.id);
  }

  /**
   * Updates role or status for an existing membership without deleting history.
   */
  async updateMembership(
    membershipId: string,
    input: UpdateProviderDeveloperMembershipInput,
  ): Promise<StoredProviderDeveloperMembership | null> {
    const updateValues: Partial<ProviderDeveloperMembershipRow> & {
      readonly updated_by_user_id: string | null;
      readonly updated_at: Date;
    } = {
      updated_by_user_id: input.updatedByUserId,
      updated_at: new Date(),
    };

    if (input.membershipRole) {
      updateValues.role = input.membershipRole;
    }

    if (input.status) {
      updateValues.status = input.status;
    }

    const row = await this.db
      .updateTable('provider_developer_memberships')
      .set(updateValues)
      .where('id', '=', membershipId)
      .returning('id')
      .executeTakeFirst();

    if (!row) {
      return null;
    }

    return this.findMembershipById(row.id);
  }

  /**
   * Lists active provider memberships for a MCP Nexus user.
   */
  async listActiveMembershipsForUser(
    userId: string,
  ): Promise<readonly StoredProviderDeveloperMembership[]> {
    const rows = await this.membershipQuery()
      .where('provider_developer_memberships.user_id', '=', userId)
      .where('provider_developer_memberships.status', '=', 'active')
      .orderBy('providers.slug', 'asc')
      .execute();

    return rows.map(mapMembershipRow);
  }

  /**
   * Lists all provider developer memberships for admin management surfaces.
   */
  async listAdminMemberships(): Promise<readonly StoredProviderDeveloperMembership[]> {
    const rows = await this.membershipQuery()
      .orderBy('providers.slug', 'asc')
      .orderBy('provider_developer_memberships.user_email', 'asc')
      .execute();

    return rows.map(mapMembershipRow);
  }

  /**
   * Finds one membership by ID.
   */
  async findMembershipById(
    membershipId: string,
  ): Promise<StoredProviderDeveloperMembership | null> {
    const row = await this.membershipQuery()
      .where('provider_developer_memberships.id', '=', membershipId)
      .executeTakeFirst();

    return row ? mapMembershipRow(row) : null;
  }

  private async requireMembership(
    membershipId: string,
  ): Promise<StoredProviderDeveloperMembership> {
    const membership = await this.findMembershipById(membershipId);

    if (!membership) {
      throw new Error(`Provider developer membership not found: ${membershipId}`);
    }

    return membership;
  }

  private membershipQuery() {
    return this.db
      .selectFrom('provider_developer_memberships')
      .innerJoin('providers', 'providers.id', 'provider_developer_memberships.provider_id')
      .select([
        'provider_developer_memberships.id as id',
        'provider_developer_memberships.provider_id as providerId',
        'providers.slug as providerSlug',
        'providers.display_name as providerDisplayName',
        'provider_developer_memberships.user_id as userId',
        'provider_developer_memberships.user_subject as userSubject',
        'provider_developer_memberships.user_email as userEmail',
        'provider_developer_memberships.display_name as displayName',
        'provider_developer_memberships.role as membershipRole',
        'provider_developer_memberships.status as status',
        'provider_developer_memberships.created_by_user_id as createdByUserId',
        'provider_developer_memberships.updated_by_user_id as updatedByUserId',
        'provider_developer_memberships.created_at as createdAt',
        'provider_developer_memberships.updated_at as updatedAt',
      ]);
  }
}

function mapMembershipRow(row: JoinedMembershipRow): StoredProviderDeveloperMembership {
  return {
    id: row.id,
    providerId: row.providerId,
    providerSlug: row.providerSlug,
    providerDisplayName: row.providerDisplayName,
    userId: row.userId,
    userSubject: row.userSubject,
    userEmail: row.userEmail,
    displayName: row.displayName,
    membershipRole: row.membershipRole,
    status: row.status,
    createdByUserId: row.createdByUserId,
    updatedByUserId: row.updatedByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
