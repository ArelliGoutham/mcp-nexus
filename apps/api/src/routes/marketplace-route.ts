import type { PineConfig } from '@pine-connect/config';
import { endpointEnvironments, type EndpointEnvironment } from '@pine-connect/registry';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import { UserMarketplaceService } from '../marketplace/user-marketplace-service.js';
import {
  errorResponseSchema,
  userMarketplaceDetailParamsJsonSchema,
  userMarketplaceDetailResponseJsonSchema,
  userMarketplaceListQueryJsonSchema,
  userMarketplaceListResponseJsonSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

type MarketplaceRouteServices = Pick<
  ApiServiceBundle,
  'authService' | 'marketplaceListingRepository' | 'organizationPolicyRepository' | 'auditWriter'
>;

type EndUserResolution =
  | { readonly authenticated: true; readonly user: CurrentUserDetails }
  | {
      readonly authenticated: false;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };

type MarketplaceDetailParams = {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
};

type MarketplaceListQuery = {
  readonly environment?: EndpointEnvironment;
  readonly query?: string;
  readonly categorySlug?: string;
  readonly tag?: string;
  readonly providerSlug?: string;
  readonly limit: number;
  readonly offset: number;
};

const SAFE_SLUG_PATTERN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/u;
const MAX_FILTER_LENGTH = 128;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_OFFSET = 10_000;
const INTEGER_QUERY_PATTERN = /^(?:0|[1-9]\d*)$/u;
const ENDPOINT_ENVIRONMENT_VALUES: ReadonlySet<string> = new Set(endpointEnvironments);

/**
 * Registers authenticated end-user marketplace discovery routes.
 */
export function registerMarketplaceRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: MarketplaceRouteServices,
): Promise<void> {
  const marketplaceService = new UserMarketplaceService({
    repository: services.marketplaceListingRepository,
    auditWriter: services.auditWriter,
    organizationPolicyResolver: services.organizationPolicyRepository,
  });

  app.get<{ Querystring: Record<string, unknown> }>('/marketplace/listings', {
    config: {
      swaggerTransform: openApiResponses({
        200: userMarketplaceListResponseJsonSchema,
        400: errorResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Marketplace'],
      summary: 'List marketplace listings visible to the authenticated end user',
      security: [{ PineConnectSession: [] }],
      querystring: userMarketplaceListQueryJsonSchema,
    },
  }, async (request, reply) => {
    const currentUser = await requireAuthenticatedUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const query = parseListQuery(request.query, config.environment);
    if (query === null) {
      return reply.code(400).send({
        error: 'invalid_marketplace_query',
        message: 'Marketplace query parameters are invalid.',
      });
    }

    const result = await marketplaceService.listListings({
      user: currentUser.user,
      requestId: request.id,
      environment: query.environment ?? config.environment,
      ...(query.query !== undefined ? { query: query.query } : {}),
      ...(query.categorySlug !== undefined ? { categorySlug: query.categorySlug } : {}),
      ...(query.tag !== undefined ? { tag: query.tag } : {}),
      ...(query.providerSlug !== undefined ? { providerSlug: query.providerSlug } : {}),
      limit: query.limit,
      offset: query.offset,
    });

    if (result.status === 'denied') {
      return reply
        .code(403)
        .send(
          result.reason === 'organization_policy_blocked'
            ? marketplaceErrors.organizationPolicyBlocked
            : marketplaceErrors.insufficientRole,
        );
    }

    if (result.status === 'unavailable') {
      return reply.code(503).send(marketplaceErrors.organizationPolicyUnavailable);
    }

    return reply.send(result.response);
  });

  app.get<{ Params: MarketplaceDetailParams }>('/marketplace/listings/:providerSlug/:mcpServerSlug', {
    config: {
      swaggerTransform: openApiResponses({
        200: userMarketplaceDetailResponseJsonSchema,
        400: errorResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
        404: errorResponseSchema,
        503: errorResponseSchema,
      }),
    },
    schema: {
      tags: ['Marketplace'],
      summary: 'Read marketplace listing details visible to the authenticated end user',
      security: [{ PineConnectSession: [] }],
      params: userMarketplaceDetailParamsJsonSchema,
    },
  }, async (request, reply) => {
    const currentUser = await requireAuthenticatedUser(request, config, services);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const listing = await marketplaceService.getListingDetail({
      user: currentUser.user,
      requestId: request.id,
      environment: config.environment,
      providerSlug: request.params.providerSlug,
      mcpServerSlug: request.params.mcpServerSlug,
    });

    if (listing.status === 'denied') {
      return reply
        .code(403)
        .send(
          listing.reason === 'organization_policy_blocked'
            ? marketplaceErrors.organizationPolicyBlocked
            : marketplaceErrors.insufficientRole,
        );
    }

    if (listing.status === 'unavailable') {
      return reply.code(503).send(marketplaceErrors.organizationPolicyUnavailable);
    }

    if (listing.status === 'not_found') {
      return reply.code(404).send(marketplaceErrors.listingNotFound);
    }

    return reply.send({ listing: listing.listing });
  });

  return Promise.resolve();
}

const marketplaceErrors = {
  authenticationRequired: {
    error: 'authentication_required',
    message: 'Sign in to Pine Connect to browse the marketplace.',
  },
  insufficientRole: {
    error: 'insufficient_role',
    message: 'Your Pine Connect account cannot access the marketplace.',
  },
  listingNotFound: {
    error: 'marketplace_listing_not_found',
    message: 'Pine Connect could not find that marketplace listing.',
  },
  organizationPolicyBlocked: {
    error: 'organization_policy_blocked',
    message: 'Your organization policy does not allow marketplace access.',
  },
  organizationPolicyUnavailable: {
    error: 'organization_policy_unavailable',
    message: 'Pine Connect could not check your organization marketplace policy right now.',
  },
  authUnavailable: {
    error: 'authentication_unavailable',
    message: 'Pine Connect could not verify your session. Try again shortly.',
  },
} as const;

async function requireAuthenticatedUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ApiServiceBundle, 'authService'>,
): Promise<EndUserResolution> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });

    if (!currentUser.authenticated) {
      return {
        authenticated: false,
        statusCode: 401,
        body: marketplaceErrors.authenticationRequired,
      };
    }

    return currentUser;
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      return {
        authenticated: false,
        statusCode: 503,
        body: marketplaceErrors.authUnavailable,
      };
    }

    throw error;
  }
}

function parseListQuery(query: unknown, defaultEnvironment: EndpointEnvironment): MarketplaceListQuery | null {
  const values = query && typeof query === 'object' ? query as Record<string, unknown> : {};
  const environment = readEnvironment(values.environment, defaultEnvironment);
  const limit = readBoundedInteger(values.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  const offset = readBoundedInteger(values.offset, 0, 0, MAX_OFFSET);

  if (environment === null || limit === null || offset === null) {
    return null;
  }

  const parsed = {
    environment,
    query: readOptionalText(values.query, 120, false),
    categorySlug: readOptionalText(values.categorySlug, MAX_FILTER_LENGTH, true),
    tag: readOptionalText(values.tag, MAX_FILTER_LENGTH, true),
    providerSlug: readOptionalText(values.providerSlug, MAX_FILTER_LENGTH, true),
    limit,
    offset,
  };

  if (
    parsed.query === null ||
    parsed.categorySlug === null ||
    parsed.tag === null ||
    parsed.providerSlug === null
  ) {
    return null;
  }

  return {
    environment: parsed.environment,
    ...(parsed.query !== undefined ? { query: parsed.query } : {}),
    ...(parsed.categorySlug !== undefined ? { categorySlug: parsed.categorySlug } : {}),
    ...(parsed.tag !== undefined ? { tag: parsed.tag } : {}),
    ...(parsed.providerSlug !== undefined ? { providerSlug: parsed.providerSlug } : {}),
    limit: parsed.limit,
    offset: parsed.offset,
  };
}

function readEnvironment(value: unknown, defaultEnvironment: EndpointEnvironment): EndpointEnvironment | null {
  if (value === undefined) {
    return defaultEnvironment;
  }
  if (typeof value !== 'string') {
    return null;
  }

  return isEndpointEnvironment(value) && value === defaultEnvironment
    ? value
    : null;
}

function isEndpointEnvironment(value: string): value is EndpointEnvironment {
  return ENDPOINT_ENVIRONMENT_VALUES.has(value);
}

function readOptionalText(
  value: unknown,
  maxLength: number,
  requireSlug: boolean,
): string | undefined | null {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return null;
  }
  if (requireSlug && !SAFE_SLUG_PATTERN.test(trimmed)) {
    return null;
  }

  return trimmed;
}

function readBoundedInteger(value: unknown, fallback: number, min: number, max: number): number | null {
  if (value === undefined) {
    return fallback;
  }

  const parsed = parseIntegerQueryValue(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return null;
  }

  return parsed;
}

function parseIntegerQueryValue(value: unknown): number {
  if (typeof value === 'string') {
    if (!INTEGER_QUERY_PATTERN.test(value)) {
      return Number.NaN;
    }
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : Number.NaN;
  }

  return Number.NaN;
}
