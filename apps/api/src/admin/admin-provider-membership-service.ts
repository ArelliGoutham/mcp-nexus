import type {
  ProviderDeveloperMembershipRole,
  ProviderDeveloperMembershipStatus,
} from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  CreateProviderDeveloperMembershipInput,
  StoredProviderDeveloperMembership,
  UpdateProviderDeveloperMembershipInput,
} from '@pine-connect/db';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';

/**
 * Repository surface required by admin provider developer membership APIs.
 */
export interface AdminProviderMembershipRepository {
  /**
   * Lists all provider developer memberships for admin views.
   */
  listAdminMemberships(): Promise<readonly StoredProviderDeveloperMembership[]>;

  /**
   * Creates a provider developer membership.
   */
  createMembership(
    input: CreateProviderDeveloperMembershipInput,
  ): Promise<StoredProviderDeveloperMembership>;

  /**
   * Updates an existing provider developer membership.
   */
  updateMembership(
    membershipId: string,
    input: UpdateProviderDeveloperMembershipInput,
  ): Promise<StoredProviderDeveloperMembership | null>;
}

/**
 * Validates admin create-provider-developer-membership requests.
 */
export const adminProviderMembershipCreateSchema = z
  .object({
    providerId: z.string().uuid(),
    userId: z.string().uuid(),
    userSubject: z.string().trim().min(1).max(240),
    userEmail: z.string().email().max(320),
    displayName: z.string().trim().min(1).max(240),
    membershipRole: z.enum(['developer', 'owner']),
    status: z.enum(['active', 'inactive']),
  })
  .strict();

/**
 * Validates admin update-provider-developer-membership requests.
 */
export const adminProviderMembershipUpdateSchema = z
  .object({
    membershipRole: z.enum(['developer', 'owner']).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .strict()
  .refine((input) => input.membershipRole !== undefined || input.status !== undefined, {
    message: 'At least one membership field is required.',
  });

/**
 * Safe provider developer membership DTO returned by admin APIs.
 */
export interface AdminProviderMembershipDto {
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
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Input for creating a provider developer membership as an admin.
 */
export interface AdminCreateProviderMembershipInput {
  readonly actor: CurrentUserDetails;
  readonly requestId: string;
  readonly input: z.infer<typeof adminProviderMembershipCreateSchema>;
}

/**
 * Input for updating a provider developer membership as an admin.
 */
export interface AdminUpdateProviderMembershipInput {
  readonly actor: CurrentUserDetails;
  readonly requestId: string;
  readonly membershipId: string;
  readonly input: z.infer<typeof adminProviderMembershipUpdateSchema>;
}

/**
 * Admin service for provider developer membership management.
 */
export class AdminProviderMembershipService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly repository: AdminProviderMembershipRepository;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists provider developer memberships for admin views.
   */
  async listMemberships(): Promise<readonly AdminProviderMembershipDto[]> {
    return (await this.options.repository.listAdminMemberships()).map(toAdminMembershipDto);
  }

  /**
   * Creates a provider developer membership after a successful audit write.
   */
  async createMembership(
    input: AdminCreateProviderMembershipInput,
  ): Promise<AdminProviderMembershipDto> {
    await this.options.auditWriter.write({
      eventType: 'developer.membership_created',
      actorUserId: input.actor.id,
      targetType: 'provider_developer_membership',
      targetId: null,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'membership_created',
      metadata: {
        decision: 'allow',
        reason: 'membership_created',
        providerId: input.input.providerId,
        targetUserId: input.input.userId,
        membershipRole: input.input.membershipRole,
        status: input.input.status,
      },
    });

    return toAdminMembershipDto(
      await this.options.repository.createMembership({
        ...input.input,
        createdByUserId: input.actor.id,
        updatedByUserId: input.actor.id,
      }),
    );
  }

  /**
   * Updates a provider developer membership after a successful audit write.
   */
  async updateMembership(
    input: AdminUpdateProviderMembershipInput,
  ): Promise<AdminProviderMembershipDto | null> {
    const eventType =
      input.input.status === 'inactive'
        ? 'developer.membership_deactivated'
        : 'developer.membership_updated';
    const reason =
      input.input.status === 'inactive' ? 'membership_deactivated' : 'membership_updated';

    await this.options.auditWriter.write({
      eventType,
      actorUserId: input.actor.id,
      targetType: 'provider_developer_membership',
      targetId: input.membershipId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason,
      metadata: {
        decision: 'allow',
        reason,
        membershipId: input.membershipId,
        ...(input.input.membershipRole === undefined
          ? {}
          : { membershipRole: input.input.membershipRole }),
        ...(input.input.status === undefined ? {} : { status: input.input.status }),
      },
    });

    const updateInput: UpdateProviderDeveloperMembershipInput = {
      updatedByUserId: input.actor.id,
      ...(input.input.membershipRole === undefined
        ? {}
        : { membershipRole: input.input.membershipRole }),
      ...(input.input.status === undefined ? {} : { status: input.input.status }),
    };

    const membership = await this.options.repository.updateMembership(
      input.membershipId,
      updateInput,
    );

    return membership === null ? null : toAdminMembershipDto(membership);
  }
}

function toAdminMembershipDto(
  membership: StoredProviderDeveloperMembership,
): AdminProviderMembershipDto {
  return {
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
    createdByUserId: membership.createdByUserId,
    updatedByUserId: membership.updatedByUserId,
    createdAt: membership.createdAt.toISOString(),
    updatedAt: membership.updatedAt.toISOString(),
  };
}
