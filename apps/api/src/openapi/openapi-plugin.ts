import swagger from '@fastify/swagger';
import type { PineConfig } from '@pine-connect/config';
import type { FastifyInstance } from 'fastify';

interface OpenApiTag {
  readonly name: string;
  readonly description: string;
}

interface OpenApiTagGroup {
  readonly name: string;
  readonly tags: readonly string[];
}

const openApiTags = [
  { name: 'Health', description: 'Operational health endpoints.' },
  { name: 'Auth', description: 'Pine Connect user authentication endpoints.' },
  { name: 'OAuth', description: 'Remote MCP OAuth endpoints.' },
  { name: 'Connectors', description: 'End-user connector management endpoints.' },
  { name: 'Provider OAuth', description: 'Provider OAuth connection endpoints.' },
  { name: 'Marketplace', description: 'Marketplace listing discovery and management endpoints.' },
  { name: 'MCP', description: 'MCP JSON-RPC HTTP transport endpoint.' },
  { name: 'Confirmations', description: 'High-risk MCP tool confirmation endpoints.' },
  { name: 'Developer', description: 'Provider developer workflow endpoints.' },
  { name: 'Admin', description: 'Pine Connect admin governance endpoints.' },
] as const satisfies readonly OpenApiTag[];

const openApiTagGroups = [
  { name: 'Start and auth', tags: ['Health', 'Auth', 'OAuth'] },
  {
    name: 'Customer connectors',
    tags: ['Connectors', 'Provider OAuth', 'Marketplace'],
  },
  { name: 'MCP runtime', tags: ['MCP', 'Confirmations'] },
  { name: 'Provider and developer', tags: ['Developer'] },
  { name: 'Admin governance', tags: ['Admin'] },
] as const satisfies readonly OpenApiTagGroup[];

/**
 * Registers OpenAPI generation before route registration.
 *
 * @param app - Fastify app that will receive route schemas.
 * @param config - Runtime configuration used to describe public servers.
 */
export async function registerOpenApi(app: FastifyInstance, config: PineConfig): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Pine Connect API',
        version: '0.0.0',
        description:
          'HTTP and MCP transport boundary documentation for the Pine Connect secure MCP gateway.',
      },
      servers: [
        {
          url: config.urls.apiPublicUrl,
          description: `${config.environment} API base URL`,
        },
      ],
      tags: [...openApiTags],
      components: {
        securitySchemes: {
          PineConnectSession: {
            type: 'apiKey',
            in: 'cookie',
            name: config.session.cookieName,
            description: 'HTTP-only Pine Connect browser session cookie.',
          },
          PineConnectMcpBearer: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Pine Connect MCP OAuth access token.',
          },
        },
      },
    },
    transformObject: (documentObject) => {
      if ('openapiObject' in documentObject) {
        const transformedDocument =
          documentObject.openapiObject as OpenApiDocumentWithMutablePaths;
        markOptionalKeycloakLogoutRequestBody(transformedDocument);
        addOpenApiTagGroups(transformedDocument);
        return documentObject.openapiObject;
      }

      return documentObject.swaggerObject;
    },
  });
}

interface OpenApiDocumentWithMutablePaths {
  tags?: readonly OpenApiTag[];
  'x-tagGroups'?: readonly OpenApiTagGroup[];
  readonly paths?: Record<string, Record<string, OpenApiOperationWithRequestBody>>;
}

interface OpenApiOperationWithRequestBody {
  readonly requestBody?: {
    required?: boolean;
  };
}

function markOptionalKeycloakLogoutRequestBody(document: OpenApiDocumentWithMutablePaths): void {
  const requestBody = document.paths?.['/auth/keycloak/logout']?.post?.requestBody;
  if (requestBody) {
    requestBody.required = false;
  }
}

function addOpenApiTagGroups(document: OpenApiDocumentWithMutablePaths): void {
  document.tags = [...openApiTags];
  document['x-tagGroups'] = [...openApiTagGroups];
}
