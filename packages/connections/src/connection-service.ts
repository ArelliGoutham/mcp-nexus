import type { UserConnectionRepository } from './connection-ports.js';

/**
 * Domain service placeholder for future user connection workflows.
 */
export class ConnectionService {
  /**
   * Creates a connection service around a replaceable repository port.
   */
  constructor(private readonly repository: UserConnectionRepository) {}

  /**
   * Returns the repository used by higher-level connection workflows.
   */
  getRepository(): UserConnectionRepository {
    return this.repository;
  }
}
