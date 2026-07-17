import {
  highRiskConfirmationSessionRecordSchema,
  type HighRiskConfirmationSessionRecord,
  type HighRiskConfirmationStore,
  type HighRiskConfirmationStoreApproveInput,
  type HighRiskConfirmationStoreApproveResult,
  type HighRiskConfirmationStoreConsumeInput,
  type HighRiskConfirmationStoreConsumeResult,
  type HighRiskConfirmationStoreCreateInput,
  type HighRiskConfirmationStoreDenyInput,
  type HighRiskConfirmationStoreDenyResult,
  type HighRiskConfirmationStoreReadInput,
} from '@mcp-nexus/security';

export interface RedisHighRiskConfirmationClient {
  readonly set: (...args: readonly unknown[]) => Promise<unknown>;
  readonly get: (key: string) => Promise<string | null>;
  readonly eval: (...args: readonly unknown[]) => Promise<unknown>;
}

interface RedisHighRiskConfirmationStoreOptions {
  /** Redis client used for confirmation session persistence. */
  readonly redis: RedisHighRiskConfirmationClient;
  /** Redis key prefix. Keys contain only this prefix and opaque session IDs. */
  readonly keyPrefix?: string;
  /** Optional Redis retention window after creation. Domain expiry still uses expiresAt. */
  readonly retentionSeconds?: number;
}

type RedisMutationResult =
  | { readonly ok: true; readonly session: unknown }
  | { readonly ok: false; readonly reason: string; readonly session?: unknown };

const DEFAULT_KEY_PREFIX = 'mcp_nexus:high-risk-confirmations';

const APPROVE_SCRIPT = `
-- APPROVE_HIGH_RISK_CONFIRMATION
local raw = redis.call("GET", KEYS[1])
if not raw then
  return cjson.encode({ ok = false, reason = "not_found" })
end

local record = cjson.decode(raw)
local input = cjson.decode(ARGV[1])

if record.userId ~= input.userId then
  return cjson.encode({ ok = false, reason = "mismatch", session = record })
end
if record.consumedAt ~= nil then
  return cjson.encode({ ok = false, reason = "already_consumed", session = record })
end
if record.deniedAt ~= nil then
  return cjson.encode({ ok = false, reason = "denied", session = record })
end
if record.expiresAt <= input.now then
  return cjson.encode({ ok = false, reason = "expired", session = record })
end
if record.approvedAt ~= nil then
  return cjson.encode({ ok = false, reason = "already_approved", session = record })
end

record.tokenHash = input.tokenHash
record.approvedAt = input.now
redis.call("SET", KEYS[1], cjson.encode(record), "KEEPTTL")
return cjson.encode({ ok = true, session = record })
`;

const DENY_SCRIPT = `
-- DENY_HIGH_RISK_CONFIRMATION
local raw = redis.call("GET", KEYS[1])
if not raw then
  return cjson.encode({ ok = false, reason = "not_found" })
end

local record = cjson.decode(raw)
local input = cjson.decode(ARGV[1])

if record.userId ~= input.userId then
  return cjson.encode({ ok = false, reason = "mismatch", session = record })
end
if record.consumedAt ~= nil then
  return cjson.encode({ ok = false, reason = "already_consumed", session = record })
end
if record.deniedAt ~= nil then
  return cjson.encode({ ok = false, reason = "denied", session = record })
end
if record.expiresAt <= input.now then
  return cjson.encode({ ok = false, reason = "expired", session = record })
end
if record.approvedAt ~= nil then
  return cjson.encode({ ok = false, reason = "already_approved", session = record })
end

record.deniedAt = input.now
redis.call("SET", KEYS[1], cjson.encode(record), "KEEPTTL")
return cjson.encode({ ok = true, session = record })
`;

const CONSUME_SCRIPT = `
-- CONSUME_HIGH_RISK_CONFIRMATION
local raw = redis.call("GET", KEYS[1])
if not raw then
  return cjson.encode({ ok = false, reason = "not_found" })
end

local record = cjson.decode(raw)
local input = cjson.decode(ARGV[1])

if record.userId ~= input.userId then
  return cjson.encode({ ok = false, reason = "mismatch" })
end
if record.consumedAt ~= nil then
  return cjson.encode({ ok = false, reason = "already_consumed" })
end
if record.deniedAt ~= nil then
  return cjson.encode({ ok = false, reason = "denied" })
end
if record.expiresAt <= input.now then
  return cjson.encode({ ok = false, reason = "expired" })
end
if record.approvedAt == nil then
  return cjson.encode({ ok = false, reason = "not_approved" })
end
if record.tokenHash ~= input.tokenHash
  or record.providerSlug ~= input.providerSlug
  or record.mcpServerSlug ~= input.mcpServerSlug
  or record.toolWireName ~= input.toolWireName
  or record.riskLevel ~= input.riskLevel
  or record.intentDigest ~= input.intentDigest then
  return cjson.encode({ ok = false, reason = "mismatch" })
end

record.consumedAt = input.now
redis.call("SET", KEYS[1], cjson.encode(record), "KEEPTTL")
return cjson.encode({ ok = true, session = record })
`;

/**
 * Redis-backed high-risk confirmation store. Values contain only safe metadata,
 * token hashes, and timestamps; keys contain only a namespace and session ID.
 */
export class RedisHighRiskConfirmationStore implements HighRiskConfirmationStore {
  private readonly redis: RedisHighRiskConfirmationClient;
  private readonly keyPrefix: string;
  private readonly retentionSeconds: number | undefined;

  /**
   * Creates a Redis-backed confirmation store.
   */
  constructor(options: RedisHighRiskConfirmationStoreOptions) {
    this.redis = options.redis;
    this.keyPrefix = options.keyPrefix ?? DEFAULT_KEY_PREFIX;
    this.retentionSeconds = options.retentionSeconds;
  }

  /**
   * Creates a pending session using Redis SET NX.
   */
  async create(input: HighRiskConfirmationStoreCreateInput): Promise<void> {
    const key = this.key(input.sessionId);
    const serialized = serializeRecord(input);
    const result =
      this.retentionSeconds === undefined
        ? await this.redis.set(key, serialized, 'NX')
        : await this.redis.set(
            key,
            serialized,
            'PX',
            Math.max(1, this.retentionSeconds * 1000),
            'NX',
          );

    if (result !== 'OK') {
      throw new Error('High-risk confirmation session already exists.');
    }
  }

  /**
   * Reads one session by session ID.
   */
  async read(
    input: HighRiskConfirmationStoreReadInput,
  ): Promise<HighRiskConfirmationSessionRecord | null> {
    const raw = await this.redis.get(this.key(input.sessionId));
    return raw === null ? null : parseRecord(JSON.parse(raw));
  }

  /**
   * Atomically approves a pending, unexpired session and replaces token hash.
   */
  async approve(
    input: HighRiskConfirmationStoreApproveInput,
  ): Promise<HighRiskConfirmationStoreApproveResult> {
    const result = await this.evalMutation(APPROVE_SCRIPT, input.sessionId, {
      userId: input.userId,
      tokenHash: input.tokenHash,
      now: input.now.toISOString(),
    });

    if (!result.ok) {
      return {
        approved: false,
        reason: parseApproveDenyReason(result.reason),
        ...(result.session === undefined ? {} : { session: parseRecord(result.session) }),
      };
    }

    const session = parseRecord(result.session);
    if (session.approvedAt === undefined) {
      throw new Error('Invalid approved high-risk confirmation session record.');
    }

    return { approved: true, session: { ...session, approvedAt: session.approvedAt } };
  }

  /**
   * Atomically denies a pending, unexpired session.
   */
  async deny(input: HighRiskConfirmationStoreDenyInput): Promise<HighRiskConfirmationStoreDenyResult> {
    const result = await this.evalMutation(DENY_SCRIPT, input.sessionId, {
      userId: input.userId,
      now: input.now.toISOString(),
    });

    if (!result.ok) {
      return {
        denied: false,
        reason: parseApproveDenyReason(result.reason),
        ...(result.session === undefined ? {} : { session: parseRecord(result.session) }),
      };
    }

    const session = parseRecord(result.session);
    if (session.deniedAt === undefined) {
      throw new Error('Invalid denied high-risk confirmation session record.');
    }

    return { denied: true, session: { ...session, deniedAt: session.deniedAt } };
  }

  /**
   * Atomically consumes a matching approved session once.
   */
  async consume(
    input: HighRiskConfirmationStoreConsumeInput,
  ): Promise<HighRiskConfirmationStoreConsumeResult> {
    const result = await this.evalMutation(CONSUME_SCRIPT, input.sessionId, {
      userId: input.userId,
      providerSlug: input.providerSlug,
      mcpServerSlug: input.mcpServerSlug,
      toolWireName: input.toolWireName,
      riskLevel: input.riskLevel,
      intentDigest: input.intentDigest,
      tokenHash: input.tokenHash,
      now: input.now.toISOString(),
    });

    if (!result.ok) {
      return { consumed: false, reason: parseConsumeReason(result.reason) };
    }

    const session = parseRecord(result.session);
    if (session.consumedAt === undefined) {
      throw new Error('Invalid consumed high-risk confirmation session record.');
    }

    return { consumed: true, session: { ...session, consumedAt: session.consumedAt } };
  }

  private async evalMutation(
    script: string,
    sessionId: string,
    payload: Record<string, string>,
  ): Promise<RedisMutationResult> {
    const raw = await this.redis.eval(script, 1, this.key(sessionId), JSON.stringify(payload));

    if (typeof raw === 'string') {
      return JSON.parse(raw) as RedisMutationResult;
    }

    return raw as RedisMutationResult;
  }

  private key(sessionId: string): string {
    return `${this.keyPrefix}:${sessionId}`;
  }
}

function serializeRecord(record: HighRiskConfirmationSessionRecord): string {
  return JSON.stringify({
    sessionId: record.sessionId,
    tokenHash: record.tokenHash,
    userId: record.userId,
    providerSlug: record.providerSlug,
    mcpServerSlug: record.mcpServerSlug,
    toolWireName: record.toolWireName,
    riskLevel: record.riskLevel,
    intentDigest: record.intentDigest,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    ...(record.approvedAt === undefined ? {} : { approvedAt: record.approvedAt.toISOString() }),
    ...(record.deniedAt === undefined ? {} : { deniedAt: record.deniedAt.toISOString() }),
    ...(record.consumedAt === undefined ? {} : { consumedAt: record.consumedAt.toISOString() }),
  });
}

function parseRecord(value: unknown): HighRiskConfirmationSessionRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid high-risk confirmation session record.');
  }

  const record = value as Record<string, unknown>;
  return highRiskConfirmationSessionRecordSchema.parse({
    ...record,
    createdAt: parseDate(record.createdAt),
    expiresAt: parseDate(record.expiresAt),
    ...(record.approvedAt === undefined ? {} : { approvedAt: parseDate(record.approvedAt) }),
    ...(record.deniedAt === undefined ? {} : { deniedAt: parseDate(record.deniedAt) }),
    ...(record.consumedAt === undefined ? {} : { consumedAt: parseDate(record.consumedAt) }),
  });
}

function parseDate(value: unknown): Date {
  if (typeof value === 'string' || value instanceof Date) {
    return new Date(value);
  }

  throw new Error('Invalid high-risk confirmation timestamp.');
}

function parseApproveDenyReason(
  reason: string,
): Exclude<HighRiskConfirmationStoreApproveResult, { readonly approved: true }>['reason'] {
  if (
    reason === 'not_found' ||
    reason === 'already_approved' ||
    reason === 'already_consumed' ||
    reason === 'denied' ||
    reason === 'expired' ||
    reason === 'mismatch'
  ) {
    return reason;
  }

  throw new Error('Invalid high-risk confirmation mutation reason.');
}

function parseConsumeReason(
  reason: string,
): Exclude<HighRiskConfirmationStoreConsumeResult, { readonly consumed: true }>['reason'] {
  if (
    reason === 'not_found' ||
    reason === 'already_consumed' ||
    reason === 'expired' ||
    reason === 'mismatch' ||
    reason === 'denied' ||
    reason === 'not_approved'
  ) {
    return reason;
  }

  throw new Error('Invalid high-risk confirmation consume reason.');
}
