import type { AuditDecision, AuditEventType, AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type { UserConnection } from '@pine-connect/connections';
import type {
  ReadVaultAccessTokenInput,
  ReadVaultAccessTokenResult,
  ReadVaultRefreshTokenInput,
  ReadVaultRefreshTokenResult,
} from '@pine-connect/vault';
import type { ProviderOAuthClient } from './provider-oauth-client.js';
import type { ProviderOAuthConfigResolver } from './provider-oauth-config.js';

type ProviderTokenRevokeAuditEventType = Extract<
  AuditEventType,
  | 'provider.token_revoke_started'
  | 'provider.token_revoke_completed'
  | 'provider.token_revoke_failed'
>;

/**
 * Provider token revocation input for a user disconnect lifecycle.
 */
export interface RevokeProviderTokensForDisconnectInput {
  /** Request correlation ID for audit events and service calls. */
  readonly requestId: string;
  /** Pine Connect runtime environment. */
  readonly environment: PineConfig['environment'];
  /** Authenticated actor user ID responsible for the disconnect. */
  readonly actorUserId: string;
  /** Connection whose provider token should be revoked upstream. */
  readonly userConnection: UserConnection;
  /** Provider registry slug, safe for audit metadata. */
  readonly providerSlug: string;
  /** MCP server registry slug, safe for audit metadata. */
  readonly mcpServerSlug: string;
  /** Auth boundary for this provider connection, safe for audit metadata. */
  readonly authBoundary: UserConnection['authBoundary'];
  /** Registry OAuth config reference for this provider endpoint. */
  readonly authConfigRef: string | null;
}

/**
 * Safe upstream provider revoke status.
 */
export type ProviderRevokeStatus =
  | 'completed'
  | 'failed'
  | 'not_configured'
  | 'skipped_no_credential';

/**
 * Provider token revocation result safe for routes and audit metadata.
 */
export interface RevokeProviderTokensForDisconnectResult {
  readonly status: ProviderRevokeStatus;
}

/**
 * Vault token service surface needed by provider token revoke.
 */
export interface ProviderTokenRevokeVaultTokenService {
  /** Reads a current backend-only provider refresh token. */
  readRefreshToken(input: ReadVaultRefreshTokenInput): Promise<ReadVaultRefreshTokenResult>;
  /** Reads a current backend-only provider access token. */
  readAccessToken(input: ReadVaultAccessTokenInput): Promise<ReadVaultAccessTokenResult>;
}

/**
 * Dependencies required by ProviderTokenRevokeService.
 */
export interface ProviderTokenRevokeServiceOptions {
  /** Runtime config used for provider call timeouts. */
  readonly config: PineConfig;
  /** Resolver for provider OAuth client configuration. */
  readonly configResolver: ProviderOAuthConfigResolver;
  /** OAuth client used for RFC7009-style token revocation. */
  readonly oauthClient: ProviderOAuthClient;
  /** Vault service used to read backend-only provider token values. */
  readonly vaultTokenService: ProviderTokenRevokeVaultTokenService;
  /** Audit writer used for masked provider revoke events. */
  readonly auditWriter: AuditEventWriter;
}

type RevokeTarget = {
  readonly rawToken: string;
  readonly tokenTypeHint: 'access_token' | 'refresh_token';
  readonly revokeTarget: 'access' | 'refresh';
};

/**
 * Best-effort upstream provider token revocation for disconnect flows.
 */
export class ProviderTokenRevokeService {
  private readonly config: PineConfig;
  private readonly configResolver: ProviderOAuthConfigResolver;
  private readonly oauthClient: ProviderOAuthClient;
  private readonly vaultTokenService: ProviderTokenRevokeVaultTokenService;
  private readonly auditWriter: AuditEventWriter;

  constructor(options: ProviderTokenRevokeServiceOptions) {
    this.config = options.config;
    this.configResolver = options.configResolver;
    this.oauthClient = options.oauthClient;
    this.vaultTokenService = options.vaultTokenService;
    this.auditWriter = options.auditWriter;
  }

  /**
   * Revokes the best available provider token before local disconnect cleanup.
   */
  async revokeForDisconnect(
    input: RevokeProviderTokensForDisconnectInput,
  ): Promise<RevokeProviderTokensForDisconnectResult> {
    const providerConfig =
      input.authConfigRef === null ? null : this.configResolver.resolve(input.authConfigRef);

    if (providerConfig?.revocationUrl === null || providerConfig?.revocationUrl === undefined) {
      return { status: 'not_configured' };
    }

    let target: RevokeTarget | null;
    try {
      target = await this.resolveRevokeTarget(input);
    } catch {
      await this.writeAudit(input, 'provider.token_revoke_failed', 'error', {
        providerRevokeStatus: 'failed',
        failureStage: 'local_read',
      });
      return { status: 'failed' };
    }

    if (target === null) {
      await this.writeAudit(input, 'provider.token_revoke_failed', 'error', {
        providerRevokeStatus: 'skipped_no_credential',
        failureStage: 'local_read',
      });
      return { status: 'skipped_no_credential' };
    }

    await this.writeAudit(input, 'provider.token_revoke_started', 'allow', {
      revokeTarget: target.revokeTarget,
    });

    try {
      await this.oauthClient.revokeToken({
        revocationUrl: providerConfig.revocationUrl,
        clientId: providerConfig.clientId,
        clientSecret: providerConfig.clientSecret,
        token: target.rawToken,
        tokenTypeHint: target.tokenTypeHint,
        timeoutMs: this.config.provider.callTimeoutMs,
      });
    } catch {
      await this.writeAudit(input, 'provider.token_revoke_failed', 'error', {
        revokeTarget: target.revokeTarget,
        providerRevokeStatus: 'failed',
        failureStage: 'upstream_revoke',
      });
      return { status: 'failed' };
    }

    await this.writeAudit(input, 'provider.token_revoke_completed', 'allow', {
      revokeTarget: target.revokeTarget,
      providerRevokeStatus: 'completed',
    });
    return { status: 'completed' };
  }

  private async resolveRevokeTarget(
    input: RevokeProviderTokensForDisconnectInput,
  ): Promise<RevokeTarget | null> {
    const refreshToken = await this.vaultTokenService.readRefreshToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });

    if (refreshToken.available) {
      return {
        rawToken: refreshToken.rawToken,
        tokenTypeHint: 'refresh_token',
        revokeTarget: 'refresh',
      };
    }

    const accessToken = await this.vaultTokenService.readAccessToken({
      requestId: input.requestId,
      environment: input.environment,
      actorUserId: input.actorUserId,
      userConnectionId: input.userConnection.id,
    });

    if (!accessToken.available) {
      return null;
    }

    return {
      rawToken: accessToken.rawToken,
      tokenTypeHint: 'access_token',
      revokeTarget: 'access',
    };
  }

  private async writeAudit(
    input: RevokeProviderTokensForDisconnectInput,
    eventType: ProviderTokenRevokeAuditEventType,
    decision: AuditDecision,
    metadata: {
      readonly revokeTarget?: 'access' | 'refresh';
      readonly providerRevokeStatus?: ProviderRevokeStatus;
      readonly failureStage?: 'local_read' | 'upstream_revoke';
    },
  ): Promise<void> {
    await this.auditWriter.write({
      eventType,
      actorUserId: input.actorUserId,
      targetType: 'user_connection',
      targetId: input.userConnection.id,
      requestId: input.requestId,
      environment: input.environment,
      decision,
      reason: auditReason(eventType),
      metadata: {
        providerSlug: input.providerSlug,
        mcpServerSlug: input.mcpServerSlug,
        authBoundary: input.authBoundary,
        ...metadata,
      },
    });
  }
}

function auditReason(eventType: ProviderTokenRevokeAuditEventType): string {
  if (eventType === 'provider.token_revoke_started') {
    return 'provider_token_revoke_started';
  }

  if (eventType === 'provider.token_revoke_completed') {
    return 'provider_token_revoke_completed';
  }

  return 'provider_token_revoke_failed';
}
