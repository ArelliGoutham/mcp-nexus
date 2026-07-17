import { afterEach, describe, expect, it, vi } from 'vitest';

const { buildApiAppMock, loadConfigFromEnvMock } = vi.hoisted(() => ({
  buildApiAppMock: vi.fn(),
  loadConfigFromEnvMock: vi.fn(),
}));

vi.mock('@mcp-nexus/config', () => ({
  loadConfigFromEnv: loadConfigFromEnvMock,
}));

vi.mock('../app.js', () => ({
  buildApiApp: buildApiAppMock,
}));

describe('startApiServer', () => {
  afterEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.exitCode = undefined;
  });

  it('reports config startup failures without dumping secret values', async () => {
    const reporter = vi.fn();
    const secretError = new Error('Failed to parse local-secret in postgres://nexus:pinedev@db');
    loadConfigFromEnvMock.mockImplementation(() => {
      throw secretError;
    });

    const { startApiServer } = await import('../server.js');
    const result = await startApiServer({}, reporter);

    expect(result).toEqual({ status: 'failed' });
    expect(reporter).toHaveBeenCalledWith({
      message: 'API startup failed before logger was available',
      errorName: 'Error',
    });
    expect(JSON.stringify(reporter.mock.calls)).not.toContain('local-secret');
    expect(JSON.stringify(reporter.mock.calls)).not.toContain('pinedev');
    expect(buildApiAppMock).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it('reports app build startup failures without dumping secret values', async () => {
    const reporter = vi.fn();
    const config = {
      api: {
        host: '127.0.0.1',
        port: 4000,
      },
      database: {
        url: 'postgres://nexus:pinedev@db',
      },
      keycloak: {
        clientSecret: 'local-secret',
      },
    };
    loadConfigFromEnvMock.mockReturnValue(config);
    buildApiAppMock.mockRejectedValue(
      new Error('Failed to build with local-secret and postgres://nexus:pinedev@db'),
    );

    const { startApiServer } = await import('../server.js');
    const result = await startApiServer({}, reporter);

    expect(result).toEqual({ status: 'failed' });
    expect(reporter).toHaveBeenCalledWith({
      message: 'API startup failed before logger was available',
      errorName: 'Error',
    });
    expect(JSON.stringify(reporter.mock.calls)).not.toContain('local-secret');
    expect(JSON.stringify(reporter.mock.calls)).not.toContain('pinedev');
    expect(process.exitCode).toBe(1);
  });
});
