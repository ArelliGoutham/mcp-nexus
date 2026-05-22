import {
  PlaygroundApiError,
  createPlaygroundApiErrorResponse,
} from './playground-api-errors.js';
import { createPlaygroundRequestContext } from './playground-api-request.js';

export const createPlaygroundUnsupportedMethodResponse = (request: Request): Response =>
  createPlaygroundApiErrorResponse(
    new PlaygroundApiError('playground_invalid_input'),
    createPlaygroundRequestContext(request),
  );
