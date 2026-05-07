import { describe, expect, it } from 'vitest';
import * as connectionsPackage from '../index.js';

describe('connections package boundary', () => {
  it('exports domain schemas and ports without pass-through service placeholders', () => {
    expect(connectionsPackage).toHaveProperty('userConnectionSchema');
    expect(connectionsPackage).not.toHaveProperty('ConnectionService');
  });
});
