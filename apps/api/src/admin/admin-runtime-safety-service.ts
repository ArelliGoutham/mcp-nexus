import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import type { KillSwitchScope, RateLimitScopeKind, RiskClass } from '@pine-connect/security';
import type { CurrentUserDetails } from '../auth/current-user.js';
import { resolveAdminAccess } from './admin-rbac.js';

type SafeAuditMetadata = Record<string, string | number | boolean | null>;

/**
 * Actor context used by server-side runtime safety authorization and audit.
 */
export interface AdminRuntimeSafetyActor {
  /** Current authenticated Pine Connect user. */
  readonly user: CurrentUserDetails;
  /** Request correlation identifier written to audit events. */
  readonly requestId: string;
}

/**
 * Safe filters accepted by the runtime safety admin read surface.
 */
export interface AdminRuntimeSafetyControlFilters {
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly active?: boolean;
  readonly riskClass?: RiskClass;
}

/**
 * Safe kill-switch DTO returned to admin callers.
 */
export interface AdminRuntimeSafetyKillSwitchDto {
  readonly id: string;
  readonly scope: KillSwitchScope;
  readonly environment: PineEnvironment;
  readonly providerSlug: string;
  readonly mcpServerSlug: string | null;
  readonly endpointId: string | null;
  readonly toolWireName: string | null;
  readonly active: boolean;
  readonly createdAt?: Date;
  readonly deactivatedAt?: Date | null;
}

/**
 * Repository kill-switch record. Extra fields are tolerated so the service can
 * strip unsafe storage details before returning DTOs or writing audit metadata.
 */
export interface AdminRuntimeSafetyKillSwitchRecord extends AdminRuntimeSafetyKillSwitchDto {
  readonly reason?: string;
  readonly createdByUserId?: string;
  readonly deactivatedByUserId?: string | null;
  readonly riskClass?: RiskClass;
  readonly [key: string]: unknown;
}

/**
 * Safe rate-limit policy DTO returned to admin callers.
 */
export interface AdminRuntimeSafetyRateLimitPolicyDto {
  readonly id: string;
  readonly environment: PineEnvironment;
  readonly riskClass: RiskClass;
  readonly scopeKind: RateLimitScopeKind;
  readonly providerSlug: string | null;
  readonly mcpServerSlug: string | null;
  readonly endpointId: string | null;
  readonly toolWireName: string | null;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly active: boolean;
  readonly createdAt?: Date;
  readonly updatedAt?: Date;
}

/**
 * Repository rate-limit record. Extra fields are tolerated so unsafe storage
 * details cannot leak through service DTO mapping.
 */
export interface AdminRuntimeSafetyRateLimitPolicyRecord
  extends AdminRuntimeSafetyRateLimitPolicyDto {
  readonly [key: string]: unknown;
}

/**
 * Safe runtime safety controls returned by the admin service.
 */
export interface AdminRuntimeSafetyControlsDto {
  readonly killSwitches: readonly AdminRuntimeSafetyKillSwitchDto[];
  readonly rateLimitPolicies: readonly AdminRuntimeSafetyRateLimitPolicyDto[];
}

/**
 * Input for activating a runtime kill switch.
 */
export interface AdminActivateKillSwitchInput {
  readonly scope: KillSwitchScope;
  readonly providerSlug: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly reason: string;
  readonly riskClass?: RiskClass;
}

/**
 * Input for upserting a runtime rate-limit policy.
 */
export interface AdminUpsertRateLimitPolicyInput {
  readonly policyId?: string;
  readonly riskClass: RiskClass;
  readonly scopeKind: RateLimitScopeKind;
  readonly providerSlug?: string;
  readonly mcpServerSlug?: string;
  readonly endpointId?: string;
  readonly toolWireName?: string;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly active: boolean;
}

export interface AdminRuntimeSafetyListRepositoryInput
  extends AdminRuntimeSafetyControlFilters {
  readonly environment: PineEnvironment;
}

export interface AdminRuntimeSafetyActivateRepositoryInput
  extends AdminActivateKillSwitchInput {
  readonly environment: PineEnvironment;
  readonly createdByUserId: string;
}

export interface AdminRuntimeSafetyDeactivateRepositoryInput {
  readonly environment: PineEnvironment;
  readonly deactivatedByUserId: string;
}

export interface AdminRuntimeSafetyUpsertPolicyRepositoryInput
  extends AdminUpsertRateLimitPolicyInput {
  readonly environment: PineEnvironment;
}

/**
 * Narrow repository port needed by the admin runtime safety service.
 */
export interface AdminRuntimeSafetyRepository {
  listRuntimeSafetyControls(
    input: AdminRuntimeSafetyListRepositoryInput,
  ): Promise<{
    readonly killSwitches: readonly AdminRuntimeSafetyKillSwitchRecord[];
    readonly rateLimitPolicies: readonly AdminRuntimeSafetyRateLimitPolicyRecord[];
  }>;

  activateKillSwitch(
    input: AdminRuntimeSafetyActivateRepositoryInput,
  ): Promise<AdminRuntimeSafetyKillSwitchRecord>;

  deactivateKillSwitch(
    id: string,
    input: AdminRuntimeSafetyDeactivateRepositoryInput,
  ): Promise<AdminRuntimeSafetyKillSwitchRecord | null>;

  upsertRateLimitPolicy(
    input: AdminRuntimeSafetyUpsertPolicyRepositoryInput,
  ): Promise<AdminRuntimeSafetyRateLimitPolicyRecord | null>;
}

/**
 * Dependencies for the admin runtime safety service.
 */
export interface AdminRuntimeSafetyServiceOptions {
  readonly repository: AdminRuntimeSafetyRepository;
  readonly auditWriter: AuditEventWriter;
  readonly environment: PineEnvironment;
}

/**
 * Safe authorization error for denied admin runtime safety actions.
 */
export class AdminRuntimeSafetyAccessDeniedError extends Error {
  constructor() {
    super('Forbidden admin runtime safety operation.');
    this.name = 'AdminRuntimeSafetyAccessDeniedError';
  }
}

/**
 * Application service for server-authorized runtime kill-switch and rate-limit
 * admin controls.
 */
export class AdminRuntimeSafetyService {
  private readonly repository: AdminRuntimeSafetyRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  constructor(options: AdminRuntimeSafetyServiceOptions) {
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
  }

  async listRuntimeSafetyControls(
    actor: AdminRuntimeSafetyActor,
    filters: AdminRuntimeSafetyControlFilters,
  ): Promise<AdminRuntimeSafetyControlsDto> {
    const access = resolveAdminAccess(actor.user);
    if (!access.canReadRuntimeSafety) {
      throw new AdminRuntimeSafetyAccessDeniedError();
    }

    const controls = await this.repository.listRuntimeSafetyControls({
      ...filters,
      environment: this.environment,
    });

    return {
      killSwitches: controls.killSwitches.map(toKillSwitchDto),
      rateLimitPolicies: controls.rateLimitPolicies.map(toRateLimitPolicyDto),
    };
  }

  async activateKillSwitch(
    actor: AdminRuntimeSafetyActor,
    input: AdminActivateKillSwitchInput,
  ): Promise<AdminRuntimeSafetyKillSwitchDto> {
    const access = resolveAdminAccess(actor.user);
    if (!access.canActivateRuntimeSafetyKillSwitch) {
      throw new AdminRuntimeSafetyAccessDeniedError();
    }

    const killSwitch = await this.repository.activateKillSwitch({
      ...input,
      environment: this.environment,
      createdByUserId: actor.user.id,
    });
    const dto = toKillSwitchDto(killSwitch);

    await this.auditWriter.write({
      eventType: 'admin.kill_switch_activated',
      actorUserId: actor.user.id,
      targetType: 'runtime_kill_switch',
      targetId: dto.id,
      requestId: actor.requestId,
      environment: this.environment,
      decision: 'allow',
      reason: 'admin.kill_switch_activated',
      metadata: killSwitchAuditMetadata(dto, input.riskClass ?? killSwitch.riskClass),
    });

    return dto;
  }

  async deactivateKillSwitch(
    actor: AdminRuntimeSafetyActor,
    id: string,
  ): Promise<AdminRuntimeSafetyKillSwitchDto | null> {
    const access = resolveAdminAccess(actor.user);
    if (!access.canDeactivateRuntimeSafetyKillSwitch) {
      throw new AdminRuntimeSafetyAccessDeniedError();
    }

    const killSwitch = await this.repository.deactivateKillSwitch(id, {
      environment: this.environment,
      deactivatedByUserId: actor.user.id,
    });
    if (killSwitch === null) {
      return null;
    }
    const dto = toKillSwitchDto(killSwitch);

    await this.auditWriter.write({
      eventType: 'admin.kill_switch_deactivated',
      actorUserId: actor.user.id,
      targetType: 'runtime_kill_switch',
      targetId: dto.id,
      requestId: actor.requestId,
      environment: this.environment,
      decision: 'allow',
      reason: 'admin.kill_switch_deactivated',
      metadata: killSwitchAuditMetadata(dto, killSwitch.riskClass),
    });

    return dto;
  }

  async upsertRateLimitPolicy(
    actor: AdminRuntimeSafetyActor,
    input: AdminUpsertRateLimitPolicyInput,
  ): Promise<AdminRuntimeSafetyRateLimitPolicyDto | null> {
    const access = resolveAdminAccess(actor.user);
    if (!access.canUpdateRuntimeSafetyPolicy) {
      throw new AdminRuntimeSafetyAccessDeniedError();
    }

    const policy = await this.repository.upsertRateLimitPolicy({
      ...input,
      environment: this.environment,
    });
    if (policy === null) {
      return null;
    }

    const dto = toRateLimitPolicyDto(policy);

    await this.auditWriter.write({
      eventType: 'admin.rate_limit_policy_updated',
      actorUserId: actor.user.id,
      targetType: 'runtime_rate_limit_policy',
      targetId: dto.id,
      requestId: actor.requestId,
      environment: this.environment,
      decision: 'allow',
      reason: 'admin.rate_limit_policy_updated',
      metadata: rateLimitPolicyAuditMetadata(dto),
    });

    return dto;
  }
}

function toKillSwitchDto(
  record: AdminRuntimeSafetyKillSwitchRecord,
): AdminRuntimeSafetyKillSwitchDto {
  const dto: AdminRuntimeSafetyKillSwitchDto = {
    id: record.id,
    scope: record.scope,
    environment: record.environment,
    providerSlug: record.providerSlug,
    mcpServerSlug: record.mcpServerSlug ?? null,
    endpointId: record.endpointId ?? null,
    toolWireName: record.toolWireName ?? null,
    active: record.active,
    deactivatedAt: record.deactivatedAt ?? null,
  };

  if (record.createdAt !== undefined) {
    return { ...dto, createdAt: record.createdAt };
  }

  return dto;
}

function toRateLimitPolicyDto(
  record: AdminRuntimeSafetyRateLimitPolicyRecord,
): AdminRuntimeSafetyRateLimitPolicyDto {
  const dto: AdminRuntimeSafetyRateLimitPolicyDto = {
    id: record.id,
    environment: record.environment,
    riskClass: record.riskClass,
    scopeKind: record.scopeKind,
    providerSlug: record.providerSlug ?? null,
    mcpServerSlug: record.mcpServerSlug ?? null,
    endpointId: record.endpointId ?? null,
    toolWireName: record.toolWireName ?? null,
    limit: record.limit,
    windowSeconds: record.windowSeconds,
    active: record.active,
  };

  return {
    ...dto,
    ...(record.createdAt !== undefined ? { createdAt: record.createdAt } : {}),
    ...(record.updatedAt !== undefined ? { updatedAt: record.updatedAt } : {}),
  };
}

function killSwitchAuditMetadata(
  killSwitch: AdminRuntimeSafetyKillSwitchDto,
  riskClass: RiskClass | undefined,
): SafeAuditMetadata {
  const metadata: SafeAuditMetadata = {
    providerSlug: killSwitch.providerSlug,
    environment: killSwitch.environment,
    scope: killSwitch.scope,
    killSwitchId: killSwitch.id,
  };
  addString(metadata, 'mcpServerSlug', killSwitch.mcpServerSlug);
  addString(metadata, 'endpointId', killSwitch.endpointId);
  addString(metadata, 'toolWireName', killSwitch.toolWireName);
  addString(metadata, 'riskClass', riskClass ?? null);

  return metadata;
}

function rateLimitPolicyAuditMetadata(
  policy: AdminRuntimeSafetyRateLimitPolicyDto,
): SafeAuditMetadata {
  const metadata: SafeAuditMetadata = {
    environment: policy.environment,
    scopeKind: policy.scopeKind,
    policyId: policy.id,
    riskClass: policy.riskClass,
    limit: policy.limit,
    windowSeconds: policy.windowSeconds,
    active: policy.active,
  };
  addString(metadata, 'providerSlug', policy.providerSlug);
  addString(metadata, 'mcpServerSlug', policy.mcpServerSlug);
  addString(metadata, 'endpointId', policy.endpointId);
  addString(metadata, 'toolWireName', policy.toolWireName);

  return metadata;
}

function addString(metadata: SafeAuditMetadata, key: string, value: string | null): void {
  if (value !== null) {
    metadata[key] = value;
  }
}
