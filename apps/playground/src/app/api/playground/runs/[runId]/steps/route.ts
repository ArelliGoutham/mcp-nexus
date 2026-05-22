import type {
  PlaygroundApiSuccess,
  PlaygroundStepResponse,
} from '../../../../../../server/playground-api-contracts.js';
import { parsePlaygroundCreateStepRequest } from '../../../../../../server/playground-api-contracts.js';
import {
  PlaygroundApiError,
  createPlaygroundApiErrorResponse,
} from '../../../../../../server/playground-api-errors.js';
import { createPlaygroundRequestContext } from '../../../../../../server/playground-api-request.js';
import { createPlaygroundUnsupportedMethodResponse } from '../../../../../../server/playground-route-methods.js';
import {
  assertPlaygroundRouteRuntimeAvailable,
  createPlaygroundRouteRunService,
} from '../../../../../../server/playground-route-runtime.js';
import { assertNoPlaygroundSecretBearingInput } from '../../../../../../server/playground-secret-redaction.js';

const playgroundRequestIdHeader = 'x-playground-request-id';

type RouteContext = {
  readonly params: Promise<{
    readonly runId: string;
  }>;
};

export const POST = async (request: Request, routeContext: RouteContext): Promise<Response> => {
  const context = createPlaygroundRequestContext(request);

  try {
    const config = assertPlaygroundRouteRuntimeAvailable();
    const { runId } = await routeContext.params;
    assertNoPlaygroundSecretBearingInput(runId);
    const input = parsePlaygroundCreateStepRequest(await request.text());

    const service = createPlaygroundRouteRunService(config);
    const stepResponse =
      input.action === 'simulate_next_step'
        ? service.simulateNextStep(runId)
        : await service.runSandboxStep(runId, input);
    const body: PlaygroundApiSuccess<PlaygroundStepResponse> = {
      ok: true,
      requestId: context.requestId,
      data: stepResponse,
    };

    return Response.json(body, {
      status: 201,
      headers: {
        [playgroundRequestIdHeader]: context.requestId,
      },
    });
  } catch (error) {
    if (error instanceof PlaygroundApiError) {
      return createPlaygroundApiErrorResponse(error, context);
    }

    throw error;
  }
};

export const GET = createPlaygroundUnsupportedMethodResponse;
export const PUT = createPlaygroundUnsupportedMethodResponse;
export const PATCH = createPlaygroundUnsupportedMethodResponse;
export const DELETE = createPlaygroundUnsupportedMethodResponse;
export const OPTIONS = createPlaygroundUnsupportedMethodResponse;
