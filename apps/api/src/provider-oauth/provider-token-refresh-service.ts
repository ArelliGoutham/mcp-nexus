import type { AuditDecision, AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import type {
  ReadVaultAccessTokenInput,
  ReadVaultAccessTokenResult,
  ReadVaultRefreshTokenInput,
  ReadVaultRefreshTokenResult,
  StoreVaultTokenInput,
} from '@pine-connect/vault';
import type { ProviderOAuthClient } from './provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from './provider-oauth-config.js';

/**
 * Runtime token resolution input for one provider-backed user connection.
 */
export interface ResolveProviderTokenInput {
  /** Request correlation ID for audit events and service calls. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: PineConfig['environment'];
  /** Authenticated actor user ID responsible for the runtime call. */
  readonly actorUserId: string;
  /** Tokenless connection whose provider token should be resolved. */
  readonly userConnection: UserConnection;
  /** Provider registry slug, safe for audit metadata and reconnect URLs. */
  readonly providerSlug: string;
  /** MCP server registry slug, safe for audit metadata and reconnect URLs. */
  readonly mcpServerSlug: string;
  /** Registry OAuth config reference for this provider endpoint. */
  readonly authConfigRef: string | null;
}

/**
 * Backend-only provider token resolution result.
 */
export type ResolveProviderTokenResult =
  | { readonly available: true; readonly rawToken: string }
  | {
      readonly available: false;
      readonly reason: 'missing_provider_token' | 'provider_reconnect_required';
      readonly reconnectUrl: string;
    };

/**
 * Vault token service surface needed by provider token refresh.
 */
export interface ProviderTokenRefreshVaultTokenService {
  /** Reads a current backend-only provider access token. */
  readAccessToken(input: ReadVaultAccessTokenInput): Promise<ReadVaultAccessTokenResult>;
  /** Reads a current backend-only provider refresh token. */
  readRefreshToken(input: ReadVaultRefreshTokenInput): Promise<ReadVaultRefreshTokenResult>;
  /** Stores a rotated encrypted provider token. */
  storeToken(input: StoreVaultTokenInput): Promise<unknown>;
}

/**
 * Connection service surface needed by provider token refresh.
 */
export interface ProviderTokenRefreshConnectionService {
  /** Marks a connection reconnect-required when refresh cannot proceed. */
  markReconnectRequired(input: {
    readonly requestId: string;
    readonly environment: PineConfig['environment'];
    readonly actorUserId: string;
    readonly userConnectionId: string;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly reason: 'provider_refresh_token_missing' | 'provider_token_refresh_failed';
  }): Promise<unknown>;

  /** Records successful provider token refresh metadata on the connection. */
  updateConnectionAfterRefresh(input: {
    readonly requestId: string;
    readonly environment: PineConfig['environment'];
    readonly actorUserId: string;
    readonly userConnectionId: string;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
    readonly scopes: readonly string[];
  }): Promise<unknown>;
}

/**
 * Dependencies required by ProviderTokenRefreshService.
 */
export interface ProviderTokenRefreshServiceOptions {
  /** Runtime config used for timeouts and reconnect URLs. */
  readonly config: PineConfig;
  /** Resolver for provider OAuth client configuration. */
  readonly configResolver: ProviderOAuthConfigResolver;
  /** OAuth client used for refresh-token grants. */
  readonly oauthClient: ProviderOAuthClient;
  /** Vault service used to read and rotate provider token values. */
  readonly vaultTokenService: ProviderTokenRefreshVaultTokenService;
  /** Connection service used for refresh metadata and reconnect-required state. */
  readonly connectionService: ProviderTokenRefreshConnectionService;
  /** Audit writer used for masked provider refresh events. */
  readonly auditWriter: AuditEventWriter;
  /** Clock used for deterministic token rotation timestamps. */
  readonly now?: () => Date;
}

/**
 * Resolves provider access tokens for backend runtime calls, refreshing expired tokens when possible.
 */
export class ProviderTokenRefreshService {
  private readonly config: PineConfig;
  private readonly configResolver: ProviderOAuthConfigResolver;
  private readonly oauthClient: ProviderOAuthClient;
  private readonly vaultTokenService: ProviderTokenRefreshVaultTokenService;
  private readonly connectionService: ProviderTokenRefreshConnectionService;
  private readonly auditWriter: AuditEventWriter;
  private readonly now: () => Date;

  constructor(options: ProviderTokenRefreshServiceOptions) {
    this.config = options.config;
    this.configResolver = options.configResolver;
    this.oauthClient = options.oauthClient;
    this.vaultTokenService = options.vaultTokenService;
    this.connectionService = options.connectionService;
    this.auditWriter = options.auditWriter;
    this.now = options.now ?? (() => new Date());
  }

  /**
   * Returns a current provider access token, refreshes it, or marks the connection reconnect-required.
   */
  async resolveProviderToken(
    input: ResolveProviderTokenInput,
  ): Promise<ResolveProviderTokenResult> {
    const accessToken = await this.vaultTokenService.readAccessToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });

    if (accessToken.available) {
      return { available: true, rawToken: accessToken.rawToken };
    }

    if (accessToken.reason === 'missing_provider_token') {
      return this.markReconnectRequired(input, 'provider_refresh_token_missing');
    }

    const refreshToken = await this.vaultTokenService.readRefreshToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });

    if (!refreshToken.available) {
      await this.writeRefreshAudit(
        input,
        'error',
        refreshToken.reason === 'missing_provider_token'
          ? 'provider_refresh_token_missing'
          : 'provider_refresh_token_expired',
      );
      return this.markReconnectRequired(input, 'provider_refresh_token_missing');
    }

    await this.writeRefreshAudit(input, 'allow', 'provider_token_refresh_started');

    const providerConfig =
      input.authConfigRef === null ? null : this.configResolver.resolve(input.authConfigRef);
    if (providerConfig === null) {
      await this.writeRefreshAudit(input, 'error', 'provider_token_refresh_failed');
      return this.markReconnectRequired(input, 'provider_token_refresh_failed');
    }

    try {
      const refreshed = await this.oauthClient.refreshToken({
        tokenUrl: providerConfig.tokenUrl,
        clientId: providerConfig.clientId,
        clientSecret: providerConfig.clientSecret,
        refreshToken: refreshToken.rawToken,
        timeoutMs: this.config.provider.callTimeoutMs,
      });
      const rotatedAt = this.now();
      const scopes = refreshed.scopes.length > 0 ? refreshed.scopes : input.userConnection.scopes;

      await this.vaultTokenService.storeToken({
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.actorUserId,
        userConnectionId: input.userConnection.id,
        tokenType: 'access_token',
        rawToken: refreshed.accessToken,
        scopes,
        expiresAt: refreshed.expiresAt,
        rotatedAt,
      });

      const hasRotatedRefreshToken =
        refreshed.refreshToken !== null && refreshed.refreshToken.trim().length > 0;
      if (hasRotatedRefreshToken) {
        await this.vaultTokenService.storeToken({
          requestId: input.requestId,
          environment: input.environment,
          actorUserId: input.actorUserId,
          userConnectionId: input.userConnection.id,
          tokenType: 'refresh_token',
          rawToken: refreshed.refreshToken,
          scopes,
          expiresAt: null,
          rotatedAt,
        });
      }

      await this.connectionService.updateConnectionAfterRefresh({
        requestId: input.requestId,
        environment: input.environment,
        actorUserId: input.actorUserId,
        userConnectionId: input.userConnection.id,
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        scopes,
      });

      await this.writeRefreshAudit(input, 'allow', 'provider_token_refreshed', {
        scopeCount: scopes.length,
        rotatedRefreshValue: hasRotatedRefreshToken,
      });

      return { available: true, rawToken: refreshed.accessToken };
    } catch {
      await this.writeRefreshAudit(input, 'error', 'provider_token_refresh_failed');
      return this.markReconnectRequired(input, 'provider_token_refresh_failed');
    }
  }

  private async markReconnectRequired(
    input: ResolveProviderTokenInput,
    reason: 'provider_refresh_token_missing' | 'provider_token_refresh_failed',
  ): Promise<ResolveProviderTokenResult> {
    await this.connectionService.markReconnectRequired({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      reason,
    });

    return {
      available: false,
      reason: 'provider_reconnect_required',
      reconnectUrl: buildReconnectUrl(this.config.urls.appBaseUrl, input),
    };
  }

  private async writeRefreshAudit(
    input: ResolveProviderTokenInput,
    decision: AuditDecision,
    reason: string,
    metadata: { readonly scopeCount?: number; readonly rotatedRefreshValue?: boolean } = {},
  ): Promise<void> {
    await this.auditWriter.write({
      eventType: refreshAuditEventType(reason),
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision,
      reason,
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.userConnection.authBoundary,
        ...metadata,
      },
    });
  }
}

function refreshAuditEventType(reason: string): string {
  if (reason === 'provider_token_refresh_started') {
    return 'provider.token_refresh_started';
  }

  if (reason === 'provider_token_refreshed') {
    return 'provider.token_refresh_completed';
  }

  return 'provider.token_refresh_failed';
}

function buildReconnectUrl(appBaseUrl: string, input: ResolveProviderTokenInput): string {
  const url = new URL(
    `/connectors/${encodeURIComponent(input.providerSlug)}/${encodeURIComponent(
      input.mcpServerSlug,
    )}`,
    appBaseUrl,
  );
  url.searchParams.set('connection', 'reconnect_required');
  return url.toString();
}
