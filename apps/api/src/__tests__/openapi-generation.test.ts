import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildApiApp } from '../app.js';
import {
  buildOpenApiGenerationEnv,
  generateOpenApiDocument,
} from '../openapi/generate-openapi.js';
import { createOpenApiAuthServiceFactory } from '../openapi/openapi-auth-service-factory.js';
import { createApiTestConfig } from './api-test-config.js';

interface OpenApiTestParameter {
  readonly name: string;
  readonly required?: boolean;
  readonly schema?: OpenApiTestSchema;
}

interface OpenApiTestSchema {
  readonly required?: readonly string[];
  readonly anyOf?: readonly OpenApiTestSchema[];
  readonly properties?: Record<string, unknown>;
  readonly items?: unknown;
  readonly pattern?: string;
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
}

interface OpenApiTestResponse {
  readonly content?: {
    readonly 'application/json'?: {
      readonly schema?: OpenApiTestSchema;
    };
  };
}

interface OpenApiTestOperation {
  readonly operationId?: string;
  readonly summary?: string;
  readonly tags?: readonly string[];
  readonly responses?: Record<string, OpenApiTestResponse>;
  readonly parameters?: readonly OpenApiTestParameter[];
  readonly requestBody?: {
    readonly required?: boolean;
    readonly content?: {
      readonly 'application/json'?: {
        readonly schema?: OpenApiTestSchema;
      };
    };
  };
}

interface OpenApiTestTagGroup {
  readonly name: string;
  readonly tags: readonly string[];
}

interface OpenApiTestDocument {
  readonly openapi: string;
  readonly info: {
    readonly title: string;
  };
  readonly tags?: readonly {
    readonly name: string;
    readonly description?: string;
  }[];
  readonly components?: {
    readonly securitySchemes?: Record<string, unknown>;
  };
  readonly 'x-tagGroups'?: readonly OpenApiTestTagGroup[];
  readonly paths: Record<string, Record<string, OpenApiTestOperation>>;
}

interface GeneratedRequestSchemaDocument {
  readonly body?: {
    readonly required?: boolean;
    readonly content?: {
      readonly 'application/json'?: {
        readonly schema?: OpenApiTestSchema;
      };
    };
  };
}

interface GeneratedStatusCodesDocument {
  readonly responses: Record<string, OpenApiTestResponse>;
}

interface GeneratedParamsDocument {
  readonly parameters: readonly OpenApiTestParameter[];
}

describe('OpenAPI generation', () => {
  it('uses fallback environment values when runtime env omits required OpenAPI generation keys', () => {
    const env = buildOpenApiGenerationEnv(
      {
        API_PUBLIC_URL: 'https://api.example.test',
      },
      {
        DATABASE_URL: 'postgres://fallback.example.test/pine',
        SESSION_SECRET: 'fallback-session-secret',
      },
    );

    expect(env.API_PUBLIC_URL).toBe('https://api.example.test');
    expect(env.DATABASE_URL).toBe('postgres://fallback.example.test/pine');
    expect(env.SESSION_SECRET).toBe('fallback-session-secret');
  });

  it('lets caller-provided OpenAPI generation env values override fallbacks', () => {
    const env = buildOpenApiGenerationEnv(
      {
        DATABASE_URL: 'postgres://runtime.example.test/pine',
        SESSION_SECRET: 'runtime-session-secret',
      },
      {
        DATABASE_URL: 'postgres://fallback.example.test/pine',
        SESSION_SECRET: 'fallback-session-secret',
      },
    );

    expect(env.DATABASE_URL).toBe('postgres://runtime.example.test/pine');
    expect(env.SESSION_SECRET).toBe('runtime-session-secret');
  });

  it('generates a secret-free OpenAPI document from registered Fastify routes', async () => {
    const config = createApiTestConfig({
      urls: {
        apiPublicUrl: 'http://localhost:4000',
      },
    });
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;

      expect(document.openapi).toBe('3.1.0');
      expect(document.info.title).toBe('Pine Connect API');
      expect(Object.keys(document.components?.securitySchemes ?? {}).sort()).toEqual([
        'PineConnectMcpBearer',
        'PineConnectSession',
      ]);
      expect(document['x-tagGroups']).toEqual([
        { name: 'Start and auth', tags: ['Health', 'Auth', 'OAuth'] },
        {
          name: 'Customer connectors',
          tags: ['Connectors', 'Provider OAuth', 'Marketplace'],
        },
        { name: 'MCP runtime', tags: ['MCP', 'Confirmations'] },
        { name: 'Provider and developer', tags: ['Developer'] },
        { name: 'Admin governance', tags: ['Admin'] },
      ]);
      expect(new Set(document.tags?.map((tag) => tag.name))).toEqual(
        new Set([
          'Health',
          'Auth',
          'OAuth',
          'Connectors',
          'Provider OAuth',
          'Marketplace',
          'MCP',
          'Confirmations',
          'Developer',
          'Admin',
        ]),
      );
      expect(document.paths).toHaveProperty('/health');
      expect(document.paths['/health']?.get?.tags).toEqual(['Health']);
      expect(document.paths).toHaveProperty('/ready');
      expect(document.paths['/ready']?.get?.tags).toEqual(['Health']);
      expect(document.paths['/.well-known/oauth-protected-resource']?.get?.tags).toEqual(['OAuth']);
      expect(document.paths['/.well-known/oauth-authorization-server']?.get?.tags).toEqual([
        'OAuth',
      ]);
      expect(document.paths['/oauth/register']?.post?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/authorize']?.get?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/token']?.post?.tags).toEqual(['OAuth']);
      expect(document.paths['/oauth/jwks']?.get?.tags).toEqual(['OAuth']);
      expect(document.paths['/connectors/catalog']?.get?.tags).toEqual(['Connectors']);
      expect(document.paths['/connectors/{providerSlug}/{mcpServerSlug}']?.get?.tags).toEqual([
        'Connectors',
      ]);
      expect(document.paths['/connector-deep-links/consume']?.post?.tags).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection']?.get?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection/local-complete']?.post
          ?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/connection/oauth/start']?.post
          ?.tags,
      ).toEqual(['Connectors']);
      expect(document.paths['/provider-oauth/callback']?.get?.tags).toEqual(['Provider OAuth']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions']?.get?.tags,
      ).toEqual(['Connectors']);
      expect(
        document.paths['/connectors/{providerSlug}/{mcpServerSlug}/permissions/{toolId}']?.put
          ?.tags,
      ).toEqual(['Connectors']);
      expect(document.paths['/confirmations/{sessionId}']?.get?.tags).toEqual(['Confirmations']);
      expect(document.paths['/confirmations/{sessionId}/approve']?.post?.tags).toEqual([
        'Confirmations',
      ]);
      expect(document.paths['/confirmations/{sessionId}/deny']?.post?.tags).toEqual([
        'Confirmations',
      ]);
      expect(responseCodes(document, '/confirmations/{sessionId}', 'get')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '503',
      ]);
      expect(responseCodes(document, '/confirmations/{sessionId}/approve', 'post')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '409',
        '503',
      ]);
      expect(responseCodes(document, '/confirmations/{sessionId}/deny', 'post')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '409',
        '503',
      ]);
      const confirmationSessionProperties = nestedSchemaProperties(
        responseSchema(document, '/confirmations/{sessionId}', 'get')?.properties?.session,
      );
      const confirmationSessionParameter = document.paths[
        '/confirmations/{sessionId}'
      ]?.get?.parameters?.find((parameter) => parameter.name === 'sessionId');
      expect(confirmationSessionParameter?.schema).toMatchObject({
        type: 'string',
        minLength: 1,
        maxLength: 240,
        pattern: '^[A-Za-z0-9_-]+$',
      });
      expect(confirmationSessionProperties).toHaveProperty('sessionId');
      expect(confirmationSessionProperties).toHaveProperty('providerSlug');
      expect(confirmationSessionProperties).toHaveProperty('mcpServerSlug');
      expect(confirmationSessionProperties).toHaveProperty('toolWireName');
      expect(confirmationSessionProperties).toHaveProperty('riskLevel');
      expect(confirmationSessionProperties).toHaveProperty('intentDigest');
      expect(confirmationSessionProperties).toHaveProperty('createdAt');
      expect(confirmationSessionProperties).toHaveProperty('expiresAt');
      expect(confirmationSessionProperties).toHaveProperty('status');
      expect(confirmationSessionProperties).not.toHaveProperty('userId');
      expect(confirmationSessionProperties).not.toHaveProperty('tokenHash');
      expect(confirmationSessionProperties).not.toHaveProperty('requestArguments');
      const approvalResponseProperties = responseSchema(
        document,
        '/confirmations/{sessionId}/approve',
        'post',
      )?.properties;
      expect(approvalResponseProperties).toHaveProperty('confirmationToken');
      expect(approvalResponseProperties).toHaveProperty('session');
      expect(
        responseCodes(
          document,
          '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/tools',
          'get',
        ),
      ).toContain('404');
      expect(responseCodes(document, '/admin/providers/{providerSlug}/status', 'patch')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '503',
      ]);
      expect(
        responseCodes(
          document,
          '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/status',
          'patch',
        ),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      expect(
        responseCodes(
          document,
          '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/endpoints/{environment}/status',
          'patch',
        ),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      expect(responseCodes(document, '/admin/tools/{toolId}/status', 'patch')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '503',
      ]);
      const providerStatusProperties = nestedSchemaProperties(
        responseSchema(document, '/admin/providers/{providerSlug}/status', 'patch')?.properties
          ?.provider,
      );
      expect(providerStatusProperties).toHaveProperty('providerSlug');
      expect(providerStatusProperties).toHaveProperty('previousStatus');
      expect(providerStatusProperties).toHaveProperty('newStatus');

      const mcpServerStatusProperties = nestedSchemaProperties(
        responseSchema(
          document,
          '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/status',
          'patch',
        )?.properties?.mcpServer,
      );
      expect(mcpServerStatusProperties).toHaveProperty('mcpServerSlug');
      expect(mcpServerStatusProperties).toHaveProperty('previousStatus');
      expect(mcpServerStatusProperties).toHaveProperty('newStatus');

      const endpointStatusProperties = nestedSchemaProperties(
        responseSchema(
          document,
          '/admin/providers/{providerSlug}/mcp-servers/{mcpServerSlug}/endpoints/{environment}/status',
          'patch',
        )?.properties?.endpoint,
      );
      expect(endpointStatusProperties).toHaveProperty('endpointHost');
      expect(endpointStatusProperties).toHaveProperty('previousStatus');
      expect(endpointStatusProperties).toHaveProperty('newStatus');

      const toolStatusProperties = nestedSchemaProperties(
        responseSchema(document, '/admin/tools/{toolId}/status', 'patch')?.properties?.tool,
      );
      expect(toolStatusProperties).toHaveProperty('wireName');
      expect(toolStatusProperties).toHaveProperty('previousStatus');
      expect(toolStatusProperties).toHaveProperty('newStatus');
      expect(responseSchema(document, '/admin/session', 'get')?.required).toEqual([
        'authenticated',
        'user',
        'adminAccess',
      ]);
      expect(document.paths['/developer/session']?.get?.tags).toEqual(['Developer']);
      expect(responseCodes(document, '/developer/session', 'get')).toEqual([
        '200',
        '401',
        '403',
        '503',
      ]);
      const developerSessionSchema = responseSchema(document, '/developer/session', 'get');
      expect(developerSessionSchema?.required).toEqual([
        'authenticated',
        'user',
        'capabilities',
        'memberships',
      ]);
      const developerMembershipProperties = nestedSchemaProperties(
        (developerSessionSchema?.properties?.memberships as OpenApiTestSchema | undefined)?.items,
      );
      expect(developerMembershipProperties).toHaveProperty('providerId');
      expect(developerMembershipProperties).toHaveProperty('providerSlug');
      expect(developerMembershipProperties).toHaveProperty('membershipRole');
      expect(developerMembershipProperties).toHaveProperty('status');
      expect(developerMembershipProperties).not.toHaveProperty('providerSecret');
      expect(developerMembershipProperties).not.toHaveProperty('authConfigRef');
      expect(
        responseCodes(document, '/developer/providers/{providerId}/analytics', 'get'),
      ).toEqual(['200', '400', '401', '403', '503']);
      expect(
        responseCodes(document, '/developer/providers/{providerId}/analytics/report', 'get'),
      ).toEqual(['200', '400', '401', '403', '503']);
      expect(document.paths['/developer/providers/{providerId}/analytics']?.get?.operationId).toBe(
        'read-developer-provider-analytics',
      );
      expect(
        document.paths['/developer/providers/{providerId}/analytics/report']?.get?.operationId,
      ).toBe('export-developer-provider-analytics-report');
      const providerAnalyticsSchema = responseSchema(
        document,
        '/developer/providers/{providerId}/analytics',
        'get',
      );
      expect(providerAnalyticsSchema?.required).toEqual([
        'provider',
        'environment',
        'window',
        'generatedAt',
        'freshness',
        'privacy',
        'totals',
        'latencyBands',
        'denialReasons',
        'buckets',
        'validationHealth',
      ]);
      const providerAnalyticsProviderProperties = nestedSchemaProperties(
        providerAnalyticsSchema?.properties?.provider,
      );
      expect(providerAnalyticsProviderProperties?.id).toMatchObject({
        pattern: '^provider_[a-f0-9]{12}$',
      });
      expect(providerAnalyticsProviderProperties).not.toHaveProperty('authConfigRef');
      expect(providerAnalyticsProviderProperties).not.toHaveProperty('endpointUrl');
      const providerAnalyticsReportSchema = responseSchema(
        document,
        '/developer/providers/{providerId}/analytics/report',
        'get',
      );
      expect(providerAnalyticsReportSchema?.required).toContain('report');
      const providerAnalyticsReportProperties = nestedSchemaProperties(
        providerAnalyticsReportSchema?.properties?.report,
      );
      expect(providerAnalyticsReportProperties?.containsUserLevelData).toMatchObject({
        enum: [false],
      });
      expect(providerAnalyticsReportProperties?.containsRawPayloads).toMatchObject({
        enum: [false],
      });
      expect(providerAnalyticsReportProperties?.containsSecrets).toMatchObject({
        enum: [false],
      });

      expect(responseCodes(document, '/admin/provider-memberships', 'get')).toEqual([
        '200',
        '401',
        '403',
        '503',
      ]);
      expect(responseCodes(document, '/admin/provider-memberships', 'post')).toEqual([
        '201',
        '400',
        '401',
        '403',
        '503',
      ]);
      expect(
        responseCodes(document, '/admin/provider-memberships/{membershipId}', 'patch'),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      const adminMembershipListSchema = responseSchema(
        document,
        '/admin/provider-memberships',
        'get',
      );
      expect(adminMembershipListSchema?.required).toEqual(['memberships']);
      const adminMembershipProperties = nestedSchemaProperties(
        (adminMembershipListSchema?.properties?.memberships as OpenApiTestSchema | undefined)
          ?.items,
      );
      expect(adminMembershipProperties).toHaveProperty('id');
      expect(adminMembershipProperties).toHaveProperty('providerId');
      expect(adminMembershipProperties).toHaveProperty('userEmail');
      expect(adminMembershipProperties).toHaveProperty('membershipRole');
      expect(adminMembershipProperties).toHaveProperty('status');
      expect(adminMembershipProperties).not.toHaveProperty('sessionCookie');
      expect(adminMembershipProperties).not.toHaveProperty('providerToken');

      const adminAuditEventsSchema = responseSchema(document, '/admin/audit-events', 'get');
      expect(adminAuditEventsSchema?.required).toEqual(['events', 'limit']);
      const adminAuditEventProperties = nestedSchemaProperties(
        (adminAuditEventsSchema?.properties?.events as OpenApiTestSchema | undefined)?.items,
      );
      expect(adminAuditEventProperties?.id).toMatchObject({ pattern: '^event_[a-f0-9]{12}$' });
      expect(adminAuditEventProperties?.targetId).toMatchObject({
        anyOf: [{ type: 'string', pattern: '^target_[a-f0-9]{12}$' }, { type: 'null' }],
      });
      expect(responseSchema(document, '/admin/operations/summary', 'get')?.required).toEqual([
        'environment',
        'generatedAt',
        'totals',
        'providers',
      ]);
      expect(responseCodes(document, '/admin/runtime-safety', 'get')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '503',
      ]);
      expect(responseCodes(document, '/admin/runtime-safety/kill-switches', 'post')).toEqual([
        '201',
        '400',
        '401',
        '403',
        '503',
      ]);
      expect(
        responseCodes(document, '/admin/runtime-safety/kill-switches/{id}/deactivate', 'post'),
      ).toEqual(['200', '401', '403', '404', '503']);
      expect(responseCodes(document, '/admin/runtime-safety/rate-limit-policies', 'post')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '503',
      ]);
      expect(
        responsePropertyConstValues(
          document,
          '/developer/marketplace-listings',
          'get',
          '503',
          'error',
        ),
      ).toEqual(['marketplace_listing_unavailable', 'session_lookup_failed']);
      expect(
        responsePropertyConstValues(
          document,
          '/developer/marketplace-listings',
          'get',
          '503',
          'message',
        ),
      ).toEqual([
        'Pine Connect could not verify marketplace listing access. Try again shortly.',
        'Pine Connect could not verify your session. Try again shortly.',
      ]);
      expect(
        responsePropertyConstValues(document, '/admin/marketplace-listings', 'get', '503', 'error'),
      ).toEqual(['authentication_unavailable', 'marketplace_listing_unavailable']);
      expect(
        responseCodes(document, '/admin/marketplace/listings/{listingId}/badges', 'get'),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      expect(
        responseCodes(document, '/developer/marketplace-listings/{listingId}/badges', 'get'),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      expect(
        responseCodes(document, '/admin/marketplace/listings/{listingId}/badges', 'post'),
      ).toEqual(['200', '400', '401', '403', '404', '409', '503']);
      expect(
        responseCodes(
          document,
          '/admin/marketplace/listings/{listingId}/badges/{badgeId}/revoke',
          'post',
        ),
      ).toEqual(['200', '400', '401', '403', '404', '503']);
      const adminBadgeListSchema = responseSchema(
        document,
        '/admin/marketplace/listings/{listingId}/badges',
        'get',
      );
      expect(adminBadgeListSchema?.required).toEqual(['badges', 'catalog']);
      const adminBadgeProperties = nestedSchemaProperties(
        (adminBadgeListSchema?.properties?.badges as OpenApiTestSchema | undefined)?.items,
      );
      expect(adminBadgeProperties).toHaveProperty('badgeKey');
      expect(adminBadgeProperties).toHaveProperty('environment');
      expect(adminBadgeProperties).toHaveProperty('evidenceSummary');
      expect(adminBadgeProperties).not.toHaveProperty('endpointUrl');
      expect(adminBadgeProperties).not.toHaveProperty('authConfigRef');
      expect(adminBadgeProperties).not.toHaveProperty('token');
      expect(adminBadgeProperties).not.toHaveProperty('providerPayload');
      const developerBadgeListSchema = responseSchema(
        document,
        '/developer/marketplace-listings/{listingId}/badges',
        'get',
      );
      expect(developerBadgeListSchema?.required).toEqual(['badges', 'catalog']);
      const developerBadgeProperties = nestedSchemaProperties(
        (developerBadgeListSchema?.properties?.badges as OpenApiTestSchema | undefined)?.items,
      );
      expect(developerBadgeProperties).toHaveProperty('badgeKey');
      expect(developerBadgeProperties).toHaveProperty('environment');
      expect(developerBadgeProperties).toHaveProperty('environmentLabel');
      expect(developerBadgeProperties).toHaveProperty('guidance');
      expect(developerBadgeProperties).not.toHaveProperty('grantedByUserId');
      expect(developerBadgeProperties).not.toHaveProperty('revokedByUserId');
      const userMarketplaceListProperties = nestedSchemaProperties(
        (responseSchema(document, '/marketplace/listings', 'get')?.properties
          ?.listings as OpenApiTestSchema | undefined)?.items,
      );
      const userMarketplaceBadgeProperties = nestedSchemaProperties(
        (userMarketplaceListProperties?.badges as OpenApiTestSchema | undefined)?.items,
      );
      expect(userMarketplaceBadgeProperties).toHaveProperty('key');
      expect(userMarketplaceBadgeProperties).toHaveProperty('environment');
      expect(userMarketplaceBadgeProperties).toHaveProperty('environmentLabel');
      expect(userMarketplaceBadgeProperties).not.toHaveProperty('status');
      expect(userMarketplaceBadgeProperties).not.toHaveProperty('revokedByUserId');
      expect(
        responsePropertyConstValues(
          document,
          '/admin/marketplace-listings',
          'get',
          '503',
          'message',
        ),
      ).toEqual([
        'Pine Connect could not complete that marketplace listing action right now.',
        'Pine Connect could not verify your admin session. Try again shortly.',
      ]);
      const runtimeSafetyProperties = responseSchema(
        document,
        '/admin/runtime-safety',
        'get',
      )?.properties;
      expect(runtimeSafetyProperties).toHaveProperty('killSwitches');
      expect(runtimeSafetyProperties).toHaveProperty('rateLimitPolicies');
      const killSwitchProperties = nestedSchemaProperties(
        (runtimeSafetyProperties?.killSwitches as OpenApiTestSchema | undefined)?.items,
      );
      expect(killSwitchProperties).toHaveProperty('providerSlug');
      expect(killSwitchProperties).toHaveProperty('mcpServerSlug');
      expect(killSwitchProperties).toHaveProperty('endpointId');
      expect(killSwitchProperties).toHaveProperty('toolWireName');
      expect(killSwitchProperties).not.toHaveProperty('reason');
      const rateLimitPolicyProperties = nestedSchemaProperties(
        (runtimeSafetyProperties?.rateLimitPolicies as OpenApiTestSchema | undefined)?.items,
      );
      expect(rateLimitPolicyProperties).toHaveProperty('scopeKind');
      expect(rateLimitPolicyProperties).toHaveProperty('limit');
      expect(rateLimitPolicyProperties).toHaveProperty('windowSeconds');
      expect(rateLimitPolicyProperties).not.toHaveProperty('counterKey');
      const createKillSwitchBody =
        document.paths['/admin/runtime-safety/kill-switches']?.post?.requestBody?.content?.[
          'application/json'
        ]?.schema;
      expect(createKillSwitchBody?.required).toEqual(['scope', 'providerSlug', 'reason']);
      const runtimeSafetyJson = JSON.stringify({
        read: document.paths['/admin/runtime-safety'],
        createKillSwitch: document.paths['/admin/runtime-safety/kill-switches'],
        deactivateKillSwitch: document.paths['/admin/runtime-safety/kill-switches/{id}/deactivate'],
        upsertPolicy: document.paths['/admin/runtime-safety/rate-limit-policies'],
      });
      expect(runtimeSafetyJson).not.toMatch(
        /counterKey|endpointUrl|authConfigRef|providerToken|rawToolPayload|databaseUrl|redisUrl|kmsMaterial/iu,
      );
      expect(
        responseSchema(
          document,
          '/developer/mcp-server-submissions/{submissionId}/tool-previews',
          'get',
        )?.required,
      ).toEqual(['previewRuns']);
      const developerPreviewRunProperties = nestedSchemaProperties(
        (
          responseSchema(
            document,
            '/developer/mcp-server-submissions/{submissionId}/tool-previews',
            'get',
          )?.properties?.previewRuns as OpenApiTestSchema | undefined
        )?.items,
      );
      expect(developerPreviewRunProperties).toHaveProperty('items');
      const developerPreviewItemProperties = nestedSchemaProperties(
        (developerPreviewRunProperties?.items as OpenApiTestSchema | undefined)?.items,
      );
      expect(developerPreviewItemProperties).toHaveProperty('displayName');
      expect(developerPreviewItemProperties).toHaveProperty('schemaFingerprint');
      expect(developerPreviewItemProperties).toHaveProperty('suggestion');
      expect(developerPreviewItemProperties).not.toHaveProperty('endpointUrl');
      expect(developerPreviewItemProperties).not.toHaveProperty('authConfigRef');
      expect(developerPreviewItemProperties).not.toHaveProperty('rawProviderResponse');
      expect(
        responseSchema(
          document,
          '/developer/mcp-server-submissions/{submissionId}/endpoints/{endpointSubmissionId}/tool-previews',
          'post',
          '201',
        )?.required,
      ).toEqual(['previewRun']);
      expect(
        responseSchema(
          document,
          '/developer/tool-preview-items/{previewItemId}/suggestion',
          'patch',
        )?.required,
      ).toEqual(['suggestion']);
      expect(
        responseSchema(
          document,
          '/admin/mcp-server-submissions/{submissionId}/tool-previews',
          'get',
        )?.required,
      ).toEqual(['previewRuns']);
      expect(
        responseSchema(document, '/admin/tool-preview-runs/{previewRunId}/import', 'post')
          ?.required,
      ).toEqual(['previewRun', 'tools']);
      const previewOpenApiJson = JSON.stringify({
        developerList:
          document.paths['/developer/mcp-server-submissions/{submissionId}/tool-previews'],
        developerRequest:
          document.paths[
            '/developer/mcp-server-submissions/{submissionId}/endpoints/{endpointSubmissionId}/tool-previews'
          ],
        developerSuggestion:
          document.paths['/developer/tool-preview-items/{previewItemId}/suggestion'],
        adminList: document.paths['/admin/mcp-server-submissions/{submissionId}/tool-previews'],
        adminImport: document.paths['/admin/tool-preview-runs/{previewRunId}/import'],
      });
      expect(previewOpenApiJson).not.toMatch(
        /endpointUrl|authConfigRef|authMetadata|rawProviderResponse|providerToken|cookie|secret|password|apiKey|authorizationCode/iu,
      );
      const confirmationJson = JSON.stringify({
        read: document.paths['/confirmations/{sessionId}'],
        approve: document.paths['/confirmations/{sessionId}/approve'],
        deny: document.paths['/confirmations/{sessionId}/deny'],
      });
      expect(confirmationJson).not.toMatch(
        /requestArguments|rawArgs|tokenHash|providerToken|authConfigRef|cookie|secret|password/iu,
      );
      expect(document.paths['/mcp']?.post?.tags).toEqual(['MCP']);
      expect(JSON.stringify(document)).not.toContain(config.session.secret);
      expect(JSON.stringify(document)).not.toContain(config.keycloak.clientSecret);
      expect(JSON.stringify(document)).not.toContain(config.database.url);
      expect(credentialLookingExampleValues(document)).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it('writes the OpenAPI artifact through generateOpenApiDocument', async () => {
    const temporaryDirectory = mkdtempSync(join(tmpdir(), 'pine-connect-openapi-'));
    const targetPath = join(temporaryDirectory, 'pine-connect-api.json');
    const config = createApiTestConfig({
      urls: {
        apiPublicUrl: 'http://localhost:4000',
      },
    });
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    const previousApiPublicUrl = process.env.API_PUBLIC_URL;

    try {
      process.env.API_PUBLIC_URL = 'http://localhost:4000';
      await generateOpenApiDocument(targetPath);
      await app.ready();

      const generatedArtifact = JSON.parse(readFileSync(targetPath, 'utf8')) as OpenApiTestDocument;
      const sourceGeneratedDocument = app.swagger() as OpenApiTestDocument;

      expect(generatedArtifact).toEqual(sourceGeneratedDocument);
    } finally {
      if (previousApiPublicUrl === undefined) {
        delete process.env.API_PUBLIC_URL;
      } else {
        process.env.API_PUBLIC_URL = previousApiPublicUrl;
      }
      await app.close();
      rmSync(temporaryDirectory, { force: true, recursive: true });
    }
  });

  it('documents runtime status codes and optional OAuth default fields accurately', async () => {
    const config = createApiTestConfig();
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;

      expect(responseCodes(document, '/auth/pine-connect/authorize', 'get')).toEqual([
        '302',
        '400',
      ]);
      expect(responseCodes(document, '/auth/keycloak/start', 'get')).toEqual(['302', '400', '503']);
      expect(responseCodes(document, '/oauth/authorize', 'get')).toEqual(['302', '400', '503']);
      expect(responseCodes(document, '/mcp', 'get')).toEqual(['405']);
      expect(responseCodes(document, '/mcp', 'delete')).toEqual(['405']);
      expect(responseCodes(document, '/mcp', 'post')).toEqual(['200', '401', '500', '503']);
      expect(responseCodes(document, '/connectors/catalog', 'get')).toEqual([
        '200',
        '401',
        '403',
        '503',
      ]);
      expect(responseCodes(document, '/confirmations/{sessionId}', 'get')).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '503',
      ]);

      const registrationRequired =
        document.paths['/oauth/register']?.post?.requestBody?.content?.['application/json']?.schema
          ?.required;
      expect(registrationRequired).toEqual(['redirect_uris']);

      const authorizeScopeParameter = document.paths['/oauth/authorize']?.get?.parameters?.find(
        (parameter) => parameter.name === 'scope',
      );
      expect(authorizeScopeParameter?.required).toBe(false);

      const keycloakLogoutOperation = document.paths['/auth/keycloak/logout']?.post;
      const keycloakLogoutResponseSchema =
        keycloakLogoutOperation?.responses?.['200']?.content?.['application/json']?.schema;
      expect(keycloakLogoutResponseSchema?.required).toEqual([
        'authenticated',
        'keycloakLogoutUrl',
      ]);
      expect(keycloakLogoutResponseSchema?.properties).toHaveProperty('keycloakLogoutUrl');
      expect(
        keycloakLogoutOperation?.requestBody?.content?.['application/json']?.schema?.properties,
      ).toHaveProperty('returnTo');
      expect(keycloakLogoutOperation?.requestBody?.required).toBe(false);
    } finally {
      await app.close();
    }
  });

  it('keeps the committed OpenAPI JSON artifact fresh with the generated document', async () => {
    const config = createApiTestConfig({
      urls: {
        apiPublicUrl: 'http://localhost:4000',
      },
    });
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;
      const committedArtifact = JSON.parse(
        readFileSync(
          new URL('../../../docs/static/openapi/pine-connect-api.json', import.meta.url),
          'utf8',
        ),
      ) as OpenApiTestDocument;

      expect(committedArtifact).toEqual(document);
    } finally {
      await app.close();
    }
  });

  it('keeps generated Docusaurus API reference fragments fresh for critical contract details', () => {
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'start-pine-connect-browser-authorization.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toEqual(['302', '400']);
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>('reject-mcp-get-requests.StatusCodes.json')
          .responses,
      ),
    ).toEqual(['405']);
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'handle-mcp-json-rpc-over-http.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toEqual(['200', '401', '500', '503']);
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'list-safe-mcp-tool-summaries-for-one-provider-mcp-server.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toContain('404');

    expect(
      readGeneratedJson<GeneratedRequestSchemaDocument>(
        'register-a-public-mcp-o-auth-client.RequestSchema.json',
      ).body?.content?.['application/json']?.schema?.required,
    ).toEqual(['redirect_uris']);

    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'read-current-developer-session-and-provider-memberships.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toEqual(['200', '401', '403', '503']);
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'create-a-provider-developer-membership.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toEqual(['201', '400', '401', '403', '503']);
    expect(
      Object.keys(
        readGeneratedJson<GeneratedStatusCodesDocument>(
          'update-a-provider-developer-membership.StatusCodes.json',
        ).responses,
      ).sort(),
    ).toEqual(['200', '400', '401', '403', '404', '503']);

    const authorizeScopeParameter = readGeneratedJson<GeneratedParamsDocument>(
      'authorize-mcp-client-access-to-pine-connect.ParamsDetails.json',
    ).parameters.find((parameter) => parameter.name === 'scope');
    expect(authorizeScopeParameter?.required).toBe(false);

    const keycloakLogoutGeneratedRequest = readGeneratedJson<GeneratedRequestSchemaDocument>(
      'logout-pine-connect-and-keycloak-browser-sessions.RequestSchema.json',
    );
    expect(
      keycloakLogoutGeneratedRequest.body?.content?.['application/json']?.schema?.properties,
    ).toHaveProperty('returnTo');
    expect(keycloakLogoutGeneratedRequest.body?.required).toBe(false);
    const keycloakLogoutGeneratedSchema = readGeneratedJson<GeneratedStatusCodesDocument>(
      'logout-pine-connect-and-keycloak-browser-sessions.StatusCodes.json',
    ).responses['200']?.content?.['application/json']?.schema;
    expect(keycloakLogoutGeneratedSchema?.required).toEqual(['authenticated', 'keycloakLogoutUrl']);
  });

  it('prepares every OpenAPI operation for Docusaurus generation', async () => {
    const config = createApiTestConfig();
    const app = await buildApiApp(config, {
      authServiceFactory: createOpenApiAuthServiceFactory(),
    });

    try {
      await app.ready();
      const document = app.swagger() as OpenApiTestDocument;
      const operationsMissingSummary = Object.entries(document.paths).flatMap(([path, pathItem]) =>
        Object.entries(pathItem)
          .filter(
            ([, operation]) =>
              operation.summary === undefined && operation.operationId === undefined,
          )
          .map(([method]) => `${method.toUpperCase()} ${path}`),
      );

      expect(operationsMissingSummary).toEqual([]);
    } finally {
      await app.close();
    }
  });
});

function responseCodes(
  document: OpenApiTestDocument,
  path: string,
  method: string,
): readonly string[] {
  return Object.keys(document.paths[path]?.[method]?.responses ?? {}).sort();
}

function responseSchema(
  document: OpenApiTestDocument,
  path: string,
  method: string,
  statusCode = '200',
): OpenApiTestSchema | undefined {
  return document.paths[path]?.[method]?.responses?.[statusCode]?.content?.['application/json']
    ?.schema;
}

function responsePropertyConstValues(
  document: OpenApiTestDocument,
  path: string,
  method: string,
  statusCode: string,
  propertyName: string,
): readonly string[] {
  return [
    ...propertyConstValues(responseSchema(document, path, method, statusCode), propertyName),
  ].sort();
}

function propertyConstValues(
  schema: OpenApiTestSchema | undefined,
  propertyName: string,
): readonly string[] {
  if (schema?.anyOf !== undefined) {
    return schema.anyOf.flatMap((candidate) => propertyConstValues(candidate, propertyName));
  }

  const propertySchema = nestedSchemaProperties(schema)?.[propertyName];
  if (
    typeof propertySchema !== 'object' ||
    propertySchema === null ||
    Array.isArray(propertySchema)
  ) {
    return [];
  }

  const constValue = (propertySchema as OpenApiTestSchema).const;
  if (typeof constValue === 'string') {
    return [constValue];
  }

  const enumValues = (propertySchema as OpenApiTestSchema).enum;
  return enumValues?.filter((value): value is string => typeof value === 'string') ?? [];
}

function nestedSchemaProperties(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const properties = (value as { readonly properties?: unknown }).properties;
  if (typeof properties !== 'object' || properties === null || Array.isArray(properties)) {
    return undefined;
  }

  return properties as Record<string, unknown>;
}

function readGeneratedJson<T>(fileName: string): T {
  return JSON.parse(
    readFileSync(
      new URL(`../../../docs/docs/api-reference/generated/${fileName}`, import.meta.url),
      'utf8',
    ),
  ) as T;
}

function credentialLookingExampleValues(document: OpenApiTestDocument): readonly string[] {
  const matches: string[] = [];

  collectCredentialLookingExampleValues(document, [], matches);

  return matches.sort();
}

function collectCredentialLookingExampleValues(
  value: unknown,
  path: readonly string[],
  matches: string[],
): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectCredentialLookingExampleValues(item, [...path, String(index)], matches),
    );
    return;
  }

  if (typeof value !== 'object' || value === null) {
    if (path.some((part) => part === 'example' || part === 'examples')) {
      collectCredentialMatch(value, path, matches);
    }
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    collectCredentialLookingExampleValues(child, [...path, key], matches);
  }
}

function collectCredentialMatch(value: unknown, path: readonly string[], matches: string[]): void {
  if (typeof value !== 'string') {
    return;
  }

  if (
    /\b(?:bearer\s+[a-z0-9._~+/=-]+|sk_(?:live|test)_[a-z0-9]+|api[_-]?key=|access[_-]?token=|refresh[_-]?token=|client[_-]?secret=|authorization[_-]?code=|auth[_-]?code=|raw[_-]?(?:token|secret|code|key))\b/iu.test(
      value,
    )
  ) {
    matches.push(`${path.join('.')}: ${value}`);
  }
}
