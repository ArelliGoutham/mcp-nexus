import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig, PineEnvironment } from '@pine-connect/config';
import type {
  ApplyOrganizationMarketplacePolicyTemplateInput,
  FindOrganizationMarketplacePolicyForOrganizationInput,
  FindOrganizationMarketplacePolicyForUserInput,
  OrganizationMarketplacePolicyForOrganization,
  OrganizationMarketplacePolicyForUser,
  StoredOrganizationMarketplacePolicy,
  StoredPineOrganization,
  UpsertOrganizationMarketplacePolicyInput,
} from '@pine-connect/db';
import { OrganizationPolicyRepositoryError } from '@pine-connect/db';
import {
  type EndpointEnvironment,
  type OrganizationMarketplacePolicyTemplate,
} from '@pine-connect/registry';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
} from '../auth/current-user.js';
import type { ApiAuthService } from '../runtime/api-service-factory.js';
import {
  canMutateOrganizationMarketplacePolicy,
  canReadOrganizationMarketplacePolicy,
  type OrganizationPolicyActor,
} from './current-organization.js';

/**
 * Repository port needed by the organization marketplace policy API service.
 */
export interface OrganizationMarketplacePolicyRepository {
  listPolicyTemplates(): readonly OrganizationMarketplacePolicyTemplate[];

  upsertPolicy(
    input: UpsertOrganizationMarketplacePolicyInput,
  ): Promise<StoredOrganizationMarketplacePolicy>;

  applyTemplate(
    input: ApplyOrganizationMarketplacePolicyTemplateInput,
  ): Promise<StoredOrganizationMarketplacePolicy>;

  findPolicyForUser(
    input: FindOrganizationMarketplacePolicyForUserInput,
  ): Promise<OrganizationMarketplacePolicyForUser | null>;

  findPolicyForOrganization(
    input: FindOrganizationMarketplacePolicyForOrganizationInput,
  ): Promise<OrganizationMarketplacePolicyForOrganization | null>;
}

/**
 * Dependencies for organization marketplace policy API operations.
 */
export interface OrganizationMarketplacePolicyServiceOptions {
  readonly config: PineConfig;
  readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  readonly repository: OrganizationMarketplacePolicyRepository;
  readonly auditWriter: AuditEventWriter;
}

/**
 * Session context passed from route handlers to the policy service.
 */
export interface OrganizationMarketplacePolicyRequestContext {
  readonly requestId: string;
  readonly sessionCookieValue: string | null | undefined;
}

/**
 * Safe policy read/mutation response returned by the service.
 */
export interface OrganizationMarketplacePolicyResult {
  readonly organization: StoredPineOrganization;
  readonly environment: EndpointEnvironment;
  readonly policy: StoredOrganizationMarketplacePolicy | null;
}

/**
 * Safe policy mutation response returned by the service.
 */
export interface OrganizationMarketplacePolicyMutationResult
  extends OrganizationMarketplacePolicyResult {
  readonly updateSummary: {
    readonly status: 'updated';
  };
}

/**
 * Safe service error surfaced by organization marketplace policy routes.
 */
export class OrganizationMarketplacePolicyServiceError extends Error {
  constructor(
    readonly statusCode: 400 | 401 | 403 | 503,
    readonly error: string,
    readonly message: string,
    readonly reason?: string,
  ) {
    super(message);
    this.name = 'OrganizationMarketplacePolicyServiceError';
  }
}

/**
 * Application service for organization marketplace policy admin APIs.
 */
export class OrganizationMarketplacePolicyService {
  private readonly config: PineConfig;
  private readonly authService: Pick<ApiAuthService, 'resolveSession'>;
  private readonly repository: OrganizationMarketplacePolicyRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  constructor(options: OrganizationMarketplacePolicyServiceOptions) {
    this.config = options.config;
    this.authService = options.authService;
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.environment = options.config.environment;
  }

  /**
   * Lists code-owned marketplace policy templates for policy administrators.
   */
  async listTemplates(
    context: OrganizationMarketplacePolicyRequestContext,
  ): Promise<readonly OrganizationMarketplacePolicyTemplate[]> {
    const actor = await this.requireActor(context);
    if (!canReadOrganizationMarketplacePolicy(actor.user)) {
      await this.writeAccessDeniedAudit({ actor });
      throw forbidden('organization_policy_role_required');
    }

    if (!isPinePolicyReader(actor)) {
      await this.requireAdminMembership(
        actor,
        await this.resolveCurrentOrganizationMembership(actor),
      );
    }

    return this.repository.listPolicyTemplates();
  }

  /**
   * Reads the active organization marketplace policy for the current actor.
   */
  async getPolicy(input: {
    readonly context: OrganizationMarketplacePolicyRequestContext;
    readonly organizationId: string;
  }): Promise<OrganizationMarketplacePolicyResult> {
    const actor = await this.requireActor(input.context);
    const resolved = await this.resolveOrganizationForRead(actor, input.organizationId);

    return {
      organization: resolved.organization,
      environment: this.environment,
      policy: resolved.policy,
    };
  }

  /**
   * Upserts explicit marketplace policy rules and writes a safe allow audit event.
   */
  async updatePolicy(input: {
    readonly context: OrganizationMarketplacePolicyRequestContext;
    readonly organizationId: string;
    readonly policy: OrganizationMarketplacePolicyUpdateInput;
  }): Promise<OrganizationMarketplacePolicyMutationResult> {
    const actor = await this.requireActor(input.context);
    const resolved = await this.resolveOrganizationForMutation(actor, input.organizationId);

    try {
      const policy = await this.repository.upsertPolicy({
        organizationId: input.organizationId,
        environment: this.environment,
        actorUserId: actor.user.id,
        ...input.policy,
      });
      // No shared transaction spans policy storage and audit storage; write only completed audits after mutation.
      await this.writePolicyAudit({
        eventType: 'organization.marketplace_policy_updated',
        actor,
        organization: resolved.organization,
        decision: 'allow',
        reasonCode: 'organization_policy_updated',
      });

      return {
        organization: resolved.organization,
        environment: this.environment,
        policy,
        updateSummary: { status: 'updated' },
      };
    } catch (error) {
      throw mapRepositoryError(error);
    }
  }

  /**
   * Applies a code-owned policy template and writes a safe allow audit event.
   */
  async applyTemplate(input: {
    readonly context: OrganizationMarketplacePolicyRequestContext;
    readonly organizationId: string;
    readonly templateKey: ApplyOrganizationMarketplacePolicyTemplateInput['templateKey'];
  }): Promise<OrganizationMarketplacePolicyMutationResult> {
    const actor = await this.requireActor(input.context);
    const resolved = await this.resolveOrganizationForMutation(actor, input.organizationId);

    try {
      const policy = await this.repository.applyTemplate({
        organizationId: input.organizationId,
        environment: this.environment,
        actorUserId: actor.user.id,
        templateKey: input.templateKey,
      });
      // No shared transaction spans policy storage and audit storage; write only completed audits after mutation.
      await this.writePolicyAudit({
        eventType: 'organization.marketplace_policy_template_applied',
        actor,
        organization: resolved.organization,
        decision: 'allow',
        reasonCode: 'organization_policy_template_applied',
        templateKey: input.templateKey,
      });

      return {
        organization: resolved.organization,
        environment: this.environment,
        policy,
        updateSummary: { status: 'updated' },
      };
    } catch (error) {
      throw mapRepositoryError(error);
    }
  }

  private async requireActor(
    context: OrganizationMarketplacePolicyRequestContext,
  ): Promise<OrganizationPolicyActor> {
    try {
      const currentUser = await resolveCurrentUser({
        config: this.config,
        authService: this.authService,
        requestId: context.requestId,
        sessionCookieValue: context.sessionCookieValue,
      });

      if (!currentUser.authenticated) {
        throw new OrganizationMarketplacePolicyServiceError(
          401,
          'authentication_required',
          'Sign in to Pine Connect to access organization policy.',
        );
      }

      return {
        user: currentUser.user,
        requestId: context.requestId,
      };
    } catch (error) {
      if (error instanceof OrganizationMarketplacePolicyServiceError) {
        throw error;
      }
      if (error instanceof CurrentUserResolutionError) {
        throw new OrganizationMarketplacePolicyServiceError(
          503,
          'authentication_unavailable',
          'Pine Connect could not verify your session. Try again shortly.',
        );
      }
      throw error;
    }
  }

  private async resolveOrganizationForRead(
    actor: OrganizationPolicyActor,
    organizationId: string,
  ): Promise<OrganizationMarketplacePolicyForOrganization> {
    if (!canReadOrganizationMarketplacePolicy(actor.user)) {
      await this.writeAccessDeniedAudit({ actor });
      throw forbidden('organization_policy_role_required');
    }

    if (isPinePolicyReader(actor)) {
      return this.resolveOrganizationPolicyByOrganization(actor, organizationId);
    }

    return this.requireAdminMembership(
      actor,
      await this.resolveOrganizationMembership(actor, organizationId),
    );
  }

  private async resolveOrganizationForMutation(
    actor: OrganizationPolicyActor,
    organizationId: string,
  ): Promise<OrganizationMarketplacePolicyForUser> {
    if (
      !canMutateOrganizationMarketplacePolicy(actor.user) ||
      !actor.user.roles.includes('organization_admin')
    ) {
      await this.writeAccessDeniedAudit({ actor });
      throw forbidden('organization_policy_role_required');
    }

    const resolved = await this.resolveOrganizationMembership(actor, organizationId);
    if (resolved.membership.role !== 'admin') {
      await this.writeAccessDeniedAudit({
        actor,
        organization: resolved.organization,
      });
      throw forbidden('organization_admin_membership_required');
    }

    return resolved;
  }

  private async requireAdminMembership(
    actor: OrganizationPolicyActor,
    resolved: OrganizationMarketplacePolicyForUser,
  ): Promise<OrganizationMarketplacePolicyForUser> {
    if (resolved.membership.role !== 'admin') {
      await this.writeAccessDeniedAudit({
        actor,
        organization: resolved.organization,
      });
      throw forbidden('organization_admin_membership_required');
    }

    return resolved;
  }

  private async resolveOrganizationPolicyByOrganization(
    actor: OrganizationPolicyActor,
    organizationId: string,
  ): Promise<OrganizationMarketplacePolicyForOrganization> {
    try {
      const resolved = await this.repository.findPolicyForOrganization({
        organizationId,
        environment: this.environment,
      });

      if (resolved === null) {
        await this.writeAccessDeniedAudit({ actor });
        throw forbidden('organization_policy_access_denied');
      }

      return resolved;
    } catch (error) {
      if (error instanceof OrganizationMarketplacePolicyServiceError) {
        throw error;
      }
      throw unavailable();
    }
  }

  private async resolveOrganizationMembership(
    actor: OrganizationPolicyActor,
    organizationId: string,
  ): Promise<OrganizationMarketplacePolicyForUser> {
    try {
      const resolved = await this.repository.findPolicyForUser({
        userId: actor.user.id,
        organizationId,
        environment: this.environment,
      });

      if (resolved === null) {
        await this.writeAccessDeniedAudit({ actor });
        throw forbidden('organization_membership_required');
      }

      return resolved;
    } catch (error) {
      if (error instanceof OrganizationMarketplacePolicyServiceError) {
        throw error;
      }
      throw unavailable();
    }
  }

  private async resolveCurrentOrganizationMembership(
    actor: OrganizationPolicyActor,
  ): Promise<OrganizationMarketplacePolicyForUser> {
    try {
      const resolved = await this.repository.findPolicyForUser({
        userId: actor.user.id,
        environment: this.environment,
      });

      if (resolved === null) {
        await this.writeAccessDeniedAudit({ actor });
        throw forbidden('organization_membership_required');
      }

      return resolved;
    } catch (error) {
      if (error instanceof OrganizationMarketplacePolicyServiceError) {
        throw error;
      }
      throw unavailable();
    }
  }

  private async writeAccessDeniedAudit(input: {
    readonly actor: OrganizationPolicyActor;
    readonly organization?: Pick<StoredPineOrganization, 'id' | 'slug'>;
  }): Promise<void> {
    await this.writePolicyAudit({
      eventType: 'organization.marketplace_policy_access_denied',
      actor: input.actor,
      organization: input.organization ?? null,
      decision: 'deny',
      reasonCode: 'organization_policy_access_denied',
    });
  }

  private async writePolicyAudit(input: {
    readonly eventType:
      | 'organization.marketplace_policy_updated'
      | 'organization.marketplace_policy_template_applied'
      | 'organization.marketplace_policy_access_denied';
    readonly actor: OrganizationPolicyActor;
    readonly organization: Pick<StoredPineOrganization, 'id' | 'slug'> | null;
    readonly decision: 'allow' | 'deny';
    readonly reasonCode:
      | 'organization_policy_updated'
      | 'organization_policy_template_applied'
      | 'organization_policy_access_denied';
    readonly templateKey?: ApplyOrganizationMarketplacePolicyTemplateInput['templateKey'];
  }): Promise<void> {
    const organizationResolved = input.organization !== null;
    const organizationId = input.organization?.id ?? null;
    const organizationSlug = input.organization?.slug;

    await this.auditWriter.write({
      eventType: input.eventType,
      actorUserId: input.actor.user.id,
      targetType: 'organization_marketplace_policy',
      targetId: organizationId,
      requestId: input.actor.requestId,
      environment: this.environment,
      decision: input.decision,
      reason: input.reasonCode,
      metadata: {
        organizationResolved,
        organizationId,
        ...(organizationSlug === undefined ? {} : { organizationSlug }),
        environment: this.environment,
        ...(input.templateKey ? { templateKey: input.templateKey } : {}),
        decision: input.decision,
        reasonCode: input.reasonCode,
      },
    });
  }
}

/**
 * Explicit policy update input accepted after route-level validation.
 */
export type OrganizationMarketplacePolicyUpdateInput = Omit<
  UpsertOrganizationMarketplacePolicyInput,
  'organizationId' | 'environment' | 'actorUserId'
>;

function forbidden(reason: string): OrganizationMarketplacePolicyServiceError {
  return new OrganizationMarketplacePolicyServiceError(
    403,
    'organization_marketplace_policy_forbidden',
    'Your Pine Connect account cannot access that organization policy.',
    reason,
  );
}

function unavailable(): OrganizationMarketplacePolicyServiceError {
  return new OrganizationMarketplacePolicyServiceError(
    503,
    'organization_marketplace_policy_unavailable',
    'Pine Connect could not complete that organization policy request right now.',
  );
}

function mapRepositoryError(error: unknown): OrganizationMarketplacePolicyServiceError {
  if (error instanceof OrganizationPolicyRepositoryError) {
    return new OrganizationMarketplacePolicyServiceError(
      400,
      'invalid_organization_marketplace_policy_input',
      'Pine Connect could not validate that organization policy request.',
    );
  }

  return unavailable();
}

function isPinePolicyReader(actor: OrganizationPolicyActor): boolean {
  return (
    actor.user.roles.includes('pine_admin') ||
    actor.user.roles.includes('pine_security_admin') ||
    actor.user.roles.includes('pine_readonly_admin')
  );
}
