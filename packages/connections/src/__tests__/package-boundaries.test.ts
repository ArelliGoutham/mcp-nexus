import { describe, expect, it } from 'vitest';
import * as connectionsPackage from '../index.js';

describe('connections package boundary', () => {
  it('exports domain schemas, ports, and the real service without pass-through leaks', () => {
    expect(connectionsPackage).toHaveProperty('userConnectionSchema');
    expect(connectionsPackage).toHaveProperty('ConnectionService');
    expect(connectionsPackage).not.toHaveProperty('getRepository');
  });
});
