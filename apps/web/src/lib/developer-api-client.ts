import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericDeveloperApiErrorMessage =
  'Pine Connect could not load developer portal data. Please try again.';

const safeDeveloperApiErrorMessages = new Set([
  'Sign in to access Pine Connect developer onboarding.',
  'Your Pine Connect account cannot access developer onboarding.',
  'Your Pine Connect account cannot manage that provider submission.',
  'Pine Connect could not find that provider submission.',
  'Pine Connect could not verify developer access. Try again shortly.',
  'Pine Connect could not verify provider submission access. Try again shortly.',
  'Pine Connect could not verify your session. Try again shortly.',
  'Provider submission input is invalid.',
]);

const developerDeniedReasons = new Set([
  'provider_developer_role_required',
  'active_provider_membership_required',
]);

type JsonObject = Record<string, unknown>;

/** Provider developer membership returned by the developer session API. */
export interface DeveloperProviderMembership {
  readonly id: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly userId: string;
  readonly userSubject: string;
  readonly userEmail: string;
  readonly displayName: string;
  readonly membershipRole: 'developer' | 'owner';
  readonly status: 'active' | 'inactive';
}

/** Current authenticated developer user returned by the developer session API. */
export interface DeveloperSessionUser {
  readonly id?: string;
  readonly email?: string;
  readonly displayName?: string;
  readonly roles: readonly string[];
}

/** Developer portal capabilities resolved server-side. */
export interface DeveloperSessionCapabilities {
  readonly canAccessDeveloperPortal: boolean;
  readonly canManageProviderSubmissions: boolean;
  readonly reason: string;
}

/** Safe developer session response consumed by the web portal. */
export interface DeveloperSessionResponse {
  readonly authenticated: true;
  readonly user: DeveloperSessionUser;
  readonly capabilities: DeveloperSessionCapabilities;
  readonly memberships: readonly DeveloperProviderMembership[];
}

/** Provider submission lifecycle states shown in the developer portal. */
export type ProviderSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

/** Safe provider submission DTO returned by developer APIs. */
export interface ProviderSubmission {
  readonly id: string;
  readonly providerId: string;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: ProviderSubmissionStatus;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
  readonly reviewComment: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/** API response wrapper for developer-owned provider submissions. */
export interface ProviderSubmissionsResponse {
  readonly submissions: readonly ProviderSubmission[];
}

/** API response wrapper for provider submission mutations. */
export interface ProviderSubmissionMutationResponse {
  readonly submission: ProviderSubmission;
}

/** Developer provider submission create/update payload. */
export interface ProviderSubmissionDraftInput {
  readonly providerDisplayName: string;
  readonly description: string | null;
  readonly supportEmail: string;
  readonly supportUrl: string | null;
  readonly businessWebsiteUrl: string | null;
  readonly documentationUrl: string | null;
  readonly categorySlug: string | null;
  readonly businessMetadata: JsonObject;
}

/** Developer provider submission create payload. */
export interface CreateProviderSubmissionDraftInput extends ProviderSubmissionDraftInput {
  readonly providerId: string;
}

/**
 * Error thrown for non-OK developer API responses after sensitive fields have
 * been discarded.
 */
export class DeveloperApiError extends Error {
  readonly statusCode: number;
  readonly userMessage: string;
  readonly reason?: string;

  constructor(input: {
    readonly statusCode: number;
    readonly userMessage: string;
    readonly reason?: string;
  }) {
    super(input.userMessage);
    this.name = 'DeveloperApiError';
    this.statusCode = input.statusCode;
    this.userMessage = input.userMessage;
    if (input.reason !== undefined) this.reason = input.reason;
  }
}

/**
 * Returns the safe user-facing developer API message for UI error states.
 */
export function getDeveloperApiErrorMessage(error: unknown): string {
  if (error instanceof DeveloperApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericDeveloperApiErrorMessage;
}

/** Reads the current developer session and active provider memberships. */
export async function getDeveloperSession(): Promise<DeveloperSessionResponse> {
  const body = await fetchJson('/developer/session');
  return toDeveloperSessionResponse(body);
}

/** Lists provider submission drafts and review history owned by this developer. */
export async function listProviderSubmissions(): Promise<ProviderSubmissionsResponse> {
  const body = await fetchJson('/developer/provider-submissions');
  return toProviderSubmissionsResponse(body);
}

/** Creates a new provider submission draft for an active provider membership. */
export async function createProviderSubmissionDraft(
  input: CreateProviderSubmissionDraftInput,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson(
    '/developer/provider-submissions',
    jsonMutationInit('POST', input),
  );
  return toProviderSubmissionMutationResponse(body);
}

/** Updates a developer-owned editable provider submission draft. */
export async function updateProviderSubmissionDraft(
  submissionId: string,
  input: ProviderSubmissionDraftInput,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/provider-submissions/${encodeURIComponent(submissionId)}`,
    jsonMutationInit('PATCH', input),
  );
  return toProviderSubmissionMutationResponse(body);
}

/** Submits a developer-owned provider submission draft for Pine review. */
export async function submitProviderSubmissionDraft(
  submissionId: string,
): Promise<ProviderSubmissionMutationResponse> {
  const body = await fetchJson(
    `/developer/provider-submissions/${encodeURIComponent(submissionId)}/submit`,
    { method: 'POST' },
  );
  return toProviderSubmissionMutationResponse(body);
}

function jsonMutationInit(method: 'PATCH' | 'POST', input: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  };
}

async function fetchJson(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const reason = getSafeDeveloperDeniedReason(body);
    throw new DeveloperApiError({
      statusCode: response.status,
      userMessage: getSafeDeveloperErrorMessage(body),
      ...(reason === undefined ? {} : { reason }),
    });
  }

  return body;
}

function getSafeDeveloperErrorMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string') {
    return safeDeveloperApiErrorMessages.has(body.message)
      ? body.message
      : genericDeveloperApiErrorMessage;
  }

  return genericDeveloperApiErrorMessage;
}

function getSafeDeveloperDeniedReason(body: unknown): string | undefined {
  if (
    isJsonObject(body) &&
    typeof body.reason === 'string' &&
    developerDeniedReasons.has(body.reason)
  ) {
    return body.reason;
  }

  return undefined;
}

function toDeveloperSessionResponse(body: unknown): DeveloperSessionResponse {
  if (!isDeveloperSessionResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    authenticated: true,
    user: toSafeDeveloperSessionUser(body.user),
    capabilities: {
      canAccessDeveloperPortal: body.capabilities.canAccessDeveloperPortal,
      canManageProviderSubmissions: body.capabilities.canManageProviderSubmissions,
      reason: body.capabilities.reason,
    },
    memberships: body.memberships.map((membership) => ({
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
    })),
  };
}

function toProviderSubmissionsResponse(body: unknown): ProviderSubmissionsResponse {
  if (!isProviderSubmissionsResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submissions: body.submissions.map(toSafeProviderSubmission),
  };
}

function toProviderSubmissionMutationResponse(body: unknown): ProviderSubmissionMutationResponse {
  if (!isProviderSubmissionMutationResponse(body)) {
    throw new DeveloperApiError({
      statusCode: 200,
      userMessage: genericDeveloperApiErrorMessage,
    });
  }

  return {
    submission: toSafeProviderSubmission(body.submission),
  };
}

function toSafeDeveloperSessionUser(user: DeveloperSessionUser): DeveloperSessionUser {
  return {
    ...(user.id === undefined ? {} : { id: user.id }),
    ...(user.email === undefined ? {} : { email: user.email }),
    ...(user.displayName === undefined ? {} : { displayName: user.displayName }),
    roles: [...user.roles],
  };
}

function isDeveloperSessionResponse(body: unknown): body is DeveloperSessionResponse {
  return (
    isJsonObject(body) &&
    body.authenticated === true &&
    isDeveloperSessionUser(body.user) &&
    isDeveloperSessionCapabilities(body.capabilities) &&
    Array.isArray(body.memberships) &&
    body.memberships.every(isDeveloperProviderMembership)
  );
}

function isDeveloperSessionUser(body: unknown): body is DeveloperSessionUser {
  return (
    isJsonObject(body) &&
    (body.id === undefined || typeof body.id === 'string') &&
    (body.email === undefined || typeof body.email === 'string') &&
    (body.displayName === undefined || typeof body.displayName === 'string') &&
    Array.isArray(body.roles) &&
    body.roles.every((role) => typeof role === 'string')
  );
}

function isDeveloperSessionCapabilities(body: unknown): body is DeveloperSessionCapabilities {
  return (
    isJsonObject(body) &&
    typeof body.canAccessDeveloperPortal === 'boolean' &&
    typeof body.canManageProviderSubmissions === 'boolean' &&
    typeof body.reason === 'string'
  );
}

function isDeveloperProviderMembership(body: unknown): body is DeveloperProviderMembership {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    typeof body.userId === 'string' &&
    typeof body.userSubject === 'string' &&
    typeof body.userEmail === 'string' &&
    typeof body.displayName === 'string' &&
    (body.membershipRole === 'developer' || body.membershipRole === 'owner') &&
    (body.status === 'active' || body.status === 'inactive')
  );
}

function isProviderSubmissionsResponse(body: unknown): body is ProviderSubmissionsResponse {
  return (
    isJsonObject(body) &&
    Array.isArray(body.submissions) &&
    body.submissions.every(isProviderSubmission)
  );
}

function isProviderSubmissionMutationResponse(
  body: unknown,
): body is ProviderSubmissionMutationResponse {
  return isJsonObject(body) && isProviderSubmission(body.submission);
}

function isProviderSubmission(body: unknown): body is ProviderSubmission {
  return (
    isJsonObject(body) &&
    typeof body.id === 'string' &&
    typeof body.providerId === 'string' &&
    typeof body.createdByUserId === 'string' &&
    isNullableString(body.updatedByUserId) &&
    isNullableString(body.submittedByUserId) &&
    isNullableString(body.reviewedByUserId) &&
    isProviderSubmissionStatus(body.status) &&
    typeof body.providerSlug === 'string' &&
    typeof body.providerDisplayName === 'string' &&
    isNullableString(body.description) &&
    typeof body.supportEmail === 'string' &&
    isNullableString(body.supportUrl) &&
    isNullableString(body.businessWebsiteUrl) &&
    isNullableString(body.documentationUrl) &&
    isNullableString(body.categorySlug) &&
    isJsonObject(body.businessMetadata) &&
    isNullableString(body.reviewComment) &&
    typeof body.createdAt === 'string' &&
    typeof body.updatedAt === 'string' &&
    isNullableString(body.submittedAt) &&
    isNullableString(body.reviewedAt)
  );
}

function isProviderSubmissionStatus(body: unknown): body is ProviderSubmissionStatus {
  return (
    body === 'draft' ||
    body === 'submitted' ||
    body === 'changes_requested' ||
    body === 'approved' ||
    body === 'rejected'
  );
}

function isNullableString(body: unknown): body is string | null {
  return body === null || typeof body === 'string';
}

function toSafeProviderSubmission(submission: ProviderSubmission): ProviderSubmission {
  return {
    id: submission.id,
    providerId: submission.providerId,
    createdByUserId: submission.createdByUserId,
    updatedByUserId: submission.updatedByUserId,
    submittedByUserId: submission.submittedByUserId,
    reviewedByUserId: submission.reviewedByUserId,
    status: submission.status,
    providerSlug: submission.providerSlug,
    providerDisplayName: submission.providerDisplayName,
    description: submission.description,
    supportEmail: submission.supportEmail,
    supportUrl: submission.supportUrl,
    businessWebsiteUrl: submission.businessWebsiteUrl,
    documentationUrl: submission.documentationUrl,
    categorySlug: submission.categorySlug,
    businessMetadata: submission.businessMetadata,
    reviewComment: submission.reviewComment,
    createdAt: submission.createdAt,
    updatedAt: submission.updatedAt,
    submittedAt: submission.submittedAt,
    reviewedAt: submission.reviewedAt,
  };
}

function isJsonObject(body: unknown): body is JsonObject {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}
