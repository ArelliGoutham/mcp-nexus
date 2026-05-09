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
