import { createHash, createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { riskClassSchema } from './rate-limit-policy.js';

const confirmationTokenFieldNames = new Set([
  '_pineConnectConfirmationToken',
  'pineConnectConfirmationToken',
  'confirmationToken',
]);

const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[A-Za-z0-9_-]+$/u);

export const highRiskConfirmationTargetSchema = z
  .object({
    userId: identifierSchema,
    providerSlug: identifierSchema,
    mcpServerSlug: identifierSchema,
    toolWireName: z
      .string()
      .trim()
      .min(3)
      .max(240)
      .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/u),
    riskLevel: riskClassSchema,
  })
  .strict();

export const highRiskConfirmationIntentDigestInputSchema = highRiskConfirmationTargetSchema.extend({
  requestArguments: z.unknown(),
});

export const createHighRiskConfirmationSessionInputSchema =
  highRiskConfirmationIntentDigestInputSchema;

export const consumeHighRiskConfirmationInputSchema = highRiskConfirmationTargetSchema.extend({
  sessionId: identifierSchema,
  confirmationToken: z.string().trim().min(1),
  requestArguments: z.unknown(),
});

export const highRiskConfirmationSessionRecordSchema = highRiskConfirmationTargetSchema.extend({
  sessionId: identifierSchema,
  tokenHash: z.string().regex(/^hmac-sha256:[a-f0-9]{64}$/u),
  intentDigest: z.string().regex(/^sha256:[a-f0-9]{64}$/u),
  createdAt: z.date(),
  expiresAt: z.date(),
  consumedAt: z.date().optional(),
});

/**
 * Safe target metadata that scopes a high-risk confirmation session.
 */
export interface HighRiskConfirmationTarget {
  /** Pine Connect authenticated user identifier. */
  readonly userId: string;
  /** Provider registry slug. */
  readonly providerSlug: string;
  /** MCP server registry slug. */
  readonly mcpServerSlug: string;
  /** Registry tool wire name used by router runtime calls. */
  readonly toolWireName: string;
  /** Registry-derived tool risk level. */
  readonly riskLevel: z.infer<typeof riskClassSchema>;
}

/**
 * Input used to compute the canonical request intent digest.
 */
export interface HighRiskConfirmationIntentDigestInput extends HighRiskConfirmationTarget {
  /** Provider-bound request arguments before token-field stripping. */
  readonly requestArguments: unknown;
}

/**
 * Durable, audit-safe confirmation session record. It must not contain raw
 * arguments or raw confirmation tokens.
 */
export interface HighRiskConfirmationSessionRecord extends HighRiskConfirmationTarget {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Secret-derived confirmation token hash. */
  readonly tokenHash: string;
  /** Canonical digest for the sanitized request intent. */
  readonly intentDigest: string;
  /** Creation timestamp. */
  readonly createdAt: Date;
  /** Expiration timestamp. */
  readonly expiresAt: Date;
  /** Timestamp set when the one-time token has been consumed. */
  readonly consumedAt?: Date | undefined;
}

/**
 * Store input for creating a pending high-risk confirmation session.
 */
export type HighRiskConfirmationStoreCreateInput = HighRiskConfirmationSessionRecord;

/**
 * Store input for atomically consuming a matching, unexpired confirmation.
 */
export interface HighRiskConfirmationStoreConsumeInput extends HighRiskConfirmationTarget {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Secret-derived confirmation token hash. */
  readonly tokenHash: string;
  /** Canonical digest for the sanitized request intent. */
  readonly intentDigest: string;
  /** Current timestamp supplied by the caller for deterministic expiry checks. */
  readonly now: Date;
}

/**
 * Store result for atomic one-time confirmation consumption.
 */
export type HighRiskConfirmationStoreConsumeResult =
  | {
      /** Whether a session was atomically consumed. */
      readonly consumed: true;
      /** Consumed session record containing only safe metadata. */
      readonly session: HighRiskConfirmationSessionRecord & { readonly consumedAt: Date };
    }
  | {
      /** Whether a session was atomically consumed. */
      readonly consumed: false;
      /** Safe reason for rejection. */
      readonly reason: 'not_found' | 'already_consumed' | 'expired' | 'mismatch';
    };

/**
 * Storage port for high-risk confirmation sessions.
 */
export interface HighRiskConfirmationStore {
  /**
   * Persists safe confirmation metadata and a token hash. Implementations must
   * not store raw tokens or request arguments.
   */
  create(input: HighRiskConfirmationStoreCreateInput): Promise<void>;

  /**
   * Atomically consumes a matching, unexpired, unused confirmation session.
   */
  consume(
    input: HighRiskConfirmationStoreConsumeInput,
  ): Promise<HighRiskConfirmationStoreConsumeResult>;
}

/**
 * Constructor dependencies for HighRiskConfirmationService.
 */
export interface HighRiskConfirmationServiceDependencies {
  /** Store adapter for confirmation sessions. */
  readonly store: HighRiskConfirmationStore;
  /** Secret used to derive non-reversible token hashes for storage. */
  readonly tokenHashSecret: string;
  /** Confirmation time-to-live in seconds. */
  readonly ttlSeconds: number;
  /** Optional deterministic clock for tests. */
  readonly clock?: () => Date;
  /** Optional token byte length; defaults to 32 bytes. */
  readonly tokenBytes?: number;
}

/**
 * Input for creating a short-lived high-risk confirmation session.
 */
export interface CreateHighRiskConfirmationSessionInput extends HighRiskConfirmationTarget {
  /** Provider-bound request arguments before token-field stripping. */
  readonly requestArguments: unknown;
}

/**
 * Result returned after creating a confirmation session.
 */
export interface CreateHighRiskConfirmationSessionResult {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Raw one-time confirmation token. Store adapters must never persist it. */
  readonly confirmationToken: string;
  /** Canonical digest for the sanitized request intent. */
  readonly intentDigest: string;
  /** Session expiration timestamp. */
  readonly expiresAt: Date;
}

/**
 * Input for consuming a high-risk confirmation token.
 */
export interface ConsumeHighRiskConfirmationInput extends HighRiskConfirmationTarget {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Raw confirmation token supplied by the caller. */
  readonly confirmationToken: string;
  /** Provider-bound request arguments before token-field stripping. */
  readonly requestArguments: unknown;
}

/**
 * Result returned after attempting confirmation consumption.
 */
export type ConsumeHighRiskConfirmationResult =
  | {
      /** Whether the confirmation was consumed. */
      readonly consumed: true;
      /** Opaque confirmation session identifier. */
      readonly sessionId: string;
      /** Consumption timestamp. */
      readonly consumedAt: Date;
    }
  | {
      /** Whether the confirmation was consumed. */
      readonly consumed: false;
      /** Safe rejection reason. */
      readonly reason: 'not_found' | 'already_consumed' | 'expired' | 'mismatch';
    };

/**
 * Domain service for creating and consuming high-risk tool confirmation
 * sessions without binding to a concrete storage backend.
 */
export class HighRiskConfirmationService {
  private readonly store: HighRiskConfirmationStore;
  private readonly tokenHashSecret: string;
  private readonly ttlSeconds: number;
  private readonly clock: () => Date;
  private readonly tokenBytes: number;

  /**
   * Creates a high-risk confirmation service with explicit dependencies.
   */
  constructor(dependencies: HighRiskConfirmationServiceDependencies) {
    this.store = dependencies.store;
    this.tokenHashSecret = z.string().trim().min(1).parse(dependencies.tokenHashSecret);
    this.ttlSeconds = z.number().int().positive().parse(dependencies.ttlSeconds);
    this.clock = dependencies.clock ?? (() => new Date());
    this.tokenBytes = z.number().int().positive().parse(dependencies.tokenBytes ?? 32);
  }

  /**
   * Creates a short-lived confirmation session and persists only safe metadata
   * plus a secret-derived token hash.
   */
  async createSession(
    input: CreateHighRiskConfirmationSessionInput,
  ): Promise<CreateHighRiskConfirmationSessionResult> {
    const target = sanitizeHighRiskConfirmationTarget(input);
    const now = this.clock();
    const confirmationToken = randomBytes(this.tokenBytes).toString('base64url');
    const sessionId = `hiconf_${randomBytes(18).toString('base64url')}`;
    const intentDigest = computeHighRiskConfirmationIntentDigest({
      ...target,
      requestArguments: input.requestArguments,
    });
    const expiresAt = new Date(now.getTime() + this.ttlSeconds * 1000);

    await this.store.create({
      sessionId,
      tokenHash: hashHighRiskConfirmationToken({
        token: confirmationToken,
        secret: this.tokenHashSecret,
      }),
      userId: target.userId,
      providerSlug: target.providerSlug,
      mcpServerSlug: target.mcpServerSlug,
      toolWireName: target.toolWireName,
      riskLevel: target.riskLevel,
      intentDigest,
      createdAt: now,
      expiresAt,
    });

    return {
      sessionId,
      confirmationToken,
      intentDigest,
      expiresAt,
    };
  }

  /**
   * Consumes a matching one-time confirmation token for the same scoped
   * request intent.
   */
  async consumeConfirmation(
    input: ConsumeHighRiskConfirmationInput,
  ): Promise<ConsumeHighRiskConfirmationResult> {
    const target = sanitizeHighRiskConfirmationTarget(input);
    const now = this.clock();
    const consumeResult = await this.store.consume({
      sessionId: identifierSchema.parse(input.sessionId),
      tokenHash: hashHighRiskConfirmationToken({
        token: input.confirmationToken,
        secret: this.tokenHashSecret,
      }),
      userId: target.userId,
      providerSlug: target.providerSlug,
      mcpServerSlug: target.mcpServerSlug,
      toolWireName: target.toolWireName,
      riskLevel: target.riskLevel,
      intentDigest: computeHighRiskConfirmationIntentDigest({
        ...target,
        requestArguments: input.requestArguments,
      }),
      now,
    });

    if (!consumeResult.consumed) {
      return consumeResult;
    }

    return {
      consumed: true,
      sessionId: consumeResult.session.sessionId,
      consumedAt: consumeResult.session.consumedAt,
    };
  }
}

/**
 * Removes Pine Connect confirmation token transport fields from tool arguments
 * before digesting or forwarding arguments to a provider MCP.
 */
export function stripConfirmationTokenFields<T>(value: T): T {
  return stripConfirmationTokenFieldsRecursive(value) as T;
}

/**
 * Computes a stable digest for the safe target metadata and sanitized request
 * arguments that define a confirmation session's intent.
 */
export function computeHighRiskConfirmationIntentDigest(
  input: HighRiskConfirmationIntentDigestInput,
): string {
  const parsed = highRiskConfirmationIntentDigestInputSchema.parse(input);
  const canonicalPayload = canonicalize({
    providerSlug: parsed.providerSlug,
    mcpServerSlug: parsed.mcpServerSlug,
    toolWireName: parsed.toolWireName,
    riskLevel: parsed.riskLevel,
    requestArguments: stripConfirmationTokenFields(parsed.requestArguments),
  });

  return `sha256:${createHash('sha256').update(canonicalPayload, 'utf8').digest('hex')}`;
}

function stripConfirmationTokenFieldsRecursive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => stripConfirmationTokenFieldsRecursive(entry));
  }

  if (!isRecord(value)) {
    return value;
  }

  const stripped: Record<string, unknown> = {};

  for (const [key, entryValue] of Object.entries(value)) {
    if (!confirmationTokenFieldNames.has(key)) {
      stripped[key] = stripConfirmationTokenFieldsRecursive(entryValue);
    }
  }

  return stripped;
}

/**
 * Canonicalizes JSON-like values with stable object key ordering.
 */
export function canonicalize(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value)) ?? 'null';
}

/**
 * Computes a secret-derived, non-reversible hash for a raw confirmation token.
 */
export function hashHighRiskConfirmationToken(input: {
  readonly token: string;
  readonly secret: string;
}): string {
  return `hmac-sha256:${createHmac('sha256', input.secret).update(input.token).digest('hex')}`;
}

function sanitizeHighRiskConfirmationTarget(
  input: HighRiskConfirmationTarget,
): HighRiskConfirmationTarget {
  const parsed = highRiskConfirmationTargetSchema.parse({
    userId: input.userId,
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
    toolWireName: input.toolWireName,
    riskLevel: input.riskLevel,
  });

  return {
    userId: parsed.userId,
    providerSlug: parsed.providerSlug,
    mcpServerSlug: parsed.mcpServerSlug,
    toolWireName: parsed.toolWireName,
    riskLevel: parsed.riskLevel,
  };
}

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((entry) => canonicalizeValueForArray(entry));
  }

  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};

    for (const key of Object.keys(value).sort()) {
      const entry = value[key];

      if (
        entry !== undefined &&
        typeof entry !== 'function' &&
        typeof entry !== 'symbol' &&
        typeof entry !== 'bigint'
      ) {
        sorted[key] = canonicalizeValue(entry);
      }
    }

    return sorted;
  }

  return null;
}

function canonicalizeValueForArray(value: unknown): unknown {
  if (
    value === undefined ||
    typeof value === 'function' ||
    typeof value === 'symbol' ||
    typeof value === 'bigint'
  ) {
    return null;
  }

  return canonicalizeValue(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
  );
}
