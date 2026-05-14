import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type {
  McpEndpointValidationQueue,
  McpEndpointValidationQueuePayload,
  McpEndpointValidationQueueResult,
} from './mcp-endpoint-validation-queue.js';

export const MCP_ENDPOINT_VALIDATION_JOB_NAME = 'validate-endpoint';

/**
 * BullMQ-backed endpoint validation queue. It stores only safe identifiers in
 * jobs; workers fetch raw endpoint details from the database after claiming the
 * validation run.
 */
export class BullMqMcpEndpointValidationQueue
  implements McpEndpointValidationQueue
{
  private readonly queue: Queue<McpEndpointValidationQueuePayload>;
  private readonly maxRetries: number;

  constructor(input: {
    readonly queueName: string;
    readonly redis: Redis;
    readonly maxRetries: number;
  }) {
    this.queue = new Queue<McpEndpointValidationQueuePayload>(input.queueName, {
      connection: input.redis,
    });
    this.maxRetries = input.maxRetries;
  }

  async enqueue(
    payload: McpEndpointValidationQueuePayload,
  ): Promise<McpEndpointValidationQueueResult> {
    const job = await this.queue.add(
      MCP_ENDPOINT_VALIDATION_JOB_NAME,
      {
        validationRunId: payload.validationRunId,
        requestId: payload.requestId,
      },
      {
        attempts: this.maxRetries + 1,
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    return { jobId: String(job.id) };
  }

  async checkReadiness(): Promise<void> {
    await this.queue.waitUntilReady();
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
