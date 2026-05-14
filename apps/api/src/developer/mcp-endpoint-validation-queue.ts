/**
 * Minimal safe queue payload for endpoint validation workers.
 *
 * The payload intentionally carries only identifiers. Endpoint URLs, auth refs,
 * auth metadata, provider response bodies, and user payloads stay out of queue
 * storage and worker logs.
 */
export interface McpEndpointValidationQueuePayload {
  readonly validationRunId: string;
  readonly requestId: string;
}

/**
 * Result returned after enqueueing one endpoint validation run.
 */
export interface McpEndpointValidationQueueResult {
  readonly jobId: string;
}

/**
 * Queue port used by developer routes and validation workers.
 */
export interface McpEndpointValidationQueue {
  enqueue(
    payload: McpEndpointValidationQueuePayload,
  ): Promise<McpEndpointValidationQueueResult>;
  checkReadiness?(): Promise<void>;
  close?(): Promise<void>;
}

/**
 * Deterministic in-memory queue for tests and local-only development.
 */
export class InMemoryMcpEndpointValidationQueue
  implements McpEndpointValidationQueue
{
  private nextSequence = 1;
  private readonly queuedPayloads: McpEndpointValidationQueuePayload[] = [];

  enqueue(
    payload: McpEndpointValidationQueuePayload,
  ): Promise<McpEndpointValidationQueueResult> {
    this.queuedPayloads.push({
      validationRunId: payload.validationRunId,
      requestId: payload.requestId,
    });
    const jobId = `memory-validation-${this.nextSequence}`;
    this.nextSequence += 1;

    return Promise.resolve({ jobId });
  }

  /**
   * Returns a safe snapshot for deterministic local tests.
   */
  listQueuedPayloads(): readonly McpEndpointValidationQueuePayload[] {
    return this.queuedPayloads.map((payload) => ({ ...payload }));
  }

  checkReadiness(): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.queuedPayloads.length = 0;
    return Promise.resolve();
  }
}
