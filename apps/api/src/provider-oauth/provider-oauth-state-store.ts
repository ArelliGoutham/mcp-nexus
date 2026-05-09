import type { PineEnvironment } from '@pine-connect/config';
import { createHash } from 'node:crypto';

/**
 * Short-lived provider OAuth state persisted while the user is at the provider challenge page.
 */
export interface ProviderOAuthStateRecord {
  /** SHA-256 hash of the raw OAuth state value. */
  readonly stateHash: string;
  /** Pine Connect user that started the external provider OAuth flow. */
  readonly userId: string;
  /** Provider slug from the registry. */
  readonly providerSlug: string;
  /** MCP server slug from the registry. */
  readonly mcpServerSlug: string;
  /** Registry auth config reference used for the provider challenge. */
  readonly authConfigRef: string;
  /** PKCE verifier needed to exchange the callback authorization code. */
  readonly codeVerifier: string;
  /** OAuth scopes requested from the provider. */
  readonly scopes: readonly string[];
  /** Pine Connect environment that created the state. */
  readonly environment: PineEnvironment;
  /** State creation time. */
  readonly createdAt: Date;
  /** State expiry time. */
  readonly expiresAt: Date;
}

/**
 * Input used to consume a provider OAuth state exactly once.
 */
export interface ConsumeProviderOAuthStateInput {
  /** SHA-256 hash of the raw callback state value. */
  readonly stateHash: string;
  /** Expected Pine Connect environment. */
  readonly environment: PineEnvironment;
  /** Current request time used for expiry validation. */
  readonly now: Date;
}

/**
 * Storage port for provider OAuth state.
 */
export interface ProviderOAuthStateStore {
  /**
   * Saves a provider OAuth state record for a bounded TTL.
   */
  save(record: ProviderOAuthStateRecord, ttlSeconds: number): Promise<void>;

  /**
   * Atomically consumes an unexpired matching state record once.
   */
  consume(input: ConsumeProviderOAuthStateInput): Promise<ProviderOAuthStateRecord | null>;
}

/**
 * Hashes raw provider OAuth state before persistence or lookup.
 */
export function hashProviderOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

/**
 * In-memory provider OAuth state store for route tests and lightweight local harnesses.
 */
export class InMemoryProviderOAuthStateStore implements ProviderOAuthStateStore {
  private readonly records = new Map<string, ProviderOAuthStateRecord>();

  save(record: ProviderOAuthStateRecord, _ttlSeconds: number): Promise<void> {
    this.records.set(record.stateHash, record);
    return Promise.resolve();
  }

  consume(input: ConsumeProviderOAuthStateInput): Promise<ProviderOAuthStateRecord | null> {
    const record = this.records.get(input.stateHash) ?? null;
    this.records.delete(input.stateHash);

    if (
      record === null ||
      record.expiresAt <= input.now ||
      record.environment !== input.environment
    ) {
      return Promise.resolve(null);
    }

    return Promise.resolve(record);
  }
}
