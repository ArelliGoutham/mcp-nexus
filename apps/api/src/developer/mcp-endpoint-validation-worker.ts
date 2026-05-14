import type { AuditEventWriter } from '@pine-connect/audit';
import type {
  CompleteMcpEndpointValidationRunInput,
  McpEndpointValidationBackendTarget,
  StoredMcpEndpointValidationRun,
  WriteMcpEndpointValidationCheckResultInput,
} from '@pine-connect/db';
import type { PineEnvironment } from '@pine-connect/config';
import type { McpEndpointValidationQueuePayload } from './mcp-endpoint-validation-queue.js';
import type {
  McpEndpointValidationCheckOutcome,
  McpEndpointValidationClient,
} from './mcp-endpoint-validation-client.js';

export interface McpEndpointValidationWorkerRepository {
  claimQueuedRun(
    validationRunId: string,
    queueJobId: string,
  ): Promise<StoredMcpEndpointValidationRun | null>;
  findBackendTargetByRunId(
    validationRunId: string,
  ): Promise<McpEndpointValidationBackendTarget | null>;
  writeCheckResult(
    input: WriteMcpEndpointValidationCheckResultInput,
  ): Promise<unknown>;
  completeRun(input: CompleteMcpEndpointValidationRunInput): Promise<unknown>;
}

export interface McpEndpointValidationWorkerProcessInput
  extends McpEndpointValidationQueuePayload {
  readonly queueJobId: string;
}

export interface McpEndpointValidationWorkerLogger {
  info(input: Record<string, unknown>, message: string): void;
}

export class McpEndpointValidationWorker {
  private readonly repository: McpEndpointValidationWorkerRepository;
  private readonly client: McpEndpointValidationClient;
  private readonly auditWriter: AuditEventWriter;
  private readonly environment: PineEnvironment;
  private readonly logger: McpEndpointValidationWorkerLogger | undefined;
  private readonly now: () => Date;

  constructor(input: {
    readonly repository: McpEndpointValidationWorkerRepository;
    readonly client: McpEndpointValidationClient;
    readonly auditWriter: AuditEventWriter;
    readonly environment: PineEnvironment;
    readonly logger?: McpEndpointValidationWorkerLogger;
    readonly now?: () => Date;
  }) {
    this.repository = input.repository;
    this.client = input.client;
    this.auditWriter = input.auditWriter;
    this.environment = input.environment;
    this.logger = input.logger;
    this.now = input.now ?? (() => new Date());
  }

  async process(input: McpEndpointValidationWorkerProcessInput): Promise<void> {
    const run = await this.repository.claimQueuedRun(input.validationRunId, input.queueJobId);
    if (run === null) {
      return;
    }

    const startedAt = this.now();
    const target = await this.repository.findBackendTargetByRunId(input.validationRunId);

    if (target === null) {
      await this.completeBlocked(run, input.requestId, startedAt, {
        safeFailureCode: 'validation_target_missing',
        safeFailureMessage: 'Validation target details are unavailable.',
      });
      return;
    }

    await this.writeAudit({
      eventType: 'system.mcp_endpoint_validation_started',
      decision: 'allow',
      requestId: input.requestId,
      target,
      reason: 'validation_started',
      metadata: {
        validationRunId: target.validationRunId,
        endpointSubmissionId: target.endpointSubmissionId,
        providerId: target.providerId,
        providerSlug: target.providerSlug,
        mcpServerSlug: target.mcpServerSlug,
        environment: target.environment,
        authType: target.authType,
      },
    });
    this.logLifecycle('mcp_endpoint_validation_started', input.requestId, target, {
      status: 'running',
      safeFailureCode: null,
      durationMs: 0,
    });

    if (target.transport !== 'streamable_http') {
      await this.completeTargetBlocked(input.requestId, startedAt, target, {
        safeFailureCode: 'unsupported_transport',
        safeFailureMessage: 'Endpoint transport is not supported for automated validation.',
      });
      return;
    }

    try {
      const finalStatus = await this.runChecks(input.requestId, target);
      const finalDurationMs = durationMs(startedAt, this.now());
      await this.repository.completeRun({
        validationRunId: target.validationRunId,
        status: finalStatus.status,
        safeSummary: finalStatus.safeSummary,
        safeFailureCode: finalStatus.safeFailureCode,
        safeFailureMessage: finalStatus.safeFailureMessage,
        durationMs: finalDurationMs,
      });
      this.logLifecycle(
        finalStatus.status === 'passed'
          ? 'mcp_endpoint_validation_completed'
          : 'mcp_endpoint_validation_failed',
        input.requestId,
        target,
        {
          status: finalStatus.status,
          safeFailureCode: finalStatus.safeFailureCode,
          durationMs: finalDurationMs,
        },
      );
      await this.writeAudit({
        eventType:
          finalStatus.status === 'passed'
            ? 'system.mcp_endpoint_validation_completed'
            : 'system.mcp_endpoint_validation_failed',
        decision: finalStatus.status === 'passed' ? 'allow' : 'error',
        requestId: input.requestId,
        target,
        reason: finalStatus.safeFailureCode ?? 'validation_completed',
        metadata: {
          validationRunId: target.validationRunId,
          endpointSubmissionId: target.endpointSubmissionId,
          providerId: target.providerId,
          providerSlug: target.providerSlug,
          mcpServerSlug: target.mcpServerSlug,
          environment: target.environment,
          authType: target.authType,
          status: finalStatus.status,
          safeFailureCode: finalStatus.safeFailureCode,
        },
      });
    } catch {
      await this.completeTargetBlocked(input.requestId, startedAt, target, {
        safeFailureCode: 'validation_worker_error',
        safeFailureMessage: 'Endpoint validation failed before completion.',
      });
    }
  }

  private async runChecks(
    requestId: string,
    target: McpEndpointValidationBackendTarget,
  ): Promise<{
    readonly status: 'passed' | 'failed';
    readonly safeSummary: string;
    readonly safeFailureCode: string | null;
    readonly safeFailureMessage: string | null;
  }> {
    const reachability = await this.client.probeReachability({
      endpointUrl: target.endpointUrl,
      requestId,
    });
    await this.writeCheck(target.validationRunId, 'reachability', reachability);
    this.logCheck(requestId, target, 'reachability', reachability);
    if (reachability.status !== 'passed') {
      return failedFinal(reachability);
    }

    if (target.authType === 'oauth2') {
      const oauthMetadata = await this.client.validateOAuthMetadata({
        endpointUrl: target.endpointUrl,
        requestId,
      });
      await this.writeCheck(target.validationRunId, 'oauth_metadata', oauthMetadata);
      this.logCheck(requestId, target, 'oauth_metadata', oauthMetadata);
      return oauthMetadata.status === 'passed'
        ? passedFinal('Endpoint OAuth challenge and metadata validated.')
        : failedFinal(oauthMetadata);
    }

    const initialize = await this.client.initialize({
      endpointUrl: target.endpointUrl,
      requestId,
    });
    await this.writeCheck(target.validationRunId, 'mcp_initialize', initialize);
    this.logCheck(requestId, target, 'mcp_initialize', initialize);
    if (initialize.status !== 'passed') {
      return failedFinal(initialize);
    }

    const toolsList = await this.client.listTools({
      endpointUrl: target.endpointUrl,
      requestId,
    });
    await this.writeCheck(target.validationRunId, 'mcp_tools_list', toolsList);
    this.logCheck(requestId, target, 'mcp_tools_list', toolsList);

    return toolsList.status === 'passed'
      ? passedFinal('Endpoint accepted MCP initialize and returned a valid tools list.')
      : failedFinal(toolsList);
  }

  private async writeCheck(
    validationRunId: string,
    checkType: WriteMcpEndpointValidationCheckResultInput['checkType'],
    outcome: McpEndpointValidationCheckOutcome,
  ): Promise<void> {
    await this.repository.writeCheckResult({
      validationRunId,
      checkType,
      status: outcome.status,
      safeCode: outcome.safeCode,
      safeMessage: outcome.safeMessage,
      httpStatus: outcome.httpStatus,
      retryable: outcome.retryable,
      durationMs: outcome.durationMs,
      safeMetadata: outcome.safeMetadata,
    });
  }

  private async completeBlocked(
    run: StoredMcpEndpointValidationRun,
    requestId: string,
    startedAt: Date,
    failure: {
      readonly safeFailureCode: string;
      readonly safeFailureMessage: string;
    },
  ): Promise<void> {
    const finalDurationMs = durationMs(startedAt, this.now());
    await this.repository.completeRun({
      validationRunId: run.id,
      status: 'blocked',
      safeSummary: null,
      safeFailureCode: failure.safeFailureCode,
      safeFailureMessage: failure.safeFailureMessage,
      durationMs: finalDurationMs,
    });
    this.logger?.info(
      {
        requestId,
        validationRunId: run.id,
        endpointSubmissionId: run.endpointSubmissionId,
        providerId: run.providerId,
        environment: run.environment,
        status: 'blocked',
        safeFailureCode: failure.safeFailureCode,
        retryable: false,
        durationMs: finalDurationMs,
      },
      'mcp_endpoint_validation_failed',
    );
    await this.auditWriter.write({
      eventType: 'system.mcp_endpoint_validation_failed',
      actorUserId: null,
      targetType: 'mcp_endpoint_validation_run',
      targetId: run.id,
      requestId,
      environment: run.environment,
      decision: 'error',
      reason: failure.safeFailureCode,
      metadata: {
        validationRunId: run.id,
        endpointSubmissionId: run.endpointSubmissionId,
        providerId: run.providerId,
        environment: run.environment,
        authType: run.authType,
        status: 'blocked',
        safeFailureCode: failure.safeFailureCode,
      },
    });
  }

  private async completeTargetBlocked(
    requestId: string,
    startedAt: Date,
    target: McpEndpointValidationBackendTarget,
    failure: {
      readonly safeFailureCode: string;
      readonly safeFailureMessage: string;
    },
  ): Promise<void> {
    const finalDurationMs = durationMs(startedAt, this.now());
    await this.repository.completeRun({
      validationRunId: target.validationRunId,
      status: 'blocked',
      safeSummary: null,
      safeFailureCode: failure.safeFailureCode,
      safeFailureMessage: failure.safeFailureMessage,
      durationMs: finalDurationMs,
    });
    this.logLifecycle('mcp_endpoint_validation_failed', requestId, target, {
      status: 'blocked',
      safeFailureCode: failure.safeFailureCode,
      durationMs: finalDurationMs,
    });
    await this.writeAudit({
      eventType: 'system.mcp_endpoint_validation_failed',
      decision: 'error',
      requestId,
      target,
      reason: failure.safeFailureCode,
      metadata: {
        validationRunId: target.validationRunId,
        endpointSubmissionId: target.endpointSubmissionId,
        providerId: target.providerId,
        providerSlug: target.providerSlug,
        mcpServerSlug: target.mcpServerSlug,
        environment: target.environment,
        authType: target.authType,
        status: 'blocked',
        safeFailureCode: failure.safeFailureCode,
      },
    });
  }

  private async writeAudit(input: {
    readonly eventType:
      | 'system.mcp_endpoint_validation_started'
      | 'system.mcp_endpoint_validation_completed'
      | 'system.mcp_endpoint_validation_failed';
    readonly decision: 'allow' | 'error';
    readonly requestId: string;
    readonly target: McpEndpointValidationBackendTarget;
    readonly reason: string;
    readonly metadata: Record<string, string | number | boolean | null>;
  }): Promise<void> {
    await this.auditWriter.write({
      eventType: input.eventType,
      actorUserId: null,
      targetType: 'mcp_endpoint_validation_run',
      targetId: input.target.validationRunId,
      requestId: input.requestId,
      environment: input.target.environment,
      decision: input.decision,
      reason: input.reason,
      metadata: input.metadata,
    });
  }

  private logCheck(
    requestId: string,
    target: McpEndpointValidationBackendTarget,
    checkType: WriteMcpEndpointValidationCheckResultInput['checkType'],
    outcome: McpEndpointValidationCheckOutcome,
  ): void {
    this.logger?.info(
      {
        requestId,
        validationRunId: target.validationRunId,
        endpointSubmissionId: target.endpointSubmissionId,
        providerId: target.providerId,
        providerSlug: target.providerSlug,
        mcpServerSlug: target.mcpServerSlug,
        environment: target.environment,
        checkType,
        status: outcome.status,
        safeFailureCode: outcome.status === 'passed' ? null : outcome.safeCode,
        retryable: outcome.retryable,
        durationMs: outcome.durationMs,
      },
      'mcp_endpoint_validation_check_completed',
    );
  }

  private logLifecycle(
    message: string,
    requestId: string,
    target: McpEndpointValidationBackendTarget,
    input: {
      readonly status: 'running' | 'passed' | 'failed' | 'blocked';
      readonly safeFailureCode: string | null;
      readonly durationMs: number;
    },
  ): void {
    this.logger?.info(
      {
        requestId,
        validationRunId: target.validationRunId,
        endpointSubmissionId: target.endpointSubmissionId,
        providerId: target.providerId,
        providerSlug: target.providerSlug,
        mcpServerSlug: target.mcpServerSlug,
        environment: target.environment,
        status: input.status,
        safeFailureCode: input.safeFailureCode,
        retryable: false,
        durationMs: input.durationMs,
      },
      message,
    );
  }
}

function passedFinal(safeSummary: string): {
  readonly status: 'passed';
  readonly safeSummary: string;
  readonly safeFailureCode: null;
  readonly safeFailureMessage: null;
} {
  return {
    status: 'passed',
    safeSummary,
    safeFailureCode: null,
    safeFailureMessage: null,
  };
}

function failedFinal(outcome: McpEndpointValidationCheckOutcome): {
  readonly status: 'failed';
  readonly safeSummary: string;
  readonly safeFailureCode: string;
  readonly safeFailureMessage: string;
} {
  return {
    status: 'failed',
    safeSummary: 'Endpoint validation failed.',
    safeFailureCode: outcome.safeCode,
    safeFailureMessage: outcome.safeMessage,
  };
}

function durationMs(startedAt: Date, endedAt: Date): number {
  return Math.max(0, endedAt.getTime() - startedAt.getTime());
}
