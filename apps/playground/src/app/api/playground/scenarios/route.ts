import type {
  PlaygroundApiSuccess,
  PlaygroundScenarioListResponse,
} from '../../../../server/playground-api-contracts.js';
import {
  PlaygroundApiError,
  createPlaygroundApiErrorResponse,
} from '../../../../server/playground-api-errors.js';
import { createPlaygroundRequestContext } from '../../../../server/playground-api-request.js';
import { createPlaygroundUnsupportedMethodResponse } from '../../../../server/playground-route-methods.js';
import { createPlaygroundRouteRunService } from '../../../../server/playground-route-runtime.js';

const playgroundRequestIdHeader = 'x-playground-request-id';

export const GET = (request: Request): Response => {
  const context = createPlaygroundRequestContext(request);

  try {
    const service = createPlaygroundRouteRunService();
    const body: PlaygroundApiSuccess<PlaygroundScenarioListResponse> = {
      ok: true,
      requestId: context.requestId,
      data: service.listScenarios(),
    };

    return Response.json(body, {
      status: 200,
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

export const POST = createPlaygroundUnsupportedMethodResponse;
export const PUT = createPlaygroundUnsupportedMethodResponse;
export const PATCH = createPlaygroundUnsupportedMethodResponse;
export const DELETE = createPlaygroundUnsupportedMethodResponse;
export const OPTIONS = createPlaygroundUnsupportedMethodResponse;
