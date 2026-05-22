import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import PlaygroundHomePage, * as playgroundPageModule from './page.js';

describe('PlaygroundHomePage', () => {
  beforeEach(() => {
    process.env.PLAYGROUND_ENABLED = 'false';
    process.env.PLAYGROUND_PUBLIC_BASE_URL = 'http://localhost:3003';
    process.env.PLAYGROUND_API_BASE_URL = 'http://localhost:4000';
    process.env.PLAYGROUND_AUTH_MODE = 'disabled';
    process.env.PLAYGROUND_EXECUTION_MODE = 'simulation';
    process.env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION = 'false';
    process.env.PLAYGROUND_SERVICE_AUDIENCE = 'mcp-nexus-playground-test';
  });

  afterEach(() => {
    cleanup();
    delete process.env.PLAYGROUND_ENABLED;
    delete process.env.PLAYGROUND_PUBLIC_BASE_URL;
    delete process.env.PLAYGROUND_API_BASE_URL;
    delete process.env.PLAYGROUND_AUTH_MODE;
    delete process.env.PLAYGROUND_EXECUTION_MODE;
    delete process.env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION;
    delete process.env.PLAYGROUND_SERVICE_AUDIENCE;
  });

  it('opts out of static prerendering so runtime env config is read per request', () => {
    expect(playgroundPageModule.dynamic).toBe('force-dynamic');
  });

  it('renders the standalone playground shell and disabled default state', () => {
    render(<PlaygroundHomePage />);

    expect(
      screen.getByRole('heading', { name: /simulate mcp access before live execution/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /mcp nexus playground home/i })).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByText('simulation')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start scenario/i })).toBeInTheDocument();
  });

  it('renders configured runtime state from environment values', () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_EXECUTION_MODE = 'sandbox';
    process.env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION = 'false';

    render(<PlaygroundHomePage />);

    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.getByText('sandbox')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
  });
});
