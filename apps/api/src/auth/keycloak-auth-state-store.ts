import type { AuthEnvironment } from '@pine-connect/auth';
import { createHash } from 'node:crypto';

const keyPrefix = 'pine-connect:keycloak-auth-state:';

/**
 * Supported Keycloak browser auth entry points.
 */
export type KeycloakAuthMode = 'login' | 'register';

/**
 * AI client categories that can resume after Keycloak auth completes.
 */
export type KeycloakAuthClientType = 'chatgpt' | 'claude' | 'local_test' | 'unknown';

/**
 * Safe AI-client metadata captured before redirecting a browser to Keycloak.
 */
export interface KeycloakAuthStateAiClient {
  /** Human-readable AI client name shown before sign-in. */
  readonly clientName: string;
  /** Normalized AI client category. */
  readonly clientType: KeycloakAuthClientType;
  /** External OAuth client identifier when one was supplied. */
  readonly externalClientId: string | null;
  /** AI-client redirect URI for display and later authorization continuation. */
  readonly redirectUri: string | null;
  /** OAuth scopes requested by the AI client. */
  readonly requestedScopes: readonly string[];
}

/**
 * Server-side Keycloak auth state stored by hash and consumed once on callback.
 */
export interface KeycloakAuthStateRecord {
  /** SHA-256 hash of the raw OAuth state value. */
  readonly stateHash: string;
  /** Whether the browser started a sign-in or registration flow. */
  readonly mode: KeycloakAuthMode;
  /** Pine Connect environment that created the state. */
  readonly environment: AuthEnvironment;
  /** Keycloak callback redirect URI used for this authorization request. */
  readonly redirectUri: string;
  /** Validated Pine Connect destination after auth completion. */
  readonly returnTo: string;
  /** Optional AI-client metadata to record after successful sign-in. */
  readonly aiClient: KeycloakAuthStateAiClient | null;
  /** Time the state was created. */
  readonly createdAt: Date;
  /** Time after which the state must not be accepted. */
  readonly expiresAt: Date;
  /** Time the state was consumed, or null before callback. */
  readonly consumedAt: Date | null;
}

/**
 * Input used to consume a stored Keycloak auth state.
 */
export interface ConsumeKeycloakAuthStateInput {
  /** SHA-256 hash of the callback state value. */
  readonly stateHash: string;
  /** Expected Pine Connect environment for the callback. */
  readonly environment: AuthEnvironment;
  /** Current request time used for expiry and consumption. */
  readonly now: Date;
}

/**
 * Storage port for short-lived, single-use Keycloak auth state records.
 */
export interface KeycloakAuthStateStore {
  /**
   * Saves a state record for the given TTL.
   */
  save(record: KeycloakAuthStateRecord, ttlSeconds: number): Promise<void>;

  /**
   * Atomically consumes an unexpired matching state record once.
   */
  consume(input: ConsumeKeycloakAuthStateInput): Promise<KeycloakAuthStateRecord | null>;
}

/**
 * Minimal Redis command surface needed by the Keycloak auth state store.
 */
export interface RedisKeycloakAuthStateCommandClient {
  readonly set: (
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
    condition: 'NX',
  ) => Promise<'OK' | null>;
  readonly eval: (script: string, keys: number, key: string, expected: string) => Promise<unknown>;
}

/**
 * Hashes a raw OAuth state value before storage or lookup.
 */
export function hashKeycloakAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

/**
 * Redis-backed Keycloak auth state store that persists only state hashes and safe metadata.
 */
export class RedisKeycloakAuthStateStore implements KeycloakAuthStateStore {
  constructor(private readonly redis: RedisKeycloakAuthStateCommandClient) {}

  async save(record: KeycloakAuthStateRecord, ttlSeconds: number): Promise<void> {
    const result = await this.redis.set(
      `${keyPrefix}${record.stateHash}`,
      JSON.stringify(serialize(record)),
      'EX',
      ttlSeconds,
      'NX',
    );
    if (result !== 'OK') {
      throw new Error('keycloak_auth_state_not_persisted');
    }
  }

  async consume(
    input: ConsumeKeycloakAuthStateInput,
  ): Promise<KeycloakAuthStateRecord | null> {
    const expected = JSON.stringify({
      environment: input.environment,
      now: input.now.toISOString(),
    });
    const result = await this.redis.eval(
      consumeScript,
      1,
      `${keyPrefix}${input.stateHash}`,
      expected,
    );

    if (typeof result !== 'string') {
      return null;
    }

    return deserialize(JSON.parse(result) as SerializedKeycloakAuthStateRecord);
  }
}

/**
 * In-memory Keycloak auth state store for tests and local dependency overrides.
 */
export class InMemoryKeycloakAuthStateStore implements KeycloakAuthStateStore {
  private readonly records = new Map<string, KeycloakAuthStateRecord>();

  save(record: KeycloakAuthStateRecord, _ttlSeconds: number): Promise<void> {
    this.records.set(record.stateHash, record);
    return Promise.resolve();
  }

  consume(input: ConsumeKeycloakAuthStateInput): Promise<KeycloakAuthStateRecord | null> {
    const record = this.records.get(input.stateHash) ?? null;
    if (
      record === null ||
      record.consumedAt !== null ||
      record.expiresAt <= input.now ||
      record.environment !== input.environment
    ) {
      return Promise.resolve(null);
    }

    const consumed = { ...record, consumedAt: input.now };
    this.records.set(input.stateHash, consumed);
    return Promise.resolve(consumed);
  }
}

interface SerializedKeycloakAuthStateRecord {
  readonly stateHash: string;
  readonly mode: KeycloakAuthMode;
  readonly environment: AuthEnvironment;
  readonly redirectUri: string;
  readonly returnTo: string;
  readonly aiClient: SerializedKeycloakAuthStateAiClient | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consumedAt: string | null;
}

interface SerializedKeycloakAuthStateAiClient
  extends Omit<KeycloakAuthStateAiClient, 'requestedScopes'> {
  readonly requestedScopes: unknown;
}

function serialize(record: KeycloakAuthStateRecord): SerializedKeycloakAuthStateRecord {
  return {
    ...record,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    consumedAt: record.consumedAt?.toISOString() ?? null,
  };
}

function deserialize(record: SerializedKeycloakAuthStateRecord): KeycloakAuthStateRecord {
  return {
    ...record,
    aiClient: deserializeAiClient(record.aiClient),
    createdAt: new Date(record.createdAt),
    expiresAt: new Date(record.expiresAt),
    consumedAt: record.consumedAt === null ? null : new Date(record.consumedAt),
  };
}

function deserializeAiClient(
  aiClient: SerializedKeycloakAuthStateAiClient | null,
): KeycloakAuthStateAiClient | null {
  if (aiClient === null) {
    return null;
  }

  return {
    ...aiClient,
    requestedScopes: Array.isArray(aiClient.requestedScopes)
      ? aiClient.requestedScopes.filter((scope): scope is string => typeof scope === 'string')
      : [],
  };
}

const consumeScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return nil
end

local record = cjson.decode(raw)
local expected = cjson.decode(ARGV[1])

if record.consumedAt ~= cjson.null then
  return nil
end
if record.expiresAt <= expected.now then
  return nil
end
if record.environment ~= expected.environment then
  return nil
end

record.consumedAt = expected.now
redis.call('SET', KEYS[1], cjson.encode(record), 'KEEPTTL')
return cjson.encode(record)
`;
