import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import type { RegistryRepository } from '@pine-connect/registry';
import { createHash, randomBytes } from 'node:crypto';
import type { ResolvedRegistryConnector } from '../mcp/registry-connector-resolution.js';
import { resolveRegistryConnectorDetails } from '../mcp/registry-connector-resolution.js';
import type { ProviderOAuthClient } from './provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from './provider-oauth-config.js';
import {
  hashProviderOAuthState,
  type ProviderOAuthStateStore,
} from './provider-oauth-state-store.js';

const providerOAuthUnavailableReason = 'provider_oauth_unavailable';
const providerOAuthCallbackFailedReason = 'provider_oauth_callback_failed';

/**
 * Input used to start a provider OAuth flow.
 */
export interface StartProviderOAuthInput {
  readonly requestId: string;
  readonly actorUserId: string;
  readonly userId: string;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}

/**
 * Result returned by provider OAuth start orchestration.
 */
export type StartProviderOAuthResult =
  | {
      readonly status: 'started';
      readonly authorizationUrl: string;
      readonly expiresAt: Date;
    }
  | {
      readonly status: 'unavailable';
      readonly reason: string;
    };

/**
 * Input accepted by the provider OAuth callback.
 */
export interface CompleteProviderOAuthCallbackInput {
  readonly requestId: string;
  readonly code: string | null;
  readonly state: string | null;
}

/**
 * Result returned by provider OAuth callback completion.
 */
export type CompleteProviderOAuthCallbackResult =
  | {
      readonly status: 'completed';
      readonly providerSlug: string;
      readonly mcpServerSlug: string;
    }
  | {
      readonly status: 'failed';
      readonly reason: string;
      readonly providerSlug?: string;
      readonly mcpServerSlug?: string;
    };

/**
 * Connection service surface needed by provider OAuth completion.
 */
export interface ProviderOAuthConnectionService {
  completeOAuthConnection(input: {
    readonly requestId: string;
    readonly environment: PineConfig['environment'];
    readonly actorUserId: string;
    readonly userId: string;
    readonly providerId: string;
    readonly providerSlug: string;
    readonly mcpServerId: string;
    readonly mcpServerSlug: string;
    readonly authBoundary: UserConnection['authBoundary'];
    readonly externalAccountRef: string;
    readonly scopes: readonly string[];
  }): Promise<{ readonly connection: UserConnection }>;
}

/**
 * Vault token service surface needed by provider OAuth completion.
 */
export interface ProviderOAuthVaultTokenService {
  storeToken(input: {
    readonly requestId: string;
    readonly environment: PineConfig['environment'];
    readonly actorUserId: string;
    readonly userConnectionId: string;
    readonly tokenType: 'access_token' | 'refresh_token';
    readonly rawToken: string;
    readonly scopes: readonly string[];
    readonly expiresAt: Date | null;
  }): Promise<unknown>;
}

/**
 * Dependencies required by the provider OAuth orchestration service.
 */
export interface ProviderOAuthServiceOptions {
  readonly config: PineConfig;
  readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'>;
  readonly configResolver: ProviderOAuthConfigResolver;
  readonly stateStore: ProviderOAuthStateStore;
  readonly oauthClient: ProviderOAuthClient;
  readonly connectionService: ProviderOAuthConnectionService;
  readonly vaultTokenService: ProviderOAuthVaultTokenService;
  readonly auditWriter: AuditEventWriter;
  readonly now?: () => Date;
}

/**
 * Orchestrates external provider OAuth start, callback, connection, and token persistence.
 */
export class ProviderOAuthService {
  private readonly config: PineConfig;
  private readonly registryRepository: Pick<RegistryRepository, 'getMcpServerWithTools'>;
  private readonly configResolver: ProviderOAuthConfigResolver;
  private readonly stateStore: ProviderOAuthStateStore;
  private readonly oauthClient: ProviderOAuthClient;
  private readonly connectionService: ProviderOAuthConnectionService;
  private readonly vaultTokenService: ProviderOAuthVaultTokenService;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: () => Date;

  constructor(options: ProviderOAuthServiceOptions) {
    this.config = options.config;
    this.registryRepository = options.registryRepository;
    this.configResolver = options.configResolver;
    this.stateStore = options.stateStore;
    this.oauthClient = options.oauthClient;
    this.connectionService = options.connectionService;
    this.vaultTokenService = options.vaultTokenService;
    this.auditWriter = options.auditWriter;
    this.now = options.now ?? (() => new Date());
  }

  async start(input: StartProviderOAuthInput): Promise<StartProviderOAuthResult> {
    const connector = await resolveRegistryConnectorDetails(this.registryRepository, {
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      environment: this.config.environment,
    });
    const endpoint = connector?.activeEndpoint ?? null;
    if (connector === null || endpoint === null) {
      await this.writeAudit(input, 'error', providerOAuthUnavailableReason, null);
      return { status: 'unavailable', reason: providerOAuthUnavailableReason };
    }

    if (endpoint.authType !== 'oauth2' || endpoint.authConfigRef === null) {
      await this.writeAudit(input, 'deny', providerOAuthUnavailableReason, connector);
      return { status: 'unavailable', reason: providerOAuthUnavailableReason };
    }

    const providerConfig = this.configResolver.resolve(endpoint.authConfigRef);
    if (providerConfig === null) {
      await this.writeAudit(input, 'error', providerOAuthUnavailableReason, connector);
      return { status: 'unavailable', reason: providerOAuthUnavailableReason };
    }

    const now = this.now();
    const expiresAt = new Date(now.getTime() + this.config.auth.stateTtlSeconds * 1000);
    const state = createOAuthRandomValue();
    const codeVerifier = createOAuthRandomValue();
    const scopes =
      providerConfig.scopes.length > 0 ? providerConfig.scopes : collectRequiredScopes(connector);

    await this.stateStore.save(
      {
        stateHash: hashProviderOAuthState(state),
        userId: input.userId,
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authConfigRef: endpoint.authConfigRef,
        codeVerifier,
        scopes,
        environment: this.config.environment,
        createdAt: now,
        expiresAt,
      },
      this.config.auth.stateTtlSeconds,
    );

    await this.writeAudit(input, 'allow', 'provider_oauth_started', connector);

    return {
      status: 'started',
      authorizationUrl: buildProviderAuthorizationUrl({
        authorizationUrl: providerConfig.authorizationUrl,
        clientId: providerConfig.clientId,
        redirectUri: this.callbackUrl(),
        scopes,
        state,
        codeChallenge: createCodeChallenge(codeVerifier),
      }),
      expiresAt,
    };
  }

  async completeCallback(
    input: CompleteProviderOAuthCallbackInput,
  ): Promise<CompleteProviderOAuthCallbackResult> {
    if (!input.code || !input.state) {
      await this.writeCallbackAudit(input.requestId, 'error', providerOAuthCallbackFailedReason);
      return { status: 'failed', reason: providerOAuthUnavailableReason };
    }

    const stateRecord = await this.stateStore.consume({
      stateHash: hashProviderOAuthState(input.state),
      environment: this.config.environment,
      now: this.now(),
    });

    if (stateRecord === null) {
      await this.writeCallbackAudit(input.requestId, 'deny', providerOAuthUnavailableReason);
      return { status: 'failed', reason: providerOAuthUnavailableReason };
    }

    const connector = await resolveRegistryConnectorDetails(this.registryRepository, {
      providerSlug: stateRecord.providerSlug,
      mcpServerSlug: stateRecord.mcpServerSlug,
      environment: this.config.environment,
    });
    const providerConfig = this.configResolver.resolve(stateRecord.authConfigRef);
    if (connector === null || providerConfig === null) {
      await this.writeCallbackAudit(
        input.requestId,
        'error',
        providerOAuthUnavailableReason,
        stateRecord,
      );
      return {
        status: 'failed',
        reason: providerOAuthUnavailableReason,
        providerSlug: stateRecord.providerSlug,
        mcpServerSlug: stateRecord.mcpServerSlug,
      };
    }

    try {
      const tokenResult = await this.oauthClient.exchangeCode({
        tokenUrl: providerConfig.tokenUrl,
        clientId: providerConfig.clientId,
        clientSecret: providerConfig.clientSecret,
        code: input.code,
        codeVerifier: stateRecord.codeVerifier,
        redirectUri: this.callbackUrl(),
        timeoutMs: this.config.provider.callTimeoutMs,
      });
      const scopes = tokenResult.scopes.length > 0 ? tokenResult.scopes : stateRecord.scopes;
      const connectionResult = await this.connectionService.completeOAuthConnection({
        requestId: input.requestId,
        environment: this.config.environment,
        actorUserId: stateRecord.userId,
        userId: stateRecord.userId,
        providerId: connector.provider.id,
        providerSlug: stateRecord.providerSlug,
        mcpServerId: connector.server.id,
        mcpServerSlug: stateRecord.mcpServerSlug,
        authBoundary: connector.server.authBoundary,
        externalAccountRef:
          tokenResult.externalAccountRef ?? `${stateRecord.providerSlug}:${stateRecord.userId}`,
        scopes,
      });

      await this.vaultTokenService.storeToken({
        requestId: input.requestId,
        environment: this.config.environment,
        actorUserId: stateRecord.userId,
        userConnectionId: connectionResult.connection.id,
        tokenType: 'access_token',
        rawToken: tokenResult.accessToken,
        scopes,
        expiresAt: tokenResult.expiresAt,
      });

      if (tokenResult.refreshToken !== null) {
        await this.vaultTokenService.storeToken({
          requestId: input.requestId,
          environment: this.config.environment,
          actorUserId: stateRecord.userId,
          userConnectionId: connectionResult.connection.id,
          tokenType: 'refresh_token',
          rawToken: tokenResult.refreshToken,
          scopes,
          expiresAt: null,
        });
      }

      await this.writeCallbackAudit(
        input.requestId,
        'allow',
        'provider_oauth_completed',
        stateRecord,
      );

      return {
        status: 'completed',
        providerSlug: stateRecord.providerSlug,
        mcpServerSlug: stateRecord.mcpServerSlug,
      };
    } catch {
      await this.writeCallbackAudit(
        input.requestId,
        'error',
        providerOAuthCallbackFailedReason,
        stateRecord,
      );
      return {
        status: 'failed',
        reason: providerOAuthUnavailableReason,
        providerSlug: stateRecord.providerSlug,
        mcpServerSlug: stateRecord.mcpServerSlug,
      };
    }
  }

  private callbackUrl(): string {
    return new URL('/provider-oauth/callback', this.config.urls.apiPublicUrl).toString();
  }

  private async writeAudit(
    input: StartProviderOAuthInput,
    decision: 'allow' | 'deny' | 'error',
    reason: string,
    connector: ResolvedRegistryConnector | null,
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: 'provider.oauth_started',
      actorUserId: input.actorUserId,
      targetType: 'mcp_server',
      targetId: connector?.server.id ?? null,
      requestId: input.requestId,
      environment: this.config.environment,
      decision,
      reason,
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        ...(connector ? { authBoundary: connector.server.authBoundary } : {}),
      },
    });
  }

  private async writeCallbackAudit(
    requestId: string,
    decision: 'allow' | 'deny' | 'error',
    reason: string,
    state?: {
      readonly providerSlug: string;
      readonly mcpServerSlug: string;
      readonly userId: string;
    },
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: 'provider.oauth_callback',
      actorUserId: state?.userId ?? null,
      targetType: 'mcp_server',
      targetId: null,
      requestId,
      environment: this.config.environment,
      decision,
      reason,
      metadata: {
        ...(state
          ? {
              providerSlug: state.providerSlug,
              mcpServerSlug: state.mcpServerSlug,
            }
          : {}),
      },
    });
  }
}

function collectRequiredScopes(connector: ResolvedRegistryConnector): readonly string[] {
  return [...new Set(connector.tools.flatMap((tool) => tool.requiredScopes))].sort();
}

function buildProviderAuthorizationUrl(input: {
  readonly authorizationUrl: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly scopes: readonly string[];
  readonly state: string;
  readonly codeChallenge: string;
}): string {
  const url = new URL(input.authorizationUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('redirect_uri', input.redirectUri);
  if (input.scopes.length > 0) {
    url.searchParams.set('scope', input.scopes.join(' '));
  }
  url.searchParams.set('state', input.state);
  url.searchParams.set('code_challenge', input.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

function createOAuthRandomValue(): string {
  return randomBytes(32).toString('base64url');
}

function createCodeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}
