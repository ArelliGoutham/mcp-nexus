import { createHash, randomBytes } from 'node:crypto';
import {
  consumeDeepLinkInputSchema,
  createDeepLinkInputSchema,
  type ConsumeDeepLinkInput,
  type CreateDeepLinkInput,
  type DeepLinkTarget,
} from './deep-link-schemas.js';

const defaultTokenBytes = 32;

/**
 * Persisted deep-link session record. The raw token is intentionally excluded.
 */
export interface DeepLinkRecord extends DeepLinkTarget {
  readonly tokenHash: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
}

/**
 * Lookup parameters used by a store to atomically consume only matching sessions.
 */
export interface ConsumeStoredDeepLinkInput extends DeepLinkTarget {
  readonly tokenHash: string;
  readonly userId: string;
  readonly now: Date;
}

/**
 * Storage port for short-lived deep-link session records.
 */
export interface DeepLinkStore {
  save(record: DeepLinkRecord, ttlSeconds: number): Promise<void>;
  consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null>;
}

/**
 * Safe target resolver result for connector availability checks.
 */
export type DeepLinkTargetResolution = { readonly status: 'available' } | { readonly status: 'target_unavailable' };

/**
 * Target resolver port used to ensure a connector is available before issuing or honoring a deep link.
 */
export interface DeepLinkTargetResolver {
  resolveTarget(input: CreateDeepLinkInput): Promise<DeepLinkTargetResolution>;
}

/**
 * Configuration for the deep-link domain service.
 */
export interface DeepLinkServiceOptions {
  readonly store: DeepLinkStore;
  readonly targetResolver: DeepLinkTargetResolver;
  readonly ttlSeconds: number;
  readonly now?: () => Date;
  readonly tokenBytes?: number;
}

/**
 * Result returned when creating a connector management deep link.
 */
export type CreateDeepLinkResult =
  | {
      readonly status: 'created';
      readonly token: string;
      readonly expiresAt: Date;
    }
  | {
      readonly status: 'target_unavailable';
    };

/**
 * Result returned when consuming a connector management deep link.
 */
export type ConsumeDeepLinkResult =
  | {
      readonly status: 'consumed';
      readonly target: DeepLinkTarget;
    }
  | {
      readonly status: 'invalid_or_expired';
    }
  | {
      readonly status: 'target_unavailable';
    };

/**
 * Creates and consumes user-scoped, single-use connector management deep links.
 */
export class DeepLinkService {
  private readonly store: DeepLinkStore;
  private readonly targetResolver: DeepLinkTargetResolver;
  private readonly ttlSeconds: number;
  private readonly now: () => Date;
  private readonly tokenBytes: number;

  constructor(options: DeepLinkServiceOptions) {
    this.store = options.store;
    this.targetResolver = options.targetResolver;
    this.ttlSeconds = options.ttlSeconds;
    this.now = options.now ?? (() => new Date());
    this.tokenBytes = options.tokenBytes ?? defaultTokenBytes;

    if (!Number.isInteger(this.ttlSeconds) || this.ttlSeconds < 60) {
      throw new Error('Deep-link ttlSeconds must be an integer of at least 60 seconds.');
    }

    if (!Number.isInteger(this.tokenBytes) || this.tokenBytes < defaultTokenBytes) {
      throw new Error('Deep-link tokenBytes must provide at least 256 bits of entropy.');
    }
  }

  /**
   * Creates a new deep-link session and returns the raw token exactly once.
   */
  async create(input: CreateDeepLinkInput): Promise<CreateDeepLinkResult> {
    const parsed = createDeepLinkInputSchema.parse(input);
    const resolution = await this.targetResolver.resolveTarget(parsed);

    if (resolution.status === 'target_unavailable') {
      return { status: 'target_unavailable' };
    }

    const target = toTarget(parsed);
    const token = randomBytes(this.tokenBytes).toString('base64url');
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + this.ttlSeconds * 1000);

    await this.store.save(
      {
        ...target,
        tokenHash: hashToken(token),
        userId: parsed.userId,
        createdAt,
        expiresAt,
        consumedAt: null,
      },
      this.ttlSeconds,
    );

    return {
      status: 'created',
      token,
      expiresAt,
    };
  }

  /**
   * Consumes a deep-link token once when the authenticated user and target match the stored session.
   */
  async consume(input: ConsumeDeepLinkInput): Promise<ConsumeDeepLinkResult> {
    const parsed = consumeDeepLinkInputSchema.parse(input);
    const now = this.now();
    const record = await this.store.consume({
      tokenHash: hashToken(parsed.token),
      userId: parsed.userId,
      action: parsed.action,
      environment: parsed.environment,
      providerSlug: parsed.providerSlug,
      mcpServerSlug: parsed.mcpServerSlug,
      now,
    });

    if (record === null) {
      return { status: 'invalid_or_expired' };
    }

    const target = toTarget(record);
    const resolution = await this.targetResolver.resolveTarget({
      ...target,
      userId: record.userId,
    });

    if (resolution.status === 'target_unavailable') {
      return { status: 'target_unavailable' };
    }

    return {
      status: 'consumed',
      target,
    };
  }
}

/**
 * Hashes a raw deep-link token for persistence and lookup.
 */
export function hashDeepLinkToken(token: string): string {
  return hashToken(token);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function toTarget(input: DeepLinkTarget): DeepLinkTarget {
  return {
    action: input.action,
    environment: input.environment,
    providerSlug: input.providerSlug,
    mcpServerSlug: input.mcpServerSlug,
  };
}
