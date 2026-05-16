import {
  isSensitiveMetadataStringValue,
  type AuditDecision,
  type AuditEventType,
  type AuditEventWriter,
} from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';
import {
  type GrantMarketplaceVerificationBadgeInput,
  type RevokeMarketplaceVerificationBadgeInput,
  type StoredMarketplaceListing,
  type StoredMarketplaceVerificationBadge,
} from '@pine-connect/db';
import {
  canGrantMarketplaceBadgeForEnvironment,
  canGrantMarketplaceBadgeForListingStatus,
  endpointEnvironments,
  getMarketplaceVerificationBadge,
  isMarketplaceVerificationBadgeKey,
  marketplaceVerificationBadgeCatalog,
  marketplaceVerificationBadgeKeys,
  type EndpointEnvironment,
  type MarketplaceVerificationBadgeDefinition,
  type MarketplaceVerificationBadgeKey,
} from '@pine-connect/registry';
import type { CurrentUserDetails } from '../auth/current-user.js';
import { resolveAdminAccess } from './admin-rbac.js';
import { buildSafeReviewComment } from './admin-review-workflow-service.js';

/**
 * Repository surface needed by admin marketplace verification badge APIs.
 */
export interface AdminMarketplaceBadgeRepository {
  findForAdmin(listingId: string): Promise<StoredMarketplaceListing | null>;

  listBadgesForAdmin(
    listingId: string,
  ): Promise<readonly StoredMarketplaceVerificationBadge[]>;

  getBadgeGrantEligibility(input: {
    readonly listingId: string;
    readonly badgeKey: MarketplaceVerificationBadgeKey;
    readonly environment: EndpointEnvironment;
  }): Promise<readonly AdminMarketplaceBadgeGrantBlockedReason[]>;

  grantBadge(
    input: GrantMarketplaceVerificationBadgeInput,
  ): Promise<StoredMarketplaceVerificationBadge>;

  revokeBadge(
    input: RevokeMarketplaceVerificationBadgeInput,
  ): Promise<StoredMarketplaceVerificationBadge | null>;
}

/**
 * Dependencies for admin marketplace verification badge operations.
 */
export interface AdminMarketplaceBadgeServiceOptions {
  readonly repository: AdminMarketplaceBadgeRepository;
  readonly auditWriter: AuditEventWriter;
  readonly environment: PineEnvironment;
}

/**
 * Authenticated admin actor context for marketplace badge operations.
 */
export interface AdminMarketplaceBadgeActor {
  readonly user: CurrentUserDetails;
  readonly requestId: string;
}

/**
 * Safe reason code explaining why a badge grant is blocked by catalog/listing policy.
 */
export type AdminMarketplaceBadgeGrantBlockedReason =
  | 'listing_status_not_eligible'
  | 'environment_not_eligible'
  | 'listing_environment_not_targeted'
  | 'provider_inactive'
  | 'mcp_server_inactive';

/**
 * Safe forbidden error for marketplace verification badge operations.
 */
export class AdminMarketplaceBadgeForbiddenError extends Error {
  readonly code = 'marketplace_badge_forbidden';

  constructor(readonly reasonCode: string) {
    super('Forbidden marketplace verification badge operation.');
    this.name = 'AdminMarketplaceBadgeForbiddenError';
  }
}

/**
 * Safe input error for invalid or unsafe marketplace verification badge requests.
 */
export class AdminMarketplaceBadgeInvalidInputError extends Error {
  readonly code = 'marketplace_badge_invalid_input';

  constructor(readonly reasonCode: string) {
    super('Invalid marketplace verification badge input.');
    this.name = 'AdminMarketplaceBadgeInvalidInputError';
  }
}

/**
 * Safe conflict error for duplicate active badge grants.
 */
export class AdminMarketplaceBadgeConflictError extends Error {
  readonly code = 'marketplace_badge_conflict';

  constructor(readonly reasonCode: string) {
    super('Conflicting marketplace verification badge operation.');
    this.name = 'AdminMarketplaceBadgeConflictError';
  }
}

/**
 * Safe not-grantable error for catalog and listing state policy denials.
 */
export class AdminMarketplaceBadgeNotGrantableError extends Error {
  readonly code = 'marketplace_badge_not_grantable';

  constructor(readonly reasons: readonly AdminMarketplaceBadgeGrantBlockedReason[]) {
    super('Marketplace verification badge cannot be granted for this listing.');
    this.name = 'AdminMarketplaceBadgeNotGrantableError';
  }
}

/**
 * Safe not-found error for badge records scoped to a marketplace listing.
 */
export class AdminMarketplaceBadgeNotFoundError extends Error {
  readonly code = 'marketplace_badge_not_found';

  constructor() {
    super('Marketplace verification badge not found.');
    this.name = 'AdminMarketplaceBadgeNotFoundError';
  }
}

/**
 * Application service for Pine admin marketplace verification badge operations.
 */
export class AdminMarketplaceBadgeService {
  private readonly repository: AdminMarketplaceBadgeRepository;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;

  constructor(options: AdminMarketplaceBadgeServiceOptions) {
    this.repository = options.repository;
    this.auditWriter = options.auditWriter;
    this.environment = options.environment;
  }

  /**
   * Lists active and revoked badge history plus the code-owned badge catalog.
   */
  async list(input: {
    readonly actor: AdminMarketplaceBadgeActor;
    readonly listingId: string;
  }): Promise<AdminMarketplaceBadgeListResult | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const badges = await this.repository.listBadgesForAdmin(input.listingId);

    return {
      badges,
      catalog: marketplaceBadgeCatalogEntries(),
    };
  }

  /**
   * Grants a safe badge after role, catalog, listing state, and evidence gates.
   */
  async grant(input: {
    readonly actor: AdminMarketplaceBadgeActor;
    readonly listingId: string;
    readonly badgeKey: string;
    readonly environment: string;
    readonly evidenceSummary: string;
  }): Promise<StoredMarketplaceVerificationBadge | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const badge = this.requireBadge(input.badgeKey);
    const environment = this.requireEnvironment(input.environment);
    const priorBadges = await this.repository.listBadgesForAdmin(input.listingId);

    await this.assertCanMutateBadge({
      actor: input.actor,
      listing,
      badge,
      environment,
      action: 'grant',
    });

    const localBlockedReasons = badgeGrantBlockedReasons({
      listing,
      badgeKey: badge.key,
      environment,
    });
    const repositoryBlockedReasons = await this.repository.getBadgeGrantEligibility({
      listingId: input.listingId,
      badgeKey: badge.key,
      environment,
    });
    const blockedReasons = [
      ...new Set([...localBlockedReasons, ...repositoryBlockedReasons]),
    ];
    if (blockedReasons.length > 0) {
      await this.writeGrantAudit({
        decision: 'deny',
        actor: input.actor,
        listing,
        badgeKey: badge.key,
        environment,
        reasonCode: blockedReasons[0] ?? 'marketplace_badge_not_grantable',
      });
      throw new AdminMarketplaceBadgeNotGrantableError(blockedReasons);
    }

    let evidenceSummary: string;
    try {
      evidenceSummary = normalizeBadgeEvidenceSummary(input.evidenceSummary);
    } catch (error) {
      if (error instanceof AdminMarketplaceBadgeInvalidInputError) {
        await this.writeGrantAudit({
          decision: 'deny',
          actor: input.actor,
          listing,
          badgeKey: badge.key,
          environment,
          reasonCode: error.reasonCode,
        });
      }
      throw error;
    }

    let granted: StoredMarketplaceVerificationBadge;
    try {
      granted = await this.repository.grantBadge({
        listingId: input.listingId,
        badgeKey: badge.key,
        environment,
        evidenceSummary,
        grantedByUserId: input.actor.user.id,
      });
    } catch (error) {
      await this.writeGrantAudit({
        decision: 'deny',
        actor: input.actor,
        listing,
        badgeKey: badge.key,
        environment,
        reasonCode: safeRepositoryBadgeReason(error),
      });

      throw toSafeBadgeRepositoryError(error);
    }

    try {
      await this.writeGrantAudit({
        decision: 'allow',
        actor: input.actor,
        listing,
        badgeKey: badge.key,
        environment,
        fromStatus: priorBadges.some(
          (priorBadge) =>
            priorBadge.badgeKey === badge.key &&
            priorBadge.environment === environment &&
            priorBadge.status === 'revoked',
        )
          ? 'revoked'
          : 'missing',
        toStatus: 'active',
        targetBadgeId: granted.id,
        reasonCode: 'marketplace_badge_granted',
      });
    } catch {
      // The badge mutation has already committed; never emit a deny event for a successful grant.
    }

    return granted;
  }

  /**
   * Revokes an active badge after role and sensitivity gates.
   */
  async revoke(input: {
    readonly actor: AdminMarketplaceBadgeActor;
    readonly listingId: string;
    readonly badgeId: string;
    readonly reason: string;
  }): Promise<StoredMarketplaceVerificationBadge | null> {
    const listing = await this.repository.findForAdmin(input.listingId);
    if (listing === null) {
      return null;
    }

    const badges = await this.repository.listBadgesForAdmin(input.listingId);
    const existing = badges.find((badge) => badge.id === input.badgeId) ?? null;
    if (existing === null || existing.status !== 'active') {
      await this.writeRevokeAudit({
        decision: 'deny',
        actor: input.actor,
        listing,
        badgeKey: existing?.badgeKey ?? 'identity_verified',
        environment: existing?.environment ?? listing.targetEnvironments[0] ?? 'local',
        targetBadgeId: input.badgeId,
        reasonCode: 'marketplace_badge_not_found',
      });
      throw new AdminMarketplaceBadgeNotFoundError();
    }

    const badge = this.requireBadge(existing.badgeKey);
    await this.assertCanMutateBadge({
      actor: input.actor,
      listing,
      badge,
      environment: existing.environment,
      action: 'revoke',
    });
    try {
      normalizeBadgeMutationReason(input.reason);
    } catch (error) {
      if (error instanceof AdminMarketplaceBadgeInvalidInputError) {
        await this.writeRevokeAudit({
          decision: 'deny',
          actor: input.actor,
          listing,
          badgeKey: existing.badgeKey,
          environment: existing.environment,
          targetBadgeId: input.badgeId,
          reasonCode: error.reasonCode,
        });
      }
      throw error;
    }

    const revoked = await this.repository.revokeBadge({
      listingId: input.listingId,
      badgeId: input.badgeId,
      revokedByUserId: input.actor.user.id,
    });
    if (revoked === null) {
      await this.writeRevokeAudit({
        decision: 'deny',
        actor: input.actor,
        listing,
        badgeKey: existing.badgeKey,
        environment: existing.environment,
        targetBadgeId: input.badgeId,
        reasonCode: 'marketplace_badge_not_found',
      });
      throw new AdminMarketplaceBadgeNotFoundError();
    }

    await this.writeRevokeAudit({
      decision: 'allow',
      actor: input.actor,
      listing,
      badgeKey: existing.badgeKey,
      environment: existing.environment,
      fromStatus: 'active',
      toStatus: 'revoked',
      targetBadgeId: revoked.id,
      reasonCode: 'marketplace_badge_revoked',
    });

    return revoked;
  }

  /**
   * Emits a best-effort safe audit event for badge route access denial.
   */
  async writeAccessDenied(input: {
    readonly actorUserId: string | null;
    readonly requestId: string;
    readonly listingId: string;
    readonly reasonCode: string;
  }): Promise<void> {
    try {
      const listing = await this.repository.findForAdmin(input.listingId);
      if (listing === null) {
        return;
      }

      await this.auditWriter.write({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        actorUserId: input.actorUserId,
        targetType: 'marketplace_listing',
        targetId: listing.id,
        requestId: input.requestId,
        environment: this.environment,
        decision: 'deny',
        reason: input.reasonCode,
        metadata: badgeAuditMetadata({
          listing,
          badgeKey: 'identity_verified',
          environment: listing.targetEnvironments[0] ?? 'local',
          action: 'access_denied',
          reasonCode: input.reasonCode,
        }),
      });
    } catch {
      return;
    }
  }

  private requireBadge(badgeKey: string): MarketplaceVerificationBadgeDefinition {
    const badge = getMarketplaceVerificationBadge(badgeKey);
    if (badge === null) {
      throw new AdminMarketplaceBadgeInvalidInputError('marketplace_badge_key_invalid');
    }

    return badge;
  }

  private requireEnvironment(environment: string): EndpointEnvironment {
    if (!endpointEnvironments.includes(environment as EndpointEnvironment)) {
      throw new AdminMarketplaceBadgeInvalidInputError(
        'marketplace_badge_environment_invalid',
      );
    }

    return environment as EndpointEnvironment;
  }

  private async assertCanMutateBadge(input: {
    readonly actor: AdminMarketplaceBadgeActor;
    readonly listing: StoredMarketplaceListing;
    readonly badge: MarketplaceVerificationBadgeDefinition;
    readonly environment: EndpointEnvironment;
    readonly action: 'grant' | 'revoke';
  }): Promise<void> {
    const access = resolveAdminAccess(input.actor.user);
    const hasSecurityAdmin = input.actor.user.roles.includes('pine_security_admin');
    const canMutate =
      input.badge.sensitivity === 'security_sensitive'
        ? hasSecurityAdmin
        : access.canMutateRegistry || hasSecurityAdmin;

    if (canMutate) {
      return;
    }

    const reasonCode =
      input.badge.sensitivity === 'security_sensitive'
        ? 'marketplace_badge_security_admin_required'
        : 'marketplace_badge_mutation_denied';

    try {
      await this.auditWriter.write({
        eventType: 'MARKETPLACE_BADGE_ACCESS_DENIED',
        actorUserId: input.actor.user.id,
        targetType: 'marketplace_listing',
        targetId: input.listing.id,
        requestId: input.actor.requestId,
        environment: this.environment,
        decision: 'deny',
        reason: reasonCode,
        metadata: badgeAuditMetadata({
          listing: input.listing,
          badgeKey: input.badge.key,
          environment: input.environment,
          action: 'access_denied',
          reasonCode,
        }),
      });
    } catch {
      // Access must remain denied even when denial audit storage is unavailable.
    }

    throw new AdminMarketplaceBadgeForbiddenError(reasonCode);
  }

  private async writeGrantAudit(input: BadgeMutationAuditInput): Promise<void> {
    await this.writeBadgeMutationAudit({
      ...input,
      eventType: 'MARKETPLACE_BADGE_GRANTED',
      action: 'grant',
    });
  }

  private async writeRevokeAudit(input: BadgeMutationAuditInput): Promise<void> {
    await this.writeBadgeMutationAudit({
      ...input,
      eventType: 'MARKETPLACE_BADGE_REVOKED',
      action: 'revoke',
    });
  }

  private async writeBadgeMutationAudit(
    input: BadgeMutationAuditInput & {
      readonly eventType: AuditEventType;
      readonly action: 'grant' | 'revoke';
    },
  ): Promise<void> {
    const isDenied = input.decision === 'deny';
    const action: 'grant' | 'revoke' | 'access_denied' = isDenied
      ? 'access_denied'
      : input.action;
    const metadataInput = {
      listing: input.listing,
      badgeKey: input.badgeKey,
      environment: input.environment,
      action,
      reasonCode: input.reasonCode,
      ...(!isDenied && input.fromStatus !== undefined
        ? { fromStatus: input.fromStatus }
        : {}),
      ...(!isDenied && input.toStatus !== undefined ? { toStatus: input.toStatus } : {}),
    };

    await this.auditWriter.write({
      eventType: isDenied ? 'MARKETPLACE_BADGE_ACCESS_DENIED' : input.eventType,
      actorUserId: input.actor.user.id,
      targetType: 'marketplace_verification_badge',
      targetId: input.targetBadgeId ?? input.listing.id,
      requestId: input.actor.requestId,
      environment: this.environment,
      decision: input.decision,
      reason: input.reasonCode,
      metadata: badgeAuditMetadata(metadataInput),
    });
  }
}

/**
 * Safe list result returned by admin badge reads.
 */
export interface AdminMarketplaceBadgeListResult {
  readonly badges: readonly StoredMarketplaceVerificationBadge[];
  readonly catalog: readonly MarketplaceVerificationBadgeDefinition[];
}

interface BadgeMutationAuditInput {
  readonly decision: AuditDecision;
  readonly actor: AdminMarketplaceBadgeActor;
  readonly listing: StoredMarketplaceListing;
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly environment: EndpointEnvironment;
  readonly fromStatus?: 'missing' | StoredMarketplaceVerificationBadge['status'];
  readonly toStatus?: StoredMarketplaceVerificationBadge['status'];
  readonly targetBadgeId?: string;
  readonly reasonCode: string;
}

function marketplaceBadgeCatalogEntries(): readonly MarketplaceVerificationBadgeDefinition[] {
  return marketplaceVerificationBadgeKeys.map((key) => marketplaceVerificationBadgeCatalog[key]);
}

function badgeGrantBlockedReasons(input: {
  readonly listing: StoredMarketplaceListing;
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly environment: EndpointEnvironment;
}): readonly AdminMarketplaceBadgeGrantBlockedReason[] {
  const reasons: AdminMarketplaceBadgeGrantBlockedReason[] = [];

  if (!canGrantMarketplaceBadgeForListingStatus(input.badgeKey, input.listing.status)) {
    reasons.push('listing_status_not_eligible');
  }
  if (!canGrantMarketplaceBadgeForEnvironment(input.badgeKey, input.environment)) {
    reasons.push('environment_not_eligible');
  }
  if (!input.listing.targetEnvironments.includes(input.environment)) {
    reasons.push('listing_environment_not_targeted');
  }

  return reasons;
}

function normalizeBadgeEvidenceSummary(value: string): string {
  const normalized = value.trim().replace(/\s+/gu, ' ');
  const reviewComment = buildSafeReviewComment({
    visibility: 'developer_visible',
    message: normalized,
  });

  if (
    reviewComment.status === 'denied' ||
    normalized.length > 500 ||
    isSensitiveMetadataStringValue(normalized) ||
    containsContactLikeValue(normalized) ||
    containsUnsafeEvidencePhrase(normalized) ||
    isJsonPayloadLike(normalized)
  ) {
    throw new AdminMarketplaceBadgeInvalidInputError('marketplace_badge_evidence_unsafe');
  }

  return reviewComment.comment.safeMessage;
}

function normalizeBadgeMutationReason(value: string): string {
  return normalizeBadgeEvidenceSummary(value);
}

function containsContactLikeValue(value: string): boolean {
  return (
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu.test(value) ||
    /\+?\d[\d\s().-]{7,}\d/u.test(value)
  );
}

function containsUnsafeEvidencePhrase(value: string): boolean {
  return /(?:raw\s+(?:provider\s+)?(?:token|payload|response|body|data|json)|(?:access|refresh|provider|session|id|api)\s*token|auth(?:orization)?\s*code|api[\s_-]*key|client[\s_-]*secret|shared[\s_-]+secret|standalone[\s_-]+secret|\bsecret\b|password|passwd|pwd|cookie|session\s*(?:id|token)?|raw\s+provider|provider\s+response|internal\s+incident|prompt\s+text)/iu.test(
    value,
  );
}

function isJsonPayloadLike(value: string): boolean {
  const trimmed = value.trim();
  if (
    !(
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    )
  ) {
    return false;
  }

  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function safeRepositoryBadgeReason(error: unknown): string {
  const code = errorCode(error);
  if (code === 'marketplace_verification_badge_conflict') {
    return 'marketplace_badge_conflict';
  }
  if (code === 'marketplace_verification_badge_not_grantable') {
    return firstStringArrayEntry(error, 'reasons') ?? 'marketplace_badge_not_grantable';
  }
  if (code === 'marketplace_verification_badge_evidence_unsafe') {
    return 'marketplace_badge_evidence_unsafe';
  }
  if (code === 'marketplace_verification_badge_key_invalid') {
    return 'marketplace_badge_key_invalid';
  }

  return 'marketplace_badge_repository_rejected';
}

function toSafeBadgeRepositoryError(error: unknown): Error {
  const code = errorCode(error);
  if (code === 'marketplace_verification_badge_conflict') {
    return new AdminMarketplaceBadgeConflictError('marketplace_badge_conflict');
  }
  if (code === 'marketplace_verification_badge_not_grantable') {
    const reasons = firstStringArray(error, 'reasons');
    return new AdminMarketplaceBadgeNotGrantableError(
      reasons.filter(isAdminMarketplaceBadgeGrantBlockedReason),
    );
  }
  if (
    code === 'marketplace_verification_badge_evidence_unsafe' ||
    code === 'marketplace_verification_badge_key_invalid'
  ) {
    return new AdminMarketplaceBadgeInvalidInputError(safeRepositoryBadgeReason(error));
  }

  return error instanceof Error ? error : new Error('Marketplace badge repository failed.');
}

function errorCode(error: unknown): string | null {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    const code = (error as { readonly code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }

  return null;
}

function firstStringArrayEntry(error: unknown, key: string): string | null {
  return firstStringArray(error, key)[0] ?? null;
}

function firstStringArray(error: unknown, key: string): readonly string[] {
  if (error === null || typeof error !== 'object' || !(key in error)) {
    return [];
  }
  const value = (error as Record<string, unknown>)[key];
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry): entry is string => typeof entry === 'string');
}

function isAdminMarketplaceBadgeGrantBlockedReason(
  reason: string,
): reason is AdminMarketplaceBadgeGrantBlockedReason {
  return (
    reason === 'listing_status_not_eligible' ||
    reason === 'environment_not_eligible' ||
    reason === 'listing_environment_not_targeted' ||
    reason === 'provider_inactive' ||
    reason === 'mcp_server_inactive'
  );
}

function badgeAuditMetadata(input: {
  readonly listing: StoredMarketplaceListing;
  readonly badgeKey: MarketplaceVerificationBadgeKey;
  readonly environment: EndpointEnvironment;
  readonly action: 'grant' | 'revoke' | 'access_denied';
  readonly fromStatus?: 'missing' | StoredMarketplaceVerificationBadge['status'];
  readonly toStatus?: StoredMarketplaceVerificationBadge['status'];
  readonly reasonCode: string;
}) {
  if (!isMarketplaceVerificationBadgeKey(input.badgeKey)) {
    throw new AdminMarketplaceBadgeInvalidInputError('marketplace_badge_key_invalid');
  }

  return {
    listingId: input.listing.id,
    providerId: input.listing.providerId,
    providerSlug: input.listing.providerSlug,
    mcpServerId: input.listing.mcpServerId,
    mcpServerSlug: input.listing.mcpServerSlug,
    badgeKey: input.badgeKey,
    environment: input.environment,
    action: input.action,
    ...(input.fromStatus !== undefined ? { fromStatus: input.fromStatus } : {}),
    ...(input.toStatus !== undefined ? { toStatus: input.toStatus } : {}),
    reasonCode: input.reasonCode,
  };
}
