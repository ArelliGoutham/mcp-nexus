import { getPublicApiBaseUrl } from './public-runtime-config.js';

const genericMarketplaceApiErrorMessage =
  'Pine Connect could not load marketplace data. Please try again.';

const safeMarketplaceApiErrorMessages = new Set([
  'Sign in to Pine Connect to browse the marketplace.',
  'Your Pine Connect account cannot access the marketplace.',
  'Pine Connect could not find that marketplace listing.',
  'Pine Connect could not verify your session. Try again shortly.',
  'Pine Connect could not load marketplace data. Please try again.',
]);

const safeMarketplaceSlugPattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u;
const safeMarketplaceAssetPathPattern =
  /^\/?marketplace-assets\/[a-z0-9](?:[a-z0-9._/-]*[a-z0-9])?$/iu;
const safeMarketplaceAssetRefPattern = /^asset:(?:\/\/)?[a-z0-9](?:[a-z0-9._/-]*[a-z0-9])?$/iu;
const urlLikeMarketplaceAssetPattern = /(?:\bhttps?:\/\/|^\/\/)/iu;

type JsonObject = Record<string, unknown>;
type ResponseValidator<T> = (body: unknown) => body is T;

/** Pine environment filter supported by user marketplace discovery. */
export type MarketplaceEnvironment = 'local' | 'dev' | 'uat' | 'prod';

/** Customer-visible marketplace listing availability state. */
export type MarketplaceAvailabilityStatus =
  | 'available'
  | 'temporarily_unavailable'
  | 'blocked_by_policy';

/** Safe reason code explaining the current marketplace listing availability. */
export type MarketplaceAvailabilityReason =
  | 'active_endpoint_available'
  | 'no_active_endpoint_for_environment'
  | 'no_visible_tools_for_environment'
  | 'runtime_safety_blocked'
  | 'organization_policy_blocked';

/** Customer-visible availability metadata for one marketplace listing. */
export interface MarketplaceListingAvailability {
  readonly status: MarketplaceAvailabilityStatus;
  readonly reason: MarketplaceAvailabilityReason;
}

/** Optional filters accepted by the customer marketplace listing API. */
export interface MarketplaceListingFilters {
  readonly environment?: MarketplaceEnvironment;
  readonly query?: string;
  readonly categorySlug?: string;
  readonly tag?: string;
  readonly providerSlug?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** Fields shared by customer marketplace list and detail DTOs. */
export interface MarketplaceListingBase {
  readonly listingId: string;
  readonly listingSlug: string;
  readonly providerSlug: string;
  readonly providerDisplayName: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly title: string;
  readonly shortDescription: string;
  readonly categorySlugs: readonly string[];
  readonly tags: readonly string[];
  readonly targetEnvironments: readonly MarketplaceEnvironment[];
  readonly logoAssetRef: string | null;
  readonly availability: MarketplaceListingAvailability;
  readonly connectorHref: string;
  readonly connectHref: string;
  readonly permissionsHref: string;
}

/** Safe customer marketplace listing summary returned by list APIs. */
export interface MarketplaceListingSummary extends MarketplaceListingBase {
  readonly visibleToolCount: number;
}

/** Safe customer marketplace listing detail returned by detail APIs. */
export interface MarketplaceListingDetail extends MarketplaceListingBase {
  readonly longDescription: string;
  readonly documentationUrl: string | null;
  readonly supportUrl: string | null;
  readonly termsUrl: string | null;
  readonly privacyUrl: string | null;
  readonly screenshotAssetRefs: readonly string[];
  readonly securityReviewRequired: boolean;
  readonly publishedAt: string;
  readonly toolSummary: {
    readonly visibleToolCount: number;
    readonly highRiskToolCount: number;
  };
}

/** Pagination metadata returned by marketplace list APIs. */
export interface MarketplaceListingPagination {
  readonly limit: number;
  readonly offset: number;
  readonly totalVisible: number;
  readonly hasMore: boolean;
}

/** Safe response wrapper for customer marketplace listing discovery. */
export interface MarketplaceListingListResponse {
  readonly listings: readonly MarketplaceListingSummary[];
  readonly pagination: MarketplaceListingPagination;
}

/** Safe response wrapper for one customer marketplace listing detail. */
export interface MarketplaceListingDetailResponse {
  readonly listing: MarketplaceListingDetail;
}

/**
 * Error thrown for marketplace API failures after unsafe response fields and
 * arbitrary server messages have been discarded.
 */
export class MarketplaceApiError extends Error {
  readonly userMessage: string;

  constructor(userMessage: string) {
    super(userMessage);
    this.name = 'MarketplaceApiError';
    this.userMessage = userMessage;
  }
}

/**
 * Returns the safe user-facing marketplace API message for UI error states.
 */
export function getMarketplaceApiErrorMessage(error: unknown): string {
  if (error instanceof MarketplaceApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericMarketplaceApiErrorMessage;
}

/** Lists marketplace listings visible to the authenticated customer. */
export async function getMarketplaceListings(
  filters: MarketplaceListingFilters = {},
): Promise<MarketplaceListingListResponse> {
  const query = toMarketplaceListingQuery(filters);
  const response = await fetchJson(
    `/marketplace/listings${query.length === 0 ? '' : `?${query}`}`,
    {},
    isMarketplaceListingListResponse,
  );

  return sanitizeMarketplaceListingListResponse(response);
}

/** Reads one marketplace listing visible to the authenticated customer. */
export async function getMarketplaceListingDetail(
  providerSlug: string,
  mcpServerSlug: string,
): Promise<MarketplaceListingDetailResponse> {
  const response = await fetchJson(
    `/marketplace/listings/${encodeURIComponent(providerSlug)}/${encodeURIComponent(
      mcpServerSlug,
    )}`,
    {},
    isMarketplaceListingDetailResponse,
  );

  return sanitizeMarketplaceListingDetailResponse(response);
}

async function fetchJson<T>(
  path: string,
  init: RequestInit,
  validate: ResponseValidator<T>,
): Promise<T> {
  const response = await fetch(`${getPublicApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
  });
  const body = await parseJsonBody(response);

  if (!response.ok) {
    throw new MarketplaceApiError(getSafeResponseMessage(body));
  }

  if (body === null || !validate(body)) {
    throw new MarketplaceApiError(genericMarketplaceApiErrorMessage);
  }

  return body;
}

async function parseJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getSafeResponseMessage(body: unknown): string {
  if (isJsonObject(body) && typeof body.message === 'string' && body.message.trim().length > 0) {
    const message = body.message.trim();
    if (safeMarketplaceApiErrorMessages.has(message)) {
      return message;
    }
  }

  return genericMarketplaceApiErrorMessage;
}

function toMarketplaceListingQuery(filters: MarketplaceListingFilters): string {
  const query = new URLSearchParams();

  appendStringFilter(query, 'query', filters.query);
  appendStringFilter(query, 'categorySlug', filters.categorySlug);
  appendStringFilter(query, 'tag', filters.tag);
  appendStringFilter(query, 'providerSlug', filters.providerSlug);
  appendStringFilter(query, 'environment', filters.environment);
  appendNumberFilter(query, 'limit', filters.limit);
  appendNumberFilter(query, 'offset', filters.offset);

  return query.toString();
}

function appendStringFilter(query: URLSearchParams, key: string, value: string | undefined): void {
  if (value !== undefined && value.length > 0) {
    query.set(key, value);
  }
}

function appendNumberFilter(query: URLSearchParams, key: string, value: number | undefined): void {
  if (value !== undefined) {
    query.set(key, String(value));
  }
}

function sanitizeMarketplaceListingListResponse(
  response: MarketplaceListingListResponse,
): MarketplaceListingListResponse {
  return {
    listings: response.listings.map(sanitizeMarketplaceListingSummary),
    pagination: {
      limit: response.pagination.limit,
      offset: response.pagination.offset,
      totalVisible: response.pagination.totalVisible,
      hasMore: response.pagination.hasMore,
    },
  };
}

function sanitizeMarketplaceListingDetailResponse(
  response: MarketplaceListingDetailResponse,
): MarketplaceListingDetailResponse {
  const listing = response.listing;

  return {
    listing: {
      ...sanitizeMarketplaceListingBase(listing),
      longDescription: listing.longDescription,
      documentationUrl: toSafeMarketplaceListingUrl(listing.documentationUrl),
      supportUrl: toSafeMarketplaceListingUrl(listing.supportUrl),
      termsUrl: toSafeMarketplaceListingUrl(listing.termsUrl),
      privacyUrl: toSafeMarketplaceListingUrl(listing.privacyUrl),
      screenshotAssetRefs: listing.screenshotAssetRefs.filter(
        (assetRef) => !hasUnsafeMarketplaceAssetRef(assetRef),
      ),
      securityReviewRequired: listing.securityReviewRequired,
      publishedAt: listing.publishedAt,
      toolSummary: {
        visibleToolCount: listing.toolSummary.visibleToolCount,
        highRiskToolCount: listing.toolSummary.highRiskToolCount,
      },
    },
  };
}

function sanitizeMarketplaceListingSummary(
  listing: MarketplaceListingSummary,
): MarketplaceListingSummary {
  return {
    ...sanitizeMarketplaceListingBase(listing),
    visibleToolCount: listing.visibleToolCount,
  };
}

function sanitizeMarketplaceListingBase(listing: MarketplaceListingBase): MarketplaceListingBase {
  return {
    listingId: listing.listingId,
    listingSlug: listing.listingSlug,
    providerSlug: listing.providerSlug,
    providerDisplayName: listing.providerDisplayName,
    mcpServerSlug: listing.mcpServerSlug,
    mcpServerDisplayName: listing.mcpServerDisplayName,
    title: listing.title,
    shortDescription: listing.shortDescription,
    categorySlugs: [...listing.categorySlugs],
    tags: [...listing.tags],
    targetEnvironments: [...listing.targetEnvironments],
    logoAssetRef: toSafeMarketplaceListingAssetRef(listing.logoAssetRef),
    availability: {
      status: listing.availability.status,
      reason: listing.availability.reason,
    },
    connectorHref: buildConnectorHref(listing.providerSlug, listing.mcpServerSlug),
    connectHref: `${buildConnectorHref(listing.providerSlug, listing.mcpServerSlug)}/connect`,
    permissionsHref: `${buildConnectorHref(listing.providerSlug, listing.mcpServerSlug)}/permissions`,
  };
}

function buildConnectorHref(providerSlug: string, mcpServerSlug: string): string {
  return `/connectors/${providerSlug}/${mcpServerSlug}`;
}

function toSafeMarketplaceListingUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return null;
    }
  } catch {
    return null;
  }

  return value;
}

function toSafeMarketplaceListingAssetRef(value: string | null): string | null {
  if (value === null || hasUnsafeMarketplaceAssetRef(value)) {
    return null;
  }

  return value;
}

function hasUnsafeMarketplaceAssetRef(value: string): boolean {
  return recursivelyDecodedMarketplaceValues(value).some((decoded) => {
    if (decoded.includes('\\') || decoded.includes('..') || decoded.includes('//')) {
      return true;
    }

    return (
      (!safeMarketplaceAssetPathPattern.test(decoded) &&
        !safeMarketplaceAssetRefPattern.test(decoded)) ||
      urlLikeMarketplaceAssetPattern.test(decoded)
    );
  });
}

function recursivelyDecodedMarketplaceValues(value: string): readonly string[] {
  const values = [value];
  let current = value;

  for (let pass = 0; pass < 5; pass += 1) {
    const decoded = decodeMarketplaceComponentOnce(current);
    if (decoded === current) {
      break;
    }
    values.push(decoded);
    current = decoded;
  }

  return values;
}

function decodeMarketplaceComponentOnce(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value.replace(/%([0-9a-f]{2})/giu, (_match, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
  }
}

function isMarketplaceListingListResponse(
  value: unknown,
): value is MarketplaceListingListResponse {
  return (
    isJsonObject(value) &&
    Array.isArray(value.listings) &&
    value.listings.every(isMarketplaceListingSummary) &&
    isMarketplaceListingPagination(value.pagination)
  );
}

function isMarketplaceListingDetailResponse(
  value: unknown,
): value is MarketplaceListingDetailResponse {
  return isJsonObject(value) && isMarketplaceListingDetail(value.listing);
}

function isMarketplaceListingSummary(value: unknown): value is MarketplaceListingSummary {
  return (
    isMarketplaceListingBase(value) &&
    isJsonObject(value) &&
    typeof value.visibleToolCount === 'number'
  );
}

function isMarketplaceListingBase(value: unknown): value is MarketplaceListingBase {
  return (
    isJsonObject(value) &&
    typeof value.listingId === 'string' &&
    typeof value.listingSlug === 'string' &&
    isSafeMarketplaceSlug(value.providerSlug) &&
    typeof value.providerDisplayName === 'string' &&
    isSafeMarketplaceSlug(value.mcpServerSlug) &&
    typeof value.mcpServerDisplayName === 'string' &&
    typeof value.title === 'string' &&
    typeof value.shortDescription === 'string' &&
    isStringArray(value.categorySlugs) &&
    isStringArray(value.tags) &&
    isMarketplaceEnvironmentArray(value.targetEnvironments) &&
    isNullableString(value.logoAssetRef) &&
    isMarketplaceListingAvailability(value.availability) &&
    typeof value.connectorHref === 'string' &&
    typeof value.connectHref === 'string' &&
    typeof value.permissionsHref === 'string'
  );
}

function isMarketplaceListingDetail(value: unknown): value is MarketplaceListingDetail {
  return (
    isMarketplaceListingBase(value) &&
    isJsonObject(value) &&
    typeof value.longDescription === 'string' &&
    isNullableString(value.documentationUrl) &&
    isNullableString(value.supportUrl) &&
    isNullableString(value.termsUrl) &&
    isNullableString(value.privacyUrl) &&
    isStringArray(value.screenshotAssetRefs) &&
    typeof value.securityReviewRequired === 'boolean' &&
    typeof value.publishedAt === 'string' &&
    isMarketplaceToolSummary(value.toolSummary)
  );
}

function isMarketplaceListingPagination(value: unknown): value is MarketplaceListingPagination {
  return (
    isJsonObject(value) &&
    typeof value.limit === 'number' &&
    typeof value.offset === 'number' &&
    typeof value.totalVisible === 'number' &&
    typeof value.hasMore === 'boolean'
  );
}

function isMarketplaceListingAvailability(
  value: unknown,
): value is MarketplaceListingAvailability {
  return (
    isJsonObject(value) &&
    isMarketplaceAvailabilityStatus(value.status) &&
    isMarketplaceAvailabilityReason(value.reason)
  );
}

function isMarketplaceToolSummary(value: unknown): value is MarketplaceListingDetail['toolSummary'] {
  return (
    isJsonObject(value) &&
    typeof value.visibleToolCount === 'number' &&
    typeof value.highRiskToolCount === 'number'
  );
}

function isMarketplaceAvailabilityStatus(value: unknown): value is MarketplaceAvailabilityStatus {
  return (
    value === 'available' ||
    value === 'temporarily_unavailable' ||
    value === 'blocked_by_policy'
  );
}

function isMarketplaceAvailabilityReason(value: unknown): value is MarketplaceAvailabilityReason {
  return (
    value === 'active_endpoint_available' ||
    value === 'no_active_endpoint_for_environment' ||
    value === 'no_visible_tools_for_environment' ||
    value === 'runtime_safety_blocked' ||
    value === 'organization_policy_blocked'
  );
}

function isMarketplaceEnvironmentArray(value: unknown): value is readonly MarketplaceEnvironment[] {
  return Array.isArray(value) && value.every(isMarketplaceEnvironment);
}

function isMarketplaceEnvironment(value: unknown): value is MarketplaceEnvironment {
  return value === 'local' || value === 'dev' || value === 'uat' || value === 'prod';
}

function isSafeMarketplaceSlug(value: unknown): value is string {
  return typeof value === 'string' && safeMarketplaceSlugPattern.test(value);
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
