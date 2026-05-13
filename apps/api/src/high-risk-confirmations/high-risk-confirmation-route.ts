import type { AuditEventWriter, JsonValue } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import {
  readHighRiskConfirmationSessionInputSchema,
  type HighRiskConfirmationSessionDetails,
} from '@pine-connect/security';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  CurrentUserResolutionError,
  resolveCurrentUser,
  type CurrentUserDetails,
} from '../auth/current-user.js';
import {
  errorResponseSchema,
  highRiskConfirmationApproveResponseJsonSchema,
  highRiskConfirmationConflictResponseJsonSchema,
  highRiskConfirmationParamsJsonSchema,
  highRiskConfirmationSessionResponseJsonSchema,
} from '../openapi/http-schemas.js';
import { openApiResponses } from '../openapi/openapi-route-transform.js';
import type { ApiServiceBundle } from '../runtime/api-service-factory.js';

const confirmationParamsSchema = readHighRiskConfirmationSessionInputSchema;

type ConfirmationRouteServices = Pick<
  ApiServiceBundle,
  'authService' | 'highRiskConfirmationService' | 'auditWriter'
>;

type ConfirmationAction = 'access' | 'approve' | 'deny';

type EndUserResolution =
  | { readonly authenticated: true; readonly user: CurrentUserDetails }
  | {
      readonly authenticated: false;
      readonly statusCode: 401 | 403 | 503;
      readonly body: {
        readonly error: string;
        readonly message: string;
      };
    };

/**
 * Registers customer-facing high-risk confirmation routes.
 */
export function registerHighRiskConfirmationRoute(
  app: FastifyInstance,
  config: PineConfig,
  services: ConfirmationRouteServices,
): Promise<void> {
  app.get(
    '/confirmations/:sessionId',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: highRiskConfirmationSessionResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Confirmations'],
        summary: 'Read a high-risk confirmation session',
        security: [{ PineConnectSession: [] }],
        params: highRiskConfirmationParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services, 'access');
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const session = await readOwnedSession(request, config, services, currentUser.user, 'access');
      if (!session.ok) {
        return reply.code(session.statusCode).send(session.body);
      }

      await writeConfirmationAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: 'access',
        decision: 'allow',
        reason: 'confirmation_viewed',
        session: session.session,
      });

      return reply.send({ session: toPublicSession(session.session) });
    },
  );

  app.post(
    '/confirmations/:sessionId/approve',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: highRiskConfirmationApproveResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: highRiskConfirmationConflictResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Confirmations'],
        summary: 'Approve a high-risk confirmation session',
        security: [{ PineConnectSession: [] }],
        params: highRiskConfirmationParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services, 'approve');
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const session = await readOwnedSession(request, config, services, currentUser.user, 'approve');
      if (!session.ok) {
        return reply.code(session.statusCode).send(session.body);
      }

      const auditAttempt = await writePreMutationAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: 'approve',
        decision: 'allow',
        reason: 'approval_attempted',
        session: session.session,
      });
      if (!auditAttempt.ok) {
        return sendAuditUnavailable(reply);
      }

      const result = await services.highRiskConfirmationService.approveSession({
        sessionId: session.session.sessionId,
        userId: currentUser.user.id,
      });

      if (!result.approved) {
        await writeConfirmationAuditEvent({
          writer: services.auditWriter,
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          action: 'approve',
          decision: result.reason === 'mismatch' ? 'deny' : 'error',
          reason: result.reason,
          session: result.session ?? session.session,
        });
        return sendMutationConflict(reply, result.reason, result.session ?? session.session);
      }

      return reply.send({
        session: toPublicSession(result.session),
        confirmationToken: result.confirmationToken,
      });
    },
  );

  app.post(
    '/confirmations/:sessionId/deny',
    {
      attachValidation: true,
      config: {
        swaggerTransform: openApiResponses({
          200: highRiskConfirmationSessionResponseJsonSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: highRiskConfirmationConflictResponseJsonSchema,
          503: errorResponseSchema,
        }),
      },
      schema: {
        tags: ['Confirmations'],
        summary: 'Deny a high-risk confirmation session',
        security: [{ PineConnectSession: [] }],
        params: highRiskConfirmationParamsJsonSchema,
      },
    },
    async (request, reply) => {
      const currentUser = await requireEndUser(request, config, services, 'deny');
      if (!currentUser.authenticated) {
        return reply.code(currentUser.statusCode).send(currentUser.body);
      }

      const session = await readOwnedSession(request, config, services, currentUser.user, 'deny');
      if (!session.ok) {
        return reply.code(session.statusCode).send(session.body);
      }

      const auditAttempt = await writePreMutationAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action: 'deny',
        decision: 'deny',
        reason: 'denial_attempted',
        session: session.session,
      });
      if (!auditAttempt.ok) {
        return sendAuditUnavailable(reply);
      }

      const result = await services.highRiskConfirmationService.denySession({
        sessionId: session.session.sessionId,
        userId: currentUser.user.id,
      });

      if (!result.denied) {
        await writeConfirmationAuditEvent({
          writer: services.auditWriter,
          requestId: request.id,
          environment: config.environment,
          actorUserId: currentUser.user.id,
          action: 'deny',
          decision: result.reason === 'mismatch' ? 'deny' : 'error',
          reason: result.reason,
          session: result.session ?? session.session,
        });
        return sendMutationConflict(reply, result.reason, result.session ?? session.session);
      }

      return reply.send({ session: toPublicSession(result.session) });
    },
  );

  return Promise.resolve();
}

async function requireEndUser(
  request: FastifyRequest,
  config: PineConfig,
  services: Pick<ConfirmationRouteServices, 'authService' | 'auditWriter'>,
  action: ConfirmationAction,
): Promise<EndUserResolution> {
  try {
    const currentUser = await resolveCurrentUser({
      config,
      authService: services.authService,
      requestId: request.id,
      sessionCookieValue: request.cookies[config.session.cookieName],
    });

    if (!currentUser.authenticated) {
      return {
        authenticated: false,
        statusCode: 401,
        body: {
          error: 'authentication_required',
          message: 'Sign in to Pine Connect to manage high-risk confirmations.',
        },
      };
    }

    if (!currentUser.user.roles.includes('end_user')) {
      await writeConfirmationAuditEvent({
        writer: services.auditWriter,
        requestId: request.id,
        environment: config.environment,
        actorUserId: currentUser.user.id,
        action,
        decision: 'deny',
        reason: 'insufficient_role',
      });
      return {
        authenticated: false,
        statusCode: 403,
        body: {
          error: 'insufficient_role',
          message: 'Your Pine Connect account cannot manage high-risk confirmations.',
        },
      };
    }

    return currentUser;
  } catch (error) {
    if (error instanceof CurrentUserResolutionError) {
      return {
        authenticated: false,
        statusCode: 503,
        body: {
          error: 'authentication_unavailable',
          message: 'Pine Connect could not verify your session. Try again shortly.',
        },
      };
    }

    throw error;
  }
}

async function readOwnedSession(
  request: FastifyRequest,
  config: PineConfig,
  services: ConfirmationRouteServices,
  user: CurrentUserDetails,
  action: ConfirmationAction,
): Promise<
  | { readonly ok: true; readonly session: HighRiskConfirmationSessionDetails }
  | {
      readonly ok: false;
      readonly statusCode: 400 | 403 | 404;
      readonly body: Record<string, unknown>;
    }
> {
  const parsed = confirmationParamsSchema.safeParse(request.params);
  if (!parsed.success) {
    return {
      ok: false,
      statusCode: 400,
      body: {
        error: 'invalid_confirmation_request',
        message: 'Pine Connect could not validate that confirmation request.',
      },
    };
  }

  const result = await services.highRiskConfirmationService.readSession({
    sessionId: parsed.data.sessionId,
  });

  if (!result.found) {
    return {
      ok: false,
      statusCode: 404,
      body: {
        error: 'confirmation_not_found',
        message: 'Pine Connect could not find that confirmation session.',
      },
    };
  }

  if (result.session.userId !== user.id) {
    await writeConfirmationAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: user.id,
      action,
      decision: 'deny',
      reason: 'confirmation_owned_by_other_user',
      session: result.session,
    });

    return {
      ok: false,
      statusCode: 403,
      body: {
        error: 'confirmation_forbidden',
        message: 'Your Pine Connect account cannot access that confirmation session.',
      },
    };
  }

  return { ok: true, session: result.session };
}

function sendMutationConflict(
  reply: FastifyReply,
  reason: string,
  session: HighRiskConfirmationSessionDetails,
) {
  return reply.code(reason === 'not_found' ? 404 : reason === 'mismatch' ? 403 : 409).send(
    reason === 'not_found'
      ? {
          error: 'confirmation_not_found',
          message: 'Pine Connect could not find that confirmation session.',
        }
      : reason === 'mismatch'
        ? {
            error: 'confirmation_forbidden',
            message: 'Your Pine Connect account cannot access that confirmation session.',
          }
        : {
            error: 'confirmation_not_pending',
            message: 'That confirmation session can no longer be changed.',
            reason,
            session: toPublicSession(session),
          },
  );
}

function sendAuditUnavailable(reply: FastifyReply) {
  return reply.code(503).send({
    error: 'confirmation_audit_unavailable',
    message: 'Pine Connect could not safely record that confirmation decision. Try again shortly.',
  });
}

function toPublicSession(session: HighRiskConfirmationSessionDetails) {
  return {
    sessionId: session.sessionId,
    providerSlug: session.providerSlug,
    mcpServerSlug: session.mcpServerSlug,
    toolWireName: session.toolWireName,
    riskLevel: session.riskLevel,
    intentDigest: session.intentDigest,
    createdAt: session.createdAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    status: session.status,
  };
}

async function writePreMutationAuditEvent(input: {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string | null;
  readonly action: ConfirmationAction;
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
  readonly session?: HighRiskConfirmationSessionDetails | undefined;
}): Promise<{ readonly ok: true } | { readonly ok: false }> {
  try {
    await writeConfirmationAuditEvent(input);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function writeConfirmationAuditEvent(input: {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineConfig['environment'];
  readonly actorUserId: string | null;
  readonly action: ConfirmationAction;
  readonly decision: 'allow' | 'deny' | 'error';
  readonly reason: string;
  readonly session?: HighRiskConfirmationSessionDetails | undefined;
}): Promise<void> {
  await input.writer.write({
    eventType: `confirmation.${input.action}`,
    actorUserId: input.actorUserId,
    targetType: 'high_risk_confirmation',
    targetId: input.session?.sessionId ?? null,
    requestId: input.requestId,
    environment: input.environment,
    decision: input.decision,
    reason: input.reason,
    metadata:
      input.session === undefined
        ? {}
        : ({
            providerSlug: input.session.providerSlug,
            mcpServerSlug: input.session.mcpServerSlug,
            toolWireName: input.session.toolWireName,
            riskLevel: input.session.riskLevel,
            intentDigest: input.session.intentDigest,
            status: input.session.status,
          } satisfies Record<string, JsonValue>),
  });
}
