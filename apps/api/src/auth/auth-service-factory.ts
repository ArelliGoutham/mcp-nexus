export {
  createApiServiceFactory as createAuthServiceFactory,
  type ApiAuthService,
} from '../runtime/api-service-factory.js';
import type { ApiAuthService } from '../runtime/api-service-factory.js';

/**
 * Legacy auth-only dependency bundle returned by the deprecated auth service factory path.
 */
export interface ApiAuthServiceFactoryResult {
  /** Pine Connect auth service used by route handlers. */
  readonly authService: ApiAuthService;
  /** Releases resources created by the factory, such as database pools. */
  readonly close?: () => Promise<void>;
}

/**
 * Legacy factory function used by auth-only tests and compatibility imports.
 */
export type ApiAuthServiceFactory = () =>
  | Promise<ApiAuthServiceFactoryResult>
  | ApiAuthServiceFactoryResult;
