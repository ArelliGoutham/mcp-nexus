import type { FastifySchema } from 'fastify';

interface OpenApiRouteTransformInput {
  readonly schema: FastifySchema;
  readonly url: string;
}

/**
 * Adds response metadata only to the generated OpenAPI document.
 *
 * @param response - OpenAPI response map to expose in docs without enabling Fastify serializers.
 * @returns A Fastify Swagger route transform.
 */
export function openApiResponses(response: NonNullable<FastifySchema['response']>) {
  return ({ schema, url }: OpenApiRouteTransformInput) => ({
    schema: {
      ...schema,
      response,
    },
    url,
  });
}

/**
 * Adds response and request-body metadata only to the generated OpenAPI document.
 *
 * @param input - OpenAPI response map and body schema to expose in docs without enabling Fastify serializers.
 * @returns A Fastify Swagger route transform.
 */
export function openApiResponsesWithBody(input: {
  readonly response: NonNullable<FastifySchema['response']>;
  readonly body: NonNullable<FastifySchema['body']>;
}) {
  return ({ schema, url }: OpenApiRouteTransformInput) => ({
    schema: {
      ...schema,
      body: input.body,
      response: input.response,
    },
    url,
  });
}
