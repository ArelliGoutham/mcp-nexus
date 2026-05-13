import type {
  HighRiskConfirmationSessionRecord,
  HighRiskConfirmationStore,
  HighRiskConfirmationStoreApproveInput,
  HighRiskConfirmationStoreApproveResult,
  HighRiskConfirmationStoreConsumeInput,
  HighRiskConfirmationStoreConsumeResult,
  HighRiskConfirmationStoreCreateInput,
  HighRiskConfirmationStoreDenyInput,
  HighRiskConfirmationStoreDenyResult,
  HighRiskConfirmationStoreReadInput,
} from '@pine-connect/security';

/**
 * Local/test in-memory high-risk confirmation store. Production config rejects
 * this adapter for enabled high-risk confirmation.
 */
export class MemoryHighRiskConfirmationStore implements HighRiskConfirmationStore {
  private readonly records = new Map<string, HighRiskConfirmationSessionRecord>();

  /**
   * Creates one pending confirmation session when the random session ID is new.
   */
  create(input: HighRiskConfirmationStoreCreateInput): Promise<void> {
    if (this.records.has(input.sessionId)) {
      throw new Error('High-risk confirmation session already exists.');
    }

    this.records.set(input.sessionId, cloneRecord(input));
    return Promise.resolve();
  }

  /**
   * Reads safe persisted metadata by session ID.
   */
  read(
    input: HighRiskConfirmationStoreReadInput,
  ): Promise<HighRiskConfirmationSessionRecord | null> {
    const record = this.records.get(input.sessionId);
    return Promise.resolve(record === undefined ? null : cloneRecord(record));
  }

  /**
   * Approves a pending session and replaces the stored token hash.
   */
  approve(input: HighRiskConfirmationStoreApproveInput): Promise<HighRiskConfirmationStoreApproveResult> {
    const record = this.records.get(input.sessionId);
    const failed = preflightOwnerMutation(record, input.userId, input.now);

    if (failed !== null) {
      return Promise.resolve({ approved: false, ...failed });
    }

    if (record?.approvedAt !== undefined) {
      return Promise.resolve({
        approved: false,
        reason: 'already_approved',
        session: cloneRecord(record),
      });
    }

    if (record === undefined) {
      throw new Error('High-risk confirmation approval precondition failed.');
    }

    const approvedRecord: HighRiskConfirmationSessionRecord & { readonly approvedAt: Date } = {
      ...record,
      tokenHash: input.tokenHash,
      approvedAt: input.now,
    };
    this.records.set(input.sessionId, approvedRecord);
    return Promise.resolve({ approved: true, session: cloneApprovedRecord(approvedRecord) });
  }

  /**
   * Denies a pending session.
   */
  deny(input: HighRiskConfirmationStoreDenyInput): Promise<HighRiskConfirmationStoreDenyResult> {
    const record = this.records.get(input.sessionId);
    const failed = preflightOwnerMutation(record, input.userId, input.now);

    if (failed !== null) {
      return Promise.resolve({ denied: false, ...failed });
    }

    if (record?.approvedAt !== undefined) {
      return Promise.resolve({
        denied: false,
        reason: 'already_approved',
        session: cloneRecord(record),
      });
    }

    if (record === undefined) {
      throw new Error('High-risk confirmation denial precondition failed.');
    }

    const deniedRecord: HighRiskConfirmationSessionRecord & { readonly deniedAt: Date } = {
      ...record,
      deniedAt: input.now,
    };
    this.records.set(input.sessionId, deniedRecord);
    return Promise.resolve({ denied: true, session: cloneDeniedRecord(deniedRecord) });
  }

  /**
   * Atomically consumes a matching approved session once.
   */
  consume(
    input: HighRiskConfirmationStoreConsumeInput,
  ): Promise<HighRiskConfirmationStoreConsumeResult> {
    const record = this.records.get(input.sessionId);

    if (record === undefined) {
      return Promise.resolve({ consumed: false, reason: 'not_found' });
    }

    if (!matchesOwner(record, input.userId)) {
      return Promise.resolve({ consumed: false, reason: 'mismatch' });
    }

    if (record.consumedAt !== undefined) {
      return Promise.resolve({ consumed: false, reason: 'already_consumed' });
    }

    if (record.deniedAt !== undefined) {
      return Promise.resolve({ consumed: false, reason: 'denied' });
    }

    if (record.expiresAt <= input.now) {
      return Promise.resolve({ consumed: false, reason: 'expired' });
    }

    if (record.approvedAt === undefined) {
      return Promise.resolve({ consumed: false, reason: 'not_approved' });
    }

    if (!matchesConsumeScope(record, input)) {
      return Promise.resolve({ consumed: false, reason: 'mismatch' });
    }

    const consumedRecord: HighRiskConfirmationSessionRecord & { readonly consumedAt: Date } = {
      ...record,
      consumedAt: input.now,
    };
    this.records.set(input.sessionId, consumedRecord);
    return Promise.resolve({ consumed: true, session: cloneConsumedRecord(consumedRecord) });
  }
}

function preflightOwnerMutation(
  record: HighRiskConfirmationSessionRecord | undefined,
  userId: string,
  now: Date,
):
  | {
      readonly reason: 'not_found';
    }
  | {
      readonly reason: 'mismatch' | 'already_consumed' | 'denied' | 'expired';
      readonly session: HighRiskConfirmationSessionRecord;
    }
  | null {
  if (record === undefined) {
    return { reason: 'not_found' };
  }

  if (!matchesOwner(record, userId)) {
    return { reason: 'mismatch', session: cloneRecord(record) };
  }

  if (record.consumedAt !== undefined) {
    return { reason: 'already_consumed', session: cloneRecord(record) };
  }

  if (record.deniedAt !== undefined) {
    return { reason: 'denied', session: cloneRecord(record) };
  }

  if (record.expiresAt <= now) {
    return { reason: 'expired', session: cloneRecord(record) };
  }

  return null;
}

function matchesOwner(record: HighRiskConfirmationSessionRecord, userId: string): boolean {
  return record.userId === userId;
}

function matchesConsumeScope(
  record: HighRiskConfirmationSessionRecord,
  input: HighRiskConfirmationStoreConsumeInput,
): boolean {
  return (
    record.tokenHash === input.tokenHash &&
    record.userId === input.userId &&
    record.providerSlug === input.providerSlug &&
    record.mcpServerSlug === input.mcpServerSlug &&
    record.toolWireName === input.toolWireName &&
    record.riskLevel === input.riskLevel &&
    record.intentDigest === input.intentDigest
  );
}

function cloneRecord(
  record: HighRiskConfirmationSessionRecord,
): HighRiskConfirmationSessionRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt),
    expiresAt: new Date(record.expiresAt),
    ...(record.approvedAt === undefined ? {} : { approvedAt: new Date(record.approvedAt) }),
    ...(record.deniedAt === undefined ? {} : { deniedAt: new Date(record.deniedAt) }),
    ...(record.consumedAt === undefined ? {} : { consumedAt: new Date(record.consumedAt) }),
  };
}

function cloneApprovedRecord(
  record: HighRiskConfirmationSessionRecord & { readonly approvedAt: Date },
): HighRiskConfirmationSessionRecord & { readonly approvedAt: Date } {
  return {
    ...cloneRecord(record),
    approvedAt: new Date(record.approvedAt),
  };
}

function cloneDeniedRecord(
  record: HighRiskConfirmationSessionRecord & { readonly deniedAt: Date },
): HighRiskConfirmationSessionRecord & { readonly deniedAt: Date } {
  return {
    ...cloneRecord(record),
    deniedAt: new Date(record.deniedAt),
  };
}

function cloneConsumedRecord(
  record: HighRiskConfirmationSessionRecord & { readonly consumedAt: Date },
): HighRiskConfirmationSessionRecord & { readonly consumedAt: Date } {
  return {
    ...cloneRecord(record),
    consumedAt: new Date(record.consumedAt),
  };
}
