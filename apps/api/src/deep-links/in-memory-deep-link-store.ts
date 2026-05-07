import type {
  ConsumeStoredDeepLinkInput,
  DeepLinkRecord,
  DeepLinkStore,
} from '@pine-connect/deep-links';

/**
 * In-memory deep-link store for tests and local dependency overrides.
 */
export class InMemoryDeepLinkStore implements DeepLinkStore {
  private readonly records = new Map<string, DeepLinkRecord>();

  save(record: DeepLinkRecord): Promise<void> {
    this.records.set(record.tokenHash, record);
    return Promise.resolve();
  }

  consume(input: ConsumeStoredDeepLinkInput): Promise<DeepLinkRecord | null> {
    const record = this.records.get(input.tokenHash) ?? null;
    if (
      record === null ||
      record.consumedAt !== null ||
      record.expiresAt <= input.now ||
      record.userId !== input.userId ||
      record.action !== input.action ||
      record.environment !== input.environment ||
      record.providerSlug !== input.providerSlug ||
      record.mcpServerSlug !== input.mcpServerSlug
    ) {
      return Promise.resolve(null);
    }

    const consumed = { ...record, consumedAt: input.now };
    this.records.set(input.tokenHash, consumed);
    return Promise.resolve(consumed);
  }
}
