import { createHash, createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { riskClassSchema } from './rate-limit-policy.js';

const confirmationTokenFieldNames = new Set([
  '_pineConnectConfirmationToken',
  'pineConnectConfirmationToken',
  'confirmationToken',
]);

export const highRiskConfirmationIdentifierPatternSource = '^[A-Za-z0-9_-]+$';
export const highRiskConfirmationIdentifierPattern = new RegExp(
  highRiskConfirmationIdentifierPatternSource,
  'u',
);

const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(highRiskConfirmationIdentifierPattern);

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

export const readHighRiskConfirmationSessionInputSchema = z
  .object({
    sessionId: identifierSchema,
  })
  .strict();

export const approveHighRiskConfirmationSessionInputSchema = z
  .object({
    sessionId: identifierSchema,
    userId: identifierSchema,
  })
  .strict();

export const denyHighRiskConfirmationSessionInputSchema =
  approveHighRiskConfirmationSessionInputSchema;

export const highRiskConfirmationSessionStatusSchema = z.enum([
  'pending',
  'approved',
  'denied',
  'consumed',
  'expired',
]);

export const highRiskConfirmationSessionRecordSchema = highRiskConfirmationTargetSchema.extend({
  sessionId: identifierSchema,
  tokenHash: z.string().regex(/^hmac-sha256:[a-f0-9]{64}$/u),
  intentDigest: z.string().regex(/^sha256:[a-f0-9]{64}$/u),
  createdAt: z.date(),
  expiresAt: z.date(),
  approvedAt: z.date().optional(),
  deniedAt: z.date().optional(),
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
  /** Timestamp set when the user has approved and a retry token has been issued. */
  readonly approvedAt?: Date | undefined;
  /** Timestamp set when the user explicitly denied the confirmation. */
  readonly deniedAt?: Date | undefined;
  /** Timestamp set when the one-time token has been consumed. */
  readonly consumedAt?: Date | undefined;
}

/**
 * Current confirmation session state derived from safe timestamps.
 */
export type HighRiskConfirmationSessionStatus = z.infer<
  typeof highRiskConfirmationSessionStatusSchema
>;

/**
 * Safe confirmation session details suitable for API authorization and display.
 */
export interface HighRiskConfirmationSessionDetails extends HighRiskConfirmationTarget {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Canonical digest for the sanitized request intent. */
  readonly intentDigest: string;
  /** Creation timestamp. */
  readonly createdAt: Date;
  /** Expiration timestamp. */
  readonly expiresAt: Date;
  /** Current state derived without exposing hashes or raw tokens. */
  readonly status: HighRiskConfirmationSessionStatus;
}

/**
 * Store input for creating a pending high-risk confirmation session.
 */
export type HighRiskConfirmationStoreCreateInput = HighRiskConfirmationSessionRecord;

/**
 * Store input for reading one confirmation session by opaque ID.
 */
export interface HighRiskConfirmationStoreReadInput {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
}

/**
 * Store input for atomically approving a pending confirmation session.
 */
export interface HighRiskConfirmationStoreApproveInput {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Pine Connect authenticated user identifier that must own the session. */
  readonly userId: string;
  /** Replacement hash for the approval-issued one-time token. */
  readonly tokenHash: string;
  /** Current timestamp supplied by the caller for deterministic expiry checks. */
  readonly now: Date;
}

/**
 * Store input for atomically denying a pending confirmation session.
 */
export interface HighRiskConfirmationStoreDenyInput {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Pine Connect authenticated user identifier that must own the session. */
  readonly userId: string;
  /** Current timestamp supplied by the caller for deterministic expiry checks. */
  readonly now: Date;
}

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
      readonly reason:
        | 'not_found'
        | 'already_consumed'
        | 'expired'
        | 'mismatch'
        | 'denied'
        | 'not_approved';
    };

/**
 * Store result for atomic approval.
 */
export type HighRiskConfirmationStoreApproveResult =
  | {
      /** Whether the session was atomically approved. */
      readonly approved: true;
      /** Approved session record containing only safe metadata and hashes. */
      readonly session: HighRiskConfirmationSessionRecord & { readonly approvedAt: Date };
    }
  | {
      /** Whether the session was atomically approved. */
      readonly approved: false;
      /** Safe reason for rejection. */
      readonly reason:
        | 'not_found'
        | 'already_approved'
        | 'already_consumed'
        | 'denied'
        | 'expired'
        | 'mismatch';
      /** Safe session metadata when a record existed. */
      readonly session?: HighRiskConfirmationSessionRecord | undefined;
    };

/**
 * Store result for atomic denial.
 */
export type HighRiskConfirmationStoreDenyResult =
  | {
      /** Whether the session was atomically denied. */
      readonly denied: true;
      /** Denied session record containing only safe metadata and hashes. */
      readonly session: HighRiskConfirmationSessionRecord & { readonly deniedAt: Date };
    }
  | {
      /** Whether the session was atomically denied. */
      readonly denied: false;
      /** Safe reason for rejection. */
      readonly reason:
        | 'not_found'
        | 'already_approved'
        | 'already_consumed'
        | 'denied'
        | 'expired'
        | 'mismatch';
      /** Safe session metadata when a record existed. */
      readonly session?: HighRiskConfirmationSessionRecord | undefined;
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
   * Reads a confirmation session by opaque ID without exposing token hashes to
   * API clients.
   */
  read(input: HighRiskConfirmationStoreReadInput): Promise<HighRiskConfirmationSessionRecord | null>;

  /**
   * Atomically approves a pending, unexpired session and replaces the stored
   * token hash with the approval-issued one-time token hash.
   */
  approve(
    input: HighRiskConfirmationStoreApproveInput,
  ): Promise<HighRiskConfirmationStoreApproveResult>;

  /**
   * Atomically denies a pending, unexpired session.
   */
  deny(input: HighRiskConfirmationStoreDenyInput): Promise<HighRiskConfirmationStoreDenyResult>;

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
 * Input for reading a high-risk confirmation session.
 */
export interface ReadHighRiskConfirmationSessionInput {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
}

/**
 * Input for approving a high-risk confirmation session.
 */
export interface ApproveHighRiskConfirmationSessionInput {
  /** Opaque confirmation session identifier. */
  readonly sessionId: string;
  /** Pine Connect authenticated user identifier that must own the session. */
  readonly userId: string;
}

/**
 * Input for denying a high-risk confirmation session.
 */
export type DenyHighRiskConfirmationSessionInput = ApproveHighRiskConfirmationSessionInput;

/**
 * Result returned after reading a high-risk confirmation session.
 */
export type ReadHighRiskConfirmationSessionResult =
  | {
      /** Whether the session was found. */
      readonly found: true;
      /** Safe session details including owner for server-side authorization. */
      readonly session: HighRiskConfirmationSessionDetails;
    }
  | {
      /** Whether the session was found. */
      readonly found: false;
      /** Safe rejection reason. */
      readonly reason: 'not_found';
    };

/**
 * Result returned after attempting confirmation approval.
 */
export type ApproveHighRiskConfirmationSessionResult =
  | {
      /** Whether the session was approved. */
      readonly approved: true;
      /** Approval-issued raw one-time token returned only to the authenticated user. */
      readonly confirmationToken: string;
      /** Safe session details. */
      readonly session: HighRiskConfirmationSessionDetails;
    }
  | {
      /** Whether the session was approved. */
      readonly approved: false;
      /** Safe rejection reason. */
      readonly reason:
        | 'not_found'
        | 'already_approved'
        | 'already_consumed'
        | 'denied'
        | 'expired'
        | 'mismatch';
      /** Safe session details when a record existed. */
      readonly session?: HighRiskConfirmationSessionDetails | undefined;
    };

/**
 * Result returned after attempting confirmation denial.
 */
export type DenyHighRiskConfirmationSessionResult =
  | {
      /** Whether the session was denied. */
      readonly denied: true;
      /** Safe session details. */
      readonly session: HighRiskConfirmationSessionDetails;
    }
  | {
      /** Whether the session was denied. */
      readonly denied: false;
      /** Safe rejection reason. */
      readonly reason:
        | 'not_found'
        | 'already_approved'
        | 'already_consumed'
        | 'denied'
        | 'expired'
        | 'mismatch';
      /** Safe session details when a record existed. */
      readonly session?: HighRiskConfirmationSessionDetails | undefined;
    };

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
      readonly reason:
        | 'not_found'
        | 'already_consumed'
        | 'expired'
        | 'mismatch'
        | 'denied'
        | 'not_approved';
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
   * Reads safe confirmation session details by opaque session ID.
   */
  async readSession(
    input: ReadHighRiskConfirmationSessionInput,
  ): Promise<ReadHighRiskConfirmationSessionResult> {
    const parsed = readHighRiskConfirmationSessionInputSchema.parse(input);
    const record = await this.store.read({ sessionId: parsed.sessionId });

    if (record === null) {
      return { found: false, reason: 'not_found' };
    }

    return {
      found: true,
      session: toHighRiskConfirmationSessionDetails(record, this.clock()),
    };
  }

  /**
   * Approves a pending session and returns a newly issued one-time token. The
   * approval token replaces the create-time hash and is returned only once.
   */
  async approveSession(
    input: ApproveHighRiskConfirmationSessionInput,
  ): Promise<ApproveHighRiskConfirmationSessionResult> {
    const parsed = approveHighRiskConfirmationSessionInputSchema.parse(input);
    const now = this.clock();
    const confirmationToken = randomBytes(this.tokenBytes).toString('base64url');
    const approveResult = await this.store.approve({
      sessionId: parsed.sessionId,
      userId: parsed.userId,
      tokenHash: hashHighRiskConfirmationToken({
        token: confirmationToken,
        secret: this.tokenHashSecret,
      }),
      now,
    });

    if (!approveResult.approved) {
      return {
        approved: false,
        reason: approveResult.reason,
        ...(approveResult.session === undefined
          ? {}
          : { session: toHighRiskConfirmationSessionDetails(approveResult.session, now) }),
      };
    }

    return {
      approved: true,
      confirmationToken,
      session: toHighRiskConfirmationSessionDetails(approveResult.session, now),
    };
  }

  /**
   * Denies a pending session for the authenticated owner.
   */
  async denySession(
    input: DenyHighRiskConfirmationSessionInput,
  ): Promise<DenyHighRiskConfirmationSessionResult> {
    const parsed = denyHighRiskConfirmationSessionInputSchema.parse(input);
    const now = this.clock();
    const denyResult = await this.store.deny({
      sessionId: parsed.sessionId,
      userId: parsed.userId,
      now,
    });

    if (!denyResult.denied) {
      return {
        denied: false,
        reason: denyResult.reason,
        ...(denyResult.session === undefined
          ? {}
          : { session: toHighRiskConfirmationSessionDetails(denyResult.session, now) }),
      };
    }

    return {
      denied: true,
      session: toHighRiskConfirmationSessionDetails(denyResult.session, now),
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

function toHighRiskConfirmationSessionDetails(
  record: HighRiskConfirmationSessionRecord,
  now: Date,
): HighRiskConfirmationSessionDetails {
  return {
    sessionId: record.sessionId,
    userId: record.userId,
    providerSlug: record.providerSlug,
    mcpServerSlug: record.mcpServerSlug,
    toolWireName: record.toolWireName,
    riskLevel: record.riskLevel,
    intentDigest: record.intentDigest,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    status: deriveHighRiskConfirmationSessionStatus(record, now),
  };
}

function deriveHighRiskConfirmationSessionStatus(
  record: HighRiskConfirmationSessionRecord,
  now: Date,
): HighRiskConfirmationSessionStatus {
  if (record.consumedAt !== undefined) {
    return 'consumed';
  }

  if (record.deniedAt !== undefined) {
    return 'denied';
  }

  if (record.expiresAt <= now) {
    return 'expired';
  }

  if (record.approvedAt !== undefined) {
    return 'approved';
  }

  return 'pending';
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
